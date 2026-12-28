#!/usr/bin/env python3
"""Browser-Prüfung des Labors (Offline-Grundkarte): Fenstergrößen, alle Szenarien, alle Stile, Bedienung.
Aufruf: python3 tests/browser/smoke.py [--shots ORDNER]"""
import argparse, pathlib, sys
from playwright.sync_api import sync_playwright
from common import ARGS, check, failures, open_lab, serve

ap = argparse.ArgumentParser()
ap.add_argument("--shots")
args = ap.parse_args()
srv, url = serve()
SIZES = [(320, 568, 2), (360, 800, 3), (390, 844, 3), (430, 932, 3), (480, 900, 1), (768, 1024, 2), (820, 1180, 2), (1024, 768, 1), (1280, 800, 1), (1440, 900, 1), (1920, 1080, 1), (2560, 1440, 1), (844, 390, 3), (932, 430, 3), (568, 320, 2)]
OVERLAP = """() => { const box = (q) => { const e = document.querySelector(q); return e && e.offsetParent !== null ? e.getBoundingClientRect() : null; };
  const hit = (a, b) => a && b && !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom), out = [];
  const parts = { Legende: '#legend', Quelle: '.maplibregl-ctrl-attrib', Dock: '#dock', Werkzeuge: '#tools', Simulation: '#sim', Maßstab: '.maplibregl-ctrl-scale' }, names = Object.keys(parts);
  names.forEach((a, i) => names.slice(i + 1).forEach((b) => { if (hit(box(parts[a]), box(parts[b]))) out.push(`${a}/${b}`); })); return out; }"""

