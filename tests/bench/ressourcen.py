#!/usr/bin/env python3
"""Ressourcen zweier Stände bei gleicher Szene: Bestellungen an der Grafikschnittstelle (unabhängig von der Grafikkarte),
Stilwechsel, Dauerbetrieb, wechselnde Beschriftungen. Aufruf: python3 tests/bench/ressourcen.py NAME=ORDNER [NAME=ORDNER …]"""
import functools, http.server, json, pathlib, sys, threading
ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tests/browser"))
from playwright.sync_api import sync_playwright
from common import ARGS, Quiet
METER = (ROOT / "lab/gl-meter.js").read_text()
GL = "PME_GL.read(pmeLab.map.map.painter.context.gl)"
IDLE = "(async()=>{const m=pmeLab.map,d=()=>m.getDiagnostics().layers.clouds;for(let i=0;i<400;i++){await new Promise(r=>setTimeout(r,50));const c=d();if(m.ready&&m.map.loaded()&&(!c||(c.pending===0&&(c.refined>=c.refineTarget||c.animating))))return i*50}return -1})()"
out = {}
def diff(a, b): return {k: b[k] - a[k] for k in ("compiles", "copies", "copiedPixels", "draws", "uploads", "uploadedBytes")}
with sync_playwright() as p:
    for arg in sys.argv[1:]:
        name, folder = arg.split("=", 1)
        srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=folder)); threading.Thread(target=srv.serve_forever, daemon=True).start()
        b = p.chromium.launch(args=ARGS); r = out[name] = {}
        pg = b.new_page(viewport={"width": 640, "height": 480}); pg.add_init_script(METER)
        errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(f"http://127.0.0.1:{srv.server_port}/lab/?still=1&embed=1&theme=horizont&scenario=storm&quality=eco"); pg.wait_for_selector("body[data-ready]", timeout=90000)
        js = pg.evaluate; js("pmeLab.map.setCamera({pitch:60},{animate:false})"); js(IDLE); pg.wait_for_timeout(800)
        a = js(GL); r["szene"] = {"MB_bestellt": round(a["bytes"] / 1e6, 1), "objekte": a["live"], "shader_uebersetzt": a["compiles"]}
        # Zehn neu gezeichnete Kartenbilder bei stehender Kamera (so läuft es bei jeder Wolkenbewegung)
        a = js(GL); js("(async()=>{const m=pmeLab.map.map;for(let i=0;i<10;i++){m.triggerRepaint();await new Promise(r=>m.once('render',r))}})()"); d = diff(a, js(GL)); r["zehn_bilder_stehende_kamera"] = {"bildschirmkopien": d["copies"], "kopierte_Mpx": round(d["copiedPixels"] / 1e6, 2), "zeichenaufrufe": d["draws"]}
        # Stilwechsel
        a = js(GL); times = []
        for i in range(12):
            times.append(js(f"(async()=>{{const t=performance.now();pmeLab.map.setTheme('{['platin', 'horizont', 'mitternacht'][i % 3]}');await {IDLE};return Math.round(performance.now()-t)}})()"))
        e = js(GL); d = diff(a, e); times.sort()
        r["zwoelf_stilwechsel"] = {"shader_uebersetzt": d["compiles"], "MB_hochgeladen": round(d["uploadedBytes"] / 1e6, 1), "ms_median": times[6], "objekte_zuwachs": {k: e["live"][k] - a["live"][k] for k in a["live"]}, "MB_zuwachs": round((e["bytes"] - a["bytes"]) / 1e6, 1)}
        # Wechselnde Messwerte: 200 neue Pegelstände und Windwerte
        js("pmeLab.loadScenario('calm')"); js(IDLE)
        js("""(async()=>{const m=pmeLab.map,f=(i)=>({type:'FeatureCollection',features:[0,1,2].map(k=>({type:'Feature',geometry:{type:'Point',coordinates:[8.2+k*0.3,53.2]},properties:{id:'p'+k,name:'P'+k,level:300+i*3+k,unit:'cm',datum:'Pegelnull',time:new Date().toISOString()}}))});m.addLayer('g',{type:'gauges',data:f(0),meta:{semantics:'simulation'}});window.n0=m.map.listImages().length;for(let i=1;i<=200;i++){m.updateLayer('g',{data:f(i)});if(i%20===0)await new Promise(r=>setTimeout(r,120))}await new Promise(r=>setTimeout(r,1500))})()""")
        r["200_neue_messwerte"] = {"bilder_zuwachs": js("pmeLab.map.map.listImages().length-window.n0")}
        r["fehler"] = errors; print(name, json.dumps(r, ensure_ascii=False), flush=True); b.close()
(pathlib.Path(__file__).with_name("ressourcen.json")).write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
