"""Desktop CLI tests: command assembly + real FFmpeg render when available."""
import json, os, shutil, subprocess, sys, tempfile, unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "desktop"))
import essencecut as ec  # noqa: E402

PROJECT = {
    "title": "測試精華", "format": "9:16", "quality": "720p", "fit": "cover",
    "filter": {"brightness": 1.05, "contrast": 1.05, "saturate": 1.1},
    "clips": [
        {"id": "a", "name": "src.mp4", "kind": "video", "in": 1, "out": 4, "srcDur": 8, "speed": 1, "volume": 1},
        {"id": "b", "name": "AI 插入", "kind": "card", "text": "增長 30%", "in": 0, "out": 2, "srcDur": 2, "speed": 1},
    ],
    "subTracks": [
        {"lang": "zh-Hant", "visible": True, "cues": [{"start": 0, "end": 2, "text": "記住呢句金句"}]},
        {"lang": "en", "visible": True, "cues": [{"start": 0, "end": 2, "text": "Remember this"}]},
    ],
}

class TestAssembly(unittest.TestCase):
    def test_dims(self):
        self.assertEqual(ec.dims("9:16", "1080p"), (1080, 1920))
        self.assertEqual(ec.dims("16:9", "720p"), (1280, 720))

    def test_srt(self):
        s = ec.cues_to_srt(PROJECT["subTracks"][0]["cues"])
        self.assertIn("00:00:00,000 --> 00:00:02,000", s)

    def test_build_burn(self):
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            argv, subs = ec.build_command(PROJECT, td, os.path.join(td, "o.mp4"), workdir=td)
            joined = " ".join(argv)
            self.assertIn("concat=n=2", joined)
            self.assertIn("subtitles=", joined)
            self.assertIn("libx264", joined)
            self.assertTrue(subs and os.path.isfile(subs[0]))

    def test_build_soft_subs_multitrack(self):
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            argv, subs = ec.build_command(PROJECT, td, os.path.join(td, "o.mkv"),
                                          soft_subs=True, loudnorm=True, workdir=td)
            joined = " ".join(argv)
            self.assertIn("loudnorm", joined)
            self.assertEqual(len(subs), 2)  # both subtitle tracks muxed
            self.assertIn("language=en", joined)

    def test_empty_project_rejected(self):
        with self.assertRaises(ValueError):
            ec.build_command({"clips": []}, ".", "o.mp4")

@unittest.skipUnless(shutil.which("ffmpeg"), "ffmpeg not available")
class TestRealRender(unittest.TestCase):
    def test_render_mp4_with_burned_subs(self):
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            src = os.path.join(td, "src.mp4")
            subprocess.run(["ffmpeg", "-y", "-f", "lavfi", "-i",
                            "testsrc=size=640x360:rate=30:duration=8",
                            "-f", "lavfi", "-i", "sine=frequency=440:duration=8",
                            "-shortest", "-c:v", "libx264", "-c:a", "aac", src],
                           check=True, capture_output=True)
            proj = os.path.join(td, "project.json")
            with open(proj, "w", encoding="utf-8") as fh:
                json.dump(PROJECT, fh, ensure_ascii=False)
            out = os.path.join(td, "out.mp4")
            r = subprocess.run([sys.executable,
                                os.path.join(os.path.dirname(__file__), "..", "desktop", "essencecut.py"),
                                "--project", proj, "--media-dir", td, "--out", out],
                               capture_output=True, text=True, encoding="utf-8", errors="replace")
            self.assertEqual(r.returncode, 0, r.stderr[-2000:])
            self.assertTrue(os.path.getsize(out) > 10000)
            probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                                    "stream=codec_type,width,height", "-of", "json", out],
                                   capture_output=True, text=True, encoding="utf-8", errors="replace")
            info = json.loads(probe.stdout)
            v = [s for s in info["streams"] if s["codec_type"] == "video"][0]
            self.assertEqual((v["width"], v["height"]), (720, 1280))  # 9:16 720p

class TestV11(unittest.TestCase):
    def test_focus_crop_expression(self):
        clip = {"focusKfs": [{"t": 0, "x": 0.2, "y": 0.5}, {"t": 4, "x": 0.8, "y": 0.5}]}
        f = ec.focus_crop_filter(clip, 720, 1280)
        self.assertIn("crop=720:1280", f); self.assertIn("lt(t,4", f)
        self.assertIn("crop=720:1280,setsar=1", ec.focus_crop_filter({}, 720, 1280))
    def test_beat_detection_synthetic(self):
        en = [(i * 0.05, 0.9 if i and abs((i * 0.05) % 0.5) < 0.051 else 0.1) for i in range(200)]
        beats, bpm = ec.detect_beats(en)
        self.assertGreaterEqual(len(beats), 8); self.assertTrue(100 <= bpm <= 140, bpm)
    def test_asr_guide_honest(self):
        self.assertIn("faster-whisper", ec.ASR_GUIDE); self.assertIn("唔會假裝內置模型", ec.ASR_GUIDE)
    @unittest.skipUnless(shutil.which("ffmpeg"), "ffmpeg not available")
    def test_focus_tracking_render_and_beats_audio(self):
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            src = os.path.join(td, "src.mp4")
            subprocess.run(["ffmpeg", "-y", "-f", "lavfi", "-i", "testsrc=size=1280x720:rate=30:duration=4",
                            "-f", "lavfi", "-i", "sine=frequency=440:duration=4", "-shortest",
                            "-c:v", "libx264", "-c:a", "aac", src], check=True, capture_output=True)
            proj = json.loads(json.dumps(PROJECT))
            proj["clips"][0]["focusKfs"] = [{"t": 0, "x": 0.2, "y": 0.5}, {"t": 4, "x": 0.8, "y": 0.5}]
            proj["clips"][0]["out"] = 4
            pp = os.path.join(td, "p.json"); json.dump(proj, open(pp, "w", encoding="utf-8"), ensure_ascii=False)
            out = os.path.join(td, "out.mp4")
            r = subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), "..", "desktop", "essencecut.py"),
                                "--project", pp, "--media-dir", td, "--out", out], capture_output=True, text=True, encoding="utf-8", errors="replace")
            self.assertEqual(r.returncode, 0, r.stderr[-1500:]); self.assertGreater(os.path.getsize(out), 5000)
            # synthetic click track 120bpm -> beats
            click = os.path.join(td, "click.wav")
            subprocess.run(["ffmpeg", "-y", "-f", "lavfi", "-i",
                            "aevalsrc='if(lt(mod(t,0.5),0.03),sin(2*PI*1000*t),0)':s=22050:d=6",
                            click], check=True, capture_output=True)
            beats, bpm = ec.beats_from_audio(click)
            self.assertGreaterEqual(len(beats), 6, beats); self.assertTrue(90 <= bpm <= 150, bpm)

    def test_v12_xml_and_proxy_and_offset(self):
        proj = json.loads(json.dumps(PROJECT))
        self.assertIn("fcpxml", ec.build_fcpxml(proj))
        self.assertIn("xmeml", ec.build_premiere_xml(proj))
        cmd = ec.proxy_command("in.mp4", "proxy.mp4")
        self.assertIn("854", " ".join(cmd))
        env_a = [(i*0.1, 0.9 if i % 37 == 0 else 0.05) for i in range(200)]
        env_b = [(t+1.7, v) for t, v in env_a]
        off, conf = ec.estimate_offset(env_a, env_b)
        self.assertAlmostEqual(off, 1.7, delta=0.11); self.assertGreater(conf, 0.5)
    def test_v12_audio_repair_and_music_duck_command(self):
        proj = json.loads(json.dumps(PROJECT))
        proj["audioRepair"] = {"denoise": True, "dereverb": True, "loudnorm": True}
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            # fake music file present -> sidechain ducking in filter graph
            open(os.path.join(td, "music.mp3"), "wb").write(b"fake")
            proj["music"] = {"name": "music.mp3", "volume": 0.3, "duck": True}
            argv, _ = ec.build_command(proj, td, os.path.join(td, "o.mp4"), workdir=td)
            graph = argv[argv.index("-filter_complex") + 1]
            self.assertIn("sidechaincompress", graph)
            self.assertIn("afftdn", graph); self.assertIn("loudnorm", graph)
    @unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("node"), "ffmpeg/node not available")
    def test_v12_proxy_render_sync_qr(self):
        cli = os.path.join(os.path.dirname(__file__), "..", "desktop", "essencecut.py")
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            src = os.path.join(td, "src.mp4")
            subprocess.run(["ffmpeg","-y","-f","lavfi","-i","testsrc=size=1280x720:rate=30:duration=3",
                            "-f","lavfi","-i","sine=frequency=440:duration=3","-shortest",
                            "-c:v","libx264","-c:a","aac",src], check=True, capture_output=True)
            proxy = os.path.join(td, "proxy.mp4")
            r = subprocess.run([sys.executable, cli, "--proxy", src, "--out", proxy],
                               capture_output=True, text=True, encoding="utf-8", errors="replace")
            self.assertEqual(r.returncode, 0, r.stderr[-1000:]); self.assertGreater(os.path.getsize(proxy), 3000)
            # delayed copy -> sync offset ~1.0s
            # irregular clicks (periodic clicks are inherently ambiguous for offset)
            import wave as _wave
            def _click_wav(path, shift):
                sr = 22050; frames = bytearray()
                clicks = [0.5, 1.3, 2.9, 4.2, 6.1]
                for i in range(sr * 9):
                    t = i / sr
                    v = 0.9 if any(abs(t - (c + shift)) < 0.04 for c in clicks) else 0.02
                    frames += int(v * 30000).to_bytes(2, "little", signed=True)
                with _wave.open(path, "wb") as wf:
                    wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(sr)
                    wf.writeframes(bytes(frames))
            orig = os.path.join(td, "orig.wav"); _click_wav(orig, 0)
            delayed = os.path.join(td, "delayed.wav"); _click_wav(delayed, 1.0)
            off, conf = ec.estimate_offset(ec.energies_from_audio(orig),
                                           ec.energies_from_audio(delayed))
            self.assertAlmostEqual(off, 1.0, delta=0.25, msg=f"off={off} conf={conf}")
            qr = os.path.join(td, "qr.svg")
            r = subprocess.run([sys.executable, cli, "--qr", "https://example.com/EP01", "--out", qr],
                               capture_output=True, text=True, encoding="utf-8", errors="replace")
            self.assertEqual(r.returncode, 0, r.stderr[-1000:])
            self.assertIn("<svg", open(qr, encoding="utf-8").read())



