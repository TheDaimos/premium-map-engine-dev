"""Weather Station Premium und PME zusammen in einem echten Home Assistant (Auftrag PME-01, Abschnitt 9).

Aufruf: wsp.py <Checkout der Wetterstation> [--shots Ordner] [--keep] [--labor]   (--labor: nur Laboratory und Vergleich; --gesten: nur Drehen mit zwei Fingern)
        --von <Ordner premium_map_engine einer älteren Fassung>: nur die Aktualisierung
Echt: Home Assistant, beide Integrationen aus ihren Paketen, Browser, Karten. Nachgestellt: WeatherRouter (router_stub, erfundene
Antworten) und, wo tiles.openfreemap.org nicht erreichbar ist, die Grundkarte (ersatzkarte). Kein Ersatz für die Prüfung auf Geräten.
"""
import re, sys, urllib.parse
from playwright.sync_api import sync_playwright
import ersatzkarte, router_stub
from finger import phantom
from stand import *

wsp = pathlib.Path(sys.argv[1]); shots = pathlib.Path(sys.argv[sys.argv.index("--shots") + 1]) if "--shots" in sys.argv else None
online = ersatzkarte.reachable(); print("Grundkarte:", "OpenFreeMap" if online else "Ersatzkacheln aus Natural Earth"); print("WeatherRouter: nachgestellt, Werte erfunden")
stand = Stand("weather_router:\n", 53.833, 9.96); check = stand.check
stand.copy(wsp / "custom_components/weather_station_premium", "weather_station_premium"); stand.copy(pathlib.Path(__file__).parent / "router_stub", "weather_router")
version = (wsp / "VERSION").read_text().split()[0]


def dwd(route):
    q = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(route.request.url).query)); w, s, e, n = map(float, q["bbox"].split(","))
    route.fulfill(status=200, headers={"Access-Control-Allow-Origin": "*"}, content_type="image/png", body=router_stub.tile(w, s, e, n, int(q["width"]), int(q["height"])))
def prepare(c):
    c.route("https://maps.dwd.de/**", dwd)
    if not online: ersatzkarte.install(c)
JS = "window.find=" + FIND + ";window.wait=ms=>new Promise(r=>setTimeout(r,ms));window.card=()=>find('weather-station-premium');window.slotOf=()=>card().shadowRoot.querySelector('[data-fk-map-slot]')||card().shadowRoot.querySelector('[data-dwd-map-slot]');" + """
window.press=(data)=>{const b=document.createElement('button');Object.assign(b.dataset,data);card().shadowRoot.querySelector('.menubox').append(b);b.click();b.remove()};
window.until=async(f,ms=60000)=>{const t=performance.now();while(performance.now()-t<ms){const v=f();if(v)return v;await wait(150)}return null};
window.region=async()=>{press({fachkarte:'region'});await until(()=>slotOf()?.dataset.mapState==='ready'&&slotOf().dataset.mapEngine);await wait(1500);slotOf()?.scrollIntoView({block:'center'});return state()};
window.settings=async()=>{press({aieTab:'settings'});await until(()=>card().shadowRoot.querySelector('[data-map-engine-setting]'));await wait(1200);const x=card().shadowRoot.querySelector('[data-map-engine-setting]');x.scrollIntoView({block:'center'});return x.querySelector('.wsp-map-engine-state').innerText.trim()};
window.lage=()=>card().shadowRoot.querySelector('.wsp-map-engine-state')?.innerText.trim();
window.state=()=>{const s=slotOf();return {map:s?.dataset.mapState,engine:s?.dataset.mapEngine,foot:s?._foot?.innerText??'',credits:s?._credits?.innerText??'',canvases:count()}};
window.count=()=>{let n=0;const f=(r)=>{for(const e of r.querySelectorAll('*')){if(e.localName==='canvas'&&e.classList.contains('maplibregl-canvas'))n++;if(e.shadowRoot)f(e.shadowRoot)}};f(document);return n};
window.close_=()=>{const m=card()?.shadowRoot?.querySelector('.menu');if(m?.open){m.querySelector('[data-close-menu]')?.click();if(m.open)m.close()}};
window.begin=async()=>{await until(()=>card()?.shadowRoot?.querySelector('.menubox'),60000);for(let i=0;i<6;i++){await wait(900);close_()}};
"""
START = "localStorage.setItem('wsp.welcome.v3.8.seen','1');"
def station(browser, width=1280, height=1000, path="/wetter-karte/0", **ctx):
    page = stand.page(browser, path, width, height, START, prepare, **ctx); stand.confirm_port(page); page.evaluate(JS)
    page.evaluate("begin()"); return page
