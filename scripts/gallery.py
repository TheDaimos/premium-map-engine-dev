#!/usr/bin/env python3
"""Erzeugt docs/bilder/<Version>/ aus dem aktuellen Labor. Nur selbst gerenderte, simulierte Ansichten.
Aufruf: python3 scripts/gallery.py [--before ORDNER_MIT_0.5.0] [--only TEXT] [--videos]"""
import argparse, functools, http.server, io, json, pathlib, re, subprocess, sys, tempfile, threading
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "tests/browser"))
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright
from common import ARGS, Quiet, ROOT, open_lab, serve

ap = argparse.ArgumentParser()
ap.add_argument("--before", help="Arbeitskopie der Version 0.6.0-dev"); ap.add_argument("--only"); ap.add_argument("--videos", action="store_true")
args = ap.parse_args()
VERSION = re.search(r"'([^']+)'", (ROOT / "src/version.js").read_text()).group(1)
OUT = ROOT / "docs/bilder" / VERSION  # je Version ein Ordner, ältere bleiben liegen
OUT.mkdir(parents=True, exist_ok=True)
D, W, P, L, T = (1920, 1080, 1), (1440, 860, 1), (390, 844, 2), (844, 390, 2), (820, 1180, 1.5)
mode = lambda m: f"pmeLab.state.mode='{m}';pmeLab.applyTime();"
cam = lambda **k: f"pmeLab.map.setCamera({json.dumps(k)},{{animate:false}});"
QUALITY = {"eco": "Eco", "low": "Sparsam", "medium": "Mittel", "high": "Hoch", "ultra": "Ultra"}
MODES = {"cluster": "Cluster", "single": "Einzelblitze", "combined": "Kombiniert", "atmosphere": "Atmosphäre"}
view = lambda v: f"pmeLab.setView('{v}');"
full = "document.body.classList.add('full');"
H = "&theme=horizont&quality=high"
# (Datei, Beschreibung, Abfrage, JavaScript, Größe)
SHOTS = [
    ("atmosphaere/01-hauptszene", "Hauptszene: Cumulonimbus mit Amboss, Nebenzellen, angehobene Cluster", "scenario=w01" + H, "", D),
    ("atmosphaere/02-hauptszene-ohne-leisten", "Hauptszene, Karte ohne Bedienleisten", "scenario=w01" + H, full, D),
    ("atmosphaere/03-nah", "Blumenkohl-Struktur, Selbstschatten und Fallstreifen aus der Nähe", "scenario=w01" + H, full + "pmeLab.map.setLayerVisible('lightning',false);" + cam(center=[8.35, 53.62], zoom=8.5, pitch=72, bearing=-18), D),
    ("atmosphaere/04-mehrzellig", "Mehrzelliger Komplex in Gewitterlicht", "scenario=w05" + H, "", D),
    ("atmosphaere/05-platin", "Hauptszene auf Platin bei Tag", "scenario=w03&theme=platin&quality=high", "", D),
    ("atmosphaere/06-front", "Gewitterfront (Szenario P aus 0.6)", "scenario=front" + H, "", W),
    ("atmosphaere/07-nachtblitz", "Nacht: örtliches Aufleuchten an einem gelieferten Ereignis", "scenario=w04&flash=0.05" + H, "", D),
    ("atmosphaere/08-nacht-ruhe", "Dieselbe Ansicht zwischen zwei Impulsen", "scenario=w04" + H, "", W),
    ("atmosphaere/09-bildausschnitt-zielbild", "Hauptszene im engen Ausschnitt des Zielbilds, ohne Cluster", "scenario=w01" + H, full + "pmeLab.map.setLayerVisible('lightning',false);" + cam(center=[8.55, 54.0], zoom=8.05, pitch=75), D),
    ("synoptik/01-tief-nacht", "Tiefdrucksystem: Isobaren, vier Fronten, Windfiedern, Niederschlag", "scenario=w08&theme=horizont", cam(zoom=4.1, center=[8, 54]), D),
    ("synoptik/02-tief-platin", "Dieselbe Lage auf Platin", "scenario=w08&theme=platin", cam(zoom=4.1, center=[8, 54]), D),
    ("synoptik/03-temperatur", "Temperaturfeld aus Flächendaten", "scenario=w08&theme=platin", "document.querySelector('#temperature').click();", W),
    ("synoptik/04-fronttypen", "Fronttypen; unten ohne gelieferte Zugseite: neutrale Linie", "scenario=w09&theme=platin", "", W),
    ("synoptik/05-fronten-geneigt", "Fronttypen gedreht und geneigt", "scenario=w09&theme=horizont", cam(bearing=130, pitch=50), W),
    ("synoptik/06-prognose", "Prognose mit sichtbarem Modelllauf und Windpfeilen", "scenario=w12&theme=horizont", "pmeLab.bar.setOpen(false);", W),
    ("synoptik/07-luecke", "Fehlende Analyse bleibt eine Lücke", "scenario=w08&theme=horizont", "pmeLab.timeline.seekTime(Date.parse('2026-01-15T00:00:00Z'));", W),
    ("synoptik/08-nur-stationsdruck", "Einzelne Druckmesswerte: keine Isobaren", "scenario=w10&theme=platin", "", W),
    ("zeitreise/01-zeitleiste", "Zeitreise mit Vorschaubildern, Zugbahn und Datenlücke", "scenario=w11&theme=horizont&quality=high", "", D),
    ("zeitreise/02-rueckblick", "Rückblick −4 h", "scenario=w11" + H, "pmeLab.timeline.seekTime(Date.parse('2026-01-15T08:00:00Z'));", W),
    ("zeitreise/03-luecke", "Radarlücke: kein Raster, deutlicher Hinweis", "scenario=w11" + H, "pmeLab.timeline.seekTime(Date.parse('2026-01-15T09:20:00Z'));", W),
    ("zeitreise/04-zugbahnen", "Beobachtet, Prognose mit Unsicherheit, Bahn mit Messlücke", "scenario=w13&theme=horizont", "", W),
    ("niederschlag/01-interpoliert", "Radaransicht, interpoliert", "scenario=w07&theme=platin", "", W),
    ("niederschlag/02-kacheln-luecke", "Zwei Kacheln ohne Naht, Bereich ohne Messung schraffiert", "scenario=w06&theme=platin", "", W),
    ("niederschlag/03-keine-daten", "Keine Messung: weder „trocken“ noch „keine Gefahr“", "scenario=w16&theme=platin", "", W),
    ("ansichten/01-classic", "Ansichtsfamilie: Classic", "scenario=w18&theme=horizont", "", W),
    ("ansichten/02-storm3d", "Ansichtsfamilie: Storm 3D", "scenario=w18" + H, view("storm3d"), W),
    ("ansichten/03-radar", "Ansichtsfamilie: Radar", "scenario=w18&theme=horizont", view("radar"), W),
    ("ansichten/04-synoptik", "Ansichtsfamilie: Synoptik", "scenario=w18&theme=horizont", view("synoptic"), W),
    ("ansichten/05-gefahrenlage", "Ansichtsfamilie: Gefahrenlage", "scenario=w18" + H, view("hazard"), W),
    ("gefahren/01-kueste-nacht", "Küste und Sturmflut bei Nacht, Abschnitte mit amtlicher Grundlage", "scenario=w14&flash=0.05" + H, "", D),
    ("gefahren/02-alles", "Alle Ebenen zugleich", "scenario=w15" + H, "", D),
    ("gefahren/03-winter", "Schnee, Glätte, Blitzeis (Szenario Q)", "scenario=winterMix&theme=platin", "", W),
    ("gefahren/04-gefahrenblitze", "Aktuelle Gefahr bleibt einzeln und rot (Szenario M)", "scenario=danger", "", W),
    ("gefahren/05-wasser", "Nordsee, Ostsee, Weser, Elbe (Szenario R)", "scenario=water&theme=platin", "", W),
    ("geraete/01-handy-storm3d", "Handy hoch: Storm 3D", "scenario=w01" + H, "", P),
    ("geraete/02-handy-synoptik", "Handy hoch: Synoptik", "scenario=w08&theme=horizont", "", P),
    ("geraete/03-handy-radar", "Handy hoch: Radar", "scenario=w07&theme=horizont", "", P),
    ("geraete/04-handy-gefahren", "Handy hoch: Gefahrenlage", "scenario=w14" + H, "", P),
    ("geraete/05-handy-classic", "Handy hoch: Classic", "scenario=w18&theme=horizont", "", P),
    ("geraete/06-handy-zeit", "Handy hoch: Zeitleiste aufgeklappt", "scenario=w11&theme=horizont", "pmeLab.setView('time');", P),
    ("geraete/07-handy-quer", "Handy quer: Storm 3D", "scenario=w01" + H, "", L),
    ("geraete/08-tablet-hoch", "Tablet hoch: Gefahrenlage", "scenario=w15" + H, "", T),
    ("geraete/09-tablet-quer", "Tablet quer: Synoptik", "scenario=w08&theme=platin", "", (1180, 820, 1.5)),
    ("geraete/10-details-4x", "Cluster und Zahlen bei 4-facher Pixeldichte (Ausschnitt)", "scenario=europe", "document.head.insertAdjacentHTML('beforeend','<style>header,#timeline,#dock,#tools,#legend{display:none!important}</style>');" + cam(center=[14.6, 41.6], zoom=4.6), (420, 330, 4)),
    ("geraete/11-ersatzkarte", "Ersatzkarte ohne WebGL: Fachdaten bleiben sichtbar", "scenario=w14&nogl=1&theme=horizont", "", W),
    *[(f"stile/{i + 1:02d}-{t}", f"Kartenstil {n}", f"scenario=w03&theme={t}&quality=medium", cam(zoom=7.05, center=[8.45, 53.75]), (1000, 640, 1)) for i, (t, n) in enumerate([("platin", "Platin"), ("bronze", "Bronze"), ("graphit", "Graphit"), ("mitternacht", "Mitternachtsblau"), ("meteo-light", "Meteo Light"), ("meteo-dark", "Meteo Dark"), ("aurora-dark", "Aurora Dark"), ("aurora-light", "Aurora Light"), ("aurora-color", "Aurora Color"), ("horizont", "Horizont")])],
]
CLOUDS = [("cumulus", "Cumulus"), ("broken", "Aufgelockert"), ("storm", "Cumulonimbus"), ("showers", "Schauerkomplex"), ("front", "Front"), ("nimbostratus", "Nimbostratus"), ("stratus", "Stratus"), ("stratocumulus", "Stratocumulus"), ("altocumulus", "Altocumulus"), ("veil", "Cirrus")]
LIGHTS = [("day", "Tag"), ("golden", "Goldenes Licht"), ("dusk", "Dämmerung"), ("night", "Nacht"), ("storm", "Gewitter"), ("overcast", "Bedeckt")]
BEFORE = [("gewitter", "storm", "", {}), ("front", "front", "", {}), ("nacht", "night", "&flash=0.05", {}), ("mehrere-zellen", "crossing", "", {"pitch": 52, "bearing": -14, "zoom": 6.5}), ("draufsicht", "storm", "", {"pitch": 0, "bearing": 0}), ("classic-cluster", "europe", "", {})]
font = lambda s: ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", s)
SETTLED = "() => { if (pmeLab.map.fallback) return true; const d = pmeLab.map.getDiagnostics().layers.clouds; return !d || !pmeLab.map.listLayers().find(l => l.type === 'clouds')?.visible || !d.areas && d.pending === 0 || (d.pending === 0 && d.refined >= d.refineTarget); }"