class TestWatchAutopilot(unittest.TestCase):
    def test_highlight_draft_uniform(self):
        plan = ec.highlight_draft("sermon.mp4", 3600, target_sec=60, segments=5)
        self.assertEqual(len(plan["candidates"]), 5)
        self.assertEqual(plan["status"], "draft-needs-review")
        self.assertIn("never-auto-publish", plan["note"])
        for c in plan["candidates"]:
            self.assertLess(c["start"], c["end"])
            self.assertLessEqual(c["end"], 3600)

    def test_highlight_draft_unknown_duration_honest(self):
        plan = ec.highlight_draft("x.mp4", None)
        self.assertEqual(plan["candidates"], [])
        self.assertIn("duration-unknown", plan["note"])
        self.assertIn("唔自動發布", ec.draft_markdown(plan))

    def test_watch_scan_once_and_dedupe(self):
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            open(os.path.join(td, "a.mp4"), "wb").write(b"fake")
            open(os.path.join(td, "notes.txt"), "w").write("ignore me")
            made = ec.watch_scan(td)
            self.assertEqual(len(made), 1)
            self.assertTrue(os.path.isfile(made[0]["json"]))
            self.assertTrue(os.path.isfile(made[0]["md"]))
            plan = json.load(open(made[0]["json"], encoding="utf-8"))
            self.assertEqual(plan["source"], "a.mp4")
            # second scan: unchanged file -> no new draft
            self.assertEqual(ec.watch_scan(td), [])
            # changed file -> new draft
            open(os.path.join(td, "a.mp4"), "wb").write(b"fake-longer-content")
            self.assertEqual(len(ec.watch_scan(td)), 1)

    def test_watch_cli_once(self):
        cli = os.path.join(os.path.dirname(__file__), "..", "desktop", "essencecut.py")
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            open(os.path.join(td, "b.mov"), "wb").write(b"fake")
            r = subprocess.run([sys.executable, cli, "--watch", td, "--once"],
                               capture_output=True, text=True, encoding="utf-8", errors="replace")
            self.assertEqual(r.returncode, 0, r.stderr[-1000:])
            self.assertIn("1 條新草稿", r.stdout)
            self.assertTrue(os.path.isfile(
                os.path.join(td, "essencecut-drafts", "b-draft.md")))
            r2 = subprocess.run([sys.executable, cli, "--watch", td, "--once"],
                                capture_output=True, text=True, encoding="utf-8", errors="replace")
            self.assertIn("0 條新草稿", r2.stdout)
            r3 = subprocess.run([sys.executable, cli, "--watch",
                                 os.path.join(td, "nope"), "--once"],
                                capture_output=True, text=True, encoding="utf-8", errors="replace")
            self.assertEqual(r3.returncode, 2)

class TopicV14(unittest.TestCase):
    def test_topic_plan(self):
        plan = ec.topic_plan("感恩", keywords="教會,敬拜", target_sec=60)
        self.assertTrue(plan["ok"])
        self.assertEqual(len(plan["lines"]), 5)
        self.assertEqual(plan["lines"][0]["keyword"], "教會")
        self.assertTrue(plan["voice"]["id"].startswith("zh-HK-"))
        self.assertIn("no bundled shared API key", plan["note"])
        md = ec.topic_markdown(plan)
        self.assertIn("Pexels", md)
        with self.assertRaises(ValueError):
            ec.topic_plan("  ")

    def test_config_and_proxy(self):
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            cfg = os.path.join(td, "config.toml")
            open(cfg, "w", encoding="utf-8").write(
                '[essencecut]\nformat = "16:9"\ntargetSec = 45\napiKey = "sk-secret"\n')
            loaded = ec.load_config(cfg)
            self.assertEqual(loaded["format"], "16:9")
            self.assertNotIn("apiKey", loaded)
            js = os.path.join(td, "settings.json")
            json.dump({"magic": "ESSENCECUT-SETTINGS-1",
                       "settings": {"format": "1:1", "token": "x"}}, open(js, "w"))
            self.assertEqual(ec.load_config(js), {"format": "1:1"})
        env = ec.proxy_env("http://user:pass@127.0.0.1:7890")
        self.assertEqual(env["safeUrl"], "http://127.0.0.1:7890")
        self.assertTrue(env["hadPassword"])
        with self.assertRaises(ValueError):
            ec.proxy_env("ftp://example.com")

    def test_topic_cli_and_portable(self):
        cli = os.path.join(os.path.dirname(__file__), "..", "desktop", "essencecut.py")
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            out = os.path.join(td, "plan.md")
            r = subprocess.run([sys.executable, cli, "--topic", "感恩",
                                "--keywords", "教會,敬拜", "--out", out],
                               capture_output=True, text=True, encoding="utf-8", errors="replace")
            self.assertEqual(r.returncode, 0, r.stderr[-1000:])
            self.assertIn("主題出片計劃", open(out, encoding="utf-8").read())
            r2 = subprocess.run([sys.executable, cli, "--portable"],
                                capture_output=True, text=True, encoding="utf-8", errors="replace")
            self.assertEqual(r2.returncode, 0)
            self.assertIn("免安裝", r2.stdout)
            self.assertIn("唔用共享 Key", r2.stdout)


