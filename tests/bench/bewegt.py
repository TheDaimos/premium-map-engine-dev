#!/usr/bin/env python3
"""Kosten eines Kartenbildes bei bewegter Kamera und Last der Blitze, 0.9.0 gegen 0.9.1. ACHTUNG: Software-WebGL ohne Grafikkarte –
nur zum Vergleich untereinander. Aufruf: python3 tests/bench/bewegt.py ORDNER_0.9.0"""
import functools, http.server, json, pathlib, sys, threading
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "browser"))
from playwright.sync_api import sync_playwright
from common import ARGS, Quiet, serve
srv, url = serve(); old = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=sys.argv[1])); threading.Thread(target=old.serve_forever, daemon=True).start()
MOVE = """async(q)=>{const m=pmeLab.map.map,gl=m.painter.context.gl,v=[],b=m.getBearing();for(let i=0;i<16;i++){m.jumpTo({bearing:b+0.5*i});m.fire('movestart');const t=performance.now();m.redraw();gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));v.push(performance.now()-t)}m.fire('moveend');v.splice(0,2);v.sort((a,b)=>a-b);return {median:Math.round(v[7]),p95:Math.round(v[13])}}"""
out = {"bewegtbild_ms": [], "blitzlast": []}
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    for q in ("eco", "low", "medium", "high"):
        for name, base in (("0.9.0-dev", f"http://127.0.0.1:{old.server_port}/lab/"), ("0.9.1-dev", url), ("0.9.0-dev", f"http://127.0.0.1:{old.server_port}/lab/"), ("0.9.1-dev", url)):
            pg = b.new_page(viewport={"width": 900, "height": 600}); pg.goto(f"{base}?still=1&embed=1&scenario=x20&quality={q}"); pg.wait_for_selector("body[data-ready]", timeout=90000); pg.wait_for_timeout(1500)
            pg.wait_for_function("(()=>{const c=pmeLab.map.getDiagnostics().layers.clouds;return c.pending===0&&c.refined>=c.refineTarget})()", timeout=120000)
            out["bewegtbild_ms"].append({"version": name, "stufe": q, **pg.evaluate(MOVE, q)}); print(out["bewegtbild_ms"][-1], flush=True); pg.close()
    for level in ("none", "low", "moderate", "high", "extreme"):
        pg = b.new_page(viewport={"width": 420, "height": 300}); pg.goto(f"{url}?embed=1&scenario=z04&quality=eco"); pg.wait_for_selector("body[data-ready]", timeout=90000)
        pg.evaluate("l=>{pmeLab.state.fx.motion='static';const s=pmeLab.specs().find(x=>x.type==='lightning'),at=s.at;s.at=m=>{const d=at(m);return {...d,activity:{...d.activity,level:l}}};pmeLab.applyTime()}", level); pg.wait_for_timeout(5000)
        r = pg.evaluate("()=>new Promise(r=>{let n=0;const f=()=>n++,e=()=>pmeLab.map.getDiagnostics().layers.lightning.effect.atmospheric,a=e();pmeLab.map.map.on('render',f);setTimeout(()=>r({bilder:n,impulse:e()-a}),40000)})")
        out["blitzlast"].append({"aktivitaet": level, "sekunden": 40, **r}); print(out["blitzlast"][-1], flush=True); pg.close()
    b.close()
pathlib.Path(__file__).with_name("bewegt.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
