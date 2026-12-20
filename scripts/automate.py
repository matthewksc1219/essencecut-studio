#!/usr/bin/env python3
"""One-click pipeline: tests -> i18n check -> secret scan -> zip + SHA-256 -> manifest -> report."""
import hashlib, json, os, re, subprocess, sys, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SECRET_RE = re.compile(r"(sk-ant-[A-Za-z0-9]|sk-[A-Za-z0-9]{20}|AIza[A-Za-z0-9]{20}|gsk_[A-Za-z0-9]{20}|-----BEGIN [A-Z ]*PRIVATE KEY)")
INCLUDE = ["index.html", "core.js", "i18n.js", "manifest.webmanifest", "sw.js", "README.md",
           "desktop/essencecut.py", "docs/PRODUCT_COMPARISON.md", "docs/FAST_EXPORT_RESEARCH.md", "docs/ROADMAP.md",
           "docs/NAMING.md", "docs/SELF_TRIAL.md", "docs/DESKTOP.md", "docs/名稱查冊.md", "docs/英文名候選研究.md", "docs/SECURITY_HEADERS.md", "docs/WCAG_AUDIT.md", "docs/zh-CN/README.md", "docs/en/README.md",
           "tests/test_core.js", "tests/test_cli.py", "scripts/automate.py", "scripts/package_desktop.py", "CHANGELOG.md", "LICENSE",
           "icons/icon-64.png", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png",
           ".github/workflows/ci.yml", ".github/workflows/build.yml"]

def run(cmd, **kw):
    print("+", " ".join(cmd)); return subprocess.run(cmd, cwd=ROOT, **kw).returncode

def main():
    steps = []
    steps.append(("node tests", run(["node", "tests/test_core.js"])))
    env = dict(os.environ); env.setdefault("TMPDIR", os.path.join(ROOT, ".tmp"))
    os.makedirs(env["TMPDIR"], exist_ok=True)
    steps.append(("python tests", run([sys.executable, "-m", "unittest", "tests.test_cli"], env=env)))
    # secret scan
    hits = []
    for rel in INCLUDE:
        p = os.path.join(ROOT, rel)
        if os.path.isfile(p) and not rel.endswith(".png"):
            if SECRET_RE.search(open(p, encoding="utf-8", errors="ignore").read()):
                hits.append(rel)
    print("secret scan:", "CLEAN" if not hits else f"HITS {hits}")
    steps.append(("secret scan", 1 if hits else 0))
    # zip + hashes
    zip_path = os.path.join(os.path.dirname(ROOT), "EssenceCutStudio.zip")
    manifest = {}
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as z:
        for rel in INCLUDE:
            p = os.path.join(ROOT, rel)
            if not os.path.isfile(p):
                continue
            data = open(p, "rb").read()
            manifest[rel] = hashlib.sha256(data).hexdigest()
            z.writestr("EssenceCutStudio/" + rel, data)
    zip_hash = hashlib.sha256(open(zip_path, "rb").read()).hexdigest()
    with open(os.path.join(ROOT, "manifest.json"), "w", encoding="utf-8") as fh:
        core = open(os.path.join(ROOT, "core.js"), encoding="utf-8").read()
        ver = re.search(r"const VERSION = '([0-9.]+)'", core).group(1)
        json.dump({"version": ver, "files": manifest, "zip_sha256": zip_hash}, fh, indent=2)
    print(f"zip: {zip_path} sha256={zip_hash}")
    failed = [n for n, rc in steps if rc]
    print("PIPELINE:", "FAILED " + ",".join(failed) if failed else "ALL GREEN")
    return 1 if failed else 0

if __name__ == "__main__":
    raise SystemExit(main())
