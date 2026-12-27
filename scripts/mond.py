#!/usr/bin/env python3
"""Schneidet die Mondscheiben aus Christian Köhlers Hi-Res-Mastern für das Labor zu. Aufruf: scripts/mond.py <silber.png> <blutmond.png>"""
import sys
from pathlib import Path
import cv2, numpy as np
out = Path(__file__).resolve().parent.parent / "fixtures/sky"; out.mkdir(exist_ok=True)
for name, path in zip(("mond-silber", "mond-blut"), sys.argv[1:]):
    im = cv2.imread(path, cv2.IMREAD_UNCHANGED); a = im[:, :, 3]; solid = (a > 250).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(solid); k = 1 + int(np.argmax(st[1:, 4])); pts = cv2.findContours((lab == k).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0]
    c = max(pts, key=len)[:, 0, :].astype(np.float64); A = np.c_[2 * c, np.ones(len(c))]
    for _ in range(6): # Kreis anpassen, Funkelstern und Schein am Rand ausschließen
        x, y, w = np.linalg.lstsq(A, (c ** 2).sum(1), rcond=None)[0]; r = np.sqrt(w + x * x + y * y); d = np.hypot(c[:, 0] - x, c[:, 1] - y) - r; keep = np.abs(d) < max(1.0, 1.5 * d.std()); c, A = c[keep], A[keep]
    r *= float(sys.argv[3]) if len(sys.argv) > 3 and name.endswith("silber") else 0.997
    m = np.float32([[1024 / (2 * r), 0, 512 - x * 1024 / (2 * r)], [0, 1024 / (2 * r), 512 - y * 1024 / (2 * r)]])
    flat = (im[:, :, :3].astype(np.float32) * (a[:, :, None] / 255.0)).astype(np.uint8); disc = cv2.warpAffine(flat, m, (1024, 1024), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    cv2.imwrite(str(out / f"{name}.webp"), disc, [cv2.IMWRITE_WEBP_QUALITY, 90]); print(name, "Mitte", round(x, 1), round(y, 1), "Halbmesser", round(r, 1), (out / f"{name}.webp").stat().st_size, "Byte")
