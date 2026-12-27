#!/usr/bin/env python3
"""Visuelle Regression: vergleicht grobe Farbraster fester Ansichten mit der freigegebenen Fassung (baseline.json).
Klein genug fürs Repository und unempfindlich gegen Schriftunterschiede; erkennt fehlende Ebenen, falsche Farben, leere Karten.
Aufruf: python3 tests/browser/visual.py [--write]"""
import io, json, pathlib, sys
from playwright.sync_api import sync_playwright
from common import ARGS, ROOT, check, failures, open_lab, serve, shoot

BASE = pathlib.Path(__file__).with_name("baseline.json")
GRID = (24, 16)
VIEWS = {**{f"szenario-{s}": f"scenario={s}" for s in ["rain", "winter", "storm", "surge", "gaps", "europe", "extreme", "danger", "night", "front", "water", "volume", "w01", "w02", "w05", "w06", "w08", "w09", "w13", "w14", "x01", "x04", "x06", "x11", "x12", "x13"]},
         **{f"stil-{t}": f"scenario=danger&theme={t}" for t in ["platin", "bronze", "graphit", "meteo-light", "meteo-dark", "aurora-dark", "aurora-light", "aurora-color", "horizont"]}}

def signature(page):
    from PIL import Image
    img = Image.open(io.BytesIO(shoot(page.locator("#map canvas.maplibregl-canvas")))).convert("RGB").resize(GRID, Image.BOX)
    return list(img.tobytes())

srv, url = serve()
now, shots, facts = {}, {}, {}
with sync_playwright() as p:
    browser = p.chromium.launch(args=ARGS)
    for name, query in VIEWS.items():
        if "--only" in sys.argv and not any(o in name for o in sys.argv[sys.argv.index("--only") + 1].split(",")): continue
        page, errors = open_lab(browser, url, f"still=1&embed=1&quality=low&{query}", viewport={"width": 720, "height": 520})
        page.add_style_tag(content="#topleft,#tools,#dock,#legend,.maplibregl-control-container,.pme-marker{visibility:hidden!important}.maplibregl-ctrl-attrib{display:none!important}")
        page.wait_for_timeout(1200)
        page.wait_for_function("() => { if (!pmeLab.map.ready) return false; const c = pmeLab.map.getDiagnostics().layers.clouds, n = pmeLab.map.listLayers().find((l) => l.type === 'clouds')?.visible && pmeLab.specs().find((s) => s.type === 'clouds')?.at(0)?.areas?.length; return !n || (c && c.pending === 0 && c.refined >= c.refineTarget); }", timeout=90000)
        page.wait_for_timeout(700)
        now[name] = signature(page); shots[name] = shoot(page)
        facts[name] = page.evaluate("(()=>{const m=pmeLab.map,d=m.getDiagnostics().layers,c=m.map.getCanvas();return JSON.stringify([m.getCamera(),c.width,c.height,d.clouds&&{f:d.clouds.refined,p:d.clouds.pending,a:d.clouds.areas,h:d.clouds.motionHash},d.lightning,m.getScene()])})()")
        page.close()
    browser.close()
srv.shutdown()
if "--write" in sys.argv:
    BASE.write_text(json.dumps(now, separators=(",", ":")))
    print("baseline.json geschrieben")
    sys.exit(0)
base = json.loads(BASE.read_text())
for name, sig in now.items():
    diff = [abs(a - b) for a, b in zip(sig, base[name])]
    mean, worst = sum(diff) / len(diff), max(diff)
    check(mean < 5 and worst < 70, f"{name}: mittlere Abweichung {mean:.1f}, größte {worst}")
    if mean >= 5 or worst >= 70: (ROOT / "shots").mkdir(exist_ok=True); print("  Zustand", facts[name], "\n  Raster", bytes(sig).hex()); (ROOT / "shots" / f"abweichung-{name}.png").write_bytes(shots[name])
print(f"\n{len(failures)} Fehler")
sys.exit(1 if failures else 0)
