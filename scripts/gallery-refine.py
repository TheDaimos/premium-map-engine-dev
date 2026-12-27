#!/usr/bin/env python3
"""Bilder und Filme der Ausbaustufe 0.9.1 nach docs/bilder/<Version>/. Nur selbst gerenderte, simulierte Ansichten.
Aufruf: python3 scripts/gallery-refine.py --before ORDNER_MIT_0.9.0 [--only TEXT] [--videos]"""
import argparse, base64, functools, http.server, io, json, pathlib, re, subprocess, sys, threading
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "tests/browser"))
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright
from common import ARGS, Quiet, ROOT, open_lab, serve
ap = argparse.ArgumentParser(); ap.add_argument("--before", required=True); ap.add_argument("--only"); ap.add_argument("--videos", action="store_true"); args = ap.parse_args()
VERSION = re.search(r"'([^']+)'", (ROOT / "src/version.js").read_text()).group(1); OUT = ROOT / "docs/bilder" / VERSION; OUT.mkdir(parents=True, exist_ok=True)
srv, url = serve(); old = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=args.before)); threading.Thread(target=old.serve_forever, daemon=True).start(); before = f"http://127.0.0.1:{old.server_port}/lab/"
D, P = (1600, 900, 1), (390, 844, 2); font = lambda s: ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", s)
want = lambda n: not args.only or any(o in n for o in args.only.split(","))
CALM = "()=>{const d=pmeLab.map.getDiagnostics().layers.clouds;return pmeLab.map.map.loaded()&&(!d||d.pending===0&&d.refined>=d.refineTarget)}"
PHASE = "t=>{pmeLab.map.updateLayer('lightning',{options:{effectPhase:t}})}"
FULL = "document.body.classList.add('full');"
EVENT = lambda at, kind=None: "const d=pmeLab.specs().find(s=>s.type==='lightning').at(0);pmeLab.map.updateLayer('lightning',{data:{...d,features:[{type:'Feature',geometry:{type:'Point',coordinates:%s},properties:{id:'sim-bild',time:Date.parse('2026-01-15T11:59:30Z')%s}}]}});" % (at, f",strikeType:'{kind}'" if kind else "")
MARK = "SIMULATION · keine echten Wetterdaten · Blitzform und Wolken sind Illustration"

def note(name, text, scenario, size):
    p = OUT / "index.json"; meta = json.loads(p.read_text()) if p.exists() else {}
    meta[name] = {"text": text, "version": VERSION, "scenario": scenario, "theme": "horizont", "quality": None, "mode": None, "size": f"{size[0]}×{size[1]}", "dpr": size[2]}; p.write_text(json.dumps(dict(sorted(meta.items())), ensure_ascii=False, indent=1)); print(name, flush=True)
def save(img, name): f = OUT / f"{name}.jpg"; f.parent.mkdir(parents=True, exist_ok=True); img.convert("RGB").save(f, quality=88)
def lab(b, base, query, size, js=""):
    pg, err = open_lab(b, base, f"still=1&embed=1&theme=horizont&{query}", viewport={"width": size[0], "height": size[1]}, device_scale_factor=size[2])
    if js: pg.evaluate(f"()=>{{{js}}}")
    pg.wait_for_timeout(1800); pg.wait_for_function(CALM, timeout=180000); return pg
def find(pg, kinds, after=0.0):
    """Helligster Moment eines Impulses der gewünschten Art."""
    hit = pg.evaluate("([kinds,from])=>{const at=t=>{pmeLab.map.updateLayer('lightning',{options:{effectPhase:t}});return pmeLab.map.getDiagnostics().layers.lightning.effect};for(let t=from+0.05;t<from+90;t+=0.1){const e=at(t);if(!kinds.includes(e.kind))continue;let s=t;while(s>0&&at(s-0.01).id===e.id)s-=0.01;return [s,e.source]}return null}", [list(kinds), after])
    if not hit: raise SystemExit(f"kein Impuls {kinds}")
    return hit[0] + 0.09  # kurz nach dem Beginn ist der Impuls am hellsten
def still(pg, t):
    if t is not None:
        for _ in range(4): pg.evaluate(PHASE, t); pg.wait_for_timeout(500)
    return Image.open(io.BytesIO(pg.screenshot(timeout=180000)))
def titled(cells, columns, head=40):
    w, h = cells[0][1].size; rows = (len(cells) + columns - 1) // columns; o = Image.new("RGB", (w * columns, (h + head) * rows), "#07121f"); d = ImageDraw.Draw(o)
    for i, (t, im) in enumerate(cells): x, y = i % columns * w, i // columns * (h + head); d.text((x + 14, y + 9), t, font=font(19), fill="#e6c077"); o.paste(im.convert("RGB"), (x, y + head))
    return o

