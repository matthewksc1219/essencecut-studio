#!/usr/bin/env python3
"""精剪工坊 CantonReel Studio（原名 EssenceCut Studio）— desktop CLI renderer.

Reads a project JSON exported from the WebApp and renders with the system
FFmpeg: trim/concat clips, crop-or-blur-pad to the target format, burn the
first visible subtitle track (or mux all tracks as soft subtitles), optional
loudness normalisation. Missing FFmpeg is reported honestly with install hints.
Original code; no third-party code copied.
"""
import argparse, array, hashlib, json, math, os, re, shutil, subprocess, sys, tempfile, time

FORMATS = {"9:16": (9, 16), "16:9": (16, 9), "1:1": (1, 1), "4:5": (4, 5), "4:3": (4, 3), "21:9": (21, 9)}
QUALITY = {"480p": 480, "720p": 720, "1080p": 1080, "1440p": 1440, "4K": 2160}  # short side

def dims(ratio, quality):
    """True short-side pixels: 9:16@720p=720x1280, 16:9@1080p=1920x1080,
    1:1@1080p=1080x1080, 4:5@1080p=1080x1350, 16:9@4K=3840x2160."""
    r = FORMATS.get(ratio, (9, 16)); short = QUALITY.get(quality, 1080)
    if r[0] <= r[1]:
        w, h = short, round(short * r[1] / r[0])
    else:
        h, w = short, round(short * r[0] / r[1])
    return w - w % 2, h - h % 2

def srt_time(s):
    s = max(0.0, float(s)); h = int(s // 3600); m = int(s % 3600 // 60); sec = int(s % 60)
    ms = round((s - int(s)) * 1000)
    return f"{h:02d}:{m:02d}:{sec:02d},{ms:03d}"

def cues_to_srt(cues):
    return "\n".join(f"{i+1}\n{srt_time(c['start'])} --> {srt_time(c['end'])}\n{c['text']}\n"
                     for i, c in enumerate(cues))

def find_media(clip, media_dir):
    name = clip.get("name") or ""
    for cand in (os.path.join(media_dir, name), name):
        if name and os.path.isfile(cand):
            return cand
    return None

def _piecewise(kfs, key):
    """ffmpeg expression for focus coordinate over time t (clip-local seconds)."""
    pts = sorted(kfs, key=lambda k: k.get("t", 0))
    if not pts:
        return "0.5"
    expr = str(float(pts[-1].get(key, 0.5)))
    for a, b in zip(reversed(pts[:-1]), reversed(pts[1:])):
        t0, t1 = float(a.get("t", 0)), float(b.get("t", 0))
        v0, v1 = float(a.get(key, 0.5)), float(b.get(key, 0.5))
        span = max(0.01, t1 - t0)
        expr = f"if(lt(t,{t1}),{v0}+({v1}-{v0})*(t-{t0})/{span},{expr})"
    return expr

def focus_crop_filter(clip, w, h):
    """Cover-scale then crop following focus keyframes (face tracking output)."""
    kfs = clip.get("focusKfs") or ([dict(clip["focus"], t=0)] if clip.get("focus") else [])
    if not kfs:
        return f"scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},setsar=1"
    fx, fy = _piecewise(kfs, "x"), _piecewise(kfs, "y")
    return (f"scale={w}:{h}:force_original_aspect_ratio=increase,"
            f"crop={w}:{h}:x='min(max(iw*({fx})-{w}/2,0),iw-{w})'"
            f":y='min(max(ih*({fy})-{h}/2,0),ih-{h})',setsar=1")

def detect_beats(energies, min_gap=0.28):
    """energies: [(t, rms)] -> (beats, bpm_estimate). Pure, unit-testable."""
    e = sorted(energies)
    if len(e) < 4:
        return [], 0
    diffs = [0.0] + [max(0.0, e[i][1] - e[i-1][1]) for i in range(1, len(e))]
    mean = sum(diffs) / len(diffs)
    sd = math.sqrt(sum((d - mean) ** 2 for d in diffs) / len(diffs))
    thr = mean + sd * 1.1
    beats = []
    for i in range(1, len(e) - 1):
        if diffs[i] > thr and diffs[i] >= diffs[i-1] and diffs[i] >= diffs[i+1] \
                and (not beats or e[i][0] - beats[-1] >= min_gap):
            beats.append(round(e[i][0], 3))
    bpm = 0
    if len(beats) > 2:
        iv = sorted(beats[i] - beats[i-1] for i in range(1, len(beats)))
        med = iv[len(iv) // 2]
        while med > 0 and 60 / med < 60:
            med /= 2
        while med > 0 and 60 / med > 180:
            med *= 2
        bpm = round(60 / med) if med else 0
    return beats, bpm

def beats_from_audio(path):
    """Decode via ffmpeg to mono PCM, RMS windows, onset peaks. Local only."""
    if not shutil.which("ffmpeg"):
        raise RuntimeError("未找到 FFmpeg，無法分析音樂節拍。")
    sr = 22050
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(sr),
                          "-f", "s16le", "-"], capture_output=True, check=True).stdout
    samples = array.array("h"); samples.frombytes(raw[:len(raw) // 2 * 2])
    hop = int(sr * 0.05); energies = []
    for i in range(0, len(samples), hop):
        chunk = samples[i:i + hop]
        if chunk:
            energies.append((i / sr, math.sqrt(sum(x * x for x in chunk) / len(chunk)) / 32768))
    return detect_beats(energies)

ASR_GUIDE = ("未找到本地語音辨識工具（唔會假裝內置模型）。免費本機選項，音訊唔上傳：\n"
             "1) faster-whisper：pip install faster-whisper（模型 tiny ~75MB / base ~145MB / small ~465MB，"
             "廣東話建議 small 或以上，CPU 可行、GPU 更快）\n"
             "2) whisper.cpp：https://github.com/ggml-org/whisper.cpp（下載 ggml 模型，Mac/Windows/Linux）\n"
             "3) openai-whisper：pip install openai-whisper（較慢）\n"
             "裝好再行 --transcribe；或喺 WebApp 用瀏覽器語音辨識/貼逐字稿。"
             "雲端轉錄只作自帶 Key 可選，費用自付。")

def transcribe_local(path, lang="yue", model="small", chunk_sec=600, state_path=None):
    """Local Whisper-family transcription -> SRT text (chunked, resumable)."""
    cues = transcribe_cues(path, lang=lang, model=model, chunk_sec=chunk_sec,
                           state_path=state_path)
    return cues_to_srt(cues)

# ===== v1.6: media probe / Whisper pipeline / parity helpers =====
_PROBE_CACHE = {}
def probe_media(path):
    """ffprobe streams: has_video/has_audio/dims/codec/rotation/duration. Cached."""
    if path in _PROBE_CACHE:
        return _PROBE_CACHE[path]
    info = {"path": path, "has_video": False, "has_audio": False, "width": 0, "height": 0,
            "codec": "", "rotation": 0, "duration": None}
    if shutil.which("ffprobe") and os.path.isfile(path):
        try:
            r = subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format",
                                "-of", "json", path], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=30)
            data = json.loads(r.stdout or "{}")
            for st in data.get("streams", []):
                if st.get("codec_type") == "video" and not info["has_video"]:
                    info["has_video"] = True
                    info["width"] = st.get("width") or 0
                    info["height"] = st.get("height") or 0
                    info["codec"] = st.get("codec_name") or ""
                    for sd in st.get("side_data_list", []) or []:
                        if sd.get("rotation") is not None:
                            info["rotation"] = int(sd["rotation"])
                    if not info["rotation"]:
                        info["rotation"] = int((st.get("tags") or {}).get("rotate") or 0)
                if st.get("codec_type") == "audio":
                    info["has_audio"] = True
            dur = (data.get("format") or {}).get("duration")
            info["duration"] = float(dur) if dur else None
        except Exception:
            pass
    _PROBE_CACHE[path] = info
    return info

def rotation_dims(w, h, rotation):
    r = int(rotation or 0) % 360
    return (h, w, r) if r in (90, 270) else (w, h, r)

WHISPER_MODELS = {"tiny": "~75MB 最快", "base": "~145MB", "small": "~465MB 廣東話建議",
                  "medium": "~1.5GB 較準", "large-v3": "~3GB 最準"}
def asr_backends():
    out = []
    try:
        import faster_whisper  # noqa
        out.append("faster-whisper")
    except Exception:
        pass
    if shutil.which("whisper-cli") or shutil.which("whisper.cpp"):
        out.append("whisper.cpp")
    if shutil.which("whisper"):
        out.append("openai-whisper")
    return out

def merge_cues(cues, overlap_sec=2.0):
    """Sort, offset already applied; drop near-duplicate overlap cues."""
    out = []
    for c in sorted(cues or [], key=lambda x: (x["start"], x["end"])):
        if not str(c.get("text", "")).strip():
            continue
        dup = False
        for o in out[-4:]:
            if abs(o["start"] - c["start"]) < overlap_sec and o["text"].strip() == c["text"].strip():
                dup = True; break
        if not dup:
            out.append(dict(c))
    return out

def chunk_ranges(duration, chunk_sec=600, overlap_sec=5):
    if not duration or duration <= chunk_sec:
        return [(0.0, float(duration or 0))]
    overlap_sec = min(overlap_sec, chunk_sec / 2)
    ranges, start = [], 0.0
    while start < duration:
        end = min(duration, start + chunk_sec)
        ranges.append((round(start, 2), round(end, 2)))
        if end >= duration:
            break
        start = end - overlap_sec
    return ranges

def transcribe_cues(path, lang="yue", model="small", chunk_sec=600, state_path=None,
                    backend_fn=None, progress=None, cancel_check=None):
    """Chunked local transcription with checkpoint/resume.
    backend_fn(chunk_path, offset, lang, model) -> cues (mockable in tests).
    Real backend: faster-whisper (word timestamps + confidence when available),
    whisper.cpp JSON, openai-whisper JSON. Never downloads a model silently:
    the chosen model name is passed through; faster-whisper may fetch it on
    first explicit use, which the CLI guide states up front."""
    duration = probe_duration(path) or 0
    ranges = chunk_ranges(duration, chunk_sec)
    state = {"path": os.path.abspath(path), "model": model, "lang": lang, "done": {}, "cues": []}
    if state_path and os.path.isfile(state_path):
        try:
            old = json.load(open(state_path, encoding="utf-8"))
            if old.get("path") == state["path"] and old.get("model") == model:
                state = old
        except Exception:
            pass
    def save_state():
        if state_path:
            tmp = state_path + ".tmp"
            with open(tmp, "w", encoding="utf-8") as fh:
                json.dump(state, fh, ensure_ascii=False)
            os.replace(tmp, state_path)
    for idx, (a, b) in enumerate(ranges):
        key = f"{a}-{b}"
        if key in state["done"]:
            continue
        if cancel_check and cancel_check():
            save_state()
            raise RuntimeError(f"轉錄已取消，進度已保存（{len(state['done'])}/{len(ranges)} 段），再行同一指令可續跑。")
        if progress:
            progress(idx, len(ranges), a, b)
        if backend_fn is not None:
            cues = backend_fn(path, a, lang, model)
        else:
            cues = _transcribe_chunk_real(path, a, b, lang, model)
        state["cues"].extend(cues)
        state["done"][key] = True
        save_state()
    cues = merge_cues(state["cues"])
    return cues

def _transcribe_chunk_real(path, start, end, lang, model):
    chunk_path = path
    tmp = None
    if end and (start > 0 or (probe_duration(path) or 0) > end + 1):
        if not shutil.which("ffmpeg"):
            raise RuntimeError("分段轉錄需要 FFmpeg。")
        tmp = tempfile.mkdtemp()
        chunk_path = os.path.join(tmp, "chunk.wav")
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", str(start), "-to", str(end),
                        "-i", path, "-ac", "1", "-ar", "16000", chunk_path],
                       check=True, capture_output=True)
    try:
        try:
            from faster_whisper import WhisperModel  # type: ignore
            m = WhisperModel(model, device="auto")
            prompt = "以下係廣東話講道/教學內容，請用繁體中文。" if lang == "yue" else None
            segments, _info = m.transcribe(
                chunk_path, language=None if lang == "auto" else lang, vad_filter=True,
                word_timestamps=True, initial_prompt=prompt)
            cues = []
            for seg in segments:
                if not seg.text.strip():
                    continue
                cue = {"start": round(start + seg.start, 2), "end": round(start + seg.end, 2),
                       "text": seg.text.strip()}
                words = getattr(seg, "words", None)
                if words:
                    cue["words"] = [{"start": round(start + w.start, 2),
                                     "end": round(start + w.end, 2), "text": w.word,
                                     "confidence": round(float(w.probability), 3)}
                                    for w in words]
                if getattr(seg, "avg_logprob", None) is not None:
                    cue["confidence"] = round(math.exp(max(-5.0, seg.avg_logprob)), 3)
                cues.append(cue)
            return cues
        except ImportError:
            pass
        exe = shutil.which("whisper-cli") or shutil.which("whisper.cpp")
        if exe and os.environ.get("WHISPER_CPP_MODEL"):
            with tempfile.TemporaryDirectory() as td:
                subprocess.run([exe, "-m", os.environ["WHISPER_CPP_MODEL"], "-f", chunk_path,
                                "-l", lang, "-oj", "-of", os.path.join(td, "out")],
                               check=True, capture_output=True)
                data = json.load(open(os.path.join(td, "out.json"), encoding="utf-8"))
                return [{"start": round(start + x["offsets"]["from"] / 1000, 2),
                         "end": round(start + x["offsets"]["to"] / 1000, 2),
                         "text": x["text"].strip()}
                        for x in data.get("transcription", []) if x["text"].strip()]
        if shutil.which("whisper"):
            with tempfile.TemporaryDirectory() as td:
                subprocess.run(["whisper", chunk_path, "--model", model, "--language",
                                "Chinese" if lang in ("yue", "zh") else lang,
                                "--output_format", "json", "--output_dir", td,
                                "--word_timestamps", "True"],
                               check=True, capture_output=True)
                jf = [f for f in os.listdir(td) if f.endswith(".json")][0]
                data = json.load(open(os.path.join(td, jf), encoding="utf-8"))
                return [{"start": round(start + x["start"], 2), "end": round(start + x["end"], 2),
                         "text": x["text"].strip()} for x in data.get("segments", []) if x["text"].strip()]
        raise RuntimeError(ASR_GUIDE)
    finally:
        if tmp:
            shutil.rmtree(tmp, ignore_errors=True)

def transcode_command(src, out_path, proxy=False, max_long=854):
    """HEVC/MOV/MKV/AVI -> browser-friendly MP4 (autorotate on by default),
    or low-res proxy. Original kept."""
    vf = (f"scale='if(gt(iw,ih),{max_long},-2)':'if(gt(iw,ih),-2,{max_long})'"
          if proxy else "scale='trunc(iw/2)*2':'trunc(ih/2)*2'")
    return ["ffmpeg", "-y", "-i", src, "-vf", vf, "-c:v", "libx264",
            "-preset", "veryfast" if proxy else "medium", "-crf", "28" if proxy else "20",
            "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "96k" if proxy else "160k",
            "-movflags", "+faststart", out_path]

def _drawtext_escape(text):
    # Literal text only: callers set expansion=none, so % needs no escaping
    # (\% triggers "Stray %" on newer FFmpeg builds, e.g. macOS ffmpeg-full).
    return (str(text or "").replace("\\", "\\\\").replace(":", "\\:")
            .replace("'", "\\'").replace("\n", " "))

_FONT_CANDIDATES = [
    # Windows (choco ffmpeg-full has no usable fontconfig default)
    r"C:\Windows\Fonts\msjh.ttc", r"C:\Windows\Fonts\msyh.ttc",
    r"C:\Windows\Fonts\arial.ttf",
    # macOS (brew ffmpeg-full likewise)
    "/System/Library/Fonts/PingFang.ttc",
    "/System/Library/Fonts/Hiragino Sans GB.ttc",
    "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
    "/Library/Fonts/Arial Unicode.ttf",
    # Linux
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
    "/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
]
def _fontfile_opt():
    for cand in _FONT_CANDIDATES:
        if os.path.isfile(cand):
            esc = cand.replace("\\", "/").replace(":", "\\:").replace("'", "\\'")
            return f":fontfile='{esc}'"
    return ""

def _filter_path_escape(path):
    # Quoted filtergraph option value (subtitles='...', lut3d='...'): the
    # graph parser keeps backslashes inside single quotes, so a single
    # backslash-colon reaches the option parser and makes the Windows drive
    # colon literal. A double backslash is an escaped backslash to the
    # option parser, leaving the colon as an option separator (filename
    # truncated at the drive, next chunk parsed as original_size) - the
    # Windows CI subtitle failure. Same escaping as _fontfile_opt.
    return (str(path).replace("\\", "/").replace(":", "\\:")
            .replace("'", "\\'"))

def render_parity_warnings(project):
    warnings = []
    if (project.get("transition") or "") in ("slide", "zoom"):
        warnings.append("舊 slide/zoom 轉場桌面以 fade 近似；v2.0 slide-left/zoom-in 用 xfade")
    for c in project.get("clips") or []:
        if c.get("transition") in ("zoom-in", "blur"):
            warnings.append("zoom-in/blur 桌面 xfade 近似（circleopen/dissolve），唔係真 zoom/blur")
            break
    return warnings

def missing_media(project, media_dir):
    missing = []
    for clip in project.get("clips") or []:
        if clip.get("kind") == "card":
            continue
        if not find_media(clip, media_dir):
            missing.append(clip.get("source") or clip.get("name") or clip.get("mediaId") or "?")
    music = project.get("music") or {}
    if music.get("name") and not find_media({"name": music["name"]}, media_dir):
        missing.append(music["name"] + "（音樂）")
    return missing


