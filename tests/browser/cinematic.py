"""Browser-Prüfungen der Ausbaustufe 0.8: Bewegung, Blitzarten, Gelände, Wasser, Licht. Simulation, Software-WebGL."""
import io, sys
from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import sync_playwright
from common import ARGS, ROOT, check, failures, open_lab, serve, shoot

def rest(page, extra=300):
    page.wait_for_timeout(400)
    page.wait_for_function("(()=>{const c=pmeLab.map.getDiagnostics().layers.clouds;return pmeLab.map.ready&&pmeLab.map.map.areTilesLoaded()&&(!c||(c.pending===0&&(!c.areas||c.refined>=c.refineTarget)))})()", timeout=90000)
    page.wait_for_timeout(extra)
def picture(page, box=None):
    im = Image.open(io.BytesIO(shoot(page.locator("#map canvas.maplibregl-canvas")))).convert("RGB")
    return im.crop(box) if box else im
def difference(a, b): return sum(ImageStat.Stat(ImageChops.difference(a, b)).mean) / 3
HIDE = "document.querySelectorAll('header,#dock,#tools,#legend,#topleft,#timeline,.maplibregl-control-container,#viewsBottom').forEach(e=>e.style.visibility='hidden');document.head.insertAdjacentHTML('beforeend','<style>.pme-marker::after{animation:none!important}</style>');0"
STATE = "JSON.stringify(pmeLab.map.getDiagnostics().layers.clouds.motionHash.split(',').sort())"
DATA = "JSON.stringify(pmeLab.specs().map(s=>s.at(0)))"

