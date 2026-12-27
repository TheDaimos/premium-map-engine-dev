#!/usr/bin/env python3
"""Schreibt docs/bilder/<Version>/GALERIE.md aus index.json (Angaben je Aufnahme). Aufruf: gallery-index.py [Version]"""
import json, pathlib, re, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]
VERSION = sys.argv[1] if len(sys.argv) > 1 else re.search(r"'([^']+)'", (ROOT / "src/version.js").read_text()).group(1)
OUT = ROOT / "docs/bilder" / VERSION
RAW = f"https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/{VERSION}/"
TITLES = {"echtdaten": "Antworten im Format des WeatherRouter (Werte erfunden)", "einbettung": "Einbettung und Gerätediagnose", "konzeptvergleich": "Zielbilder und Umsetzung", "atmosphaere": "Atmosphäre", "blitze": "Blitze in, zwischen und unter Wolken", "himmel": "Sonne, Mond, Sterne und Sternschnuppen", "gelaende": "Gelände aus echten Höhen", "wasser": "Wasser", "synoptik": "Synoptik", "zeitreise": "Zeitreise", "niederschlag": "Niederschlag", "ansichten": "Ansichtsfamilie", "gefahren": "Gefahrenlage und Küste", "geraete": "Handy und Tablet", "vergleich": "Vergleiche (Profile, Licht, Winkel, Technik, 0.8 zu 0.9)", "stile": "Zehn Kartenstile", "filme": "Film"}
SKY = VERSION.startswith("0.9.2"); SCRIPT = "gallery-sky.py" if SKY else "gallery-refine.py"; OLDER = "[Galerie 0.9.1-dev](../0.9.1-dev/GALERIE.md), " if SKY else ""
meta = json.loads((OUT / "index.json").read_text())
lines = [f"# Bildgalerie {VERSION}", "", f"Alle Aufnahmen stammen aus dem Labor dieses Repositorys und zeigen **Simulation**: erfundene Wetterdaten, Warnungen und Pegel. Grundkarte: Offline (Natural Earth), Höhen: DGM200 des BKG und NASA SRTM30; beides echt. Gerendert mit **Software-WebGL ohne Grafikkarte**. Neu erzeugen: `python3 scripts/{SCRIPT}`.", "", f"Aufgenommen wurden nur die Neuerungen dieser Version und Vergleiche. Alles Übrige: {OLDER}[Galerie 0.9.0-dev](../0.9.0-dev/GALERIE.md), [Galerie 0.8.0-dev](../0.8.0-dev/GALERIE.md).", ""]
sheets = sorted((OUT / "uebersicht").glob("*.jpg"))
if sheets:
    lines += ["## Übersichtsbögen", "", "Alle Bilder auf wenigen Bögen, zum schnellen Weitergeben:", "", *[f"- [{p.name}](uebersicht/{p.name}) · <{RAW}uebersicht/{p.name}>" for p in sheets], ""]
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
