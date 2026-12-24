#!/usr/bin/env python3
"""Schreibt docs/bilder/GALERIE.md aus index.json (Angaben je Aufnahme)."""
import json, pathlib, re
OUT = pathlib.Path(__file__).resolve().parents[1] / "docs/bilder"
RAW = "https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/"
TITLES = {"lightning-clusters": "Premium-Cluster", "lightning-individual": "Einzelblitze", "atmospheric": "Wolken und Gewitter", "night": "Nacht", "precipitation": "Niederschlag", "hydrology": "Gewässer und Küsten", "warnings": "Warnungen", "mobile": "Handy", "tablet": "Tablet", "desktop": "Desktop", "styles": "Neun Kartenstile", "comparison": "Vergleiche", "performance": "Leistung"}
meta = json.loads((OUT / "index.json").read_text())
lines = ["# Bildgalerie", "", "Alle Aufnahmen stammen aus dem Labor dieses Repositorys und zeigen **Simulation**: erfundene Wetterdaten, Warnungen und Pegel. Grundkarte: Offline (Natural Earth). Gerendert mit **Software-WebGL ohne Grafikkarte**. Neu erzeugen: `python3 scripts/gallery.py`.", ""]
for group, title in TITLES.items():
    items = {k: v for k, v in meta.items() if k.startswith(group + "/")}
    if not items: continue
    lines += [f"## {title}", ""]
    for name, m in items.items():
        ext = "mp4" if (OUT / f"{name}.mp4").exists() else "jpg"
        facts = [f"Version {m['version']}", m["scenario"] and f"Szenario {m['scenario']}", m["theme"] and f"Stil {m['theme']}", f"Qualität {m['quality']}" if m["quality"] else None, f"Modus {m['mode']}" if m["mode"] else None, m["size"], f"DPR {m['dpr']}"]
        lines += [f"**{m['text']}**  ", f"{' · '.join(f for f in facts if f)}  ", (f"[Film ansehen]({name}.mp4)  " if ext == "mp4" else f"![{m['text']}]({name}.jpg)  "), f"<{RAW}{name}.{ext}>", ""]
(OUT / "GALERIE.md").write_text("\n".join(lines))
missing = [n for n in meta if not any((OUT / f"{n}.{e}").exists() for e in ("jpg", "mp4"))]
print(len(meta), "Aufnahmen", "fehlend:", missing)