class TestV15Essence(unittest.TestCase):
    def _sources(self):
        def cues(lines):
            return [{"start": i * 10, "end": i * 10 + 10, "text": t}
                    for i, t in enumerate(lines)]
        return [
            {"id": "a", "name": "A.mp4", "dur": 70, "cues": cues(
                ["歡迎寒暄", "記住信心好重要。", "普通內容", "恩典係金句重點。",
                 "廣告時間", "盼望唔好放棄。", "結論感恩記住。"])},
            {"id": "b", "name": "B.mp4", "dur": 50, "cues": cues(
                ["開頭介紹", "秘訣係每日練習。", "中段普通", "終於成功好感恩。", "總結方法記住。"])},
        ]

    def test_dims_true_pixels(self):
        self.assertEqual(ec.dims("9:16", "720p"), (720, 1280))
        self.assertEqual(ec.dims("1:1", "1080p"), (1080, 1080))
        self.assertEqual(ec.dims("4:5", "1080p"), (1080, 1350))
        self.assertEqual(ec.dims("16:9", "1440p"), (2560, 1440))
        self.assertEqual(ec.dims("16:9", "4K"), (3840, 2160))
        self.assertGreater(ec.estimate_mbps("9:16", "1080p", 30), 1)

    def test_pick_essence_must_and_missing(self):
        r = ec.pick_essence(self._sources(), total_sec=40, seg_count=4,
                            min_seg=5, max_seg=20, must="金句,秘訣,不存在詞",
                            priority="信心,感恩", avoid="廣告")
        self.assertEqual(len(r["segments"]), 4)
        self.assertIn("金句", r["foundMust"])
        self.assertIn("秘訣", r["foundMust"])
        self.assertEqual(r["missingMust"], ["不存在詞"])
        self.assertAlmostEqual(r["actualSec"], 40, delta=2)
        self.assertTrue(all("廣告" not in s["text"] for s in r["segments"]))
        segs = r["segments"]
        for i in range(len(segs)):
            for j in range(i + 1, len(segs)):
                x, y = segs[i], segs[j]
                self.assertFalse(x["sourceId"] == y["sourceId"]
                                 and x["start"] < y["end"] and y["start"] < x["end"])
        self.assertTrue(r["backups"])

    def test_parse_srt_and_ass_highlight(self):
        cues = ec.parse_srt("1\n00:00:01,000 --> 00:00:03,500\n記住金句\n")
        self.assertEqual(len(cues), 1)
        self.assertEqual(cues[0]["start"], 1.0)
        ass = ec.cues_to_ass_highlight(cues, ["金句"], 720, 1280)
        self.assertIn("\\c&H00E6FF&", ass)
        self.assertIn("PlayResX: 720", ass)

    def test_build_command_fps_bitrate_highlight(self):
        proj = {"title": "T", "format": "9:16", "quality": "720p", "fps": 24,
                "tier": "high", "fit": "cover", "highlightKw": True,
                "essence": {"must": "金句", "priority": ""},
                "clips": [{"name": "card", "kind": "card", "in": 0, "out": 5,
                           "srcDur": 5, "speed": 1, "volume": 1}],
                "subTracks": [{"lang": "zh-Hant", "visible": True,
                               "style": {"size": 44},
                               "cues": [{"start": 0, "end": 3, "text": "記住金句"}]}],
                "filter": {}, "music": {}}
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            argv, subs = ec.build_command(proj, td, os.path.join(td, "o.mp4"), workdir=td)
            joined = " ".join(argv)
            self.assertIn("-r 24", joined)
            self.assertIn("-b:v", joined)
            self.assertTrue(any(p.endswith("burn.ass") for p in subs))
            self.assertIn("金句", open(subs[0], encoding="utf-8").read())

    def test_essence_cli_synthetic_render(self):
        if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
            self.skipTest("ffmpeg/ffprobe not available")
        cli = os.path.join(os.path.dirname(__file__), "..", "desktop", "essencecut.py")
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            # two synthetic long-ish videos with different must keywords in sidecar SRT
            specs = [("a.mp4", "testsrc=size=1280x720:rate=30:duration=30", "sine=frequency=440:duration=30",
                      [(0, 10, "歡迎寒暄普通內容"), (10, 20, "記住呢句金句好重要"), (20, 30, "結尾普通分享")]),
                     ("b.mp4", "smptebars=size=1280x720:rate=30:duration=30", "sine=frequency=660:duration=30",
                      [(0, 10, "另一條片開頭"), (10, 20, "秘訣係每日練習"), (20, 30, "最後總結")])]
            paths = []
            for name, vsrc, asrc, lines in specs:
                path = os.path.join(td, name)
                subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", vsrc,
                                "-f", "lavfi", "-i", asrc, "-shortest",
                                "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", path],
                               check=True)
                srt = "\n".join(f"{i+1}\n00:00:{a:02d},000 --> 00:00:{b:02d},000\n{t}\n"
                                 for i, (a, b, t) in enumerate(lines))
                open(os.path.splitext(path)[0] + ".srt", "w", encoding="utf-8").write(srt)
                paths.append(path)
            out = os.path.join(td, "essence.mp4")
            proj_out = os.path.join(td, "project.json")
            r = subprocess.run([sys.executable, cli, "--essence", paths[0], paths[1],
                                "--total-sec", "12", "--segments", "3",
                                "--min-seg", "2", "--max-seg", "8",
                                "--must", "金句,秘訣", "--format", "9:16",
                                "--quality", "720p", "--fps", "30",
                                "--out", out, "--project-out", proj_out],
                               capture_output=True, text=True, encoding="utf-8", errors="replace")
            self.assertEqual(r.returncode, 0, (r.stdout + r.stderr)[-2000:])
            self.assertIn("金句", r.stdout)
            self.assertIn('"missingMust": []', r.stdout)
            probe = json.loads(subprocess.run(
                ["ffprobe", "-v", "error", "-show_entries",
                 "stream=codec_type,width,height,r_frame_rate:format=duration",
                 "-of", "json", out], capture_output=True, text=True, encoding="utf-8", errors="replace", check=True).stdout)
            v = [s for s in probe["streams"] if s["codec_type"] == "video"][0]
            self.assertEqual((v["width"], v["height"]), (720, 1280))
            self.assertAlmostEqual(float(probe["format"]["duration"]), 12, delta=1.5)
            proj = json.load(open(proj_out, encoding="utf-8"))
            self.assertEqual(len(proj["clips"]), 3)
            sub_text = "".join(c["text"] for c in proj["subTracks"][0]["cues"])
            self.assertIn("金句", sub_text)
            self.assertIn("秘訣", sub_text)


if __name__ == "__main__":
    unittest.main()