with sync_playwright() as p:
    browser = p.chromium.launch(args=ARGS); srv, url = serve()
    page, errors = open_lab(browser, url, "still=1&embed=1&quality=low&scenario=x02&theme=horizont", viewport={"width": 800, "height": 560}); js = page.evaluate
    js(HIDE); rest(page)

    # MOT8-02: 0/10/20/30 s, Daten und Lage unverändert
    before, anchor = js(DATA), js("JSON.stringify(pmeLab.map.map.project([8,53.5]))"); shots, states = [], []
    for t in (0, 10, 20, 30):
        js(f"pmeLab.state.motionTime={t};pmeLab.applyTime()"); rest(page); shots.append(picture(page)); states.append(js(STATE))
    d = [difference(shots[0], s) for s in shots[1:]]
    check(len(set(states)) == 4 and all(0.25 < x < 9 for x in d), f"MOT8-02: Form ändert sich sichtbar und maßvoll ({', '.join(f'{x:.2f}' for x in d)})")
    check(before == js(DATA) and anchor == js("JSON.stringify(pmeLab.map.map.project([8,53.5]))"), "MOT8-02: gelieferte Daten und Kartenbezug nach 30 s unverändert")
    H = shots[0].height; ground = [s.crop((0, H - 60, 800, H - 10)) for s in shots]
    check(max(difference(ground[0], g) for g in ground[1:]) < 0.6, "MOT8-02: Karte neben der Wolke steht still")

    # MOT8-04: Suchlauf, Stilwechsel
    js("pmeLab.state.motionTime=10;pmeLab.applyTime()"); rest(page)
    check(js(STATE) == states[1] and difference(shots[1], picture(page)) < 0.05, "MOT8-04: Rücksprung auf 10 s zeigt dasselbe Bild")
    js("pmeLab.setTheme('platin')"); page.wait_for_timeout(1200); js("pmeLab.setTheme('horizont')"); page.wait_for_timeout(1200); rest(page)
    shot = picture(page); d = difference(shots[1], shot)
    if d >= 0.6: # zu frühes Foto oder dauerhaft anders? Der Grenzwert gilt unverändert für das zur Ruhe gekommene Bild.
        (ROOT / "shots").mkdir(exist_ok=True); shot.save(ROOT / "shots/stilwechsel-sofort.png"); page.wait_for_timeout(8000); rest(page); shot = picture(page); print(f"     Stilwechsel: sofort {d:.2f}, nach 8 s {difference(shots[1], shot):.2f}"); d = difference(shots[1], shot); shot.save(ROOT / "shots/stilwechsel-spaeter.png"); shots[1].save(ROOT / "shots/stilwechsel-soll.png")
    check(js(STATE) == states[1] and d < 0.6, f"MOT8-04: gleich nach zweimaligem Stilwechsel ({d:.2f})")
    js("(()=>{const x=pmeLab.map.map.painter.context.gl.getExtension('WEBGL_lose_context');x.loseContext();setTimeout(()=>x.restoreContext(),400)})()"); page.wait_for_timeout(3500); rest(page)
    check(js(STATE) == states[1] and difference(shots[1], picture(page)) < 0.6, "MOT8-04: gleich nach verlorenem Grafikkontext")
    js("pmeLab.state.motionTime=undefined;pmeLab.applyTime();pmeLab.timeline.seekTime(Date.parse(pmeLab.timeline.state().time)-36e5)"); rest(page); a = js(STATE)
    js("pmeLab.timeline.live()"); rest(page); js("pmeLab.timeline.seekTime(Date.parse(pmeLab.timeline.state().time)-36e5)"); rest(page)
    check(a == js(STATE), "MOT8-04: gleicher Zeitpunkt im Rückblick, gleiche Wolke")
    check(not js("pmeLab.map.getDiagnostics().layers.clouds.animating"), "MOT8-03: angehaltener Rückblick steht still")

    # MOT8-03: Bewegung läuft nur sichtbar und nur auf Wunsch
    js("pmeLab.timeline.live();pmeLab.state.fx.quality='eco';pmeLab.map.setCamera({zoom:5.6},{animate:false});pmeLab.state.fx.motion='calm';pmeLab.applyTime()"); page.wait_for_timeout(2500)
    count = "pmeLab.map.getDiagnostics().layers.clouds.updates"
    def rate(ms=2500): n = js(count); page.wait_for_timeout(ms); return js(count) - n
    js('0'); page.wait_for_function(count + ' > ' + str(js(count)), timeout=120000) # langsame Rechner brauchen nach dem Wechsel aus „Hoch“ einen Moment
    moving = rate()
    if not moving: before = js(count); page.wait_for_function(f"{count} > {before}", timeout=70000); moving = js(count) - before  # überlasteter Prüfrechner: Die Wolke ruht und versucht es selbst erneut
    check(0 < moving <= 25, f"MOT8-03: Bewegung läuft gedrosselt ({moving} Schritte)")
    for name, off, on in [("Karte 0×0", "document.getElementById('maps').style.display='none'", "document.getElementById('maps').style.display=''"),
                          ("weggescrollt", "document.getElementById('maps').style.transform='translateY(4000px)'", "document.getElementById('maps').style.transform=''"),
                          ("Ebene aus", "pmeLab.map.setLayerVisible('clouds',false)", "pmeLab.map.setLayerVisible('clouds',true)"),
                          ("Bewegung aus", "pmeLab.state.fx.motion='static';pmeLab.applyTime()", "pmeLab.state.fx.motion='calm';pmeLab.applyTime()")]:
        js(off + ";0"); page.wait_for_timeout(700); n = rate(1500); js(on + ";0"); page.wait_for_timeout(900); m = rate(2000)
        if not m: # zu langsamer Prüfrechner: Die Wolke ruht und versucht es nach 2 bis 60 s erneut
            before = js(count); page.wait_for_function(f"{count} > {before}", timeout=70000); m = js(count) - before
        check(n == 0 and m > 0, f"MOT8-03: {name} pausiert und läuft danach weiter ({n}/{m})")
    t0 = js("pmeLab.map.getDiagnostics().layers.clouds.motionTime"); js("document.getElementById('maps').style.display='none';0"); page.wait_for_timeout(3000); js("document.getElementById('maps').style.display='';0"); page.wait_for_timeout(700)
    check(js("pmeLab.map.getDiagnostics().layers.clouds.motionTime") - t0 < 1.6, "MOT8-03: nach der Pause wird nichts nachgeholt")
    page.emulate_media(reduced_motion="reduce"); page.wait_for_timeout(600); check(rate(1500) == 0, "MOT8-03: „Bewegung reduzieren“ hält sofort an"); page.emulate_media(reduced_motion="no-preference")
    # Nach dem raschen Doppelwechsel darf MapLibre noch eine Kachel des abgelösten Stils melden; deren Ortsnamen gibt es zu Recht nicht mehr.
    errors[:] = [e for e in errors if not e.startswith(('Image "pme-place|platin|', 'Image "pme-ringlabel|platin|'))]
    check(js("pmeLab.map.map.listImages().filter(i=>i.startsWith('pme-ringlabel|'+pmeLab.map.themeId)).length") >= 1, "MOT8-04: Ringzahlen des geltenden Stils sind da")
    check(not errors, f"Keine Fehler {errors[:3]}"); page.close()

    # LGT8: Blitzarten
    page, errors = open_lab(browser, url, "still=1&flash=0.08&embed=1&quality=low&scenario=x08&theme=horizont", viewport={"width": 800, "height": 560}); js = page.evaluate; js(HIDE)
    effect = "pmeLab.map.getDiagnostics().layers.lightning.effect.kind"
    rest(page); dark = picture(page); check(js(effect) is None and js("pmeLab.map.getDiagnostics().layers.clouds.glows") == 0, "LGT8-01: ohne Ereignis kein Licht")
    for sc, kind in [("x04", "ic"), ("x05", "cc"), ("x06", "cg"), ("x07", "diffuse")]:
        js(f"pmeLab.loadScenario('{sc}')"); rest(page, 900); check(js(effect) == kind, f"LGT8-01: {sc} zeigt {kind} ({js(effect)})")
        if sc == "x04":
            lit = picture(page); js("pmeLab.state.fx.flashes=false;pmeLab.applyTime()"); rest(page); off = picture(page); box = (0, 0, 800, 60)
            check(difference(lit, off) > 0.4 and difference(lit.crop((600, lit.height - 80, 800, lit.height - 10)), off.crop((600, off.height - 80, 800, off.height - 10))) < 0.2, f"LGT8-02: Licht bleibt örtlich ({difference(lit, off):.2f})"); js("pmeLab.state.fx.flashes=true;pmeLab.applyTime()")
        if sc == "x06":
            foot = js("(()=>{const f=pmeLab.specs().find(s=>s.type==='lightning').at(0).features[0].geometry.coordinates,q=pmeLab.map.map.project(f);return [q.x,q.y]})()"); im = picture(page); near = im.crop((int(foot[0]) - 14, int(foot[1]) - 40, int(foot[0]) + 14, int(foot[1]) + 6))
            check(max(max(px) for px in near.get_flattened_data()) > 200, "LGT8-03: Kanal endet am gelieferten Bodenpunkt")
    js("pmeLab.loadScenario('x07');pmeLab.map.setLayerVisible('clouds',false)"); page.wait_for_timeout(900); check(js(effect) is None, "LGT8-01: ohne sichtbare Wolke nur das Kartenzeichen")
    n = js("(()=>{pmeLab.loadScenario('x09');return pmeLab.specs().find(s=>s.type==='lightning').at(0).features.length})()"); page.wait_for_timeout(1500); c = js("pmeLab.map.getLightningCounts()")
    check(c["delivered"] == n and c["clustered"] + c["individual"] <= n and c["duplicates"] == 0, f"LGT8-04: {n} Blitze geliefert, keiner erfunden oder doppelt")
    check(not errors, f"Keine Fehler {errors[:3]}"); page.close()

    # TER8 / HYD8 / LIT8
    page, errors = open_lab(browser, url, "still=1&embed=1&quality=eco&scenario=x12&theme=horizont", viewport={"width": 800, "height": 560}); js = page.evaluate; js(HIDE); rest(page, 1200)
    high = js("['zug',[10.985,47.421],'muc',[11.57,48.14],'hh',[10,53.55]].filter(Array.isArray).map(c=>Math.round(pmeLab.map.map.queryTerrainElevation(c)??-1))")
    check(js("pmeLab.map.getScene().terrainActive") and 1700 < high[0] < 2963 and 450 < high[1] < 600, f"TER8-01: echte Höhen, Alpen hoch, München flach ({high})")
    js("pmeLab.loadScenario('x13')"); rest(page, 1500); flat = js("[[9.05,54.3],[8.5,53.4],[9.9,53.4],[8.0,53.2]].map(c=>Math.round(pmeLab.map.map.queryTerrainElevation(c)??0))")
    check(max(flat) < 170, f"TER8-01: Norddeutschland bleibt flach, höchster Wert Harburger Berge ({flat})")
    js("pmeLab.loadScenario('x12')"); rest(page, 900)
    # Viele Orte statt nur der Zugspitze: MapLibre tastet den Sehstrahl in festen Schritten ab und kann einen schmalen Gipfel überspringen
    back = js("""(()=>{const m=pmeLab.map.map,o=[];for(let i=1;i<8;i++)for(let j=3;j<8;j++){const p=[100*i,62*j],q=m.project(m.unproject(p));o.push(Math.hypot(q.x-p[0],q.y-p[1]))}return Math.max(...o)})()""")
    drift = js("""(()=>{const m=pmeLab.map.map,d=[];for(let i=0;i<14;i++)for(let j=0;j<14;j++){const c=[10.2+i*.12,46.9+j*.05],q=m.project(c);if(q.x<0||q.y<0||q.x>800||q.y>500)continue;const b=m.unproject([q.x,q.y]);d.push(Math.hypot((b.lng-c[0])*75000,(b.lat-c[1])*111000))}d.sort((a,b)=>a-b);return [d.length,d[Math.floor(d.length*.9)]]})()""")
    check(back < 2 and drift[0] > 100 and drift[1] < 2500, f"TER8-02: Ort und Bildpunkt gehören auch im Gebirge zusammen (hin und zurück {back:.1f} px; 90 % von {drift[0]} Orten unter {drift[1]:.0f} m)")
    js("pmeLab.state.fx.terrain=false;pmeLab.applyLook();pmeLab.map.setCamera({pitch:0,bearing:0},{animate:false})"); page.wait_for_timeout(500)
    flatpos = js("JSON.stringify(pmeLab.map.map.project([11.4,47.26]))"); js("pmeLab.state.fx.terrain=true;pmeLab.applyLook()"); page.wait_for_timeout(1200); check(js("pmeLab.map.getScene().terrainActive"), "TER8-02: Gelände schaltbar")
    a, b = eval(flatpos), eval(js("JSON.stringify(pmeLab.map.map.project([11.4,47.26]))")); check(abs(a["x"] - b["x"]) < 6 and abs(a["y"] - b["y"]) < 6, "TER8-02: Draufsicht deckungsgleich mit der flachen Karte")
    check(js("(()=>{try{pmeLab.map.setScene({exaggeration:9});return false}catch{return true}})()"), "TER8-01: Überhöhung begrenzt")

    js("pmeLab.loadScenario('calm');pmeLab.map.setLighting('golden');pmeLab.map.setCamera({center:[7.6,53.75],zoom:7.6,pitch:66,bearing:-80},{animate:false})"); rest(page, 900); wet = picture(page)
    js("pmeLab.map.setScene({water:0})"); page.wait_for_timeout(500); dry = picture(page); diff = ImageChops.difference(wet, dry)
    mask = js("(()=>{const m=pmeLab.map.map,o=[];const c=m.getCanvas();for(let y=c.clientHeight*0.3|0;y<c.clientHeight-4;y+=10)for(let x=10;x<c.clientWidth-4;x+=10){const land=m.queryRenderedFeatures([x,y],{layers:['land-fill']}).length>0,lake=m.queryRenderedFeatures([x,y],{layers:['water']}).length>0;o.push([x,y,land&&!lake])}return o})()")
    on_land = [max(diff.getpixel((x, y))) for x, y, l in mask if l]; on_sea = [max(diff.getpixel((x, y))) for x, y, l in mask if not l]
    check(sum(v > 6 for v in on_land) / max(1, len(on_land)) < 0.02 and sum(v > 3 for v in on_sea) / max(1, len(on_sea)) > 0.5, f"HYD8-01: Glanz nur auf Wasser (Land {sum(v > 6 for v in on_land)}/{len(on_land)}, Wasser {sum(v > 3 for v in on_sea)}/{len(on_sea)})")
    js("pmeLab.map.setScene({water:1});pmeLab.map.setCamera({pitch:0},{animate:false})"); page.wait_for_timeout(500); a = picture(page); js("pmeLab.map.setScene({water:0})"); page.wait_for_timeout(500); check(difference(a, picture(page)) < 0.02, "HYD8-01: Draufsicht ohne Glanz")
    js("pmeLab.loadScenario('x10')"); rest(page); dirs = []
    for hour in (8, 12, 16, 0):
        js(f"pmeLab.timeline.seekTime('2026-01-15T{hour:02d}:00:00Z')"); page.wait_for_timeout(300); dirs.append(js("pmeLab.map.getLight()"))
    check(all(x["source"] == "caller" for x in dirs) and dirs[0]["azimuthDeg"] < dirs[1]["azimuthDeg"] < dirs[2]["azimuthDeg"] and dirs[3]["label"] == "Nacht", f"LIT8-01: Licht folgt der betrachteten Zeit ({[round(x['azimuthDeg']) for x in dirs]}, {dirs[3]['label']})")
    for q in ("nodem=1&",):
        other, e2 = open_lab(browser, url, f"still=1&embed=1&quality=eco&scenario=x12&{q}theme=platin", viewport={"width": 600, "height": 420}); other.wait_for_timeout(1500)
        check(not other.evaluate("pmeLab.map.getScene().terrainActive") and not other.evaluate("pmeLab.map.getCapabilities().terrain") and not e2, "P0-04: ohne Höhenquelle flache Karte mit Schummerung, ehrlich gemeldet"); other.close()

    # ATM8-01: Flacher Blick quer durch das Volumen – große und kleine Karte zeigen bei gleichem Ausschnitt denselben ganzen Körper
    shots = []
    for size, zoom in (((640, 360), 6.28), ((1280, 720), 7.28)):
        other, e2 = open_lab(browser, url, "still=1&embed=1&quality=medium&scenario=x01&theme=horizont", viewport={"width": size[0], "height": size[1]})
        other.evaluate("document.head.insertAdjacentHTML('beforeend','<style>header,#dock,#tools,#legend,#topleft,#timeline,.maplibregl-control-container,#viewsBottom,.pme-marker{display:none!important}</style>');pmeLab.map.setLayerVisible('lightning',false);pmeLab.map.map.resize();pmeLab.map.map.jumpTo({center:[6.9,54.1],zoom:%s,pitch:73,bearing:-70});0" % zoom)
        rest(other, 1500); w, h = size; shots.append(picture(other, (int(w * 0.06), int(h * 0.36), int(w * 0.62), int(h * 0.66))).resize((16, 8), Image.BOX)); other.close()
    gap = max(max(p) for p in ImageChops.difference(*shots).getdata()); check(gap < 45, f"ATM8-01: Wolke ohne ausgelassene Teile, unabhängig von der Kartengröße (größte Feldabweichung {gap})")

    # PERF8-02: Kontextverlust mit 3D-Gelände, ohne Reste des alten Kontexts
    other, e2 = open_lab(browser, url, "still=1&embed=1&quality=eco&scenario=x12&theme=horizont", viewport={"width": 600, "height": 420}); other.evaluate(HIDE); rest(other, 1500); full = picture(other)
    for _ in range(2): other.evaluate("(()=>{const x=pmeLab.map.map.painter.context.gl.getExtension('WEBGL_lose_context');x.loseContext();setTimeout(()=>x.restoreContext(),400)})()"); other.wait_for_timeout(3500); rest(other, 1500)
    d = difference(full, picture(other)); check(other.evaluate("pmeLab.map.getScene().terrainActive") and d < 1.0 and not e2, f"PERF8-02: Gelände kommt nach Kontextverlust gleich zurück, ohne GL-Fehler ({d:.2f}, {e2[:1]})"); other.close()

    # UX8: Schalterblock
    js("document.querySelector('#tools').style.visibility='visible'"); page.click("#fxOpen"); check(page.locator("#fxQuick select[data-effect=motion]").is_visible(), "UX8-01: Kurzwahl öffnet")
    page.select_option("#fxQuick select[data-effect=motion]", "lively"); check(js("pmeLab.state.fx.motion") == "lively" and js("document.querySelector('#fxPanel [data-effect=motion]').value") == "lively", "UX8-01: Schalter wirken und bleiben gleich")
    page.keyboard.press("Escape"); check(not page.locator("#fxQuick").is_visible(), "UX8-01: Escape schließt")
    check(not errors, f"Keine Fehler {errors[:3]}"); browser.close()
print(f"\n{len(failures)} Fehler"); sys.exit(bool(failures))
