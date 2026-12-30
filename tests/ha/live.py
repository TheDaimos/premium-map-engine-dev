"""Echtes Home Assistant als eigener Prozess samt Browser: Installation aus dem Paket, Einrichtung, Verwaltung, Karten, Entfernen.

Aufruf: live.py [--shots Ordner] [--keep]   (Umgebung mit homeassistant, home-assistant-frontend und playwright)
Benutzer und Kennwort gelten nur für den Wegwerf-Ordner dieses Laufs.
"""
import json, pathlib, re, secrets, shutil, signal, socket, subprocess, sys, tempfile, time, urllib.error, urllib.parse, urllib.request, zipfile
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]; DOMAIN = "premium_map_engine"; failures = []; frames = []
shots = pathlib.Path(sys.argv[sys.argv.index("--shots") + 1]) if "--shots" in sys.argv else None
def check(ok, text): print("OK  " if ok else "FAIL", text, flush=True); ok or failures.append(text)
with socket.socket() as s: s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
base = f"http://127.0.0.1:{port}"; config = pathlib.Path(tempfile.mkdtemp(prefix="pme-ha-"))
(config / "configuration.yaml").write_text(f"homeassistant:\n  name: Prüfstand\n  latitude: 0\n  longitude: 0\n  elevation: 0\n  unit_system: metric\n  time_zone: Europe/Berlin\nfrontend:\nconfig:\napi:\nrecorder:\nhttp:\n  server_port: {port}\n  server_host: 127.0.0.1\nlogger:\n  default: warning\n")
package = next((ROOT / "dist").glob(f"{DOMAIN}-*.zip"))
with zipfile.ZipFile(package) as z: z.extractall(config)
subprocess.run(["sha256sum", "-c", "--quiet", "SHA256SUMS"], cwd=config, check=True); check(True, f"Paket {package.name} entpackt, Prüfsummen stimmen")

def call(path, data=None, token=None, method=None, form=False):
    body = None if data is None else urllib.parse.urlencode(data).encode() if form else json.dumps(data).encode()
    r = urllib.request.Request(base + path, body, {**({} if form or data is None else {"Content-Type": "application/json"}), **({"Authorization": f"Bearer {token}"} if token else {})}, method=method)
    with urllib.request.urlopen(r, timeout=30) as f: raw = f.read(); return json.loads(raw) if raw else None
def start():
    log = open(config / "lauf.log", "a"); p = subprocess.Popen([str(pathlib.Path(sys.executable).parent / "hass"), "--config", str(config)], stdout=log, stderr=log)
    for _ in range(240):
        try: urllib.request.urlopen(base + "/manifest.json", timeout=2); return p
        except (OSError, urllib.error.URLError): time.sleep(0.5)
        if p.poll() is not None: break
    print((config / "lauf.log").read_text()[-4000:]); sys.exit("Home Assistant startet nicht")
def stop(p): p.send_signal(signal.SIGTERM); p.wait(60)

ha = start(); word = secrets.token_urlsafe(16); client = base + "/"
code = call("/api/onboarding/users", {"client_id": client, "name": "Prüferin", "username": "pruefung", "password": word, "language": "de"})["auth_code"]
tokens = call("/auth/token", {"grant_type": "authorization_code", "code": code, "client_id": client}, form=True); token = tokens["access_token"]
for step in ("core_config", "analytics"): call(f"/api/onboarding/{step}", {}, token)
call("/api/onboarding/integration", {"client_id": client, "redirect_uri": client}, token)
flow = call("/api/config/config_entries/flow", {"handler": DOMAIN}, token); check(flow["type"] == "form" and flow["step_id"] == "user", "Einrichtung über die Oberfläche: Formular")
made = call(f"/api/config/config_entries/flow/{flow['flow_id']}", {}, token); entry = made["result"]["entry_id"]; check(made["type"] == "create_entry", "Integration eingerichtet")

