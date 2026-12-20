#!/usr/bin/env python3
"""v2.0 desktop packaging helper (PyInstaller). Builds locally on request only;
never publishes a Release. FFmpeg is NOT bundled (licence varies by build) —
users install it themselves; run `essencecut --doctor` to check."""
import argparse, hashlib, json, os, platform, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def plan():
    system = platform.system().lower()
    plat = "macos" if system == "darwin" else "windows" if system == "windows" else "linux"
    exe = "essencecut.exe" if plat == "windows" else "essencecut"
    return {"platform": plat, "tool": "PyInstaller --onefile",
            "command": [sys.executable, "-m", "PyInstaller", "--onefile",
                        "--name", "essencecut", "desktop/essencecut.py"],
            "artifact": os.path.join("dist", exe),
            "licenceNote": "PyInstaller GPLv2 with distribution exception; "
                           "FFmpeg not bundled, install separately.",
            "honest": "No installer is claimed until a real build is verified; "
                      "CI artifacts are not a Release."}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--plan", action="store_true", help="print plan only")
    ap.add_argument("--build", action="store_true", help="really run PyInstaller")
    args = ap.parse_args()
    info = plan()
    if args.plan or not args.build:
        print(json.dumps(info, ensure_ascii=False, indent=2))
        return 0
    rc = subprocess.run(info["command"], cwd=ROOT).returncode
    artifact = os.path.join(ROOT, info["artifact"])
    if rc == 0 and os.path.isfile(artifact):
        digest = hashlib.sha256(open(artifact, "rb").read()).hexdigest()
        print(f"built {info['artifact']} sha256={digest}")
        smoke = subprocess.run([artifact, "--doctor"], capture_output=True, text=True)
        print(smoke.stdout[:2000])
        return smoke.returncode
    print("build failed; no installer produced", file=sys.stderr)
    return rc or 2


if __name__ == "__main__":
    raise SystemExit(main())