STILLS = [  # Name, Text, Szenario, Art, frühester Zeitpunkt, JavaScript, Größe
    ("blitze/01-referenz-in-der-wolke", "Referenz Z01, unverändert aus 0.9.0: Blitz in der Wolke", "z01", ("ic",), 0, "", D),
    ("blitze/02-referenz-wolke-zu-wolke", "Referenz Z01: Wolke zu Wolke", "z01", ("cc",), 0, "", D),
    ("blitze/03-referenz-bodenblitz", "Referenz Z01: Bodenblitz mit geliefertem Typ, neu mit dezentem Schein auf dem Boden", "z01", ("cg",), 0, "", D),
    ("blitze/04-atmosphaerisch-in-der-wolke", "Atmosphärischer Blitz in der Wolke bei mäßiger Aktivität, im Bild als Illustration benannt", "z04", ("ic",), 0, "", D),
    ("blitze/05-atmosphaerisch-leuchten", "Atmosphärisches Aufleuchten ohne Kanal", "z04", ("diffuse",), 9, "", D),
    ("blitze/06-atmosphaerisch-wolke-zu-wolke", "Atmosphärischer Blitz zwischen zwei Gewitterwolken bei hoher Aktivität", "z03", ("cc",), 0, "", D),
    ("blitze/07-aktivitaet-stufen", "Fünf Stufen nebeneinander: links keine, rechts sehr hohe Aktivität", "z02", ("ic",), 0, "", D),
    ("blitze/08-erdblitz-ereignis", "Erdblitz zu einem gelieferten Ereignis mit Typ „Wolke zum Boden“", "z05", ("cg",), 0, EVENT([7.95, 53.12], "cg"), D),
    ("blitze/09-erdblitz-unbekannter-typ", "Ereignis ohne Typ: eingeschalteter Erdblitz als Illustration, der Typ bleibt unbekannt", "z06", ("cg",), 0, EVENT([7.42, 53.10]), D),
    ("blitze/10-alles-zusammen", "Alles zusammen: Atmosphäre, Ereignisse, Cluster, Regen, Gelände und Wasser", "z07", ("ic",), 0, "", D),
    ("blitze/11-licht-auf-wasser", "Ereignis über der Jade: Schein und Lichtbahn auf dem Wasser", "z06", ("cg",), 0, EVENT([8.18, 53.62]) + "pmeLab.map.setCamera({center:[8.2,53.62],zoom:8.6,pitch:66,bearing:-20},{animate:false});", D),
    ("geraete/01-handy", "Handy: alle Effekte", "z10", ("ic",), 0, "", P),
    ("geraete/02-handy-schalter", "Handy: neue Schalter für Atmosphäre und Ereignisse", "z10", None, 0, "document.querySelector('#fxOpen').click();", P),
]
SHOT = "([c,phase])=>new Promise(r=>{const m=pmeLab.map.map;if(c){m.jumpTo(c);m.fire('movestart')}if(phase!==null)pmeLab.map.updateLayer('lightning',{options:{effectPhase:phase}});m.once('render',()=>r(m.getCanvas().toDataURL('image/jpeg',0.94)));m.triggerRepaint()})"
shot = lambda pg, c=None, phase=None: Image.open(io.BytesIO(base64.b64decode(pg.evaluate(SHOT, [c, phase]).split(",")[1]))).convert("RGB")
CAM = "(()=>{const m=pmeLab.map.map,c=m.getCenter();return {center:[c.lng,c.lat],zoom:m.getZoom(),pitch:m.getPitch(),bearing:m.getBearing()}})()"
def film(name, text, scenario, size, frames, fps=25):
    f = OUT / f"{name}.mp4"; f.parent.mkdir(parents=True, exist_ok=True); p = None
    for im in frames:
        if p is None: w, h = im.width // 2 * 2, im.height // 2 * 2; p = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-r", str(fps), "-i", "-", "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(f)], stdin=subprocess.PIPE)
        im = im.crop((0, 0, w, h)); d = ImageDraw.Draw(im); d.rectangle((0, h - 26, w, h), fill="#07121f"); d.text((10, h - 21), MARK, font=font(13), fill="#ffb4bd"); p.stdin.write(im.tobytes())
    p.stdin.close(); p.wait(); note(name, text, scenario, size)

