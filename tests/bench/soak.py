#!/usr/bin/env python3
"""Dauerlauf: Wolkenbewegung, Blitze, Wiedergabe, Gelände, Stil- und Ansichtswechsel, Kontextverlust; protokolliert Speicher und GPU-Objekte.
Aufruf: python3 tests/bench/soak.py [Minuten] [Szenario]"""
import json, pathlib, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "browser"))
from playwright.sync_api import sync_playwright
from common import ARGS, open_lab, serve
minutes = float(sys.argv[1]) if len(sys.argv) > 1 else 15; scenario = sys.argv[2] if len(sys.argv) > 2 else "x14"
srv, url = serve(); rows = []; updates = 0
with sync_playwright() as p:
    b = p.chromium.launch(args=[*ARGS, "--enable-precise-memory-info", "--js-flags=--expose-gc"])
    page, errors = open_lab(b, url, f"embed=1&quality=eco&scenario={scenario}", viewport={"width": 480, "height": 420})
    page.evaluate("""() => { window.made = {}; for (const k of ['Texture', 'Program', 'Framebuffer', 'Buffer', 'VertexArray']) { made[k] = 0; const P = WebGL2RenderingContext.prototype, c = P['create' + k], d = P['delete' + k]; P['create' + k] = function () { made[k]++; return c.call(this); }; P['delete' + k] = function (o) { if (o) made[k]--; return d.call(this, o); }; } }""")
    start = time.time(); n = 0
    while time.time() - start < minutes * 60:
        # abwechselnd je eine Minute: Gegenwart mit Eigenbewegung, dann Wiedergabe der Historie
        if n % 8 == 0: page.evaluate("pmeLab.timeline.pause();pmeLab.timeline.live()")
        if n % 8 == 4: page.evaluate("pmeLab.timeline.play()")
        page.wait_for_timeout(15000); n += 1
        if n % 8 == 5: page.evaluate(f"pmeLab.setTheme('{['platin', 'horizont', 'mitternacht'][n // 8 % 3]}')")
        if n % 12 == 3: page.evaluate(f"pmeLab.setView('{['radar', 'storm3d', 'classic', 'storm3d'][n // 12 % 4]}')")
        if n == 30: page.evaluate("(()=>{const x=pmeLab.map.map.painter.context.gl.getExtension('WEBGL_lose_context');x.loseContext();setTimeout(()=>x.restoreContext(),500)})()"); page.wait_for_timeout(3000); page.evaluate("for(const k in made)made[k]=0")
        if n % 4 == 2:
            rows.append({"min": round((time.time() - start) / 60, 1), **page.evaluate("(()=>{gc();const c=pmeLab.map.getDiagnostics().layers.clouds;return {heapMB:Math.round(performance.memory.usedJSHeapSize/1e5)/10,schritte:c?.updates,blitzlicht:c?.glows,...made}})()")}); print(rows[-1], flush=True)
    page.evaluate("pmeLab.timeline.pause();pmeLab.timeline.live();pmeLab.setView('storm3d')"); page.wait_for_timeout(6000)
    count = "new Promise(r=>{let n=0;const f=()=>n++;pmeLab.map.map.on('render',f);setTimeout(()=>{pmeLab.map.map.off('render',f);r(n)},4000)})"
    running = page.evaluate(count); page.evaluate("document.getElementById('maps').style.display='none';0"); page.wait_for_timeout(1500); hidden = page.evaluate(count); page.evaluate("document.getElementById('maps').style.display='';0"); page.wait_for_timeout(1500)
    page.evaluate('Object.assign(pmeLab.state.fx,{motion:"static",flashes:false});pmeLab.applyTime()'); page.wait_for_timeout(8000); idle = page.evaluate(count)
    print(json.dumps({"minuten": minutes, "bilder_4s": {"in Bewegung": running, "Karte verborgen": hidden, "Bewegung und Blitze aus": idle}, "fehler": [e for e in errors if "could not be loaded" not in e][:3]}, ensure_ascii=False)); b.close()
srv.shutdown()
