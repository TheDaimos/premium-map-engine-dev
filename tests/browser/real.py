#!/usr/bin/env python3
"""Antworten im Format des WeatherRouter im Browser: Radar aus zwei Quellen, Verlauf, Warnungen, Pegel-Ganglinie, Datenqualität, Gerätediagnose."""
import sys
from common import *
from playwright.sync_api import sync_playwright

def scene(page, name, wait=900):
    page.evaluate("id=>pmeLab.loadScenario(id)", name); page.wait_for_timeout(500)
    page.wait_for_function("()=>pmeLab.map.map.loaded()&&!pmeLab.map.map.isMoving()", timeout=60000); page.wait_for_timeout(wait)
def rgb(page, lon, lat):
    """Farbe der Karte an einem Ort (Bildschirmfoto, 1 Bildpunkt)."""
    import io; from PIL import Image
    x, y = page.evaluate("p=>{const q=pmeLab.map.map.project(p),r=pmeLab.map.map.getContainer().getBoundingClientRect();return [q.x+r.x,q.y+r.y]}", [lon, lat])
    return Image.open(io.BytesIO(page.screenshot(timeout=150000, clip={"x": round(x), "y": round(y), "width": 1, "height": 1}))).convert("RGB").getpixel((0, 0))
inspect = "p=>pmeLab.map.inspect(p).find(h=>h.kind==='precipitation')"

