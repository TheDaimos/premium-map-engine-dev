#!/usr/bin/env python3
"""Bilder und Filme des Himmels (D-47 bis D-53) nach docs/bilder/<Version>/. Aufruf: python3 scripts/gallery-sky.py [--only TEXT] [--videos]"""
import argparse, base64, io, json, pathlib, re, subprocess, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "tests/browser"))
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright
from common import ARGS, ROOT, serve
ap = argparse.ArgumentParser(); ap.add_argument("--only"); ap.add_argument("--videos", action="store_true"); args = ap.parse_args()
VERSION = re.search(r"'([^']+)'", (ROOT / "src/version.js").read_text()).group(1); OUT = ROOT / "docs/bilder" / VERSION; srv, url = serve()
want = lambda n: not args.only or any(o in n for o in args.only.split(",")); D, P = (1600, 900, 1), (412, 860, 2)
font = lambda s: ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", s); MARK = "SIMULATION · erfundenes Wetter · Himmelsstand berechnet, Höhen gestaucht, Sternschnuppen erfunden"
# Uhr und Zufall steuerbar, damit eine Sternschnuppe in einem festen Moment fotografiert werden kann
HOOK = "(()=>{const r=Math.random.bind(Math),n=performance.now.bind(performance);window.__q=null;window.__f=null;Math.random=()=>window.__q?.length?window.__q.shift():r();performance.now=()=>window.__f??n()})()"
CALM = "()=>{const d=pmeLab.map.getDiagnostics().layers.clouds;return pmeLab.map.map.loaded()&&(!d||d.pending===0&&d.refined>=d.refineTarget)}"
SNAP = "()=>new Promise(r=>{const m=pmeLab.map.map;m.once('render',()=>r(m.getCanvas().toDataURL('image/jpeg',0.94)));m.triggerRepaint()})"
def note(name, text, scenario, size):
    p = OUT / "index.json"; meta = json.loads(p.read_text()) if p.exists() else {}; meta[name] = {"text": text, "version": VERSION, "scenario": scenario, "theme": "mitternacht", "quality": None, "mode": None, "size": f"{size[0]}×{size[1]}", "dpr": size[2]}; p.write_text(json.dumps(dict(sorted(meta.items())), ensure_ascii=False, indent=1))
def save(im, name): f = OUT / f"{name}.jpg"; f.parent.mkdir(parents=True, exist_ok=True); im.convert("RGB").save(f, quality=90); print(name, im.size, flush=True)
def lab(b, scenario, size, still=True, full=True, quality="medium"):
    c = b.new_context(viewport={"width": size[0], "height": size[1]}, device_scale_factor=size[2]); c.add_init_script(HOOK); pg = c.new_page(); pg.goto(f"{url}?{'still=1&' if still else ''}embed=1&quality={quality}&scenario={scenario}"); pg.wait_for_selector("body[data-ready]", timeout=90000)
    if full: pg.evaluate("document.body.classList.add('full')")
    pg.wait_for_timeout(2500); return pg
def at(pg, time, bearing=None, pitch=84, zoom=7.2):
    pg.evaluate("([t,b,p,z])=>{pmeLab.timeline.seekTime(Date.parse(t));const s=pmeLab.map.getSky(),k=s.sun??s.moon;pmeLab.map.setCamera({bearing:b??k.azimuthDeg,pitch:p,zoom:z},{animate:false})}", [time, bearing, pitch, zoom]); pg.wait_for_timeout(1500)
    if "still=1" in pg.url: pg.wait_for_function(CALM, timeout=180000)
    pg.wait_for_timeout(900)
