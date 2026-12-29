#!/usr/bin/env python3
"""contracts/terrain.json: Verzeichnis der Höhenkacheln, die die Integration auf Knopfdruck lädt.

Die Kacheln selbst (37 MB) stecken nicht im Paket. Das Verzeichnis nennt den festen Stand im öffentlichen Repository und
Größe und Prüfsumme jeder Datei. Nur neu erzeugen, wenn sich fixtures/dem ändert: neue Kennung, vorher committen und pushen.
"""
import hashlib, json, pathlib, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
FOLDER = "fixtures/dem"
commit = subprocess.check_output(["git", "log", "-1", "--format=%H", "--", FOLDER], cwd=ROOT, text=True).strip()
files = {str(p.relative_to(ROOT / FOLDER)): p.read_bytes() for p in sorted((ROOT / FOLDER).rglob("*.webp"))}
dem = json.loads((ROOT / FOLDER / "dem.json").read_text(encoding="utf-8"))
out = {
    "schema": "pme.terrain.v1", "id": "dgm200-2026", "title": "Mitteleuropa, DGM200 und SRTM30",
    "source": f"https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/{commit}/{FOLDER}/",
    "bytes": sum(map(len, files.values())), "dem": dem,
    "files": {name: [len(data), hashlib.sha256(data).hexdigest()] for name, data in files.items()},
}
text = json.dumps(out, ensure_ascii=False, separators=(",", ":")).replace('"files":{', '"files":{\n').replace('],"', '],\n"') + "\n"
target = ROOT / "contracts/terrain.json"
if "--check" in sys.argv:
    old = json.loads(target.read_text(encoding="utf-8"))
    sys.exit(0 if old["files"] == json.loads(text)["files"] and old["dem"] == dem else "contracts/terrain.json passt nicht zu fixtures/dem")
target.write_text(text, encoding="utf-8")
print(len(files), "Dateien,", out["bytes"], "Byte, Stand", commit[:12])
