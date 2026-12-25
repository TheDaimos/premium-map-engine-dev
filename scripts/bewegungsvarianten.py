#!/usr/bin/env python3
"""MOT8-01: drei Verfahren für die Binnenbewegung bei gleicher Wolke, Kamera, Auflösung und Schrittzahl. Aufruf: python3 scripts/bewegungsvarianten.py
A = Verformung allein im Shader (wanderndes Rauschen) · B = Überblendung zweier vorgerechneter Körper alle 15 s · C = gewählt: feste Loben (CPU) + Feinbewegung (GPU).
Es wird nur die ausgelieferte Seite im Browser verändert; A und B sind kein Bestandteil der Bibliothek."""
import io, json, pathlib, re, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]; sys.path[:0] = [str(ROOT / "tests/browser")]
from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageStat
from playwright.sync_api import sync_playwright
from common import ARGS, serve
VERSION = re.search(r"'([^']+)'", (ROOT / "src/version.js").read_text()).group(1)
OUT = ROOT / "docs/bilder" / VERSION / "vergleich"; OUT.mkdir(parents=True, exist_ok=True)
shader, layer, volume = [(ROOT / "src" / f).read_text() for f in ("layers/cloud-shader.js", "layers/clouds.js", "fx/cloud-volume.js")]
def swap(text, old, new): assert old in text, old[:60]; return text.replace(old, new, 1)
WARP = "vec4 warp(vec3 p){ return u_move>0.0?texture(u_warp,(p-u_lo)/(u_hi-u_lo))*u_move:vec4(0.0); }"
A = swap(shader, WARP, "vec4 warp(vec3 p){ float t=u_drift.x/0.0009; vec3 q=p*0.27+u_seed; vec2 a=texture(u_noise,q+vec3(t*0.0040,0.0,t*0.0021)).rg, b=texture(u_noise,q.zxy*1.13+vec3(0.3,t*0.0047,t*0.0013)).rg; return vec4((vec3(a.r,b.r,a.g)-0.5)*0.115,(b.g-0.5)*0.05); }")
B_shader = swap(swap(shader, WARP, "vec4 warp(vec3 p){ return vec4(0.0); }"), "vec4 v=textureLod(u_vol,(p-w.xyz-u_lo)/(u_hi-u_lo),0.0);", "vec3 c=(p-u_lo)/(u_hi-u_lo); vec4 v=mix(textureLod(u_vol,c,0.0),textureLod(u_warp,c,0.0),fract(u_drift.x/0.0009/15.0));")
B_volume = swap(swap(volume, "relief = 1 }) {\n  const { puffs, box } = buildBody(style, seed, rise);", "relief = 1, phase = 0 }) {\n  const { puffs, box } = buildBody(style, seed, rise);\n  puffs.forEach((p, i) => { const g = Math.sin(phase * (0.25 + (i * 0.618 % 1) * 0.35) * 15 / 7 + i * 2.399); p.r *= 1 + 0.075 * g; p.z += 0.012 * g; });"), "job.relief ?? 1]", "job.relief ?? 1, job.phase ?? 0]")
cut = re.search(r"      function warpTexture\(e\) \{.*?\n      \}\n", layer, re.S).group(0)
B_layer = layer.replace(cut, """      function warpTexture(e) {
        const k = Math.floor(now() / 15); window.bakes ??= [];
        const put = (unit, phase) => { const id = e.area.id + '|' + phase, st = e.style, [ax, ay] = e.axis, [sx, sy, sz] = lightNow().dir; let w = res.warp.get(id);
          if (!w) { const t0 = performance.now(), v = bakeVolume({ style: st.body, seed: seedOf(e.area.id) % 100000, rise: Math.round(st.rise * heightScale(e.area.radiusKm) * 100) / 100, sun: [sx * ax + sy * ay, -sx * ay + sy * ax, sz], k: st.k, size: CLOUD_TIERS[level()].size, relief: st.relief, phase }); window.bakes.push(performance.now() - t0); w = { volume: v, texture: null }; bodyTexture(w); res.warp.set(id, w); }
          gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_3D, w.texture); };
        put(2, k); put(3, k + 1);
      }
""").replace("import { loadVolume, volumeKey, seedOf }", "import { bakeVolume, loadVolume, volumeKey, seedOf }")
VARIANTS = [("A", "A · nur Shader-Rauschen", {"cloud-shader.js": A}), ("B", "B · zwei vorgerechnete Körper", {"cloud-shader.js": B_shader, "clouds.js": B_layer, "cloud-volume.js": B_volume}), ("C", "C · feste Loben + Feinbewegung (gewählt)", {})]
TIMES = (0, 10, 20, 30); srv, url = serve(); rows, facts = [], {}
diff = lambda a, b: sum(ImageStat.Stat(ImageChops.difference(a, b)).mean) / 3
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    for key, label, patch in VARIANTS:
        pg = b.new_page(viewport={"width": 900, "height": 640}); pg.on("pageerror", lambda e: print("FEHLER", str(e)[:300]))
        for name, body in patch.items(): pg.route(f"**/{name}", lambda r, _=None, body=body: r.fulfill(content_type="text/javascript", body=body))
        pg.goto(f"{url}?still=1&embed=1&scenario=x02&theme=horizont&quality=medium"); pg.wait_for_selector("body[data-ready]", timeout=90000)
        pg.evaluate("document.head.insertAdjacentHTML('beforeend','<style>header,#timeline,#dock,#tools,#legend,#viewsBottom,.pme-marker,.maplibregl-control-container{display:none!important}</style>');pmeLab.map.resize()")
        frames, ms = [], []
        for t in (*TIMES, *[30 + i * 0.125 for i in range(1, 5)]):
            pg.evaluate(f"pmeLab.state.motionTime={t};pmeLab.applyTime()"); pg.wait_for_timeout(700); pg.wait_for_function("(()=>{const c=pmeLab.map.getDiagnostics().layers.clouds;return c.pending===0&&c.refined>=c.refineTarget})()", timeout=120000); pg.wait_for_timeout(300)
            ms.append(pg.evaluate("pmeLab.map.getDiagnostics().layers.clouds.ms")); frames.append(Image.open(io.BytesIO(pg.screenshot(timeout=120000))).convert("RGB"))
        cpu = pg.evaluate("window.bakes?.length?Math.round(bakes.reduce((a,b)=>a+b)/bakes.length):0")
        step = max(diff(frames[i], frames[i + 1]) for i in range(3, len(frames) - 1)); facts[key] = {"ms": round(sorted(ms)[len(ms) // 2]), "aenderung10s": round(diff(frames[0], frames[1]), 2), "aenderung30s": round(diff(frames[0], frames[3]), 2), "bildschritt": round(step, 2), "vorrechnen_ms": cpu}
        print(key, facts[key], flush=True); rows.append((label, frames[:4], facts[key])); pg.close()
    b.close()
w, h = 620, 441; font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 17); out = Image.new("RGB", (w * 4, (h + 34) * 3), "#07121f"); d = ImageDraw.Draw(out)
for j, (label, frames, f) in enumerate(rows):
    d.text((12, j * (h + 34) + 7), f"{label} · {f['ms']} ms je Bild (Software-WebGL)" + (f" + {f['vorrechnen_ms']} ms je Zwischenkörper" if f["vorrechnen_ms"] else "") + f" · Änderung nach 30 s: {f['aenderung30s']}", font=font, fill="#d9b76a")
    for i, im in enumerate(frames): out.paste(im.resize((w, h), Image.LANCZOS), (i * w, j * (h + 34) + 34)); d.text((i * w + 10, j * (h + 34) + 42), f"{TIMES[i]} s", font=font, fill="#ffffff")
out.save(OUT / "20-bewegungsverfahren.jpg", quality=86); (ROOT / "tests/bench/bewegung.json").write_text(json.dumps(facts, ensure_ascii=False, indent=1) + "\n")