def snap(page, name):
    if shots: shots.mkdir(parents=True, exist_ok=True); page.wait_for_timeout(900); page.screenshot(path=str(shots / f"{name}.png"))
def switch(page, to): page.locator("weather-station-premium").locator(f"[data-aie-map-engine={to}]").click()
def ws(page, message): return page.evaluate("(m)=>card()._rawHass.callWS(m)", message)
def overview(page): return ws(page, {"type": "premium_map_engine/admin/overview"})
def pick(lab, name): return lab.locator('label.field').filter(has=lab.page.get_by_text(name, exact=True)).locator('select')
def live(page): return [g for g in overview(page)["diagnosis"]["groups"] if g["level"] == "E" and g["state"] == "active"]
def counts(page): got = ws(page, {"type": "weather_router/pruefung", "reset": True}); got.pop("opera_tile", None); return got
def clean(page, label):
    """„Object“ und showModal kommen aus Home Assistant und aus der unfertigen Ersteinrichtung der Wetterstation (so auch in 3.8.65), nicht aus den Karten."""
    ours = [e for e in page.errors if e.strip() != "Object" and "showModal" not in e]; told = [l[:260] for l in page.log if "ABGELEHNT" in l and re.search("map-engine|premium_map_engine|pme-", l)]; check(not ours and not told, f"{label}: keine Skriptfehler {ours[:3]} {told[:2]}")
    others = [l[:200] for l in page.log if "ABGELEHNT" in l]; others and print("     andere Meldungen:", others[:3])



def board(b):
    page = station(b, path="/weather-station-premium"); ws(page, {"type": "lovelace/dashboards/create", "url_path": "wetter-karte", "title": "Wetter", "icon": "mdi:weather-cloudy", "show_in_sidebar": True, "require_admin": False, "mode": "storage"})
    ws(page, {"type": "lovelace/config/save", "url_path": "wetter-karte", "config": {"views": [{"title": "Wetter", "type": "panel", "cards": [{"type": "custom:weather-station-premium"}]}]}}); r = page.evaluate("region()"); check(r["engine"] == "own" and r["map"] == "ready", "1 Seitenleisteneintrag: interne Karte zeichnet"); page.context.close()


def upgrade(b):
    """PME 0.10.0 mit laufendem Profil → aktuelle Fassung: Nichts schaltet von selbst um, die Wetterstation zeichnet mit beiden Fassungen."""
    entry = stand.add(PME); page = station(b); page.evaluate("settings()"); switch(page, "pme"); page.evaluate("until(()=>/betriebsbereit/.test(lage()),30000)"); r = page.evaluate("region()"); check(r["engine"] == "pme" and "0.10.0-dev" in r["foot"], f"Aktualisierung: Wetterstation zeichnet schon mit PME 0.10.0: {r['foot'].splitlines()[-1][-60:]}"); snap(page, "20-mit-pme-0100"); clean(page, "PME 0.10.0"); page.wait_for_timeout(16000); page.context.close()
    stand.stop(); stand.unpack(next((ROOT / "dist").glob(f"{PME}-*.zip"))); stand.start(); page = station(b); o = overview(page); p = next(x for x in o["profiles"] if x["id"] == "WSP-DEV"); check(p["active"] == 1 and p["updateAvailable"] and p["newest"] == 2 and o["diagnosis"]["status"] != "fail", f"Nach dem Einspielen: Profil bleibt auf Revision 1, Revision 2 wird angeboten")
    page.evaluate("localStorage.setItem('wsp.map.engine.v1','pme')")
    r = page.evaluate("region()"); check(r["engine"] == "pme" and "0.10.0-dev" in r["foot"], "Alte Revision zeichnet weiter"); ws(page, {"type": "premium_map_engine/admin/activate", "profile": "WSP-DEV", "revision": 2}); page.evaluate("close_()"); page.wait_for_timeout(800); r = page.evaluate("region()"); check(r["engine"] == "pme" and "0.10.4-dev" in r["foot"], "Nach dem Aktivieren zeichnet Revision 2"); clean(page, "Aktualisierung"); page.context.close()


