#!/usr/bin/env python3
"""Erzeugt src/celestial/star-data.js aus d3-celestial (BSD-3-Clause, Olaf Frohn): echte Sterne bis 6. Größe und Sternbildlinien.
Aufruf: npm pack d3-celestial@0.7.35, entpacken, dann scripts/sterne.py <package/data>"""
import base64, json, math, struct, sys
from pathlib import Path
src = Path(sys.argv[1]); load = lambda n: json.loads((src / n).read_text(encoding="utf-8"))
stars, names, info, lines = load("stars.6.json")["features"], load("starnames.json"), load("constellations.json")["features"], load("constellations.lines.json")["features"]
title = {f["id"]: " ".join((f["properties"]["de"] or f["properties"]["la"]).split()) for f in info}
vec = lambda ra, dec: (math.cos(math.radians(dec)) * math.cos(math.radians(ra)), math.cos(math.radians(dec)) * math.sin(math.radians(ra)), math.sin(math.radians(dec)))
figures, corner = [], {}
for f in lines:
    segs = [[[round(a, 2), round(b, 2)] for a, b in s] for s in f["geometry"]["coordinates"]]; pts = {tuple(p) for s in segs for p in s}
    if not pts: continue
    m = [sum(vec(*p)[i] for p in pts) for i in range(3)]; n = math.hypot(*m)
    for p in pts: corner[p] = len(figures)
    figures.append({"id": f["id"], "name": title.get(f["id"], f["id"]), "rank": int(f["properties"]["rank"]), "at": [round(math.degrees(math.atan2(m[1], m[0])), 2), round(math.degrees(math.asin(m[2] / n)), 2)], "lines": [[v for p in s for v in p] for s in segs]})
def member(s):
    ra, dec = s["geometry"]["coordinates"]; hit = corner.get((round(ra, 2), round(dec, 2)))
    if hit is not None: return hit
    if s["properties"]["mag"] > 4.8: return -1
    c = names.get(str(s["id"]), {}).get("c", ""); own = [i for i, f in enumerate(figures) if c and f["id"].startswith(c)]
    return max(own, key=lambda i: sum(a * b for a, b in zip(vec(ra, dec), vec(*figures[i]["at"])))) if own else -1
raw = b"".join(struct.pack("<5h", round(s["geometry"]["coordinates"][0] * 180), round(s["geometry"]["coordinates"][1] * 180), round(s["properties"]["mag"] * 100), round(float(s["properties"]["bv"] or 0.6) * 100), member(s)) for s in sorted(stars, key=lambda s: s["properties"]["mag"]))
out = Path(__file__).resolve().parent.parent / "src/celestial/star-data.js"
out.write_text("// ERZEUGT von scripts/sterne.py aus d3-celestial 0.7.35 (BSD-3-Clause, © 2015 Olaf Frohn), siehe THIRD_PARTY_NOTICES.md. Nicht von Hand ändern.\n"
  "// STARS: je Stern fünf Int16: Rektaszension×180, Deklination×180, Größe×100, Farbindex×100, Sternbild oder −1; hellste zuerst.\n"
  f"export const STARS = '{base64.b64encode(raw).decode()}';\n"
  "export const FIGURES = [\n" + "".join("  " + json.dumps(f, ensure_ascii=False, separators=(",", ":")) + ",\n" for f in figures) + "];\n", encoding="utf-8")
print(len(stars), "Sterne,", len(figures), "Sternbilder,", out.stat().st_size, "Byte")
