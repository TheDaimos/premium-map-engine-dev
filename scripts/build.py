#!/usr/bin/env python3
"""Baut das versionierte Integrationspaket: dist/premium-map-engine-<version>.zip mit Manifest und SHA-256."""
import hashlib, json, pathlib, re, subprocess, zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
version = re.search(r"PME_VERSION = '([^']+)'", (ROOT / "src/version.js").read_text()).group(1)

def git(*a):
    return subprocess.run(["git", *a], cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip()

commit = git("rev-parse", "HEAD")
dirty = bool(git("status", "--porcelain", "--", "src", "vendor"))
files = sorted(p for d in ("src", "vendor") for p in (ROOT / d).rglob("*") if p.is_file())
files += [ROOT / n for n in ("LICENSE", "THIRD_PARTY_NOTICES.md", "docs/API.md")]
entries = {str(p.relative_to(ROOT)): p.read_bytes() for p in files}
sha = lambda b: hashlib.sha256(b).hexdigest()
manifest = {
    "name": "premium-map-engine", "version": version, "commit": commit, "dirty": dirty,
    "buildId": f"{version}+{commit[:7]}{'.dirty' if dirty else ''}", "entry": "src/index.js",
    "dependencies": {"maplibre-gl": {"version": "6.6.0", "license": "BSD-3-Clause", "path": "vendor/maplibre/", "modified": False}},
    "files": {n: {"sha256": sha(b), "bytes": len(b)} for n, b in entries.items()},
}
entries["manifest.json"] = json.dumps(manifest, indent=1, sort_keys=True).encode()
entries["SHA256SUMS"] = "".join(f"{sha(b)}  {n}\n" for n, b in sorted(entries.items())).encode()
own = sum(len(b) for n, b in entries.items() if n.startswith("src/"))
LAST = ("0.9.0-dev", 399_911)  # Vergleichswert, keine Grenze (D-36); bei neuer Version nachführen
growth = own / LAST[1] - 1
if growth > 0.25:
    print(f"Hinweis: eigener Code seit {LAST[0]} um {growth:.0%} gewachsen. Gewollt? Der Bau läuft weiter.")
out = ROOT / "dist"
out.mkdir(exist_ok=True)
target = out / f"premium-map-engine-{version}.zip"
with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as z:
    for n, b in sorted(entries.items()):
        info = zipfile.ZipInfo(f"premium-map-engine/{n}", (2026, 1, 1, 0, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = 0o644 << 16
        z.writestr(info, b)
(out / "manifest.json").write_bytes(entries["manifest.json"])
(out / f"{target.name}.sha256").write_text(f"{sha(target.read_bytes())}  {target.name}\n")
print(target.name, target.stat().st_size, "Byte; eigener Code", own, "Byte; Build", manifest["buildId"])
