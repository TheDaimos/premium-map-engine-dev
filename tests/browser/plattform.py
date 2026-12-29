#!/usr/bin/env python3
"""Plattform ohne Home Assistant: zwei Anwendungen, zwei Verbünde, Störungen, Rückfall, Rückkehr."""
import subprocess, sys
from common import *
from playwright.sync_api import sync_playwright

subprocess.run([sys.executable, str(ROOT / "scripts/site_platform.py")], check=True)
srv, lab = serve(); url = lab + "plattform.html"
state = "()=>Object.fromEntries(pmePlatform.panels.map(p=>[p.title,[p.root.dataset.renderer,p.root.dataset.code]]))"
GR, WSP = "GewitterRadar", "Weather Station Premium"

def settle(page): page.wait_for_function("()=>document.body.dataset.ready==='1'&&pmePlatform.panels.every(p=>p.root.dataset.renderer)", timeout=150000)
def press(page, key):
    page.click(f"[data-fault={key}]"); page.wait_for_timeout(200); settle(page); return page.evaluate(state)

with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS); page = b.new_page(viewport={"width": 1180, "height": 1000}); errors = watch(page); loaded = []
    page.on("request", lambda r: loaded.append(r.url)); page.goto(url); settle(page); page.wait_for_timeout(4000)
    s = page.evaluate(state); check(s == {GR: ["pme", ""], WSP: ["pme", ""]}, f"Beide Anwendungen zeichnen mit PME: {s}")
    trees = {u.split("/t/")[1].split("/")[0] for u in loaded if "/t/" in u}; check(len(trees) == 1, f"Zwei Anwendungen mit gleichem Verbund teilen die Dateien: {trees}")
    page.select_option("article:first-of-type select >> nth=0", "GR-DEV"); page.wait_for_timeout(300); settle(page)
    v = page.evaluate("()=>pmePlatform.panels.map(p=>[p.renderer.link.profile.id,p.renderer.card.engine.PME_VERSION,p.renderer.card.maplibre.getWorkerUrl().split('/t/')[1].slice(0,24)])")
    check(v[0][1] == "0.10.4-dev" and v[1][1] == "0.9.2-dev" and v[0][2] != v[1][2], f"Zwei Engine-Fassungen gleichzeitig, je eigener Worker: {v}")
    check(page.evaluate("()=>pmePlatform.panels[0].renderer.card.map.getLightningCounts()?.delivered") == 42, "Alle 42 übergebenen Blitze kommen an")
    check(page.evaluate("()=>!document.querySelector('head link[href*=\"/t/\"]')"), "Stile der Engine bleiben im Schatten der Karte")
    if "--shots" in sys.argv: page.screenshot(path=str(ROOT / "shots/plattform.png"), full_page=True)
    codes = page.evaluate("()=>pmePlatform.panels.map(p=>p.renderer.link.codes)"); check(all(c == ["weather.missing"] for c in codes), f"Fehlende Wetterdaten sind nur ein Hinweis: {codes}")
    for key, code in [("notInstalled", "pme.not_installed"), ("unavailable", "pme.unavailable"), ("api", "pme.api_incompatible"), ("missing", "module.missing"), ("damaged", "module.damaged"), ("profileDamaged", "profile.damaged"), ("mixed", "profile.combination_unverified"), ("webgl", "browser.webgl_unavailable")]:
        s = press(page, key); check(all(x == ["own", code] for x in s.values()), f"{key}: eigene Karte mit Grund {code}: {s}")
        check(page.evaluate("()=>document.querySelectorAll('.own-renderer').length===2&&[...document.querySelectorAll('article select:nth-of-type(2)')].every(e=>e.value==='pme')"), f"{key}: genau eine Karte je Anwendung, Einstellung unverändert")
        page.click(f"[data-fault={key}]"); page.wait_for_timeout(200)
    settle(page); s = page.evaluate(state); check(all(x == ["pme", ""] for x in s.values()), f"Nach allen Störungen ohne Neueinrichtung zurück: {s}")
    alive = page.evaluate("()=>pmePlatform.panels.map(p=>p.root.querySelector('.stage').children.length)"); check(alive == [1, 1], f"Keine Kartenreste: {alive}")
    # Frisches Fenster: Module wurden noch nie geladen
    page.close(); page = b.new_page(viewport={"width": 390, "height": 844}); quiet = watch(page)
    page.route("**/vendor/maplibre/maplibre-gl-worker.mjs", lambda r: r.abort()); page.goto(url); settle(page); s = page.evaluate(state)
    check(all(x == ["own", "browser.worker_blocked"] for x in s.values()), f"Blockierter Worker wird erkannt: {s}"); page.close()
    page = b.new_page(viewport={"width": 390, "height": 844}); page.route("**/t/**/src/index.js", lambda r: r.abort()); page.goto(url + "?fremd"); settle(page); s = page.evaluate(state)
    check(s[GR] == ["own", "module.load_failed"], f"Nicht ladbare Module: {s}"); check(s["Unbekannte Anwendung"] == ["own", "profile.unknown"], f"Unbekannte Anwendung wird benannt: {s}")
    check(page.evaluate("()=>document.documentElement.scrollWidth<=innerWidth"), "Handy: kein seitliches Verschieben")
    if "--shots" in sys.argv: page.screenshot(path=str(ROOT / "shots/plattform-handy.png"))
    page.close(); page = b.new_page(viewport={"width": 390, "height": 844}); preview = watch(page); page.goto(lab + "verwaltung.html"); page.get_by_text("Alles in Ordnung").or_(page.get_by_text("Hinweise vorhanden")).first.wait_for(timeout=30000)
    if "--shots" in sys.argv: page.screenshot(path=str(ROOT / "shots/verwaltung-handy.png"))
    for part in ("modules", "pool", "profiles", "consumers", "diagnosis", "storage", "updates", "recovery", "laboratory"):
        page.evaluate("s=>document.querySelector('pme-admin-panel').go(s)", part); page.wait_for_timeout(150)
    page.get_by_role("button", name="Testkarte starten").click(); page.wait_for_function("()=>['running','failed'].includes(document.querySelector('pme-admin-panel').state.lab?.status)", timeout=90000)
    check(page.evaluate("()=>document.querySelector('pme-admin-panel').state.lab.status") == "running" and not [e for e in preview if "ERR_" not in e], f"Vorschau der Verwaltung mit echter Testkarte: {preview[:2]}")
    page.goto(lab + "verwaltung.html?sprache=en"); page.get_by_text("Everything is fine").or_(page.get_by_text("There are notices")).first.wait_for(timeout=30000); check(True, "Verwaltung auf Englisch")
    check(not [e for e in errors if "ERR_" not in e], f"Keine unbehandelten Fehler: {errors[:4]}")
    b.close()
print(f"\n{len(failures)} Fehler"); sys.exit(1 if failures else 0)
