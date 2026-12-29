"""GewitterRadar und PME zusammen in einem echten Home Assistant.

Aufruf: gr.py <Checkout von GewitterRadar> --leaflet <Ordner dist von leaflet 1.9.4> [--shots Ordner]
Echt: Home Assistant, beide Integrationen, Browser, Leaflet, Karten. Erfunden: Blitze, Wetterantworten, Finger.
Kein Ersatz für die Prüfung auf Geräten.
"""
import math, random, re, sys, urllib.parse
from playwright.sync_api import sync_playwright
import ersatzkarte, router_stub
from finger import phantom
from stand import *

gr = pathlib.Path(sys.argv[1]); leaflet = pathlib.Path(sys.argv[sys.argv.index("--leaflet") + 1]); shots = pathlib.Path(sys.argv[sys.argv.index("--shots") + 1]) if "--shots" in sys.argv else None
LAT, LON = 53.833, 9.96; online = ersatzkarte.reachable(); stand = Stand("weather_router:\n", LAT, LON); check = stand.check
stand.copy(gr / "custom_components/gewitterradar", "gewitterradar"); stand.copy(pathlib.Path(__file__).parent / "router_stub", "weather_router")
osm = []
JS = "window.find=" + FIND + """;window.wait=ms=>new Promise(r=>setTimeout(r,ms));window.until=async(f,ms=60000)=>{const t=performance.now();while(performance.now()-t<ms){let v;try{v=f()}catch{}if(v)return v;await wait(150)}return null};
window.card=()=>find('gewitterradar-card');window.M=null;
window.mod=async()=>M??=await import(performance.getEntriesByType('resource').map(r=>r.name).find(n=>/map-engine\\.js/.test(n)));
window.st=()=>M.mapEngineState(card());0
"""


def tiles(route): osm.append(route.request.url); route.fulfill(status=200, content_type="image/png", body=router_stub.tile(0, 0, 1000, 1000, 4, 4))
def dwd(route):
    q = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(route.request.url).query)); w, s, e, n = map(float, q["bbox"].split(","))
    route.fulfill(status=200, headers={"Access-Control-Allow-Origin": "*"}, content_type="image/png", body=router_stub.tile(w, s, e, n, 256, 256))
def prepare(c):
    c.route("https://unpkg.com/leaflet@1.9.4/dist/**", lambda r: r.fulfill(path=leaflet / r.request.url.split("/dist/")[1].split("?")[0], headers={"Access-Control-Allow-Origin": "*"})); c.route("https://*.tile.openstreetmap.org/**", tiles); c.route("https://maps.dwd.de/**", dwd)
    if not online: ersatzkarte.install(c)
def strikes(n=160):
    rnd = random.Random(7); now = time.time()
    for i in range(n):
        a, b = (35, 20) if i % 3 else (-60, -45); e, k = rnd.gauss(a, 12), rnd.gauss(b, 10)
        stand.call(f"/api/states/geo_location.lightning_strike_{i}", {"state": "1", "attributes": {"latitude": LAT + k / 111.2, "longitude": LON + e / (111.2 * math.cos(math.radians(LAT))), "source": "blitzortung"}})
def picker(page):
    g = page.locator("gewitterradar-card"); val = lambda k: page.evaluate("k=>card().shadowRoot.getElementById('gr-engine-'+k+'-value')?.textContent", k); expanded = lambda k: g.locator(f"#gr-engine-{k}").get_attribute("aria-expanded"); conf = lambda: page.evaluate("M.readEngineConfig()")
    check(page.evaluate("card().shadowRoot.querySelectorAll('#gr-map-engine-settings select').length") == 0, "13 Kein Auswahlfeld des Betriebssystems mehr")
    g.locator("#gr-engine-theme").tap(); page.wait_for_timeout(900); snap(page, "14-kartenstile"); cards = g.locator("#gr-engine-theme-choices .gr-choice"); check(cards.count() == 10 and expanded("theme") == "true", "13 Zehn Kartenstile mit Vorschau")
    shots = page.evaluate("()=>{const n=[...card().shadowRoot.querySelectorAll('#gr-engine-theme-choices .gr-shot')];return [new Set(n.map(x=>x.style.backgroundPosition)).size,n.every(x=>x.clientWidth>80&&x.clientHeight>48),getComputedStyle(n[0]).backgroundImage]}"); check(shots[0] == 10 and shots[1] and page.evaluate("async u=>(await fetch(u.slice(5,-2))).ok", shots[2]), f"13 Vorschaubilder geladen {shots}")
    font = page.evaluate("()=>parseFloat(getComputedStyle(card().shadowRoot.querySelector('#gr-engine-theme-choices .gr-choice')).fontSize)"); check(font < 14, f"13 Schrift {font} px")
    wide = page.evaluate("()=>{const b=card().shadowRoot.getElementById('gr-map-engine-settings');return [b.scrollWidth,b.clientWidth,Math.min(...[...b.querySelectorAll('button')].filter(x=>x.offsetHeight).map(x=>x.offsetHeight))]}"); check(wide[0] <= wide[1] and wide[2] >= 44, f"13 Nichts läuft über, Tippflächen ab 44 px {wide}")
    cards.nth(6).tap(); page.wait_for_timeout(700); check(conf()["theme"] == "bronze" and val("theme") == "Bronze" and expanded("theme") == "false" and page.evaluate("M.mapEngineView(card()).map.themeId") == "bronze", f"13 Antippen wählt und schließt: {val('theme')}")
    g.locator("#gr-engine-detail").tap(); page.wait_for_timeout(500); snap(page, "15-darstellung"); page.keyboard.press("ArrowDown"); page.keyboard.press("Enter"); page.wait_for_timeout(400); check(conf()["detail"] == "fast", f"13 Pfeil und Eingabe wählen: {conf()['detail']}")
    g.locator("#gr-engine-stars").tap(); g.locator("#gr-engine-theme").tap(); page.wait_for_timeout(300); check([expanded("stars"), expanded("theme")] == ["false", "true"], "13 Nur eine Auswahl offen")
    page.keyboard.press("Escape"); page.wait_for_timeout(300); check(expanded("theme") == "false" and g.locator("#gr-engine-theme").is_visible(), "13 Escape schließt nur die Auswahl")
    g.locator("#gr-engine-sky").tap(); page.wait_for_timeout(300); a = [conf()["sky"], g.locator("#gr-engine-stars").is_visible()]; g.locator("#gr-engine-sky").tap(); page.wait_for_timeout(300); check(a == [False, False] and conf()["sky"], f"13 Schalter {a}")