class TestV16(unittest.TestCase):
    def test_whisper_mock_chunk_merge_resume(self):
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            src = os.path.join(td, "a.wav")
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi",
                            "-i", "sine=frequency=330:duration=12", src], check=True)
            state = os.path.join(td, "state.json")
            calls = []
            def backend(path, offset, lang, model):
                calls.append(offset)
                return [{"start": offset, "end": offset + 3, "text": f"段{int(offset)}金句",
                         "confidence": 0.9}]
            cues = ec.transcribe_cues(src, chunk_sec=5, state_path=state, backend_fn=backend)
            self.assertGreaterEqual(len(calls), 2)
            self.assertTrue(cues and cues[0]["confidence"] == 0.9)
            calls.clear()
            cues2 = ec.transcribe_cues(src, chunk_sec=5, state_path=state, backend_fn=backend)
            self.assertEqual(calls, [])  # resume: nothing re-transcribed
            self.assertEqual(len(cues2), len(cues))
            merged = ec.merge_cues([{"start": 0, "end": 2, "text": "同句"},
                                    {"start": 0.5, "end": 2.5, "text": "同句"}])
            self.assertEqual(len(merged), 1)
    def test_essence_transcribe_mock_cache_no_overwrite(self):
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            src = os.path.join(td, "talk.mp4")
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi",
                            "-i", "testsrc=size=320x180:rate=10:duration=20",
                            "-f", "lavfi", "-i", "sine=duration=20",
                            "-shortest", "-c:v", "libx264", "-c:a", "aac", src], check=True)
            def backend(path, offset, lang, model):
                return [{"start": i * 5, "end": i * 5 + 5,
                         "text": "呢度係金句重點內容。"} for i in range(4)]
            proj, report = ec.essence_project([src], total_sec=10, seg_count=2,
                min_seg=3, max_seg=10, must="金句", transcribe=True, transcribe_fn=backend)
            self.assertEqual(proj["version"], "1.7.0")
            self.assertTrue(os.path.isfile(os.path.join(td, "talk.essencecut.srt")))
            self.assertEqual(report["missingMust"], [])
    def test_missing_strict_and_transcode_and_rotation(self):
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            with self.assertRaises(ValueError):
                ec.build_command(PROJECT, td, os.path.join(td, "o.mp4"),
                                 workdir=td, strict_missing=True)
            cmd = " ".join(ec.transcode_command("in.mkv", "out.mp4"))
            self.assertIn("libx264", cmd)
            self.assertEqual(ec.rotation_dims(1920, 1080, 90), (1080, 1920, 90))
    @unittest.skipUnless(shutil.which("ffmpeg"), "ffmpeg")
    def test_no_audio_video_render(self):
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            src = os.path.join(td, "silent.mp4")
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi",
                            "-i", "testsrc=size=320x240:rate=10:duration=4",
                            "-c:v", "libx264", src], check=True)
            info = ec.probe_media(src)
            self.assertTrue(info["has_video"] and not info["has_audio"])
            proj = {"title": "無音軌", "format": "9:16", "quality": "720p",
                    "titleCard": "標題", "watermark": "EssenceCut",
                    "clips": [{"id": "a", "name": "silent.mp4", "source": "silent.mp4",
                               "kind": "video", "in": 0, "out": 3, "srcDur": 4,
                               "speed": 1, "volume": 1, "fadeIn": 0.3, "fadeOut": 0.3,
                               "title": "片段標題"}],
                    "subTracks": [{"lang": "zh-Hant", "visible": True,
                                   "cues": [{"start": 0, "end": 2, "text": "金句字幕"}]},
                                  {"lang": "en", "visible": True,
                                   "cues": [{"start": 0, "end": 2, "text": "Quote"}]}]}
            out = os.path.join(td, "out.mp4")
            argv, _ = ec.build_command(proj, td, out, workdir=td, strict_missing=True)
            r = subprocess.run(argv, capture_output=True, text=True, encoding="utf-8", errors="replace")
            self.assertEqual(r.returncode, 0, r.stderr[-1500:])
            probe = json.loads(subprocess.run(
                ["ffprobe", "-v", "error", "-show_entries",
                 "stream=codec_type,width,height", "-of", "json", out],
                capture_output=True, text=True, encoding="utf-8", errors="replace").stdout)
            kinds = {s["codec_type"] for s in probe["streams"]}
            self.assertEqual(kinds, {"video", "audio"})  # silent audio track added
            v = [s for s in probe["streams"] if s["codec_type"] == "video"][0]
            self.assertEqual((v["width"], v["height"]), (720, 1280))
    def test_v17_variant_jobs_and_privacy(self):
        jobs = ec.variant_jobs({"title": "講道 精華"}, ratios=["9:16", "16:9"],
                               qualities=["720p"], totals=[30, 60])
        self.assertEqual(len(jobs), 4)
        self.assertEqual(len({j["fileName"] for j in jobs}), 4)
        findings = ec.privacy_scan_text("打91234567 a@b.com 秘密", ["秘密"])
        self.assertEqual({f["kind"] for f in findings}, {"phone", "email", "sensitive-word"})
    @unittest.skipUnless(shutil.which("ffmpeg"), "ffmpeg")
    def test_v17_batch_two_ratios_and_publish_pack(self):
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            src = os.path.join(td, "src.mp4")
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi",
                            "-i", "testsrc=size=640x360:rate=15:duration=8",
                            "-f", "lavfi", "-i", "sine=duration=8",
                            "-shortest", "-c:v", "libx264", "-c:a", "aac", src], check=True)
            proj = {"title": "信心精華", "format": "9:16", "quality": "720p",
                    "targetSec": 6, "fps": 15,
                    "clips": [{"id": "a", "name": "src.mp4", "source": "src.mp4",
                               "kind": "video", "in": 0, "out": 6, "srcDur": 8,
                               "speed": 1, "volume": 1, "chapter": "金句"}],
                    "subTracks": [{"lang": "zh-Hant", "visible": True,
                                   "cues": [{"start": 0, "end": 3, "text": "記住金句"}]}]}
            out_dir = os.path.join(td, "variants")
            results = ec.render_variants(proj, td, out_dir,
                                         ratios=["9:16", "16:9"], qualities=["720p"],
                                         totals=[6])
            self.assertEqual([r["status"] for r in results], ["done", "done"], results)
            dims_seen = []
            for r in results:
                probe = json.loads(subprocess.run(
                    ["ffprobe", "-v", "error", "-show_entries",
                     "stream=width,height", "-show_entries", "format=duration",
                     "-of", "json", os.path.join(out_dir, r["fileName"])],
                    capture_output=True, text=True, encoding="utf-8", errors="replace").stdout)
                v = probe["streams"][0]
                dims_seen.append((v["width"], v["height"]))
                self.assertAlmostEqual(float(probe["format"]["duration"]), 6, delta=1.5)
            self.assertEqual(dims_seen, [(720, 1280), (1280, 720)])
            # no overwrite: second run gets -2 names
            results2 = ec.render_variants(proj, td, out_dir, ratios=["9:16"],
                                          qualities=["720p"], totals=[6])
            self.assertIn("-2.mp4", results2[0]["fileName"])
            pack = os.path.join(td, "pack.zip")
            info = ec.publish_pack_zip(proj, td, pack)
            import zipfile
            with zipfile.ZipFile(pack) as z:
                names = z.namelist()
            for expected in ("01-titles.txt", "04-chapters.txt", "05-subtitles.srt",
                             "08-project.json", "09-manifest.json", info["cover"]):
                self.assertIn(expected, names)

class TestV18(unittest.TestCase):
    def test_series_and_evaluation_helpers(self):
        proj = {"title": "信心", "clips": [{"in": 0, "out": 60, "speed": 1}]}
        plan = ec.series_plan(proj, 3)
        self.assertEqual(len(plan["episodes"]), 3)
        self.assertEqual(plan["episodes"][1]["start"], 20)
        report = ec.evaluation_report(hits=4, total=10, subtitle_errors=20, cue_total=100)
        self.assertEqual(report["hitRate"], 0.4)
        self.assertEqual(report["subtitleAccuracy"], 0.8)

    @unittest.skipUnless(shutil.which("ffmpeg"), "ffmpeg")
    def test_broll_music_brand_render(self):
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            src = os.path.join(td, "src.mp4")
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi",
                            "-i", "testsrc=size=640x360:rate=15:duration=6",
                            "-f", "lavfi", "-i", "sine=frequency=440:duration=6",
                            "-shortest", "-c:v", "libx264", "-c:a", "aac", src], check=True)
            broll = os.path.join(td, "broll.png")
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi",
                            "-i", "color=c=orange:s=320x180:d=1",
                            "-frames:v", "1", broll], check=True)
            music = os.path.join(td, "music.wav")
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi",
                            "-i", "sine=frequency=220:duration=3",
                            "-c:a", "pcm_s16le", music], check=True)
            proj = {"title": "信心精華", "format": "9:16", "quality": "720p", "fps": 15,
                    "brandKit": {"name": "教會", "color": "#0b5d4e", "accent": "#f59e0b",
                                 "titleCard": "品牌片頭", "endCard": "多謝收看",
                                 "watermark": "Church"},
                    "accessibility": {"signLanguageReserved": True},
                    "broll": [{"start": 1, "dur": 3, "keyword": "信心",
                               "assetName": "broll.png", "position": "pip",
                               "opacity": 0.9, "scale": 0.42, "licence": "self-made"}],
                    "music": {"name": "music.wav", "volume": 0.25, "duck": True,
                              "loopCrossfade": 1, "licence": "self-made",
                              "sfxMarks": [{"t": 2, "label": "重點", "name": "music.wav"}]},
                    "clips": [{"id": "a", "name": "src.mp4", "source": "src.mp4",
                               "kind": "video", "in": 0, "out": 6, "srcDur": 6,
                               "speed": 1, "volume": 1, "chapter": "金句"}],
                    "subTracks": [{"lang": "zh-Hant", "visible": True,
                                   "cues": [{"start": 0, "end": 3, "text": "記住金句"}]}]}
            out = os.path.join(td, "out.mp4")
            argv, _ = ec.build_command(proj, td, out, workdir=td, strict_missing=True)
            joined = " ".join(argv)
            self.assertIn("broll0", joined)
            self.assertIn("afade=t=in", joined)
            self.assertIn("品牌片頭", joined)
            r = subprocess.run(argv, capture_output=True, text=True, encoding="utf-8", errors="replace")
            self.assertEqual(r.returncode, 0, r.stderr[-2000:])
            probe = json.loads(subprocess.run(
                ["ffprobe", "-v", "error", "-show_entries",
                 "stream=codec_type,width,height", "-show_entries", "format=duration",
                 "-of", "json", out], capture_output=True, text=True, encoding="utf-8", errors="replace").stdout)
            v = [s for s in probe["streams"] if s["codec_type"] == "video"][0]
            self.assertEqual((v["width"], v["height"]), (720, 1280))
            self.assertAlmostEqual(float(probe["format"]["duration"]), 6, delta=1.5)
            self.assertIn("audio", {s["codec_type"] for s in probe["streams"]})


