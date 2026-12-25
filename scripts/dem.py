#!/usr/bin/env python3
"""Erzeugt fixtures/dem/{z}/{x}/{y}.webp (Terrarium-Kodierung, 512 px) aus NASA SRTM30 (30 Bogensekunden, rund 900 m).
Aufruf: python3 scripts/dem.py ORDNER_MIT_W020N90.DEM_UND_E020N90.DEM
Höhen in ganzen Metern, unverändert; Meer und fehlende Werte = 0. Es wird nur umprojiziert (bilinear), nie überhöht oder erfunden."""
import json, math, pathlib, sys
import cv2, numpy as np
from PIL import Image
W, S, E, N = 3.0, 44.0, 17.0, 57.0                       # Ausschnitt: Nordseeküste bis Alpen; Stufe 6 entspricht der Auflösung der Quelle, feiner wäre nur hochgerechnet
ZOOMS, SIZE = range(3, 7), 512
src = pathlib.Path(sys.argv[1])
def load(name): return np.fromfile(src / name, ">i2").reshape(6000, 4800)
grid = np.hstack([load("W020N90.DEM"), load("E020N90.DEM")[:, :1200]]).astype(np.float32); grid[grid < 0] = np.where(grid[grid < 0] <= -9000, 0, grid[grid < 0])
lon0, lat0, step = -20.0, 90.0, 1 / 120                  # Zellen: Mitte bei +0,5
out = pathlib.Path(__file__).resolve().parents[1] / "fixtures/dem"; total = n = 0
tx = lambda lon, z: (lon + 180) / 360 * 2 ** z
ty = lambda lat, z: (1 - math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) / math.pi) / 2 * 2 ** z
for z in ZOOMS:
    for y in range(int(ty(N, z)), int(ty(S, z)) + 1):
        for x in range(int(tx(W, z)), int(tx(E, z)) + 1):
            px = (np.arange(SIZE) + .5) / SIZE
            lon = (x + px) / 2 ** z * 360 - 180
            lat = np.degrees(2 * np.arctan(np.exp(math.pi * (1 - 2 * (y + px) / 2 ** z))) - math.pi / 2)
            mx = np.repeat(((lon - lon0) / step - .5)[None], SIZE, 0).astype(np.float32); my = np.repeat(((lat0 - lat) / step - .5)[:, None], SIZE, 1).astype(np.float32)
            k = max(1, round((lon[1] - lon[0]) / step))   # kleine Maßstäbe: vorher mitteln
            base = cv2.blur(grid, (k, k)) if k > 1 else grid
            h = np.rint(cv2.remap(base, mx, my, cv2.INTER_LINEAR)).astype(np.int32) + 32768
            rgb = np.dstack([h >> 8, h & 255, np.zeros_like(h)]).astype(np.uint8)
            f = out / str(z) / str(x) / f"{y}.webp"; f.parent.mkdir(parents=True, exist_ok=True)
            Image.fromarray(rgb).save(f, lossless=True, quality=100, method=6); total += f.stat().st_size; n += 1
(out / "dem.json").write_text(json.dumps({"tiles": ["{z}/{x}/{y}.webp"], "encoding": "terrarium", "tileSize": SIZE, "minzoom": min(ZOOMS), "maxzoom": max(ZOOMS), "bounds": [W, S, E, N],
  "attribution": "Gelände: NASA SRTM30 (30″, rund 900 m)", "resolutionM": 900, "note": "Echte Höhen, grobe Auflösung. Einzelne Gipfel und Deiche sind darin nicht enthalten."}, ensure_ascii=False, indent=1) + "\n")
print(n, "Kacheln", total, "Byte")
