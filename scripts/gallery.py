#!/usr/bin/env python3
"""Erzeugt docs/bilder/<Version>/ aus dem aktuellen Labor. Nur selbst gerenderte, simulierte Ansichten.
Aufruf: python3 scripts/gallery.py [--before ORDNER_MIT_0.5.0] [--only TEXT] [--videos]"""
import argparse, functools, http.server, io, json, pathlib, re, subprocess, sys, tempfile, threading
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "tests/browser"))
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright
from common import ARGS, Quiet, ROOT, open_lab, serve

ap = argparse.ArgumentParser()
ap.add_argument("--before"); ap.add_argument("--only"); ap.add_argument("--videos", action="store_true")
args = ap.parse_args()
VERSION = re.search(r"'([^']+)'", (ROOT / "src/version.js").read_text()).group(1)
OUT = ROOT / "docs/bilder" / VERSION  # je Version ein Ordner, ältere bleiben liegen
OUT.mkdir(parents=True, exist_ok=True)
D, W, P, L, T = (1440, 900, 1), (1200, 760, 1), (390, 844, 2), (844, 390, 2), (820, 1180, 1.5)
mode = lambda m: f"pmeLab.state.mode='{m}';pmeLab.applyTime();"
cam = lambda **k: f"pmeLab.map.setCamera({json.dumps(k)},{{animate:false}});"
QUALITY = {"eco": "Eco", "low": "Sparsam", "medium": "Mittel", "high": "Hoch", "ultra": "Ultra"}
MODES = {"cluster": "Cluster", "single": "Einzelblitze", "combined": "Kombiniert", "atmosphere": "Atmosphäre"}
# (Datei, Beschreibung, Abfrage, JavaScript, Größe)
SHOTS = [
    ("lightning-clusters/01-klassisch-mitternacht", "Klassische Premium-Cluster, Europa, Mitternachtsblau", "scenario=europe", "", W),
    ("lightning-clusters/02-platin", "Cluster auf Platin: dunkler Kern, Kontaktschatten", "scenario=europe&theme=platin", "", W),
    ("lightning-clusters/03-aurora-dark", "Cluster auf Aurora Dark", "scenario=europe&theme=aurora-dark", "", W),
    ("lightning-clusters/04-bronze", "Cluster auf Bronze", "scenario=europe&theme=bronze", "", W),
    ("lightning-clusters/05-weltweit", "Weltweite Cluster, rund 13.000 Blitze", "scenario=volume", "", D),
    ("lightning-clusters/06-lokal", "Lokale Gewittercluster mit drei Radien", "scenario=storm", mode("cluster") + cam(pitch=0, bearing=0, zoom=7.2), W),
    ("lightning-clusters/07-extreme-aktivitaet", "Extreme örtliche Aktivität (violett)", "scenario=extreme", "", W),
    ("lightning-clusters/08-gefahrenblitze", "Aktuelle Blitze im Gefahrenradius bleiben einzeln und rot", "scenario=danger", "", W),
    ("lightning-clusters/09-gefahrenblitze-hell", "Gefahrenblitze auf Meteo Light", "scenario=danger&theme=meteo-light", "", W),
    ("lightning-clusters/10-auswahl", "Ausgewählter Cluster mit Navigation", "scenario=europe", "pmeLab.map.selectCluster(pmeLab.map.getClusters().sort((a,b)=>b.count-a.count)[1].id);document.querySelector('#clusterText').textContent='2 von 24';", W),
    ("lightning-clusters/11-detail-4x", "Cluster bei 4-facher Pixeldichte (Ausschnitt)", "scenario=europe", "document.head.insertAdjacentHTML('beforeend','<style>header,#timeline,#dock,#tools,#legend{display:none!important}</style>');" + cam(center=[14.6, 41.6], zoom=4.6), (420, 330, 4)),
    ("lightning-individual/01-einzelblitze", "Einzelblitz-Ansicht: Zeitfarben und violetter Dichtehinweis", "scenario=europe", mode("single"), W),
    ("lightning-individual/02-einzelblitze-nah", "Einzelblitze nah, extreme Dichte", "scenario=extreme", mode("single"), W),
    ("lightning-individual/03-einzelblitze-hell", "Einzelblitze auf Platin", "scenario=europe&theme=platin", mode("single"), W),
    ("atmospheric/01-kombiniert", "Cluster, Wolken, Niederschlag und Warnung gemeinsam", "scenario=storm&quality=high&flash=0.05", "", D),
    ("atmospheric/02-gewitter-3d", "Cumulonimbus mit Amboss, flacher Blick", "scenario=front&quality=high", mode("atmosphere") + cam(center=[7.75, 53.0], zoom=8, pitch=68, bearing=-65), D),
    ("atmospheric/03-gewitter-nah", "Gewitterwolke in Nahansicht", "scenario=storm&quality=high", mode("atmosphere") + cam(center=[7.75, 53.1], zoom=8.3, pitch=60, bearing=-40), W),
    ("atmospheric/04-gewitter-draufsicht", "Draufsicht: Wolken zurückgenommen, Radar lesbar", "scenario=storm&quality=high", cam(pitch=0, bearing=0, zoom=7.3), W),
    ("atmospheric/05-platin-3d", "Kombinierte Ansicht auf Platin", "scenario=storm&theme=platin&quality=high", "", W),
    ("atmospheric/06-mehrere-zellen", "Vier Zellen mit eigenen Zugrichtungen", "scenario=crossing&quality=high", cam(pitch=52, bearing=-14, zoom=6.5), W),
    ("night/01-nachtgewitter", "Nachtgewitter, Wolke leuchtet örtlich auf", "scenario=night&quality=high&flash=0.05", "", D),
    ("night/02-nacht-ohne-blitz", "Dieselbe Ansicht zwischen zwei Impulsen", "scenario=night&quality=high", "", D),
    ("night/03-nacht-cluster", "Nachtansicht mit Clustern", "scenario=night&quality=high&flash=0.05", mode("combined") + "pmeLab.state.profile='late';pmeLab.applyTime();", W),
    ("precipitation/01-vorhaenge", "Niederschlagsvorhänge unter der Front, belegt durch das Raster", "scenario=front&quality=high", mode("atmosphere") + cam(center=[7.5, 52.9], zoom=7.9, pitch=66, bearing=-100), D),
    ("precipitation/02-interpoliert", "Niederschlag interpoliert", "scenario=rain", cam(zoom=7.6, center=[7.7, 53.1]), W),
    ("precipitation/03-weich", "Niederschlag weich: Kern unverändert, Saum außen", "scenario=rain", "pmeLab.state.precip='soft';pmeLab.applyTime();" + cam(zoom=7.6, center=[7.7, 53.1]), W),
    ("precipitation/04-praezise", "Niederschlag präzise: Rohraster", "scenario=rain", "pmeLab.state.precip='precise';pmeLab.applyTime();" + cam(zoom=7.6, center=[7.7, 53.1]), W),
    ("precipitation/05-datenluecke", "Keine Abdeckung bleibt schraffiert", "scenario=gaps", "", W),
    ("hydrology/01-sturmflut", "Sturmflut: bestätigte Küstenabschnitte und Pegel", "scenario=surge", "", W),
    ("hydrology/02-hochwasser", "Flusshochwasser: Weser bestätigt, Elbe Prognose", "scenario=flood", "", W),
    ("hydrology/03-nord-ostsee-hell", "Nordsee, Ostsee, Weser und Elbe auf Meteo Light", "scenario=water&theme=meteo-light", "", D),
    ("warnings/01-winter", "Schnee, Glätte, Blitzeis, Nebel und Prognose", "scenario=winterMix", "", D),
    ("warnings/02-mehrere-gefahren", "Komplexe Lage: sechs Informationsarten", "scenario=complex&quality=high", "", D),
    ("warnings/03-muster", "Muster der Gefahrenart dauerhaft eingeblendet", "scenario=winterMix&theme=platin", "pmeLab.state.patterns='always';pmeLab.loadScenario('winterMix');", W),
    ("warnings/04-historie", "Abgelaufene Warnung in der Wiedergabe", "scenario=replay&quality=high", "pmeLab.timeline.seekTime(Date.parse('2026-01-15T11:35:00Z'));", W),
    ("warnings/05-eingeschraenkt", "Eingeschränkte Quellen mit sichtbarem Datenstand", "scenario=missing", "", W),
    ("mobile/01-hoch-cluster", "Handy hoch: Cluster", "scenario=europe", "", P),
    ("mobile/02-hoch-kombiniert", "Handy hoch: kombinierte Ansicht", "scenario=storm&quality=high&flash=0.05", "", P),
    ("mobile/03-hoch-komplex", "Handy hoch: komplexe Lage", "scenario=complex&quality=high", "", P),
    ("mobile/04-hoch-steuerung", "Handy hoch: Steuerung als Blatt", "scenario=danger", "document.querySelector('#toggle').click();", P),
    ("mobile/05-quer", "Handy quer", "scenario=danger", "", L),
    ("mobile/06-quer-nacht", "Handy quer: Nachtgewitter", "scenario=night&quality=high&flash=0.05", "", L),
    ("tablet/01-hoch", "Tablet hoch: Winterlage", "scenario=winterMix", "", T),
    ("tablet/02-gewitter", "Tablet hoch: Gewitter in 3D", "scenario=storm&quality=high", "", T),
    ("desktop/01-labor", "Labor mit Steuerung", "scenario=storm&quality=high", "document.querySelector('#toggle').click();", D),
    ("desktop/02-vollbild", "Vollbild ohne Bedienleisten", "scenario=complex&quality=high&theme=graphit", "document.body.classList.add('full');", (1920, 1080, 1)),
    ("desktop/03-historie", "Wiedergabe über zwei Stunden", "scenario=replay&quality=high", "pmeLab.timeline.seekTime(Date.parse('2026-01-15T11:10:00Z'));", D),
    ("performance/01-anzeige", "Leistungsanzeige (Software-WebGL, nicht repräsentativ)", "scenario=storm&quality=medium", "document.querySelector('#toggle').click();document.querySelector('#perf').open=true;setTimeout(()=>document.querySelector('#panel').scrollTo(0,1e6),1800);", D),
    *[(f"styles/{i + 1:02d}-{t}", f"Kartenstil {n}", f"scenario=danger&theme={t}", mode("cluster") + "pmeLab.map.setCamera({center:[8.7,53.55],zoom:7.1},{animate:false});", (1000, 640, 1)) for i, (t, n) in enumerate([("platin", "Platin"), ("bronze", "Bronze"), ("graphit", "Graphit"), ("mitternacht", "Mitternachtsblau"), ("meteo-light", "Meteo Light"), ("meteo-dark", "Meteo Dark"), ("aurora-dark", "Aurora Dark"), ("aurora-light", "Aurora Light"), ("aurora-color", "Aurora Color")])],
]
CLOUDS = [("cumulus", "Cumulus"), ("storm", "Cumulonimbus"), ("stratus", "Stratus"), ("stratocumulus", "Stratocumulus"), ("nimbostratus", "Nimbostratus"), ("altocumulus", "Altocumulus"), ("veil", "Cirrus"), ("front", "Frontbewölkung")]
LIGHTS = [("day", "Tag"), ("dusk", "Dämmerung"), ("night", "Nacht"), ("storm", "Gewitter"), ("overcast", "Bedeckt")]
BEFORE = [("gewitter", "storm", "&flash=0.05", {}), ("draufsicht", "history", "", {"pitch": 0}), ("mehrere-lagen", "multi", "", {}), ("winter", "winter", "", {})]
font = lambda s: ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", s)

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
    page.wait_for_timeout(wait or (6000 if "quality=high" in query else 2600))
    img = Image.open(io.BytesIO(page.screenshot(timeout=120000)))
    info = page.evaluate("(()=>{const s=pmeLab.state,d=pmeLab.map.getDiagnostics().layers;return {scenario:document.querySelector('#scenario').selectedOptions[0].textContent,theme:pmeLab.map.themeId,mode:d.lightning?s.mode:null,level:d.clouds?.marches?d.clouds.level:null}})()") if "BEFORE" not in js else {}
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
    for name, text, items, make in [
        ("comparison/01-wolkenarten", "Acht Wolkenarten als grafische Profile", CLOUDS, lambda k: (f"scenario=storm&quality=high", hide + mode("atmosphere") + f"pmeLab.state.cloudStyle='{k}';pmeLab.applyTime();pmeLab.map.setLighting('day');pmeLab.map.setLayerVisible('warnings',false);pmeLab.map.setLayerVisible('precip',false);" + cam(center=[8.1, 53.2], zoom=7.2, pitch=62, bearing=-24))),
        ("comparison/02-lichtstimmungen", "Fünf Lichtstimmungen derselben Wolke", LIGHTS, lambda k: ("scenario=storm&quality=high", hide + mode("atmosphere") + f"pmeLab.map.setLighting('{k}');pmeLab.map.setLayerVisible('warnings',false);" + cam(center=[8.1, 53.2], zoom=7.2, pitch=62, bearing=-24))),
        ("comparison/03-niederschlag", "Präzise, weich und interpoliert im selben Ausschnitt", [("precise", "Präzise"), ("soft", "Weich"), ("smooth", "Interpoliert")], lambda k: ("scenario=rain", hide + f"pmeLab.state.precip='{k}';pmeLab.applyTime();" + cam(center=[7.95, 53.25], zoom=8.0))),
        ("comparison/04-modi", "Vier Darstellungsmodi derselben Lage", list(MODES.items()), lambda k: ("scenario=storm&quality=high", hide + mode(k) + cam(zoom=7.1))),
        ("comparison/05-qualitaet", "Qualitätsstufen: nur die Wolke ändert sich, nie die Fachinformation", list(QUALITY.items()), lambda k: (f"scenario=storm&quality={k}", hide + cam(center=[8.0, 53.1], zoom=7.9))),
        ("comparison/06-aufloesungsprofile", "Cluster-Auflösung Classic, Early, Balanced, Late bei gleichem Zoom", [("classic", "Classic"), ("early", "Early"), ("balanced", "Balanced"), ("late", "Late")], lambda k: ("scenario=extreme", hide + f"pmeLab.state.profile='{k}';pmeLab.applyTime();" + cam(zoom=8.6))),
    ]:
        if not wanted(name): continue
        cells, last = [], {}
        for key, label in items:
            q, js = make(key)
            img, last = grab(b, url, q, js, small, 6500 if "quality" in q else 2600)
            cells.append((label, img))
        save(montage(cells, 4 if len(cells) > 6 else 2 if len(cells) in (2, 4) else 3), name)
        if name.endswith("qualitaet"): last["level"] = None
        note(name, text, last, small)
    if args.before:
        old = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=args.before))
        threading.Thread(target=old.serve_forever, daemon=True).start()
        for i, (name, sc, extra, view) in enumerate(BEFORE):
            full = f"comparison/{i + 10}-vorher-nachher-{name}"
            if not wanted(full): continue
            cells = []
            for label, base in (("0.5.0-dev (vorher)", f"http://127.0.0.1:{old.server_port}/lab/"), (f"{VERSION} (nachher)", url)):
                page = b.new_page(viewport={"width": 1240, "height": 760})
                page.goto(f"{base}?scenario={sc}{extra}&still=1&quality=high"); page.wait_for_selector("body[data-ready]", timeout=90000)
                page.evaluate("document.body.classList.add('closed')")
                if view: page.evaluate(f"pmeLab.map.setCamera({json.dumps(view)},{{animate:false}})")
                page.wait_for_timeout(6500)
                cells.append((label, Image.open(io.BytesIO(page.screenshot(timeout=120000))))); page.close()
            save(montage(cells, 2), full, 2480); note(full, f"Vorher/Nachher: {name}", {"scenario": sc, "theme": "mitternacht"}, (1240, 760, 1))
        old.shutdown()
    if args.videos:
        def film(name, text, query, size, frames, step, fps, setup=""):
            page, _ = open_lab(b, url, f"still=1&embed=1&{query}", viewport={"width": size[0], "height": size[1]})
            page.evaluate(f"() => {{ {hide} {setup} }}"); page.wait_for_timeout(5000)
            out = OUT / f"{name}.mp4"; out.parent.mkdir(parents=True, exist_ok=True)
            enc = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", str(fps), "-c:v", "mjpeg", "-i", "-", "-c:v", "libx264", "-crf", "23", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(out)], stdin=subprocess.PIPE)
            for i in range(frames):
                page.evaluate(step(i)); page.evaluate("new Promise(r=>{const m=pmeLab.map.map;m.once('render',()=>requestAnimationFrame(r));m.triggerRepaint()})")
                enc.stdin.write(page.screenshot(type="jpeg", quality=90, timeout=120000))
            enc.stdin.close(); enc.wait(); page.close()
            note(name, text, {"scenario": query}, (*size, 1))
        film("night/nachtgewitter", "Film: Nachtgewitter, langsame Kamerafahrt mit einzelnen Blitzen", "scenario=night&quality=medium&flash=1", (960, 600), 160, lambda i: f"pmeLab.map.map.jumpTo({{bearing:{-40 + i * 0.22}}});pmeLab.map.updateLayer('lightning',{{options:{{effectPhase:{i / 20 + 1.2:.3f}}}}})", 20)
        film("lightning-clusters/entwicklung", "Film: Cluster über zwei Stunden (Wiedergabe)", "scenario=replay", (960, 600), 39, lambda i: f"pmeLab.timeline.seek({i // 3})", 6, mode("cluster"))
    b.close()
srv.shutdown()
print(len(meta), "Einträge")