class TestV19(unittest.TestCase):
    def test_loop_point_audio_chain_platform_logo(self):
        energies = [(i * 0.1, 0.01 if i == 80 else 0.4) for i in range(120)]
        found = ec.find_loop_point(energies, bpm=75)
        self.assertEqual(found["loopSec"], 8.0)
        chain = ec.audio_repair_chain("room")
        self.assertIn("afftdn", chain)
        self.assertIn("alimiter", chain)
        self.assertIn("loudnorm=I=-16", chain)
        self.assertIn("I=-23", ec.audio_repair_chain("broadcast"))
        plan = ec.logo_overlay_plan({"logoScale": 0.2, "logoPos": "bottom-left",
                                     "logoOpacity": 0.8}, 720, 1280)
        self.assertEqual(plan["w"], 144)
        self.assertEqual(plan["x"], plan["margin"])
        proj = {"format": "9:16", "clips": [{"in": 0, "out": 200, "speed": 1}],
                "subTracks": [{"cues": [{"text": "x"}]}]}
        r = ec.platform_check(proj, "shorts", 50)
        self.assertFalse(r["ok"])
        self.assertEqual(r["checkedAt"], "2026-12-20")
        self.assertTrue(ec.platform_check(
            {"format": "16:9", "clips": [{"in": 0, "out": 60}],
             "subTracks": [{"cues": [1]}]}, "bilibili", 100)["ok"])

    @unittest.skipUnless(shutil.which("ffmpeg"), "ffmpeg")
    def test_logo_broll_video_loop_reframe_render_and_quote_cards(self):
        import zipfile
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            src = os.path.join(td, "src.mp4")
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi",
                            "-i", "testsrc=size=640x360:rate=15:duration=8",
                            "-f", "lavfi", "-i", "sine=frequency=440:duration=8",
                            "-shortest", "-c:v", "libx264", "-c:a", "aac", src], check=True)
            broll = os.path.join(td, "broll.mp4")
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi",
                            "-i", "testsrc2=size=320x180:rate=15:duration=6",
                            "-c:v", "libx264", "-an", broll], check=True)
            logo = os.path.join(td, "logo.png")
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi",
                            "-i", "color=c=yellow:s=200x200:d=1",
                            "-frames:v", "1", logo], check=True)
            music = os.path.join(td, "music.wav")
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi",
                            "-i", "sine=frequency=220:duration=5",
                            "-c:a", "pcm_s16le", music], check=True)
            proj = {"title": "信心精華", "format": "9:16", "quality": "720p", "fps": 15,
                    "brandKit": {"name": "教會", "color": "#0b5d4e", "accent": "#f59e0b",
                                 "logoName": "logo.png", "logoPos": "top-right",
                                 "logoScale": 0.18, "logoOpacity": 0.9},
                    "audioRepairV19": {"preset": "gentle"},
                    "broll": [{"start": 1, "dur": 3, "keyword": "信心",
                               "assetName": "broll.mp4", "position": "pip",
                               "opacity": 0.92, "scale": 0.42, "speed": 1.5,
                               "sourceIn": 0.5, "muted": True, "licence": "self-made"}],
                    "music": {"name": "music.wav", "volume": 0.25, "duck": True,
                              "loopSec": 4, "loopCrossfade": 1, "licence": "self-made"},
                    "clips": [{"id": "a", "name": "src.mp4", "source": "src.mp4",
                               "kind": "video", "in": 0, "out": 8, "srcDur": 8,
                               "speed": 1, "volume": 1, "chapter": "金句",
                               "reframe": {"mode": "subject-push", "keyframes": [
                                   {"t": 0, "zoom": 1, "x": 0.5, "y": 0.42},
                                   {"t": 8, "zoom": 1.12, "x": 0.5, "y": 0.42}]}}],
                    "subTracks": [{"lang": "zh-Hant", "visible": True,
                                   "cues": [{"start": 0, "end": 3,
                                             "text": "神愛世人 約翰福音 3:16"}]}]}
            out = os.path.join(td, "out.mp4")
            argv, _ = ec.build_command(proj, td, out, workdir=td, strict_missing=True)
            joined = " ".join(argv)
            self.assertIn("[logo]", joined)
            self.assertIn("acrossfade", joined)
            self.assertIn("zoompan", joined)
            self.assertIn("alimiter", joined)
            self.assertIn("trim=start=0.5", joined)
            r = subprocess.run(argv, capture_output=True, text=True, encoding="utf-8", errors="replace")
            self.assertEqual(r.returncode, 0, r.stderr[-2000:])
            probe = json.loads(subprocess.run(
                ["ffprobe", "-v", "error", "-show_entries",
                 "stream=codec_type,width,height", "-show_entries", "format=duration",
                 "-of", "json", out], capture_output=True, text=True, encoding="utf-8", errors="replace").stdout)
            v = [s for s in probe["streams"] if s["codec_type"] == "video"][0]
            self.assertEqual((v["width"], v["height"]), (720, 1280))
            self.assertAlmostEqual(float(probe["format"]["duration"]), 8, delta=1.5)
            self.assertIn("audio", {s["codec_type"] for s in probe["streams"]})
            pack = os.path.join(td, "quotes.zip")
            info = ec.quote_cards_zip(proj, pack, td)
            self.assertEqual(len(info["cards"]), 3)
            with zipfile.ZipFile(pack) as z:
                names = z.namelist()
                self.assertIn("quote-01-9x16.png", names)
                for card in info["cards"]:
                    data = z.read(card["name"])
                    self.assertEqual(data[:8], b"\x89PNG\r\n\x1a\n")
                    self.assertEqual(int.from_bytes(data[16:20], "big"), card["w"])
                    self.assertEqual(int.from_bytes(data[20:24], "big"), card["h"])