def build_command(project, media_dir, out_path, soft_subs=False, loudnorm=False, workdir=None, denoise=False, dereverb=False, strict_missing=False):
    """Return (argv, subtitle_files) — pure assembly, unit-testable without FFmpeg."""
    _clips = project.get("clips") or []
    if project.get("cleanupRangesV21"):
        _clips = apply_cleanup_ranges(_clips, project["cleanupRangesV21"])
    clips = expand_speed_curves(_clips,
                                fps=max(12, min(60, int(project.get("fps") or 30))))
    if not clips:
        raise ValueError("project has no clips / 項目無片段")
    if strict_missing:
        miss = [m for m in missing_media(project, media_dir) if not m.endswith("（音樂）")]
        if miss:
            raise ValueError("缺媒體未重新連接，唔靜靜輸出色卡：" + "、".join(miss) +
                             "。請將原片放入 --media-dir，或加 --allow-missing-media 明示接受色卡。")
    w, h = dims(project.get("format", "9:16"), project.get("quality", "1080p"))
    brand = project.get("brandKit") or {}
    if brand:
        project = dict(project)
        project.setdefault("titleCard", brand.get("titleCard") or project.get("titleCard"))
        if brand.get("titleCard"): project["titleCard"] = brand["titleCard"]
        if brand.get("endCard"): project["endCard"] = brand["endCard"]
        if brand.get("watermark"): project["watermark"] = brand["watermark"]
    fps = max(12, min(60, int(project.get("fps") or 30)))
    fit = project.get("fit", "cover")
    inputs, filters, vlabels, alabels = [], [], [], []
    input_index = 0
    xfade_trigger = {"slide-left", "zoom-in", "blur", "mask-circle", "wipe-left"}
    xfade_mode = len(clips) > 1 and any(
        (c.get("transition") or project.get("transition")) in xfade_trigger
        for c in clips[1:])
    for i, clip in enumerate(clips):
        dur = max(0.1, (clip.get("out", 0) - clip.get("in", 0)) / (clip.get("speed") or 1))
        src = find_media(clip, media_dir) if clip.get("kind") != "card" else None
        if src:
            info = probe_media(src)
            is_image = clip.get("kind") == "image" or src.lower().endswith((".jpg", ".jpeg", ".png", ".webp"))
            inputs += (["-loop", "1", "-t", str(dur), "-i", src] if is_image else ["-i", src])
            speed = clip.get("speed") or 1
            clip_fit = clip.get("fit") or fit
            if info["has_video"] or is_image:
                trim = (f"[{input_index}:v]trim=start={0 if is_image else clip.get('in',0)}:end={dur if is_image else clip.get('out',0)},"
                        f"setpts=(PTS-STARTPTS)/{speed},fps={fps}")
            else:  # pure audio clip -> colour card visual
                trim = None
                filters.append(f"color=c=0x0b5d4e:s={w}x{h}:r={fps}:d={dur},setsar=1[v{i}]")
            if trim is None:
                pass
            elif clip_fit == "blur":
                filters.append(trim + f",split[a{i}][b{i}];[a{i}]scale={w}:{h}:force_original_aspect_ratio=increase,"
                               f"crop={w}:{h},gblur=sigma=40,eq=brightness=-0.15[bg{i}];"
                               f"[b{i}]scale={w}:{h}:force_original_aspect_ratio=decrease[fg{i}];"
                               f"[bg{i}][fg{i}]overlay=(W-w)/2:(H-h)/2,setsar=1[v{i}]")
            else:
                base_v = trim + "," + focus_crop_filter(clip, w, h)
                rf = clip.get("reframe") or {}
                kfs = rf.get("keyframes") or []
                if len(kfs) >= 2 and rf.get("mode") not in ("slides-protect", "static"):
                    z0 = max(1.0, min(1.8, float(kfs[0].get("zoom") or 1)))
                    z1 = max(1.0, min(1.8, float(kfs[-1].get("zoom") or 1)))
                    fx = max(0.15, min(0.85, float(kfs[0].get("x", 0.5))))
                    fy = max(0.15, min(0.85, float(kfs[0].get("y", 0.42))))
                    frames = max(1, int(dur * fps))
                    base_v += (f",zoompan=z='{z0:.3f}+({z1 - z0:.3f})*on/{frames}'"
                               f":x='iw*{fx:.3f}-(iw/zoom)/2':y='ih*{fy:.3f}-(ih/zoom)/2'"
                               f":d=1:s={w}x{h}:fps={fps}")
                filters.append(base_v + f"[v{i}]")
            cur_v = f"[v{i}]"
            cf = color_filter(clip, media_dir)
            if cf:
                filters.append(f"{cur_v}{cf}[vc{i}]"); cur_v = f"[vc{i}]"
            chroma = chroma_plan(clip)
            if chroma["enabled"]:
                filters.append(f"color=c=0x{chroma['bg'][1:]}:s={w}x{h}:r={fps}:d={dur},setsar=1[bgc{i}]")
                filters.append(f"{cur_v}format=yuva420p,{chroma['ffmpeg']}[vk{i}]")
                filters.append(f"[bgc{i}][vk{i}]overlay=0:0:shortest=1[vch{i}]")
                cur_v = f"[vch{i}]"
            vol = 0 if clip.get("muted") else (clip.get("volume") if clip.get("volume") is not None else 1)
            fade_in = float(clip.get("fadeIn") or 0)
            fade_out = float(clip.get("fadeOut") or 0)
            trans = clip.get("transition") or project.get("transition") or "none"
            if trans in ("fade", "slide", "zoom") and i > 0 and not xfade_mode:
                fade_in = max(fade_in, 0.3)
            # visual fade (transition approximation, warned in parity report)
            if fade_in > 0 or fade_out > 0:
                vf = []
                if fade_in > 0:
                    vf.append(f"fade=t=in:st=0:d={fade_in}")
                if fade_out > 0:
                    vf.append(f"fade=t=out:st={max(0, dur - fade_out)}:d={fade_out}")
                filters.append(f"{cur_v}{','.join(vf)}[vf{i}]")
                vlabels_fix = f"[vf{i}]"
            else:
                vlabels_fix = cur_v
            if info["has_audio"] and not is_image:
                atempo = speed
                chain = []
                while atempo > 2.0:
                    chain.append("atempo=2.0"); atempo /= 2.0
                while atempo < 0.5:
                    chain.append("atempo=0.5"); atempo /= 0.5
                chain.append(f"atempo={atempo}")
                af = ""
                if fade_in > 0:
                    af += f",afade=t=in:st=0:d={fade_in}"
                if fade_out > 0:
                    af += f",afade=t=out:st={max(0, dur - fade_out)}:d={fade_out}"
                filters.append(f"[{input_index}:a]atrim=start={clip.get('in',0)}:end={clip.get('out',0)},"
                               f"asetpts=PTS-STARTPTS,{','.join(chain)},volume={vol}{af},"
                               f"aresample=48000[a{i}]")
            else:
                filters.append(f"anullsrc=r=48000:cl=stereo,atrim=0:{dur},asetpts=PTS-STARTPTS[a{i}]")
            input_index += 1
        else:
            # Generated card clip (or missing media -> honest placeholder card, noted in report)
            hue = clip.get("hue", 160)
            inputs += ["-f", "lavfi", "-t", str(dur), "-i",
                       f"color=c=0x0b5d4e:s={w}x{h}:r={fps}"]
            filters.append(f"[{input_index}:v]setsar=1[v{i}]")
            input_index += 1
            inputs += ["-f", "lavfi", "-t", str(dur), "-i", "anullsrc=r=48000:cl=stereo"]
            filters.append(f"[{input_index}:a]aresample=48000[a{i}]")
            input_index += 1
            vlabels_fix = f"[v{i}]"
            cf = color_filter(clip, media_dir)
            if cf:
                filters.append(f"[v{i}]{cf}[vc{i}]"); vlabels_fix = f"[vc{i}]"
            card_text = clip.get("text") or clip.get("title") or ""
            if card_text:
                filters.append(f"{vlabels_fix}drawtext=text='{_drawtext_escape(card_text)}':expansion=none{_fontfile_opt()}:"
                               f"fontcolor=white:fontsize={max(28, w // 14)}:x=(w-text_w)/2:y=(h-text_h)/2:"
                               f"box=1:boxcolor=black@0.45:boxborderw=18[vf{i}]")
                vlabels_fix = f"[vf{i}]"
        vlabels.append(vlabels_fix); alabels.append(f"[a{i}]")
    n = len(clips)
    clip_durs = [max(0.1, (c.get("out", 0) - c.get("in", 0)) / (c.get("speed") or 1))
                 for c in clips]
    overlap_total = 0.0
    if xfade_mode:
        # v2.0 real transitions: xfade video + acrossfade audio (overlap shortens total)
        for i in range(n):
            filters.append(f"{vlabels[i]}format=yuv420p,fps={fps},setsar=1[vx{i}]")
        cur_v, cur_a = "[vx0]", alabels[0]
        elapsed = clip_durs[0]
        for i in range(1, n):
            trans = clips[i].get("transition") or project.get("transition") or "fade"
            tdur = _clamp(float(clips[i].get("transitionDur")
                                or project.get("transitionDur") or 0.5), 0.1, 2)
            tdur = min(tdur, clip_durs[i] / 2, elapsed / 2)
            offset = max(0.0, elapsed - tdur)
            filters.append(f"{cur_v}[vx{i}]xfade=transition={XFADE_MAP.get(trans, 'fade')}"
                           f":duration={tdur:.3f}:offset={offset:.3f}[vxf{i}]")
            filters.append(f"{cur_a}{alabels[i]}acrossfade=d={tdur:.3f}:c1=tri:c2=tri[axf{i}]")
            cur_v, cur_a = f"[vxf{i}]", f"[axf{i}]"
            elapsed += clip_durs[i] - tdur
            overlap_total += tdur
        filters.append(f"{cur_v}null[vcat]")
        filters.append(f"{cur_a}anull[acat]")
    else:
        concat_in = "".join(v + a for v, a in zip(vlabels, alabels))
        filters.append(f"{concat_in}concat=n={n}:v=1:a=1[vcat][acat]")
    # colour filter
    f = project.get("filter") or {}
    eq = (f"eq=brightness={float(f.get('brightness',1))-1:.3f}:contrast={f.get('contrast',1)}:"
          f"saturation={f.get('saturate',1)}")
    # subtitles
    tracks = [t for t in (project.get("subTracks") or []) if t.get("visible", True) and t.get("cues")]
    sub_files = []
    vchain = [eq]
    total_dur = max(0.1, sum(clip_durs) - overlap_total)
    if tracks and not soft_subs and workdir:
        ess = project.get("essence") or {}
        kw = parse_keywords(ess.get("must", "")) + parse_keywords(ess.get("priority", ""))
        ass_path = os.path.join(workdir, "burn.ass")
        with open(ass_path, "w", encoding="utf-8") as fh:
            fh.write(cues_to_ass_multi(tracks, kw if project.get("highlightKw", True) else [], w, h,
                                       anim=project.get("subAnim"),
                                       reduce_motion=bool((project.get("accessibility") or {}).get("reduceMotion"))))
        sub_files.append(ass_path)
        esc = _filter_path_escape(ass_path)
        vchain.append(f"subtitles='{esc}'")
    # per-clip title overlays + title/end cards + watermark (parity with preview)
    acc = 0.0
    for clip in clips:
        d = max(0.1, (clip.get("out", 0) - clip.get("in", 0)) / (clip.get("speed") or 1))
        if clip.get("title"):
            vchain.append(f"drawtext=text='{_drawtext_escape(clip['title'])}':expansion=none{_fontfile_opt()}:fontcolor=white:"
                          f"fontsize={max(24, w // 18)}:x=(w-text_w)/2:y=h*0.08:"
                          f"box=1:boxcolor=black@0.45:boxborderw=12:"
                          f"enable='between(t,{acc:.2f},{acc + d:.2f})'")
        acc += d
    if project.get("titleCard"):
        vchain.append(f"drawtext=text='{_drawtext_escape(project['titleCard'])}':expansion=none{_fontfile_opt()}:fontcolor=white:"
                      f"fontsize={max(32, w // 12)}:x=(w-text_w)/2:y=(h-text_h)/2:"
                      f"box=1:boxcolor=black@0.45:boxborderw=20:enable='lt(t,2.2)'")
    if project.get("endCard") and total_dur > 2.2:
        vchain.append(f"drawtext=text='{_drawtext_escape(project['endCard'])}':expansion=none{_fontfile_opt()}:fontcolor=white:"
                      f"fontsize={max(32, w // 12)}:x=(w-text_w)/2:y=(h-text_h)/2:"
                      f"box=1:boxcolor=black@0.45:boxborderw=20:enable='gt(t,{total_dur - 2.2:.2f})'")
    if project.get("watermark"):
        vchain.append(f"drawtext=text='{_drawtext_escape(project['watermark'])}':expansion=none{_fontfile_opt()}:fontcolor=white@0.75:"
                      f"fontsize={max(20, w // 30)}:x=w-text_w-w*0.04:y=h*0.03")
    filters.append(f"[vcat]{','.join(vchain)}[vout]")
    vfinal = "[vout]"
    # v1.8 B-roll overlays (user asset file, or honest local colour card)
    for bi, b in enumerate(project.get("broll") or []):
        bdur = max(0.5, float(b.get("dur") or 3))
        bstart = max(0.0, float(b.get("start") or 0))
        opacity = max(0.1, min(1.0, float(b.get("opacity", 0.92))))
        pos = b.get("position") or "pip"
        scale = max(0.15, min(1.0, float(b.get("scale") or 0.42)))
        bw = w if pos == "full" else max(80, int(w * scale) // 2 * 2)
        bh = h if pos == "full" else max(60, int(bw * 9 / 16) // 2 * 2)
        bx = 0 if pos == "full" else max(0, w - bw - int(w * 0.04))
        by = 0 if pos == "full" else (max(0, (h - bh) // 2) if pos == "side" else max(0, h - bh - int(h * 0.16)))
        src = find_media({"name": b.get("assetName")}, media_dir) if b.get("assetName") else None
        if src:
            is_img = src.lower().endswith((".jpg", ".jpeg", ".png", ".webp"))
            bspeed = max(0.25, min(4.0, float(b.get("speed") or 1)))
            bsource_in = max(0.0, float(b.get("sourceIn") or 0))
            inputs += (["-loop", "1", "-t", str(bdur), "-i", src] if is_img else ["-i", src])
            filters.append(
                f"[{input_index}:v]trim=start={0 if is_img else bsource_in}:end={bdur if is_img else bsource_in + bdur * bspeed},"
                f"setpts=(PTS-STARTPTS)/{bspeed}+{bstart}/TB,"
                f"scale={bw}:{bh}:force_original_aspect_ratio=increase,crop={bw}:{bh},"
                f"format=yuva420p,colorchannelmixer=aa={opacity}[broll{bi}]")
        else:
            colour = (brand.get("color") or "#0b5d4e").lstrip("#")
            inputs += ["-f", "lavfi", "-t", str(bdur), "-i",
                       f"color=c=0x{colour}:s={bw}x{bh}:r={fps}"]
            label = _drawtext_escape(b.get("keyword") or b.get("assetName") or "B-roll")
            filters.append(
                f"[{input_index}:v]setpts=PTS-STARTPTS+{bstart}/TB,"
                f"drawtext=text='{label}':expansion=none{_fontfile_opt()}:fontcolor=white:fontsize={max(22, bw // 12)}:"
                f"x=(w-text_w)/2:y=(h-text_h)/2,format=yuva420p,"
                f"colorchannelmixer=aa={opacity}[broll{bi}]")
        input_index += 1
        filters.append(
            f"{vfinal}[broll{bi}]overlay={bx}:{by}:enable='between(t,{bstart:.2f},{bstart + bdur:.2f})'"
            f":eof_action=pass[vb{bi}]")
        vfinal = f"[vb{bi}]"
    # v2.0 multi-layer PiP / blend modes (max 6, order respected)
    for li, layer in enumerate(layer_plan(project)):
        ldur, lstart = layer["dur"], layer["start"]
        src = find_media({"name": layer["assetName"]}, media_dir) if layer["assetName"] else None
        if layer["blend"] != "normal":
            lw, lh = w, h
        else:
            lw = max(80, int(w * layer["scale"]) // 2 * 2)
            lh = max(60, int(lw * 9 / 16) // 2 * 2)
        lx = int(layer["x"] * w); ly = int(layer["y"] * h)
        if src:
            is_img = src.lower().endswith((".jpg", ".jpeg", ".png", ".webp"))
            inputs += (["-loop", "1", "-t", str(ldur), "-i", src] if is_img else ["-i", src])
            filters.append(
                f"[{input_index}:v]trim=start=0:end={ldur},"
                f"setpts=(PTS-STARTPTS)+{lstart}/TB,"
                f"scale={lw}:{lh}:force_original_aspect_ratio=increase,crop={lw}:{lh},"
                f"format=yuva420p,colorchannelmixer=aa={layer['opacity']}[layer{li}]")
        else:
            inputs += ["-f", "lavfi", "-t", str(ldur), "-i",
                       f"color=c=0x123c33:s={lw}x{lh}:r={fps}"]
            label = _drawtext_escape(layer["name"])
            filters.append(
                f"[{input_index}:v]setpts=PTS-STARTPTS+{lstart}/TB,"
                f"drawtext=text='{label}':expansion=none{_fontfile_opt()}:fontcolor=white:fontsize={max(22, lw // 14)}:"
                f"x=(w-text_w)/2:y=(h-text_h)/2,format=yuva420p,"
                f"colorchannelmixer=aa={layer['opacity']}[layer{li}]")
        input_index += 1
        if layer["blend"] != "normal":
            filters.append(
                f"{vfinal}[layer{li}]blend=all_mode={layer['blend']}"
                f":all_opacity={layer['opacity']}"
                f":enable='between(t,{lstart:.2f},{lstart + ldur:.2f})'[vl{li}]")
        else:
            filters.append(
                f"{vfinal}[layer{li}]overlay={lx}:{ly}"
                f":enable='between(t,{lstart:.2f},{lstart + ldur:.2f})'"
                f":eof_action=pass[vl{li}]")
        vfinal = f"[vl{li}]"
    # v2.3 graphics: animated titles / data & interactive cards / news bar + ticker
    gfx_items = list(project.get("graphicsV23") or [])
    for _t in project.get("titleAnimsV23") or []:
        gfx_items.append(dict(_t, kind="title"))
    _news = project.get("newsV23") or {}
    if _news.get("headline"):
        gfx_items.append({"kind": "news", "start": 0, "dur": min(8, _news.get("totalSec") or 8),
                          "title": _news["headline"], "source": _news.get("source", ""),
                          "ticker": _news.get("ticker", "")})
    _brand_hex = (brand.get("color") or "#0b5d4e").lstrip("#")
    _accent_hex = (brand.get("accent") or "#f59e0b").lstrip("#")
    for gi, g in enumerate(gfx_items):
        gstart = max(0.0, float(g.get("start") or 0))
        gdur = max(0.8, min(30.0, float(g.get("dur") or 4)))
        gend = gstart + gdur
        en = f"enable='between(t,{gstart:.2f},{gend:.2f})'"
        alpha = f"alpha='min(1,(t-{gstart:.2f})/0.45)'"
        kind = g.get("kind") or "title"
        title = _drawtext_escape(g.get("title") or g.get("text") or "")
        if kind == "news":
            chain = (f"drawbox=x=0:y=ih*0.06:w=iw:h=ih*0.075:color=0x{_brand_hex}@0.92:t=fill:{en},"
                     f"drawtext=text='{title}':expansion=none{_fontfile_opt()}:fontcolor=white:"
                     f"fontsize={max(26, min(w, h) // 20)}:x=w*0.05:y=h*0.075:{alpha}:{en}")
            if g.get("source"):
                chain += (f",drawtext=text='{_drawtext_escape(g['source'])}':expansion=none{_fontfile_opt()}:"
                          f"fontcolor=white:fontsize={max(20, min(w, h) // 32)}:x=w*0.05:y=h*0.14:{en}")
            if g.get("ticker"):
                chain += (f",drawbox=x=0:y=ih*0.93:w=iw:h=ih*0.045:color=black@0.72:t=fill:{en},"
                          f"drawtext=text='{_drawtext_escape(g['ticker'])}':expansion=none{_fontfile_opt()}:"
                          f"fontcolor=white:fontsize={max(20, min(w, h) // 30)}:"
                          f"x='w-mod(t*w*0.12,tw+w)':y=h*0.94:{en}")
        elif kind == "title" or g.get("preset"):
            band = g.get("band") or "lower"
            by = "ih*0.07" if band == "top" else "ih*0.40" if band == "middle" else "ih*0.68"
            ty = "h*0.07" if band == "top" else "h*0.40" if band == "middle" else "h*0.68"
            chain = (f"drawbox=x=iw*0.06:y={by}:w=iw*0.88:h=ih*0.13:color=0x{_brand_hex}@0.92:t=fill:{en},"
                     f"drawbox=x=iw*0.06:y={by}:w=iw*0.018:h=ih*0.13:color=0x{_accent_hex}:t=fill:{en},"
                     f"drawtext=text='{title}':expansion=none{_fontfile_opt()}:fontcolor=white:"
                     f"fontsize={max(28, min(w, h) // 18)}:x='w*0.11-(1-min(1,(t-{gstart:.2f})/0.45))*w*0.06':"
                     f"y={ty}+h*0.035:{alpha}:{en}")
            if g.get("subtitle"):
                chain += (f",drawtext=text='{_drawtext_escape(g['subtitle'])}':expansion=none{_fontfile_opt()}:"
                          f"fontcolor=white:fontsize={max(20, min(w, h) // 30)}:x=w*0.11:y={ty}+h*0.085:{en}")
        else:
            chain = (f"drawbox=x=iw*0.08:y=ih*0.30:w=iw*0.84:h=ih*0.34:color=black@0.78:t=fill:{en},"
                     f"drawbox=x=iw*0.08:y=ih*0.30:w=iw*0.84:h=8:color=0x{_accent_hex}:t=fill:{en},"
                     f"drawtext=text='{title}':expansion=none{_fontfile_opt()}:fontcolor=white:"
                     f"fontsize={max(28, min(w, h) // 20)}:x=(w-text_w)/2:y=h*0.34:{alpha}:{en}")
            if kind == "number":
                val = _drawtext_escape(str(g.get("value", "")) + str(g.get("unit", "")))
                chain += (f",drawtext=text='{val}':expansion=none{_fontfile_opt()}:fontcolor=white:"
                          f"fontsize={max(48, min(w, h) // 7)}:x=(w-text_w)/2:y=h*0.44:{alpha}:{en}")
            elif kind == "bar":
                for ri, row in enumerate((g.get("rows") or [])[:5]):
                    ry = 0.42 + ri * 0.045
                    pct = max(0, min(100, float(row.get("barPct") or 0))) / 100
                    chain += (f",drawtext=text='{_drawtext_escape(row.get('label', ''))}':expansion=none"
                              f"{_fontfile_opt()}:fontcolor=white:fontsize={max(20, min(w, h) // 30)}:"
                              f"x=w*0.14:y=h*{ry:.3f}:{en}"
                              f",drawbox=x=iw*0.42:y=ih*{ry:.3f}:w=iw*{0.36 * pct:.3f}:h=18:"
                              f"color=0x{_accent_hex}:t=fill:{en}"
                              f",drawtext=text='{_drawtext_escape(row.get('display', ''))}':expansion=none"
                              f"{_fontfile_opt()}:fontcolor=white:fontsize={max(20, min(w, h) // 30)}:"
                              f"x=w*0.82:y=h*{ry:.3f}:{en}")
            elif kind == "list":
                for ii, it in enumerate((g.get("items") or [])[:6]):
                    chain += (f",drawtext=text='{_drawtext_escape(chr(8226) + ' ' + str(it))}':expansion=none"
                              f"{_fontfile_opt()}:fontcolor=white:fontsize={max(22, min(w, h) // 26)}:"
                              f"x=(w-text_w)/2:y=h*{0.42 + ii * 0.04:.3f}:{en}")
            else:
                body = _drawtext_escape(g.get("text") or ("QR" if kind == "qr" else ""))
                if body and body != title:
                    chain += (f",drawtext=text='{body}':expansion=none{_fontfile_opt()}:fontcolor=white:"
                              f"fontsize={max(26, min(w, h) // 18)}:x=(w-text_w)/2:y=h*0.47:{alpha}:{en}")
        filters.append(f"{vfinal}{chain}[vgfx{gi}]")
        vfinal = f"[vgfx{gi}]"
    # v1.8 sign-language reserved area (honest placeholder, not translation)
    if (project.get("accessibility") or {}).get("signLanguageReserved"):
        filters.append(
            f"{vfinal}drawbox=x=iw*0.68:y=ih*0.62:w=iw*0.28:h=ih*0.28:color=white@0.9:t=4,"
            f"drawtext=text='Sign language reserved':expansion=none{_fontfile_opt()}:fontcolor=white:fontsize={max(18,w//36)}:"
            f"x=w*0.70:y=h*0.64:box=1:boxcolor=black@0.55[vsign]")
        vfinal = "[vsign]"
    # v1.9 brand logo really embedded (file must sit in media-dir)
    logo_src = find_media({"name": brand.get("logoName")}, media_dir) if brand.get("logoName") else None
    if logo_src:
        plan = logo_overlay_plan(brand, w, h)
        inputs += ["-loop", "1", "-t", str(max(0.1, total_dur)), "-i", logo_src]
        filters.append(
            f"[{input_index}:v]scale={plan['w']}:-1,format=yuva420p,"
            f"colorchannelmixer=aa={plan['opacity']}[logo]")
        input_index += 1
        filters.append(f"{vfinal}[logo]overlay={plan['x']}:{plan['y']}:eof_action=pass[vlogo]")
        vfinal = "[vlogo]"
    afinal = "[acat]"
    repair = (project.get("audioRepair") or {})
    repair_preset = repair.get("preset") or (project.get("audioRepairV19") or {}).get("preset")
    if repair_preset:
        filters.append(f"{afinal}{audio_repair_chain(repair_preset)}[arepair]")
        afinal = "[arepair]"
    if denoise or repair.get("denoise"):
        filters.append(f"{afinal}highpass=f=80,afftdn=nf=-25[aden]"); afinal = "[aden]"
    if dereverb or repair.get("dereverb"):
        filters.append(f"{afinal}afftdn=nf=-20,acompressor=threshold=-18dB:ratio=2:attack=5:release=120[arev]")
        afinal = "[arev]"
    # background music with sidechain ducking (real ffmpeg sidechaincompress)
    music = project.get("music") or {}
    music_src = find_media({"name": music.get("name")}, media_dir) if music.get("name") else None
    if music_src:
        trim_start = float(music.get("trimStart") or 0)
        loop_sec = float(music.get("loopSec") or 0)
        xfade = max(0.0, min(10.0, float(music.get("loopCrossfade") or 0)))
        true_loop = loop_sec > xfade + 1 and xfade > 0 and total_dur > loop_sec
        inputs += ((["-ss", str(trim_start)] if trim_start else []) +
                   ([] if true_loop else ["-stream_loop", "-1"]) + ["-i", music_src])
        mvol = music.get("volume", 0.35)
        mus_fade = ""
        if xfade and total_dur > xfade * 2 and not true_loop:
            mus_fade = f",afade=t=in:st=0:d={xfade},afade=t=out:st={total_dur - xfade:.2f}:d={xfade}"
        if true_loop:
            # v1.9 true crossfade at every loop boundary via acrossfade chain
            step = loop_sec - xfade
            repeats = min(24, int((total_dur - loop_sec) / step) + 2)
            split_labels = "".join(f"[musrep{k}]" for k in range(repeats))
            filters.append(f"[{input_index}:a]aresample=48000,atrim=0:{loop_sec:.2f},"
                           f"asetpts=PTS-STARTPTS,asplit={repeats}{split_labels}")
            cur = "[musrep0]"
            for k in range(1, repeats):
                filters.append(f"{cur}[musrep{k}]acrossfade=d={xfade:.2f}:c1=tri:c2=tri[musx{k}]")
                cur = f"[musx{k}]"
            filters.append(f"{cur}atrim=0:{total_dur:.2f},asetpts=PTS-STARTPTS,volume={mvol}[mus]")
        if not true_loop:
            filters.append(f"[{input_index}:a]aresample=48000,volume={mvol}{mus_fade}[mus]")
        if music.get("duck", True):
            filters.append(f"{afinal}asplit[voice][sc]")
            filters.append("[mus][sc]sidechaincompress=threshold=0.02:ratio=8:attack=20:release=300[mduck]")
            filters.append("[voice][mduck]amix=inputs=2:duration=first:dropout_transition=0[amix]")
            afinal = "[amix]"
        else:
            filters.append(f"{afinal}[mus]amix=inputs=2:duration=first:dropout_transition=0[amix]")
            afinal = "[amix]"
        input_index += 1
    for si, mark in enumerate((project.get("music") or {}).get("sfxMarks") or []):
        sfx_src = find_media({"name": mark.get("name")}, media_dir) if mark.get("name") else None
        if not sfx_src:
            continue
        delay_ms = int(max(0.0, float(mark.get("t") or 0)) * 1000)
        inputs += ["-i", sfx_src]
        filters.append(f"[{input_index}:a]aresample=48000,adelay={delay_ms}|{delay_ms},volume=0.7[sfx{si}]")
        filters.append(f"{afinal}[sfx{si}]amix=inputs=2:duration=first:dropout_transition=0[asfx{si}]")
        afinal = f"[asfx{si}]"
        input_index += 1
    for ni, seg in enumerate(project.get("narration") or []):
        narr_src = find_media({"name": seg.get("assetName")}, media_dir) if seg.get("assetName") else None
        if not narr_src:
            continue
        delay_ms = int(max(0.0, float(seg.get("start") or 0)) * 1000)
        gain = max(-12.0, min(12.0, float(seg.get("gainDb") or 0)))
        inputs += ["-i", narr_src]
        filters.append(f"[{input_index}:a]aresample=48000,adelay={delay_ms}|{delay_ms},"
                       f"volume={gain:.1f}dB[narr{ni}]")
        filters.append(f"{afinal}[narr{ni}]amix=inputs=2:duration=first:dropout_transition=0[anarr{ni}]")
        afinal = f"[anarr{ni}]"
        input_index += 1
    if (loudnorm or repair.get("loudnorm")) and not repair_preset:
        filters.append(f"{afinal}loudnorm=I=-16:TP=-1.5:LRA=11[aout]"); afinal = "[aout]"
    argv = ["ffmpeg", "-y", *inputs, "-filter_complex", ";".join(filters),
            "-map", vfinal, "-map", afinal]
    if tracks and soft_subs and workdir:
        for j, tr in enumerate(tracks):
            p = os.path.join(workdir, f"sub{j}.srt")
            with open(p, "w", encoding="utf-8") as fh:
                fh.write(cues_to_srt(tr["cues"]))
            sub_files.append(p)
            argv += ["-i", p]
        # NOTE: extra inputs after filter_complex are accepted by ffmpeg; map each sub stream
        base = input_index
        for j, tr in enumerate(tracks):
            argv += ["-map", f"{base+j}:0", f"-metadata:s:s:{j}", f"language={tr.get('lang','und')}"]
        argv += ["-c:s", "mov_text" if out_path.lower().endswith(".mp4") else "srt"]
    ext = os.path.splitext(out_path)[1].lower()
    mbps = estimate_mbps(project.get("format", "9:16"), project.get("quality", "1080p"),
                         fps, project.get("tier", "standard"))
    if ext == ".webm":
        argv += ["-c:v", "libvpx-vp9", "-b:v", f"{mbps}M", "-r", str(fps), "-c:a", "libopus"]
    else:
        argv += ["-c:v", "libx264", "-preset", "medium", "-b:v", f"{mbps}M",
                 "-maxrate", f"{mbps * 1.5:.2f}M", "-bufsize", f"{mbps * 2:.2f}M",
                 "-r", str(fps), "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k"]
    argv += ["-movflags", "+faststart"] if ext == ".mp4" else []
    argv.append(out_path)
    return argv, sub_files

def estimate_offset(env_a, env_b, step=0.1, max_lag=60.0):
    """Cross-correlate RMS envelopes [(t,rms)] -> (offset_sec_b_vs_a, confidence)."""
    def resample(env):
        m = {}
        for t, rms in env:
            k = round(t / step); m[k] = max(m.get(k, 0), rms)
        return m
    A, B = resample(env_a), resample(env_b)
    if len(A) < 5 or len(B) < 5:
        return 0.0, 0.0
    best_lag, best = 0, -1.0
    max_k = int(max_lag / step)
    for lag in range(-max_k, max_k + 1):
        dot = na = nb = 0.0; n = 0
        for k, v in A.items():
            w = B.get(k + lag)
            if w is None: continue
            dot += v * w; na += v * v; nb += w * w; n += 1
        if n < 5 or not na or not nb: continue
        score = dot / math.sqrt(na * nb) * math.sqrt(n / max(len(A), len(B)))  # overlap-weighted
        if score > best: best, best_lag = score, lag
    return round(best_lag * step, 2), round(max(0.0, best), 3)

def energies_from_audio(path, hop_sec=0.1):
    if not shutil.which("ffmpeg"):
        raise RuntimeError("未找到 FFmpeg，無法分析波形。")
    sr = 22050
    raw = subprocess.run(["ffmpeg","-v","error","-i",path,"-ac","1","-ar",str(sr),"-f","s16le","-"],
                         capture_output=True, check=True).stdout
    samples = array.array("h"); samples.frombytes(raw[:len(raw)//2*2])
    hop = int(sr * hop_sec); out = []
    for i in range(0, len(samples), hop):
        chunk = samples[i:i+hop]
        if chunk:
            out.append((i/sr, math.sqrt(sum(x*x for x in chunk)/len(chunk))/32768))
    return out

def _xml_esc(s):
    return (str(s or "").replace("&","&amp;").replace("<","&lt;").replace(">","&gt;").replace('"',"&quot;"))

def build_fcpxml(project):
    """FCPXML subset: spine clips only (honest subset)."""
    w, h = dims(project.get("format","9:16"), project.get("quality","1080p"))
    t = 0.0; lines = []
    for c in project.get("clips") or []:
        d = max(0.1, (c.get("out",0)-c.get("in",0))/(c.get("speed") or 1))
        lines.append(f'      <asset-clip name="{_xml_esc(c.get("name"))}" offset="{t:.2f}s" '
                     f'start="{c.get("in",0):.2f}s" duration="{d:.2f}s"/>')
        t += d
    title = _xml_esc(project.get("title") or "EssenceCut")
    return ('<?xml version="1.0" encoding="UTF-8"?>\n'
            '<!-- EssenceCut FCPXML subset: spine clips only -->\n'
            f'<fcpxml version="1.10"><resources><format id="r1" width="{w}" height="{h}" '
            f'frameDuration="1/30s"/></resources><library><event name="{title}">'
            f'<project name="{title}"><sequence format="r1" duration="{t:.2f}s"><spine>\n'
            + "\n".join(lines) + '\n    </spine></sequence></project></event></library></fcpxml>\n')

def build_premiere_xml(project):
    """Premiere xmeml subset: video track clips only."""
    w, h = dims(project.get("format","9:16"), project.get("quality","1080p"))
    frame = 0; lines = []
    for i, c in enumerate(project.get("clips") or []):
        d = round(max(0.1,(c.get("out",0)-c.get("in",0))/(c.get("speed") or 1))*30)
        lines.append(f'        <clipitem id="clip{i}"><name>{_xml_esc(c.get("name"))}</name>'
                     f'<start>{frame}</start><end>{frame+d}</end>'
                     f'<in>{round(c.get("in",0)*30)}</in><out>{round(c.get("out",0)*30)}</out></clipitem>')
        frame += d
    title = _xml_esc(project.get("title") or "EssenceCut")
    return ('<?xml version="1.0" encoding="UTF-8"?>\n'
            '<!-- EssenceCut Premiere xmeml subset: video track only -->\n'
            f'<xmeml version="5"><sequence><name>{title}</name><rate><timebase>30</timebase></rate>'
            f'<media><video><format><samplecharacteristics><width>{w}</width><height>{h}</height>'
            '</samplecharacteristics></format><track>\n' + "\n".join(lines) +
            '\n      </track></video></media></sequence></xmeml>\n')

def proxy_command(src, out_path, max_long=854):
    """Low-res proxy render command (original kept for export)."""
    vf = f"scale='if(gt(iw,ih),{max_long},-2)':'if(gt(iw,ih),-2,{max_long})'"
    return ["ffmpeg","-y","-i",src,"-vf",vf,"-c:v","libx264","-preset","veryfast",
            "-crf","28","-c:a","aac","-b:a","96k",out_path]


# ---------- v1.3 autopilot draft: watch folder, highlight draft reports ----------
VIDEO_EXTS = (".mp4", ".mov", ".mkv", ".webm", ".m4v", ".avi")
WATCH_STATE = ".essencecut-watch.json"

def probe_duration(path):
    """ffprobe duration seconds; None when unavailable (honest, no guessing)."""
    if not shutil.which("ffprobe"):
        return None
    try:
        r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                            "-of", "json", path], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=30)
        return float(json.loads(r.stdout)["format"]["duration"])
    except Exception:
        return None

def highlight_draft(name, duration, target_sec=60, segments=5):
    """Uniform-sampling highlight draft plan (labelled draft, needs review)."""
    plan = {"source": name, "durationSec": duration, "targetSec": target_sec,
            "segments": segments, "status": "draft-needs-review",
            "note": "autopilot-draft-never-auto-publish-approve-each-post"}
    if duration and duration > 0:
        seg = min(30.0, target_sec / max(1, segments))
        plan["candidates"] = [
            {"start": round(max(0.0, duration * (i + 0.5) / segments - seg / 2), 2),
             "end": round(min(duration, duration * (i + 0.5) / segments + seg / 2), 2),
             "reason": "均勻取樣草稿（匯入字幕/逐字稿可提升準確度）"}
            for i in range(segments)]
    else:
        plan["candidates"] = []
        plan["note"] += "; duration-unknown-no-ffprobe-or-unreadable"
    return plan

def draft_markdown(plan):
    lines = [f"# 精華草稿：{plan['source']}", "",
             f"- 時長：{plan['durationSec'] if plan['durationSec'] else '未知（冇 ffprobe 或讀唔到）'} 秒",
             f"- 目標：{plan['targetSec']} 秒／{plan['segments']} 段",
             "- 狀態：草稿，要人手檢視；唔自動發布，逐次批准先公開。", "", "## 候選片段"]
    for i, c in enumerate(plan["candidates"], 1):
        lines.append(f"{i}. {c['start']}s – {c['end']}s（{c['reason']}）")
    if not plan["candidates"]:
        lines.append("（未有候選：時長未知，請喺 WebApp 匯入再剪）")
    return "\n".join(lines) + "\n"

def watch_scan(folder, out_dir=None, target_sec=60, segments=5):
    """One scan pass: new/changed videos -> draft JSON+MD reports. Returns list."""
    out_dir = out_dir or os.path.join(folder, "essencecut-drafts")
    os.makedirs(out_dir, exist_ok=True)
    state_path = os.path.join(out_dir, WATCH_STATE)
    state = {}
    if os.path.isfile(state_path):
        try:
            state = json.load(open(state_path, encoding="utf-8"))
        except Exception:
            state = {}
    made = []
    for name in sorted(os.listdir(folder)):
        path = os.path.join(folder, name)
        if not os.path.isfile(path) or not name.lower().endswith(VIDEO_EXTS):
            continue
        sig = f"{os.path.getsize(path)}:{int(os.path.getmtime(path))}"
        if state.get(name) == sig:
            continue
        plan = highlight_draft(name, probe_duration(path), target_sec, segments)
        stem = os.path.splitext(name)[0]
        json_path = os.path.join(out_dir, stem + "-draft.json")
        md_path = os.path.join(out_dir, stem + "-draft.md")
        with open(json_path, "w", encoding="utf-8") as fh:
            fh.write(json.dumps(plan, ensure_ascii=False, indent=2))
        with open(md_path, "w", encoding="utf-8") as fh:
            fh.write(draft_markdown(plan))
        state[name] = sig
        made.append({"source": name, "json": json_path, "md": md_path})
    with open(state_path, "w", encoding="utf-8") as fh:
        fh.write(json.dumps(state, ensure_ascii=False, indent=2))
    return made

def watch_folder(folder, once=False, interval=30, out_dir=None, target_sec=60, segments=5):
    import time as _time
    if not os.path.isdir(folder):
        print(f"監察資料夾唔存在：{folder}", file=sys.stderr)
        return 2
    while True:
        made = watch_scan(folder, out_dir=out_dir, target_sec=target_sec, segments=segments)
        for m in made:
            print(f"草稿已生成：{m['source']} -> {m['md']}（唔自動發布）")
        if once:
            print(f"掃描完成：{len(made)} 條新草稿")
            return 0
        _time.sleep(max(5, interval))


# --- v1.4: topic-to-video plan / one settings file / proxy guide / portable ---
VOICES = {
    "zh-HK-HiuMaanNeural": "廣東話女聲 HiuMaan (Edge TTS, free)",
    "zh-HK-HiuGaaiNeural": "廣東話女聲 HiuGaai (Edge TTS, free)",
    "zh-HK-WanLungNeural": "廣東話男聲 WanLung (Edge TTS, free)",
    "zh-CN-XiaoxiaoNeural": "普通話女聲 Xiaoxiao (Edge TTS, free)",
    "zh-TW-HsiaoChenNeural": "台灣國語女聲 HsiaoChen (Edge TTS, free)",
    "en-US-AriaNeural": "English Aria (Edge TTS, free)",
}

def topic_plan(topic, keywords="", target_sec=60, segments=0, voice="zh-HK-HiuMaanNeural",
               voice_rate=1.0, fmt="9:16"):
    """Original local template plan (pattern inspired by topic-to-video tools; no copied code).
    Stock/voice are guided: own free key or manual download, no bundled shared key."""
    topic = (topic or "").strip()
    if not topic:
        raise ValueError("topic-required")
    kws = [k.strip() for k in keywords.replace("，", ",").split(",") if k.strip()]
    seg = segments or max(3, round(target_sec / 12))
    seg = max(2, min(30, seg))
    rate = max(0.5, min(2.0, float(voice_rate)))
    hooks = [f"你有冇諗過，{topic}其實可以好簡單？", f"三分鐘，同你講清{topic}。",
             f"好多人對{topic}都有個誤會，今日一次講明。", f"由今日開始，{topic}唔使再估估下。"]
    lines = []
    for i in range(seg):
        beat = "開頭" if i == 0 else "結尾" if i == seg - 1 else ["背景", "重點一", "重點二", "例子", "方法", "提醒"][min(i, 5)]
        if i == 0:
            text = hooks[0]
        elif i == seg - 1:
            text = f"記住：{topic}，最緊要係開始行第一步。留言話我知你嘅想法。"
        elif beat == "例子":
            text = f"舉個例，日常生活中{topic}最常見嘅情況，係我哋成日忽略細節。"
        elif beat == "方法":
            text = f"方法好簡單：先定目標，再拆細步，每日做少少，{topic}就會見到進展。"
        else:
            text = f"講到{topic}，第{i}個重點係：先理解，再行動，最後檢討。"
        kw = kws[i % len(kws)] if kws else topic
        lines.append({"index": i, "beat": beat, "text": text, "keyword": kw,
                      "targetSec": round(target_sec / seg, 1),
                      "stock": {"pexels": "https://www.pexels.com/search/videos/" + kw + "/",
                                "pixabay": "https://pixabay.com/videos/search/" + kw + "/"}})
    return {"ok": True, "topic": topic, "keywords": kws, "targetSec": target_sec,
            "segments": seg, "format": fmt, "hooks": hooks, "lines": lines,
            "voice": {"id": voice, "label": VOICES.get(voice, voice), "rate": rate,
                      "edgeRate": f"{round((rate-1)*100):+d}%",
                      "note": "Edge TTS free, no key; verify language by listening, not by name"},
            "note": "local template draft - edit before use; stock: own free key or manual "
                    "download, check each asset licence; no bundled shared API key"}

def topic_markdown(plan):
    out = [f"# 主題出片計劃：{plan['topic']}", "",
           f"- 時長 {plan['targetSec']}s｜{plan['segments']} 段｜{plan['format']}",
           f"- 配音 {plan['voice']['label']} 語速 {plan['voice']['rate']}×（{plan['voice']['edgeRate']}）",
           "- 素材：Pexels/Pixabay 自己下載或自己免費 Key，逐條核對授權；唔用共享 Key", ""]
    for l in plan["lines"]:
        out += [f"## {l['index']+1}. {l['beat']}（關鍵詞：{l['keyword']}）", l["text"],
                f"- Pexels: {l['stock']['pexels']}", f"- Pixabay: {l['stock']['pixabay']}", ""]
    return "\n".join(out)

def load_config(path):
    """One settings file: JSON or simple TOML (key = value). Keys/secrets are dropped."""
    text = open(path, encoding="utf-8").read()
    if path.endswith(".json"):
        data = json.loads(text)
        settings = data.get("settings", data) if isinstance(data, dict) else {}
    else:
        settings = {}
        for raw in text.splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or line.startswith("[") or "=" not in line:
                continue
            k, v = [x.strip() for x in line.split("=", 1)]
            if v.startswith('"') and v.endswith('"'):
                v = v[1:-1]
            elif v in ("true", "false"):
                v = v == "true"
            else:
                try:
                    v = float(v) if "." in v else int(v)
                except ValueError:
                    pass
            settings[k.split(".")[-1]] = v
    drop = ("key", "token", "secret", "password", "pin", "__")
    return {k: v for k, v in settings.items()
            if not any(d in k.lower() for d in drop)}

def proxy_env(url):
    """Validate a proxy URL for slow stock downloads; never store/echo passwords."""
    from urllib.parse import urlparse
    u = urlparse((url or "").strip())
    if u.scheme not in ("http", "https", "socks5") or not u.hostname:
        raise ValueError("proxy must be http://, https:// or socks5:// host[:port]")
    safe = f"{u.scheme}://{u.hostname}" + (f":{u.port}" if u.port else "")
    return {"HTTP_PROXY": safe, "HTTPS_PROXY": safe, "safeUrl": safe,
            "hadPassword": bool(u.password)}

# ===== v1.5 長片精華剪接台 (desktop essence mode) =====
def parse_keywords(text):
    if isinstance(text, (list, tuple)):
        return list(dict.fromkeys(str(x).strip() for x in text if str(x).strip()))
    import re as _re
    return list(dict.fromkeys(x.strip() for x in _re.split(r"[,，、;；\n]+", text or "") if x.strip()))

def parse_srt(text):
    cues = []
    for block in (text or "").replace("\r", "").split("\n\n"):
        lines = [l for l in block.split("\n") if l.strip()]
        ti = next((i for i, l in enumerate(lines) if "-->" in l), -1)
        if ti < 0:
            continue
        def _t(s):
            s = s.strip().replace(",", ".")
            parts = [float(x) for x in s.split(":")]
            v = 0.0
            for p in parts:
                v = v * 60 + p
            return v
        a, b = lines[ti].split("-->")
        txt = " ".join(lines[ti + 1:]).strip()
        if txt:
            cues.append({"start": _t(a), "end": _t(b), "text": txt})
    return cues

_EMOTION = ["重要", "關鍵", "記住", "原來", "終於", "秘訣", "方法", "感恩", "盼望", "信心", "恩典", "金句", "重點", "結論", "所以"]

def score_text(text, must, priority, avoid):
    low = (text or "").lower()
    def _hit(k):
        variants = {k, k.replace("關鍵", "关键"), k.replace("关键", "關鍵"),
                    k.replace("聖經", "圣经"), k.replace("圣经", "聖經"),
                    k.replace("重點", "重点"), k.replace("重点", "重點")}
        return any(v.lower() in low for v in variants)
    must_hits = [k for k in must if _hit(k)]
    pri_hits = [k for k in priority if _hit(k)]
    avoid_hits = [k for k in avoid if _hit(k)]
    emotion = sum(1 for w in _EMOTION if w in (text or ""))
    parts = {"must": len(must_hits) * 100, "priority": len(pri_hits) * 35,
             "emotion": min(24, emotion * 6),
             "sentence": 8 if (text or "").strip().endswith(("。", "！", "？", "!", "?")) else 0,
             "avoid": len(avoid_hits) * -200}
    return sum(parts.values()), parts, must_hits, pri_hits, avoid_hits

MODE_SIGNALS = {"sermon": "金句,經文,聖經,恩典,信心,應用,禱告",
                "teaching": "步驟,方法,例子,例如,重點,練習,總結",
                "interview": "我認為,經歷,故事,最難忘"}
def pick_essence(sources, total_sec=60, seg_count=5, min_seg=3, max_seg=60,
                 must="", priority="", avoid="", mode="general"):
    """Explainable cross-source highlight picker (mirrors core.js pickEssence).
    sources: [{id,name,dur,cues}] -> dict with segments/backups/missingMust."""
    must_k, pri_k, avoid_k = parse_keywords(must), parse_keywords(priority) + parse_keywords(MODE_SIGNALS.get(mode, "")), parse_keywords(avoid)
    total_sec = max(5, min(3600, float(total_sec)))
    seg_count = max(1, min(50, int(seg_count)))
    avg = total_sec / seg_count
    pool = []
    for src in sources:
        dur = float(src.get("dur") or 0)
        cues = sorted([c for c in (src.get("cues") or []) if c["end"] > c["start"]],
                      key=lambda c: c["start"])
        def mk(start, end, texts, cue_list, label=None):
            start = max(0.0, min(start, max(0.0, dur - 0.5)))
            end = max(start + 0.5, min(end, dur or end))
            if end - start < min(min_seg, dur or min_seg) * 0.6:
                return
            text = " ".join(texts)
            score, parts, mh, ph, ah = score_text(text, must_k, pri_k, avoid_k)
            if ah:
                return
            pool.append({"sourceId": src["id"], "sourceName": src.get("name", ""),
                         "start": round(start, 2), "end": round(end, 2),
                         "dur": round(end - start, 2), "text": text, "cues": cue_list,
                         "score": score, "breakdown": parts, "mustHits": mh,
                         "priorityHits": ph,
                         "reasons": [label] if label else
                         ([f"必有重點字：{'、'.join(mh)}"] if mh else []) +
                         ([f"優先主題：{'、'.join(ph)}"] if ph else [])})
        if not cues:
            if dur:
                step = max(avg, dur / 24)
                s = 0.0
                while s + min(avg, dur) <= dur + 0.01:
                    mk(s, min(dur, s + avg), [], [], "無逐字稿：均勻取樣")
                    s += step
                if not pool:
                    mk(0, dur, [], [], "無逐字稿：全段取樣")
            continue
        for i, cue in enumerate(cues):
            end, j = cue["end"], i
            while end - cue["start"] < avg and j + 1 < len(cues) and cues[j + 1]["end"] - cue["start"] <= max_seg:
                j += 1
                end = cues[j]["end"]
            if end - cue["start"] > max_seg:
                end = cue["start"] + max_seg
            lst = cues[i:j + 1]
            mk(cue["start"], end, [c["text"] for c in lst], lst)
    # dedupe near-identical
    pool.sort(key=lambda c: -c["score"])
    dedup = []
    for c in pool:
        if not any(d["sourceId"] == c["sourceId"] and abs(d["start"] - c["start"]) < 1
                   and abs(d["end"] - c["end"]) < 1 for d in dedup):
            dedup.append(c)
    pool = dedup
    def overlaps(a, b):
        return a["sourceId"] == b["sourceId"] and a["start"] < b["end"] - 0.05 and b["start"] < a["end"] - 0.05
    chosen = []
    uncovered = set(must_k)
    while uncovered and len(chosen) < seg_count:
        cand = [c for c in pool if c not in chosen
                and any(k in uncovered for k in c["mustHits"])
                and not any(overlaps(x, c) for x in chosen)]
        if not cand:
            break
        cand.sort(key=lambda c: (-len([k for k in c["mustHits"] if k in uncovered]), -c["score"]))
        chosen.append(cand[0])
        uncovered -= set(cand[0]["mustHits"])
    while len(chosen) < seg_count:
        best, best_val = None, None
        for c in pool:
            if c in chosen or any(overlaps(x, c) for x in chosen):
                continue
            same_src = sum(1 for x in chosen if x["sourceId"] == c["sourceId"])
            val = c["score"] - same_src * 4
            if best_val is None or val > best_val:
                best, best_val = c, val
        if best is None:
            break
        chosen.append(best)
    order = {s["id"]: i for i, s in enumerate(sources)}
    chosen.sort(key=lambda c: (order.get(c["sourceId"], 0), c["start"]))
    segs = [dict(c) for c in chosen]
    src_dur = {s["id"]: float(s.get("dur") or 0) for s in sources}
    diff = total_sec - sum(s["end"] - s["start"] for s in segs)
    for _ in range(4):
        if abs(diff) <= 0.05:
            break
        for i, s in enumerate(segs):
            if abs(diff) <= 0.05:
                break
            share = diff / (len(segs) - i)
            if share > 0:
                room = min(max_seg - (s["end"] - s["start"]), src_dur[s["sourceId"]] - s["end"])
                for j, x in enumerate(segs):
                    if j != i and x["sourceId"] == s["sourceId"] and x["start"] >= s["end"]:
                        room = min(room, x["start"] - s["end"])
                add = max(0.0, min(share, room))
                s["end"] = round(s["end"] + add, 2)
                diff -= add
            else:
                cut = max(0.0, min(-share, (s["end"] - s["start"]) - min_seg))
                s["end"] = round(s["end"] - cut, 2)
                diff += cut
            s["dur"] = round(s["end"] - s["start"], 2)
    # v1.6 sentence-boundary snap
    src_cues = {s["id"]: sorted(s.get("cues") or [], key=lambda c: c["start"]) for s in sources}
    for seg in segs:
        bounds = [c["end"] for c in src_cues.get(seg["sourceId"], [])
                  if seg["start"] + min_seg <= c["end"] <= seg["start"] + max_seg]
        if bounds:
            nearest = min(bounds, key=lambda e: abs(e - seg["end"]))
            clash = any(x is not seg and x["sourceId"] == seg["sourceId"]
                        and seg["start"] < x["end"] and x["start"] < nearest for x in segs)
            if not clash and abs(nearest - seg["end"]) <= 3:
                seg["end"] = round(nearest, 2)
                seg["dur"] = round(seg["end"] - seg["start"], 2)
    found = sorted({k for s in segs for k in s["mustHits"]})
    missing = [k for k in must_k if k not in found]
    backups = [c for c in pool if c not in chosen and not any(overlaps(s, c) for s in segs)][:12]
    return {"segments": segs, "backups": backups, "foundMust": found,
            "missingMust": missing,
            "actualSec": round(sum(s["end"] - s["start"] for s in segs), 2),
            "targetSec": total_sec, "segCount": seg_count}

def retime_cues(segments):
    out, offset = [], 0.0
    for s in segments:
        for c in s.get("cues") or []:
            a, b = max(c["start"], s["start"]), min(c["end"], s["end"])
            if b - a >= 0.1:
                out.append({"start": round(a - s["start"] + offset, 2),
                            "end": round(b - s["start"] + offset, 2), "text": c["text"]})
        offset += s["end"] - s["start"]
    return sorted(out, key=lambda c: c["start"])

def cues_to_ass_highlight(cues, keywords, w=1080, h=1920):
    kws = sorted(parse_keywords(keywords), key=len, reverse=True)
    def at(s):
        s = max(0.0, float(s))
        return f"{int(s//3600)}:{int(s%3600//60):02d}:{int(s%60):02d}.{int(round((s-int(s))*100)):02d}"
    head = ("[Script Info]\nTitle: EssenceCut\nScriptType: v4.00+\n"
            f"PlayResX: {w}\nPlayResY: {h}\n\n[V4+ Styles]\n"
            "Format: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, BackColour, Bold, Alignment, MarginV, Outline, Shadow\n"
            f"Style: Default,Noto Sans TC,{max(28, min(w, h) // 24)},&H00FFFFFF,&H00000000,&H80000000,1,2,60,2,1\n\n[Events]\n"
            "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n")
    lines = []
    for c in cues:
        text = c["text"]
        for k in kws:
            text = text.replace(k, "{\\c&H00E6FF&\\b1}" + k + "{\\c&H00FFFFFF&}")
        lines.append(f"Dialogue: 0,{at(c['start'])},{at(c['end'])},Default,,0,0,0,,{text}")
    return head + "\n".join(lines) + "\n"

SUB_ANIM_ASS_V23 = {
    "none": "", "pop-word": r"\fad(60,40)\fscx112\fscy112\t(0,140,\fscx100\fscy100)",
    "typewriter": r"\fad(40,40)",
    "slide-up": r"\move(960,1760,960,1680,0,220)\fad(120,60)",
    "keyword-zoom": r"\fad(80,50)\fscx104\fscy104\t(0,180,\fscx100\fscy100)"}
SPEAKER_COLORS_V23 = ["&H00FFFFFF", "&H0000E6FF", "&H009AFC7C", "&H00FCD37D", "&H00A4F9FD", "&H0074BAFD"]

def speaker_ass_color(speaker):
    if not speaker:
        return SPEAKER_COLORS_V23[0]
    h = 0
    for ch in str(speaker):
        h = (h * 31 + ord(ch)) & 0xFFFFFFFF
    return SPEAKER_COLORS_V23[1 + h % (len(SPEAKER_COLORS_V23) - 1)]

def cues_to_ass_multi(tracks, keywords, w=1080, h=1920, anim=None, reduce_motion=False):
    """Merge visible tracks into one ASS; positions split top/middle/bottom."""
    kws = sorted(parse_keywords(keywords), key=len, reverse=True)
    def at(sec):
        sec = max(0.0, float(sec))
        return f"{int(sec//3600)}:{int(sec%3600//60):02d}:{int(sec%60):02d}.{int(round((sec-int(sec))*100)):02d}"
    fs = max(28, min(w, h) // 24)
    head = ("[Script Info]\nTitle: EssenceCut\nScriptType: v4.00+\n"
            f"PlayResX: {w}\nPlayResY: {h}\n\n[V4+ Styles]\n"
            "Format: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, BackColour, Bold, Alignment, MarginV, Outline, Shadow\n")
    aligns = {"bottom": 2, "middle": 5, "top": 8}
    for j, tr in enumerate(tracks):
        st = tr.get("style") or {}
        pos = st.get("position") or ("bottom" if j == 0 else "top" if j == 1 else "middle")
        head += (f"Style: T{j},Noto Sans TC,{fs},&H00FFFFFF,&H00000000,&H80000000,1,"
                 f"{aligns.get(pos, 2)},{max(40, h // 16)},2,1\n")
    head += ("\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n")
    lines = []
    for j, tr in enumerate(tracks):
        for c in tr.get("cues") or []:
            text = str(c["text"]).replace("\n", "\\N")
            for k in kws:
                text = text.replace(k, "{\\c&H00E6FF&\\b1}" + k + "{\\c&H00FFFFFF&}")
            tag = r"\fad(80,80)" if reduce_motion else SUB_ANIM_ASS_V23.get(anim or "none", "")
            colour = speaker_ass_color(c.get("speaker"))
            prefix = "{" + tag + r"\c" + colour + "}" if (tag or c.get("speaker")) else ""
            lines.append(f"Dialogue: {j},{at(c['start'])},{at(c['end'])},T{j},"
                         f"{str(c.get('speaker') or '').replace(',', ' ')},0,0,0,,{prefix}{text}")
    return head + "\n".join(lines) + "\n"

def estimate_mbps(ratio, quality, fps=30, tier="standard"):
    w, h = dims(ratio, quality)
    bpp = {"high": 0.14, "small": 0.05}.get(tier, 0.09)
    return round(w * h * fps * bpp / 1e6 + 0.16, 2)

def essence_project(video_paths, total_sec=60, seg_count=5, min_seg=3, max_seg=60,
                    must="", priority="", avoid="", ratio="9:16", quality="1080p",
                    fps=30, tier="standard", title="EssenceCut 精華",
                    transcribe=False, asr_lang="yue", asr_model="small", asr_chunk_sec=600,
                    transcribe_fn=None, mode="general"):
    """Probe videos (+ sidecar .srt with same basename), pick highlights,
    return (project_dict, report). Rendering is build_command's job."""
    sources = []
    for i, path in enumerate(video_paths):
        dur = probe_duration(path) or 0
        cues = []
        sidecar = os.path.splitext(path)[0] + ".srt"
        if os.path.isfile(sidecar):
            cues = parse_srt(open(sidecar, encoding="utf-8", errors="ignore").read())
        elif transcribe:
            cache = os.path.splitext(path)[0] + ".essencecut.srt"
            if os.path.isfile(cache):
                cues = parse_srt(open(cache, encoding="utf-8", errors="ignore").read())
            else:
                state = os.path.splitext(path)[0] + ".essencecut-asr.json"
                cues = transcribe_cues(path, lang=asr_lang, model=asr_model,
                                       chunk_sec=asr_chunk_sec, state_path=state,
                                       backend_fn=transcribe_fn)
                with open(cache, "w", encoding="utf-8") as fh:
                    fh.write(cues_to_srt(cues))
        sources.append({"id": f"src{i}", "name": os.path.basename(path),
                        "path": path, "dur": dur, "cues": cues})
    report = pick_essence(sources, total_sec, seg_count, min_seg, max_seg, must, priority, avoid, mode=mode)
    by_id = {s["id"]: s for s in sources}
    clips = [{"id": f"clip{i}", "mediaId": seg["sourceId"],
              "name": by_id[seg["sourceId"]]["path"], "source": seg["sourceName"],
              "kind": "video", "in": seg["start"], "out": seg["end"],
              "srcDur": by_id[seg["sourceId"]]["dur"], "speed": 1, "volume": 1,
              "muted": False, "fadeIn": 0.2, "fadeOut": 0.2,
              "title": "、".join(seg["mustHits"]), "text": seg["text"]}
             for i, seg in enumerate(report["segments"])]
    cues = retime_cues(report["segments"])
    project = {"version": "1.7.0", "title": title, "format": ratio, "quality": quality,
               "fps": fps, "tier": tier, "fit": "cover", "clips": clips,
               "subTracks": ([{"id": "track0", "lang": "zh-Hant", "visible": True,
                               "style": {"size": 44, "color": "#ffffff", "position": "bottom"},
                               "cues": cues}] if cues else []),
               "essence": {"must": must, "priority": priority, "avoid": avoid,
                           "highlight": True, "subMode": "both"},
               "highlightKw": True, "filter": {"brightness": 1.05, "contrast": 1.05, "saturate": 1.1},
               "transition": "fade", "music": {"name": "", "volume": 0.35, "duck": True}}
    return project, report


# ---------- v1.7 batch variants / publish pack / privacy ----------
def safe_stem(name):
    s = re.sub(r"\.[a-z0-9]{2,5}$", "", str(name or "essencecut"), flags=re.I)
    s = re.sub(r'[\\/:*?"<>|]+', "-", s)
    s = re.sub(r"\s+", "-", s)
    s = re.sub(r"-+", "-", s).strip("-")[:60]
    return s or "essencecut"

def variant_jobs(project, ratios=None, qualities=None, totals=None, hooks=None):
    ratios = [r for r in (ratios or [project.get("format", "9:16")])
              if r in ("9:16", "16:9", "1:1", "4:5")]
    qualities = [q for q in (qualities or [project.get("quality", "1080p")])
                 if q in ("480p", "720p", "1080p", "1440p", "4K")]
    totals = [float(t) for t in (totals or [project.get("targetSec", 60)]) if float(t) > 0]
    hooks = hooks or [""]
    jobs, seen, names = [], set(), set()
    for ratio in ratios:
        for quality in qualities:
            for total in totals:
                for hook in hooks:
                    key = (ratio, quality, total, hook)
                    if key in seen or len(jobs) >= 24:
                        continue
                    seen.add(key)
                    stem = (f"{safe_stem(project.get('title'))}-{ratio.replace(':', 'x')}"
                            f"-{quality}-{int(round(total))}s"
                            + (f"-{safe_stem(hook)}" if hook else ""))
                    name, i = stem + ".mp4", 2
                    while name in names:
                        name = f"{stem}-{i}.mp4"; i += 1
                    names.add(name)
                    w, h = dims(ratio, quality)
                    jobs.append({"id": f"job-{len(jobs)+1}", "ratio": ratio,
                                 "quality": quality, "totalSec": total, "hook": hook,
                                 "w": w, "h": h, "fileName": name, "status": "queued"})
    return jobs

def variant_project(project, job):
    import copy
    p = copy.deepcopy(project)
    p["format"] = job["ratio"]; p["quality"] = job["quality"]
    p["targetSec"] = job["totalSec"]
    clips = p.get("clips") or []
    total = sum(max(0.1, (c.get("out", 0) - c.get("in", 0)) / (c.get("speed") or 1))
                for c in clips)
    if clips and total > 0 and abs(total - job["totalSec"]) > 0.5:
        scale = job["totalSec"] / total
        for c in clips:
            dur = (c.get("out", 0) - c.get("in", 0)) * scale
            c["out"] = round(c.get("in", 0) + max(0.5, dur), 3)
            if c.get("srcDur"):
                c["out"] = min(c["out"], c["srcDur"])
    if job.get("hook") and clips:
        # hook variant: strongest/last clip first is too destructive; label title card
        p["titleCard"] = job["hook"]
    return p

def render_variants(project, media_dir, out_dir, ratios=None, qualities=None,
                    totals=None, hooks=None, dry_run=False, runner=None):
    os.makedirs(out_dir, exist_ok=True)
    jobs = variant_jobs(project, ratios, qualities, totals, hooks)
    results = []
    for job in jobs:
        out_path = os.path.join(out_dir, job["fileName"])
        if os.path.exists(out_path):
            stem, ext = os.path.splitext(out_path); i = 2
            while os.path.exists(f"{stem}-{i}{ext}"):
                i += 1
            out_path = f"{stem}-{i}{ext}"
            job = dict(job, fileName=os.path.basename(out_path))
        job["status"] = "running"
        print(f"[{job['id']}] {job['fileName']} {job['w']}x{job['h']} {job['totalSec']}s")
        try:
            with tempfile.TemporaryDirectory() as td:
                cmd, _ = build_command(variant_project(project, job), media_dir,
                                       out_path, workdir=td)
                print(" ".join(cmd))
                rc = 0 if dry_run else (runner(cmd) if runner else subprocess.run(cmd).returncode)
            job["status"] = "done" if rc == 0 else "failed"
            if rc:
                job["error"] = f"ffmpeg exit {rc}"
        except Exception as e:  # one failure never stops the queue
            job["status"] = "failed"; job["error"] = str(e)
        results.append(job)
        try:
            queue_status_write(os.path.join(out_dir, "essencecut-queue.json"), results)
        except Exception:
            pass
    return results

def privacy_scan_text(text, sensitive=()):
    findings = []
    for kind, pat, label in (
            ("email", r"[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}", "疑似電郵"),
            ("phone", r"(?:\+?852[-\s]?)?[569]\d{3}[-\s]?\d{4}\b", "疑似香港電話"),
            ("hkid", r"\b[A-Z]{1,2}\d{6}\(?[0-9A]\)?\b", "疑似身份證號碼")):
        for hit in re.findall(pat, text or "", flags=re.I)[:5]:
            findings.append({"kind": kind, "label": label,
                             "sample": hit[:3] + "***", "action": "輸出前遮蔽或刪除"})
    for w in sensitive or ():
        if w and w in (text or ""):
            findings.append({"kind": "sensitive-word", "label": "敏感字",
                             "sample": w, "action": "確認可公開或遮蔽"})
    return findings

def publish_pack_zip(project, media_dir, out_zip):
    import zipfile
    title = project.get("title") or "精華短片"
    stem = safe_stem(title)
    clips = project.get("clips") or []
    chapters, t = [], 0.0
    for i, c in enumerate(clips):
        chapters.append(f"{int(t//60)}:{int(t%60):02d} {c.get('chapter') or c.get('title') or '精華 ' + str(i+1)}")
        t += max(0.1, (c.get("out", 0) - c.get("in", 0)) / (c.get("speed") or 1))
    cues = []
    for tr in project.get("subTracks") or []:
        if tr.get("visible") is not False:
            cues = tr.get("cues") or []; break
    w, h = dims(project.get("format", "9:16"), project.get("quality", "1080p"))
    manifest = {"magic": "ESSENCECUT-PUBLISH-1", "version": "1.7.0", "title": title,
                "format": project.get("format"), "quality": project.get("quality"),
                "cover": {"w": w, "h": h}, "autoUpload": False,
                "note": "本機生成；唔自動上載社交，唔收集密碼。"}
    cutlist = "index,source,in,out\n" + "\n".join(
        f"{i+1},{c.get('name') or c.get('source') or ''},{c.get('in',0)},{c.get('out',0)}"
        for i, c in enumerate(clips)) + "\n"
    texts = {
        "01-titles.txt": f"{title}\n{title}｜精華版\n唔好錯過：{title}\n",
        "02-description.txt": title + "\n\n" + "\n".join(chapters) + "\n\n#精華 #短片\n",
        "03-hashtags.txt": "#精華 #短片\n",
        "04-chapters.txt": "\n".join(chapters) + "\n",
        "05-subtitles.srt": cues_to_srt(cues),
        "06-subtitles.vtt": "WEBVTT\n\n" + cues_to_srt(cues).replace(",", "."),
        "07-cutlist.csv": cutlist,
        "08-project.json": json.dumps(project, ensure_ascii=False, indent=2),
        "09-manifest.json": json.dumps(manifest, ensure_ascii=False, indent=2),
        "10-desktop-render.txt": (
            "python3 desktop/essencecut.py --project 08-project.json --media-dir . "
            f"--out {stem}.mp4\n"
            "python3 desktop/essencecut.py --project 08-project.json --media-dir . "
            "--variants 9:16,16:9 --qualities 1080p,720p --out-dir publish-variants\n"),
    }
    cover_name = f"{stem}-cover-{w}x{h}.png"
    with tempfile.TemporaryDirectory() as td:
        cover_path = os.path.join(td, cover_name)
        src = find_media(clips[0], media_dir) if clips else None
        if src and shutil.which("ffmpeg"):
            cmd = ["ffmpeg", "-y", "-ss", str(clips[0].get("in", 0)), "-i", src,
                   "-frames:v", "1", "-vf",
                   f"scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h}",
                   cover_path]
        elif shutil.which("ffmpeg"):
            cmd = ["ffmpeg", "-y", "-f", "lavfi", "-i",
                   f"color=c=0x123c33:s={w}x{h}", "-frames:v", "1", cover_path]
        else:
            cmd = None
        if cmd:
            subprocess.run(cmd, capture_output=True)
        with zipfile.ZipFile(out_zip, "w", zipfile.ZIP_DEFLATED) as z:
            for name, content in texts.items():
                z.writestr(name, content)
            if os.path.isfile(cover_path):
                z.write(cover_path, cover_name)
            else:
                z.writestr("cover-note.txt", f"封面規格 {w}x{h}，請喺 WebApp 生成。\n")
    return {"zip": out_zip, "cover": cover_name, "files": list(texts) + [cover_name]}


# ---------- v1.8 series / evaluation / brand ----------
def series_plan(project, episodes=6, start_date=None, interval_days=2):
    clips = project.get("clips") or []
    total = sum(max(0.1, (c.get("out", 0) - c.get("in", 0)) / (c.get("speed") or 1)) for c in clips)
    count = max(1, min(30, int(episodes or 6)))
    per = total / count if total else 60
    eps = []
    for i in range(count):
        eps.append({"ep": i + 1, "title": f"{project.get('title') or '精華'} 第{i+1}集",
                    "start": round(i * per, 2), "end": round((i + 1) * per, 2),
                    "recap": "上集回顧" if i else "", "next": "下集預告" if i < count - 1 else "完結感謝"})
    return {"episodes": eps, "note": "draft only; never auto-publish"}

def evaluation_report(hits=0, total=0, subtitle_errors=0, cue_total=0, export_sec=0):
    hit_rate = round(hits / total, 3) if total else 0
    sub_acc = round(max(0.0, 1 - subtitle_errors / cue_total), 3) if cue_total else None
    return {"hitRate": hit_rate, "subtitleAccuracy": sub_acc, "exportSec": export_sec,
            "localOnly": True}


# ---------- v1.9 logo / loop / review / audio / reframe / quote / platform ----------
AUDIO_REPAIR_PRESETS = {
    "gentle": {"highpass": 70, "denoise": 0, "dereverb": False, "loudnormI": -16},
    "noisy": {"highpass": 90, "denoise": -25, "dereverb": False, "loudnormI": -16},
    "room": {"highpass": 90, "denoise": -20, "dereverb": True, "loudnormI": -16},
    "broadcast": {"highpass": 70, "denoise": 0, "dereverb": False, "loudnormI": -23},
    "social": {"highpass": 70, "denoise": 0, "dereverb": False, "loudnormI": -14}}

def audio_repair_chain(preset_id):
    p = AUDIO_REPAIR_PRESETS.get(preset_id) or AUDIO_REPAIR_PRESETS["gentle"]
    chain = [f"highpass=f={p['highpass']}"]
    if p["denoise"]:
        chain.append(f"afftdn=nf={p['denoise']}")
    if p["dereverb"]:
        chain.append("acompressor=threshold=-18dB:ratio=2:attack=5:release=120")
    chain.append("alimiter=limit=0.89")
    chain.append(f"loudnorm=I={p['loudnormI']}:TP=-1.5:LRA=11")
    return ",".join(chain)

def find_loop_point(energies, min_sec=4.0, bpm=0, prefer_sec=None):
    pts = [(float(t), float(r)) for t, r in (energies or []) if float(t) >= min_sec]
    if not pts:
        return {"ok": False, "loopSec": 0, "note": "未有音樂能量數據"}
    beat = 60.0 / bpm if bpm else 0
    def score(p):
        t, rms = p
        pen = abs(t / beat - round(t / beat)) * 0.05 if beat else 0
        if prefer_sec:
            pen += abs(t - prefer_sec) * 0.002
        return rms + pen
    t, rms = min(pts, key=score)
    return {"ok": True, "loopSec": round(t, 2), "rms": round(rms, 4),
            "note": "低能量兼近節拍 loop 點；acrossfade 真交叉"}

def logo_overlay_plan(kit, w, h):
    kit = kit or {}
    margin = round(min(w, h) * 0.04)
    scale = max(0.06, min(0.4, float(kit.get("logoScale") or 0.16)))
    logo_w = int(round(scale * w / 2) * 2)
    pos = kit.get("logoPos") or "top-right"
    x = margin if pos.endswith("left") else w - logo_w - margin
    y = margin if pos.startswith("top") else max(margin, h - logo_w - round(h * 0.14))
    return {"x": x, "y": y, "w": logo_w, "pos": pos, "margin": margin,
            "opacity": max(0.1, min(1.0, float(kit.get("logoOpacity", 0.92))))}

PLATFORM_SPECS = {
    "checkedAt": "2026-12-20",
    "source": "各平台公開上載規格整理（2026-12-20）；發布前以官方頁為準。",
    "platforms": {
        "tiktok": {"name": "TikTok", "ratios": ["9:16"], "maxSec": 600, "maxMB": 4096},
        "reels": {"name": "Instagram Reels", "ratios": ["9:16"], "maxSec": 180, "maxMB": 4096},
        "shorts": {"name": "YouTube Shorts", "ratios": ["9:16", "1:1"], "maxSec": 180, "maxMB": 256000},
        "youtube": {"name": "YouTube", "ratios": ["16:9", "9:16", "1:1", "4:5"], "maxSec": 0, "maxMB": 256000},
        "bilibili": {"name": "Bilibili", "ratios": ["16:9", "9:16", "1:1", "4:3"], "maxSec": 0, "maxMB": 8192},
        "xiaohongshu": {"name": "小紅書", "ratios": ["3:4", "9:16", "1:1"], "maxSec": 900, "maxMB": 20480}}}

def platform_check(project, platform_id, file_mb=None):
    spec = PLATFORM_SPECS["platforms"].get(platform_id) or PLATFORM_SPECS["platforms"]["tiktok"]
    clips = project.get("clips") or []
    total = sum(max(0.1, (c.get("out", 0) - c.get("in", 0)) / (c.get("speed") or 1)) for c in clips)
    ratio = project.get("format") or "9:16"
    checks = [
        {"kind": "ratio", "ok": ratio in spec["ratios"],
         "text": f"比例 {ratio}" + (" 合適" if ratio in spec["ratios"] else " 唔啱，建議 " + "/".join(spec["ratios"]))},
        {"kind": "duration", "ok": not spec["maxSec"] or total <= spec["maxSec"],
         "text": f"時長 {total:.0f} 秒" + (f" / 上限約 {spec['maxSec']} 秒" if spec["maxSec"] else "")}]
    if file_mb is not None:
        checks.append({"kind": "size", "ok": float(file_mb) <= spec["maxMB"],
                       "text": f"檔案約 {float(file_mb):.1f} MB / 上限約 {spec['maxMB']} MB"})
    has_cues = any(t.get("cues") for t in project.get("subTracks") or [])
    checks.append({"kind": "captions", "ok": has_cues,
                   "text": "有字幕軌" if has_cues else "未有字幕軌，建議加字幕"})
    return {"platform": spec["name"], "checks": checks,
            "ok": all(c["ok"] for c in checks),
            "checkedAt": PLATFORM_SPECS["checkedAt"], "source": PLATFORM_SPECS["source"],
            "note": "只核查唔自動上載"}

def quote_cards_zip(project, out_zip, media_dir="."):
    """Batch quote cards (portrait/square/landscape PNG) into a ZIP. Local only."""
    import zipfile as _zip
    brand = project.get("brandKit") or {}
    colour = (brand.get("color") or "#0b5d4e").lstrip("#")
    segments = []
    for tr in project.get("subTracks") or []:
        for cue in tr.get("cues") or []:
            if cue.get("text"):
                segments.append(cue["text"])
    if not segments:
        segments = [c.get("title") or c.get("text") or "" for c in project.get("clips") or []]
    segments = [s for s in segments if s][:12] or [project.get("title") or "精華金句"]
    sizes = [("9x16", 1080, 1920), ("1x1", 1080, 1080), ("16x9", 1920, 1080)]
    files = []
    with tempfile.TemporaryDirectory() as td:
        with _zip.ZipFile(out_zip, "w", _zip.ZIP_DEFLATED) as z:
            for i, text in enumerate(segments):
                for label, w, h in sizes:
                    name = f"quote-{i+1:02d}-{label}.png"
                    path = os.path.join(td, name)
                    font = max(36, int(min(w, h) * 0.07))
                    while font > 28 and len(text) * font > w * 0.84 * max(1, int(h * 0.5 / (font * 1.35))):
                        font -= 6
                    wrapped = "\n".join(text[j:j + max(6, int(w * 0.84 / font))]
                                         for j in range(0, len(text), max(6, int(w * 0.84 / font))))
                    vf = (f"drawtext=text='{_drawtext_escape(wrapped)}':expansion=none{_fontfile_opt()}:fontcolor=white:"
                          f"fontsize={font}:x=(w-text_w)/2:y=(h-text_h)/2:"
                          f"box=1:boxcolor=black@0.35:boxborderw=24")
                    cmd = ["ffmpeg", "-y", "-f", "lavfi", "-i",
                           f"color=c=0x{colour}:s={w}x{h}", "-frames:v", "1",
                           "-vf", vf, path]
                    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
                    if r.returncode or not os.path.isfile(path):
                        raise RuntimeError(f"圖卡生成失敗 {name}: {r.stderr[-300:]}")
                    z.write(path, name)
                    files.append({"name": name, "w": w, "h": h, "text": text})
            z.writestr("README.txt", "金句圖卡本機生成，唔自動上載；經文出處逐張核對。\n")
    return {"zip": out_zip, "cards": files, "note": "local only; never auto-upload"}


# ---------- v2.0 interchange / transitions+colour / chroma+layers / speed /
# desktop packaging / doctor / queue status ----------
XFADE_MAP = {"fade": "fade", "slide-left": "slideleft", "zoom-in": "circleopen",
             "blur": "dissolve", "mask-circle": "circlecrop", "wipe-left": "wipeleft"}
COLOR_PRESETS = {
    "natural": dict(exposure=0, contrast=1, saturation=1, temperature=0, tint=0),
    "warm-church": dict(exposure=0.03, contrast=1.04, saturation=1.08, temperature=0.25, tint=0.02),
    "fresh-teach": dict(exposure=0.05, contrast=1.05, saturation=1.12, temperature=-0.08, tint=0),
    "cinema-soft": dict(exposure=-0.02, contrast=1.16, saturation=0.86, temperature=0.08, tint=-0.03),
    "elder-clear": dict(exposure=0.06, contrast=1.12, saturation=1.02, temperature=0, tint=0),
    "mono": dict(exposure=0, contrast=1.1, saturation=0, temperature=0, tint=0)}

def _clamp(v, lo, hi):
    return max(lo, min(hi, v))

def color_filter(clip, media_dir="."):
    """Per-clip colour chain (eq + colorbalance white-balance approx + optional .cube LUT)."""
    c = (clip or {}).get("color") or {}
    if not c:
        return ""
    preset = COLOR_PRESETS.get(c.get("preset"), COLOR_PRESETS["natural"])
    def pick(k):
        return float(c[k]) if c.get(k) is not None else preset[k]
    exposure = _clamp(pick("exposure"), -0.5, 0.5)
    contrast = _clamp(pick("contrast"), 0.5, 1.8)
    saturation = _clamp(pick("saturation"), 0, 2.5)
    temperature = _clamp(pick("temperature"), -1, 1)
    tint = _clamp(pick("tint"), -1, 1)
    chain = (f"eq=brightness={exposure:.3f}:contrast={contrast:.3f}:saturation={saturation:.3f},"
             f"colorbalance=rs={temperature * 0.18:.3f}:bs={-temperature * 0.18:.3f}:gs={tint * 0.1:.3f}")
    lut = find_media({"name": c.get("lutName")}, media_dir) if c.get("lutName") else None
    if lut:
        esc = _filter_path_escape(lut)
        chain += f",lut3d='{esc}'"
    return chain

def parse_cube_lut(text):
    title, size, data = "", 0, []
    for raw in (text or "").splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        up = line.upper()
        if up.startswith("TITLE"):
            m = re.search(r'"([^"]*)"', line)
            title = m.group(1) if m else line[5:].strip()
        elif up.startswith("LUT_3D_SIZE"):
            try:
                size = int(line.split()[1])
            except Exception:
                size = 0
        elif up.startswith("LUT_1D_SIZE"):
            return {"ok": False, "error": "只支援 3D .cube，1D LUT 未支援"}
        elif up.startswith(("DOMAIN_MIN", "DOMAIN_MAX")):
            continue
        else:
            parts = line.split()
            if len(parts) == 3:
                try:
                    data.append([float(x) for x in parts])
                except ValueError:
                    pass
    if not 2 <= size <= 64:
        return {"ok": False, "error": "LUT_3D_SIZE 缺失或超出 2-64"}
    if len(data) != size ** 3:
        return {"ok": False, "error": f"LUT 資料行數唔啱：要 {size ** 3}，得 {len(data)}",
                "size": size, "rows": len(data)}
    return {"ok": True, "title": title, "size": size, "rows": len(data),
            "note": "LUT 只驗格式；授權由用戶確認，桌面 lut3d 真套用。"}

def chroma_plan(clip):
    k = (clip or {}).get("chroma") or {}
    color = k.get("color") or "#00b140"
    if not re.fullmatch(r"#?[0-9a-fA-F]{6}", color):
        color = "#00b140"
    if not color.startswith("#"):
        color = "#" + color
    similarity = _clamp(float(k.get("similarity", 0.18)), 0.01, 1)
    blend = _clamp(float(k.get("blend", 0.08)), 0, 1)
    bg = k.get("bg") if re.fullmatch(r"#[0-9a-fA-F]{6}", k.get("bg") or "") else "#0b5d4e"
    return {"enabled": bool(k.get("enabled")), "color": color.lower(),
            "similarity": similarity, "blend": blend, "bg": bg,
            "ffmpeg": f"chromakey=0x{color[1:]}:{similarity:.3f}:{blend:.3f}"}

def speed_segments(clip):
    src_dur = max(0.1, (clip.get("out", 0) - clip.get("in", 0)))
    pts = sorted(({"t": _clamp(float(p.get("t", 0)), 0, src_dur),
                   "speed": _clamp(float(p.get("speed", 1)), 0, 4)}
                  for p in clip.get("speedCurve") or []), key=lambda p: p["t"])
    if not pts or pts[0]["t"] > 0:
        pts = [{"t": 0, "speed": _clamp(float(clip.get("speed") or 1), 0.1, 4)}] + pts
    segs = []
    for i, p in enumerate(pts):
        start = p["t"]
        end = pts[i + 1]["t"] if i + 1 < len(pts) else src_dur
        if end - start < 0.01 and p["speed"] > 0:
            continue
        freeze = _clamp(float(clip.get("freezeSec") or 1), 0.2, 5) if p["speed"] == 0 else 0
        segs.append({"start": round(start, 3), "end": round(max(start, end), 3),
                     "speed": p["speed"], "freezeSec": freeze,
                     "outDur": freeze if p["speed"] == 0 else round((end - start) / p["speed"], 3)})
    return segs

def expand_speed_curves(clips, fps=30):
    """Expand speed-curve clips into constant-speed subclips (freeze = near-still)."""
    out = []
    for clip in clips:
        if not clip.get("speedCurve"):
            out.append(clip)
            continue
        base_in = clip.get("in", 0)
        for j, seg in enumerate(speed_segments(clip)):
            sub = dict(clip)
            sub.pop("speedCurve", None)
            if seg["speed"] == 0:
                frame = 1.0 / max(12, fps)
                sub["in"] = base_in + seg["start"]
                sub["out"] = base_in + seg["start"] + frame
                sub["speed"] = frame / seg["freezeSec"]
                sub["muted"] = True
            else:
                sub["in"] = base_in + seg["start"]
                sub["out"] = base_in + seg["end"]
                sub["speed"] = seg["speed"]
            if j > 0:
                sub["transition"] = "none"
                sub.pop("title", None)
            out.append(sub)
    return out

def layer_plan(project):
    raw = (project.get("layers") or [])[:6]
    layers = []
    for i, l in enumerate(raw):
        layers.append({
            "name": l.get("name") or l.get("assetName") or f"圖層 {i + 1}",
            "assetName": l.get("assetName") or "",
            "start": max(0.0, float(l.get("start") or 0)),
            "dur": _clamp(float(l.get("dur") or 3), 0.2, 3600),
            "x": _clamp(float(l.get("x", 0.62)), 0, 0.95),
            "y": _clamp(float(l.get("y", 0.06)), 0, 0.95),
            "scale": _clamp(float(l.get("scale") or 0.34), 0.08, 1),
            "opacity": _clamp(float(l.get("opacity", 1)), 0.05, 1),
            "blend": l.get("blend") if l.get("blend") in
                     ("normal", "screen", "multiply", "overlay", "softlight") else "normal",
            "order": float(l.get("order", i)), "licence": l.get("licence") or ""})
    layers.sort(key=lambda l: l["order"])
    return layers

def _tc(sec):
    return srt_time(sec).replace(",", ":")

def build_edl(project):
    lines = [f"TITLE: {project.get('title') or 'EssenceCut'}", "FCM: NON-DROP FRAME", ""]
    t = 0.0
    for i, c in enumerate(project.get("clips") or []):
        d = max(0.1, (c.get("out", 0) - c.get("in", 0)) / (c.get("speed") or 1))
        reel = re.sub(r"\s+", "_", str(c.get("name") or c.get("mediaId") or "CLIP"))[:24]
        lines.append(f"{i + 1:03d}  {reel:<24} V     C        "
                     f"{_tc(c.get('in', 0))} {_tc(c.get('out', 0))} {_tc(t)} {_tc(t + d)}")
        lines.append(f"* FROM CLIP NAME: {c.get('name') or c.get('mediaId') or 'CLIP'}")
        t += d
    return "\n".join(lines) + "\n"

def _parse_tc(tc, fps=30):
    parts = [float(x) for x in tc.strip().split(":")]
    if len(parts) == 4:
        last = parts[3]
        return parts[0] * 3600 + parts[1] * 60 + parts[2] + (last / 1000 if last >= 100 else last / fps)
    total = 0.0
    for x in parts:
        total = total * 60 + x
    return total

def parse_edl(text, fps=30):
    title, clips = "", []
    lines = (text or "").splitlines()
    pat = re.compile(r"^(\d{3,})\s+(\S+)\s+(\S+)\s+(\S+)\s+"
                     r"(\d{2}:\d{2}:\d{2}:\d{2,3})\s+(\d{2}:\d{2}:\d{2}:\d{2,3})\s+"
                     r"(\d{2}:\d{2}:\d{2}:\d{2,3})\s+(\d{2}:\d{2}:\d{2}:\d{2,3})")
    for i, line in enumerate(lines):
        if line.upper().startswith("TITLE:"):
            title = line[6:].strip()
            continue
        m = pat.match(line.strip())
        if not m:
            continue
        name = m.group(2)
        for extra in lines[i + 1:i + 4]:
            cm = re.match(r"^\*\s*FROM CLIP NAME:\s*(.+)$", extra.strip(), re.I)
            if cm:
                name = cm.group(1).strip()
                break
        src_in, src_out = _parse_tc(m.group(5), fps), _parse_tc(m.group(6), fps)
        rec_in = _parse_tc(m.group(7), fps)
        clips.append({"id": f"edl-{len(clips) + 1}", "name": name, "kind": "video",
                      "in": round(src_in, 3), "out": round(src_out, 3),
                      "srcDur": round(max(src_out, src_in + 0.1), 3), "speed": 1,
                      "timelineStart": round(rec_in, 3),
                      "transition": "fade" if "D" in m.group(4).upper() else "none"})
    return {"title": title or "EDL 匯入", "format": "9:16", "quality": "1080p",
            "clips": clips, "subTracks": [],
            "note": "EDL 只帶片段入出點；特效/字幕/色彩唔跟 EDL，要另交 SRT/項目 JSON。"}

def build_otio(project):
    w, h = dims(project.get("format", "9:16"), project.get("quality", "1080p"))
    t, children = 0.0, []
    for i, c in enumerate(project.get("clips") or []):
        d = max(0.1, (c.get("out", 0) - c.get("in", 0)) / (c.get("speed") or 1))
        children.append({
            "OTIO_SCHEMA": "Clip.2", "name": c.get("name") or f"clip-{i + 1}",
            "source_range": {"OTIO_SCHEMA": "TimeRange.1",
                "start_time": {"OTIO_SCHEMA": "RationalTime.1",
                               "value": round(c.get("in", 0) * 30), "rate": 30},
                "duration": {"OTIO_SCHEMA": "RationalTime.1",
                             "value": round((c.get("out", 0) - c.get("in", 0)) * 30), "rate": 30}},
            "media_reference": {"OTIO_SCHEMA": "ExternalReference.1",
                                "target_url": c.get("name") or "", "available_range": None},
            "metadata": {"essencecut": {"timelineStartSec": round(t, 3),
                                        "outputDurSec": round(d, 3),
                                        "speed": c.get("speed") or 1,
                                        "transition": c.get("transition") or "none"}}})
        t += d
    return json.dumps({"OTIO_SCHEMA": "Timeline.1",
                       "name": project.get("title") or "EssenceCut",
                       "metadata": {"essencecut": {"width": w, "height": h,
                           "note": "OTIO subset: clips/source ranges only"}},
                       "tracks": {"OTIO_SCHEMA": "Stack.1", "children": [
                           {"OTIO_SCHEMA": "Track.1", "kind": "Video",
                            "children": children}]}}, ensure_ascii=False, indent=2)

def doctor():
    """Detect desktop dependencies; honest install guidance, never auto-installs."""
    import platform as _platform
    system = _platform.system().lower()
    plat = "macos" if system == "darwin" else "windows" if system == "windows" else "linux"
    ffmpeg_fix = {"macos": "brew install ffmpeg", "windows": "winget install Gyan.FFmpeg",
                  "linux": "sudo apt install ffmpeg"}[plat]
    backends = []
    try:
        backends = list(asr_backends())
    except Exception:
        backends = []
    rows = [
        {"item": "FFmpeg", "ok": bool(shutil.which("ffmpeg")), "fix": ffmpeg_fix},
        {"item": "FFprobe", "ok": bool(shutil.which("ffprobe")), "fix": ffmpeg_fix},
        {"item": "Python", "ok": True, "version": sys.version.split()[0]},
        {"item": "Whisper 後端（可選）", "ok": bool(backends), "backends": backends,
         "fix": "pip install faster-whisper（模型首次用先下載）"},
        {"item": "Node（可選）", "ok": bool(shutil.which("node")), "fix": "https://nodejs.org LTS"}]
    return {"platform": plat, "rows": rows, "ready": rows[0]["ok"] and rows[1]["ok"],
            "note": "偵測唔到就照 fix 裝；唔會自動安裝或下載大模型。"}

def package_plan(platform_name="linux"):
    plat = platform_name if platform_name in ("macos", "windows", "linux") else "linux"
    exe = "essencecut.exe" if plat == "windows" else "essencecut"
    return {"platform": plat, "tool": "PyInstaller --onefile",
            "command": "python -m pip install pyinstaller && "
                       "pyinstaller --onefile --name essencecut desktop/essencecut.py",
            "artifact": f"dist/{exe}",
            "workflow": ".github/workflows/build.yml（workflow_dispatch/tag，artifact 唔係 Release）",
            "licenceNote": "PyInstaller GPLv2 連分發例外；FFmpeg 授權視 build，唔捆綁，用戶自行安裝。",
            "honest": "未真打包驗證前唔宣稱有安裝檔；今批唔出 Release。"}

def queue_status_write(path, jobs):
    state = {"jobs": [{k: j.get(k) for k in
                       ("id", "fileName", "label", "status", "error") if j.get(k) is not None}
                      for j in jobs][-50:],
             "running": sum(1 for j in jobs if j.get("status") == "running"),
             "done": sum(1 for j in jobs if j.get("status") == "done"),
             "failed": sum(1 for j in jobs if j.get("status") == "failed"),
             "note": "佇列狀態檔只記工作狀態，唔包 Key/原片內容。"}
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(state, fh, ensure_ascii=False, indent=2)
    return state

def queue_status_read(path):
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


# ---- v2.1 scene/silence detection, diarization check, subtitle formats, cleanup ----
def apply_cleanup_ranges(clips, ranges):
    """Split clips removing accepted cleanup ranges (source-time seconds).
    Only ranges the user accepted in the WebApp are stored, so nothing is
    auto-deleted here."""
    out = []
    for clip in clips or []:
        pieces = [(float(clip.get("in") or 0), float(clip.get("out") or 0))]
        for r in ranges or []:
            rs, re_ = float(r.get("start") or 0), float(r.get("end") or 0)
            nxt = []
            for a, b in pieces:
                if re_ <= a or rs >= b:
                    nxt.append((a, b)); continue
                if rs > a:
                    nxt.append((a, rs))
                if re_ < b:
                    nxt.append((re_, b))
            pieces = nxt
        for a, b in pieces:
            if b - a >= 0.1:
                c = dict(clip); c["in"], c["out"] = round(a, 3), round(b, 3)
                out.append(c)
    return out

def parse_scene_log(text, threshold=0.4, min_gap=1.0):
    samples, pending = [], None
    for line in str(text or "").splitlines():
        m = re.search(r"pts_time:([0-9.]+)", line)
        if m:
            pending = float(m.group(1))
        m = re.search(r"lavfi\.scene_score=([0-9.]+)", line)
        if m and pending is not None:
            samples.append((pending, float(m.group(1)))); pending = None
    cuts, last = [], -1e9
    for t, score in sorted(samples):
        if score >= threshold and t - last >= min_gap and t > 0.1:
            cuts.append({"t": round(t, 3), "score": score, "source": "ffmpeg-scene"})
            last = t
    return cuts

def scene_detect(path, threshold=0.4):
    if not shutil.which("ffmpeg"):
        raise RuntimeError("未找到 FFmpeg，請先安裝（--doctor 睇指引）")
    cmd = ["ffmpeg", "-i", path, "-filter:v",
           f"select='gt(scene,{threshold})',metadata=print",
           "-f", "null", "-"]
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    return {"cuts": parse_scene_log(r.stderr, threshold), "threshold": threshold,
            "note": "切點只係標記，可刪誤報；唔自動剪。"}

def parse_silence_log(text):
    ranges, start = [], None
    for line in str(text or "").splitlines():
        m = re.search(r"silence_start:\s*([0-9.]+)", line)
        if m:
            start = float(m.group(1))
        m = re.search(r"silence_end:\s*([0-9.]+)", line)
        if m and start is not None:
            ranges.append({"start": start, "end": float(m.group(1))}); start = None
    return ranges

def silence_detect(path, noise_db=-35, min_sec=1.2):
    if not shutil.which("ffmpeg"):
        raise RuntimeError("未找到 FFmpeg，請先安裝（--doctor 睇指引）")
    cmd = ["ffmpeg", "-i", path, "-af",
           f"silencedetect=noise={noise_db}dB:d={min_sec}", "-f", "null", "-"]
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    return {"silences": parse_silence_log(r.stderr),
            "note": "靜音只係建議，逐項接受先剪；唔自動刪。"}

def tts_check():
    import importlib.util
    tools = [
        ("edge-tts", "Edge TTS（免費，要網絡）", bool(shutil.which("edge-tts")) or importlib.util.find_spec("edge_tts") is not None,
         "pip install edge-tts（文字會送去微軟服務）"),
        ("piper", "Piper（本機開源）", bool(shutil.which("piper")) or importlib.util.find_spec("piper") is not None,
         "pip install piper-tts（模型自選下載，廣東話供應有限）"),
        ("espeak-ng", "eSpeak NG（本機）", bool(shutil.which("espeak-ng") or shutil.which("espeak")),
         "系統套件管理員安裝 espeak-ng（機械聲，草稿用）"),
        ("say", "macOS say（系統）", bool(shutil.which("say")), "macOS 內置；其他系統用系統語音")]
    return {"tools": [{"id": i, "name": n, "available": a, "install": inst} for i, n, a, inst in tools],
            "ready": any(a for _, _, a, _ in tools),
            "note": "唔自動下載工具/模型；TTS 廣東話質素未驗，逐句試聽先用，唔扮真人。"}

def qc_media(path):
    """v2.4 export QC: probe + black/freeze detect + loudness/peak measure."""
    if not os.path.isfile(path):
        return {"ok": False, "error": "檔案唔存在：" + path}
    info = probe_media(path) or {}
    dur = probe_duration(path) or 0
    checks = []
    size = os.path.getsize(path)
    checks.append({"id": "integrity", "level": "green" if size > 0 and dur > 0 else "red",
                   "detail": f"{size//1024} KB，時長 {dur:.1f} 秒",
                   "fix": "" if size > 0 and dur > 0 else "重新輸出"})
    black = freeze = None; lufs = peak = None
    if shutil.which("ffmpeg"):
        r = subprocess.run(["ffmpeg", "-i", path, "-vf",
                            "blackdetect=d=0.5:pix_th=0.10,freezedetect=n=-60dB:d=2",
                            "-af", "loudnorm=print_format=json", "-f", "null", "-"],
                           capture_output=True, text=True, encoding="utf-8", errors="replace")
        black = len(re.findall(r"black_start", r.stderr))
        freeze = len(re.findall(r"freeze_start", r.stderr))
        m = re.search(r'"input_i"\s*:\s*"(-?[\d.]+)"', r.stderr)
        if m: lufs = float(m.group(1))
        m = re.search(r'"input_tp"\s*:\s*"(-?[\d.]+)"', r.stderr)
        if m: peak = float(m.group(1))
    checks.append({"id": "black", "level": "yellow" if black else "green",
                   "detail": f"黑幀段 {black if black is not None else '未量度'}",
                   "fix": "檢查黑幀時間素材/轉場" if black else ""})
    checks.append({"id": "freeze", "level": "yellow" if freeze else "green",
                   "detail": f"凍結段 {freeze if freeze is not None else '未量度'}（圖卡定格屬正常）",
                   "fix": "確認係咪圖卡定格" if freeze else ""})
    checks.append({"id": "loudness",
                   "level": "green" if lufs is not None and -19 <= lufs <= -13 else "yellow",
                   "detail": f"響度 {lufs} LUFS（目標約 -16）" if lufs is not None else "未量度響度",
                   "fix": "用 --loudnorm 或音訊修復 preset" if lufs is not None and not -19 <= lufs <= -13 else ""})
    checks.append({"id": "peak", "level": "green" if peak is not None and peak <= -1 else
                   ("red" if peak is not None else "yellow"),
                   "detail": f"真峰值 {peak} dBTP" if peak is not None else "未量度峰值",
                   "fix": "加壓限降低峰值" if peak is not None and peak > -1 else ""})
    score = max(0, 100 - sum(25 if c["level"] == "red" else 8 if c["level"] == "yellow" else 0
                             for c in checks))
    return {"ok": True, "file": os.path.basename(path), "duration": dur,
            "hasVideo": info.get("has_video"), "hasAudio": info.get("has_audio"), "width": info.get("width"), "height": info.get("height"), "checks": checks, "score": score,
            "grade": "pass" if score >= 90 else "review" if score >= 70 else "fail",
            "note": "QC 係偵測+量度，音畫同步同字幕安全區要人手/項目資料核對，唔代替逐幀檢查。"}


def mixer_filters(tracks):
    """v2.5 multitrack mixer -> per-track FFmpeg filter strings (voice/music/narration/sfx)."""
    import math
    eq_presets = {"flat": (0, 0, 0), "voice": (-2, 3, 2), "warm": (3, 0, -2),
                  "bright": (-1, 1, 4), "podcast": (1, 2, 1)}
    keys = ["voice", "music", "narration", "sfx"]
    any_solo = any((tracks or {}).get(k, {}).get("solo") for k in keys)
    rows = []
    for k in keys:
        t = (tracks or {}).get(k, {}) or {}
        vol = max(-60, min(12, float(t.get("volumeDb", -12 if k == "music" else 0))))
        pan = max(-1, min(1, float(t.get("pan", 0))))
        muted = bool(t.get("mute")) or (any_solo and not t.get("solo"))
        gain = 0 if muted else 10 ** (vol / 20)
        left = round(gain * math.cos((pan + 1) * math.pi / 4), 3)
        right = round(gain * math.sin((pan + 1) * math.pi / 4), 3)
        bass, mid, treble = eq_presets.get(t.get("eq", "flat"), (0, 0, 0))
        parts = [f"volume={vol:.1f}dB", f"pan=stereo|c0={left}*c0|c1={right}*c1"]
        if bass: parts.append(f"bass=g={bass}")
        if treble: parts.append(f"treble=g={treble}")
        if mid: parts.append(f"equalizer=f=1200:width_type=o:width=1:g={mid}")
        rows.append({"id": k, "volumeDb": vol, "pan": pan, "muted": muted,
                     "ffmpeg": "anullsrc" if muted else ",".join(parts)})
    return {"tracks": rows,
            "ffmpegMix": f"amix=inputs={sum(1 for r in rows if not r['muted'])}:duration=longest:normalize=0",
            "note": "獨奏時其他軌靜音；桌面同一 filter 真混音。"}

def animated_image(src, out, fmt="gif", width=480, fps=12, start=0, dur=3):
    """v2.5 real GIF/WebP export via FFmpeg palette (gif) / libwebp_anim (webp)."""
    if not shutil.which("ffmpeg"):
        raise RuntimeError("未找到 FFmpeg，請先安裝（--doctor 睇指引）")
    width = max(120, min(1080, int(width))); fps = max(4, min(30, int(fps)))
    vf = f"fps={fps},scale={width}:-2:flags=lanczos"
    if fmt == "webp":
        cmd = ["ffmpeg", "-y", "-ss", str(start), "-t", str(dur), "-i", src,
               "-vf", vf, "-c:v", "libwebp_anim", "-loop", "0", "-an", out]
    else:
        cmd = ["ffmpeg", "-y", "-ss", str(start), "-t", str(dur), "-i", src,
               "-filter_complex", f"[0:v]{vf},split[a][b];[a]palettegen[p];[b][p]paletteuse",
               "-an", out]
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode != 0 or not os.path.isfile(out):
        raise RuntimeError("動圖輸出失敗：" + (r.stderr or "")[-400:])
    info = probe_media(out) or {}
    return {"ok": True, "out": out, "format": fmt, "size": os.path.getsize(out),
            "width": info.get("width"), "height": info.get("height"),
            "note": "GIF 256 色；WebP 細啲但舊平台支援較弱。"}

def audio_edition(src, out, fmt="mp3", bitrate=128, title="CantonReel 播客版", chapters=None):
    """v2.5 podcast audio edition: MP3/M4A + waveform cover PNG + chapter metadata."""
    if not shutil.which("ffmpeg"):
        raise RuntimeError("未找到 FFmpeg，請先安裝（--doctor 睇指引）")
    dur = probe_duration(src) or 0
    meta_path = out + ".ffmeta.txt"
    lines = [";FFMETADATA1", f"title={title}"]
    chs = chapters or []
    for i, c in enumerate(chs):
        end = chs[i + 1]["start"] if i + 1 < len(chs) else (dur or c["start"] + 60)
        lines += ["[CHAPTER]", "TIMEBASE=1/1000", f"START={int(c['start']*1000)}",
                  f"END={int(end*1000)}", f"title={c.get('title','章節 '+str(i+1))}"]
    open(meta_path, "w", encoding="utf-8").write("\n".join(lines) + "\n")
    codec = "libmp3lame" if fmt == "mp3" else "aac"
    cmd = ["ffmpeg", "-y", "-i", src, "-i", meta_path, "-map", "0:a", "-map_metadata", "1",
           "-c:a", codec, "-b:a", f"{int(bitrate)}k", out]
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode != 0 or not os.path.isfile(out):
        raise RuntimeError("音訊版輸出失敗：" + (r.stderr or "")[-400:])
    cover = os.path.splitext(out)[0] + "-cover.png"
    subprocess.run(["ffmpeg", "-y", "-i", src, "-filter_complex",
                    "[0:a]showwavespic=s=1400x1400:colors=0x2a9d8f[wave];"
                    "color=c=0x22303a:s=1400x1400[bg];[bg][wave]overlay=0:500",
                    "-frames:v", "1", cover],
                   capture_output=True, text=True, encoding="utf-8", errors="replace")
    return {"ok": True, "out": out, "format": fmt, "size": os.path.getsize(out),
            "duration": probe_duration(out), "cover": cover if os.path.isfile(cover) else None,
            "chapters": len(chs), "metadata": meta_path,
            "note": "MP3/M4A＋波形封面＋章節標記；上載平台前自己確認。"}

def media_library(folder):
    exts = {".mp4", ".mov", ".mkv", ".webm", ".mp3", ".wav", ".m4a", ".png", ".jpg", ".jpeg", ".srt", ".vtt"}
    items = []
    for root, _dirs, files in os.walk(folder):
        for name in sorted(files):
            if os.path.splitext(name)[1].lower() not in exts: continue
            path = os.path.join(root, name); size = os.path.getsize(path)
            h = hashlib.sha256()
            with open(path, "rb") as fh:
                h.update(fh.read(1024 * 1024))
            items.append({"name": name, "path": os.path.relpath(path, folder),
                          "size": size, "hashHead": h.hexdigest()[:16]})
    groups = {}
    for it in items:
        groups.setdefault((it["size"], it["hashHead"]), []).append(it["path"])
    dups = [v for v in groups.values() if len(v) > 1]
    return {"items": items, "total": len(items), "duplicates": dups,
            "totalSize": sum(i["size"] for i in items),
            "note": "只建索引唔上傳；重複用大小+頭部 hash，刪檔前人手確認。"}

def parse_youtube_chapters(text):
    chapters = []
    for line in str(text or "").splitlines():
        m = re.match(r"^(?:[-•]\s*)?(\d{1,2}:\d{2}(?::\d{2})?)\s*[-–—:：]?\s+(.+)$", line.strip())
        if not m: continue
        parts = [int(x) for x in m.group(1).split(":")]
        start = parts[0] * 3600 + parts[1] * 60 + parts[2] if len(parts) == 3 else parts[0] * 60 + parts[1]
        chapters.append({"start": start, "title": m.group(2).strip()})
    chapters.sort(key=lambda c: c["start"])
    for i, c in enumerate(chapters):
        c["end"] = chapters[i + 1]["start"] if i + 1 < len(chapters) else None
    return {"chapters": chapters, "note": "只解析貼上文字，唔下載影片。"}

def podcast_rss(xml):
    items = []
    for m in re.finditer(r"<item>([\s\S]*?)</item>", str(xml or "")):
        body = m.group(1)
        def pick(tag):
            r = re.search(r"<" + tag + r"[^>]*>([\s\S]*?)</" + tag + ">", body)
            return re.sub(r"<!\[CDATA\[|\]\]>", "", r.group(1)).strip() if r else ""
        enc = re.search(r'<enclosure[^>]*url="([^"]+)"', body)
        items.append({"title": pick("title"), "pubDate": pick("pubDate"),
                      "audioUrl": enc.group(1) if enc else ""})
        if len(items) >= 100: break
    return {"items": items, "note": "只解析本機 RSS 清單，唔自動下載；確認有權先用。"}

def shift_srt(text, offset_ms):
    off = offset_ms / 1000.0
    def repl(m):
        a = _clock(m.group(1)) + off; b = _clock(m.group(2)) + off
        return f"{srt_time(max(0, a))} --> {srt_time(max(0.1, b))}"
    return re.sub(r"(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,.]\d{3})", repl, text)

def batch_projects(data):
    items = []
    for i, p in enumerate(data if isinstance(data, list) else data.get("projects", [])):
        missing = len(p.get("missingMedia") or [])
        status = "failed" if p.get("error") else "blocked" if missing else p.get("status", "queued")
        items.append({"id": p.get("id", f"project-{i+1}"), "title": p.get("title", ""),
                      "status": status, "missingMedia": missing,
                      "publishPack": ["影片", "封面", "標題簡介", "hashtag", "章節", "字幕", "剪接清單"]})
    return {"items": items, "note": "逐項隔離，失敗唔停其他；唔自動上載。"}

def render_schedule(data, paused=False):
    import datetime
    jobs = data if isinstance(data, list) else data.get("jobs", [])
    at = datetime.datetime.now(datetime.timezone.utc)
    items = []
    for i, j in enumerate(jobs):
        est = max(1, int(j.get("estSec", 60)))
        items.append({"id": j.get("id", f"job-{i+1}"), "title": j.get("title", ""),
                      "status": "paused" if paused else j.get("status", "scheduled"),
                      "scheduledAt": at.isoformat(), "estSec": est})
        at += datetime.timedelta(seconds=est)
    return {"items": items, "paused": paused,
            "notificationFile": "cantonreel-render-done.txt",
            "note": "桌面佇列排程；WebApp 唔扮背景渲染。"}

def diarize_check():
    import importlib.util
    tools = [("pyannote", "pyannote.audio", "MIT（模型條款另睇）",
              "pip install pyannote.audio（要 HF token，唔自動下載模型）"),
             ("whisperx", "whisperx", "BSD-2-Clause", "pip install whisperx"),
             ("sherpa_onnx", "sherpa-onnx", "Apache-2.0", "pip install sherpa-onnx")]
    rows = [{"id": mod, "name": name, "licence": lic, "install": inst,
             "available": importlib.util.find_spec(mod) is not None}
            for mod, name, lic, inst in tools]
    return {"tools": rows, "ready": any(r["available"] for r in rows),
            "manualNote": "冇工具可手動標講者；唔會自動下載大模型。"}

def _clock(v):
    parts = str(v).replace(",", ".").split(":")
    try:
        return sum(float(x) * 60 ** (len(parts) - 1 - i) for i, x in enumerate(parts))
    except ValueError:
        return 0.0

def parse_subtitle_text(text, name=""):
    n = (name or "").lower()
    if n.endswith((".ttml", ".xml")) or "<tt" in text[:2000]:
        cues = []
        for m in re.finditer(r'<p[^>]*\bbegin="([^"]+)"[^>]*\bend="([^"]+)"[^>]*>(.*?)</p>',
                             text, re.S):
            txt = re.sub(r"<br\s*/?>", "\n", m.group(3), flags=re.I)
            txt = re.sub(r"<[^>]+>", "", txt).strip()
            if txt:
                cues.append({"start": _clock(m.group(1)), "end": _clock(m.group(2)),
                             "text": txt})
        return cues
    if n.endswith(".sbv") or re.match(r"\s*\d+:\d{2}:\d{2}[.,]\d+,\d+:\d{2}:\d{2}", text):
        cues = []
        for block in re.split(r"\n\s*\n", text.strip()):
            lines = block.splitlines()
            if len(lines) < 2:
                continue
            m = re.match(r"(\d+:\d{2}:\d{2}[.,]\d+),(\d+:\d{2}:\d{2}[.,]\d+)", lines[0])
            if m:
                cues.append({"start": _clock(m.group(1)), "end": _clock(m.group(2)),
                             "text": "\n".join(lines[1:]).replace("[br]", "\n").strip()})
        return [c for c in cues if c["text"]]
    if n.endswith((".ass", ".ssa")) or "[Script Info]" in text:
        cues = []
        for line in text.splitlines():
            if line.startswith("Dialogue:"):
                parts = line[9:].split(",", 9)
                if len(parts) == 10:
                    txt = re.sub(r"\{[^}]*\}", "", parts[9]).replace("\\N", "\n").strip()
                    if txt:
                        cues.append({"start": _clock(parts[1]), "end": _clock(parts[2]),
                                     "text": txt})
        return cues
    return parse_srt(text)

def cues_to_format(cues, fmt):
    fmt = (fmt or "srt").lower()
    if fmt == "ttml":
        body = "\n".join(
            f'    <p begin="{srt_time(c["start"]).replace(",", ".")}" '
            f'end="{srt_time(c["end"]).replace(",", ".")}">'
            + c["text"].replace("&", "&amp;").replace("<", "&lt;").replace("\n", "<br/>")
            + "</p>" for c in cues)
        return ('<?xml version="1.0" encoding="UTF-8"?>\n'
                '<tt xmlns="http://www.w3.org/ns/ttml" xml:lang="zh-Hant">\n'
                f"  <body><div>\n{body}\n  </div></body>\n</tt>\n")
    if fmt == "sbv":
        return "\n".join(
            f'{srt_time(c["start"]).replace(",", ".")},{srt_time(c["end"]).replace(",", ".")}\n'
            + c["text"].replace("\n", "[br]") + "\n" for c in cues)
    if fmt in ("ass", "ssa"):
        return cues_to_ass_highlight(cues, [])
    if fmt == "vtt":
        return "WEBVTT\n\n" + "\n".join(
            f'{srt_time(c["start"]).replace(",", ".")} --> {srt_time(c["end"]).replace(",", ".")}\n{c["text"]}\n'
            for c in cues)
    return cues_to_srt(cues)

SUB_FORMAT_NOTES = {"srt": "純文字+時間，樣式唔保留", "vtt": "純文字+時間，基本樣式",
                    "ass": "樣式保留最齊", "ssa": "ASS 舊版，基本樣式",
                    "ttml": "時間+文字，樣式基本", "sbv": "YouTube 純文字+時間，樣式唔保留"}


def _force_utf8_stdio():
    """Windows console may be cp1252 (PyInstaller exe ignores PYTHONUTF8),
    so Chinese help/output would UnicodeEncodeError. Force UTF-8 with
    replace fallback; never crash if a stream cannot be reconfigured
    (e.g. redirected StringIO in tests)."""
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass

# ---------- v2.6 proxy batch / project health / naming / format guide ----------
def proxy_batch(folder, out_dir, max_long=854):
    """Generate low-res proxies for every video in folder; originals untouched,
    export always uses originals. Per-file failure isolation."""
    if not shutil.which("ffmpeg"):
        raise RuntimeError("未找到 FFmpeg，請先安裝（--doctor 睇指引）")
    os.makedirs(out_dir, exist_ok=True)
    rows = []
    for name in sorted(os.listdir(folder)):
        if os.path.splitext(name)[1].lower() not in VIDEO_EXTS or "_proxy" in name:
            continue
        src = os.path.join(folder, name)
        if not os.path.isfile(src):
            continue
        proxy_name = os.path.splitext(name)[0] + "_proxy.mp4"
        dst = os.path.join(out_dir, proxy_name)
        r = subprocess.run(proxy_command(src, dst, max_long),
                           capture_output=True, text=True, encoding="utf-8", errors="replace")
        ok = r.returncode == 0 and os.path.isfile(dst) and os.path.getsize(dst) > 0
        rows.append({"name": name, "proxyName": proxy_name,
                     "status": "ready" if ok else "failed",
                     "previewSource": proxy_name if ok else name, "exportSource": name,
                     "proxyDur": probe_duration(dst) if ok else None,
                     "error": "" if ok else (r.stderr or "")[-200:]})
    return {"rows": rows, "ready": sum(1 for x in rows if x["status"] == "ready"),
            "failed": sum(1 for x in rows if x["status"] == "failed"),
            "note": "預覽用代理、輸出用原片；失敗逐條隔離唔停其他。"}

def project_health(project):
    p = project or {}; issues = []
    def add(kind, label, fix, fixable):
        issues.append({"id": f"{kind}-{len(issues)+1}", "kind": kind, "label": label,
                       "fix": fix, "fixable": fixable})
    for i, c in enumerate(p.get("clips") or []):
        if c.get("kind") != "card" and float(c.get("out") or 0) <= float(c.get("in") or 0):
            add("time-inverted", f"片段 {i+1} 時間倒置", "交換 in/out", True)
    for ti, tr in enumerate(p.get("subTracks") or []):
        cues = tr.get("cues") or []
        for i, c in enumerate(cues):
            if float(c.get("end") or 0) <= float(c.get("start") or 0):
                add("cue-inverted", f"字幕軌 {ti+1} 第 {i+1} 句完結 ≤ 開始", "完結=開始+0.8", True)
            if i + 1 < len(cues) and float(cues[i+1].get("start") or 0) < float(c.get("end") or 0):
                add("cue-overlap", f"字幕軌 {ti+1} 第 {i+1}/{i+2} 句重疊", "下一句推後", True)
    lic = list(p.get("broll") or []) + list(p.get("sfxMarkers") or [])
    if (p.get("music") or {}).get("name"):
        lic.append(p["music"])
    for x in lic:
        if not (x.get("licence") or x.get("license") or x.get("licenceNote")):
            add("licence-missing", "素材未記授權：" + str(x.get("name") or x.get("title") or "?"),
                "人手補授權（唔作）", False)
    if p.get("fps") is not None and int(p["fps"]) not in (24, 25, 30, 50, 60):
        add("export-conflict", f"fps {p['fps']} 異常", "改 30", True)
    if p.get("quality") and p["quality"] not in QUALITY:
        add("export-conflict", f"解像度異常 {p['quality']}", "改 1080p", True)
    if p.get("format") and p["format"] not in ("9:16", "16:9", "1:1", "4:5"):
        add("export-conflict", f"比例異常 {p['format']}", "改 9:16", True)
    return {"issues": issues, "healthy": not issues,
            "note": "一鍵修復只修可安全自動修嘅；修前備份，缺片/授權唔作。"}

def apply_health_fix(project):
    import copy
    backup = copy.deepcopy(project or {})
    p = copy.deepcopy(project or {})
    for c in p.get("clips") or []:
        if c.get("kind") != "card" and float(c.get("out") or 0) <= float(c.get("in") or 0):
            c["in"], c["out"] = c.get("out") or 0, max(float(c.get("in") or 0), float(c.get("out") or 0) + 1)
    for tr in p.get("subTracks") or []:
        cues = sorted(tr.get("cues") or [], key=lambda c: float(c.get("start") or 0))
        for i, c in enumerate(cues):
            c["start"] = max(0.0, float(c.get("start") or 0))
            if float(c.get("end") or 0) <= c["start"]:
                c["end"] = round(c["start"] + 0.8, 2)
            if i + 1 < len(cues) and float(cues[i+1].get("start") or 0) < float(c["end"]):
                cues[i+1]["start"] = float(c["end"])
        tr["cues"] = cues
    if p.get("fps") is not None and int(p["fps"]) not in (24, 25, 30, 50, 60):
        p["fps"] = 30
    if p.get("quality") and p["quality"] not in QUALITY:
        p["quality"] = "1080p"
    if p.get("format") and p["format"] not in ("9:16", "16:9", "1:1", "4:5"):
        p["format"] = "9:16"
    return {"project": p, "backup": backup, "after": project_health(p)}

def naming_template(template, variables, existing=None):
    v = variables or {}
    def stem(x):
        s = re.sub(r"[\\/:*?\"<>|\s]+", "-", str(x or "essencecut")).strip("-")
        return s[:60] or "essencecut"
    vals = {"date": v.get("date") or time.strftime("%Y-%m-%d"),
            "project": stem(v.get("project") or v.get("title")),
            "title": stem(v.get("title") or v.get("project")),
            "version": "v" + str(v.get("version") or "3.0.0").lstrip("v"),
            "platform": stem(v.get("platform") or "shorts"),
            "ratio": str(v.get("ratio") or "9:16").replace(":", "x"),
            "quality": v.get("quality") or "1080p",
            "index": f"{int(v.get('index') or 1):02d}"}
    name = re.sub(r"\{(\w+)\}", lambda m: str(vals.get(m.group(1), "")),
                  template or "{date}_{project}_{platform}_{ratio}")
    name = stem(name.replace("_", "-")).replace("-", "_") + (v.get("ext") or ".mp4")
    taken = {str(x).lower() for x in (existing or [])}
    base, ext = os.path.splitext(name); n = 2; out = name
    while out.lower() in taken:
        out = f"{base}-{n}{ext}"; n += 1
    return {"name": out, "collided": n > 2, "note": "重名加 -2 防撞，唔覆寫。"}

FORMAT_GUIDE = {
    "mov": ("MOV", "編碼可能 HEVC/ProRes，瀏覽器未必播到"),
    "hevc": ("HEVC/H.265", "Safari 較大機會，Chrome/Firefox 唔保證"),
    "h265": ("HEVC/H.265", "Safari 較大機會，Chrome/Firefox 唔保證"),
    "prores": ("ProRes", "瀏覽器一般唔支援，要轉碼"),
    "av1": ("AV1", "新瀏覽器多數支援，舊裝置可能慢"),
    "mkv": ("MKV", "瀏覽器一般唔直接播"),
    "h264": ("MP4/H.264", "最穩陣"), "mp4": ("MP4/H.264", "最穩陣"),
    "webm": ("WebM", "Safari 支援有限")}

def format_guide(path):
    ext = os.path.splitext(str(path))[1].lstrip(".").lower()
    codec = ""
    info = probe_media(path) if os.path.isfile(str(path)) else None
    if info:
        codec = str(info.get("codec") or "").lower()
    key = codec or ext
    label, risk = FORMAT_GUIDE.get(key, FORMAT_GUIDE.get(ext, ("未知", "唔扮支援，先轉 MP4")))
    return {"file": os.path.basename(str(path)), "ext": ext, "codec": codec or "未探測",
            "label": label, "risk": risk,
            "transcodeCommand": f'python3 desktop/essencecut.py --transcode "{os.path.basename(str(path))}" --out "原片.mp4"',
            "proxyCommand": f'python3 desktop/essencecut.py --proxy "{os.path.basename(str(path))}" --out "原片_proxy.mp4"',
            "note": "播唔到就轉 H.264 MP4 或生成代理，原片保留。"}

def main(argv=None):
    _force_utf8_stdio()
    ap = argparse.ArgumentParser(description="CantonReel Studio desktop renderer / 精剪工坊桌面渲染")
    ap.add_argument("--version", action="version", version="CantonReel Studio v3.0.0")
    ap.add_argument("--project", help="project JSON exported from WebApp")
    ap.add_argument("--media-dir", default=".", help="folder containing source media files")
    ap.add_argument("--out", help="output .mp4/.mkv/.webm (or .srt/.json for --transcribe/--beats)")
    ap.add_argument("--transcribe", nargs="?", const="__essence__", metavar="AUDIO",
                    help="local Whisper transcription to SRT; with --essence (no value) auto-transcribe videos without sidecar SRT")
    ap.add_argument("--asr-chunk-sec", type=int, default=600, help="transcription chunk seconds (resume checkpoint)")
    ap.add_argument("--allow-missing-media", action="store_true", help="render colour cards for missing media (explicit opt-in)")
    ap.add_argument("--transcode", metavar="VIDEO", help="convert HEVC/MOV/MKV/AVI to browser-friendly MP4 at --out")
    ap.add_argument("--asr-backends", action="store_true", help="list detected local ASR backends + model sizes")
    ap.add_argument("--asr-lang", default="yue", help="ASR language, default yue (Cantonese)")
    ap.add_argument("--asr-model", default="small", help="Whisper model size")
    ap.add_argument("--beats", metavar="AUDIO", help="detect music beats to JSON (BPM is an estimate)")
    ap.add_argument("--soft-subs", action="store_true", help="mux all subtitle tracks as soft subtitles")
    ap.add_argument("--loudnorm", action="store_true", help="loudness normalisation")
    ap.add_argument("--denoise", action="store_true", help="FFT denoise (afftdn)")
    ap.add_argument("--dereverb", action="store_true", help="dereverb-style repair chain (afftdn+compressor)")
    ap.add_argument("--proxy", metavar="VIDEO", help="make 854px proxy preview to --out")
    ap.add_argument("--sync-offset", nargs=2, metavar=("A","B"), help="estimate B offset vs A by waveform")
    ap.add_argument("--export-xml", choices=["fcpxml","premiere"], help="export XML subset from --project to --out")
    ap.add_argument("--qr", metavar="TEXT", help="generate QR SVG locally via bundled core.js (node)")
    ap.add_argument("--batch", help="folder of project JSONs; renders each to --out folder (queue)")
    ap.add_argument("--dry-run", action="store_true", help="print ffmpeg command only")
    ap.add_argument("--watch", metavar="FOLDER", help="autopilot draft: watch folder, new videos get highlight draft reports (never auto-publish)")
    ap.add_argument("--once", action="store_true", help="with --watch: single scan pass then exit (test mode)")
    ap.add_argument("--watch-interval", type=int, default=30, help="watch poll seconds (default 30)")
    ap.add_argument("--watch-out", help="draft report output folder (default FOLDER/essencecut-drafts)")
    ap.add_argument("--watch-target", type=int, default=60, help="draft target seconds")
    ap.add_argument("--watch-segments", type=int, default=5, help="draft segment count")
    ap.add_argument("--topic", help="topic-to-video: draft script + stock keywords plan (no footage needed)")
    ap.add_argument("--keywords", default="", help="comma keywords for --topic stock matching")
    ap.add_argument("--topic-sec", type=int, default=60, help="--topic target seconds")
    ap.add_argument("--topic-segments", type=int, default=0, help="--topic segment count (0=auto)")
    ap.add_argument("--voice", default="zh-HK-HiuMaanNeural", help="voice id (Edge TTS free; Cantonese first)")
    ap.add_argument("--voice-rate", type=float, default=1.0, help="speech rate 0.5-2.0")
    ap.add_argument("--format", default="9:16", help="--topic format")
    ap.add_argument("--config", help="one settings file (JSON/TOML) with defaults; keys are dropped")
    ap.add_argument("--proxy-url", help="proxy for slow stock downloads (desktop only; password never stored/echoed)")
    ap.add_argument("--portable", action="store_true", help="print portable zero-install info")
    ap.add_argument("--essence", nargs="+", metavar="VIDEO",
                    help="v1.5: auto-cut highlights from one/many long videos (sidecar .srt per video) to --out MP4")
    ap.add_argument("--total-sec", type=float, default=60, help="--essence total output seconds")
    ap.add_argument("--segments", type=int, default=5, help="--essence clip count")
    ap.add_argument("--min-seg", type=float, default=3, help="--essence min clip seconds")
    ap.add_argument("--max-seg", type=float, default=60, help="--essence max clip seconds")
    ap.add_argument("--must", default="", help="--essence must-have keywords (comma/newline)")
    ap.add_argument("--priority", default="", help="--essence priority topics")
    ap.add_argument("--avoid", default="", help="--essence avoid words")
    ap.add_argument("--quality", default="1080p", choices=["480p", "720p", "1080p", "1440p", "4K"],
                    help="--essence resolution (short side)")
    ap.add_argument("--fps", type=int, default=30, help="--essence frame rate")
    ap.add_argument("--tier", default="standard", choices=["small", "standard", "high"],
                    help="--essence quality/file-size tier")
    ap.add_argument("--project-out", help="--essence also write project JSON here")
    ap.add_argument("--mode", default="general", choices=["general", "sermon", "teaching", "interview"],
                    help="v1.7 structured mode strategy")
    ap.add_argument("--variants", help="v1.7 batch ratios e.g. 9:16,16:9,1:1 (with --project)")
    ap.add_argument("--qualities", help="v1.7 batch qualities e.g. 1080p,720p")
    ap.add_argument("--variant-totals", help="v1.7 batch total seconds e.g. 60,30")
    ap.add_argument("--hooks", help="v1.7 batch hook variants, semicolon separated")
    ap.add_argument("--out-dir", help="v1.7 batch output folder")
    ap.add_argument("--publish-pack", action="store_true",
                    help="v1.7 write publish bundle ZIP to --out (no auto-upload)")
    ap.add_argument("--brand-kit", metavar="JSON", help="v1.8 apply brand kit JSON file to --project")
    ap.add_argument("--series-plan", type=int, metavar="EPISODES",
                    help="v1.8 print series episode plan JSON for --project")
    ap.add_argument("--quote-cards", action="store_true",
                    help="v1.9 batch quote cards ZIP to --out (local, no upload)")
    ap.add_argument("--platform-check", metavar="PLATFORM",
                    help="v1.9 check tiktok/reels/shorts/youtube/bilibili/xiaohongshu specs")
    ap.add_argument("--file-mb", type=float, help="estimated file MB for --platform-check")
    ap.add_argument("--audio-repair", choices=list(AUDIO_REPAIR_PRESETS),
                    help="v1.9 audio repair preset applied when rendering --project")
    ap.add_argument("--loop-point", metavar="AUDIO",
                    help="v1.9 find low-energy music loop point (JSON)")
    ap.add_argument("--privacy-scan", action="store_true",
                    help="v1.7 scan project text for email/phone/HKID/sensitive words")
    ap.add_argument("--doctor", action="store_true",
                    help="v2.0 detect FFmpeg/Whisper/Node + install guidance (never auto-installs)")
    ap.add_argument("--export-format", choices=["edl", "otio", "fcpxml", "premiere"],
                    help="v2.0 export interchange format from --project to --out")
    ap.add_argument("--import-edl", metavar="FILE",
                    help="v2.0 import EDL basic clips to project JSON at --out")
    ap.add_argument("--queue-status", metavar="FILE",
                    help="v2.0 print render queue status JSON file")
    ap.add_argument("--package-plan", nargs="?", const="linux",
                    choices=["macos", "windows", "linux"],
                    help="v2.0 desktop packaging plan (PyInstaller; no Release)")
    ap.add_argument("--lut-check", metavar="FILE",
                    help="v2.0 validate a 3D .cube LUT file")
    ap.add_argument("--scene-detect", metavar="VIDEO",
                    help="v2.1 FFmpeg scene cut detection to JSON")
    ap.add_argument("--scene-threshold", type=float, default=0.4,
                    help="--scene-detect threshold 0-1")
    ap.add_argument("--silence-detect", metavar="MEDIA",
                    help="v2.1 FFmpeg silence ranges to JSON (suggestions only)")
    ap.add_argument("--animated-image", metavar="VIDEO", help="v2.5 export GIF/WebP animated image to --out")
    ap.add_argument("--anim-format", choices=["gif", "webp"], default="gif", help="--animated-image format")
    ap.add_argument("--anim-width", type=int, default=480, help="--animated-image width px")
    ap.add_argument("--anim-fps", type=int, default=12, help="--animated-image fps")
    ap.add_argument("--anim-start", type=float, default=0, help="--animated-image start sec")
    ap.add_argument("--anim-dur", type=float, default=3, help="--animated-image duration sec")
    ap.add_argument("--audio-edition", metavar="MEDIA", help="v2.5 podcast MP3/M4A + waveform cover to --out")
    ap.add_argument("--audio-format", choices=["mp3", "m4a"], default="mp3", help="--audio-edition format")
    ap.add_argument("--mixer", metavar="JSON", help="v2.5 multitrack mixer plan JSON file")
    ap.add_argument("--tts-check", action="store_true", help="v2.3 detect free/local TTS tools (no auto-download)")
    ap.add_argument("--qc", metavar="FILE", help="v2.4 export QC report (black/freeze/loudness/peak/integrity)")
    ap.add_argument("--media-library", metavar="DIR", help="v2.4 local media index + duplicate detection")
    ap.add_argument("--parse-chapters", metavar="FILE", help="v2.4 parse pasted YouTube chapters text")
    ap.add_argument("--podcast-rss", metavar="FILE", help="v2.4 parse local podcast RSS list (no download)")
    ap.add_argument("--shift-srt", metavar="FILE", help="v2.4 shift SRT timings by --offset-ms to --out")
    ap.add_argument("--offset-ms", type=int, default=0, help="--shift-srt offset milliseconds")
    ap.add_argument("--batch-projects", metavar="FILE", help="v2.4 batch project queue status JSON")
    ap.add_argument("--render-schedule", metavar="FILE", help="v2.4 render schedule plan JSON")
    ap.add_argument("--paused", action="store_true", help="--render-schedule paused state")
    ap.add_argument("--proxy-batch", metavar="DIR", help="v2.6 generate low-res proxies to --out-dir (originals kept)")
    ap.add_argument("--project-health", metavar="FILE", help="v2.6 project health check JSON")
    ap.add_argument("--fix", action="store_true", help="--project-health apply safe fixes to --out (backup written beside)")
    ap.add_argument("--naming-preview", metavar="TEMPLATE", help="v2.6 output naming template preview")
    ap.add_argument("--format-guide", metavar="FILE", help="v2.6 MOV/HEVC/ProRes/AV1 support guide + transcode command")
    ap.add_argument("--diarize-check", action="store_true",
                    help="v2.1 check speaker diarization tools (never downloads models)")
    ap.add_argument("--subtitle-convert", metavar="FILE",
                    help="v2.1 convert subtitle file (SRT/VTT/ASS/TTML/SBV) to --out")
    ap.add_argument("--to", choices=["srt", "vtt", "ass", "ssa", "ttml", "sbv"],
                    help="--subtitle-convert target format")
    # No arguments (e.g. double-click / smoke test): show usage, exit 0.
    # --help/-h are handled by argparse itself (prints help, exit 0).
    if not (sys.argv[1:] if argv is None else argv):
        ap.print_help()
        return 0
    args = ap.parse_args(argv)
    if args.portable:
        print("精剪工坊桌面版：單檔便攜、免安裝、免管理員權限；WebApp 開網址即用。")
        print("一個設定檔（--config config.toml / settings.json）帶住走，唔包 API Key。")
        print("API Key 用自己嘅（免費優先），唔用共享 Key。冇廣告、免費、任何人可用。")
        return 0
    if args.doctor:
        print(json.dumps(doctor(), ensure_ascii=False, indent=2)); return 0
    if args.package_plan:
        print(json.dumps(package_plan(args.package_plan), ensure_ascii=False, indent=2)); return 0
    if args.queue_status:
        try:
            print(json.dumps(queue_status_read(args.queue_status), ensure_ascii=False, indent=2))
        except Exception as e:
            print(f"佇列狀態讀取失敗：{e}", file=sys.stderr); return 2
        return 0
    if args.lut_check:
        result = parse_cube_lut(open(args.lut_check, encoding="utf-8", errors="ignore").read())
        print(json.dumps(result, ensure_ascii=False))
        return 0 if result.get("ok") else 2
    if args.import_edl:
        if not args.out: ap.error("--import-edl needs --out project.json")
        project = parse_edl(open(args.import_edl, encoding="utf-8", errors="ignore").read())
        open(args.out, "w", encoding="utf-8").write(
            json.dumps(project, ensure_ascii=False, indent=2))
        print(args.out); return 0
    if args.export_format:
        if not args.project or not args.out: ap.error("--export-format needs --project and --out")
        project = json.load(open(args.project, encoding="utf-8"))
        text = {"edl": build_edl, "otio": build_otio,
                "fcpxml": build_fcpxml, "premiere": build_premiere_xml}[args.export_format](project)
        open(args.out, "w", encoding="utf-8").write(text); print(args.out); return 0
    if args.scene_detect:
        try:
            print(json.dumps(scene_detect(args.scene_detect, args.scene_threshold),
                             ensure_ascii=False, indent=2)); return 0
        except Exception as e:
            print(str(e), file=sys.stderr); return 2
    if args.silence_detect:
        try:
            print(json.dumps(silence_detect(args.silence_detect),
                             ensure_ascii=False, indent=2)); return 0
        except Exception as e:
            print(str(e), file=sys.stderr); return 2
    if args.animated_image:
        if not args.out: ap.error("--animated-image needs --out")
        try:
            print(json.dumps(animated_image(args.animated_image, args.out, args.anim_format,
                args.anim_width, args.anim_fps, args.anim_start, args.anim_dur), ensure_ascii=False, indent=2)); return 0
        except Exception as e:
            print(str(e), file=sys.stderr); return 2
    if args.audio_edition:
        if not args.out: ap.error("--audio-edition needs --out")
        try:
            print(json.dumps(audio_edition(args.audio_edition, args.out, args.audio_format), ensure_ascii=False, indent=2)); return 0
        except Exception as e:
            print(str(e), file=sys.stderr); return 2
    if args.mixer:
        print(json.dumps(mixer_filters(json.load(open(args.mixer, encoding="utf-8"))), ensure_ascii=False, indent=2)); return 0
    if args.tts_check:
        print(json.dumps(tts_check(), ensure_ascii=False, indent=2)); return 0
    if args.qc:
        print(json.dumps(qc_media(args.qc), ensure_ascii=False, indent=2)); return 0
    if args.media_library:
        print(json.dumps(media_library(args.media_library), ensure_ascii=False, indent=2)); return 0
    if args.parse_chapters:
        print(json.dumps(parse_youtube_chapters(open(args.parse_chapters, encoding="utf-8", errors="ignore").read()), ensure_ascii=False, indent=2)); return 0
    if args.podcast_rss:
        print(json.dumps(podcast_rss(open(args.podcast_rss, encoding="utf-8", errors="ignore").read()), ensure_ascii=False, indent=2)); return 0
    if args.shift_srt:
        if not args.out: ap.error("--shift-srt needs --out")
        open(args.out, "w", encoding="utf-8").write(shift_srt(open(args.shift_srt, encoding="utf-8", errors="ignore").read(), args.offset_ms))
        print(f"已偏移 {args.offset_ms}ms → {args.out}"); return 0
    if args.batch_projects:
        print(json.dumps(batch_projects(json.load(open(args.batch_projects, encoding="utf-8"))), ensure_ascii=False, indent=2)); return 0
    if args.render_schedule:
        print(json.dumps(render_schedule(json.load(open(args.render_schedule, encoding="utf-8")), paused=args.paused), ensure_ascii=False, indent=2)); return 0
    if args.proxy_batch:
        try:
            print(json.dumps(proxy_batch(args.proxy_batch, args.out_dir or "proxies"), ensure_ascii=False, indent=2)); return 0
        except Exception as e:
            print(str(e), file=sys.stderr); return 2
    if args.project_health:
        project = json.load(open(args.project_health, encoding="utf-8"))
        if args.fix:
            if not args.out: ap.error("--project-health --fix needs --out")
            r = apply_health_fix(project)
            open(args.out + ".bak.json", "w", encoding="utf-8").write(json.dumps(r["backup"], ensure_ascii=False, indent=2))
            open(args.out, "w", encoding="utf-8").write(json.dumps(r["project"], ensure_ascii=False, indent=2))
            print(json.dumps({"out": args.out, "backup": args.out + ".bak.json", "after": r["after"]}, ensure_ascii=False, indent=2)); return 0
        print(json.dumps(project_health(project), ensure_ascii=False, indent=2)); return 0
    if args.naming_preview:
        print(json.dumps(naming_template(args.naming_preview, {"project": "項目", "platform": "shorts"}), ensure_ascii=False, indent=2)); return 0
    if args.format_guide:
        print(json.dumps(format_guide(args.format_guide), ensure_ascii=False, indent=2)); return 0
    if args.diarize_check:
        print(json.dumps(diarize_check(), ensure_ascii=False, indent=2)); return 0
    if args.subtitle_convert:
        if not args.out or not args.to:
            ap.error("--subtitle-convert needs --to and --out")
        cues = parse_subtitle_text(open(args.subtitle_convert, encoding="utf-8",
                                        errors="ignore").read(), args.subtitle_convert)
        open(args.out, "w", encoding="utf-8").write(cues_to_format(cues, args.to))
        print(f"{args.out} ({len(cues)} cues; {SUB_FORMAT_NOTES[args.to]})"); return 0
    if args.config:
        try:
            cfg = load_config(args.config)
        except Exception as e:
            print(f"設定檔讀取失敗：{e}", file=sys.stderr); return 2
        for k, attr in (("voice", "voice"), ("voiceRate", "voice_rate"), ("format", "format"),
                        ("targetSec", "topic_sec")):
            if k in cfg:
                setattr(args, attr, cfg[k])
        print(f"已載入設定檔（{len(cfg)} 項，Key 已剔除）")
    if args.proxy_url:
        try:
            env = proxy_env(args.proxy_url)
        except ValueError as e:
            print(str(e), file=sys.stderr); return 2
        os.environ.update({k: v for k, v in env.items() if k.endswith("_PROXY")})
        print(f"代理已設定：{env['safeUrl']}" + ("（密碼唔儲存唔顯示）" if env["hadPassword"] else ""))
    if args.topic:
        try:
            plan = topic_plan(args.topic, keywords=args.keywords, target_sec=args.topic_sec,
                              segments=args.topic_segments, voice=args.voice,
                              voice_rate=args.voice_rate, fmt=args.format)
        except ValueError as e:
            print(str(e), file=sys.stderr); return 2
        text = topic_markdown(plan) if (args.out or "").endswith(".md") else \
            json.dumps(plan, ensure_ascii=False, indent=2)
        if args.out:
            open(args.out, "w", encoding="utf-8").write(text); print(args.out)
        else:
            print(text)
        return 0
    if args.watch:
        return watch_folder(args.watch, once=args.once, interval=args.watch_interval,
                            out_dir=args.watch_out, target_sec=args.watch_target,
                            segments=args.watch_segments)
    if args.asr_backends:
        print(json.dumps({"backends": asr_backends(), "models": WHISPER_MODELS,
                          "note": "模型唔會靜靜下載；首次明確使用所選模型時 backend 可能下載"}, ensure_ascii=False))
        return 0
    if args.transcode:
        if not args.out: ap.error("--transcode needs --out")
        cmd = transcode_command(args.transcode, args.out)
        print(" ".join(cmd))
        return 0 if args.dry_run else subprocess.run(cmd).returncode
    if args.transcribe and not args.essence:
        try:
            srt = transcribe_local(args.transcribe, lang=args.asr_lang, model=args.asr_model,
                                   chunk_sec=args.asr_chunk_sec,
                                   state_path=os.path.splitext(args.transcribe)[0] + ".essencecut-asr.json")
        except RuntimeError as e:
            print(str(e), file=sys.stderr); return 2
        if args.out:
            open(args.out, "w", encoding="utf-8").write(srt); print(args.out)
        else:
            print(srt)
        return 0
    if args.beats:
        try:
            beats, bpm = beats_from_audio(args.beats)
        except Exception as e:
            print(f"節拍分析失敗：{e}", file=sys.stderr); return 2
        payload = json.dumps({"beats": beats, "bpmEstimate": bpm, "estimate": True}, ensure_ascii=False)
        if args.out:
            open(args.out, "w", encoding="utf-8").write(payload); print(args.out)
        else:
            print(payload)
        return 0
    if args.proxy:
        if not args.out: ap.error("--proxy needs --out")
        cmd = proxy_command(args.proxy, args.out); print(" ".join(cmd))
        return 0 if args.dry_run else subprocess.run(cmd).returncode
    if args.sync_offset:
        try:
            off, conf = estimate_offset(energies_from_audio(args.sync_offset[0]),
                                        energies_from_audio(args.sync_offset[1]))
        except Exception as e:
            print(f"波形對齊失敗：{e}", file=sys.stderr); return 2
        payload = json.dumps({"offsetSec": off, "confidence": conf,
                              "note": "fine-tune manually" if conf > 0.35 else "low confidence, align manually"})
        if args.out: open(args.out,"w",encoding="utf-8").write(payload); print(args.out)
        else: print(payload)
        return 0
    if args.export_xml:
        if not args.project or not args.out: ap.error("--export-xml needs --project and --out")
        project = json.load(open(args.project, encoding="utf-8"))
        text = build_fcpxml(project) if args.export_xml == "fcpxml" else build_premiere_xml(project)
        open(args.out,"w",encoding="utf-8").write(text); print(args.out); return 0
    if args.qr:
        if not args.out: ap.error("--qr needs --out")
        core = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "core.js")
        node = shutil.which("node")
        if not node or not os.path.isfile(core):
            print("QR 生成需要 node + core.js；或喺 WebApp v1.2 卡生成。", file=sys.stderr); return 2
        js = ("const C=require(process.argv[1]);const r=C.qrSvg(process.argv[2],8);"
              "if(!r.ok){console.error(r.note);process.exit(2)}process.stdout.write(r.svg)")
        r = subprocess.run([node,"-e",js,core,args.qr], capture_output=True, text=True, encoding="utf-8", errors="replace")
        if r.returncode: print(r.stderr.strip(), file=sys.stderr); return r.returncode
        open(args.out,"w",encoding="utf-8").write(r.stdout); print(args.out); return 0
    if args.essence:
        if not args.out:
            ap.error("--essence needs --out")
        if not shutil.which("ffmpeg") and not args.dry_run:
            print("未找到 FFmpeg，請先安裝（見 README）。", file=sys.stderr); return 2
        project, report = essence_project(
            args.essence, total_sec=args.total_sec, seg_count=args.segments,
            min_seg=args.min_seg, max_seg=args.max_seg, must=args.must,
            priority=args.priority, avoid=args.avoid, ratio=args.format,
            quality=args.quality, fps=args.fps, tier=args.tier,
            transcribe=bool(args.transcribe), asr_lang=args.asr_lang,
            asr_model=args.asr_model, asr_chunk_sec=args.asr_chunk_sec, mode=args.mode)
        print(json.dumps({"actualSec": report["actualSec"], "targetSec": report["targetSec"],
                          "segments": [{k: seg[k] for k in ("sourceName", "start", "end", "score", "mustHits")}
                                       for seg in report["segments"]],
                          "foundMust": report["foundMust"], "missingMust": report["missingMust"],
                          "backups": len(report["backups"])}, ensure_ascii=False))
        if args.project_out:
            open(args.project_out, "w", encoding="utf-8").write(
                json.dumps(project, ensure_ascii=False, indent=2))
        if not project["clips"]:
            print("搵唔到可用片段（素材太短或避開字太多）。", file=sys.stderr); return 2
        sub = argparse.Namespace(**vars(args))
        sub.project = args.project_out or os.path.join(tempfile.gettempdir(), "essencecut-essence-project.json")
        if not args.project_out:
            open(sub.project, "w", encoding="utf-8").write(json.dumps(project, ensure_ascii=False))
        sub.media_dir = "."
        return main_with(sub)
    if args.loop_point:
        try:
            energies = energies_from_audio(args.loop_point)
        except Exception as e:
            print(f"loop 分析失敗：{e}", file=sys.stderr); return 2
        print(json.dumps(find_loop_point(energies), ensure_ascii=False))
        return 0
    if args.quote_cards or args.platform_check:
        if not args.project:
            ap.error("--quote-cards/--platform-check need --project")
        project = json.load(open(args.project, encoding="utf-8"))
        if args.platform_check:
            print(json.dumps(platform_check(project, args.platform_check, args.file_mb),
                             ensure_ascii=False))
            return 0
        if not args.out:
            ap.error("--quote-cards needs --out zip")
        print(json.dumps(quote_cards_zip(project, args.out, args.media_dir), ensure_ascii=False))
        return 0
    if args.series_plan:
        if not args.project:
            ap.error("--series-plan needs --project")
        with open(args.project, encoding="utf-8") as fh:
            print(json.dumps(series_plan(json.load(fh), args.series_plan), ensure_ascii=False))
        return 0
    if args.variants or args.publish_pack or args.privacy_scan:
        if not args.project:
            ap.error("--variants/--publish-pack/--privacy-scan need --project")
        project = json.load(open(args.project, encoding="utf-8"))
        if args.privacy_scan:
            text = json.dumps(project, ensure_ascii=False)
            print(json.dumps({"findings": privacy_scan_text(text),
                              "note": "提醒用途，唔係法律意見"}, ensure_ascii=False))
            return 0
        if args.publish_pack:
            if not args.out: ap.error("--publish-pack needs --out zip")
            print(json.dumps(publish_pack_zip(project, args.media_dir, args.out),
                             ensure_ascii=False))
            return 0
        out_dir = args.out_dir or args.out or "publish-variants"
        results = render_variants(
            project, args.media_dir, out_dir,
            ratios=[x.strip() for x in args.variants.split(",") if x.strip()],
            qualities=[x.strip() for x in (args.qualities or "").split(",") if x.strip()] or None,
            totals=[float(x) for x in (args.variant_totals or "").split(",") if x.strip()] or None,
            hooks=[x.strip() for x in (args.hooks or "").split(";") if x.strip()] or None,
            dry_run=args.dry_run)
        print(json.dumps({"jobs": results}, ensure_ascii=False))
        return 0 if all(j["status"] == "done" for j in results) else 1
    if not args.project or not args.out:
        ap.error("--project and --out are required unless --essence/--transcribe/--beats/--proxy/--sync-offset/--export-xml/--qr/--watch/--variants")
    if args.batch:
        os.makedirs(args.out, exist_ok=True); rc = 0
        for name in sorted(os.listdir(args.batch)):
            if name.endswith(".json"):
                sub = argparse.Namespace(**vars(args)); sub.batch = None
                sub.project = os.path.join(args.batch, name)
                sub.out = os.path.join(args.out, os.path.splitext(name)[0] + ".mp4")
                rc = main_with(sub) or rc
        return rc
    return main_with(args)

def main_with(args):
    with open(args.project, encoding="utf-8") as fh:
        project = json.load(fh)
    brand_path = getattr(args, "brand_kit", None)
    if brand_path:
        with open(brand_path, encoding="utf-8") as fh:
            kit = json.load(fh)
        project["brandKit"] = kit.get("kit") or kit
    if getattr(args, "audio_repair", None):
        project["audioRepairV19"] = {"preset": args.audio_repair}
    if not shutil.which("ffmpeg") and not args.dry_run:
        print("未找到 FFmpeg。請安裝：macOS `brew install ffmpeg` / Windows `winget install Gyan.FFmpeg` / "
              "Linux `sudo apt install ffmpeg`，或用 --dry-run 睇指令。", file=sys.stderr)
        return 2
    with tempfile.TemporaryDirectory() as td:
        cmd, _ = build_command(project, args.media_dir, args.out,
                               soft_subs=args.soft_subs, loudnorm=args.loudnorm, workdir=td, denoise=getattr(args,'denoise',False), dereverb=getattr(args,'dereverb',False))
        print(" ".join(cmd))
        if args.dry_run:
            return 0
        r = subprocess.run(cmd)
        return r.returncode

if __name__ == "__main__":
    raise SystemExit(main())
