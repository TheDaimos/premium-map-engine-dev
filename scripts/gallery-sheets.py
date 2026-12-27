#!/usr/bin/env python3
"""Fasst die Aufnahmen der aktuellen Version zu wenigen beschrifteten Übersichtsbögen zusammen (docs/bilder/<Version>/uebersicht/)."""
import json, pathlib, re
from PIL import Image, ImageDraw, ImageFont
ROOT = pathlib.Path(__file__).resolve().parents[1]
VERSION = re.search(r"'([^']+)'", (ROOT / "src/version.js").read_text()).group(1)
OUT = ROOT / "docs/bilder" / VERSION
meta = json.loads((OUT / "index.json").read_text())
SHEETS = [("00-echtdaten-einbettung", ["echtdaten", "einbettung"], 3, 800, 560), ("01-atmosphaere", ["atmosphaere"], 2, 1100, 640), ("02-blitze-gelaende-wasser", ["blitze", "gelaende", "wasser"], 3, 800, 500), ("03-synoptik-zeitreise", ["synoptik", "zeitreise"], 3, 800, 500), ("04-niederschlag-ansichten-gefahren", ["niederschlag", "ansichten", "gefahren"], 3, 800, 500), ("05-geraete", ["geraete"], 4, 600, 720),
          ("06-vergleiche", ["vergleich"], 2, 1200, 700), ("07-stile", ["stile"], 3, 800, 540), ("08-konzeptvergleich", ["konzeptvergleich"], 1, 1800, 590)]
font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 15)
(OUT / "uebersicht").mkdir(exist_ok=True)
for name, groups, cols, w, h in SHEETS:
    items = [k for g in groups for k in meta if k.startswith(g + "/") and (OUT / f"{k}.jpg").exists()]
    if not items: continue
    sheet = Image.new("RGB", (cols * w, (len(items) + cols - 1) // cols * (h + 30)), "#07121f")
    d = ImageDraw.Draw(sheet)
    for i, k in enumerate(items):
        x, y = i % cols * w, i // cols * (h + 30)
        img = Image.open(OUT / f"{k}.jpg"); img.thumbnail((w - 8, h - 4)); sheet.paste(img, (x + 4, y + 28))
        text = f"{k} · {meta[k]['text']}"
        while d.textlength(text, font=font) > w - 12: text = text[:-2]
        d.text((x + 6, y + 6), text, font=font, fill="#d9b76a")
    sheet.save(OUT / "uebersicht" / f"{name}.jpg", quality=86, optimize=True)
    print(name, len(items), sheet.size)
