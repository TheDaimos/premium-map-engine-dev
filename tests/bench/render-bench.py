#!/usr/bin/env python3
"""Zeichenzeiten im Browser. ACHTUNG: Software-WebGL (SwiftShader) ohne Grafikkarte – nur zum Vergleich untereinander,
keine Aussage über echte Geräte. Aufruf: python3 tests/bench/render-bench.py"""
import json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "browser"))
from playwright.sync_api import sync_playwright
from common import ARGS, open_lab, serve

srv, url = serve()
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    page, _ = open_lab(b, url, "still=1&embed=1&scenario=europe", viewport={"width": 1100, "height": 750})
    page.wait_for_timeout(2000)
    out = {"blitze": page.evaluate("""async () => { const m = pmeLab.map, gl = m.map.painter.context.gl, rows = [], now = Date.UTC(2026,0,15,12), base = { now, phase: 'simulation', effects: false };
      const frame = () => { const t = performance.now(); m.map.redraw(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); /* erzwingt fertiges Bild */ return performance.now() - t; };
      const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
      m.updateLayer('lightning', { data: { features: [] }, options: base }); await new Promise(r => setTimeout(r, 800)); const empty = med(Array.from({ length: 9 }, frame));
      for (const n of [100, 1000, 5000, 10000, 50000]) { let s = 1; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
        const data = { type: 'FeatureCollection', features: Array.from({ length: n }, (_, i) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [r() * 34 - 6, 36 + r() * 22] }, properties: { id: 'b' + i, time: now - r() * 7200000 } })) }, row = { n };
        for (const mode of ['cluster', 'single']) { const t = performance.now(); m.updateLayer('lightning', { data, options: { ...base, mode } }); row[mode + 'Update'] = +(performance.now() - t).toFixed(1); await new Promise(q => setTimeout(q, 1500)); row[mode + 'Frame'] = +Math.max(0, med(Array.from({ length: 7 }, frame)) - empty).toFixed(1); row[mode + 'Drawn'] = m.getDiagnostics().layers.lightning[mode === 'cluster' ? 'clusters' : 'strikes']; }
        rows.push(row); } return { empty: +empty.toFixed(1), rows }; }""")}
    out["wolken"] = []
    for q in ["eco", "low", "medium", "high", "ultra"]:
        page.close()
        page, _ = open_lab(b, url, f"still=1&embed=1&scenario=storm&quality={q}", viewport={"width": 1100, "height": 750})
        page.wait_for_function("pmeLab.map.getDiagnostics().layers.clouds?.ms > 5", timeout=60000)
        page.evaluate("pmeLab.map.setCamera({bearing:-10},{animate:false})"); page.wait_for_timeout(6000)
        d = page.evaluate("pmeLab.map.getDiagnostics().layers.clouds")
        out["wolken"].append({k: d[k] for k in ("level", "width", "height", "steps", "ms")})
    out["renderer"] = page.evaluate("(()=>{const g=document.createElement('canvas').getContext('webgl2');const e=g.getExtension('WEBGL_debug_renderer_info');return e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):'?'})()")
    b.close()
srv.shutdown()
print(json.dumps(out, indent=1, ensure_ascii=False))
