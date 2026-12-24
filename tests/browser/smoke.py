#!/usr/bin/env python3
"""Browser-Prüfung des Labors (Offline-Grundkarte). Startet selbst einen lokalen Server.
Aufruf: python3 tests/browser/smoke.py [--shots ORDNER]"""
import argparse, functools, http.server, pathlib, sys, threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]

class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".mjs": "text/javascript", ".js": "text/javascript", ".geojson": "application/json"}
    def log_message(self, *a):
        pass

ap = argparse.ArgumentParser()
ap.add_argument("--shots")
args = ap.parse_args()
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{srv.server_port}/lab/"
failures = []

def check(cond, msg):
    print(("OK   " if cond else "FAIL ") + msg)
    if not cond:
        failures.append(msg)

with sync_playwright() as p:
    browser = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    for w, h in [(360, 780), (390, 844), (480, 900), (768, 1024), (1024, 768), (1440, 900), (2560, 1440), (844, 390)]:
        page = browser.new_page(viewport={"width": w, "height": h})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type in ("error", "warning") and "Karte:" in m.text else None)
        page.goto(url)
        page.wait_for_selector("body[data-ready]", timeout=60000)
        page.wait_for_timeout(600)
        overflow = page.evaluate("document.documentElement.scrollWidth - innerWidth")
        box = page.locator("#map").bounding_box()
        hidden = page.evaluate("""() => { const a = document.querySelector('#legend').getBoundingClientRect(), b = document.querySelector('.maplibregl-ctrl-attrib').getBoundingClientRect();
            return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom); }""")
        check(not hidden, f"{w}x{h}: Legende verdeckt die Quellenangabe nicht")
        check(not errors and overflow <= 0 and box["width"] > 250 and box["height"] > 150, f"{w}x{h}: Fehler={errors[:3]} Überlauf={overflow} Karte={int(box['width'])}x{int(box['height'])}")
        if args.shots and (w, h) in [(390, 844), (1440, 900)]:
            page.screenshot(path=f"{args.shots}/layout-{w}.png")
        page.close()

    phone = browser.new_page(viewport={"width": 393, "height": 740}, device_scale_factor=3, is_mobile=True, has_touch=True)
    phone.goto(url)
    phone.wait_for_selector("body[data-ready]", timeout=60000)
    height = phone.locator("#map").bounding_box()["height"]
    check(height >= 340, f"Handy: Kartenhöhe {int(height)} px")
    for sc in ["rain", "multi", "gaps"]:
        phone.select_option("#scenario", sc)
        phone.wait_for_timeout(2000)
        if args.shots:
            phone.screenshot(path=f"{args.shots}/phone-{sc}.png")
    phone.evaluate("pmeLab.map.map.jumpTo({zoom:5.4})")
    phone.select_option("#scenario", "winter")
    phone.evaluate("pmeLab.map.map.jumpTo({zoom:5.4})")
    phone.wait_for_timeout(2000)
    if args.shots:
        phone.screenshot(path=f"{args.shots}/phone-far.png")
    phone.close()

    page = browser.new_page(viewport={"width": 1440, "height": 900})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if "Karte:" in m.text else None)
    page.goto(url)
    page.wait_for_selector("body[data-ready]", timeout=60000)
    settle = lambda ms=1500: page.wait_for_timeout(ms)
    ids = lambda: page.evaluate("pmeLab.map.listLayers().map(l=>l.id).sort()")
    for sc in ["calm", "rain", "winter", "storm", "wind", "surge", "flood", "multi", "history", "gaps"]:
        page.select_option("#scenario", sc)
        settle()
        check(len(ids()) > 0 and not errors, f"Szenario {sc}: {ids()} {errors[:2]}")
        errors.clear()
        if args.shots:
            page.screenshot(path=f"{args.shots}/scenario-{sc}.png")
    page.select_option("#scenario", "winter")
    settle()
    page.evaluate("pmeLab.map.map.jumpTo({center:[8.0,53.1],zoom:8})")
    settle()
    box = page.locator("#map").bounding_box()
    pt = page.evaluate("(()=>{const p=pmeLab.map.map.project([8.2,53.02]);return [p.x,p.y]})()")
    page.mouse.click(box["x"] + pt[0], box["y"] + pt[1])
    settle()
    flt = page.evaluate("JSON.stringify(pmeLab.map.map.getFilter('pme-warnings-pattern'))")
    check("c1" in flt and page.locator("#info").is_visible(), f"Antippen zeigt Muster und Details: {flt}")
    page.click("#legend summary")
    settle()
    if args.shots:
        page.screenshot(path=f"{args.shots}/selected.png")
    page.click("#legend summary")
    page.select_option("#scenario", "multi")
    settle()
    before = page.evaluate("JSON.stringify(pmeLab.map.getCamera())")
    layers = ids()
    page.evaluate("pmeLab.map.setObservationRadius(200)")
    check(page.evaluate("JSON.stringify(pmeLab.map.getCamera())") == before, "Radius ändert die Kamera nicht")
    for theme in ["platin", "bronze", "graphit", "mitternacht", "meteo-light", "meteo-dark", "aurora-dark", "aurora-light", "aurora-color"]:
        page.evaluate(f"pmeLab.setTheme('{theme}')")
        settle(1100)
        check(page.evaluate("JSON.stringify(pmeLab.map.getCamera())") == before and ids() == layers and page.evaluate("!!pmeLab.map.map.getLayer('pme-warnings-fill')") and not errors, f"Stil {theme}: Kamera und Layer erhalten {errors[:2]}")
        errors.clear()
        if args.shots:
            page.screenshot(path=f"{args.shots}/theme-{theme}.png")
    page.evaluate("pmeLab.setTheme('platin'); pmeLab.loadScenario('rain'); pmeLab.timeline.step(-1); pmeLab.setTheme('graphit')")
    settle(2500)
    check(ids() == ["motion", "precip"] and page.evaluate("!!pmeLab.map.map.getSource('pme-precip')") and not errors, f"Datenwechsel während Stilwechsel {errors[:2]}")
    errors.clear()
    page.evaluate("pmeLab.timeline.seek(0)")
    settle()
    check(page.inner_text("#timeLabel").startswith("Historie"), "Zeitachse zeigt Historie")
    page.check("#compare", force=True) if page.locator("#compare").is_visible() else (page.click("#panel summary:has-text('Vergleich')"), page.check("#compare"))
    settle(3000)
    check(page.locator("#mapB canvas").count() >= 1 and not errors, f"Vergleichsansicht {errors[:2]}")
    if args.shots:
        page.screenshot(path=f"{args.shots}/compare.png")
    page.uncheck("#compare")
    page.evaluate("pmeLab.map.destroy()")
    check(page.locator("#map canvas").count() == 0 and page.locator(".pme-marker").count() == 0 and not errors, "Abbau entfernt Canvas und Marker")
    browser.close()

srv.shutdown()
print(f"\n{len(failures)} Fehler")
sys.exit(1 if failures else 0)