def open_page(browser, path, width=1280, height=900, **ctx):
    c = browser.new_context(viewport={"width": width, "height": height}, locale="de-DE", service_workers="block", **ctx)
    c.add_init_script("localStorage.setItem('hassTokens'," + json.dumps(json.dumps({**tokens, "hassUrl": base, "clientId": client, "expires": int(time.time() * 1000) + 1_700_000})) + ");localStorage.setItem('selectedLanguage','\"de\"');addEventListener('unhandledrejection',e=>(window.rejected??=[]).push(JSON.stringify(e.reason)??String(e.reason)))")
    page = c.new_page(); errors = []; page.on("pageerror", lambda e: errors.append(str(e))); page.on("websocket", lambda w: (w.on("framesent", lambda d: frames.append("> " + str(d)[:160])), w.on("framereceived", lambda d: frames.append("< " + str(d)[:160])))); page.on("console", lambda m: m.type == "error" and print("  Konsole:", m.text[:300])); page.goto(base + path); return page, errors
PANEL = "pme-admin-panel"
def text(page, part, ms=30000):
    try: page.locator(PANEL).get_by_text(part).first.wait_for(timeout=ms)
    except Exception:
        if shots: shots.mkdir(parents=True, exist_ok=True); page.screenshot(path=str(shots / "fehler.png"))
        print("\n".join(l[:200] for l in (config / "lauf.log").read_text().splitlines() if "Error:" in l or " ERROR " in l)); print("Seite:", page.url, page.evaluate("document.body.innerText.slice(0,400)")); raise
def go(page, name): page.locator(PANEL).locator("nav").get_by_role("button", name=name).click(); page.wait_for_timeout(500)
def snap(page, name, full=False):
    if shots: shots.mkdir(parents=True, exist_ok=True); page.wait_for_timeout(300); page.screenshot(path=str(shots / f"{name}.png"), full_page=full)