def save(img, name, limit=2200):
    path = OUT / f"{name}.jpg"
    path.parent.mkdir(parents=True, exist_ok=True)
    img = img.convert("RGB")
    img.thumbnail((limit, limit))
    img.save(path, quality=86, optimize=True)

def grab(browser, url, query, js, size, wait=None):
    w, h, dpr = size
    page, errors = open_lab(browser, url, f"still=1&{query}" + ("" if "document.querySelector('#toggle')" in js else "&embed=1"), viewport={"width": w, "height": h}, device_scale_factor=dpr)
    if "embed" not in query and "document.querySelector('#toggle').click()" in js and w > 820:
        js = js.replace("document.querySelector('#toggle').click();", "")
    if js:
        page.evaluate(f"() => {{ {js} }}")
    page.wait_for_timeout(1800)
    page.wait_for_function(SETTLED, timeout=180000)
    if 'scenario=w11' in query: page.wait_for_function("document.querySelectorAll('.pme-time-thumbs canvas').length >= 5", timeout=120000)
    page.wait_for_timeout(wait or 1200)
    img = Image.open(io.BytesIO(page.screenshot(timeout=120000)))
    info = page.evaluate("(()=>{const s=pmeLab.state,d=pmeLab.map.getDiagnostics().layers;return {scenario:document.querySelector('#scenario').selectedOptions[0].textContent,theme:pmeLab.map.themeId,view:s.view,mode:d.lightning?(s.viewOptions.lightning?.mode??s.mode):null,level:d.clouds?.marches?d.clouds.level:null}})()") if "BEFORE" not in js else {}
    if errors:
        print("  Meldungen:", errors[:2])
    page.close()
    return img, info