canvas = lambda pg: Image.open(io.BytesIO(base64.b64decode(pg.evaluate(SNAP).split(",")[1]))).convert("RGB")
def mark(im): d = ImageDraw.Draw(im, "RGBA"); s = max(13, im.width // 95); w = d.textlength(MARK, font=font(s)); d.rectangle((8, im.height - s - 20, 20 + w, im.height - 8), fill=(7, 18, 31, 200)); d.text((14, im.height - s - 16), MARK, font=font(s), fill="#e6c077"); return im
def titled(cells):
    w, h = cells[0][1].size; o = Image.new("RGB", (w * len(cells), h + 44), "#07121f"); d = ImageDraw.Draw(o)
    for i, (t, im) in enumerate(cells): d.text((i * w + 12, 11), t, font=font(18), fill="#e6c077"); o.paste(im, (i * w, 44))
    return o
STILLS = [
    ("himmel/01-sonne-mittag", "Wintersonne am Mittag, Lichtbahn auf dem Wasser", "z12", "2026-01-28T11:30:00Z", None, D), ("himmel/02-sonnenuntergang", "Untergehende Sonne hinter einer Gewitterwolke", "z12", "2026-01-28T15:30:00Z", None, D),
    ("himmel/03-silbermond", "Silbermond mit berechneter Phase, Orion und Hase; Mondbild von Christian Köhler", "z12", "2026-01-28T19:00:00Z", 156, D), ("himmel/04-grosser-baer", "Großer Bär mit dem Großen Wagen im Nordosten", "z12", "2026-01-28T19:00:00Z", 45, D),
    ("himmel/05-jupiter", "Jupiter in den Zwillingen, am echten Platz", "z12", "2026-01-28T19:00:00Z", 108, D), ("himmel/06-milchstrasse", "Mondlose Augustnacht: Milchstraße, Adler, Schütze", "z13", "2026-08-12T23:00:00Z", 205, D)]
def meteor(pg, kind, T, dt):
    n = "pmeLab.map.getSky().stars.meteors"; T += 60000; pg.evaluate("t=>{window.__q=Array(400).fill(0);window.__f=t}", T); pg.evaluate(SNAP); had = pg.evaluate(n)
    for _ in range(14):
        T += 600; pg.evaluate("([t,q])=>{window.__q=q;window.__f=t}", [T, [kind, .05, .7, .9, .5, .5] + [.5] * 300]); pg.evaluate(SNAP)
        if pg.evaluate(n) > had: break
    pg.evaluate("t=>{window.__f=t}", T + dt * 1000); im = canvas(pg); pg.evaluate("t=>{window.__f=t}", T + 9000); pg.evaluate(SNAP); return im, T + 9000
def encode(name, frames, fps):
    f = OUT / f"{name}.mp4"; f.parent.mkdir(parents=True, exist_ok=True); p = None
    for im in frames:
        im = im.crop((0, 0, im.width // 2 * 2, im.height // 2 * 2))
        if p is None: p = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{im.width}x{im.height}", "-r", str(fps), "-i", "-", "-c:v", "libx264", "-crf", "20", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(f)], stdin=subprocess.PIPE)
        p.stdin.write(im.tobytes())
    p.stdin.close(); p.wait(); print(name, f.stat().st_size, flush=True)
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    for name, text, sc, time, brg, size in STILLS:
        if not want(name): continue
        pg = lab(b, sc, size); at(pg, time, brg); save(mark(canvas(pg)), name); note(name, text, sc.upper(), size); pg.context.close()
    if want("himmel/07"):
        pg = lab(b, "z14", (460, 620, 2)); cells = []
        for t in ("15:22", "15:52", "16:12", "16:52", "17:42", "18:22"): at(pg, f"2028-12-31T{t}:00Z", None, 84, 7.2); pg.evaluate("pmeLab.map.setLayerVisible('clouds',false)"); pg.wait_for_timeout(700); im = canvas(pg); cells.append((f"{t} UTC", im.crop((im.width // 2 - 230, 60, im.width // 2 + 230, 560))))
        save(titled(cells), "himmel/07-mondfinsternis"); note("himmel/07-mondfinsternis", "Totale Mondfinsternis am 31.12.2028 in sechs Schritten, vom Silbermond zum Blutmond und zurück; Mondbilder von Christian Köhler", "Z14", (460, 620, 2)); pg.context.close()
    if want("himmel/08"):
        pg = lab(b, "z13", (412, 700, 2), still=False, quality="eco"); pg.wait_for_timeout(3000); T = pg.evaluate("performance.now()"); cells = []
        for title, kind, dt in (("schwach und schnell", .2, .14), ("normal", .6, .30), ("hell", .9, .42), ("Feuerkugel", .98, .5), ("nachleuchtende Spur", .98, 1.5)): im, T = meteor(pg, kind, T, dt); cells.append((title, im.crop((170, 0, 824, 480))))
        save(titled(cells), "himmel/08-sternschnuppen"); note("himmel/08-sternschnuppen", "Sternschnuppen in vier Stärken und eine nachleuchtende Spur, Perseidennacht", "Z13", (412, 700, 2)); pg.context.close()
    for name, text, sc, js in [("geraete/03-handy-gewitterregler", "Handy: Regler für Gewitterstärke und gemeldete Blitze", "z11", "#fxOpen"), ("geraete/01-handy-mond", "Handy: Knopf ☾ dreht die Karte zum Mond", "z12", None)]:
        if not want(name): continue
        pg = lab(b, sc, P, full=False)
        if js: pg.click(js); pg.wait_for_timeout(800)
        else: pg.wait_for_function(CALM, timeout=180000); pg.wait_for_timeout(1500)
        save(Image.open(io.BytesIO(pg.screenshot(timeout=180000))), name); note(name, text, sc.upper(), P); pg.context.close()
    if want("vergleich/01"):
        pg = lab(b, "z12", (800, 520, 1)); cells = []
        for title, view, mode in (("Storm 3D: Himmel sichtbar", "storm3d", "auto"), ("Gefahrenlage: Himmel standardmäßig aus", "hazard", "auto")):
            pg.evaluate("v=>{pmeLab.setView(v)}", view); at(pg, "2026-01-28T19:00:00Z", 156, 83); cells.append((title, canvas(pg)))
        save(titled(cells), "vergleich/01-gefahrenlage"); note("vergleich/01-gefahrenlage", "Dieselbe Nacht: links Storm 3D, rechts Gefahrenlage ohne Sonne, Mond und Sterne", "Z12", (800, 520, 1)); pg.context.close()
    if args.videos and want("filme/01"):
        pg = lab(b, "z14", (960, 540, 1), quality="eco")
        def run():
            for i in range(112):
                m = 15 * 60 + 2 + i * 2; pg.evaluate("([t,b])=>{const c=pmeLab.map.getCamera(),at=c.center,l=pmeLab.astro;pmeLab.map.setLighting('auto',l.sunAt(t,at),l.moonAt(t,at),{time:t,lngLat:at});const k=pmeLab.map.getSky().moon;if(k)pmeLab.map.map.jumpTo({bearing:k.azimuthDeg+6,pitch:84})}", [int(1861833600000 + m * 60000), 0]); im = canvas(pg); d = ImageDraw.Draw(im); d.text((im.width - 170, 14), f"{int(m // 60):02d}:{int(m % 60):02d} UTC", font=font(22), fill="#e6c077")
                if i > 2: yield mark(im)  # die ersten Bilder tragen noch das vorige Licht
        encode("filme/01-mondfinsternis", run(), 12); note("filme/01-mondfinsternis", "Totale Mondfinsternis am 31.12.2028 im Zeitraffer: Erdschatten, Blutmond, Rückkehr des Silbermonds", "Z14", (960, 540, 1)); pg.context.close()
    if args.videos and want("filme/02"):
        pg = lab(b, "z13", (800, 500, 1), still=False, quality="eco"); pg.evaluate("()=>{Object.assign(pmeLab.state.fx,{motion:'static',terrain:false,atmosphere:false});pmeLab.applyLook();pmeLab.applyTime()}"); pg.wait_for_timeout(6000); T = pg.evaluate("performance.now()") + 60000; pg.evaluate("t=>{window.__q=null;window.__f=t}", T)
        def run():
            for i in range(20 * 24): pg.evaluate("t=>{window.__f=t}", T + i * 1000 / 20); yield mark(canvas(pg))
        encode("filme/02-sternschnuppennacht", run(), 20); note("filme/02-sternschnuppennacht", "Perseidennacht in Echtzeit: funkelnde Sterne und Sternschnuppen verschiedener Stärke", "Z13", (800, 500, 1)); pg.context.close()
