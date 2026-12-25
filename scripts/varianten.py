#!/usr/bin/env python3
"""Technikvergleich der Wolken bei gleicher Kamera (ATM: mindestens drei Varianten). Aufruf: python3 scripts/varianten.py ORDNER_0.6
A = Rauschfeld-Raymarching (0.6.0-dev) · B = Körper als sortierte 2D-Scheiben · C = Körper als Volumen ohne Feinstruktur · D = gewählt: Volumen mit Feinstruktur."""
import functools, http.server, io, json, pathlib, re, sys, threading
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "tests/browser")]
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright
from common import ARGS, Quiet, serve
VERSION = re.search(r"'([^']+)'", (ROOT / "src/version.js").read_text()).group(1)
OUT = ROOT / "docs/bilder" / VERSION / "vergleich"; OUT.mkdir(parents=True, exist_ok=True)
srv, url = serve(); old = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=sys.argv[1])); threading.Thread(target=old.serve_forever, daemon=True).start()
AREA = "{id:'gleich',center:[8.3,53.4],radiusKm:72,density:1,style:'storm',bearingDeg:78}"
SETUP = """() => { document.head.insertAdjacentHTML('beforeend','<style>header,#timeline,#dock,#tools,#legend,#viewsBottom,.pme-marker,.maplibregl-control-container{display:none!important}</style>');
  const m = pmeLab.map; pmeLab.loadScenario('calm'); m.setTheme('mitternacht'); setTimeout(() => { for (const l of m.listLayers()) m.removeLayer(l.id); m.setRadii({ observation: 1 }); m.setLighting('day');
  m.addLayer('clouds', { type: 'clouds', meta: { semantics: 'simulation' }, data: { areas: [%s] }, options: { quality: 'high', style: 'storm' } }); m.map.jumpTo({ center: [8.3, 53.65], zoom: 7.3, pitch: 66, bearing: 0 }); }, 1500); }"""
SPRITES = """async () => { const { drawCloudSprites } = await import('../src/index.js'), m = pmeLab.map.map; pmeLab.map.setLayerVisible('clouds', false);
  const matrix = await new Promise((r) => { m.addLayer({ id: 'probe', type: 'custom', render(_, a) { r([...a.defaultProjectionData.mainMatrix]); } }); m.triggerRepaint(); });
  const c = document.createElement('canvas'), w = m.getCanvas().clientWidth, h = m.getCanvas().clientHeight; c.width = w; c.height = h; Object.assign(c.style, { position: 'absolute', inset: 0 }); m.getCanvasContainer().append(c);
  const rad = 53.4 * Math.PI / 180, unit = 72000 / (40075016.686 * Math.cos(rad)), X = (8.3 + 180) / 360, Y = (1 - Math.log(Math.tan(Math.PI / 4 + rad / 2)) / Math.PI) / 2;
  const at = ([x, y, z]) => { const p = [X + x * unit, Y + y * unit, z * unit, 1], q = [0, 1, 2, 3].map((r) => matrix[r] * p[0] + matrix[4 + r] * p[1] + matrix[8 + r] * p[2] + matrix[12 + r]); return { x: (q[0] / q[3] + 1) / 2 * w, y: (1 - q[1] / q[3]) / 2 * h, depth: q[3] }; };
  const project = (p) => { const a = at(p), b = at([p[0] + 0.01, p[1], p[2]]); return { ...a, scale: Math.hypot(b.x - a.x, b.y - a.y) * 100 }; };
  const t = performance.now(), n = drawCloudSprites(c.getContext('2d'), { id: 'gleich', style: 'storm', radiusKm: 72, bearingDeg: 78, project, lighting: 'day', detail: 0.02 }); return [n, Math.round(performance.now() - t)]; }"""
cells = []
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    for key, label, base in [("A", "A · Rauschfeld (0.6.0-dev)", f"http://127.0.0.1:{old.server_port}/lab/"), ("B", "B · Körper als 2D-Scheiben", url), ("C", "C · Körper als Volumen, glatt", url), ("D", "D · Volumen mit Feinstruktur (gewählt)", url)]:
        pg = b.new_page(viewport={"width": 900, "height": 620})
        if key == "C": pg.route("**/cloud-model.js", lambda r: r.fulfill(content_type="text/javascript", body=(ROOT / "src/layers/cloud-model.js").read_text().replace("relief: 1, fine: 1", "relief: 0, fine: 0")))
        pg.goto(f"{base}?still=1&embed=1&scenario=calm"); pg.wait_for_selector("body[data-ready]", timeout=90000); pg.evaluate(SETUP % AREA); pg.wait_for_timeout(14000)
        info = pg.evaluate(SPRITES) if key == "B" else [round(pg.evaluate("pmeLab.map.getDiagnostics().layers.clouds.ms"))]
        pg.wait_for_timeout(400); cells.append((f"{label} · {info[-1]} ms je Bild (Software-WebGL)" if key != "B" else f"{label} · {info[0]} Scheiben, {info[1]} ms", Image.open(io.BytesIO(pg.screenshot(timeout=120000))).convert("RGB"))); print(key, info, flush=True); pg.close()
    b.close()
def board(cells, path, cols=2):
    w, h = cells[0][1].size; font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 17); out = Image.new("RGB", (w * cols, (h + 34) * ((len(cells) + cols - 1) // cols)), "#07121f"); d = ImageDraw.Draw(out)
    for i, (t, im) in enumerate(cells): x, y = i % cols * w, i // cols * (h + 34); d.text((x + 12, y + 7), t, font=font, fill="#d9b76a"); out.paste(im, (x, y + 34))
    out.thumbnail((2200, 2200)); out.save(path, quality=86)
board(cells, OUT / "20-technikvarianten.jpg")
index = OUT.parent / "index.json"; meta = json.loads(index.read_text())
meta["vergleich/20-technikvarianten"] = {"text": "Vier technische Varianten derselben Gewitterwolke bei gleicher Kamera", "version": VERSION, "scenario": "eigene Prüfszene", "theme": "mitternacht", "quality": "Hoch", "mode": None, "size": "900×620", "dpr": 1}
index.write_text(json.dumps(dict(sorted(meta.items())), ensure_ascii=False, indent=1))
