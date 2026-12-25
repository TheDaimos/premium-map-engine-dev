#!/usr/bin/env python3
"""Andere Browser-Kerne (Firefox, WebKit) unter Linux. Kein Ersatz für Safari auf iPhone/iPad oder echte Grafikhardware.
Aufruf: python3 tests/browser/engines.py firefox|webkit"""
import sys
from playwright.sync_api import sync_playwright
from common import check, failures, serve, watch
name = sys.argv[1]
srv, url = serve()
with sync_playwright() as p:
    browser = getattr(p, name).launch(**({"headless": False, "firefox_user_prefs": {"webgl.force-enabled": True, "webgl.disabled": False}} if name == "firefox" else {}))
    page = browser.new_page(viewport={"width": 700, "height": 520}); errors = watch(page)
    page.goto(f"{url}?still=1&embed=1&quality=eco&scenario=w01"); page.wait_for_selector("body[data-ready]", timeout=120000)
    print(name, browser.version, "WebGL2:", page.evaluate("(()=>{const g=document.createElement('canvas').getContext('webgl2');return g?g.getParameter(g.VERSION):null})()"), "Ersatzkarte:", page.evaluate("!!pmeLab.map.fallback"))
    if not page.evaluate("!!pmeLab.map.fallback"):
        page.wait_for_function("() => { const c = pmeLab.map.getDiagnostics().layers.clouds; return c.pending === 0 && c.marches > 0; }", timeout=120000)
        check(page.evaluate("pmeLab.map.getDiagnostics().layers.lightning.objects") > 0, f"{name}: Wolken und Cluster gezeichnet")
    errors[:] = [e for e in errors if not ("WebGL context was lost" in e and "canvas-map.js" in e)]  # hasWebGL2() gibt seinen Prüfkontext absichtlich frei
    if page.evaluate("!!pmeLab.map.fallback"): errors[:] = [e for e in errors if "WebGL" not in e]  # ohne Grafik im Rechner ist diese Meldung des Browsers erwartet
    for sc in ["w07", "w08", "w14", "w18"]:
        page.evaluate(f"pmeLab.loadScenario('{sc}')"); page.wait_for_timeout(4000)
        check(page.evaluate("pmeLab.map.listLayers().length") > 0 and not errors, f"{name}: {sc} {errors[:2]}"); errors.clear()
    browser.close()
srv.shutdown()
sys.exit(1 if failures else 0)
