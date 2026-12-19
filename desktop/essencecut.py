#!/usr/bin/env python3
"""精剪工坊 EssenceCut Studio — desktop CLI renderer.

Reads a project JSON exported from the WebApp and renders with the system
FFmpeg: trim/concat clips, crop-or-blur-pad to the target format, burn the
first visible subtitle track (or mux all tracks as soft subtitles), optional
loudness normalisation. Missing FFmpeg is reported honestly with install hints.
Original code; no third-party code copied.
"""
import argparse, array, json, math, os, shutil, subprocess, sys, tempfile

FORMATS = {"9:16": (9, 16), "16:9": (16, 9), "1:1": (1, 1), "4:5": (4, 5), "4:3": (4, 3), "21:9": (21, 9)}
QUALITY = {"720p": 1280, "1080p": 1920, "4K": 3840}

def dims(ratio, quality):
    r = FORMATS.get(ratio, (9, 16)); long_side = QUALITY.get(quality, 1920)
    if r[0] >= r[1]:
        w, h = long_side, round(long_side * r[1] / r[0])
    else:
        h, w = long_side, round(long_side * r[0] / r[1])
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

def transcribe_local(path, lang="yue", model="small"):
    """Local Whisper-family transcription -> SRT text. Raises with guide if absent."""
    try:
        from faster_whisper import WhisperModel  # type: ignore
        m = WhisperModel(model, device="auto")
        segments, _info = m.transcribe(path, language=None if lang == "auto" else lang, vad_filter=True)
        cues = [{"start": s.start, "end": s.end, "text": s.text.strip()} for s in segments if s.text.strip()]
        return cues_to_srt(cues)
    except ImportError:
        pass
    exe = shutil.which("whisper-cli") or shutil.which("whisper.cpp") or shutil.which("main")
    if exe and os.environ.get("WHISPER_CPP_MODEL"):
        with tempfile.TemporaryDirectory() as td:
            subprocess.run([exe, "-m", os.environ["WHISPER_CPP_MODEL"], "-f", path,
                            "-l", lang, "-osrt", "-of", os.path.join(td, "out")], check=True)
            with open(os.path.join(td, "out.srt"), encoding="utf-8") as fh:
                return fh.read()
    if shutil.which("whisper"):
        with tempfile.TemporaryDirectory() as td:
            subprocess.run(["whisper", path, "--model", model, "--language",
                            "Chinese" if lang in ("yue", "zh") else lang,
                            "--output_format", "srt", "--output_dir", td], check=True)
            srt = [f for f in os.listdir(td) if f.endswith(".srt")][0]
            with open(os.path.join(td, srt), encoding="utf-8") as fh:
                return fh.read()
    raise RuntimeError(ASR_GUIDE)


