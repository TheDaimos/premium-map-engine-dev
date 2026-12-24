#!/usr/bin/env python3
"""Baut die Offline-Geografie des Labors aus Natural Earth (gemeinfrei).
Aufruf: python3 scripts/build-geodata.py <ordner-mit-natural-earth-geojson>
Quelle: https://github.com/nvkelso/natural-earth-vector (geojson/)
Es wird nur zugeschnitten und gerundet, nichts ergänzt oder gezeichnet."""
import json, sys, pathlib

BBOX = (-4.0, 45.0, 24.0, 61.0)
SRC = pathlib.Path(sys.argv[1])
OUT = pathlib.Path(__file__).resolve().parents[1] / "fixtures" / "geo"

def rnd(c):
    return [round(c[0], 4), round(c[1], 4)]

def clip_line(line):
    """Behält zusammenhängende Teilstücke innerhalb der Box."""
    parts, cur = [], []
    for p in line:
        if BBOX[0] <= p[0] <= BBOX[2] and BBOX[1] <= p[1] <= BBOX[3]:
            cur.append(rnd(p))
        else:
            if len(cur) > 1:
                parts.append(cur)
            cur = []
    if len(cur) > 1:
        parts.append(cur)
    return parts

def clip_ring(ring):
    """Sutherland-Hodgman gegen die Box."""
    pts = ring
    for axis, limit, keep_greater in ((0, BBOX[0], True), (0, BBOX[2], False), (1, BBOX[1], True), (1, BBOX[3], False)):
        out = []
        for i, b in enumerate(pts):
            a = pts[i - 1]
            ina = (a[axis] >= limit) == keep_greater
            inb = (b[axis] >= limit) == keep_greater
            if ina != inb:
                t = (limit - a[axis]) / (b[axis] - a[axis])
                out.append([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])])
            if inb:
                out.append(b)
        pts = out
        if not pts:
            return []
    pts = [rnd(p) for p in pts]
    if pts and pts[0] != pts[-1]:
        pts.append(pts[0])
    return pts if len(pts) > 3 else []

def clip(geom):
    t, c = geom["type"], geom["coordinates"]
    if t == "Point":
        return geom if BBOX[0] <= c[0] <= BBOX[2] and BBOX[1] <= c[1] <= BBOX[3] else None
    if t in ("LineString", "MultiLineString"):
        lines = [c] if t == "LineString" else c
        parts = [p for l in lines for p in clip_line(l)]
        return {"type": "MultiLineString", "coordinates": parts} if parts else None
    polys = [c] if t == "Polygon" else c
    res = []
    for poly in polys:
        outer = clip_ring(poly[0])
        if outer:
            res.append([outer] + [r for r in (clip_ring(h) for h in poly[1:]) if r])
    return {"type": "MultiPolygon", "coordinates": res} if res else None

def load(name):
    return json.loads((SRC / f"{name}.json").read_text())["features"]

def write(name, feats):
    (OUT / f"{name}.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": feats}, separators=(",", ":"), ensure_ascii=False))
    print(name, len(feats), (OUT / f"{name}.geojson").stat().st_size)

def run(name, files, props, where=lambda p: True):
    feats = []
    for f in files:
        for x in load(f):
            p = {k.lower(): v for k, v in x["properties"].items()}
            if not x["geometry"] or not where(p):
                continue
            g = clip(x["geometry"])
            if g:
                feats.append({"type": "Feature", "properties": props(p), "geometry": g})
    write(name, feats)

run("land", ["ne_10m_land"], lambda p: {})
run("lakes", ["ne_10m_lakes"], lambda p: {"name": p.get("name")})
run("urban", ["ne_10m_urban_areas"], lambda p: {}, lambda p: (p.get("area_sqkm") or 0) >= 60)
run("coastline", ["ne_10m_coastline"], lambda p: {})
run("rivers", ["ne_10m_rivers_lake_centerlines", "ne_10m_rivers_europe"], lambda p: {"name": p.get("name")})
run("boundary-country", ["ne_10m_admin_0_boundary_lines_land"], lambda p: {"admin_level": 2})
run("boundary-state", ["ne_10m_admin_1_states_provinces_lines"], lambda p: {"admin_level": 4},
    lambda p: p.get("adm0_a3") == "DEU")
run("places", ["ne_10m_populated_places_simple"], lambda p: {"name": p.get("name"), "rank": p.get("scalerank")},
    lambda p: p.get("scalerank", 99) <= 8)