def spread():  # zwölf Gewitter verschiedener Stärke; Blitze ab Nummer 160
    rnd = random.Random(11); i = 160; now = [(-150, 120, 3), (-60, 150, 22), (40, 130, 6), (130, 160, 14), (-170, 20, 9), (-70, 40, 2), (150, 60, 30), (-130, -90, 12), (-30, -110, 4), (70, -90, 18), (170, -60, 1), (20, -170, 7)]
    for e0, k0, n in now:
        for _ in range(n):
            e, k = rnd.gauss(e0, 11), rnd.gauss(k0, 9); stand.call(f"/api/states/geo_location.lightning_strike_{i}", {"state": "1", "attributes": {"latitude": LAT + k / 111.2, "longitude": LON + e / (111.2 * math.cos(math.radians(LAT))), "source": "blitzortung"}}); i += 1
def snap(page, name):
    if shots: shots.mkdir(parents=True, exist_ok=True); page.screenshot(path=shots / f"{name}.png")
def open_(b, width=1280, height=1000, **ctx):
    page = stand.page(b, "/gewitterradar-panel", width, height, "", prepare, **ctx); stand.confirm_port(page); page.evaluate(JS)
    first = page.get_by_text(re.compile("Start with default settings|Standardeinstellungen")).first
    try: first.wait_for(timeout=15000); first.click(); page.get_by_text(re.compile("Create profile|Profil anlegen|Profil erstellen")).first.click(); page.wait_for_timeout(6000); snap(page, "00-start")
    except Exception as e: print("     Kein Startfenster", str(e)[:80])
    check(bool(page.evaluate("until(()=>!!(card()?._mapReady&&card()._map))")), "Karte steht") or (snap(page, "00-fehler"), print(page.url, page.errors[-4:], page.log[-10:]), sys.exit(1)); page.evaluate("mod()"); page.evaluate("()=>{const s=card().shadowRoot;for(const d of s.querySelectorAll('dialog[open]'))d.close()}"); page.wait_for_timeout(1500); return page
def choose(page, key, value): page.evaluate("([k,v])=>{const r=card().shadowRoot,b=r.getElementById('gr-engine-'+k);if(b.matches('.gr-switch')){if(b.getAttribute('aria-checked')!==String(v==='on'))b.click()}else r.querySelector('#gr-engine-'+k+'-choices .gr-choice[data-value=\"'+v+'\"]').click()}", [key, value])
def status(page): return page.evaluate("card().shadowRoot.querySelector('.gr-engine-status p').textContent")
def cam(page): return page.evaluate("()=>{const m=raw(),l=card()._map,c=m.getCenter(),d=l.getCenter();return {lng:c.lng,lat:c.lat,zoom:m.getZoom(),bearing:m.getBearing(),pitch:m.getPitch(),l:[d.lng,d.lat,l.getZoom()]}}")
def running(page):
    ok = page.evaluate("until(()=>['active','failed'].includes(st().phase),90000)"); state = page.evaluate("st()")
    page.evaluate("()=>{window.raw=()=>M.mapEngineRaw(card())}"); return ok and state["phase"] == "active" and state