class TestV20Interchange(unittest.TestCase):
    def test_edl_round_trip_spaces(self):
        proj = {"title": "交接", "clips": [
            {"name": "my sermon clip.mp4", "in": 61.5, "out": 70, "speed": 1},
            {"name": "b.mp4", "in": 2, "out": 5, "speed": 1}]}
        parsed = ec.parse_edl(ec.build_edl(proj))
        self.assertEqual(parsed["title"], "交接")
        self.assertEqual(len(parsed["clips"]), 2)
        self.assertEqual(parsed["clips"][0]["name"], "my sermon clip.mp4")
        self.assertAlmostEqual(parsed["clips"][0]["in"], 61.5, delta=0.01)
        self.assertAlmostEqual(parsed["clips"][1]["timelineStart"], 8.5, delta=0.01)

    def test_otio_and_lut(self):
        proj = {"title": "T", "format": "9:16", "quality": "720p",
                "clips": [{"name": "a.mp4", "in": 1, "out": 4}]}
        otio = json.loads(ec.build_otio(proj))
        self.assertEqual(otio["OTIO_SCHEMA"], "Timeline.1")
        self.assertEqual(len(otio["tracks"]["children"][0]["children"]), 1)
        cube = 'TITLE "t"\nLUT_3D_SIZE 2\n' + "\n".join(
            f"{i % 2} {(i >> 1) % 2} {(i >> 2) % 2}" for i in range(8))
        self.assertTrue(ec.parse_cube_lut(cube)["ok"])
        self.assertFalse(ec.parse_cube_lut("LUT_3D_SIZE 2\n0 0 0")["ok"])

    def test_doctor_package_queue(self):
        doc = ec.doctor()
        self.assertIn(doc["platform"], ("macos", "windows", "linux"))
        self.assertTrue(any(r["item"] == "FFmpeg" for r in doc["rows"]))
        self.assertTrue(ec.package_plan("windows")["artifact"].endswith(".exe"))
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            path = os.path.join(td, "q.json")
            state = ec.queue_status_write(path, [
                {"id": "1", "status": "done"}, {"id": "2", "status": "failed",
                                                "error": "x"}])
            self.assertEqual((state["done"], state["failed"]), (1, 1))
            self.assertEqual(ec.queue_status_read(path)["done"], 1)

    def test_speed_curve_expand_freeze(self):
        clips = ec.expand_speed_curves([{
            "name": "a.mp4", "in": 10, "out": 18, "freezeSec": 2,
            "speedCurve": [{"t": 0, "speed": 1}, {"t": 4, "speed": 0.5},
                           {"t": 6, "speed": 0}]}])
        self.assertEqual(len(clips), 3)
        durs = [(c["out"] - c["in"]) / c["speed"] for c in clips]
        self.assertAlmostEqual(sum(durs), 10, delta=0.05)
        self.assertTrue(clips[2]["muted"])

    def test_cli_export_import_edl(self):
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            proj_path = os.path.join(td, "p.json")
            edl_path = os.path.join(td, "e.edl")
            back_path = os.path.join(td, "back.json")
            json.dump({"title": "T", "clips": [
                {"name": "a.mp4", "in": 0, "out": 3}]}, open(proj_path, "w"))
            self.assertEqual(ec.main(["--project", proj_path,
                                      "--export-format", "edl",
                                      "--out", edl_path]), 0)
            self.assertEqual(ec.main(["--import-edl", edl_path,
                                      "--out", back_path]), 0)
            self.assertEqual(len(json.load(open(back_path))["clips"]), 1)


@unittest.skipUnless(shutil.which("ffmpeg"), "ffmpeg not available")
class TestV20RealRender(unittest.TestCase):
    def test_transition_colour_chroma_layer_speed(self):
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            green = os.path.join(td, "green.mp4")
            plain = os.path.join(td, "plain.mp4")
            layer = os.path.join(td, "layer.png")
            subprocess.run(["ffmpeg", "-y", "-f", "lavfi", "-i",
                            "color=c=0x00b140:s=640x360:r=30:d=6",
                            "-f", "lavfi", "-i", "sine=frequency=440:d=6",
                            "-shortest", "-c:v", "libx264", "-c:a", "aac", green],
                           check=True, capture_output=True)
            subprocess.run(["ffmpeg", "-y", "-f", "lavfi", "-i",
                            "testsrc=size=640x360:rate=30:duration=6",
                            "-f", "lavfi", "-i", "sine=frequency=660:d=6",
                            "-shortest", "-c:v", "libx264", "-c:a", "aac", plain],
                           check=True, capture_output=True)
            subprocess.run(["ffmpeg", "-y", "-f", "lavfi", "-i",
                            "color=c=0xffcc00:s=320x180", "-frames:v", "1", layer],
                           check=True, capture_output=True)
            proj = {"title": "v20", "format": "9:16", "quality": "720p",
                    "transitionDur": 0.5,
                    "clips": [
                        {"id": "a", "name": "plain.mp4", "kind": "video",
                         "in": 0, "out": 4, "speed": 1, "volume": 1,
                         "color": {"preset": "warm-church"},
                         "speedCurve": [{"t": 0, "speed": 1},
                                        {"t": 2, "speed": 2}]},
                        {"id": "b", "name": "green.mp4", "kind": "video",
                         "in": 0, "out": 4, "speed": 1, "volume": 1,
                         "transition": "slide-left",
                         "chroma": {"enabled": True, "color": "#00b140",
                                    "similarity": 0.25, "blend": 0.05,
                                    "bg": "#123c33"}}],
                    "layers": [{"name": "layer", "assetName": "layer.png",
                                "start": 0.5, "dur": 3, "x": 0.6, "y": 0.05,
                                "scale": 0.34, "opacity": 0.9,
                                "blend": "normal", "licence": "synthetic"}],
                    "subTracks": [{"lang": "zh-Hant", "visible": True, "cues": [
                        {"start": 0, "end": 2, "text": "記住金句"}]}]}
            out = os.path.join(td, "out.mp4")
            argv, _ = ec.build_command(proj, td, out, workdir=td,
                                       strict_missing=True)
            joined = " ".join(argv)
            for needle in ("xfade=transition=slideleft", "acrossfade",
                           "chromakey=0x00b140", "colorbalance", "[layer0]"):
                self.assertIn(needle, joined)
            r = subprocess.run(argv, capture_output=True, text=True, encoding="utf-8", errors="replace")
            self.assertEqual(r.returncode, 0, r.stderr[-2000:])
            probe = json.loads(subprocess.run(
                ["ffprobe", "-v", "error", "-show_entries",
                 "stream=codec_type,width,height", "-show_entries",
                 "format=duration", "-of", "json", out],
                capture_output=True, text=True, encoding="utf-8", errors="replace").stdout)
            v = [s for s in probe["streams"] if s["codec_type"] == "video"][0]
            self.assertEqual((v["width"], v["height"]), (720, 1280))
            # speed curve 4s->3s, plus 4s clip, minus 0.5 transition overlap
            self.assertAlmostEqual(float(probe["format"]["duration"]), 6.5,
                                   delta=1.0)
            self.assertIn("audio", {s["codec_type"] for s in probe["streams"]})

class TestV21(unittest.TestCase):
    def test_cleanup_ranges_split(self):
        clips = ec.apply_cleanup_ranges([{"in": 0, "out": 10, "name": "a.mp4"}],
                                        [{"start": 3, "end": 6}])
        self.assertEqual([(c["in"], c["out"]) for c in clips], [(0.0, 3.0), (6.0, 10.0)])
        self.assertEqual(ec.apply_cleanup_ranges([{"in": 0, "out": 2}], []),
                         [{"in": 0, "out": 2}])

    def test_scene_and_silence_log_parse(self):
        log = "frame:1 pts_time:3.500\nlavfi.scene_score=0.912\n" \
              "frame:2 pts_time:3.700\nlavfi.scene_score=0.950\n"
        self.assertEqual([c["t"] for c in ec.parse_scene_log(log)], [3.5])
        sil = ec.parse_silence_log("silence_start: 2.0\nsilence_end: 4.5 | x")
        self.assertEqual(sil, [{"start": 2.0, "end": 4.5}])

    def test_diarize_check_honest(self):
        r = ec.diarize_check()
        self.assertEqual(len(r["tools"]), 3)
        self.assertIn("手動", r["manualNote"])

    def test_subtitle_format_roundtrip(self):
        cues = [{"start": 1, "end": 3.5, "text": "記住金句"},
                {"start": 4, "end": 6, "text": "Second"}]
        for fmt in ("ttml", "sbv", "ass", "srt", "vtt"):
            back = ec.parse_subtitle_text(ec.cues_to_format(cues, fmt), "x." + fmt)
            self.assertEqual(len(back), 2, fmt)
            self.assertIn(fmt, ec.SUB_FORMAT_NOTES)

    def test_real_render_silence_cut_and_scene(self):
        if not shutil.which("ffmpeg"):
            self.skipTest("no ffmpeg")
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            src = os.path.join(td, "src.mp4")
            # 3s red+ tone, 3s blue+silence, 3s green+ tone = 9s
            cmd = ["ffmpeg", "-y",
                   "-f", "lavfi", "-i", "color=c=red:s=720x1280:r=30:d=3",
                   "-f", "lavfi", "-i", "color=c=blue:s=720x1280:r=30:d=3",
                   "-f", "lavfi", "-i", "color=c=green:s=720x1280:r=30:d=3",
                   "-f", "lavfi", "-i", "sine=frequency=440:d=3",
                   "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo",
                   "-f", "lavfi", "-i", "sine=frequency=660:d=3",
                   "-filter_complex",
                   "[0:v][1:v][2:v]concat=n=3:v=1:a=0[v];"
                   "[4:a]atrim=0:3[sil];[3:a][sil][5:a]concat=n=3:v=0:a=1[a]",
                   "-map", "[v]", "-map", "[a]", "-t", "9", src]
            r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
            self.assertEqual(r.returncode, 0, r.stderr[-1500:])
            scenes = ec.scene_detect(src, 0.4)
            self.assertGreaterEqual(len(scenes["cuts"]), 1, scenes)
            sils = ec.silence_detect(src)
            self.assertGreaterEqual(len(sils["silences"]), 1, sils)
            proj = {"title": "cleanup", "format": "9:16", "quality": "720p",
                    "clips": [{"name": "src.mp4", "kind": "video", "in": 0, "out": 9}],
                    "cleanupRangesV21": [{"start": 3, "end": 6}],
                    "subTracks": [{"lang": "zh-Hant", "visible": True, "cues": [
                        {"start": 0, "end": 2, "text": "記住金句"}]}]}
            out = os.path.join(td, "out.mp4")
            argv, _ = ec.build_command(proj, td, out, workdir=td)
            r = subprocess.run(argv, capture_output=True, text=True, encoding="utf-8", errors="replace")
            self.assertEqual(r.returncode, 0, r.stderr[-1500:])
            probe = json.loads(subprocess.run(
                ["ffprobe", "-v", "error", "-show_entries",
                 "stream=codec_type,width,height", "-show_entries",
                 "format=duration", "-of", "json", out],
                capture_output=True, text=True, encoding="utf-8", errors="replace").stdout)
            v = [s for s in probe["streams"] if s["codec_type"] == "video"][0]
            self.assertEqual((v["width"], v["height"]), (720, 1280))
            # 9s minus accepted 3s silence range = ~6s
            self.assertAlmostEqual(float(probe["format"]["duration"]), 6.0, delta=1.0)

