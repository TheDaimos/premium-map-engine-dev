#!/usr/bin/env python3
"""Bereitet NASA SRTM30 (30 Bogensekunden, rund 900 m) als GeoTIFF vor. Es füllt im Labor alles außerhalb Deutschlands.
Aufruf: python3 scripts/dem.py ORDNER_MIT_W020N90.DEM_UND_E020N90.DEM srtm30.tif     danach: docs/HOEHENQUELLEN.md
Höhen in ganzen Metern, unverändert; Meer und fehlende Werte = 0."""
import pathlib, sys
import numpy as np, rasterio
from rasterio.transform import from_origin
src, out = pathlib.Path(sys.argv[1]), sys.argv[2]
W, S, E, N = 1, 42, 40, 60
load = lambda name: np.fromfile(src / name, ">i2").reshape(6000, 4800)
grid = np.hstack([load("W020N90.DEM"), load("E020N90.DEM")]).astype(np.float32)[(90 - N) * 120:(90 - S) * 120, (W + 20) * 120:(E + 20) * 120]
grid[grid <= -9000] = 0
with rasterio.open(out, "w", driver="GTiff", width=grid.shape[1], height=grid.shape[0], count=1, dtype="float32", crs="EPSG:4326", transform=from_origin(W, N, 1 / 120, 1 / 120)) as t: t.write(grid, 1)
print(out, grid.shape)