try:
    stand.start(); stand.onboard(); entry = stand.add("gewitterradar"); flow = stand.call("/api/config/config_entries/options/flow", {"handler": entry}); stand.call(f"/api/config/config_entries/options/flow/{flow['flow_id']}", {"show_sidebar_panel": True}); time.sleep(4); strikes(); stand.call("/api/services/select/select_option", {"entity_id": "select.gewitterradar_language", "option": "Deutsch"})
    with sync_playwright() as p:
        b = p.chromium.launch(args=ARGS)
        page = open_(b); s = status(page); check("nicht installiert" in s and page.evaluate("st().engine") == "own" and len(osm) > 0, f"1 Ohne PME: bisherige Karte, {s}"); snap(page, "01-ohne-pme")
        choose(page, "engine", "pme"); page.wait_for_timeout(1500); check("nicht installiert" in status(page) and page.evaluate("st().engine") == "own", f"1 Eingeschaltet ohne PME: {status(page)}"); page.context.close()
        stand.stop(); stand.unpack(next((ROOT / "dist").glob(f"{PME}-*.zip"))); stand.start(); stand.add(PME); strikes()
        if "--zoomreihe" in sys.argv:  # dieselben Wolken von fern bis nah
            spread(); page = open_(b, 412, 915, has_touch=True, is_mobile=True, device_scale_factor=2); choose(page, "engine", "pme"); running(page); choose(page, "theme", "aurora-color"); page.wait_for_timeout(1500); page.evaluate("card()._setMapDisplayMode('fullscreen',{persist:false})"); page.wait_for_timeout(4000)
            CL = "JSON.stringify([M.mapEngineView(card()).map.getDiagnostics().layers.clouds,M.mapEngineView(card()).map.listLayers().find(l=>l.id==='storms')])"
            at = page.evaluate("()=>{const m=card()._mapHistory.at(-1);return [m.lon,m.lat]}"); print(at)
            for pitch in (0, 60):
                for z in (4.6, 5.4, 6.2, 7, 8, 9, 10, 11): page.evaluate("([z,p,c])=>raw().jumpTo({center:c,zoom:z,pitch:p,bearing:0})", [z, pitch, [10.6, 53.9] if z < 6.5 else at]); page.wait_for_timeout(7000); snap(page, f"z-{pitch}-{z}"); print("zoom", z, pitch, page.evaluate(CL)[:330])
            sys.exit(bool(stand.failures))
        if "--gelaende" in sys.argv:  # Höhendaten fehlen, laden, zeigen
            page = open_(b, 412, 915, has_touch=True, is_mobile=True, device_scale_factor=2); choose(page, "engine", "pme"); running(page); note = lambda: page.evaluate("card().shadowRoot.querySelector('[data-field=terrain] [data-note]').textContent"); scene = lambda: page.evaluate("M.mapEngineView(card()).map.getScene()")
            check("Höhendaten fehlen" in note() and not scene()["terrainAvailable"], f"14 Ohne Höhendaten: {note()}"); page.context.close()
            admin = stand.page(b, f"/premium-map-engine", 412, 915, "", None, has_touch=True, is_mobile=True, device_scale_factor=2); admin.evaluate("location.hash='storage'"); panel = admin.locator("pme-admin-panel"); go = panel.get_by_role("button", name="Höhendaten laden"); go.wait_for(timeout=30000); admin.wait_for_timeout(1000); snap(admin, "g-0-verwaltung"); go.click(); admin.wait_for_timeout(500); snap(admin, "g-1-frage")
            panel.get_by_role("button", name="Laden", exact=True).click(); bar = panel.locator("[role=progressbar]"); bar.wait_for(timeout=15000); admin.wait_for_timeout(2500); snap(admin, "g-2-laden"); t0 = time.time(); panel.get_by_text("Geöffnete Karten zeigen").wait_for(timeout=300000); print("     geladen nach", round(time.time() - t0), "s"); admin.wait_for_timeout(500); snap(admin, "g-3-bereit"); check((stand.config / ".cache" / PME / "terrain/dem.json").is_file(), "14 Höhendaten über die Verwaltung geladen"); check(not admin.errors, f"14 Verwaltung ohne Fehler {admin.errors[:3]}"); admin.context.close()
            page = open_(b, 412, 915, has_touch=True, is_mobile=True, device_scale_factor=2); choose(page, "engine", "pme"); check(bool(running(page)), "14 Karte läuft"); s = scene(); check(s["terrainAvailable"] and s["shading"] and not s["terrainActive"], f"14 Schattierung ist Vorgabe: {s}"); check("Relief" in note(), f"14 {note()}")
            check(page.evaluate("until(()=>/GeoBasis-DE/.test(card()._map.attributionControl.getContainer().textContent)&&/Daten verändert/.test(card()._map.attributionControl.getContainer().textContent),20000)"), "14 Quellenangabe des BKG sichtbar"); print("    ", page.evaluate("card()._map.attributionControl.getContainer().textContent"))
            page.evaluate("()=>{card().shadowRoot.getElementById('settings-open')?.click()}"); page.wait_for_timeout(1500); page.evaluate("()=>{const s=card().shadowRoot.getElementById('settings-map-section');s.open=true;card().shadowRoot.getElementById('gr-engine-terrain').click();setTimeout(()=>card().shadowRoot.querySelector('[data-field=theme]').scrollIntoView(),400)}"); page.wait_for_timeout(1500); snap(page, "g-4-einstellung"); page.evaluate("()=>{const s=card().shadowRoot;for(const d of s.querySelectorAll('dialog[open]'))d.close();s.getElementById('gr-engine-terrain').click()}")
            page.evaluate("card()._setMapDisplayMode('fullscreen',{persist:false})"); page.wait_for_timeout(1500); VIEWS = {"alpen": "center:[11.1,47.35],zoom:8,", "harz": "center:[10.6,51.75],zoom:9,", "deutschland": "center:[10.4,51],zoom:5,", "kueste": "center:[9.96,53.83],zoom:8,", "nah": "center:[10.62,51.8],zoom:11.5,"}
            LIGHT = "t=>M.mapEngineView(card()).map.setLighting(t)"
            for theme in ("mitternacht", "meteo-light", "aurora-color", "bronze"):
                choose(page, "theme", theme)
                for name, at in VIEWS.items(): page.evaluate("()=>raw().jumpTo({%spitch:0,bearing:0})" % at); page.wait_for_timeout(6000); snap(page, f"g-{theme}-{name}"); page.evaluate(LIGHT, "day"); page.wait_for_timeout(1500); snap(page, f"g-{theme}-{name}-tag")
            gap = page.evaluate("()=>{const a=card()._map.attributionControl.getContainer().getBoundingClientRect(),b=card().shadowRoot.getElementById('map-recenter').getBoundingClientRect();return a.top-b.bottom}"); check(gap >= 0, f"14 Quellenzeile verdeckt den Standortknopf nicht ({gap:.0f} px Abstand)"); snap(page, "g-fuss")
            choose(page, "theme", "mitternacht"); choose(page, "terrain", "off"); page.evaluate("()=>raw().jumpTo({%s pitch:0})" % VIEWS["harz"]); page.wait_for_timeout(4000); snap(page, "g-aus"); s = scene(); check(not s["shading"] and not s["terrainActive"] and "GeoBasis" not in page.evaluate("card()._map.attributionControl.getContainer().textContent"), f"14 Aus: {s}")
            choose(page, "terrain", "3d"); page.wait_for_timeout(1500); check(scene()["terrainActive"], "14 3D an")
            for name in ("alpen", "harz"):
                for ratio in (1, 2): page.evaluate("([o,r])=>{M.mapEngineView(card()).map.setScene({exaggeration:r});raw().jumpTo({...o,pitch:62,bearing:-15})}", [{"center": [11.1, 47.35] if name == "alpen" else [10.6, 51.75], "zoom": 8.6 if name == "alpen" else 9.6}, ratio]); page.wait_for_timeout(7000); snap(page, f"g-3d-{name}-{ratio}")
            # Kameras bleiben gekoppelt, die Karte wandert nicht von selbst
            page.evaluate("()=>{M.mapEngineView(card()).map.setScene({exaggeration:1});raw().jumpTo({center:[11.1,47.35],zoom:8,pitch:50,bearing:0})}"); page.wait_for_timeout(4000); a = cam(page); page.wait_for_timeout(3000); d = cam(page); check(abs(a["lng"] - d["lng"]) < 1e-4 and abs(a["zoom"] - d["zoom"]) < 1e-3, f"14 Ruhe über dem Gebirge {a} {d}")
            page.evaluate("raw().panBy([90,120],{duration:500},{originalEvent:{}})"); page.wait_for_timeout(2500); e = cam(page); check(abs(e["lng"] - e["l"][0]) < .02 and abs(e["lat"] - e["l"][1]) < .02 and abs(e["zoom"] - d["zoom"]) < .1, f"14 Verschieben in 3D {e}"); page.evaluate("card()._map.zoomIn()"); page.wait_for_timeout(2000); f = cam(page); check(abs(f["zoom"] + 1 - f["l"][2]) < .15, f"14 Zoomtaste in 3D {f}")
            for theme in ("aurora-color", "graphit"): choose(page, "theme", theme); page.wait_for_timeout(5000); check(scene()["terrainActive"], f"14 3D übersteht Stilwechsel {theme}")
            choose(page, "terrain", "shade"); page.wait_for_timeout(1500); check(not scene()["terrainActive"], "14 3D aus, Schattierung an"); page.evaluate("()=>raw().jumpTo({center:[139.7,35.7],zoom:7,pitch:0})"); page.wait_for_timeout(3000); snap(page, "g-japan"); bad = [e for e in page.errors if e != "Object" and "blitzortung-setup.js" not in e]; check(not bad, f"14 Keine Fehler {bad[:4]}")
            sys.exit(bool(stand.failures))
        if "--wolken" in sys.argv:  # nur Bilder der Gewitterwolken im Handyformat
            page = open_(b, 412, 915, has_touch=True, is_mobile=True, device_scale_factor=2); choose(page, "engine", "pme"); running(page); page.evaluate("card()._setMapDisplayMode('fullscreen',{persist:false})"); page.wait_for_timeout(1500)
            for name, cam_ in (("fern", "zoom:5,pitch:0"), ("mitte", "zoom:6.2,pitch:0"), ("nah", "zoom:7.4,pitch:0"), ("geneigt", "zoom:6.2,pitch:58"), ("geneigt-nah", "zoom:7.2,pitch:62")): page.evaluate("()=>raw().jumpTo({center:[10.2,53.9],bearing:0,%s})" % cam_); page.wait_for_timeout(8000); snap(page, "w-" + name); print(name, page.evaluate("JSON.stringify(M.mapEngineView(card()).map.getDiagnostics().layers.storms)")[:200])
            for i in range(1100):
                e = page.evaluate("M.mapEngineView(card()).map.getDiagnostics().layers.lightning.effect")
                if e["kind"]: snap(page, "w-blitz")
                if e["atmospheric"] + e["shown"] >= 3: print("nach", i / 4, "s"); break
                page.wait_for_timeout(250)
            page.evaluate("M.mapEngineView(card()).map.updateLayer('lightning', { options: { effectPhase: 0.06 } })")
            page.wait_for_timeout(2500); snap(page, "w-blitz")
            print("geblitzt", e); check(e["atmospheric"] + e["shown"] > 0, "Es blitzt in den Wolken")
            sys.exit(bool(stand.failures))
        page = open_(b); check(status(page) == "Installiert, nicht eingeschaltet.", f"2 {status(page)}"); own = page.evaluate("card()._renderedMapClusters.map(c=>c.count).sort((a,b)=>a-b)")
        choose(page, "engine", "pme"); state = running(page); check(bool(state), f"3 PME zeichnet: {status(page)} {page.evaluate('st()')}")
        if not state: print(page.log[-8:], page.errors[-5:]); raise SystemExit(1)
        osm.clear(); page.wait_for_timeout(3000); snap(page, "02-pme"); check(not osm, "3 Keine Anfragen an die bisherige Grundkarte")
        c = cam(page); check(abs(c["zoom"] + 1 - c["l"][2]) < .01 and abs(c["lng"] - c["l"][0]) < 1e-3, f"3 Gleicher Ausschnitt wie zuvor {c}")
        mine = page.evaluate("M.mapEngineView(card()).map.getClusters().map(c=>c.count).sort((a,b)=>a-b)"); check(mine == own and len(own) > 0, f"3 Gleiche Cluster: {own} / {mine}")
        page.evaluate("()=>{window.saved=[...card()._renderedMapClusters].sort((a,b)=>b.distance-a.distance)[0];card()._map.zoomIn()}"); page.wait_for_timeout(900); d = cam(page); check(abs(d["zoom"] - c["zoom"] - 1) < .02, f"4 Zoomtaste führt die PME-Karte: {c['zoom']:.2f} → {d['zoom']:.2f}")
        page.evaluate("card()._focusCluster(saved)"); page.wait_for_timeout(2500); f = cam(page); check(math.hypot(f["lng"] - d["lng"], f["lat"] - d["lat"]) > .05 and abs(f["lng"] - f["l"][0]) < .01, f"4 Cluster-Navigation fliegt mit {d} {f}"); snap(page, "03-cluster")
        page.evaluate("raw().jumpTo({center:[10.6,54.1],zoom:7.3,bearing:40})"); page.wait_for_timeout(600); g = cam(page); check(abs(g["l"][0] - 10.6) < .01 and g["l"][2] == 8 and abs(g["zoom"] - 7.3) < .01 and abs(g["bearing"] - 40) < .1, f"4 Kartenmodell folgt der PME, ohne sie zurückzuziehen {g}")
        page.locator("gewitterradar-card").locator("[data-gr-engine-action=north]").click(); page.wait_for_timeout(1300); check(abs(cam(page)["bearing"]) < .1, "4 Nordtaste"); page.locator("gewitterradar-card").locator("[data-gr-engine-action=tilt]").click(); page.wait_for_timeout(1500); check(cam(page)["pitch"] > 50, "4 Neigen"); snap(page, "04-geneigt")
        for theme in ("platin", "meteo-dark", "aurora-color", "horizont"): choose(page, "theme", theme); page.wait_for_timeout(1800); check(page.evaluate("M.mapEngineView(card()).map.themeId") == theme, f"5 Kartenstil {theme}"); snap(page, f"05-stil-{theme}")
        choose(page, "theme", "mitternacht"); sky = page.evaluate("()=>{const s=M.mapEngineView(card()).map.getSky();return {a:s.active,r:s.reason,sun:!!s.sun,moon:!!s.moon,stars:!!s.stars,figures:s.stars?.figures?.length??0}}"); check(sky["a"] and (sky["sun"] or sky["moon"] or sky["stars"]), f"6 Himmel für jetzt: {sky}")
        page.locator("gewitterradar-card").locator("[data-gr-engine-action=look]").click(); page.wait_for_timeout(4000); snap(page, "06-himmel"); check(cam(page)["pitch"] > 80, "6 Blick zum Himmel"); page.locator("gewitterradar-card").locator("[data-gr-engine-action=look]").click(); page.wait_for_timeout(2000)
        choose(page, "stars", "off"); check(page.evaluate("M.mapEngineView(card()).map.getSky().stars") is None, "6 Sterne aus"); choose(page, "sky", "off"); check(page.evaluate("M.mapEngineView(card()).map.getSky().active") is False and page.evaluate("card().shadowRoot.querySelector('[data-field=stars]').hidden"), "6 Himmel aus"); choose(page, "sky", "on"); choose(page, "stars", "figures")
        # Wetterebenen: freigegebene Antworten, wie sie die Module von GewitterRadar halten (erfunden)
        page.evaluate("""async()=>{const now=Date.now(),iso=m=>new Date(now+m*6e4).toISOString(),lo=Array.from({length:21},(_,i)=>4+i*.6),la=Array.from({length:17},(_,i)=>49+i*.5),n=lo.length*la.length,grid={crs:'EPSG:4326',layout:'row_major_south_first',cyclic:false,longitudes:lo,latitudes:la,valid_mask:Array(n).fill(1)},base={id:'x',model:'ERFUNDEN',model_run:iso(-300),valid_at:iso(-5),valid_until:iso(60),provenance:{provider_id:'x',attribution:'ERFUNDEN'},deadline:now+36e5,coverage:{crs:'EPSG:4326'}};
          const c=card(),h=c._hass;c._weatherWindState();c._weatherTemperatureState();Object.assign(c.__weatherWind,{field:{...base,unit:'m/s',height_m:10,grid:{...grid,u:Array(n).fill(7),v:Array(n).fill(4)}}});c.__weatherWind.config={...c.__weatherWind.config,visible:true,enabled:true,colorField:true};
          Object.assign(c.__weatherTemperature,{field:{...base,unit:'K',height_m:2,grid:{...grid,values:Array.from({length:n},(_,i)=>270+i%21)},advection:{status:'unavailable'}}});c.__weatherTemperature.config={...c.__weatherTemperature.config,visible:true,surface:true,advection:false};
          const answer=await h.callWS({type:'weather_router/consumer/resolve_mosaic',contract_version:2,capability:'weather.precipitation.radar',context:{west:5,south:50,east:14,north:57,crs:'EPSG:4326'}});const r=c._weatherRadarState();r.enabled=true;r.v2Snapshot=answer}"""); page.wait_for_timeout(5000)
        ids = page.evaluate("M.mapEngineView(card()).map.listLayers().map(l=>l.id)"); check({"lightning", "radar", "windflow", "temperature"} <= set(ids), f"7 Radar, Wind und Temperatur: {ids}"); check("Windfarben" in status(page), f"7 Fehlendes wird benannt: {status(page)}"); snap(page, "07-wetter")
        page.evaluate("()=>{window.runs=st().applied;window.first=document.querySelector('x')}"); page.wait_for_timeout(5000); check(page.evaluate("st().applied===runs"), "7 Unveränderte Wetterdaten werden fünf Sekunden lang nicht neu aufgebaut (Befund Video 28.12.)")
        # Neuer Radarausschnitt: Das alte Bild bleibt, bis das neue geladen ist
        page.evaluate("""async()=>{const c=card(),r=c._weatherRadarState(),V=M.mapEngineView(c).map,g=raw();window.gap=0;window.both=0;window.watch=setInterval(()=>{const on=['pme-radar','pme-radar-next'].filter(i=>g.getLayer(i)&&g.getPaintProperty(i,'raster-opacity')>.05);if(!on.length)gap++;if(g.getLayer('pme-radar')&&g.getLayer('pme-radar-next'))both++},30);r.v2Snapshot=structuredClone(r.v2Snapshot);r.v2Snapshot.layers[0].tile_url+='&neu=1'}"""); page.wait_for_timeout(9500); r = page.evaluate("()=>{clearInterval(watch);return [gap,both,['pme-radar','pme-radar-next'].filter(i=>raw().getLayer(i))]}"); check(r[0] == 0 and r[1] > 0 and len(r[2]) == 1, f"7 Neues Radarbild ohne leere Karte {r}")
        # Satellitenwolken aus dem Ebenenmenü (erfundene Kacheln)
        page.evaluate("()=>{const g=card()._weatherGenericState('weather.satellite.clouds');Object.assign(g,{enabled:true,status:'ready',naturalOpacity:.5,source:{url:'https://maps.dwd.de/geoserver/dwd/wms?bbox={bbox-epsg-3857}',size:256,minZoom:0,maxZoom:8,bounds:null}})}"); page.wait_for_timeout(2500); check(page.evaluate("!!raw().getLayer('gr-satellite')"), "7 Satellitenwolken"); choose(page, "theme", "platin"); page.wait_for_timeout(3500); check(page.evaluate("!!raw().getLayer('gr-satellite')"), "7 Satellitenwolken nach Stilwechsel"); choose(page, "theme", "mitternacht"); page.evaluate("()=>{card()._weatherGenericState('weather.satellite.clouds').enabled=false}"); page.wait_for_timeout(1800); check(not page.evaluate("!!raw().getLayer('gr-satellite')"), "7 Satellitenwolken aus")
        page.evaluate("()=>{const c=card();c._weatherRadarState().enabled=false;c.__weatherWind.config={...c.__weatherWind.config,visible:false};c.__weatherTemperature.config={...c.__weatherTemperature.config,visible:false}}"); page.wait_for_timeout(1800); ids = page.evaluate("M.mapEngineView(card()).map.listLayers().map(l=>l.id)"); check(set(ids) == {"lightning", "storms"}, f"7 Ausgeschaltete Ebenen verschwinden: {ids}")
        # Gewitterwolken: nur an gemeldeten Blitzen, als Illustration benannt
        page.evaluate("raw().jumpTo({center:[card()._home().lon,card()._home().lat],zoom:7,pitch:0,bearing:0})"); page.wait_for_timeout(9000); snap(page, "20-wolken-oben"); check(page.evaluate("/Illustration/.test(card()._map.attributionControl.getContainer().textContent)"), "7 Gewitterwolken als Illustration benannt"); page.evaluate("raw().jumpTo({pitch:58,zoom:7})"); page.wait_for_timeout(9000); snap(page, "21-wolken-geneigt"); page.evaluate("raw().jumpTo({pitch:0,zoom:5})"); page.wait_for_timeout(9000); snap(page, "22-wolken-fern"); page.wait_for_function("(() => { const e = M.mapEngineView(card()).map.getDiagnostics().layers.lightning.effect; return e.shown + e.atmospheric > 0; })()", timeout=90000); l = page.evaluate("M.mapEngineView(card()).map.getDiagnostics().layers.lightning"); check((l["activity"] or {}).get("level", 0) > 0 if isinstance(l["activity"], dict) else l["activity"], f"7 Blitze in den Wolken: {str(l)[:260]}"); print("     Wolken", page.evaluate("JSON.stringify(M.mapEngineView(card()).map.getDiagnostics().layers.storms||null)")[:300])
        # Eine Wolke bleibt beim Zoomen dieselbe und wächst mit
        KEY = "()=>M.mapEngineStorms(card()).map(c=>[c.id,c.form,c.bearing,Math.round(c.radiusKm)].join()).sort().join(';')"; before = page.evaluate(KEY); seen = []
        for z in (5.2, 6, 6.8, 7.6, 8.4, 7, 5.6): page.evaluate("z=>raw().easeTo({zoom:z,duration:500})", z); page.wait_for_timeout(1900); seen.append(page.evaluate(KEY) == before)
        check(before and all(seen), f"7 Wolken bleiben über sieben Zoomstufen dieselben {seen} {before[:150]}")
        page.evaluate("c=>raw().jumpTo({zoom:11,center:c})", page.evaluate("()=>{const m=card()._mapHistory.at(-1);return [m.lon,m.lat]}")); page.wait_for_timeout(1500); near = page.evaluate("M.mapEngineView(card()).map.listLayers().find(l=>l.id==='storms')?.opacity"); page.evaluate("()=>raw().jumpTo({zoom:7})"); page.wait_for_timeout(2500); check(near == 0 and page.evaluate("M.mapEngineView(card()).map.listLayers().find(l=>l.id==='storms')?.opacity") == 1, f"7 Ganz nah ausgeblendet ({near}), danach wieder da")
        # Geneigt liegen Ortsnamen unter den Wolken, in der Draufsicht darüber
        ORDER = "()=>{const i=raw().getStyle().layers.map(l=>l.id),n=i.filter(x=>/^(label-|pme-places)/.test(x)).map(x=>i.indexOf(x));return !n.length?'keine':n.every(x=>x<i.indexOf('pme-anchor-atmosphere'))?'unter':n.every(x=>x>i.indexOf('pme-anchor-atmosphere'))?'über':'gemischt'}"
        got = []
        for p in (50, 20, 36, 60, 37, 20): page.evaluate("p=>raw().jumpTo({pitch:p})", p); page.wait_for_timeout(400); got.append(page.evaluate(ORDER))
        check(got[1:] == ["über", "über", "unter", "unter", "über"], f"7 Ortsnamen je Neigung 50/20/36/60/37/20: {got}"); page.evaluate("()=>raw().jumpTo({pitch:0})"); page.wait_for_timeout(1500)
        choose(page, "storms", "off"); page.wait_for_timeout(1500); check(not page.evaluate("M.mapEngineView(card()).map.hasLayer('storms')||/Illustration/.test(card()._map.attributionControl.getContainer().textContent)"), "7 Gewitterwolken aus"); choose(page, "storms", "on")
        for d in ("fast", "high", "auto"): choose(page, "detail", d); page.wait_for_timeout(900); print("     Darstellung", d, page.evaluate("raw().getPixelRatio()"))
        # Rückfall und Aus
        page.evaluate("()=>{const g=raw().painter.context.gl;window.lose=g.getExtension('WEBGL_lose_context');lose.loseContext()}"); ok = page.evaluate("until(()=>st().phase==='failed',20000)"); check(bool(ok) and page.evaluate("getComputedStyle(card()._map.getPane('mapPane')).visibility") == "visible" and page.evaluate("card()._map.hasLayer(card()._baseTileLayer)&&card()._map.dragging.enabled()"), f"8 Grafik weg: bisherige Karte übernimmt. {status(page)}"); snap(page, "08-rueckfall")
        page.locator("gewitterradar-card").locator("[data-engine-retry]").evaluate("b=>b.click()"); check(bool(running(page)), "8 Erneut verbinden"); choose(page, "engine", "own"); page.wait_for_timeout(800); check(page.evaluate("card().shadowRoot.querySelectorAll('.gr-map-engine,.gr-map-engine-bar').length") == 0 and page.evaluate("card()._map.dragging.enabled()&&card()._map.options.touchZoom!==false"), "8 Ausgeschaltet: alles wie zuvor")
        choose(page, "engine", "pme"); check(bool(running(page)), "9 Wieder an"); page.evaluate("()=>{window.kept=card();window.par=kept.parentNode;kept.remove()}"); page.wait_for_timeout(700); check(page.evaluate("M.mapEngineState(kept).phase") == "off", "9 Ansicht verlassen: PME-Karte beendet"); page.evaluate("par.append(kept)"); check(bool(running(page)), "9 Zurück: PME zeichnet wieder")
        bad = [e for e in page.errors if e != "Object" and "blitzortung-setup.js" not in e]; told = [l for l in page.log if re.search("Kartenengine|map-engine", l)]; check(not bad and not told, f"Keine Fehler: {bad[:3]} {told[:3]}"); page.context.close()
        # Handy: Finger
        page = open_(b, 412, 915, has_touch=True, is_mobile=True, device_scale_factor=2); page.evaluate("card().shadowRoot.getElementById('map').scrollIntoView({block:'center'})"); page.wait_for_timeout(800)
        old = "({getCanvas:()=>card()._map.getContainer()})"; at = "()=>{const m=card()._map,c=m.getCenter();return [m.getZoom(),c.lng]}"
        for n in range(3): f = page.evaluate(at); page.evaluate(phantom(old), {"moves": [[.5, .7, .8 if n % 2 == 0 else .3, .65]], "keep": n > 0}); page.wait_for_timeout(1500); g = page.evaluate(at); check(f[0] == g[0] and abs(g[1] - f[1]) > .1, f"10 Bisherige Karte, Berührung {n + 1} nach dem Drei-Finger-Screenshot: Zoom {f[0]} → {g[0]}, Länge {g[1] - f[1]:+.2f}°")
        choose(page, "engine", "pme"); check(bool(running(page)), "10 Handy"); page.evaluate("card().shadowRoot.getElementById('map').scrollIntoView({block:'center'})"); page.wait_for_timeout(2500); snap(page, "10-handy")
        f = cam(page); page.evaluate(phantom("raw()"), {"moves": [[.5, .7, .8, .65]]}); page.wait_for_timeout(1500); g = cam(page); check(abs(g["zoom"] - f["zoom"]) < .01 and abs(g["bearing"]) < .1 and abs(g["lng"] - f["lng"]) > .02, f"10 Nach dem Drei-Finger-Screenshot verschiebt ein Finger: Zoom {f['zoom']:.2f} → {g['zoom']:.2f}")
        page.evaluate(phantom("raw()"), {"moves": [[.4, .6, .25, .6], [.6, .6, .75, .6]], "keep": True}); page.wait_for_timeout(1500); h = cam(page); check(h["zoom"] > g["zoom"] + .4, "10 Zwei Finger zoomen")
        box = page.evaluate("()=>{const r=raw().getCanvas().getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}"); cdp = page.context.new_cdp_session(page); pts = lambda a: [{"x": box[0] + 70 * math.cos(a), "y": box[1] + 70 * math.sin(a), "id": 0}, {"x": box[0] - 70 * math.cos(a), "y": box[1] - 70 * math.sin(a), "id": 1}]
        page.evaluate("()=>{window.__on=new Map()}"); cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": pts(0)})
        for k in range(1, 25): cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": pts(k * math.pi / 72)}); page.wait_for_timeout(16)
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []}); page.wait_for_timeout(900); check(abs(cam(page)["bearing"]) > 20, f"10 Zwei Finger drehen: {cam(page)['bearing']:.0f}°"); snap(page, "11-handy-gedreht")
        page.evaluate("card()._setMapDisplayMode('fullscreen',{persist:false})"); page.wait_for_timeout(2500); c = page.evaluate("()=>{const a=raw().getCanvas().getBoundingClientRect(),m=card().shadowRoot.getElementById('map').getBoundingClientRect();return [a.width,a.height,m.width,m.height]}"); check(abs(c[0] - c[2]) < 2 and abs(c[1] - c[3]) < 2 and c[3] > 700, f"11 Vollbild füllt die Karte {c}"); snap(page, "12-handy-vollbild"); page.evaluate("card()._setMapDisplayMode('standard',{persist:false})"); page.wait_for_timeout(800)
        page.evaluate("()=>{card().shadowRoot.getElementById('settings-open')?.click()}"); page.wait_for_timeout(1500); page.evaluate("()=>{const s=card().shadowRoot.getElementById('settings-map-section');s.open=true;s.scrollIntoView()}"); page.wait_for_timeout(1500);
        # Eigene Auswahl statt des Android-Felds
        snap(page, "13-handy-einstellungen"); picker(page); page.context.close()
    print(len(stand.failures), "Fehler"); sys.exit(bool(stand.failures))
finally: stand.end("--keep" in sys.argv)
