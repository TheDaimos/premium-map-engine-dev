#!/usr/bin/env python3
"""Erzeugt docs/bilder/<Version>/ aus dem aktuellen Labor. Nur selbst gerenderte, simulierte Ansichten.
Aufruf: python3 scripts/gallery.py [--before ORDNER_MIT_0.8.0] [--only TEXT] [--videos]"""
import argparse, base64, functools, http.server, io, json, pathlib, re, subprocess, sys, tempfile, threading
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "tests/browser"))
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright
from common import ARGS, Quiet, ROOT, open_lab, serve

ap = argparse.ArgumentParser()
ap.add_argument("--before", help="Arbeitskopie der Version 0.8.0-dev"); ap.add_argument("--only"); ap.add_argument("--videos", action="store_true")
args = ap.parse_args()
VERSION = re.search(r"'([^']+)'", (ROOT / "src/version.js").read_text()).group(1)
OUT = ROOT / "docs/bilder" / VERSION  # je Version ein Ordner, ältere bleiben liegen
OUT.mkdir(parents=True, exist_ok=True)
D, W, P, L, T = (1920, 1080, 1), (1440, 860, 1), (390, 844, 2), (844, 390, 2), (820, 1180, 1.5)
mode = lambda m: f"pmeLab.state.mode='{m}';if(pmeLab.state.viewOptions.lightning)pmeLab.state.viewOptions.lightning={{...pmeLab.state.viewOptions.lightning,mode:'{m}'}};pmeLab.applyTime();"
cam = lambda **k: f"pmeLab.map.setCamera({json.dumps(k)},{{animate:false}});"
QUALITY = {"eco": "Eco", "low": "Sparsam", "medium": "Mittel", "high": "Hoch", "ultra": "Ultra"}
MODES = {"cluster": "Cluster", "single": "Einzelblitze", "combined": "Kombiniert", "atmosphere": "Atmosphäre"}
view = lambda v: f"pmeLab.setView('{v}');"
full = "document.body.classList.add('full');"
H = "&theme=horizont&quality=high"
# (Datei, Beschreibung, Abfrage, JavaScript, Größe)
NOLIGHTNING = "pmeLab.map.setLayerVisible('lightning',false);"
SHOTS = [
    ("atmosphaere/01-hauptszene", "Hauptszene im Abendlicht: Cumulonimbus vor der Küste, Regen, angehobene Cluster", "scenario=x01" + H, "", D),
    ("atmosphaere/02-hauptszene-ohne-leisten", "Hauptszene gegen die Abendsonne, Karte ohne Bedienleisten", "scenario=x02" + H, full + "pmeLab.map.setScene({terrain:true});", D),
    ("atmosphaere/03-nah", "Türme, Quellungen und Selbstschatten aus der Nähe", "scenario=x01" + H, full + NOLIGHTNING + cam(center=[8.0, 53.75], zoom=8.4, pitch=73, bearing=-24), D),
    ("atmosphaere/04-mehrzellig", "Mehrzelliger Komplex in Gewitterlicht", "scenario=w05" + H, cam(center=[8.5, 53.15], zoom=7.55, pitch=66, bearing=-14), D),
    ("atmosphaere/05-platin", "Hauptszene auf Platin bei Tag", "scenario=w03&theme=platin&quality=high", "", D),
    ("atmosphaere/06-front", "Gewitterfront (Szenario P)", "scenario=front" + H, "", W),
    ("atmosphaere/07-alle-profile", "Alle zehn Wolkenprofile über Europa", "scenario=x03" + H, full + cam(center=[9.2, 51.8], zoom=5.8, pitch=54), D),
    ("atmosphaere/08-daemmerung", "Mehrere Zellen in der Dämmerung", "scenario=w05" + H, full + "pmeLab.map.setLighting('dusk');" + NOLIGHTNING + cam(center=[8.4, 53.2], zoom=7.6, pitch=70, bearing=-30), D),
    ("atmosphaere/09-bildausschnitt-zielbild", "Hauptszene im Ausschnitt der Zielbilder 01 und 05, ohne Cluster", "scenario=x01" + H, full + NOLIGHTNING + cam(center=[8.35, 54.05], zoom=8.05, pitch=74, bearing=-14), D),
    ("blitze/01-in-der-wolke", "Typ „in der Wolke“: verzweigter Kanal im Volumen, teils verdeckt, örtliches Leuchten", "scenario=x04&flash=0.09" + H, full, D),
    ("blitze/02-wolke-zu-wolke", "Typ „Wolke zu Wolke“ mit gelieferter Zuordnung beider Wolken", "scenario=x05&flash=0.09" + H, full, D),
    ("blitze/03-wolke-zum-boden", "Typ „Wolke zum Boden“: Fußpunkt am gelieferten Ort", "scenario=x06&flash=0.09" + H, full, D),
    ("blitze/04-typ-unbekannt", "Ohne gelieferten Typ: nur diffuses Wetterleuchten", "scenario=x07&flash=0.16" + H, full + mode("atmosphere"), D),
    ("blitze/05-ohne-ereignis", "Dieselbe Wolke ohne Ereignis bleibt dunkel", "scenario=x08" + H, full, W),
    ("blitze/06-hohe-dichte", "24.000 Ereignisse: ein Lichtimpuls, alle Blitze gezählt", "scenario=x09&flash=0.09" + H, "", W),
    ("blitze/07-gefahrenlage-gedaempft", "Gefahrenlage: Warnungen führen, Blitzlicht gedämpft", "scenario=x15&flash=0.16" + H, "", W),
    ("blitze/08-am-tag", "Blitz in der Wolke bei Tageslicht", "scenario=x04&flash=0.09" + H, full + "pmeLab.map.setLighting('storm');", W),
    ("gelaende/01-kueste-abend", "Küste im Abendlicht: Wasserglanz, flaches Gelände, Gewitter", "scenario=x01&flash=0.09" + H, full + mode("atmosphere") + cam(center=[6.35, 54.5], zoom=7.75, pitch=75, bearing=-80), D),
    ("gelaende/02-alpen", "Alpen aus echten Höhen (NASA SRTM30), nicht überhöht", "scenario=x12" + H, full, D),
    ("gelaende/03-mittelgebirge", "Harz und Thüringer Wald, nicht überhöht", "scenario=x12" + H, full + cam(center=[10.7, 51.3], zoom=8.1, pitch=68, bearing=15), W),
    ("gelaende/04-norddeutschland-flach", "Norddeutschland bleibt flach", "scenario=x12" + H, full + cam(center=[9.6, 53.9], zoom=8.0, pitch=68, bearing=10), W),
    ("gelaende/05-ueberhoehung-gekennzeichnet", "Zweifach überhöht: sichtbar gekennzeichnet", "scenario=x12" + H, "pmeLab.state.fx.exaggeration=2;pmeLab.applyLook();", W),
    ("gelaende/06-ohne-hoehenquelle", "Ohne Höhenquelle: flache Karte mit Natural-Earth-Schummerung", "scenario=x12&nodem=1" + H, "", W),
    ("gelaende/07-platin", "Alpen auf Platin", "scenario=x12&theme=platin&quality=high", full, W),
    ("gelaende/08-draufsicht", "Alpen in der Draufsicht: deckungsgleich mit der flachen Karte", "scenario=x12" + H, cam(pitch=0, bearing=0, zoom=7.2), W),
    ("wasser/01-abendglanz", "Sonnenbahn auf der Nordsee, nur auf den Wasserflächen der Grundkarte", "scenario=calm&theme=horizont", full + "pmeLab.map.setLighting('golden');" + cam(center=[7.4, 53.8], zoom=8.1, pitch=70, bearing=-82), D),
    ("wasser/02-sturmflut", "Sturmflut: rote Abschnitte nur mit amtlicher Grundlage (simuliert), Glanz zurückgenommen", "scenario=x13" + H, "", D),
    ("wasser/03-nacht", "Nacht: Das Wasser bleibt dunkel, nur ein schwacher Schimmer", "scenario=calm&theme=horizont", full + "pmeLab.map.setLighting('night');" + cam(center=[7.4, 54.3], zoom=7.4, pitch=72, bearing=150), W),
    ("synoptik/01-tief-nacht", "Tiefdrucksystem: Isobaren, vier Fronten, Windfiedern, Niederschlag", "scenario=w08&theme=horizont", cam(zoom=4.1, center=[8, 54]), D),
    ("synoptik/02-tief-platin", "Dieselbe Lage auf Platin", "scenario=w08&theme=platin", cam(zoom=4.1, center=[8, 54]), D),
    ("synoptik/03-fronttypen", "Fronttypen; unten ohne gelieferte Zugseite: neutrale Linie", "scenario=w09&theme=platin", "", W),
    ("synoptik/04-luecke", "Fehlende Analyse bleibt eine Lücke", "scenario=w08&theme=horizont", "pmeLab.timeline.seekTime(Date.parse('2026-01-15T00:00:00Z'));", W),
    ("zeitreise/01-zeitleiste", "Zeitreise mit Vorschaubildern, Zugbahn und Datenlücke", "scenario=x14&theme=horizont&quality=high", "", D),
    ("zeitreise/02-rueckblick", "Rückblick −2 h: Licht und Wolkenform folgen der betrachteten Zeit", "scenario=x14" + H, "pmeLab.timeline.seekTime(Date.parse('2026-01-15T10:00:00Z'));", W),
    ("zeitreise/03-luecke", "Radarlücke: kein Raster, kein Vorhang erfunden, deutlicher Hinweis", "scenario=x14" + H, "pmeLab.timeline.seekTime(Date.parse('2026-01-15T08:20:00Z'));", W),
    ("zeitreise/04-prognose", "Prognose: gestrichelte Bahn mit gelieferter Unsicherheit", "scenario=x14" + H, "pmeLab.timeline.seekTime(Date.parse('2026-01-15T13:20:00Z'));", W),
    ("niederschlag/01-interpoliert", "Radaransicht, interpoliert", "scenario=w07&theme=platin", "", W),
    ("niederschlag/02-kacheln-luecke", "Zwei Kacheln ohne Naht, Bereich ohne Messung schraffiert", "scenario=w06&theme=platin", "", W),
    ("niederschlag/03-keine-daten", "Keine Messung: weder „trocken“ noch „keine Gefahr“", "scenario=w16&theme=platin", "", W),
    ("niederschlag/04-vorhang-und-radar", "Regenvorhang silbergrau, Radarfarben getrennt am Boden", "scenario=x11" + H, full, D),
    ("ansichten/01-classic", "Ansichtsfamilie: Classic, ohne neue Effekte", "scenario=w18&theme=horizont", "", W),
    ("ansichten/02-storm3d", "Ansichtsfamilie: Storm 3D", "scenario=w18" + H, view("storm3d"), W),
    ("ansichten/03-radar", "Ansichtsfamilie: Radar", "scenario=w18&theme=horizont", view("radar"), W),
    ("ansichten/04-synoptik", "Ansichtsfamilie: Synoptik", "scenario=w18&theme=horizont", view("synoptic"), W),
    ("ansichten/05-gefahrenlage", "Ansichtsfamilie: Gefahrenlage", "scenario=w18" + H, view("hazard"), W),
    ("ansichten/06-schalter", "Schalterblock für Bewegung, Blitze, Gelände, Licht und Qualität (Aufnahme im Standbildmodus, daher Bewegung aus)", "scenario=x01" + H, "document.querySelector('#fxOpen').click();", W),
    ("gefahren/01-kueste-nacht", "Küste und Sturmflut bei Nacht, Abschnitte mit amtlicher Grundlage", "scenario=w14&flash=0.09" + H, "", D),
    ("gefahren/02-alles", "Alle Ebenen zugleich, mit Gelände und Wasser", "scenario=x15" + H, "", D),
    ("gefahren/03-gefahrenblitze", "Aktuelle Gefahr bleibt einzeln und rot (Szenario M)", "scenario=danger", "", W),
    ("geraete/01-handy-storm3d", "Handy hoch: Storm 3D", "scenario=x16" + H, "", P),
    ("geraete/02-handy-synoptik", "Handy hoch: Synoptik", "scenario=w08&theme=horizont", "", P),
    ("geraete/03-handy-radar", "Handy hoch: Radar", "scenario=w07&theme=horizont", "", P),
    ("geraete/04-handy-gefahren", "Handy hoch: Gefahrenlage", "scenario=w14" + H, "", P),
    ("geraete/05-handy-classic", "Handy hoch: Classic", "scenario=w18&theme=horizont", "", P),
    ("geraete/06-handy-zeit", "Handy hoch: Zeitleiste aufgeklappt", "scenario=x14&theme=horizont", "pmeLab.setView('time');", P),
    ("geraete/07-handy-quer", "Handy quer: Storm 3D", "scenario=x16" + H, "", L),
    ("geraete/08-handy-schalter", "Handy hoch: Schalterblock (Standbildmodus)", "scenario=x16" + H, "document.querySelector('#fxOpen').click();", P),
    ("geraete/09-tablet-hoch", "Tablet hoch: alles zugleich", "scenario=x15" + H, "", T),
    ("geraete/10-tablet-quer", "Tablet quer: Alpen", "scenario=x12" + H, "", (1180, 820, 1.5)),
    ("geraete/11-symbole-4x", "Wind bei Sturm, Pegel, Messstellen und Warnzeichen bei 4-facher Pixeldichte", "scenario=x19&theme=horizont", "document.head.insertAdjacentHTML('beforeend','<style>header,#timeline,#dock,#tools,#legend{display:none!important}</style>');" + cam(center=[8.55, 53.42], zoom=9.2), (420, 330, 4)),
    ("geraete/12-ersatzkarte", "Ersatzkarte ohne WebGL: Fachdaten bleiben sichtbar", "scenario=w14&nogl=1&theme=horizont", "", W),
    ("echtdaten/01-radar-dwd-opera", "Radar aus zwei Quellen: DWD hat Vorrang, OPERA ergänzt nur, wo der DWD nicht misst", "scenario=y01&theme=horizont", full, D),
    ("echtdaten/02-radar-praezise", "Dieselbe Lage präzise: Originalfarben der Anbieter, keine Glättung", "scenario=y01&theme=platin", full + "pmeLab.state.precip='precise';pmeLab.applyTime();", W),
    ("echtdaten/03-radarverlauf-luecke", "Radarverlauf: In der Lücke bleibt die Karte leer", "scenario=y02&theme=horizont", "pmeLab.timeline.seekTime(Date.parse('2026-01-15T11:10:00Z'));", W),
    ("echtdaten/04-warnungen", "Amtliche Warnungen: zwei von vier Meldungen gezeichnet, fehlende Fläche und Stufe genannt", "scenario=y03&theme=horizont", "", W),
    ("echtdaten/05-blitze-ohne-typ", "Blitze aus der Ereignisliste: Quelle nennt keinen Typ, daher nur diffuses Leuchten", "scenario=y04&flash=0.16" + H, "", W),
    ("echtdaten/06-wind-temperatur", "Modellfelder für Wind und Temperatur, fehlender Knoten bleibt leer", "scenario=y05&theme=horizont", "", W),
    ("echtdaten/07-synoptik-drei-antworten", "Isobaren, Druckzentren und Fronten aus drei getrennten Antworten", "scenario=y06&theme=platin", "", W),
    ("echtdaten/08-pegel-ganglinie", "Pegel mit Ganglinie: Messung, Gezeiten und Prognose getrennt, Messlücke bleibt", "scenario=y07&theme=horizont", "", W),
    ("echtdaten/09-pegel-ohne-prognose", "Elbe ohne gelieferte Prognose: Das steht da, nichts wird ergänzt", "scenario=y07&theme=platin", "" + cam(center=[9.3, 53.1], zoom=8.0) + "pmeLab.showSeries('ELBE');", W),
    ("echtdaten/10-wetterembleme", "Wetterembleme: Blitzeis, Glätte, gefrierender Regen, Schnee, Frost, Nebel", "scenario=y08&theme=horizont", "", W),
    ("echtdaten/11-wetterembleme-4x", "Embleme bei 4-facher Pixeldichte", "scenario=y08&theme=horizont", "document.head.insertAdjacentHTML('beforeend','<style>header,#timeline,#dock,#tools,#legend{display:none!important}</style>');" + cam(center=[8.5, 53.4], zoom=8.0), (420, 330, 4)),
    ("echtdaten/12-teilweise-verfuegbar", "Teilweise verfügbar: fehlende Kacheln schraffiert, veraltet und abgeschaltet benannt", "scenario=y09&theme=horizont", "", W),
    ("echtdaten/13-wetterstation", "Wetterstation: sechs Ebenen aus einem Aufruf", "scenario=y10&theme=horizont", "", D),
    ("echtdaten/14-niederschlagsverlauf", "Zugrichtung und Fünf-Minuten-Verlauf am Ort", "scenario=y11&theme=horizont", "", W),
    ("echtdaten/15-warnungsrueckblick", "Abgelaufene Warnung nur auf ausdrücklichen Wunsch", "scenario=y12&theme=horizont", "", W),
    ("echtdaten/16-handy-radar", "Handy: Radar aus zwei Quellen", "scenario=y02&theme=horizont", "", P),
    ("echtdaten/17-handy-ganglinie", "Handy: Pegel mit Ganglinie", "scenario=y07&theme=horizont", "", P),
    *[(f"stile/{i + 1:02d}-{t}", f"Kartenstil {n}", f"scenario=x01&theme={t}&quality=medium", NOLIGHTNING, (1000, 640, 1)) for i, (t, n) in enumerate([("platin", "Platin"), ("bronze", "Bronze"), ("graphit", "Graphit"), ("mitternacht", "Mitternachtsblau"), ("meteo-light", "Meteo Light"), ("meteo-dark", "Meteo Dark"), ("aurora-dark", "Aurora Dark"), ("aurora-light", "Aurora Light"), ("aurora-color", "Aurora Color"), ("horizont", "Horizont")])],
]
CLOUDS = [("cumulus", "Cumulus"), ("broken", "Aufgelockert"), ("storm", "Cumulonimbus"), ("showers", "Schauerkomplex"), ("front", "Front"), ("nimbostratus", "Nimbostratus"), ("stratus", "Stratus"), ("stratocumulus", "Stratocumulus"), ("altocumulus", "Altocumulus"), ("veil", "Cirrus")]
LIGHTS = [("day", "Tag"), ("golden", "Goldenes Licht"), ("dusk", "Dämmerung"), ("night", "Nacht"), ("storm", "Gewitter"), ("overcast", "Bedeckt")]
BEFORE = [("hauptszene", "w01", "&theme=horizont", {}), ("gewitter", "storm", "", {}), ("front", "front", "", {}), ("nachtblitz", "w04", "&theme=horizont&flash=0.05", {}), ("mehrere-zellen", "w05", "&theme=horizont", {}), ("profile", "w02", "&theme=horizont", {}), ("draufsicht", "storm", "", {"pitch": 0, "bearing": 0}), ("alpen", "calm", "&theme=horizont", {"center": [10.9, 47.25], "zoom": 7.9, "pitch": 70, "bearing": 24}), ("classic-cluster", "europe", "", {})]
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
    if 'scenario=x14' in query and 'handy' not in js: page.wait_for_function("document.querySelectorAll('.pme-time-thumbs canvas').length >= 5", timeout=120000)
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
wanted = lambda n: not args.only or any(o in n for o in args.only.split(","))
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    def note(name, text, info, size):
        meta = json.loads(index.read_text()) if index.exists() else {}  # frisch lesen: Bilder und Filme dürfen nebeneinander laufen
        meta[name] = {"text": text, "version": VERSION, "scenario": info.get("scenario"), "theme": info.get("theme"), "quality": QUALITY.get(info.get("level")), "mode": MODES.get(info.get("mode")), "size": f"{size[0]}×{size[1]}", "dpr": size[2]}
        index.write_text(json.dumps(dict(sorted(meta.items())), ensure_ascii=False, indent=1))
        print(name, flush=True)
    for name, text, query, js, size in SHOTS:
        if not wanted(name): continue
        img, info = grab(b, url, query, js, size)
        save(img, name); note(name, text, info, size)
    # Einbettungsprobe (eigene Seite) und Gerätediagnose
    for name, text, query, size in [("einbettung/01-shadow-dom-csp", "Drei Karten in verschachteltem Shadow DOM mit strenger Inhaltsrichtlinie", "?karten=3", (1500, 1000, 1)), ("einbettung/02-handy", "Dieselbe Probe in Handygröße, 3-fache Dichte", "?karten=1", (390, 844, 3))]:
        if not wanted(name): continue
        page = b.new_page(viewport={"width": size[0], "height": size[1]}, device_scale_factor=size[2]); page.goto(url + "einbettung.html" + query)
        page.wait_for_function("() => window.pmeEmbed && pmeEmbed.cards().length && pmeEmbed.cards().every(c => c.hasAttribute('ready'))", timeout=90000); page.wait_for_timeout(5000)
        save(Image.open(io.BytesIO(page.screenshot())), name); note(name, text, {"scenario": "lab/einbettung.html"}, size); page.close()
    if wanted("einbettung/03-geraetediagnose"):
        page, _ = open_lab(b, url, "still=1&scenario=x01&theme=horizont", viewport={"width": 1360, "height": 1180}); page.evaluate("()=>{document.querySelectorAll('#panel details').forEach(d=>{d.open=d.id==='perf'})}"); page.wait_for_timeout(9000); page.evaluate("()=>pmeLab.diagnosis.measure(6)")
        save(Image.open(io.BytesIO(page.screenshot(timeout=120000))), "einbettung/03-geraetediagnose"); note("einbettung/03-geraetediagnose", "Gerätediagnose: gemessen, berechnet, vom Browser genannt und ausdrücklich nicht messbar (Werte eines Rechners ohne Grafikkarte)", {"scenario": "x01"}, (1360, 1180, 1)); page.close()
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
        ("vergleich/06-vorhang", "Regenvorhang bei 0°, 30°, 50°, 65°, 75° und bei Nacht", [(0, "0°"), (30, "30°"), (50, "50°"), (65, "65°"), (75, "75°"), (-72, "72°, Nacht")], lambda k: ("scenario=x11&theme=horizont&quality=high", hide + cam(pitch=abs(k), zoom=7.8) + ("pmeLab.map.setLighting('night');" if k < 0 else ""))),
        ("vergleich/08-bewegung-0-30s", "Dieselbe Wolke nach 0, 10, 20 und 30 Sekunden: gleiche Kamera, gleiche Daten", [(0, "0 s"), (10, "10 s"), (20, "20 s"), (30, "30 s")], lambda k: ("scenario=x02&theme=horizont&quality=high", hide + clean + f"pmeLab.map.updateLayer('clouds',{{options:{{motionTime:{k}}}}});" + cam(center=[7.7, 53.65], zoom=6.9, pitch=73, bearing=-30))),
        ("vergleich/09-blitzarten", "In der Wolke, Wolke zu Wolke, Wolke zum Boden, Typ unbekannt", [("x04", "In der Wolke (geliefert)"), ("x05", "Wolke zu Wolke (geliefert, zugeordnet)"), ("x06", "Wolke zum Boden (geliefert)"), ("x07", "Typ nicht geliefert: nur diffus")], lambda k: (f"scenario={k}&theme=horizont&quality=high&flash=0.1", hide + clean.replace("pmeLab.map.setLayerVisible('precip',false);", "") + "pmeLab.map.setLighting('dusk');pmeLab.state.mode='atmosphere';pmeLab.state.viewOptions.lightning.mode='atmosphere';pmeLab.applyTime();")),
        ("vergleich/30-kanal-vier-winkel", "Derselbe Kanal in der Wolke aus vier Neigungen: Teile verschwinden im Volumen", [(35, "35°"), (50, "50°"), (62, "62°"), (74, "74°")], lambda k: ("scenario=x04&theme=horizont&quality=high&flash=0.1", hide + cam(pitch=k, zoom=7.9, center=[7.4, 53.45]))),
        ("vergleich/31-gelaende", "Gleiche Karte, echte Höhen: Küste, Harz, Alpen", [("k", "Küste (flach)"), ("h", "Harz"), ("a", "Alpen")], lambda k: ("scenario=x12&theme=horizont&quality=medium", hide + clean.replace("pmeLab.map.setLayerVisible('precip',false);", "pmeLab.map.setLayerVisible('clouds',false);") + cam(center={"k": [8.9, 54.1], "h": [10.6, 51.7], "a": [11.2, 47.2]}[k], zoom=8.2, pitch=70, bearing=20))),
        ("vergleich/32-horizont", "Himmel, Dunst und Horizont bei 0°, 30°, 50°, 65° und 75°", [(0, "0°"), (30, "30°"), (50, "50°"), (65, "65°"), (75, "75°")], lambda k: ("scenario=calm&theme=horizont", hide + "pmeLab.map.setLighting('golden');" + cam(center=[8.2, 54.0], zoom=6.8, pitch=k, bearing=-60))),
        ("vergleich/07-qualitaet", "Qualitätsstufen: nur die Wolke ändert sich", list(QUALITY.items()), lambda k: (f"scenario=x01&theme=horizont&quality={k}", hide + NOLIGHTNING)),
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
            for label, base in (("0.8.0-dev (vorher)", f"http://127.0.0.1:{old.server_port}/lab/"), (f"{VERSION} (nachher)", url)):
                page = b.new_page(viewport={"width": 1240, "height": 760})
                page.goto(f"{base}?scenario={sc}{extra}&still=1&quality=high&embed=1"); page.wait_for_selector("body[data-ready]", timeout=90000)
                if view: page.evaluate(f"pmeLab.map.setCamera({json.dumps(view)},{{animate:false}})")
                page.wait_for_timeout(9000)
                if "nachher" in label: page.wait_for_function(SETTLED, timeout=120000)
                cells.append((label, Image.open(io.BytesIO(page.screenshot(timeout=120000))))); page.close()
            save(montage(cells, 2), full, 2480); note(full, f"0.8.0-dev und {VERSION}, gleiches Szenario und gleiche Kamera: {name}", {"scenario": sc, "theme": "horizont" if "theme=horizont" in extra else "mitternacht"}, (1240, 760, 1))
        old.shutdown()
    if args.videos:
        LABEL = "window.say=(t)=>{let e=document.querySelector('#say');if(!e){e=document.createElement('div');e.id='say';e.style.cssText='position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:9;padding:8px 18px;border-radius:10px;border:1px solid #d9b76a88;background:#07121fdd;color:#f0d08c;font:600 17px system-ui;white-space:nowrap';document.body.append(e)}e.textContent=t;e.hidden=!t};"
        SETTLE = lambda n: f"new Promise(r=>{{const m=pmeLab.map.map,t0=performance.now(),f=()=>{{const c=pmeLab.map.getDiagnostics().layers.clouds;if(performance.now()-t0>9000||!c||!c.areas||(c.pending===0&&c.refined>={n}))requestAnimationFrame(()=>r(0));else{{m.once('render',f);m.triggerRepaint()}}}};m.once('render',f);m.triggerRepaint()}})"
        # Kartenbild unmittelbar nach dem Zeichnen aus der Leinwand; Beschriftung und Simulationshinweis als eigene Folie darüber.
        CATCH = lambda n: f"new Promise(r=>{{const m=pmeLab.map.map,t0=performance.now(),f=()=>{{const c=pmeLab.map.getDiagnostics().layers.clouds;if(performance.now()-t0>9000||!c||!c.areas||(c.pending===0&&c.refined>={n}))r(m.getCanvas().toDataURL('image/jpeg',0.94));else{{m.once('render',f);m.triggerRepaint()}}}};m.once('render',f);m.triggerRepaint()}})"
        def film(name, text, query, size, frames, step, fps, setup="", refine=2, crf=22, direct=False):
            if not wanted(name): return
            page, errs = open_lab(b, url, f"still=1&embed=1&{query}", viewport={"width": size[0], "height": size[1]})
            page.evaluate(f"() => {{ {hide} {LABEL} {setup} }}"); page.wait_for_timeout(5000); page.wait_for_function("pmeLab.map.map.areTilesLoaded()", timeout=60000)
            out = OUT / f"{name}.mp4"; out.parent.mkdir(parents=True, exist_ok=True)
            enc = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", str(fps), "-c:v", "mjpeg", "-i", "-", "-c:v", "libx264", "-preset", "slow", "-crf", str(crf), "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(out)], stdin=subprocess.PIPE)
            if direct: page.add_style_tag(content=".pme-marker,.maplibregl-ctrl-scale{display:none!important}html.folie,.folie body,.folie main,.folie #maps,.folie .map,.folie #map,.folie .maplibregl-map{background:transparent!important}.folie canvas{visibility:hidden!important}")
            sheets = {}
            for i in range(frames):
                page.evaluate(f"(()=>{{{step(i)};return 0}})()")
                if not direct: page.evaluate(SETTLE(refine)); enc.stdin.write(page.screenshot(type="jpeg", quality=92, timeout=120000)); continue
                shot = Image.open(io.BytesIO(base64.b64decode(page.evaluate(CATCH(refine)).split(",")[1]))).convert("RGB"); key = page.evaluate("document.querySelector('#say')?.textContent??''")
                if key not in sheets:
                    page.evaluate("document.documentElement.classList.add('folie')"); sheets[key] = Image.open(io.BytesIO(page.screenshot(type="png", omit_background=True, timeout=120000))).convert("RGBA"); page.evaluate("document.documentElement.classList.remove('folie')")
                assert shot.size == sheets[key].size, (shot.size, sheets[key].size)
                shot.paste(sheets[key], (0, 0), sheets[key]); buf = io.BytesIO(); shot.save(buf, "JPEG", quality=93); enc.stdin.write(buf.getvalue())
            enc.stdin.close(); enc.wait(); page.close()
            if errs: print("  Meldungen:", errs[:2])
            note(name, text, {"scenario": query}, (*size, 1))
        film("filme/11-radarverlauf", "Film: Radarverlauf aus zwei Quellen mit Zeitlücke, danach Zukunft ohne Prognose", "scenario=y02&theme=horizont", (1100, 720), 19 * 5, lambda i: f"pmeLab.timeline.seek({i // 5})" if i % 5 == 0 else "0", 8, "document.head.insertAdjacentHTML('beforeend','<style>#timeline{display:block!important}</style>');", 1)
        F, M = (960, 600), "&theme=horizont&quality=medium"
        motion = lambda t: f"pmeLab.map.updateLayer('clouds',{{options:{{motionTime:{t:.3f}}}}})"
        nochrome = "document.head.insertAdjacentHTML('beforeend','<style>.pme-marker,.maplibregl-control-container{display:none!important}</style>');"
        close = nochrome + cam(center=[7.7, 53.65], zoom=7.35, pitch=73, bearing=-30)
        film("filme/01-wolke-normaltempo", "Film: 36 Sekunden sanfte Binnenbewegung in Echtzeit, feste Kamera, unveränderte Daten", "scenario=x02" + M, F, 432, lambda i: motion(i / 12), 12, close + "say('Normales Tempo · Darstellung bewegt sich, Daten bleiben gleich');", 3, direct=True)
        film("filme/02-wolke-zeitraffer", "Film: dieselbe Wolke im Zeitraffer (12-fach), deutlich gekennzeichnet", "scenario=x02" + M, F, 300, lambda i: motion(i * 0.8), 15, close + "say('ZEITRAFFER 12× · Binnenbewegung illustrativ, keine Wetterentwicklung');", 3, direct=True)
        KINDS = [("x04", "Blitz in der Wolke · Typ geliefert"), ("x05", "Wolke zu Wolke · Typ und beide Wolken geliefert"), ("x06", "Wolke zum Boden · Typ und Bodenpunkt geliefert"), ("x07", "Typ nicht geliefert · nur diffuses Leuchten")]
        phase = lambda t: f"pmeLab.map.updateLayer('lightning',{{options:{{effectPhase:{t:.3f}}}}})"
        film("filme/03-blitzarten", "Film: vier Blitzarten nacheinander, jede an ein geliefertes (simuliertes) Ereignis gebunden", "scenario=x04&flash=2" + M, F, 4 * 72, lambda i: ((f"pmeLab.loadScenario('{KINDS[i // 72][0]}');pmeLab.map.setLighting('night');pmeLab.state.viewOptions.lightning.mode='atmosphere';pmeLab.applyTime();say('{KINDS[i // 72][1]}');" if i % 72 == 0 else "") + phase(max(0, (i % 72) - 14) / 20 if i % 72 >= 14 else 2)), 20, nochrome, 3, direct=True)
        film("filme/04-nachtgewitter", "Film: Nachtgewitter, ruhige Wolke mit örtlichem Leuchten an gelieferten Ereignissen", "scenario=x07&flash=2" + M, F, 300, lambda i: phase(i / 15 + 1.7) + ";" + (motion(i / 15) if i % 3 == 0 else "0"), 15, nochrome + "pmeLab.loadScenario('x04');pmeLab.map.updateLayer('lightning',{data:{type:'FeatureCollection',features:[...pmeLab.specs().find(s=>s.type==='lightning').at(0).features,{type:'Feature',geometry:{type:'Point',coordinates:[7.5,53.5]},properties:{id:'n1',time:Date.parse('2026-01-15T11:58:00Z')}},{type:'Feature',geometry:{type:'Point',coordinates:[7.15,53.12]},properties:{id:'n2',time:Date.parse('2026-01-15T11:58:00Z'),strikeType:'cg'}}]}});" + cam(center=[8.0, 53.75], zoom=7.4, pitch=73, bearing=-8), 2, direct=True)
        def coast(i):
            t = i / 239; e = lambda x: x * x * (3 - 2 * x); u = e(min(1, t / 0.72)); v = e(max(0, (t - 0.72) / 0.28)); m = lambda a, c, d: a + (c - a) * u + (d - c) * v
            return f"pmeLab.map.map.jumpTo({{center:[{m(6.0, 7.9, 8.1):.4f},{m(54.6, 53.75, 53.5):.4f}],zoom:{m(7.0, 7.05, 6.7):.4f},pitch:{m(74, 72, 0):.2f},bearing:{m(-84, -22, 0):.2f}}})"
        film("filme/05-kuestenflug", "Film: Flug über die Küste mit Wasserglanz und Gewitter, am Ende Draufsicht", "scenario=x01" + M, F, 240, coast, 20, NOLIGHTNING, 1, direct=True)
        def trip(i):
            seq = list(range(31)) + list(range(29, 11, -1)) + list(range(13, 25)); return f"pmeLab.timeline.seek({seq[i // 3]})" if i % 3 == 0 else "0"
        film("filme/06-zeitreise", "Film: Zeitreise vor und zurück mit Zugbahn, Radar, Wolken und Datenlücke; Licht folgt der betrachteten Zeit", "scenario=x14" + M, (1100, 720), 183, trip, 9, "document.head.insertAdjacentHTML('beforeend','<style>#timeline{display:block!important}.pme-time-thumbs{display:none!important}</style>');", 2)
        def rain(i):
            if i < 72: return f"document.querySelector('#precipModes [data-mode={['precise', 'soft', 'smooth'][i // 24]}]').click();say('{['Präzise: Originalzellen', 'Weich: gleicher Kern, Saum außen', 'Interpoliert: weiche Übergänge, Abfrage bleibt original'][i // 24]}')"
            if i == 72: return "pmeLab.loadScenario('x11');say('Regenvorhang: grau, getrennt von den Radarfarben')"
            k = (i - 72) / 95; return f"pmeLab.map.map.jumpTo({{pitch:{30 + 46 * k:.2f},bearing:{-50 + 60 * k:.2f}}})"
        film("filme/07-niederschlag", "Film: Präzise, Weich, Interpoliert, danach Regenvorhang aus mehreren Blickwinkeln", "scenario=w07" + M, F, 168, rain, 12, "", 2)
        film("filme/09-alpenflug", "Film: Flug über die Alpen aus echten Höhen, nicht überhöht", "scenario=x12" + M, F, 200, lambda i: f"pmeLab.map.map.jumpTo({{center:[{9.4 + 2.6 * i / 199:.4f},{46.9 + 0.35 * i / 199:.4f}],zoom:8.2,pitch:{72 - 6 * i / 199:.2f},bearing:{52 - 40 * i / 199:.2f}}})", 20, "pmeLab.map.setLayerVisible('clouds',false);", 1, direct=True)
        film("filme/10-tageslauf", "Film: ein Tag über derselben Wolke – ein Licht für Himmel, Wolke, Regen, Gelände und Wasser", "scenario=x10" + M, F, 180, lambda i: f"pmeLab.map.setLighting('auto',window.sun({6 + 13 * i / 179:.3f}));say('{int(6 + 13 * i / 179):02d}:{int((6 + 13 * i / 179) % 1 * 60):02d} UTC')", 15, "import('../src/index.js').then(m=>{window.sun=(h)=>m.sunAt(Date.parse('2026-03-20T00:00:00Z')+h*36e5,[8,53.5])});", 2, direct=True)
        # Wechsel Desktop/Handy mit automatischer Qualität: dieselbe Seite, das Fenster wird schmaler; auf festem Grund aufgenommen.
        if wanted("filme/08-desktop-handy"):
            page, _ = open_lab(b, url, "still=1&embed=1&scenario=x16&theme=horizont&quality=auto", viewport={"width": 1280, "height": 760}); page.evaluate(f"() => {{ {LABEL} document.querySelector('#fxQuick'); }}"); page.wait_for_timeout(9000)
            out = OUT / "filme/08-desktop-handy.mp4"; names = json.dumps(QUALITY)
            enc = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", "8", "-c:v", "mjpeg", "-i", "-", "-c:v", "libx264", "-crf", "23", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(out)], stdin=subprocess.PIPE)
            for i in range(72):
                k = min(1, max(0, (i - 12) / 24)) if i < 48 else 1 - min(1, (i - 48) / 18); w = round((1280 + (390 - 1280) * k) / 2) * 2
                page.set_viewport_size({"width": w, "height": 760}); page.wait_for_timeout(300); level = page.evaluate(f"({names})[pmeLab.map.getDiagnostics().layers.clouds.level]")
                stage = Image.new("RGB", (1280, 800), "#02060b"); stage.paste(Image.open(io.BytesIO(page.screenshot(timeout=120000))), ((1280 - w) // 2, 0)); ImageDraw.Draw(stage).text((16, 770), f"{w} × 760 · Qualität automatisch: {level} (ohne Grafikprozessor gemessen)", font=font(17), fill="#d9b76a"); buf = io.BytesIO(); stage.save(buf, "JPEG", quality=90); enc.stdin.write(buf.getvalue())
            enc.stdin.close(); enc.wait(); page.close(); note("filme/08-desktop-handy", "Film: Wechsel zwischen Desktop und Handy mit automatischer Qualität", {"scenario": "x16"}, (1280, 760, 1))
    b.close()
srv.shutdown()
print("fertig")