def laboratory(b):
    # Laboratory und Vergleich
    page = stand.page(b, "/premium-map-engine#laboratory", 1440, 1050, "", prepare); stand.confirm_port(page); page.evaluate("window.find=" + FIND); page.wait_for_timeout(2500); lab = page.locator("pme-admin-panel"); ready = lambda: page.wait_for_function("()=>['running','failed'].includes(find('pme-admin-panel').state.lab.status)", timeout=120000)
    lab.get_by_role("button", name="Testkarte starten").click(); ready(); page.wait_for_timeout(5000); L = "find('pme-admin-panel').state.lab"; check(page.evaluate(f"[{L}.status,{L}.card.map.listLayers().length]") == ["running", 5], "Labor: Karte läuft mit fünf Ebenen"); snap(page, "11-labor")
    pick(lab, "Kartenstil").select_option("platin"); lab.get_by_label("Isobaren", exact=True).check(); lab.get_by_label("Landkreise").uncheck(); lab.get_by_label("Warnflächen: Deckkraft").fill("40"); pick(lab, "Ort").select_option("weser"); page.wait_for_timeout(5000)
    got = page.evaluate(f"()=>{{const m={L}.card.map,c=m.getCamera();return [m.themeId,m.listLayers().find(l=>l.id==='warnings').opacity,m.getBaseMap().district,m.hasLayer('synoptic'),c.center.map(v=>+v.toFixed(2))]}}"); check(got == ["platin", 0.4, False, True, [8.48, 53.33]], f"Labor: heller Stil, Deckkraft, Grenzen, Isobaren, Ort Weser {got}"); snap(page, "12-labor-hell")
    lab.get_by_role("button", name="Markierung setzen").click(); box = lab.locator(".stage").bounding_box(); page.mouse.click(box["x"] + box["width"] * 0.3, box["y"] + 160); page.wait_for_timeout(900); check(page.evaluate(f"{L}.marks.length") == 1 and page.evaluate(f"{L}.card.map.hasLayer('marks')"), "Labor: Markierung auf der Karte gesetzt")
    lab.get_by_role("button", name="Vergleich A/B").click(); page.wait_for_timeout(900); pick(lab, "Ort").select_option("kaltenkirchen"); lab.get_by_role("button", name="Vergleich starten").click(); ready(); page.wait_for_timeout(5000); check(page.evaluate(f"{L}.pair.length") == 2, f"Vergleich: beide Karten laufen {page.evaluate(L + '.code')}"); snap(page, "13-vergleich-simulation")
    page.evaluate(f"{L}.pair[0].map.jumpTo({{center:[9.5,53.6],zoom:7.7}})"); page.wait_for_timeout(700); same = page.evaluate(f"{L}.pair.map(e=>[e.map.getCenter().lng.toFixed(3),e.map.getCenter().lat.toFixed(3),e.map.getZoom().toFixed(2),e.map.getCanvas().clientWidth,e.map.getCanvas().clientHeight])"); check(same[0] == same[1], f"Vergleich: gleicher Ausschnitt, gleiche Größe {same[1]}")
    page.evaluate(f"{L}.pair[1].map.jumpTo({{zoom:8.4}})"); page.wait_for_timeout(300); check(page.evaluate(f"{L}.pair[0].map.getZoom().toFixed(1)") == "8.4", "Vergleich: Kopplung wirkt in beide Richtungen"); lab.get_by_label("Gekoppelt bewegen").uncheck(); page.evaluate(f"{L}.pair[0].map.jumpTo({{zoom:6}})"); page.wait_for_timeout(300); check(page.evaluate(f"{L}.pair[1].map.getZoom().toFixed(1)") == "8.4", "Vergleich: entkoppelt unabhängig")
    for i, name in enumerate(("interne Karte der Wetterstation", "PME")):  # 3-Finger-Joe: beide Karten müssen danach mit einem Finger verschieben
        m = f"document.querySelector('body') && {L}.pair[{i}].map"; cam = lambda: page.evaluate(f"()=>{{const m={L}.pair[{i}].map,c=m.getCenter();return [m.getBearing(),m.getZoom(),c.lng]}}"); page.evaluate(f"()=>{{{L}.pair[{i}].map.jumpTo({{zoom:8,bearing:0,pitch:0}})}}"); page.wait_for_timeout(300)
        f = cam(); page.evaluate(phantom(m), {"moves": [[.5, .7, .8, .65]]}); page.wait_for_timeout(1500); g = cam(); check(g[0] == f[0] and abs(g[1] - f[1]) < .01 and abs(g[2] - f[2]) > .02, f"Nach dem Drei-Finger-Screenshot verschiebt ein Finger ({name}): Zoom {f[1]:.2f} → {g[1]:.2f}, Länge {g[2] - f[2]:+.2f}°")
        f = cam(); page.evaluate(phantom(m), {"moves": [[.4, .6, .25, .6], [.6, .6, .75, .6]], "keep": True}); page.wait_for_timeout(1500); g = cam(); check(g[1] > f[1] + .4, f"Zwei Finger zoomen danach ({name}): {f[1]:.2f} → {g[1]:.2f}")
    lab.get_by_label("Gekoppelt bewegen").check(); lab.get_by_label("Echte Wetterdaten").check(); page.wait_for_timeout(1500); ready(); page.wait_for_timeout(8000); r = page.evaluate(f"()=>[{L}.status,{L}.facts?.stations?.length,{L}.facts?.warnings?.length,{L}.pair[1].card.map.hasLayer('radar'),!!{L}.pair[0].map.getLayer('wsp-radar')]"); check(r == ["running", 3, 1, True, True], f"Vergleich mit Daten der Wetterstation: {r}"); snap(page, "14-vergleich-router")
    check(page.evaluate("localStorage.getItem('wsp.dwd.map.style.v1')") is None and page.evaluate("localStorage.getItem('wsp.map.engine.v1')") is None, "Labor ändert keine Einstellung der Wetterstation"); lab.get_by_role("button", name="Übersicht").click(); page.wait_for_timeout(1500)
    left = page.evaluate("()=>find('pme-admin-panel').call('admin/overview').then(o=>o.diagnosis.groups.filter(g=>g.level==='E'&&g.state==='active'&&['verwaltung','labor-vergleich'].includes(g.instance)).length)"); check(left == 0, "Labor verlassen: alle Karten abgemeldet"); clean(page, "Labor"); page.context.close()
    page = stand.page(b, "/premium-map-engine#laboratory", 412, 915, "", prepare, has_touch=True, is_mobile=True, device_scale_factor=2); stand.confirm_port(page); page.evaluate("window.find=" + FIND); page.wait_for_timeout(2500); lab = page.locator("pme-admin-panel"); lab.get_by_role("button", name="Vergleich A/B").click(); page.wait_for_timeout(900); lab.get_by_role("button", name="Vergleich starten").click()
    page.wait_for_function("()=>['running','failed'].includes(find('pme-admin-panel').state.lab.status)", timeout=120000); page.wait_for_timeout(4000); page.evaluate(f"{L}.stage.scrollIntoView()"); snap(page, "15-vergleich-handy"); lab.get_by_role("button", name="B", exact=True).click(); page.wait_for_timeout(1200); check(page.evaluate(f"{L}.pair[1].map.getCanvas().clientHeight") > 400, "Handy: eine Karte in voller Höhe"); page.evaluate(f"{L}.stage.scrollIntoView()"); snap(page, "16-vergleich-handy-b")
    wide = page.evaluate("()=>{const p=find('pme-admin-panel');return [p.scrollWidth,p.clientWidth]}"); check(wide[0] <= wide[1], f"Handy: kein seitliches Verschieben {wide}"); clean(page, "Labor Handy"); page.context.close()