class TestCrossPlatform(unittest.TestCase):
    def test_drawtext_percent_literal(self):
        # expansion=none: % stays literal, no \% (Stray % on new FFmpeg)
        self.assertEqual(ec._drawtext_escape("增長 30%"), "增長 30%")
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            argv, _ = ec.build_command(PROJECT, td, os.path.join(td, "o.mp4"), workdir=td)
            graph = argv[argv.index("-filter_complex") + 1]
            self.assertIn("drawtext=text='增長 30%':expansion=none", graph)
            self.assertNotIn("\\%", graph)
    def test_filter_path_escape_windows(self):
        # Single backslash-colon inside the quoted option value: a double
        # backslash leaves the drive colon as an option separator and FFmpeg
        # parses the rest of the path as original_size (Windows CI failure).
        self.assertEqual(ec._filter_path_escape(r"C:\Users\runner\burn.ass"),
                         r"C\:/Users/runner/burn.ass")
        self.assertEqual(
            ec._filter_path_escape(
                r"C:\Users\RUNNER~1\AppData\Local\Temp\My Subs\burn.ass"),
            r"C\:/Users/RUNNER~1/AppData/Local/Temp/My Subs/burn.ass")
        self.assertEqual(ec._filter_path_escape("/tmp/x/burn.ass"), "/tmp/x/burn.ass")
    def test_subtitles_graph_windows_temp_path(self):
        # Simulate a Windows runner temp workdir in the assembled graph.
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            win_td = os.path.join(td, "C:", "Users", "RUNNER~1", "App Data")
            os.makedirs(win_td)
            argv, _ = ec.build_command(PROJECT, td, os.path.join(td, "o.mp4"),
                                       workdir=win_td)
            graph = argv[argv.index("-filter_complex") + 1]
            self.assertIn("subtitles='", graph)
            # POSIX keeps the literal C: dir; Windows ntpath drops that
            # component and the real drive colon leads the path instead.
            self.assertIn("RUNNER~1/App Data/burn.ass", graph)
            self.assertNotIn(r"C\\:", graph)  # never double-backslash colon
            if os.name == "nt":
                self.assertIn(r"subtitles='C\:/", graph)
    @unittest.skipUnless(shutil.which("ffmpeg"), "ffmpeg not available")
    def test_render_subtitles_colon_space_tilde_path(self):
        # Real FFmpeg: drive-style colon + ~ + space in the subtitle path
        # (the exact shape that failed on the Windows runner).
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            win_td = os.path.join(td, "C:", "Users", "RUNNER~1", "App Data")
            os.makedirs(win_td)
            src = os.path.join(td, "src.mp4")
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i",
                            "testsrc=size=640x360:rate=30:duration=4",
                            "-f", "lavfi", "-i", "sine=frequency=440:duration=4",
                            "-shortest", "-c:v", "libx264", "-c:a", "aac", src],
                           check=True, capture_output=True)
            argv, _ = ec.build_command(PROJECT, td, os.path.join(td, "out.mp4"),
                                       workdir=win_td)
            r = subprocess.run(argv, capture_output=True, text=True,
                               encoding="utf-8", errors="replace")
            self.assertEqual(r.returncode, 0, r.stderr[-1500:])
            self.assertNotIn("original_size", r.stderr)

class TestCliHelp(unittest.TestCase):
    # Regression: CI Smoke test CLI runs `essencecut --help`; --help and
    # no-args must print usage and exit 0 (never "unrecognized arguments").
    def _run_cli(self, *cli_args):
        script = os.path.join(os.path.dirname(__file__), "..", "desktop", "essencecut.py")
        return subprocess.run([sys.executable, script, *cli_args],
                              capture_output=True, text=True,
                              encoding="utf-8", errors="replace")
    def test_help_exit_zero(self):
        for flag in ("--help", "-h"):
            r = self._run_cli(flag)
            self.assertEqual(r.returncode, 0, r.stderr[-500:])
            self.assertIn("usage:", r.stdout)
            self.assertNotIn("unrecognized arguments", r.stdout + r.stderr)
    def test_no_args_exit_zero(self):
        r = self._run_cli()
        self.assertEqual(r.returncode, 0, r.stderr[-500:])
        self.assertIn("usage:", r.stdout)
    def test_help_cp1252_console(self):
        # Regression: Windows PyInstaller exe console is cp1252 (ignores
        # PYTHONUTF8); Chinese --help crashed UnicodeEncodeError in CI
        # Smoke test CLI (run 50620742136). Simulate cp1252 stdio.
        script = os.path.join(os.path.dirname(__file__), "..", "desktop", "essencecut.py")
        env = dict(os.environ, PYTHONIOENCODING="cp1252")
        env.pop("PYTHONUTF8", None)
        for cli_args in (["--help"], ["--version"], []):
            r = subprocess.run([sys.executable, script, *cli_args],
                               capture_output=True, env=env)
            out = r.stdout.decode("utf-8", errors="replace")
            err = r.stderr.decode("utf-8", errors="replace")
            self.assertEqual(r.returncode, 0, err[-500:])
            self.assertNotIn("UnicodeEncodeError", out + err)
            if cli_args == ["--version"]:
                self.assertIn("CantonReel Studio v", out)
            else:
                self.assertIn("usage:", out)
                self.assertIn("精剪工坊", out)
    def test_main_no_args_returns_zero(self):
        import contextlib, io
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            self.assertEqual(ec.main([]), 0)
        self.assertIn("usage:", buf.getvalue())


