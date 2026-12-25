#!/usr/bin/env python3
"""Kosten 0.7 gegen 0.8 bei gleicher Szene, Kamera, Auflösung und Schrittvorgabe. ACHTUNG: Software-WebGL ohne Grafikkarte –
nur zum Vergleich untereinander, keine Aussage über echte Geräte. Aufruf: python3 tests/bench/vergleich.py ORDNER_0.7.0"""
import functools, http.server, json, pathlib, sys, threading
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "browser"))
from playwright.sync_api import sync_playwright
from common import ARGS, Quiet, serve
srv, url = serve(); old = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=sys.argv[1])); threading.Thread(target=old.serve_forever, daemon=True).start()
SETUP = "(n)=>{const m=pmeLab.map;pmeLab.loadScenario('calm');for(const l of m.listLayers())m.removeLayer(l.id);m.setLighting('storm');m.addLayer('clouds',{type:'clouds',meta:{semantics:'simulation'},options:{quality:window.Q,style:'storm',animate:false},data:{areas:Array.from({length:n},(_,i)=>({id:'w'+i,center:[7.2+(i%4)*0.9,52.9+Math.floor(i/4)*0.7],radiusKm:n===1?60:34,density:1}))}});m.setCamera({center:[8.4,53.3],zoom:7,pitch:62,bearing:0},{animate:false})}"
STUFEN = sys.argv[2].split(",") if len(sys.argv) > 2 else ("eco", "low", "medium", "high", "ultra")
MS = """async()=>{const m=pmeLab.map.map,v=[];for(let i=0;i<14;i++){m.jumpTo({bearing:(i%2)*0.4});await new Promise(r=>m.once('idle',r));await new Promise(r=>setTimeout(r,60));v.push(pmeLab.map.getDiagnostics().layers.clouds.ms)}v.sort((a,b)=>a-b);return {median:Math.round(v[7]),p95:Math.round(v[13])}}"""
FRAME = """async()=>{const m=pmeLab.map.map,gl=m.painter.context.gl,v=[];for(let i=0;i<11;i++){const t=performance.now();m.redraw();gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));v.push(performance.now()-t)}v.sort((a,b)=>a-b);return {median:Math.round(v[5]),p95:Math.round(v[10])}}"""
out = {"wolkenbild_ms": [], "kartenbild_ms": {}, "bewegung": []}
READY = "(()=>{const c=pmeLab.map.getDiagnostics().layers.clouds;return !c||(c.pending===0&&(c.refined>=c.refineTarget||c.animating))})()"
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    def lab(base, q, size=(1100, 750), extra="still=1&"):
        pg = b.new_page(viewport={"width": size[0], "height": size[1]}); pg.goto(f"{base}?{extra}embed=1&theme=horizont&scenario=calm"); pg.wait_for_selector("body[data-ready]", timeout=90000); pg.evaluate(f"window.Q='{q}';0"); return pg
    for name, base in (("0.7.0-dev", f"http://127.0.0.1:{old.server_port}/lab/"), ("0.8.0-dev", url)):
        for q in STUFEN:
            for n in ((1, 4, 12) if q in ("eco", "medium") else (1,)):
                pg = lab(base, q); pg.evaluate(SETUP, n); pg.wait_for_timeout(900); pg.wait_for_function(READY, timeout=120000); d = pg.evaluate("pmeLab.map.getDiagnostics().layers.clouds")
                out["wolkenbild_ms"].append({"version": name, "stufe": q, "wolken": n, "puffer": f"{d['width']}×{d['height']}", "schritte": d["steps"], **pg.evaluate(MS)}); print(out["wolkenbild_ms"][-1], flush=True); pg.close()
        pg = lab(base, "eco"); pg.evaluate("pmeLab.map.removeLayer(pmeLab.map.listLayers()[0].id);pmeLab.map.setCamera({center:[8.4,53.6],zoom:7,pitch:62},{animate:false})"); pg.wait_for_timeout(2500)
        cases = {"leere Karte": "0"} if name.startswith("0.7") else {"leere Karte, ohne Wasserglanz": "pmeLab.map.setScene({water:0})", "leere Karte mit Wasserglanz": "pmeLab.map.setScene({water:0.85})", "zusätzlich Gelände in 3D": "pmeLab.map.setScene({terrain:true})"}
        for label, js in cases.items(): pg.evaluate(js + ";0"); pg.wait_for_timeout(3500); out["kartenbild_ms"][f"{name} · {label}"] = pg.evaluate(FRAME); print(label, out["kartenbild_ms"][f"{name} · {label}"], flush=True)
        pg.close()
    for q in ("eco", "auto"): # Dauerlast der Bewegung auf kleiner Karte, danach angehalten
        pg = lab(url, q, (480, 360), ""); pg.evaluate(SETUP.replace("animate:false", "motion:'calm'"), 1); pg.wait_for_timeout(9000)
        N = "(()=>{const c=pmeLab.map.getDiagnostics().layers.clouds;return [c.updates,performance.now(),c.level,c.ms]})()"; a = pg.evaluate(N); pg.wait_for_timeout(5000); c = pg.evaluate(N)
        pg.evaluate("pmeLab.map.updateLayer('clouds',{options:{motion:'static'}})"); pg.wait_for_timeout(1500); s = pg.evaluate("new Promise(r=>{let n=0;pmeLab.map.map.on('render',()=>n++);setTimeout(()=>r(n),3000)})")
        out["bewegung"].append({"vorgabe": q, "karte": "480×360", "stufe": c[2], "ms_je_wolkenbild": round(c[3]), "schritte_je_s": round((c[0] - a[0]) / (c[1] - a[1]) * 1000, 1), "bilder_angehalten_3s": s}); print(out["bewegung"][-1], flush=True); pg.close()
    b.close()
(pathlib.Path(__file__).with_name("vergleich.json")).write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