def gestures(b):
    """Echte Berührungen über den Browser: Drehen und Zoomen mit zwei Fingern in der Wetterstation, je Engine."""
    import math
    for engine in ("own", "pme"):
        page = station(b, 412, 915, has_touch=True, is_mobile=True, device_scale_factor=2); page.evaluate("settings()")
        if engine == "pme": switch(page, "pme"); page.evaluate("until(()=>/betriebsbereit/.test(lage()),30000)")
        for place in ("Fachkarte", "Wetter-Meldungen"):
            if place == "Fachkarte": page.evaluate("region()")
            else: page.evaluate("close_()"); page.wait_for_timeout(700); page.evaluate("card().shadowRoot.querySelector('[data-dwd-messages]')?.click()"); page.evaluate("until(()=>card().shadowRoot.querySelector('[data-dwd-map-slot]')?.dataset.mapState==='ready',60000)"); page.wait_for_timeout(1500)
            page.evaluate("async()=>{const u=performance.getEntriesByType('resource').map(r=>r.name).find(n=>/map-engine\\.js/.test(n));window.E=await import(u);window.raw=()=>{const e=E.engineMap(card());return e?.getCanvas?e:e?.map}}")
            got = page.evaluate("()=>{const m=raw(),c=m?.getCanvas();if(!c)return null;c.scrollIntoView({block:'center'});const r=c.getBoundingClientRect();return {box:[r.left,r.top,r.width,r.height],touch:getComputedStyle(c).touchAction,rot:m.touchZoomRotate.isEnabled(),sperre:m.touchZoomRotate._rotationDisabled??null,bearing:m.getBearing(),zoom:m.getZoom()}}")
            check(bool(got) and got["touch"] == "none", f"{place} ({engine}): Karte gehört die Berührung")
            if not got: continue
            page.wait_for_timeout(300); x, y, w, h = got["box"]; cx, cy = x + w / 2, y + h / 2; cdp = page.context.new_cdp_session(page)
            pts = lambda a, r=70: [{"x": cx + r * math.cos(a), "y": cy + r * math.sin(a), "id": 0}, {"x": cx - r * math.cos(a), "y": cy - r * math.sin(a), "id": 1}]
            cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": pts(0)})
            for k in range(1, 25): cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": pts(k * math.pi / 72)}); page.wait_for_timeout(16)
            cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []}); page.wait_for_timeout(900)
            turned = page.evaluate("raw().getBearing()"); check(abs(turned) > 20 if engine == "pme" else turned == 0, f"{place}, {'PME dreht mit zwei Fingern' if engine == 'pme' else 'interne Karte bleibt nach Norden'}: {turned:.0f}°")
        page.context.close()