def montage(cells, columns, title_height=34):
    w, h = cells[0][1].size
    rows = (len(cells) + columns - 1) // columns
    out = Image.new("RGB", (w * columns, (h + title_height) * rows), "#07121f")
    d = ImageDraw.Draw(out)
    for i, (label, img) in enumerate(cells):
        x, y = i % columns * w, i // columns * (h + title_height)
        d.text((x + 12, y + 7), label, font=font(17), fill="#d9b76a")
        out.paste(img, (x, y + title_height))
    return out

index = OUT / "index.json"
meta = json.loads(index.read_text()) if index.exists() else {}
srv, url = serve()
wanted = lambda n: not args.only or args.only in n
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    def note(name, text, info, size):
        meta[name] = {"text": text, "version": VERSION, "scenario": info.get("scenario"), "theme": info.get("theme"), "quality": QUALITY.get(info.get("level")), "mode": MODES.get(info.get("mode")), "size": f"{size[0]}×{size[1]}", "dpr": size[2]}
        index.write_text(json.dumps(dict(sorted(meta.items())), ensure_ascii=False, indent=1))
        print(name, flush=True)
    for name, text, query, js, size in SHOTS:
        if not wanted(name): continue
        img, info = grab(b, url, query, js, size)
        save(img, name); note(name, text, info, size)
    small = (640, 440, 1)
    hide = "document.head.insertAdjacentHTML('beforeend','<style>header,#timeline,#dock,#tools,#legend{display:none!important}</style>');"
    clean = "document.head.insertAdjacentHTML('beforeend','<style>.pme-marker,.maplibregl-control-container{display:none!important}</style>');pmeLab.map.setLayerVisible('precip',false);"
    one = lambda style, light, **k: ("scenario=w03&theme=horizont&quality=high", hide + clean + f"pmeLab.map.updateLayer('clouds',{{data:{{areas:[{{id:'gleich',center:[8.3,53.4],radiusKm:72,density:1,style:'{style}'}}]}}}});pmeLab.map.setLighting('{light}');" + cam(**{"center": [8.3, 53.55], "zoom": 7.3, "pitch": 66, "bearing": 0, **k}))
    for name, text, items, make in [
        ("vergleich/01-profile", "Zehn Wolkenprofile, gleiche Kennung, Kamera und Licht", CLOUDS, lambda k: one(k, "day", pitch=58, zoom=7.0)),
        ("vergleich/02-licht", "Sechs Lichtstimmungen derselben Zelle", LIGHTS, lambda k: one("storm", k)),
        ("vergleich/03-neigung", "Dieselbe Zelle bei 0°, 30°, 55° und 70°", [(0, "0° (Ansicht Storm 3D)"), (30, "30°"), (55, "55°"), (70, "70°")], lambda k: one("storm", "golden", pitch=k, zoom=6.9, center=[8.3, 53.4])),
        ("vergleich/04-himmelsrichtungen", "Dieselbe Zelle aus vier Richtungen", [(0, "Blick nach Norden"), (90, "Osten"), (180, "Süden"), (270, "Westen")], lambda k: one("storm", "golden", bearing=k, center=[8.3, 53.4], zoom=7.0)),
        ("vergleich/05-niederschlag", "Präzise, Weich, Interpoliert: ein Raster, ein Ausschnitt", [("precise", "Präzise"), ("soft", "Weich"), ("smooth", "Interpoliert")], lambda k: ("scenario=w07&theme=platin", hide + f"document.querySelector('#precipModes [data-mode={k}]').click();")),
        ("vergleich/06-vorhang", "Niederschlagsvorhang bei 25°, 50° und 74°", [(25, "25°"), (50, "50°"), (74, "74°")], lambda k: ("scenario=w03&theme=horizont&quality=high", hide + cam(pitch=k, zoom=7.7))),
        ("vergleich/07-qualitaet", "Qualitätsstufen: nur die Wolke ändert sich", list(QUALITY.items()), lambda k: (f"scenario=w01&theme=horizont&quality={k}", hide)),
    ]:
        if not wanted(name): continue
        cells, last = [], {}
        for key, label in items:
            q, js = make(key)
            img, last = grab(b, url, q, js, small, 6500 if "quality" in q else 2600)
            cells.append((label, img))
        save(montage(cells, 4 if len(cells) > 8 else 2 if len(cells) in (2, 4) else 3), name)
        if name.endswith("qualitaet"): last["level"] = None
        note(name, text, last, small)
    if args.before:
        old = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=args.before))
        threading.Thread(target=old.serve_forever, daemon=True).start()
        for i, (name, sc, extra, view) in enumerate(BEFORE):
            full = f"vergleich/{i + 10}-vorher-nachher-{name}"
            if not wanted(full): continue
            cells = []
            for label, base in (("0.6.0-dev (vorher)", f"http://127.0.0.1:{old.server_port}/lab/"), (f"{VERSION} (nachher)", url)):
                page = b.new_page(viewport={"width": 1240, "height": 760})
                page.goto(f"{base}?scenario={sc}{extra}&still=1&quality=high&embed=1"); page.wait_for_selector("body[data-ready]", timeout=90000)
                if view: page.evaluate(f"pmeLab.map.setCamera({json.dumps(view)},{{animate:false}})")
                page.wait_for_timeout(9000)
                if "nachher" in label: page.wait_for_function(SETTLED, timeout=120000)
                cells.append((label, Image.open(io.BytesIO(page.screenshot(timeout=120000))))); page.close()
            save(montage(cells, 2), full, 2480); note(full, f"0.6.0-dev und {VERSION}, gleiches Szenario und gleiche Kamera: {name}", {"scenario": sc, "theme": "mitternacht"}, (1240, 760, 1))
        old.shutdown()
    if args.videos:
        def film(name, text, query, size, frames, step, fps, setup="", settle=60):
            page, _ = open_lab(b, url, f"still=1&embed=1&{query}", viewport={"width": size[0], "height": size[1]})
            page.evaluate(f"() => {{ {hide} {setup} }}"); page.wait_for_timeout(5000)
            out = OUT / f"{name}.mp4"; out.parent.mkdir(parents=True, exist_ok=True)
            enc = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", str(fps), "-c:v", "mjpeg", "-i", "-", "-c:v", "libx264", "-crf", "23", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(out)], stdin=subprocess.PIPE)
            for i in range(frames):
                page.evaluate(f"(()=>{{{step(i)}}})()"); page.evaluate("new Promise(r=>{const m=pmeLab.map.map;m.once('render',()=>requestAnimationFrame(r));m.triggerRepaint()})")
                page.wait_for_timeout(settle); enc.stdin.write(page.screenshot(type="jpeg", quality=90, timeout=120000))
            enc.stdin.close(); enc.wait(); page.close()
            note(name, text, {"scenario": query}, (*size, 1))
        F = (960, 600); m = "scenario=w01&theme=horizont&quality=low"
        film("filme/01-kamerafahrt", "Film: Kamerafahrt um die Hauptszene (Drehen, Neigen, Zoomen)", m, F, 150, lambda i: f"pmeLab.map.map.jumpTo({{bearing:{-40 + i * 0.55:.2f},pitch:{60 + 14 * i / 150:.2f},zoom:{7.15 + 0.35 * i / 150:.3f}}})", 15, mode("atmosphere"))
        film("filme/02-tageslauf", "Film: Tageslauf – Sonnenstand wandert, danach Nacht", "scenario=w03&theme=horizont&quality=low", F, 72, lambda i: (f"pmeLab.map.setLighting('{'golden' if i < 12 or i > 46 else 'day'}',{{altitudeDeg:{max(6, 52 * __import__('math').sin(3.1416 * (i + 4) / 66)):.1f},azimuthDeg:{95 + i * 2.9:.1f}}})" if i < 58 else f"pmeLab.map.setLighting('{'dusk' if i < 64 else 'night'}')"), 10)
        film("filme/03-nachtblitz", "Film: örtliches Aufleuchten bei gelieferten Ereignissen", "scenario=w04&theme=horizont&quality=low&flash=1", F, 110, lambda i: f"pmeLab.map.updateLayer('lightning',{{options:{{effectPhase:{i / 20 + 1.6:.3f}}}}})", 20)
        film("filme/04-zeitreise", "Film: Zeitreise vor und zurück, mit Datenlücke", "scenario=w11&theme=horizont&quality=low", (1100, 720), 100, lambda i: f"pmeLab.timeline.seek({(i // 2) if i < 50 else (99 - i) // 2})", 6, "document.head.insertAdjacentHTML('beforeend','<style>#timeline{display:block!important}.pme-time-thumbs{display:none!important}</style>');")
        film("filme/05-radarmodi", "Film: Präzise, Weich, Interpoliert im Wechsel", "scenario=w07&theme=platin", F, 36, lambda i: f"document.querySelector('#precipModes [data-mode={['precise', 'soft', 'smooth'][(i // 12) % 3]}]').click()", 6, "document.head.insertAdjacentHTML('beforeend','<style>#dock{display:flex!important}</style>');")
        film("filme/06-ansichten", "Film: sechs Ansichten auf einer Karte", "scenario=w18&theme=horizont&quality=low", (1100, 720), 60, lambda i: (f"pmeLab.setView('{['classic', 'storm3d', 'radar', 'hazard', 'synoptic', 'classic'][i // 10]}')" if i % 10 == 0 else "0"), 5, "document.head.insertAdjacentHTML('beforeend','<style>header{display:flex!important}</style>');")
        film("filme/07-synoptik", "Film: Tief zieht durch, Analyse und Prognose", "scenario=w08&theme=horizont", (1100, 720), 50, lambda i: f"pmeLab.timeline.seek({i // 2})", 6, "document.head.insertAdjacentHTML('beforeend','<style>#timeline{display:block!important}</style>');")
        # Wechsel Desktop/Handy: dieselbe Seite, das Fenster wird schmaler; auf festem Grund aufgenommen.
        page, _ = open_lab(b, url, "still=1&embed=1&scenario=w18&theme=horizont&quality=low", viewport={"width": 1280, "height": 760}); page.wait_for_timeout(5000)
        out = OUT / "filme/08-desktop-handy.mp4"
        enc = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", "6", "-c:v", "mjpeg", "-i", "-", "-c:v", "libx264", "-crf", "23", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(out)], stdin=subprocess.PIPE)
        for i in range(44):
            k = min(1, max(0, (i - 8) / 22)); w = round((1280 + (390 - 1280) * k) / 2) * 2
            page.set_viewport_size({"width": w, "height": 760}); page.wait_for_timeout(260)
            stage = Image.new("RGB", (1280, 760), "#02060b"); stage.paste(Image.open(io.BytesIO(page.screenshot(timeout=120000))), ((1280 - w) // 2, 0)); buf = io.BytesIO(); stage.save(buf, "JPEG", quality=90); enc.stdin.write(buf.getvalue())
        enc.stdin.close(); enc.wait(); page.close(); note("filme/08-desktop-handy", "Film: Wechsel vom Desktop zum Handyformat", {"scenario": "w18"}, (1280, 760, 1))
    b.close()
srv.shutdown()
print(len(meta), "Einträge")