srv, url = serve()
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    page, errors = open_lab(b, url, "still=1&scenario=y01", viewport={"width": 1360, "height": 860}); scene(page, "y01", 2500)
    a, c = page.evaluate(inspect, [7.3, 53.1]), page.evaluate(inspect, [18.4, 54.6])
    check(a["source"].startswith("dwd") and a["state"] == "class" and a["unit"] == "mm/h", f"REAL-01: im DWD-Gebiet gilt der DWD: {a['class']}")
    check(c["source"].startswith("opera") and c["state"] == "class", f"REAL-01: außerhalb ergänzt OPERA: {c['class']}")
    e = page.evaluate(inspect, [15.4, 53.2]); check(e["source"].startswith("opera"), f"REAL-01: wo der DWD nicht gemessen hat, gilt OPERA: {e['source']}")
    dry = page.evaluate(inspect, [9.2, 51.6]); check(dry["state"] == "transparent" and dry["value"] is None, "REAL-02: durchsichtiger Bildpunkt heißt nicht „trocken“")
    # Präzise: Anbieterfarbe unverändert (bis auf die Deckkraft über dunkler Karte)
    page.evaluate("()=>{pmeLab.state.precip='precise';pmeLab.applyTime()}"); page.wait_for_function("()=>pmeLab.map.map.loaded()", timeout=60000); page.wait_for_timeout(2500)
    r, g, bl = rgb(page, 7.0, 53.0); want = page.evaluate("p=>{const h=pmeLab.map.inspect(p).find(x=>x.kind==='precipitation');return h.class&&pmeLab.specs()[0].at(0).sources.find(s=>s.id===h.source).legend.entries.find(e=>e.label===h.class.label).color}", [7.0, 53.0])
    w = [int(want[i:i + 2], 16) for i in (1, 3, 5)]; check(all(abs(v - (0.774 * t + 0.226 * 25)) < 26 for v, t in zip((r, g, bl), w)), f"REAL-03: Anbieterfarbe unverändert, nur Deckkraft: {(r, g, bl)} aus {want}")
    grid = page.evaluate("()=>{const g=pmeLab.map.sampleRadar({west:6,south:52.5,east:9,north:54},{width:24,height:12});return {n:g.values.length,max:Math.max(...g.values.filter(v=>v!==null)),unit:g.unit}}")
    check(grid["n"] == 288 and grid["max"] in (10, 15, 30), f"REAL-04: Raster für Regenvorhänge nutzt die untere Klassengrenze: {grid}")
    # Verlauf
    page.evaluate("()=>{pmeLab.state.precip='smooth'}"); scene(page, "y02")
    step = lambda m: (page.evaluate("m=>pmeLab.timeline.seekTime(1768478400000+m*60000)", m), page.wait_for_timeout(1200), page.evaluate("()=>({note:document.getElementById('note').hidden?null:document.getElementById('note').textContent,sources:pmeLab.specs()[0].at((new Date(pmeLab.timeline.state().time)-1768478400000)/60000).sources.length})"))[2]
    check(step(-90) == {"note": None, "sources": 2}, "TIME-01: Rückblick zeigt das Radarbild dieser Zeit")
    gap = step(-50); check(gap["sources"] == 0 and "Zeitlücke" in gap["note"], f"TIME-02: Lücke bleibt leer: {gap}")
    edges = [(step(m), m) for m in (-70, -60, -40, 0)]; check(all(e["sources"] == 2 and e["note"] is None for e, _ in edges), f"TIME-02: Hinweis und Bild widersprechen sich an den Rändern der Lücke nicht: {edges}")
    future = step(30); check(future["sources"] == 0 and "prognose" in future["note"].lower(), f"TIME-03: Zukunft ohne Radarprognose bleibt leer: {future}")
    # Warnungen
    scene(page, "y03"); status = page.inner_text("#status")
    check("keine amtliche Fläche geliefert" in status and "keine amtliche Stufe geliefert" in status, "WARN-01: nicht darstellbare Meldungen werden genannt")
    check(page.evaluate("()=>pmeLab.specs()[0].at(0).features.length") == 2, "WARN-02: nur zwei Flächen gezeichnet, keine erfunden")
    # Blitze ohne Typ
    scene(page, "y04"); n = page.evaluate("()=>pmeLab.map.getLightningCounts()"); check(n["clustered"] + n["individual"] == n["delivered"] == 60, f"LGT-01: alle Blitze der Ereignisliste gezählt: {n}")
    # Ganglinie
    scene(page, "y07"); check(page.is_visible("#series svg") and page.locator("#series path.line").count() >= 4, "GAUGE-01: Ganglinie mit Messung (zwei Teile), Gezeiten und Prognose")
    page.focus("#series svg"); page.keyboard.press("ArrowRight"); check("Messung" in page.inner_text("#series output"), "GAUGE-02: Werte mit der Tastatur lesbar")
    page.evaluate("()=>pmeLab.map.map.jumpTo({center:[9.4,53.4],zoom:8.6})"); page.wait_for_timeout(900)
    x, y = page.evaluate("()=>{const q=pmeLab.map.map.project([9.4,53.5]),r=pmeLab.map.map.getContainer().getBoundingClientRect();return [q.x+r.x,q.y+r.y]}"); page.mouse.click(x, y); page.wait_for_timeout(900)
    check("Elbe" in page.inner_text("#series figcaption") and "Keine Prognose geliefert" in page.inner_text("#series"), "GAUGE-03: Elbe ohne gelieferte Prognose sagt das, statt eine zu zeichnen")
    # Datenqualität
    scene(page, "y09", 2500); status = page.inner_text("#status"); d = page.evaluate("()=>pmeLab.map.getDiagnostics().layers.radar")
    check("Veraltet" in status and "provider_disabled" in status and "keine aktuellen Werte" in status, "QUAL-01: veraltet, abgeschaltet und wertlos stehen sichtbar im Bild")
    check(d["failed"] > 0 and d["loaded"] > 0, f"QUAL-02: fehlgeschlagene Kacheln gezählt: {d}")
    # Nur ein Aufruf
    scene(page, "y10", 2500); ids = page.evaluate("()=>pmeLab.map.listLayers().map(l=>[l.id,l.meta.simulated])"); check(len(ids) >= 6 and all(s for _, s in ids), f"WSP-01: ein Aufruf liefert {len(ids)} Ebenen, alle als Simulation gekennzeichnet")
    # Gerätediagnose
    page.evaluate("()=>{document.getElementById('perf').open=true}"); page.wait_for_timeout(1300); text = page.inner_text("#perfBody")
    check(text.count("nicht messbar") >= 5 and "Prozessorlast" in text, "DIAG-01: nicht messbare Werte ausdrücklich gekennzeichnet")
    run = page.evaluate("()=>pmeLab.diagnosis.measure(8)"); check(0 < run["bilder"] < 600 and (run["rechenzeitMs"][0] or 1) > 0, f"DIAG-02: Messlauf liefert Bilder und Zeiten: {run}")
    rep = page.evaluate("()=>JSON.stringify(pmeLab.diagnosis.report())"); check("53.3" not in rep and "8.48" not in rep and "Simulation" in rep, "DIAG-03: Bericht ohne Standort")
    for name in ("y05", "y06", "y08", "y11", "y12"): scene(page, name)
    # Stilwechsel mit Radar: keine neuen Abrufe nötig, Bild kommt zurück
    scene(page, "y01", 2000); page.evaluate("()=>pmeLab.setTheme('platin')"); page.wait_for_timeout(1500); page.wait_for_function("()=>pmeLab.map.map.loaded()", timeout=60000); page.wait_for_timeout(1500)
    check(page.evaluate(inspect, [7.3, 53.1])["state"] == "class", "REAL-05: Radar übersteht den Stilwechsel")
    page.click("#loseContext", force=True) if page.is_visible("#loseContext") else page.evaluate("()=>document.getElementById('loseContext').click()"); page.wait_for_timeout(5000)
    check(page.evaluate(inspect, [7.3, 53.1])["state"] == "class", "REAL-06: Radar übersteht den Kontextverlust")
    check(not errors, f"Keine Fehler in der Konsole: {errors[:4]}")
    page.close(); page, errors = open_lab(b, url, "still=1&scenario=y07", viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True); scene(page, "y07")
    box = page.locator("#series").bounding_box(); check(box["x"] >= 0 and box["x"] + box["width"] <= 390 and page.evaluate("document.documentElement.scrollWidth") <= 390, "MOB-01: Ganglinie passt aufs Handy")
    if "--shots" in sys.argv: page.screenshot(path=sys.argv[sys.argv.index("--shots") + 1] + "/y07-handy.png")
    check(not errors, f"Handy ohne Fehler: {errors[:3]}"); b.close()
print(f"\n{len(failures)} Fehler"); sys.exit(1 if failures else 0)
