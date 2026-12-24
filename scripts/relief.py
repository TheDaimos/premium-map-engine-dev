#!/usr/bin/env python3
"""Erzeugt fixtures/geo/relief-europe.webp aus Natural Earth „SR_HR“ (gemeinfrei, 21600×10800).
Aufruf: python3 scripts/relief.py SR_HR.tif   Schatten = Schwarz, Licht = Weiß, jeweils als Deckkraft; Meer und Ebene leer."""
import math, pathlib, sys
import cv2, numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
W, E, S, N, WIDTH = -28, 46, 33, 72, 4096
im = np.asarray(Image.open(sys.argv[1]).convert("L")); h, w = im.shape
merc = lambda lat: math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))
height = round(WIDTH * math.degrees(merc(N) - merc(S)) / (E - W))
lat = np.degrees(2 * np.arctan(np.exp(merc(N) - (np.arange(height) + .5) / height * (merc(N) - merc(S)))) - math.pi / 2)
mx = np.repeat(((W + (np.arange(WIDTH) + .5) / WIDTH * (E - W) + 180) / 360 * w - .5)[None], height, 0).astype(np.float32)
my = np.repeat(((90 - lat) / 180 * h - .5)[:, None], WIDTH, 1).astype(np.float32)
g = cv2.remap(im, mx, my, cv2.INTER_CUBIC)
values, count = np.unique(g[g < 255], return_counts=True); flat = float(values[count.argmax()])
d = g.astype(np.float32) - flat; d[np.abs(d) < 3] = 0
alpha = np.where(d < 0, np.clip(-d / 110, 0, 1) ** .85 * 235, np.clip(d / (254 - flat), 0, 1) ** 1.1 * 90).astype(np.uint8) & 0xFC
rgb = np.where(d < 0, 0, 255).astype(np.uint8)
rgb = cv2.erode(rgb, np.ones((2, 2), np.uint8))
out = pathlib.Path(__file__).resolve().parents[1] / "fixtures/geo/relief-europe.webp"
Image.fromarray(np.dstack([rgb, rgb, rgb, alpha])).save(out, quality=20, alpha_quality=58, method=6)
print(WIDTH, height, out.stat().st_size)