class TestV23(unittest.TestCase):
    def test_tts_check_honest(self):
        r = ec.tts_check()
        self.assertEqual(len(r["tools"]), 4)
        self.assertIn("唔自動下載", r["note"])

    def test_ass_anim_speaker_colours(self):
        tracks = [{"visible": True, "style": {"position": "bottom"}, "cues": [
            {"start": 0, "end": 2, "text": "金句", "speaker": "A"},
            {"start": 2, "end": 4, "text": "回應", "speaker": "B"}]}]
        ass = ec.cues_to_ass_multi(tracks, [], 720, 1280, anim="pop-word")
        self.assertIn(r"\fscx112", ass)
        self.assertNotEqual(ec.speaker_ass_color("A"), ec.speaker_ass_color("B"))
        reduced = ec.cues_to_ass_multi(tracks, [], 720, 1280, anim="pop-word", reduce_motion=True)
        self.assertIn(r"\fad(80,80)", reduced)
        self.assertNotIn(r"\fscx112", reduced)

    def test_graphics_and_narration_in_command(self):
        proj = json.loads(json.dumps(PROJECT))
        proj["subAnim"] = "keyword-zoom"
        proj["graphicsV23"] = [{"kind": "number", "title": "增長", "value": "30%", "start": 0, "dur": 3},
                               {"kind": "bar", "title": "比較", "start": 3, "dur": 2,
                                "rows": [{"label": "今年", "value": 30, "display": "30", "barPct": 100}]}]
        proj["titleAnimsV23"] = [{"preset": "lower-third", "band": "lower", "title": "本週金句",
                                  "subtitle": "詩篇", "start": 0, "dur": 3}]
        proj["newsV23"] = {"headline": "今日重點", "source": "官方", "ticker": "今日重點", "totalSec": 9}
        proj["narration"] = [{"assetName": "narr.wav", "start": 1, "gainDb": 3}]
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            open(os.path.join(td, "narr.wav"), "wb").write(b"fake")
            argv, subs = ec.build_command(proj, td, os.path.join(td, "o.mp4"), workdir=td)
            joined = " ".join(argv)
            self.assertIn("drawbox", joined)
            self.assertIn("adelay=1000|1000", joined)
            self.assertIn("volume=3.0dB", joined)
            ass = open(subs[0], encoding="utf-8").read()
            self.assertIn(r"\fscx104", ass)


class TestV24(unittest.TestCase):
    def test_chapters_rss_shift(self):
        ch = ec.parse_youtube_chapters("00:00 開場\n01:30 重點\n1:02:03 總結")
        self.assertEqual(len(ch["chapters"]), 3)
        self.assertEqual(ch["chapters"][1]["end"], 3723)
        rss = ec.podcast_rss('<rss><channel><item><title>第一集</title>'
                             '<enclosure url="https://example.com/a.mp3"/></item></channel></rss>')
        self.assertEqual(rss["items"][0]["title"], "第一集")
        out = ec.shift_srt("1\n00:00:01,000 --> 00:00:02,000\n金句\n", 500)
        self.assertIn("00:00:01,500 --> 00:00:02,500", out)
        back = ec.shift_srt(out, -5000)
        self.assertIn("00:00:00,000", back)

    def test_media_library_duplicates(self):
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            open(os.path.join(td, "a.mp4"), "wb").write(b"same-content")
            open(os.path.join(td, "b.mp4"), "wb").write(b"same-content")
            open(os.path.join(td, "c.mp4"), "wb").write(b"different!")
            r = ec.media_library(td)
            self.assertEqual(r["total"], 3)
            self.assertEqual(len(r["duplicates"]), 1)

    def test_batch_and_schedule(self):
        b = ec.batch_projects([{"title": "A"}, {"title": "B", "missingMedia": ["x"]},
                               {"title": "C", "error": "boom"}])
        self.assertEqual([x["status"] for x in b["items"]], ["queued", "blocked", "failed"])
        s = ec.render_schedule([{"title": "直片", "estSec": 60}], paused=True)
        self.assertEqual(s["items"][0]["status"], "paused")
        self.assertIn("唔扮背景", s["note"])

    def test_qc_missing_file(self):
        r = ec.qc_media("/nonexistent/nope.mp4")
        self.assertFalse(r["ok"])


class TestV25(unittest.TestCase):
    def test_mixer_filters_solo_eq(self):
        r = ec.mixer_filters({"voice": {"eq": "voice"}, "music": {},
                              "narration": {"solo": True}, "sfx": {"mute": True}})
        by = {x["id"]: x for x in r["tracks"]}
        self.assertTrue(by["voice"]["muted"])
        self.assertFalse(by["narration"]["muted"])
        r2 = ec.mixer_filters({"voice": {"eq": "voice", "pan": -0.5}})
        self.assertIn("equalizer", r2["tracks"][0]["ffmpeg"])

    @unittest.skipUnless(shutil.which("ffmpeg"), "ffmpeg required")
    def test_animated_image_and_audio_edition(self):
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            src = os.path.join(td, "src.mp4")
            subprocess.run(["ffmpeg", "-y", "-f", "lavfi",
                            "-i", "testsrc=size=360x640:rate=12:duration=2",
                            "-f", "lavfi", "-i", "sine=frequency=440:duration=2",
                            "-shortest", "-c:v", "libx264", "-pix_fmt", "yuv420p",
                            "-c:a", "aac", src],
                           capture_output=True, check=True)
            gif = os.path.join(td, "clip.gif")
            r = ec.animated_image(src, gif, "gif", 240, 10, 0, 1.5)
            self.assertTrue(r["ok"] and r["size"] > 0 and r["width"] == 240)
            mp3 = os.path.join(td, "podcast.mp3")
            a = ec.audio_edition(src, mp3, "mp3", 96, "測試",
                                 [{"start": 0, "title": "開場"}])
            self.assertTrue(a["ok"] and a["size"] > 0)
            self.assertTrue(a["cover"] and os.path.isfile(a["cover"]))
            self.assertEqual(a["chapters"], 1)


class TestV26(unittest.TestCase):
    def test_health_fix_backup_and_naming_format(self):
        proj = {"title": "測試", "fps": 17, "quality": "999p", "format": "3:2",
                "clips": [{"id": "c1", "name": "a.mp4", "in": 10, "out": 5}],
                "subTracks": [{"cues": [{"start": 0, "end": 3, "text": "一"},
                                        {"start": 2, "end": 2, "text": "二"}]}],
                "music": {"name": "bgm.mp3"}}
        h = ec.project_health(proj)
        kinds = [x["kind"] for x in h["issues"]]
        for k in ("time-inverted", "cue-overlap", "licence-missing", "export-conflict"):
            self.assertIn(k, kinds)
        r = ec.apply_health_fix(proj)
        self.assertEqual(r["backup"]["fps"], 17)
        self.assertEqual(r["project"]["fps"], 30)
        self.assertTrue(all(not x["fixable"] for x in r["after"]["issues"]))
        n = ec.naming_template("{date}_{project}_{platform}",
                               {"date": "2026-12-20", "project": "講道", "platform": "shorts"},
                               ["2026_12_20_講道_shorts.mp4"])
        self.assertEqual(n["name"], "2026_12_20_講道_shorts-2.mp4")
        self.assertTrue(n["collided"])
        g = ec.format_guide("講道.mov")
        self.assertEqual(g["label"], "MOV")
        self.assertIn("--transcode", g["transcodeCommand"])

    @unittest.skipUnless(shutil.which("ffmpeg"), "ffmpeg required")
    def test_proxy_batch_and_synthetic_export(self):
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
            src = os.path.join(td, "講道.mp4")
            subprocess.run(["ffmpeg", "-y", "-f", "lavfi",
                            "-i", "testsrc=size=1280x720:rate=12:duration=2",
                            "-f", "lavfi", "-i", "sine=frequency=440:duration=2",
                            "-shortest", "-c:v", "libx264", "-pix_fmt", "yuv420p",
                            "-c:a", "aac", src], capture_output=True, check=True)
            out_dir = os.path.join(td, "proxies")
            r = ec.proxy_batch(td, out_dir)
            self.assertEqual(r["ready"], 1)
            self.assertEqual(r["rows"][0]["exportSource"], "講道.mp4")
            proxy = os.path.join(out_dir, "講道_proxy.mp4")
            self.assertTrue(os.path.isfile(proxy) and os.path.getsize(proxy) > 0)
            info = ec.probe_media(proxy)
            self.assertLessEqual(max(info["width"], info["height"]), 854)
            g = ec.format_guide(src)
            self.assertEqual(g["codec"], "h264")