try:
    if "--von" in sys.argv: stand.copy(sys.argv[sys.argv.index("--von") + 1], PME)
    if "--labor" in sys.argv or "--gesten" in sys.argv: stand.unpack(next((ROOT / "dist").glob(f"{PME}-*.zip")))
    stand.start(); stand.onboard(); stand.add("weather_station_premium", {"show_sidebar_panel": True})
    with sync_playwright() as p:
        b = p.chromium.launch(args=ARGS)
        if "--von" in sys.argv: board(b); upgrade(b); print(len(stand.failures), "Fehler"); sys.exit(bool(stand.failures))
        if "--gesten" in sys.argv: stand.add(PME); board(b); gestures(b); print(len(stand.failures), "Fehler"); sys.exit(bool(stand.failures))
        if "--labor" in sys.argv: stand.add(PME); laboratory(b); print(len(stand.failures), "Fehler"); sys.exit(bool(stand.failures))
        # Die Karte steht in einem gewöhnlichen Dashboard, wie auf einem echten System; der eigene Seitenleisteneintrag wird einmal mitgeprüft.
        board(b)
        # 1 Ohne PME
        page = station(b); r = page.evaluate("region()"); check(r["map"] == "ready" and r["engine"] == "own" and "Premium Map" not in r["foot"], f"1 Ohne PME: interne Karte zeichnet ({r['foot'].splitlines()[0]})"); base_calls = counts(page); page.evaluate("close_()")
        page.wait_for_timeout(600); check(page.evaluate("count()") == 0, "1 Ohne PME: Schließen räumt die Karte weg")
        s = page.evaluate("settings()"); check(s == "Nicht installiert", f"1 Einstellungen melden: {s}"); snap(page, "01-ohne-pme-einstellungen")
        switch(page, "pme"); page.wait_for_timeout(1500); r = page.evaluate("region()"); check(r["engine"] == "own" and r["map"] == "ready", "1 Eingeschaltet, aber nicht installiert: interne Karte, keine Störung"); page.evaluate("localStorage.removeItem('wsp.map.engine.v1')"); clean(page, "1"); page.context.close()
        stand.stop(); stand.unpack(next((ROOT / "dist").glob(f"{PME}-*.zip"))); stand.start(); entry = stand.add(PME)
        # 2 Installiert, aus
        page = station(b); s = page.evaluate("settings()"); check(s == "Installiert, aber nicht aktiviert", f"2 {s}"); check(json.loads((ROOT / "custom_components" / PME / "manifest.json").read_text())["version"] in page.evaluate("card().shadowRoot.querySelector('[data-map-engine-status]').innerText"), "2 Installierte PME-Version wird angezeigt"); snap(page, "02-installiert-aus")
        counts(page); r = page.evaluate("region()"); own_calls = counts(page); check(r["engine"] == "own" and not [x for x in overview(page)["diagnosis"]["sessions"] if x["consumer"] == "weather_station_premium"], "2 Ausgeschaltet: interne Karte, keine einzige Anmeldung bei der PME"); snap(page, "03-karte-intern")
        # 3+4 Einschalten im Menü, zeichnen
        page.evaluate("settings()"); switch(page, "pme"); s = page.evaluate("until(()=>/betriebsbereit/.test(lage())&&lage(),30000)"); check(bool(s), f"3 Eingeschaltet über das Einstellungsmenü: {page.evaluate('lage()')}"); snap(page, "04-eingeschaltet")
        counts(page); r = page.evaluate("region()"); page.wait_for_timeout(3500); pme_calls = counts(page); r = page.evaluate("state()"); check(r["engine"] == "pme" and r["map"] == "ready" and "Engine 0.10.6-dev" in r["foot"], f"4 PME zeichnet die DWD-Karte: {r['foot'].splitlines()[-1]}"); snap(page, "05-karte-pme")
        check("DWD" in r["foot"].splitlines()[0] and "30 km" in r["foot"] and bool(r["credits"].strip()), f"4 Fußzeile und Kartenquellen wie intern: {r['credits'][:80]}")
        g = live(page); m = g[0]["measured"] if g else {}; check(len(g) == 1 and g[0]["phase"] == "running" and m["Anwendung"] == f"Weather Station Premium {version}" and {"Radar", "Warnflächen", "Messpunkte", "Zugrichtung"} <= set(m["Kartenebenen"].split(", ")) and m["Profil"] == "WSP-DEV r1" and m["Engine"] == "0.10.6-dev", f"4 Laufende Karten: {m}")
        check(m.get("Kartenfehler") == "0" and "ms" in m.get("Bereit nach", ""), f"4 Kartenfehler {m.get('Kartenfehler')}, bereit nach {m.get('Bereit nach')}, fehlende Kacheln {m.get('Fehlende Kacheln')}")
        # 13 WeatherRouter unverändert
        check(set(pme_calls) <= set(own_calls) | set(base_calls) and pme_calls.get("resolve_mosaic", 0) <= max(own_calls.get("resolve_mosaic", 0), base_calls.get("resolve_mosaic", 0)) + 1, f"13 WeatherRouter: gleiche Anfragearten. Intern {own_calls} · PME {pme_calls}")
        # 5 Ausschalten bei offener Karte und zurück
        page.evaluate("settings()"); check(page.evaluate("until(()=>count()===0,60000)"), "5 Anderer Dialog: die Karte dahinter ist beendet"); switch(page, "own"); s = page.evaluate("until(()=>/nicht aktiviert/.test(lage())&&lage(),20000)"); r = page.evaluate("region()"); check(r["engine"] == "own" and r["map"] == "ready" and bool(s), f"5 Ausgeschaltet: {s}, interne Karte ohne Neustart")
        page.evaluate("settings()"); switch(page, "pme"); page.evaluate("until(()=>/betriebsbereit/.test(lage()),30000)"); r = page.evaluate("region()"); check(r["engine"] == "pme", "5 Wieder eingeschaltet")
        # Zweiter Platz derselben Ansicht: das Ausklappfeld der Wetter-Meldungen
        page.evaluate("close_()"); page.wait_for_timeout(700); page.evaluate("card().shadowRoot.querySelector('[data-dwd-messages]')?.click()"); ok = page.evaluate("until(()=>card().shadowRoot.querySelector('[data-dwd-map-slot]')?.dataset.mapEngine,90000)"); seen = page.evaluate("getComputedStyle(card().shadowRoot.querySelector('[data-dwd-map-slot]')).display"); check(ok == "pme" and [g["instance"] for g in live(page)] == ["wetter-meldungen"], f"4 DWD-Karte in den Wetter-Meldungen: {ok} ({seen})"); snap(page, "05b-wetter-meldungen")
        page.evaluate("settings()"); switch(page, "own"); ok = page.evaluate("until(()=>card().shadowRoot.querySelector('[data-dwd-map-slot]').dataset.mapEngine==='own'&&card().shadowRoot.querySelector('[data-dwd-map-slot]').dataset.mapState==='ready',90000)"); switch(page, "pme"); again = page.evaluate("until(()=>card().shadowRoot.querySelector('[data-dwd-map-slot]').dataset.mapEngine==='pme',90000)"); check(bool(ok) and bool(again), "5 Umschalten wirkt sofort auf eine offene Karte, in beide Richtungen"); page.evaluate("close_()"); page.evaluate("card().shadowRoot.querySelector('[data-dwd-messages]').click()"); page.wait_for_timeout(500); page.evaluate("region()")
        # 6a Grafik fällt aus und kommt nicht wieder
        page.evaluate("()=>{const c=slotOf().querySelector('.dwd-map-canvas>div').shadowRoot.querySelector('canvas.maplibregl-canvas');c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()}")
        ok = page.evaluate("until(()=>state().engine==='own'&&state().map==='ready',100000)"); r = page.evaluate("state()"); check(bool(ok) and "Grafik des Geräts" in r["foot"] and "Interne Karte aktiv" in r["foot"], f"6 Grafikausfall: interne Karte übernimmt mit Hinweis: {r['foot'].splitlines()[-2:]}"); snap(page, "06-rueckfall-grafik")
        d = live(page); check(any(x["phase"] == "fallback" and x["status"] == "warn" for x in d), f"6 Diagnose nennt den Rückfall: {[(x['phase'], x['status']) for x in d]}"); check(page.evaluate("localStorage.getItem('wsp.map.engine.v1')") == "pme", "6 Wunsch bleibt gespeichert")
        # 7 Wiederherstellung von Hand
        page.locator("weather-station-premium").locator("[data-map-engine-retry]").first.click(); ok = page.evaluate("until(()=>state().engine==='pme'&&state().map==='ready',100000)"); check(bool(ok) and page.evaluate("count()") == 1, "7 „Erneut verbinden“: PME zeichnet wieder, genau eine Karte")
        # 6b Integration verschwindet während der Fahrt
        ws(page, {"type": "config_entries/disable", "entry_id": entry, "disabled_by": "user"}); ok = page.evaluate("until(()=>state().engine==='own'&&state().map==='ready',110000)"); r = page.evaluate("state()"); check(bool(ok) and "antwortet nicht" in r["foot"], f"6 PME abgeschaltet bei laufender Karte: {r['foot'].splitlines()[-2:]}")
        s = page.evaluate("settings()"); check(s == "Nicht erreichbar", f"6 Einstellungen: {s}"); snap(page, "07-nicht-erreichbar"); r = page.evaluate("region()"); check(r["engine"] == "own" and r["map"] == "ready", "6 Neu geöffnete Karte: sofort intern")
        ws(page, {"type": "config_entries/disable", "entry_id": entry, "disabled_by": None}); ok = page.evaluate("until(()=>state().engine==='pme',110000)"); check(bool(ok), "7 PME wieder da: selbsttätige Rückkehr nach einem begrenzten Versuch"); clean(page, "2–7")
        # 8 Neustart von Home Assistant mit laufender Karte
        page.evaluate("window.first=card()"); stand.stop(); page.wait_for_timeout(3000); r = page.evaluate("state()"); check(r["map"] == "ready" and r["engine"] == "pme", "8 Home Assistant aus: das Kartenbild bleibt stehen"); stand.start()
        page.evaluate("until(()=>card()?._rawHass?.connection?.connected&&card()._rawHass.config.components.includes('premium_map_engine'),90000)"); page.wait_for_timeout(35000); same = page.evaluate("card()===first"); d = live(page); check(len(d) == (1 if page.evaluate("state()")["engine"] else 0), f"8 Nach dem Neustart: Home Assistant hat die Wetterkarte {'behalten' if same else 'neu aufgebaut'}, Diagnose zeigt {len(d)} laufende Karte(n), keine verwaiste")
        page.evaluate("begin()"); r = page.evaluate("region()"); check(r["engine"] == "pme" and r["map"] == "ready" and len(live(page)) == 1, "8 Nach dem Neustart geöffnet: PME zeichnet ohne neue Einrichtung")
        # 9 Neuladen
        page.reload(); page.evaluate(JS); page.evaluate("begin()"); r = page.evaluate("region()"); check(r["engine"] == "pme", "9 Nach dem Neuladen gilt die gespeicherte Wahl")
        # 10 Mehrere Fenster
        two = station(b, 1024, 768, has_touch=True); r2 = two.evaluate("region()"); check(r2["engine"] == "own", "10 Zweites Gerät: eigene Wahl, Vorgabe aus"); two.evaluate("settings()"); switch(two, "pme"); two.evaluate("until(()=>/betriebsbereit/.test(lage()),30000)"); two.evaluate("region()"); two.wait_for_timeout(2500)
        check(len([x for x in live(page) if x["phase"] == "running"]) == 2, "10 Zwei Fenster, zwei laufende Karten in der Diagnose"); snap(two, "08-ipad-pme"); clean(two, "10"); two.goto("about:blank"); page.wait_for_timeout(2500); two.context.close(); check(len(live(page)) == 1, "10 Geschlossenes Fenster ist abgemeldet")
        # 12 Aufräumen
        page.evaluate("async()=>{for(let i=0;i<6;i++){close_();await wait(500);await region()}}"); n = page.evaluate("count()"); page.evaluate("close_()"); page.wait_for_timeout(1500); check(n == 1 and page.evaluate("count()") == 0 and not live(page), f"12 Sechsmal geöffnet und geschlossen: eine Karte offen, danach keine, keine Anmeldung übrig"); clean(page, "8–12")
        # Wechsel des Dashboards und zurück
        page.evaluate("region()"); page.evaluate("()=>{window.kept=card();history.pushState(null,'','/config/dashboard');dispatchEvent(new CustomEvent('location-changed'))}"); page.wait_for_timeout(2500); check(page.evaluate("kept._rawHass.callWS({type:'premium_map_engine/admin/overview'}).then(o=>o.diagnosis.groups.filter(g=>g.level==='E'&&g.state==='active').length)") == 0, "12 Andere Seite geöffnet: Karte beendet und abgemeldet"); page.context.close()
        # 11 Geräte
        for name, w, h in (("android", 412, 915), ("ipad-hoch", 820, 1180)):
            page = station(b, w, h, has_touch=True, is_mobile=True, device_scale_factor=2); page.evaluate("settings()"); snap(page, f"09-{name}-einstellungen"); switch(page, "pme"); page.evaluate("until(()=>/betriebsbereit/.test(lage()),30000)"); r = page.evaluate("region()"); wide = page.evaluate("[document.documentElement.scrollWidth,innerWidth]"); check(r["engine"] == "pme" and wide[0] <= wide[1], f"11 {name}: PME zeichnet, kein seitliches Verschieben {wide}"); snap(page, f"10-{name}-pme"); clean(page, f"11 {name}"); page.context.close()
        laboratory(b); b.close()
    log = (stand.config / "lauf.log").read_text(); ours = [l for l in log.splitlines() if (PME in l or "weather_station_premium" in l) and (" ERROR " in l or " WARNING " in l) and not re.search("has not been tested|blocking call|consumer_bridge", l)]; check(not ours, f"Protokoll ohne eigene Warnungen: {ours[:3]}")
except Exception:
    print("Protokoll:", *[l[:260] for l in (stand.config / "lauf.log").read_text().splitlines() if "ERROR" in l or "Error" in l][-12:], sep="\n  "); raise
finally: stand.end("--keep" in sys.argv)
print(f"\n{len(stand.failures)} Fehler"); sys.exit(1 if stand.failures else 0)
