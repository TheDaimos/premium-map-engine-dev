#!/usr/bin/env python3
"""Tafeln „Konzept / gerendert“. Das Konzept ist Art Direction, kein Prüfbeleg; rechts stehen echte Aufnahmen der Engine."""
import json, pathlib, re
from PIL import Image, ImageDraw, ImageFont
ROOT = pathlib.Path(__file__).resolve().parents[1]
VERSION = re.search(r"'([^']+)'", (ROOT / "src/version.js").read_text()).group(1)
OUT = ROOT / "docs/bilder" / VERSION; SRC = [ROOT / f"docs/design-master/PME-0.{v}/bilder" for v in (7, 8)]
PAIRS = [("01-atmospheric-engine", "atmosphaere/09-bildausschnitt-zielbild"), ("02-synoptic-engine", "synoptik/02-tief-platin"), ("03-weather-time-machine", "zeitreise/01-zeitleiste"), ("04-precipitation-engine", "vergleich/05-niederschlag"), ("05-atmospheric-profile-study", "vergleich/01-profile"), ("06-gewitterradar-view-family", ["geraete/05-handy-classic", "geraete/01-handy-storm3d", "geraete/03-handy-radar", "geraete/02-handy-synoptik", "geraete/04-handy-gefahren", "geraete/06-handy-zeit"]), ("07-night-and-coastal-hazards", "gefahren/01-kueste-nacht"), ("08", "vergleich/09-blitzarten"), ("09", "gelaende/01-kueste-abend"), ("10", "vergleich/08-bewegung-0-30s")]
font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 20)
(OUT / "konzeptvergleich").mkdir(exist_ok=True); index = OUT / "index.json"; meta = json.loads(index.read_text())
W, H = 1240, 760
for concept, shot in PAIRS:
    source = next(f for d in SRC for f in d.glob(f"{concept}*.png")); concept = source.stem
    board = Image.new("RGB", (W * 2, H + 40), "#07121f"); d = ImageDraw.Draw(board)
    def put(img, x):
        img = img.convert("RGB"); k = min((W - 12) / img.width, H / img.height); img = img.resize((int(img.width * k), int(img.height * k))); board.paste(img, (x + (W - img.width) // 2, 40 + (H - img.height) // 2))
    put(Image.open(source), 0)
    if isinstance(shot, list):
        ims = [Image.open(OUT / f"{s}.jpg").convert("RGB") for s in shot]; h = 1000; ims = [i.resize((int(i.width * h / i.height), h)) for i in ims]; strip = Image.new("RGB", (sum(i.width + 16 for i in ims), h), "#07121f"); x = 0
        for i in ims: strip.paste(i, (x, 0)); x += i.width + 16
        put(strip, W)
    else: put(Image.open(OUT / f"{shot}.jpg"), W)
    d.text((14, 8), "KONZEPT (Zielbild, kein Prüfbeleg)", font=font, fill="#8fa4bd"); d.text((W + 14, 8), f"PME {VERSION} · im Browser gerendert, Simulation", font=font, fill="#d9b76a")
    name = f"konzeptvergleich/{concept}"; board.save(OUT / f"{name}.jpg", quality=84)
    meta[name] = {"text": f"Zielbild {concept[:2]} und Umsetzung", "version": VERSION, "scenario": shot if isinstance(shot, str) else "Handyansichten", "theme": None, "quality": None, "mode": None, "size": f"{W * 2}×{H + 40}", "dpr": 1}; print(name)
index.write_text(json.dumps(dict(sorted(meta.items())), ensure_ascii=False, indent=1))