try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]); page, errors = open_page(b, "/premium-map-engine")
        text(page, "Alles in Ordnung", 40000); check(True, "Verwaltung erscheint in der Seitenleiste und meldet: Alles in Ordnung")
        ask = page.get_by_role("button", name="Bestätigen")  # Home Assistant fragt nach dem geänderten Port, nicht wir
        try: ask.wait_for(timeout=8000); ask.click()
        except Exception: pass
        page.wait_for_timeout(2500); snap(page, "1-uebersicht")
        for name, want in (("Engine-Module", "Celestial Engine"), ("Versionspool", "PME 0.9.2 DEV"), ("Profile", "GewitterRadar · Stable"), ("Anwendungen", "Eigener Renderer bei Störung"), ("Diagnose", "Export2Git"), ("Speicher", "Ohne Mehrfachnutzung"), ("Updates", "Alle Profile sind auf dem neuesten Stand"), ("Wiederherstellung", "Alle Prüfsummen stimmen")):
            go(page, name); text(page, want); check(True, f"Bereich {name}"); snap(page, f"2-{name.lower()}")
        go(page, "Diagnose"); check(page.locator(PANEL).locator("details[open]").count() == 0, "Diagnosegruppen sind anfangs eingeklappt")
        page.locator(PANEL).get_by_role("button", name="Alles aufklappen").click(); page.wait_for_timeout(300); snap(page, "3-diagnose-offen", True)
        with page.expect_download() as d: page.locator(PANEL).get_by_role("button", name="Export (JSON)").first.click()
        export = json.loads(pathlib.Path(d.value.path()).read_text()); check(export["schema"] == "pme.export.v1" and "Prüferin" not in json.dumps(export, ensure_ascii=False), "Export lädt herunter, ohne Namen")
        # Profil: neue Revision, aktivieren, zurückrollen
        go(page, "Profile"); page.locator(PANEL).get_by_role("button", name="GewitterRadar · Dev").click(); text(page, "Revisionen"); snap(page, "4-profil", True)
        page.locator(PANEL).get_by_role("button", name="Neue Revision").click(); dialog = page.locator(PANEL).locator("dialog"); dialog.get_by_label("Windströmung").uncheck(); snap(page, "5-revision"); dialog.get_by_role("button", name="Revision anlegen").click(); text(page, "Revision 2")
        page.locator(PANEL).get_by_role("button", name="Aktivieren").click(); dialog.get_by_text("Windströmung").wait_for(); snap(page, "6-aktivieren"); dialog.get_by_role("button", name="Aktivieren").click(); page.locator(PANEL).get_by_role("button", name="Zurückrollen").and_(page.locator("button:enabled")).wait_for(); page.wait_for_timeout(600)
        check(page.locator(PANEL).locator("dl dd").nth(1).inner_text() == "2", "Revision 2 ist aktiv, Revision 1 ist Rückfall"); page.locator(PANEL).get_by_role("button", name="Zurückrollen").click(); page.wait_for_timeout(1500); check(page.locator(PANEL).locator("dl dd").nth(1).inner_text() == "1", "Zurückgerollt auf Revision 1")
        undo = page.locator(PANEL).get_by_role("button", name="Rückgängig"); text(page, "Erinnerungsschatz"); undo.click(); page.wait_for_timeout(1500); check(page.locator(PANEL).locator("dl dd").nth(1).inner_text() == "2", "Rückgängig: Revision 2 wieder aktiv"); snap(page, "6b-erinnerungsschatz", True); undo.click(); page.wait_for_timeout(1500); check(page.locator(PANEL).locator("dl dd").nth(1).inner_text() == "1", "Zweimal Rückgängig ist hin und her: Revision 1")
        if "--record" in sys.argv:  # Vorschau der Verwaltung im öffentlichen Labor, aus diesem Wegwerf-System
            demo = page.evaluate("""async()=>{const f=(r)=>{for(const n of r.querySelectorAll('*')){if(n.localName==='pme-admin-panel')return n;if(n.shadowRoot){const x=f(n.shadowRoot);if(x)return x}}};const p=f(document),o=await p.call('admin/overview'),profiles={};for(const x of o.profiles)profiles[x.id]=await p.call('admin/profile',{profile:x.id});return {'admin/overview':o,'admin/storage':await p.call('admin/storage'),'admin/export':await p.call('admin/export'),profiles,compare:await p.call('admin/compare',{a:['GR-DEV',1],b:['GR-DEV',2]})}}""")
            assert not re.search("Prüferin|" + re.escape(str(config)), json.dumps(demo, ensure_ascii=False)); (ROOT / "lab/verwaltung.json").write_text(json.dumps(demo, ensure_ascii=False) + "\n", encoding="utf-8"); print("Vorschau aufgezeichnet")
        # Testkarte: echte Engine aus dem Versionspool
        shutil.copytree(ROOT / "fixtures/dem", config / ".cache" / DOMAIN / "terrain")  # Höhendaten des Betreibers
        go(page, "Laboratory"); page.locator(PANEL).get_by_role("button", name="Testkarte starten").click()
        page.wait_for_function("""()=>{const f=(r)=>{for(const n of r.querySelectorAll('*')){if(n.localName==='pme-admin-panel')return n;if(n.shadowRoot){const x=f(n.shadowRoot);if(x)return x}}};const p=f(document);window.pmePanel=p;return ['running','failed'].includes(p.state.lab?.status)}""", timeout=120000)
        page.wait_for_timeout(4000); r = page.evaluate("()=>{const l=pmePanel.state.lab;return [l.status,l.code??null,l.card?.engine.PME_VERSION,l.card?.map.getLightningCounts()?.delivered,l.link.profile.id]}"); land = page.evaluate("()=>pmePanel.state.lab.card.map.getScene()"); check(land["terrainAvailable"] and land["terrainActive"], f"Höhendaten aus dem Betreiberordner: 3D-Gelände aktiv"); check(r == ["running", None, "0.10.6-dev", 42, "LAB-DEV"], f"Testkarte läuft mit der Engine aus dem Pool: {r}"); snap(page, "7-laboratory")
        seen = page.evaluate("()=>pmePanel.call('admin/overview').then(o=>o.diagnosis.groups.filter(g=>g.level==='E'||g.id==='pme_laboratory').map(g=>[g.level,g.status,g.active??g.phase]))"); check(["D", "pass", 1] in seen and ["E", "pass", "running"] in seen, f"Zentrale sieht die laufende Karte: {seen}")
        go(page, "Übersicht"); page.wait_for_timeout(1500); left = page.evaluate("()=>pmePanel.call('admin/overview').then(o=>o.diagnosis.sessions.map(s=>s.state))"); check(left == ["closed"], f"Verlassen beendet und meldet ab: {left}")
        # Zwei Anwendungen zugleich, über den festen Einstieg wie in einer echten Karte
        both = page.evaluate("""async()=>{const pme=await import('/premium_map_engine/client.js'),host=pme.hassHost(pmePanel.hass),out=[];window.links=[];
          for(const [id,version,profile] of [['gewitterradar','4.14.46','GR-DEV'],['weather_station_premium','3.8.65',undefined]]){const box=document.createElement('div');Object.assign(box.style,{position:'fixed',width:'420px',height:'300px',right:'0',top:links.length*310+'px',zIndex:99});document.body.append(box);
            const l=await pme.connectPme(host,{consumer:{id,version},instance:{id:'probe',kind:'card'},profile,required:['core.map'],dataContracts:{'pme.layers':[1]}});links.push(l);const c=await l.mount(box);out.push([l.status,l.profile.id,c.engine.PME_VERSION]);if(id==='weather_station_premium')l.setWeatherState('weather.stale','WeatherRouter');await l.refresh()}
          const o=await pmePanel.call('admin/overview');return [out,o.diagnosis.groups.filter(g=>g.level==='D').map(g=>[g.id,g.status,g.active])]}""")
        check(both[0] == [["ready", "GR-DEV", "0.10.6-dev"], ["ready", "WSP-STABLE", "0.9.2-dev"]], f"GewitterRadar 4.14.46 und Weather Station 3.8.65 nachgestellt, zwei Engine-Fassungen zugleich: {both[0]}")
        check(["gewitterradar", "pass", 1] in both[1] and ["weather_station_premium", "warn", 1] in both[1], f"Veraltete Wetterdaten der einen färben die andere nicht: {both[1]}")
        snap(page, "7b-zwei-anwendungen"); page.evaluate("async()=>{for(const l of links)await l.dispose()}")
        check(not errors, f"Keine Fehler in der Oberfläche: {errors[:3]}"); page.context.close()
        for name, w, hgt in (("handy-hoch", 390, 844), ("handy-quer", 844, 390), ("ipad", 1024, 768)):
            page, errors = open_page(b, "/premium-map-engine#diagnosis", w, hgt, has_touch=True); text(page, "Export2Git", 60000); page.wait_for_timeout(500)
            wide = page.evaluate("()=>{const f=(r)=>{for(const n of r.querySelectorAll('*')){if(n.localName==='pme-admin-panel')return n;if(n.shadowRoot){const x=f(n.shadowRoot);if(x)return x}}};const p=f(document);return [p.scrollWidth,p.clientWidth]}"); check(wide[0] <= wide[1] and not errors, f"{name}: kein seitliches Verschieben {wide} {errors[:2]}"); snap(page, f"8-{name}")
            if w < 860: page.locator(PANEL).get_by_role("button", name="Menü", exact=True).click(); page.wait_for_timeout(400); snap(page, f"9-{name}-menue")
            page.context.close()
        # Neustart: Zustand bleibt, Sitzungen nicht
        stop(ha); ha = start()
        for _ in range(60):
            try: urllib.request.urlopen(f"{base}/premium-map-engine", timeout=2); break
            except urllib.error.URLError: time.sleep(0.5)
        page, errors = open_page(b, "/premium-map-engine#profiles"); text(page, "GewitterRadar · Dev", 60000); page.locator(PANEL).get_by_role("button", name="GewitterRadar · Dev").click(); text(page, "Revision 2"); check(True, "Nach echtem Neustart ist Revision 2 noch da")
        page.context.close(); b.close()
    call(f"/api/config/config_entries/entry/{entry}", token=token, method="DELETE"); time.sleep(2)
    rest = [str(x.relative_to(config)) for x in config.rglob("*") if DOMAIN in str(x.relative_to(config)) and not str(x.relative_to(config)).startswith("custom_components")]; check(not rest, f"Entfernen hinterlässt nichts: {rest[:4]}")
    log = (config / "lauf.log").read_text(); ours = [l for l in log.splitlines() if DOMAIN in l and (" ERROR " in l or " WARNING " in l) and "has not been tested" not in l]; check(not ours, f"Protokoll ohne eigene Warnungen: {ours[:4]}")
finally:
    if ha.poll() is None: stop(ha)
    if "--keep" in sys.argv: print(config)
    else: shutil.rmtree(config, ignore_errors=True)
print(f"\n{len(failures)} Fehler"); sys.exit(1 if failures else 0)
