#!/usr/bin/env python3
"""Verhalten der Engine im Browser: Cluster-Bedienung, Zeitreise, GL-Zustand, Kontextverlust, Lebenszyklus, Pausen, Touch.
Aufruf: python3 tests/browser/engine.py"""
import sys
from playwright.sync_api import sync_playwright
from common import ARGS, check, failures, open_lab, serve

srv, url = serve()
with sync_playwright() as p:
    browser = p.chromium.launch(args=ARGS)
    page, errors = open_lab(browser, url, "still=1&embed=1&quality=eco&scenario=europe", viewport={"width": 1100, "height": 750})
    js = page.evaluate
    settle = lambda ms=1200: page.wait_for_timeout(ms)
    settle(2000)

    # --- Cluster: Vollständigkeit, Antippen, Navigation, Modi ---
    n = js("pmeLab.map.getLightningCounts()")
    check(n["clustered"] + n["individual"] == n["delivered"] > 2000, f"Alle Blitze gezählt: {n}")
    c = js("(()=>{const c=pmeLab.map.getClusters().sort((a,b)=>b.count-a.count).find(c=>{const q=pmeLab.map.map.project(c.center),r=document.querySelector('#map').getBoundingClientRect();return document.elementFromPoint(q.x+r.x,q.y+r.y)?.tagName==='CANVAS'});const q=pmeLab.map.map.project(c.center);const r=document.querySelector('#map').getBoundingClientRect();return {id:c.id,count:c.count,x:q.x+r.x,y:q.y+r.y}})()")
    page.mouse.click(c["x"], c["y"]); settle(600)
    check(js("pmeLab.map.getSelectedCluster()?.id") == c["id"] and str(c["count"]) in page.inner_text("#info"), f"Cluster antippen wählt {c['id']} und zeigt Details")
    check(js("pmeLab.map.getClusters().every((c,i,a)=>!i||c.distance>=a[i-1].distance)"), "Clusterliste nach Entfernung sortiert")
    js("pmeLab.map.selectCluster(null); pmeLab.map.endClusterBrowse()")
    page.click("#clusterNext"); settle(1800)
    first = js("pmeLab.map.getSelectedCluster()?.id"); label = page.inner_text("#clusterText")
    page.click("#clusterNext"); settle(1800)
    check(first and js("pmeLab.map.getSelectedCluster()?.id") != first and label.startswith("1/"), f"Weiter-Taste durchläuft Cluster: {label}")
    check(js("pmeLab.map.getCamera().zoom") <= 8.01, "Clusterfokus bleibt Übersicht")
    for mode, test in {"single": "s.clusters===0&&s.strikes>1000", "atmosphere": "s.clusters===0&&s.strikes===0", "combined": "s.clusters>0", "cluster": "s.clusters>0"}.items():
        page.click(f"#lightningModes [data-mode={mode}]"); settle(500)
        check(js(f"(()=>{{const s=pmeLab.map.getDiagnostics().layers.lightning;return {test}}})()"), f"Modus {mode}")
    check(js("(()=>{const z=pmeLab.map.map;const a=JSON.stringify(pmeLab.map.getClusters().map(c=>[c.id,c.count]));z.panBy([140,60],{animate:false});return a===JSON.stringify(pmeLab.map.getClusters().map(c=>[c.id,c.count]))})()"), "Verschieben ohne Zoom ändert keinen Cluster")

    # --- Zeitreise ---
    js("pmeLab.loadScenario('replay')"); settle()
    snap = "JSON.stringify(pmeLab.map.getClusters().map(c=>[c.id,c.center,c.count]))"
    a = js(f"(()=>{{pmeLab.timeline.seek(6);return {snap}}})()"); js("pmeLab.timeline.seek(12);pmeLab.timeline.seek(2)")
    check(js(f"(()=>{{pmeLab.timeline.seek(6);return {snap}}})()") == a and len(a) > 10, "Rücksprung ergibt dieselben Cluster")
    check(page.locator("#replay").is_visible(), "Wiedergabe ist gekennzeichnet")
    js("pmeLab.timeline.live()")
    check(not page.locator("#replay").is_visible(), "Live ohne Wiedergabehinweis")

    # --- GL-Zustand rund um jede eigene Ebene ---
    js("pmeLab.loadScenario('complex')"); settle(2500)
    js("""() => { const m = pmeLab.map.map, gl = m.painter.context.gl; window.glBad = [];
      const P = ['BLEND','DEPTH_TEST','STENCIL_TEST','SCISSOR_TEST','CULL_FACE','BLEND_SRC_RGB','BLEND_DST_RGB','BLEND_SRC_ALPHA','BLEND_DST_ALPHA','BLEND_EQUATION_RGB','BLEND_EQUATION_ALPHA','DEPTH_WRITEMASK','COLOR_WRITEMASK','VIEWPORT','SCISSOR_BOX','CURRENT_PROGRAM','VERTEX_ARRAY_BINDING','ARRAY_BUFFER_BINDING','FRAMEBUFFER_BINDING','RENDERBUFFER_BINDING','ACTIVE_TEXTURE','TEXTURE_BINDING_2D','TEXTURE_BINDING_3D','UNPACK_ALIGNMENT','UNPACK_FLIP_Y_WEBGL','UNPACK_PREMULTIPLY_ALPHA_WEBGL','COLOR_CLEAR_VALUE'];
      const read = () => P.map((k) => { const v = gl.getParameter(gl[k]); return v && v.length !== undefined ? [...v].join() : v; });
      window.glCalls = 0;
      for (const l of Object.values(m.style._layers)) if (l.implementation) for (const fn of ['prerender','render']) { const f = l.implementation[fn]; if (!f) continue;
        l.implementation[fn] = function (...a) { const before = read(); f.apply(this, a); const after = read(); glCalls++; before.forEach((v, i) => { if (v !== after[i]) glBad.push(`${l.id}.${fn}: ${P[i]}`); }); const e = gl.getError(); if (e) glBad.push(`${l.id}.${fn}: GL-Fehler ${e}`); }; }
      pmeLab.map.setCamera({ bearing: 12, pitch: 50 }, { animate: false }); pmeLab.timeline.step(-1); }""")
    settle(2500)
    bad = js("[...new Set(glBad)]")
    check(js("glCalls") >= 6 and not bad, f"GL-Zustand bleibt erhalten ({js('glCalls')} Aufrufe geprüft): {bad[:4]}")

    # --- Kontextverlust und Wiederherstellung ---
    page.evaluate("pmeLab.loadScenario('storm')"); settle(2000)
    before = js("[pmeLab.map.listLayers().map(l=>l.id).join(), JSON.stringify(pmeLab.map.getCamera())]")
    js("() => { window.ctx = pmeLab.map.map.painter.context.gl.getExtension('WEBGL_lose_context'); ctx.loseContext(); }"); settle(800)
    check(js("pmeLab.map.ready") is False, "Kontextverlust erkannt")
    js("ctx.restoreContext()")
    page.wait_for_function("pmeLab.map.ready", timeout=20000); settle(3000)
    d = js("pmeLab.map.getDiagnostics().layers")
    check(js("[pmeLab.map.listLayers().map(l=>l.id).join(), JSON.stringify(pmeLab.map.getCamera())]") == before and d["clouds"]["marches"] > 0 and d["lightning"]["objects"] > 0, f"Nach Wiederherstellung zeichnen alle Ebenen: Wolkenbilder={d['clouds']['marches']}")
    errors.clear()

    # --- Stilwechsel und Layerwechsel ohne Anwachsen der GPU-Objekte ---
    js("""() => { window.live = {}; for (const k of ['Program','Framebuffer','VertexArray']) { live[k] = 0; const c = WebGL2RenderingContext.prototype['create'+k], x = WebGL2RenderingContext.prototype['delete'+k];
      WebGL2RenderingContext.prototype['create'+k] = function () { live[k]++; return c.call(this); }; WebGL2RenderingContext.prototype['delete'+k] = function (o) { if (o) live[k]--; return x.call(this, o); }; } }""")
    cycle = lambda: (js("pmeLab.setTheme('platin')"), settle(900), js("pmeLab.setTheme('mitternacht')"), settle(900), js("pmeLab.loadScenario('storm')"), settle(500))
    # Auf den Zustand warten, nicht auf die Uhr: Ein langsamer Rechner zeichnet nach vier Sekunden mitunter noch nicht alles.
    done = lambda: (page.wait_for_function("()=>{const s=pmeLab.map.getDiagnostics().layers.clouds;return pmeLab.map.ready&&pmeLab.map.map.loaded()&&s&&s.pending===0&&s.marches>2}", timeout=90000), page.wait_for_timeout(4000))
    cycle(); done(); one = js("({...live})")  # erst zählen, wenn die Wolken wieder gezeichnet sind
    for _ in range(5): cycle()
    done(); six = js("({...live})")
    # Meldungen zu Bildern des alten Stils (laufende Kachelanfragen beim Wechsel) sind folgenlos; die neuen müssen da sein.
    errors[:] = [e for e in errors if "could not be loaded" not in e]
    check(js("pmeLab.map.map.hasImage('pme-hit') && pmeLab.map.map.listImages().some(i => i.startsWith('pme-chip|'))"), "Kartensymbole nach Stilwechsel vorhanden")
    check(six["Program"] - one["Program"] <= 1 and six["Framebuffer"] - one["Framebuffer"] <= 1 and not errors, f"Fünf weitere Zyklen ohne GPU-Zuwachs: {one} → {six} {errors[:2]}")

    # --- Pausen: unsichtbare Karte und ausgeschaltete Ebene rechnen nicht ---
    page.close()
    page, errors = open_lab(browser, url, "embed=1&quality=eco&scenario=storm", viewport={"width": 700, "height": 520})
    js = page.evaluate; page.wait_for_timeout(3000)
    count = "() => new Promise(r => { let n = 0; const f = () => n++; pmeLab.map.map.on('render', f); setTimeout(() => { pmeLab.map.map.off('render', f); r(n); }, 2500); })"
    busy = js(count)
    js("document.querySelector('#maps').style.display='none'"); page.wait_for_timeout(2000)
    hidden = js(count)
    js("document.querySelector('#maps').style.display=''"); page.wait_for_timeout(900)
    check(busy > 0 and hidden == 0, f"Verborgene Karte steht still: sichtbar {busy}, verborgen {hidden} Bilder in 2,5 s")
    js('Object.assign(pmeLab.state.fx,{motion:"static",flashes:false});pmeLab.applyTime()'); page.wait_for_timeout(1500)
    rest = [js(count)]
    while rest[-1] and len(rest) < 4: rest.append(js(count))  # langsame Rechner zeichnen erst Angefangenes fertig
    check(rest[-1] == 0, f"Ohne Animation keine Dauerschleife {rest}")
    js("pmeLab.state.fx.flashes=true;pmeLab.applyTime();pmeLab.map.setLayerVisible('clouds',false)"); page.wait_for_timeout(500)
    running = js("() => new Promise(r => { let on = 0, all = 0; const t = setInterval(() => { all++; if (pmeLab.map.getDiagnostics().layers.lightning.effectRunning) on++; if (all >= 60) { clearInterval(t); r(on / all); } }, 50); })")
    check(running < 0.6, f"Blitzeffekt schläft zwischen den Impulsen (aktiv {running:.0%})")
    page.close()

    page, errors = open_lab(browser, url, "embed=1&quality=eco&scenario=storm", viewport={"width": 700, "height": 520}, reduced_motion="reduce")
    page.wait_for_timeout(2500)
    d = page.evaluate("pmeLab.map.getDiagnostics().layers")
    check(not d["clouds"]["animating"] and not d["lightning"]["effectRunning"] and page.evaluate(count) == 0, "Bewegung reduzieren: keine Animation, keine Lichtimpulse")
    page.close()

    # --- Lebenszyklus: Karte wiederholt öffnen und schließen ---
    page, errors = open_lab(browser, url, "still=1&embed=1", viewport={"width": 700, "height": 520})
    left = page.evaluate("""async () => { const { createPremiumMap } = await import('../src/index.js'); const lib = await import('../vendor/maplibre/maplibre-gl.mjs');
      const L = lib.default?.Map ? lib.default : lib, geoBase = new URL('../fixtures/geo/', location.href).href;
      for (let i = 0; i < 8; i++) { const host = document.createElement('div'); host.style.cssText = 'position:fixed;inset:0 auto auto 0;width:200px;height:150px'; document.body.append(host);
        const m = createPremiumMap({ maplibre: L, container: host, geoBase }); await new Promise((r) => m.on('ready', r));
        const now = Date.now(); m.setRadii({ observation: 80, storm: 40, danger: 10 });
        m.addLayer('clouds', { type: 'clouds', data: { areas: [{ center: [8.5, 53.3], radiusKm: 30 }] }, options: { animate: true, quality: 'eco' } });
        m.addLayer('lightning', { type: 'lightning', data: { features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [8.5, 53.3] }, properties: { id: 'a', time: now } }] }, options: { now } });
        await new Promise((r) => setTimeout(r, i % 2 ? 20 : 350)); m.destroy(); if (host.querySelector('canvas,.pme-marker')) return 'Rest in Karte ' + i; host.remove(); }
      return document.querySelectorAll('canvas').length; }""")
    page.wait_for_timeout(500)
    check(left == 1 and not errors, f"Achtmal geöffnet und geschlossen, nichts bleibt zurück: {left} {errors[:2]}")
    page.close()

    # --- Touch: ziehen, zwei Finger, tippen ---
    page, errors = open_lab(browser, url, "still=1&scenario=europe", viewport={"width": 393, "height": 760}, device_scale_factor=3, is_mobile=True, has_touch=True)
    page.wait_for_timeout(1500)
    cdp = page.context.new_cdp_session(page)
    touch = lambda kind, pts: cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i} for i, (x, y) in enumerate(pts)]})
    cam = lambda: page.evaluate("pmeLab.map.getCamera()")
    c0 = cam(); touch("touchStart", [(200, 400)])
    for i in range(8): touch("touchMove", [(200 - i * 12, 400)]); page.wait_for_timeout(16)
    touch("touchEnd", []); page.wait_for_timeout(900); c1 = cam()
    touch("touchStart", [(170, 380), (220, 380)])
    for i in range(10): touch("touchMove", [(170 - i * 8, 380), (220 + i * 8, 380)]); page.wait_for_timeout(16)
    touch("touchEnd", []); page.wait_for_timeout(900); c2 = cam()
    check(c1["center"][0] > c0["center"][0] + 0.5 and c2["zoom"] > c1["zoom"] + 0.5, f"Ziehen und Zweifingerzoom: Zoom {c1['zoom']:.1f} → {c2['zoom']:.1f}")
    q = page.evaluate("(()=>{const r=document.querySelector('#map').getBoundingClientRect();for(const c of pmeLab.map.getClusters()){const p=pmeLab.map.map.project(c.center);if(p.x>60&&p.x<320&&p.y>120&&p.y<460)return [p.x+r.x,p.y+r.y]}})()")
    if q:
        page.touchscreen.tap(*q); page.wait_for_timeout(700)
        check(page.locator("#info").is_visible(), "Tippen auf Cluster öffnet Details")
    page.tap("#toggle"); page.wait_for_timeout(300)
    check(page.locator("#panel").is_visible(), "Steuerung öffnet als Blatt")
    page.tap("#panelClose")
    small = page.evaluate("[...document.querySelectorAll('#dock button,#tools button,#timeline button')].filter(b=>b.offsetParent&&(b.offsetHeight<36||b.offsetWidth<32)).map(b=>b.id||b.textContent)")
    check(not small and not errors, f"Touch-Ziele groß genug {small} {errors[:2]}")
    browser.close()
srv.shutdown()
print(f"\n{len(failures)} Fehler")
sys.exit(1 if failures else 0)