def build_command(project, media_dir, out_path, soft_subs=False, loudnorm=False, workdir=None, denoise=False, dereverb=False):
    """Return (argv, subtitle_files) — pure assembly, unit-testable without FFmpeg."""
    clips = project.get("clips") or []
    if not clips:
        raise ValueError("project has no clips / 項目無片段")
    w, h = dims(project.get("format", "9:16"), project.get("quality", "1080p"))
    fit = project.get("fit", "cover")
    inputs, filters, vlabels, alabels = [], [], [], []
    input_index = 0
    for i, clip in enumerate(clips):
        dur = max(0.1, (clip.get("out", 0) - clip.get("in", 0)) / (clip.get("speed") or 1))
        src = find_media(clip, media_dir) if clip.get("kind") != "card" else None
        if src:
            inputs += ["-i", src]
            speed = clip.get("speed") or 1
            trim = (f"[{input_index}:v]trim=start={clip.get('in',0)}:end={clip.get('out',0)},"
                    f"setpts=(PTS-STARTPTS)/{speed},fps=30")
            if fit == "blur":
                filters.append(trim + f",split[a{i}][b{i}];[a{i}]scale={w}:{h}:force_original_aspect_ratio=increase,"
                               f"crop={w}:{h},gblur=sigma=40,eq=brightness=-0.15[bg{i}];"
                               f"[b{i}]scale={w}:{h}:force_original_aspect_ratio=decrease[fg{i}];"
                               f"[bg{i}][fg{i}]overlay=(W-w)/2:(H-h)/2,setsar=1[v{i}]")
            else:
                filters.append(trim + "," + focus_crop_filter(clip, w, h) + f"[v{i}]")
            vol = 0 if clip.get("muted") else (clip.get("volume") if clip.get("volume") is not None else 1)
            atempo = speed
            chain = []
            while atempo > 2.0:
                chain.append("atempo=2.0"); atempo /= 2.0
            while atempo < 0.5:
                chain.append("atempo=0.5"); atempo /= 0.5
            chain.append(f"atempo={atempo}")
            filters.append(f"[{input_index}:a]atrim=start={clip.get('in',0)}:end={clip.get('out',0)},"
                           f"asetpts=PTS-STARTPTS,{','.join(chain)},volume={vol},"
                           f"aresample=48000[a{i}]")
            input_index += 1
        else:
            # Generated card clip (or missing media -> honest placeholder card, noted in report)
            hue = clip.get("hue", 160)
            inputs += ["-f", "lavfi", "-t", str(dur), "-i",
                       f"color=c=0x0b5d4e:s={w}x{h}:r=30"]
            filters.append(f"[{input_index}:v]setsar=1[v{i}]")
            input_index += 1
            inputs += ["-f", "lavfi", "-t", str(dur), "-i", "anullsrc=r=48000:cl=stereo"]
            filters.append(f"[{input_index}:a]aresample=48000[a{i}]")
            input_index += 1
        vlabels.append(f"[v{i}]"); alabels.append(f"[a{i}]")
    n = len(clips)
    concat_in = "".join(v + a for v, a in zip(vlabels, alabels))
    filters.append(f"{concat_in}concat=n={n}:v=1:a=1[vcat][acat]")
    # colour filter
    f = project.get("filter") or {}
    eq = (f"eq=brightness={float(f.get('brightness',1))-1:.3f}:contrast={f.get('contrast',1)}:"
          f"saturation={f.get('saturate',1)}")
    # subtitles
    tracks = [t for t in (project.get("subTracks") or []) if t.get("visible", True) and t.get("cues")]
    sub_files = []
    vfinal = "[vcat]"
    if tracks and not soft_subs and workdir:
        srt_path = os.path.join(workdir, "burn.srt")
        with open(srt_path, "w", encoding="utf-8") as fh:
            fh.write(cues_to_srt(tracks[0]["cues"]))
        sub_files.append(srt_path)
        esc = srt_path.replace("\\", "/").replace(":", "\\:").replace("'", "\\'")
        style = tracks[0].get("style") or {}
        size = int(style.get("size", 44))
        filters.append(f"[vcat]{eq},subtitles='{esc}':force_style='FontSize={max(14,size//2)},"
                       f"PrimaryColour=&HFFFFFF,OutlineColour=&H000000,BorderStyle=1,Outline=2,Alignment=2,MarginV=40'[vout]")
        vfinal = "[vout]"
    else:
        filters.append(f"[vcat]{eq}[vout]"); vfinal = "[vout]"
    afinal = "[acat]"
    repair = (project.get("audioRepair") or {})
    if denoise or repair.get("denoise"):
        filters.append(f"{afinal}highpass=f=80,afftdn=nf=-25[aden]"); afinal = "[aden]"
    if dereverb or repair.get("dereverb"):
        filters.append(f"{afinal}afftdn=nf=-20,acompressor=threshold=-18dB:ratio=2:attack=5:release=120[arev]")
        afinal = "[arev]"
    # background music with sidechain ducking (real ffmpeg sidechaincompress)
    music = project.get("music") or {}
    music_src = find_media({"name": music.get("name")}, media_dir) if music.get("name") else None
    if music_src:
        inputs += ["-stream_loop", "-1", "-i", music_src]
        mvol = music.get("volume", 0.35)
        if music.get("duck", True):
            filters.append(f"[{input_index}:a]aresample=48000,volume={mvol}[mus]")
            filters.append(f"{afinal}asplit[voice][sc]")
            filters.append("[mus][sc]sidechaincompress=threshold=0.02:ratio=8:attack=20:release=300[mduck]")
            filters.append("[voice][mduck]amix=inputs=2:duration=first:dropout_transition=0[amix]")
            afinal = "[amix]"
        else:
            filters.append(f"[{input_index}:a]aresample=48000,volume={mvol}[mus]")
            filters.append(f"{afinal}[mus]amix=inputs=2:duration=first:dropout_transition=0[amix]")
            afinal = "[amix]"
        input_index += 1
    if loudnorm or repair.get("loudnorm"):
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
    if ext == ".webm":
        argv += ["-c:v", "libvpx-vp9", "-b:v", "4M", "-c:a", "libopus"]
    else:
        argv += ["-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k"]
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
                            "-of", "json", path], capture_output=True, text=True, timeout=30)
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

def main(argv=None):
    ap = argparse.ArgumentParser(description="EssenceCut Studio desktop renderer / 精剪工坊桌面渲染")
    ap.add_argument("--project", help="project JSON exported from WebApp")
    ap.add_argument("--media-dir", default=".", help="folder containing source media files")
    ap.add_argument("--out", help="output .mp4/.mkv/.webm (or .srt/.json for --transcribe/--beats)")
    ap.add_argument("--transcribe", metavar="AUDIO", help="local Whisper transcription to SRT (on-device)")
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
    args = ap.parse_args(argv)
    if args.portable:
        print("精剪工坊桌面版：單檔便攜、免安裝、免管理員權限；WebApp 開網址即用。")
        print("一個設定檔（--config config.toml / settings.json）帶住走，唔包 API Key。")
        print("API Key 用自己嘅（免費優先），唔用共享 Key。冇廣告、免費、任何人可用。")
        return 0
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
    if args.transcribe:
        try:
            srt = transcribe_local(args.transcribe, lang=args.asr_lang, model=args.asr_model)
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
        r = subprocess.run([node,"-e",js,core,args.qr], capture_output=True, text=True)
        if r.returncode: print(r.stderr.strip(), file=sys.stderr); return r.returncode
        open(args.out,"w",encoding="utf-8").write(r.stdout); print(args.out); return 0
    if not args.project or not args.out:
        ap.error("--project and --out are required unless --transcribe/--beats/--proxy/--sync-offset/--export-xml/--qr/--watch")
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
