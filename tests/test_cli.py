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
        with tempfile.TemporaryDirectory() as td:
            argv, subs = ec.build_command(PROJECT, td, os.path.join(td, "o.mp4"), workdir=td)
            joined = " ".join(argv)
            self.assertIn("concat=n=2", joined)
            self.assertIn("subtitles=", joined)
            self.assertIn("libx264", joined)
            self.assertTrue(subs and os.path.isfile(subs[0]))

    def test_build_soft_subs_multitrack(self):
        with tempfile.TemporaryDirectory() as td:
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
        with tempfile.TemporaryDirectory() as td:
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
                               capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr[-2000:])
            self.assertTrue(os.path.getsize(out) > 10000)
            probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                                    "stream=codec_type,width,height", "-of", "json", out],
                                   capture_output=True, text=True)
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
        with tempfile.TemporaryDirectory() as td:
            src = os.path.join(td, "src.mp4")
            subprocess.run(["ffmpeg", "-y", "-f", "lavfi", "-i", "testsrc=size=1280x720:rate=30:duration=4",
                            "-f", "lavfi", "-i", "sine=frequency=440:duration=4", "-shortest",
                            "-c:v", "libx264", "-c:a", "aac", src], check=True, capture_output=True)
            proj = json.loads(json.dumps(PROJECT))
            proj["clips"][0]["focusKfs"] = [{"t": 0, "x": 0.2, "y": 0.5}, {"t": 4, "x": 0.8, "y": 0.5}]
            proj["clips"][0]["out"] = 4
            pp = os.path.join(td, "p.json"); json.dump(proj, open(pp, "w"))
            out = os.path.join(td, "out.mp4")
            r = subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), "..", "desktop", "essencecut.py"),
                                "--project", pp, "--media-dir", td, "--out", out], capture_output=True, text=True)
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
        with tempfile.TemporaryDirectory() as td:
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
        with tempfile.TemporaryDirectory() as td:
            src = os.path.join(td, "src.mp4")
            subprocess.run(["ffmpeg","-y","-f","lavfi","-i","testsrc=size=1280x720:rate=30:duration=3",
                            "-f","lavfi","-i","sine=frequency=440:duration=3","-shortest",
                            "-c:v","libx264","-c:a","aac",src], check=True, capture_output=True)
            proxy = os.path.join(td, "proxy.mp4")
            r = subprocess.run([sys.executable, cli, "--proxy", src, "--out", proxy],
                               capture_output=True, text=True)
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
                               capture_output=True, text=True)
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
        with tempfile.TemporaryDirectory() as td:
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
        with tempfile.TemporaryDirectory() as td:
            open(os.path.join(td, "b.mov"), "wb").write(b"fake")
            r = subprocess.run([sys.executable, cli, "--watch", td, "--once"],
                               capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr[-1000:])
            self.assertIn("1 條新草稿", r.stdout)
            self.assertTrue(os.path.isfile(
                os.path.join(td, "essencecut-drafts", "b-draft.md")))
            r2 = subprocess.run([sys.executable, cli, "--watch", td, "--once"],
                                capture_output=True, text=True)
            self.assertIn("0 條新草稿", r2.stdout)
            r3 = subprocess.run([sys.executable, cli, "--watch",
                                 os.path.join(td, "nope"), "--once"],
                                capture_output=True, text=True)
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
        with tempfile.TemporaryDirectory() as td:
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
        with tempfile.TemporaryDirectory() as td:
            out = os.path.join(td, "plan.md")
            r = subprocess.run([sys.executable, cli, "--topic", "感恩",
                                "--keywords", "教會,敬拜", "--out", out],
                               capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr[-1000:])
            self.assertIn("主題出片計劃", open(out, encoding="utf-8").read())
            r2 = subprocess.run([sys.executable, cli, "--portable"],
                                capture_output=True, text=True)
            self.assertEqual(r2.returncode, 0)
            self.assertIn("免安裝", r2.stdout)
            self.assertIn("唔用共享 Key", r2.stdout)


if __name__ == "__main__":
    unittest.main()
