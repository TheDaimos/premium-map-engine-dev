"""OpenFreeMap ohne Netz: Vektorkacheln aus Natural Earth im Schema von OpenMapTiles, dazu ein schlichter Stil.

Nur für Prüfungen in Umgebungen ohne Zugang zu tiles.openfreemap.org. Mit Zugang benutzen die Prüfungen das Original.
"""
import json, math, pathlib, urllib.request
from functools import lru_cache

import mapbox_vector_tile
import numpy as np
from shapely import STRtree, box, difference, intersection, make_valid
from shapely.geometry import shape
from shapely.ops import transform

GEO = pathlib.Path(__file__).resolve().parents[2] / "fixtures/geo"; HOST = "https://tiles.openfreemap.org"; WORLD = 20037508.342789244


def reachable():
    try: urllib.request.urlopen(urllib.request.Request(f"{HOST}/planet", headers={"User-Agent": "pme-pruefung"}), timeout=8).read(50); return True
    except Exception: return False


@lru_cache
def layer(name):
    feats = json.loads((GEO / f"{name}.geojson").read_text())["features"]; shapes = [make_valid(shape(f["geometry"])) for f in feats]
    return feats, shapes, STRtree(shapes)


def clip(a, b, away=False):
    """Schneiden; bei Rundungsfehlern der Geometriebibliothek auf festem Raster."""
    f = difference if away else intersection
    try: return f(a, b)
    except Exception: return f(a, b, grid_size=1e-6)


@lru_cache(4096)
def tile(z, x, y):
    n = 2 ** z; lon = lambda v: v / n * 360 - 180; lat = lambda v: math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * v / n)))); p = 0.03
    frame = box(lon(x - p), lat(y + 1 + p), lon(x + 1 + p), lat(y - p)); size = 2 * WORLD / n; w, t = x * size - WORLD, WORLD - y * size
    merc = lambda a, b: (np.asarray(a) * WORLD / 180, np.log(np.tan((90 + np.clip(b, -85.05, 85.05)) * math.pi / 360)) * 6378137.0)
    mk = lambda g: transform(merc, g)
    def flat(g): return [q for h in g.geoms for q in flat(h)] if g.geom_type == "GeometryCollection" else [] if g.is_empty else [g]
    def cut(name, props):
        feats, shapes, tree = layer(name); return [{"geometry": mk(q), "properties": props(feats[i]["properties"])} for i in tree.query(frame) for q in flat(clip(shapes[i], frame))]
    feats, shapes, tree = layer("land"); sea = frame
    for i in tree.query(frame): sea = clip(sea, shapes[i], True)
    layers = [{"name": "water", "features": [{"geometry": mk(q), "properties": {"class": "ocean"}} for q in flat(sea) if z >= 4] + cut("lakes", lambda q: {"class": "lake"})},
              {"name": "waterway", "features": cut("rivers", lambda q: {"class": "river", "name": q.get("name") or ""})}, {"name": "landuse", "features": cut("urban", lambda q: {"class": "residential"})},
              {"name": "boundary", "features": cut("boundary-country", lambda q: {"admin_level": 2, "maritime": 0}) + cut("boundary-state", lambda q: {"admin_level": 4, "maritime": 0})},
              {"name": "place", "features": cut("places", lambda q: {"class": "city" if q.get("rank", 9) <= 5 else "town", "name": q.get("name") or ""})}]
    return mapbox_vector_tile.encode([l for l in layers if l["features"]], default_options={"quantize_bounds": (w, t - size, w + size, t), "extents": 4096})


def style(name):
    dark = name in ("dark", "fiord"); land, water, road, text = ("#1b2430", "#0d131b", "#33404f", "#a9b8c8") if dark else ("#f0f1ef", "#c4d3de", "#c9c9c9", "#4a5260"); src = {"source": "openmaptiles"}
    return {"version": 8, "name": f"Ersatz für {name}", "sources": {"openmaptiles": {"type": "vector", "url": f"{HOST}/planet"}}, "glyphs": f"{HOST}/fonts/{{fontstack}}/{{range}}.pbf", "layers": [
        {"id": "background", "type": "background", "paint": {"background-color": land}}, {"id": "landuse_residential", "type": "fill", **src, "source-layer": "landuse", "paint": {"fill-color": road, "fill-opacity": 0.5}},
        {"id": "water", "type": "fill", **src, "source-layer": "water", "paint": {"fill-color": water}}, {"id": "waterway_river", "type": "line", **src, "source-layer": "waterway", "paint": {"line-color": water, "line-width": 2}},
        {"id": "place_city", "type": "symbol", **src, "source-layer": "place", "layout": {"text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": 12}, "paint": {"text-color": text}}]}


def install(context):
    """Alle Anfragen an den Kacheldienst im Browser beantworten."""
    def answer(route):
        parts = route.request.url.split("?")[0].removeprefix(HOST + "/").split("/")
        head = {"Access-Control-Allow-Origin": "*", "Cache-Control": "max-age=3600"}
        try:
            if parts[0] == "styles": return route.fulfill(status=200, headers=head, content_type="application/json", body=json.dumps(style(parts[1])))
            if parts[0] == "fonts": return route.fulfill(status=200, headers=head, content_type="application/x-protobuf", body=b"")
            if parts == ["planet"]: return route.fulfill(status=200, headers=head, content_type="application/json", body=json.dumps({"tilejson": "3.0.0", "tiles": [HOST + "/planet/{z}/{x}/{y}.pbf"], "minzoom": 0, "maxzoom": 9, "attribution": "Natural Earth (Ersatzkacheln der Prüfung)", "vector_layers": [{"id": i, "fields": {}} for i in ("water", "waterway", "landuse", "landcover", "transportation", "boundary", "place", "water_name")]}))
            z, x, y = int(parts[1]), int(parts[2]), int(parts[3].split(".")[0]); return route.fulfill(status=200, headers=head, content_type="application/x-protobuf", body=tile(z, x, y))
        except Exception as e:
            print("  Ersatzkarte:", route.request.url[-60:], type(e).__name__, e); return route.abort()
    context.route(HOST + "/**", answer)