with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    if not args.videos:
        for name, text, sc, kinds, after, js, size in STILLS:
            if not want(name): continue
            pg = lab(b, url, f"scenario={sc}&flash=9999&quality=high", size, js); save(still(pg, find(pg, kinds, after) if kinds else None), name); note(name, text, sc.upper(), size); pg.close()
        if want("vergleich/01"):
            cells = []
            for t, iso in (("Tag", "2026-01-15T12:00:00Z"), ("Abendlicht", "2026-01-15T15:30:00Z"), ("Nacht", "2026-01-15T22:00:00Z")):
                for label, kinds in (("Erdblitz", ("cg",)), ("Atmosphäre", ("cc", "ic"))):
                    pg = lab(b, url, "scenario=z08&flash=9999&quality=medium", (900, 540, 1), f"{FULL}pmeLab.timeline.seekTime(Date.parse('{iso}'));"); cells.append((f"{t} · {label}", still(pg, find(pg, kinds)))); pg.close()
            save(titled(cells, 2), "vergleich/01-tag-abend-nacht"); note("vergleich/01-tag-abend-nacht", "Dieselben Blitze bei Tag, im Abendlicht und bei Nacht", "Z08", (900, 540, 1))
        if want("vergleich/02"):  # Bewegtbild 0.9.0 gegen 0.9.1 gegen Standbild
            for tag, sc, box in (("regenzelle", "x11", (0.0, 0.03, 1.0, 0.45)), ("gewitterturm", "x20", (0.1, 0.0, 0.95, 0.42))):
                cells = []
                for label, base, moving in (("0.9.0 in Bewegung", before, True), ("0.9.1 in Bewegung", url, True), ("zum Vergleich: ruhendes Bild", url, False)):
                    pg = lab(b, base, f"scenario={sc}&quality=medium", (420, 700, 2), FULL + "for(const l of pmeLab.map.listLayers())if(l.type!=='clouds')pmeLab.map.setLayerVisible(l.id,false);"); c = pg.evaluate(CAM); im = None
                    if moving:
                        for i in range(9): im = shot(pg, {**c, "bearing": c["bearing"] + 0.6 * i})
                    else: pg.evaluate("c=>{pmeLab.map.map.jumpTo(c)}", {**c, "bearing": c["bearing"] + 4.8}); pg.wait_for_timeout(500); pg.wait_for_function(CALM, timeout=120000); im = shot(pg)
                    w, h = im.size; cells.append((label, im.crop((int(box[0] * w), int(box[1] * h), int(box[2] * w), int(box[3] * h))))); pg.close()
                n = f"vergleich/02-bewegung-{tag}"; o = titled(cells, 3); ImageDraw.Draw(o).text((14, o.height - 26), MARK, font=font(16), fill="#ffb4bd", stroke_width=2, stroke_fill="#07121f"); save(o, n); note(n, "Wolke während einer Drehung: 0.9.0, 0.9.1 und das ruhende Bild, Handyauflösung", sc.upper(), (420, 700, 2))
    else:
        ease = lambda t: t * t * (3 - 2 * t)
        if want("filme/01"):
            def pair():
                pages = [lab(b, base, "scenario=x11&quality=medium", (480, 640, 1.5), FULL) for base in (before, url)]; c = pages[0].evaluate(CAM)
                for i in range(200):
                    t = i / 200; k = {"center": [c["center"][0] + 0.25 * ease(min(1, max(0, t * 4 - 1))), c["center"][1]], "zoom": c["zoom"] + 0.6 * ease(min(1, max(0, t * 4 - 2))), "bearing": c["bearing"] + 30 * ease(min(1, t * 4)), "pitch": c["pitch"] - 16 * ease(min(1, max(0, t * 4 - 3)))}
                    yield titled([(f"{n} in Bewegung", shot(pg, k)) for n, pg in zip(("0.9.0", "0.9.1"), pages)], 2)
            film("filme/01-kamerafahrt-vorher-nachher", "Drehen, Schieben, Zoomen und Neigen: links 0.9.0, rechts 0.9.1", "X11", (480, 640, 1.5), pair())
        def run(sc, seconds, size, js="", orbit=0.0, fps=25, start=0.0):
            pg = lab(b, url, f"scenario={sc}&flash=9999&quality=medium", size, FULL + js); c = pg.evaluate(CAM)
            for i in range(int(seconds * fps)): t = i / fps; yield shot(pg, {**c, "bearing": c["bearing"] + orbit * (t / seconds - 0.5)} if orbit else None, start + t)
            pg.close()
        W = (1280, 720, 1)
        for name, text, sc, frames in [
            ("filme/02-atmosphaere-hoch", "Hohe Aktivität bei langsamer Kamerafahrt: Blitze in und zwischen den Wolken", "Z03", lambda: run("z03", 16, W, orbit=26)),
            ("filme/03-aktivitaetsstufen", "Fünf Aktivitätsstufen nebeneinander, links keine, rechts sehr hohe", "Z02", lambda: run("z02", 16, W)),
            ("filme/04-erdblitze-unbekannter-typ", "Ereignisse ohne Blitztyp mit eingeschaltetem Erdblitz als Illustration", "Z06", lambda: run("z08", 9, W, "pmeLab.timeline.seekTime(Date.parse('2026-01-15T21:00:00Z'));pmeLab.map.updateLayer('lightning',{options:{atmosphere:false}});")),
            ("filme/05-alles-zusammen", "Alle Effekte zusammen über Küste, Regen und Clustern", "Z07", lambda: run("z07", 16, W, orbit=18)),
        ]:
            if want(name): film(name, text, sc, W, frames())
    b.close()
