#!/usr/bin/env python3
"""Abnahmefälle 0.7 im Browser (Atmosphäre, Synoptik, Zeitreise, Niederschlag, Ansichten, Härtung). Aufruf: python3 tests/browser/nextgen.py"""
import io, sys
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright
from common import ARGS, check, failures, open_lab, serve, shoot

srv, url = serve()
def picture(page):
    return Image.open(io.BytesIO(shoot(page.locator("#map canvas.maplibregl-canvas")))).convert("RGB")
def difference(a, b):
    h = ImageChops.difference(a, b).convert("L").histogram()
    return sum(i * n for i, n in enumerate(h)) / sum(h)
READY = "() => { if (!pmeLab.map.ready) return false; const c = pmeLab.map.getDiagnostics().layers.clouds; return !c || (c.pending === 0 && c.refined >= c.refineTarget); }"
def rest(page, extra=600):
    page.wait_for_timeout(500); page.wait_for_function(READY, timeout=90000); page.wait_for_timeout(extra)

with sync_playwright() as p:
    browser = p.chromium.launch(args=ARGS)
    outside = []
    page, errors = open_lab(browser, url, "still=1&embed=1&quality=eco&scenario=w01&flash=9", viewport={"width": 900, "height": 640})
    page.on("request", lambda r: outside.append(r.url) if not r.url.startswith((url.split("/lab")[0], "blob:", "data:")) else None)
    js = page.evaluate
    rest(page)
    # ATM: Reproduzierbarkeit, Ruhe, Rückkehr nach Zeit- und Kamerasprung
    # Live-Cluster werden wie im Original gedämpft nachgeführt; ihre Wiederholbarkeit gilt für die Wiedergabe (engine.py).
    js("pmeLab.map.setLayerVisible('lightning',false)"); js("document.head.insertAdjacentHTML('beforeend','<style>.pme-marker::after{animation:none!important}#dock{visibility:hidden!important}</style>')"); hide = lambda: js("pmeLab.map.setLayerVisible('lightning',false)")
    page.wait_for_timeout(1500); first = picture(page)
    js("pmeLab.map.setCamera({pitch:20,bearing:90},{animate:false})"); rest(page)
    js("pmeLab.timeline.step(-3)"); page.wait_for_timeout(300)
    js("pmeLab.timeline.live();pmeLab.map.setCamera({center:[8.45,53.4],zoom:7.45,pitch:72,bearing:0},{animate:false})"); hide(); rest(page)
    second = picture(page); d = difference(first, second)
    if d >= 0.6: first.save("/tmp/first.png"); second.save("/tmp/second.png")
    check(d < 0.6, f"ATM-05/TIME-01: gleiche Kamera und Zeit ergeben dasselbe Bild, kein Nachbild ({d:.2f})")
    n0 = js("pmeLab.map.getDiagnostics().layers.clouds.marches"); page.wait_for_timeout(1500)
    check(js("pmeLab.map.getDiagnostics().layers.clouds.marches") == n0, "ATM-05: ruhende Ansicht rechnet nicht weiter")
    js("pmeLab.setTheme('platin')"); page.wait_for_timeout(700); js("pmeLab.setTheme('mitternacht')"); page.wait_for_timeout(700); rest(page, 1500)
    for _ in range(12):  # Überlastete Prüfrechner zeigen den neuen Stil verspätet; gewertet wird das ruhige Bild
        d = difference(first, picture(page))
        if d < 0.6: break
        page.wait_for_timeout(1500)
    check(d < 0.6, f"ATM-02: Wolkenkörper übersteht Stilwechsel unverändert ({d:.2f})")
    js("pmeLab.map.setLayerVisible('lightning',true)"); page.wait_for_timeout(500)
    order = js("(()=>{const o=pmeLab.map.map.getLayersOrder(),i=(x)=>o.indexOf(x);return i('border-country')<i('pme-clouds')&&i('border-state')<i('pme-clouds')&&i('pme-clouds')<i('pme-lightning')})()")
    check(order, "ATM-06: Grenzen unter, Cluster über der Wolke")
    pick = js("(()=>{const c=pmeLab.map.getClusters().sort((a,b)=>b.count-a.count)[0],q=pmeLab.map.map.project(c.center);const on=pmeLab.map.getDiagnostics();return {id:c.id,x:q.x,y:q.y,size:c.count}})()")
    js("window.hits=null;pmeLab.map.on('select',(e)=>{hits=e.hits.map(h=>({id:h.properties.id,...h.detail}))});0")
    box = page.locator("#map").bounding_box()
    tap = lambda x, y: (js("window.hits=null"), page.mouse.click(box["x"] + x, box["y"] + y), page.wait_for_timeout(450), js("hits"))[3]
    hit = next((up for up in (44, 52, 60) if any(h["id"] == pick["id"] for h in tap(pick["x"], pick["y"] - up) or [])), 0)
    check(hit > 0, f"P0-02: angehobener Cluster ist an seiner Bubble wählbar (+{hit} px), Ort bleibt am Boden")

    # ATM-03: Vorhang nur mit Niederschlag
    js("pmeLab.loadScenario('w03');pmeLab.map.setLayerVisible('precip',false)"); rest(page); wet = picture(page)
    js("pmeLab.map.updateLayer('clouds',{data:{areas:[{id:'#0',center:[8.22,53.52],radiusKm:72,density:1,bearingDeg:78,style:'storm'},{id:'#1',center:[6.3,53.06],radiusKm:33,density:1,style:'cumulus'},{id:'#2',center:[10.75,53.2],radiusKm:34,density:0.95,style:'cumulus'}]}})"); rest(page)
    d = difference(wet, picture(page))
    check(d > 0.25, f"ATM-03: ohne Raster kein Vorhang ({d:.2f} Unterschied)")

    # ATM-04: jedes Ereignis einmal, auch über Stilwechsel
    page.close()
    page, errors = open_lab(browser, url, "embed=1&quality=eco&scenario=calm", viewport={"width": 600, "height": 460}); js = page.evaluate
    js("""() => { window.flashes = []; const now = Date.now(); window.data = { features: ['a','b'].map((id, i) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [8.3 + i * 0.3, 53.3] }, properties: { id, time: now - 1000, strikeType: 'cg' } })) };
      pmeLab.map.addLayer('live', { type: 'lightning', data, options: { now, phase: 'live', mode: 'atmosphere' } });
      let on = false; pmeLab.map.map.on('render', () => { const r = pmeLab.map.getDiagnostics().layers.live?.effectRunning; if (r && !on) flashes.push(performance.now()); on = r; }); }""")
    page.wait_for_timeout(6500)
    js("pmeLab.setTheme('platin')"); page.wait_for_timeout(1500); js("pmeLab.map.updateLayer('live',{data:{features:[]}});pmeLab.map.updateLayer('live',{data});pmeLab.map.setLayerVisible('live',false);pmeLab.map.setLayerVisible('live',true)"); page.wait_for_timeout(5500)
    check(js("flashes.length") == 2, f"ATM-04: zwei Ereignisse, zwei Impulse – auch nach Stilwechsel und Neulieferung ({js('flashes.length')})")

    # SYN
    js("pmeLab.loadScenario('w08')"); page.wait_for_timeout(2500)
    s = js("pmeLab.map.getDiagnostics().layers.synoptic")
    check(s["isobars"] > 10 and s["labels"] > 8 and s["fronts"] == 4 and s["centers"] >= 2 and s["barbs"] > 40, f"SYN: Isobaren, Zahlen, Fronten, Zentren, Fiedern {s}")
    texts = "document.querySelector('#status').innerText"
    check("Analyse" in js(texts), "SYN-04: Produktart und Gültigkeit sichtbar")
    js("pmeLab.timeline.seekTime(Date.parse('2026-01-16T12:00:00Z'))"); page.wait_for_timeout(600)
    check("Prognose · Lauf" in js(texts) and js("pmeLab.map.getDiagnostics().layers.synoptic.kind") == "forecast", f"TIME-02: Prognose mit Modelllauf gekennzeichnet: {js(texts)}")
    before = js("pmeLab.map.map.querySourceFeatures('pme-synoptic-iso').length")
    page.evaluate("(()=>{const r=document.querySelector('#run');r.value=r.options[2].value;r.onchange()})()"); page.wait_for_timeout(500)
    check(js("pmeLab.map.getDiagnostics().layers.synoptic.runTime") == "2026-01-15T00:00:00.000Z", "TIME-02: gewählter älterer Lauf wird gezeigt")
    js("pmeLab.timeline.seekTime(Date.parse('2026-01-15T00:00:00Z'))"); page.wait_for_timeout(500)
    check(js("pmeLab.map.getDiagnostics().layers.synoptic.isobars") == 0 and page.locator("#note").is_visible(), "TIME-02: fehlende Analyse bleibt Lücke")
    js("pmeLab.loadScenario('w09')"); page.wait_for_timeout(1500)
    for b, pt in [(0, 0), (90, 40), (180, 0), (270, 55)]:
        js(f"pmeLab.map.setCamera({{bearing:{b},pitch:{pt}}},{{animate:false}})"); page.wait_for_timeout(350)
    js("pmeLab.map.setCamera({center:[9,53.4],zoom:5.1,bearing:0,pitch:0},{animate:false});window.hits=null;pmeLab.map.on('select',(e)=>{hits=e.hits.map(h=>h.detail)});0"); page.wait_for_timeout(700)
    q = js("(()=>{const q=pmeLab.map.map.project([10,55.1]);return [q.x,q.y]})()"); box = page.locator("#map").bounding_box()
    page.mouse.click(box["x"] + q[0], box["y"] + q[1]); page.wait_for_timeout(500); found = js("hits")
    check(any(h.get("kind") == "front" and h["title"] == "Warmfront" for h in found or []), f"SYN-03: Front ist anklickbar {found}")

    # PREC
    js("pmeLab.loadScenario('w07')"); page.wait_for_timeout(900)
    values = []
    for mode in ["precise", "soft", "smooth"]:
        js(f"document.querySelector('#precipModes [data-mode={mode}]').click()"); page.wait_for_timeout(300)
        values.append(js("pmeLab.map.inspect([8.6,53.75])[0]"))
    check(values[0] == values[1] == values[2] and values[0]["state"] == "precipitation", f"PREC-03: Abfrage bleibt Originalwert in allen Darstellungen: {values[0]}")
    js("pmeLab.loadScenario('w16')"); page.wait_for_timeout(700)
    check(js("pmeLab.map.inspect([8.6,53.4])[0].state") == "uncovered", "PREC-01: fehlende Messung heißt „keine Messung“, nicht 0")

    # UX-01: Ansichten auf einer Karte
    js("pmeLab.loadScenario('w18')"); page.wait_for_timeout(1500)
    js("(()=>{const c=pmeLab.map.getClusters().sort((a,b)=>b.count-a.count)[0];pmeLab.map.selectCluster(c.id);window.sel=c.id;window.canvas0=document.querySelector('#map canvas')})()")
    seen = []
    for v in ["classic", "storm3d", "radar", "hazard", "synoptic", "classic"]:
        js(f"pmeLab.setView('{v}')"); page.wait_for_timeout(900)
        seen.append(js("pmeLab.map.listLayers().filter(l=>l.visible).map(l=>l.type).sort().join()+'|'+Math.round(pmeLab.map.getCamera().pitch)"))
    check(len(set(seen[:5])) == 5 and seen[0] == seen[5] and "clouds" not in seen[0], f"UX-01: fünf Darstellungen, Classic unverändert zurück: {seen[0]}")
    check(js("pmeLab.map.getSelectedCluster()?.id===sel && canvas0===document.querySelector('#map canvas')"), "UX-01: Auswahl und Karteninstanz bleiben erhalten")

    # UX-01: Cluster oder Einzelblitze ist die Wahl des Nutzers, keine Ansicht nimmt sie zurück
    count = "(()=>{const c=pmeLab.map.getLightningCounts();return [c.clustered,c.individual]})()"
    js("pmeLab.loadScenario('w18')"); page.wait_for_timeout(1200); grouped = js(count)
    js("document.querySelector('#lightningModes button[data-mode=single]').click()"); page.wait_for_timeout(600); seen = {}
    for v in ["storm3d", "hazard", "classic", "storm3d"]:
        js(f"pmeLab.setView('{v}')"); page.wait_for_timeout(900); seen[v] = js(count) + [js("document.querySelector('#lightningModes [aria-pressed=true]')?.dataset.mode")]
    check(grouped[0] > 0 and all(c == 0 and n == sum(grouped) and m == "single" for c, n, m in seen.values()), f"UX-01: Einzelblitze bleiben über alle Ansichten, kein Blitz geht verloren: {grouped} → {seen}")
    check(js("pmeLab.map.listLayers().some(l=>l.type==='clouds'&&l.visible)"), "UX-01: Einzelblitze in Storm 3D mit Wolken")
    js("document.querySelector('#lightningModes button[data-mode=cluster]').click()"); page.wait_for_timeout(600)
    check(js(count) == grouped, "UX-01: zurück zu denselben Clustern")

    # TIME-05: Vorschaubilder ohne Rest
    js("pmeLab.setView('time')"); page.wait_for_function("document.querySelectorAll('.pme-time-thumbs canvas').length>=4", timeout=90000)
    check(js("document.querySelectorAll('.maplibregl-canvas').length") == 1, "TIME-05: Hilfskarte für Vorschaubilder ist abgebaut")
    js("pmeLab.setView('time');pmeLab.setView('time');pmeLab.loadScenario('rain')"); page.wait_for_timeout(6000)
    check(js("document.querySelectorAll('.maplibregl-canvas').length") == 1, "TIME-04: abgebrochener Vorschauauftrag hinterlässt nichts")

    # Schneller Wechsel ohne Fehler
    js("pmeLab.loadScenario('w11')"); page.wait_for_timeout(800); cam = js("JSON.stringify(pmeLab.map.getCamera())")
    js("for(let i=0;i<60;i++)pmeLab.timeline.seek((i*7)%25)"); page.wait_for_timeout(1500)
    check(js("JSON.stringify(pmeLab.map.getCamera())") == cam and not [e for e in errors if "could not be loaded" not in e], f"TIME-04: schnelles Springen ohne Fehler und Kamerasprung {errors[:2]}")
    page.close()

    # P0-02: 50.000 Blitze
    page, errors = open_lab(browser, url, "still=1&embed=1&scenario=calm", viewport={"width": 900, "height": 640}); js = page.evaluate
    ms = js("""() => { const now = Date.now(), f = Array.from({ length: 50000 }, (_, i) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [((i * 7919) % 3000) / 100 - 5, 40 + ((i * 104729) % 2000) / 100] }, properties: { id: 's' + i, time: now - (i % 7000) * 1000 } })); window.big = f;
      const t = performance.now(); pmeLab.map.addLayer('lightning', { type: 'lightning', data: { features: f }, options: { now, mode: 'cluster' } }); return performance.now() - t; }""")
    c = js("pmeLab.map.getLightningCounts()")
    check(c["clustered"] + c["individual"] == 50000 and c["duplicates"] == 0, f"P0-02: 50.000 Blitze vollständig ({ms:.0f} ms) {c}")
    js("pmeLab.map.setCamera({zoom:4,pitch:55},{animate:false})"); page.wait_for_timeout(500); c = js("pmeLab.map.getLightningCounts()")
    check(c["clustered"] + c["individual"] == 50000, "P0-02: Summe bleibt bei Zoom und Neigung")

    # P0-06: Shaderfehler und Abbau während der Wiederherstellung
    js("""async () => { const r = await import('../src/index.js'); const lib = await import('../vendor/maplibre/maplibre-gl.mjs'); const L = lib.default?.Map ? lib.default : lib, geoBase = new URL('../fixtures/geo/', location.href).href;
      const mk = async () => { const h = document.createElement('div'); h.style.cssText = 'position:fixed;inset:0 auto auto 0;width:220px;height:160px'; document.body.append(h); const m = r.createPremiumMap({ maplibre: L, container: h, geoBase }); await new Promise((k) => m.on('ready', k)); return [m, h]; };
      const add = (m) => m.addLayer('clouds', { type: 'clouds', data: { areas: [{ center: [8.5, 53.3], radiusKm: 40 }] }, options: { quality: 'eco' } });
      const link = WebGL2RenderingContext.prototype.linkProgram, get = WebGL2RenderingContext.prototype.getProgramParameter; const [a, ha] = await mk(); window.shaderErrors = 0; a.on('error', () => shaderErrors++);
      WebGL2RenderingContext.prototype.getProgramParameter = function (p, k) { return k === this.LINK_STATUS && window.failLink ? false : get.call(this, p, k); }; window.failLink = true; add(a); await new Promise((k) => setTimeout(k, 2500)); window.failLink = false; WebGL2RenderingContext.prototype.getProgramParameter = get;
      window.stillAlive = a.listLayers().length === 1 && a.ready; a.destroy(); ha.remove();
      const [b, hb] = await mk(); add(b); await new Promise((k) => setTimeout(k, 800)); const x = b.map.painter.context.gl.getExtension('WEBGL_lose_context'); x.loseContext(); await new Promise((k) => setTimeout(k, 100)); x.restoreContext(); await new Promise((k) => setTimeout(k, 20)); b.destroy(); hb.remove(); await new Promise((k) => setTimeout(k, 900));
      // zwei Karten parallel
      const [c, hc] = await mk(), [d, hd] = await mk(); add(c); add(d); await new Promise((k) => setTimeout(k, 2500)); window.pair = [c, d].map((m) => m.getDiagnostics().layers.clouds.marches); c.destroy(); await new Promise((k) => setTimeout(k, 300)); window.pairAlive = d.ready && !!d.getDiagnostics().layers.clouds; d.destroy(); hc.remove(); hd.remove(); }""")
    check(js("shaderErrors>=1&&stillAlive"), "P0-06: Shaderfehler wird gemeldet, Karte bleibt benutzbar")
    check(js("document.querySelectorAll('.maplibregl-canvas').length") == 1, "P0-06: Abbau während der Wiederherstellung hinterlässt nichts")
    check(js("pair.every(n=>n>0)&&pairAlive"), f"PERF-02: zwei Karten zeichnen unabhängig {js('pair')}")
    page.close()

    # P0-07: Ersatzkarte ohne WebGL
    page, errors = open_lab(browser, url, "embed=1&nogl=1&scenario=w14", viewport={"width": 800, "height": 600}); page.wait_for_timeout(1500)
    note = page.inner_text("#map")
    n = page.evaluate("pmeLab.map.getLightningCounts()")
    check("ohne WebGL" in note and not errors and n["clustered"] + n["individual"] == n["delivered"], f"P0-06/07: 2D-Ersatzkarte zeigt Fachdaten: {note} {errors[:2]}")
    img = Image.open(io.BytesIO(page.locator("#map canvas").screenshot(timeout=150000))).convert("RGB").resize((200, 140))
    red = sum(1 for r, g, b in img.getdata() if r > 150 and g < 90 and b < 100)
    check(red > 20, f"P0-04: Warnungen und Küstenabschnitte auch ohne WebGL sichtbar ({red})")
    page.close()
    check(not outside, f"P0-07: keine Abrufe außerhalb der eigenen Dateien {outside[:3]}")
    browser.close()
srv.shutdown()
print(f"\n{len(failures)} Fehler")
sys.exit(1 if failures else 0)
