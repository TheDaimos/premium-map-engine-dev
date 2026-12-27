#!/usr/bin/env python3
"""Höhenkacheln (Terrarium, 512 px) aus eigenen GeoTIFF- oder GRID-ASCII-Dateien, z. B. DGM200 des BKG oder DGM1 eines Landes. Lizenzen: docs/HOEHENQUELLEN.md
Aufruf: python3 scripts/dem-geotiff.py --quelle A.tif [B.tif …] --nennung "© GeoBasis-DE / BKG (2026)" --ziel ORDNER [--bereich 6 51 12 55.5]
GRID-ASCII nennt kein Koordinatensystem: --netz EPSG:25832 angeben (UTM 32, „utm32s“ beim BKG).
Es wird nur umprojiziert (bilinear, beim Verkleinern gemittelt), nie überhöht oder erfunden. Die feinste Stufe folgt der Auflösung der Quelle.
Mehrere Quellen: Die erste hat Vorrang, die nächste füllt nur ihre Lücken. --rundung 0.25 rundet auf Viertelmeter und verkleinert die Kacheln.
Fehlende Werte: Das Kachelformat kennt keine Lücken. Kacheln ohne jeden Messwert entstehen nicht; Lücken am Rand werden 0 m und im Bericht gezählt.
--pruefen erzeugt eine Schiefe Ebene im UTM-Netz, wandelt sie und vergleicht die Höhen (braucht keine Daten)."""
import argparse, json, math, pathlib, sys, tempfile
import numpy as np, rasterio
from rasterio.crs import CRS
from PIL import Image
from rasterio.enums import Resampling
from rasterio.transform import from_bounds, from_origin
from rasterio.warp import reproject, transform_bounds
SIZE, HALF = 512, 20037508.342789244

def convert(files, credit, out, area=None, zooms=None, crs=None, step=1 / 256):
    src = [rasterio.open(f) for f in files]; crs_of = lambda s: s.crs or (crs and CRS.from_user_input(crs))
    if any(crs_of(s) is None for s in src): raise SystemExit("Eine Datei nennt kein Koordinatensystem: --netz angeben, z. B. EPSG:25832")
    boxes = [transform_bounds(crs_of(s), "EPSG:4326", *s.bounds) for s in src]; w, s_, e, n = area or (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
    lat = math.radians((s_ + n) / 2); each = [abs(s.res[0]) * (111320 * math.cos(math.radians((b[1] + b[3]) / 2)) if crs_of(s).is_geographic else 1) for s, b in zip(src, boxes)]; metres = min(each)
    native = max(0, math.floor(math.log2(2 * HALF * math.cos(lat) / SIZE / metres) + 0.3)); lo, hi = zooms or (max(0, native - 4), native)
    if hi > native: raise SystemExit(f"Stufe {hi} wäre feiner als die Quelle ({metres:.0f} m entspricht Stufe {native})")
    out = pathlib.Path(out); tiles = empty = holes = size = 0
    for z in range(lo, hi + 1):
        k = 2 ** z; tx = lambda lon: (lon + 180) / 360 * k; ty = lambda la: (1 - math.asinh(math.tan(math.radians(la))) / math.pi) / 2 * k; span = 2 * HALF / k
        for y in range(int(ty(n)), int(ty(s_) - 1e-9) + 1):
            for x in range(int(tx(w)), int(tx(e) - 1e-9) + 1):
                box = (x * span - HALF, HALF - (y + 1) * span, (x + 1) * span - HALF, HALF - y * span); h = np.full((SIZE, SIZE), np.nan, np.float32)
                for s, res in zip(src, each):
                    part = np.full((SIZE, SIZE), np.nan, np.float32); finer = span / SIZE * math.cos(lat) > 1.6 * res
                    reproject(rasterio.band(s, 1), part, src_crs=crs_of(s), src_nodata=s.nodata, dst_transform=from_bounds(*box, SIZE, SIZE), dst_crs="EPSG:3857", dst_nodata=np.nan, resampling=Resampling.average if finer else Resampling.bilinear)
                    h = np.where(np.isnan(h), part, h)
                gap = np.isnan(h)
                if gap.all(): empty += 1; continue
                holes += int(gap.sum()); v = (np.rint(np.where(gap, 0, h) / step) * step * 256).astype(np.int64) + 32768 * 256
                f = out / str(z) / str(x) / f"{y}.webp"; f.parent.mkdir(parents=True, exist_ok=True)
                Image.fromarray(np.dstack([v >> 16, (v >> 8) & 255, v & 255]).astype(np.uint8)).save(f, lossless=True, quality=80, method=4); tiles += 1; size += f.stat().st_size
    meta = {"tiles": ["{z}/{x}/{y}.webp"], "encoding": "terrarium", "tileSize": SIZE, "minzoom": lo, "maxzoom": hi, "bounds": [round(v, 5) for v in (w, s_, e, n)], "attribution": credit, "resolutionM": round(metres), "gapsFilledWithZero": holes}
    (out / "dem.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1) + "\n"); print(f"{tiles} Kacheln, {size / 1e6:.1f} MB, Stufen {lo}–{hi}, {empty} leere ausgelassen, {holes} Bildpunkte ohne Messwert auf 0 m"); return meta

def selftest():
    from rasterio.warp import transform
    with tempfile.TemporaryDirectory() as d:
        d = pathlib.Path(d); f = d / "ebene.tif"; E0, N0, step, N = 440000, 5960000, 200, 400; yy, xx = np.mgrid[0:N, 0:N]; plane = lambda e, n: 40 + (e - E0) * 0.002 + (N0 - n) * 0.0015
        with rasterio.open(f, "w", driver="GTiff", width=N, height=N, count=1, dtype="float32", crs="EPSG:25832", transform=from_origin(E0, N0, step, step), nodata=-9999) as t: t.write(plane(E0 + (xx + .5) * step, N0 - (yy + .5) * step).astype("float32"), 1)
        m = convert([f], "Selbsttest", d / "k"); z = m["maxzoom"]; worst = 0; k = 2 ** z; count = 0
        for lon, la in [(8.3, 53.5), (8.5, 53.3), (8.9, 53.6), (9.1, 53.2)]:
            fx, fy = (lon + 180) / 360 * k, (1 - math.asinh(math.tan(math.radians(la))) / math.pi) / 2 * k; p = d / "k" / str(z) / str(int(fx)) / f"{int(fy)}.webp"; r, g, b = Image.open(p).convert("RGB").getpixel((int(fx % 1 * SIZE), int(fy % 1 * SIZE)))
            (e,), (n,) = transform("EPSG:4326", "EPSG:25832", [lon], [la]); worst = max(worst, abs(r * 256 + g + b / 256 - 32768 - plane(e, n))); count += 1
        print(f"Selbsttest: {count} Orte, größte Abweichung {worst:.2f} m"); sys.exit(worst > 0.8)
if __name__ == "__main__":
    a = argparse.ArgumentParser(); a.add_argument("--quelle", nargs="+"); a.add_argument("--nennung"); a.add_argument("--ziel"); a.add_argument("--bereich", nargs=4, type=float); a.add_argument("--stufen", nargs=2, type=int); a.add_argument("--netz"); a.add_argument("--rundung", type=float, default=1 / 256); a.add_argument("--pruefen", action="store_true"); o = a.parse_args()
    if o.pruefen: selftest()
    if not (o.quelle and o.nennung and o.ziel): a.error("--quelle, --nennung und --ziel sind nötig")
    convert(o.quelle, o.nennung, o.ziel, o.bereich, o.stufen, o.netz, o.rundung)