with sync_playwright() as p:
    browser = p.chromium.launch(args=ARGS)
    for w, h, dpr in SIZES:
        page, errors = open_lab(browser, url, "still=1&quality=eco&scenario=danger", viewport={"width": w, "height": h}, device_scale_factor=dpr)
        page.wait_for_timeout(900)
        overflow = page.evaluate("document.documentElement.scrollWidth - innerWidth")
        box = page.locator("#map").bounding_box()
        share = box["width"] * box["height"] / (w * h)
        need = 0.72 if h <= 500 else 0.78 if w <= 820 else 0.6
        covered = page.evaluate(OVERLAP)
        check(not errors and overflow <= 0 and share >= need, f"{w}×{h} @{dpr}: Karte {share:.0%} der Fläche, Überlauf {overflow} {errors[:2]}")
        check(not covered, f"{w}×{h}: nichts überlappt {covered}")
        if args.shots:
            page.screenshot(path=f"{args.shots}/layout-{w}x{h}.png")
        page.close()

    page, errors = open_lab(browser, url, "still=1&quality=eco", viewport={"width": 1440, "height": 900})
    settle = lambda ms=1500: page.wait_for_timeout(ms)
    ids = lambda: page.evaluate("pmeLab.map.listLayers().map(l=>l.id).sort()")
    scenarios = page.evaluate("[...document.querySelectorAll('#scenario option')].map(o=>o.value)")
    check(len(scenarios) == 88, f"{len(scenarios)} Szenarien A–V, W01–W20, X01–X20, Y01–Y12 und Z01–Z14")
    page.set_viewport_size({"width": 1000, "height": 640}); settle()
    for sc in scenarios:
        page.select_option("#scenario", sc)
        settle()
        check(len(ids()) > 0 and not errors and page.locator("#sim").is_visible(), f"Szenario {sc}: {ids()} {errors[:2]}")
        errors.clear()
        if args.shots:
            page.screenshot(path=f"{args.shots}/scenario-{sc}.png")
    page.set_viewport_size({"width": 1440, "height": 900})
    page.select_option("#scenario", "winter")
    settle()
    page.evaluate("pmeLab.map.map.jumpTo({center:[8.0,53.1],zoom:8})")
    settle()
    box = page.locator("#map").bounding_box()
    pt = page.evaluate("(()=>{const p=pmeLab.map.map.project([8.2,53.02]);return [p.x,p.y]})()")
    page.mouse.click(box["x"] + pt[0], box["y"] + pt[1])
    settle()
    flt = page.evaluate("['pattern','selected'].map(k=>JSON.stringify(pmeLab.map.map.getFilter('pme-warnings-'+k))).join()")
    check(flt.count("c1") == 2 and page.locator("#info").is_visible() and "Unwetterwarnung" in page.inner_text("#info"), f"Antippen zeigt Muster, Hervorhebung und Details: {flt}")
    page.click("#legend summary")
    settle(500)
    if args.shots:
        page.screenshot(path=f"{args.shots}/selected.png")
    page.click("#legend summary")
    page.select_option("#scenario", "complex")
    page.evaluate("pmeLab.map.setCamera({pitch:0},{animate:false})")
    settle()
    before = page.evaluate("JSON.stringify(pmeLab.map.getCamera())")
    layers = ids()
    page.evaluate("pmeLab.map.setRadii({observation:200,storm:80,danger:30})")
    check(page.evaluate("JSON.stringify(pmeLab.map.getCamera())") == before, "Radien ändern die Kamera nicht")
    for theme in ["platin", "bronze", "graphit", "mitternacht", "meteo-light", "meteo-dark", "aurora-dark", "aurora-light", "aurora-color", "horizont"]:
        page.evaluate(f"pmeLab.setTheme('{theme}')")
        settle(1100)
        # MapLibre meldet Bilder des alten Stils, deren Kachelanfrage beim Wechsel noch lief. Entscheidend ist, dass die neuen da sind.
        errors[:] = [e for e in errors if not ("could not be loaded" in e and f"|{theme}|" not in e)]
        ring = page.evaluate(f"pmeLab.map.map.hasImage('pme-ringlabel|{theme}|200 km')")
        colors = page.evaluate("[pmeLab.map.map.getPaintProperty('pme-warnings-line','line-color'),pmeLab.map.map.getPaintProperty('pme-sections-core','line-color')].join()")
        check(page.evaluate("JSON.stringify(pmeLab.map.getCamera())") == before and ids() == layers and colors == "get,color,get,color" and ring and not errors, f"Stil {theme}: Kamera, Layer und Fachfarben erhalten {errors[:2]}")
        errors.clear()
        if args.shots:
            page.screenshot(path=f"{args.shots}/theme-{theme}.png")
    page.evaluate("pmeLab.setTheme('platin'); pmeLab.loadScenario('rain'); pmeLab.timeline.step(-1); pmeLab.setTheme('graphit')")
    settle(2500)
    check(ids() == ["motion", "precip"] and page.evaluate("!!pmeLab.map.map.getSource('pme-precip')") and not errors, f"Datenwechsel während Stilwechsel {errors[:2]}")
    errors.clear()
    page.evaluate("pmeLab.timeline.seek(0)")
    settle()
    check(page.inner_text("#timeLabel").startswith("Rückblick") and page.locator("#replay").is_visible(), "Zeitachse zeigt Historie als Wiedergabe")
    page.click("#panel summary:has-text('Vergleich')")
    page.check("#compare")
    settle(3000)
    check(page.locator("#mapB canvas").count() >= 1 and not errors, f"Vergleichsansicht {errors[:2]}")
    if args.shots:
        page.screenshot(path=f"{args.shots}/compare.png")
    page.uncheck("#compare")
    page.click("#phonePortrait")
    page.wait_for_timeout(3500)
    check(page.frame_locator("#phoneFrame iframe").locator("#sim").is_visible(), "Handyvorschau läuft und ist als Simulation gekennzeichnet")
    page.click("#phoneClose")
    page.click("#panel summary:has-text('Gerätediagnose')")
    page.evaluate("pmeLab.loadScenario('storm')")
    settle(3500)
    check("Wolkenstufe" in page.inner_text("#perfBody"), "Leistungsanzeige liefert Werte")
    page.click("#gestures")
    page.get_by_role("button", name="Messung starten").click()
    page.wait_for_timeout(600)
    check(page.get_by_role("button", name="Öffnen", exact=True).is_visible() and page.get_by_role("button", name="Nach Git").count() == 0, "Gestenmessung läuft im öffentlichen Labor, ohne Weg nach Git")
    page.get_by_role("button", name="Öffnen", exact=True).click()
    page.get_by_role("button", name="Messung beenden").click()
    with page.expect_download() as saved:
        page.locator("section.box").get_by_role("button", name="Bericht speichern").click()
    check("pme.gestures.v1" in pathlib.Path(saved.value.path()).read_text(), "Gestenbericht lässt sich speichern")
    page.locator("section.box").get_by_role("button", name="Schließen").click()
    page.evaluate("pmeLab.map.destroy()")
    check(page.locator("#map canvas").count() == 0 and page.locator(".pme-marker").count() == 0 and not errors, f"Abbau entfernt Canvas und Marker {errors[:2]}")
    browser.close()

srv.shutdown()
print(f"\n{len(failures)} Fehler")
sys.exit(1 if failures else 0)
