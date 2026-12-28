"""Installation über den echten Deploy Relay Agent V2 in einem Wegwerf-Home-Assistant.

Aufruf: dra.py <Ordner mit custom_components/deploy_relay_v2_dev> [--ref Zweig] [--shots Ordner] [--wetterstation <Checkout>]
        --wetterstation: statt der PME Weather Station Premium vom Zweig WSP-3.9.xx
Ablauf wie von Hand: Projekt anlegen → empfohlene Quelle → vorbereiten → bestätigen → Neustart → PME einrichten → Verwaltung öffnen.
DRA wird nur gelesen und in den Wegwerf-Ordner kopiert. Zugriff auf GitHub nur lesend und ohne Token.
"""
import asyncio, json, os, pathlib, secrets, shutil, signal, socket, subprocess, sys, tempfile, time, urllib.error, urllib.parse, urllib.request
import aiohttp
from playwright.sync_api import sync_playwright

dra = pathlib.Path(sys.argv[1]) / "custom_components/deploy_relay_v2_dev"; REPO = "TheDaimos/premium-map-engine-dev"; ROOT = pathlib.Path(__file__).resolve().parents[2]; failures = []
shots = pathlib.Path(sys.argv[sys.argv.index("--shots") + 1]) if "--shots" in sys.argv else None
WSP = pathlib.Path(sys.argv[sys.argv.index("--wetterstation") + 1]) if "--wetterstation" in sys.argv else None
if WSP: REPO, ROOT = "TheDaimos/EcoWitt_WS90_WeatherStation_Pub", WSP; sys.argv += ["--ref", "WSP-3.9.xx"]
DOMAIN, TITLE = ("weather_station_premium", "Weather Station Premium") if WSP else ("premium_map_engine", "Premium Map Engine")
wish = sys.argv[sys.argv.index("--ref") + 1] if "--ref" in sys.argv else None
def check(ok, text): print("OK  " if ok else "FAIL", text, flush=True); ok or failures.append(text)
with socket.socket() as s: s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
base = f"http://127.0.0.1:{port}"; config = pathlib.Path(tempfile.mkdtemp(prefix="pme-dra-")); (config / "custom_components").mkdir()
shutil.copytree(dra, config / "custom_components/deploy_relay_v2_dev")
(config / "configuration.yaml").write_text(f"homeassistant:\n  name: Prüfstand\n  time_zone: Europe/Berlin\nfrontend:\nconfig:\napi:\nrecorder:\nhttp:\n  server_port: {port}\n  server_host: 127.0.0.1\nlogger:\n  default: warning\n")

def call(path, data=None, token=None, method=None, form=False):
    body = None if data is None else urllib.parse.urlencode(data).encode() if form else json.dumps(data).encode()
    r = urllib.request.Request(base + path, body, {**({} if form or data is None else {"Content-Type": "application/json"}), **({"Authorization": f"Bearer {token}"} if token else {})}, method=method)
    with urllib.request.urlopen(r, timeout=30) as f: raw = f.read(); return json.loads(raw) if raw else None
def start():
    log = open(config / "lauf.log", "a"); p = subprocess.Popen([str(pathlib.Path(sys.executable).parent / "hass"), "--config", str(config)], stdout=log, stderr=log)
    for _ in range(240):
        try: urllib.request.urlopen(base + "/manifest.json", timeout=2); return p
        except (OSError, urllib.error.URLError): time.sleep(0.5)
    sys.exit("Home Assistant startet nicht")
def setup(domain, token):
    flow = call("/api/config/config_entries/flow", {"handler": domain}, token); return call(f"/api/config/config_entries/flow/{flow['flow_id']}", {"show_sidebar_panel": True} if domain == "weather_station_premium" else {}, token)

async def relay(token):
    async with aiohttp.ClientSession() as session, session.ws_connect(base + "/api/websocket", max_msg_size=0) as ws:
        await ws.receive_json(); await ws.send_json({"type": "auth", "access_token": token}); await ws.receive_json(); n = 0
        async def ask(kind, **data):
            nonlocal n; n += 1; await ws.send_json({"id": n, "type": f"deploy_relay_v2_dev/{kind}", **data})
            while (m := await ws.receive_json()).get("id") != n: pass
            return m["result"] if m["success"] else {"error": m["error"]["code"], "text": m["error"]["message"]}
        me = secrets.token_hex(16); added = await ask("projects/add", repository=REPO, name=TITLE); check("project" in added, f"Projekt angelegt, Kennung {added.get('project', {}).get('project_id', added)}")
        choice = await ask("projects/source_choices", repository=REPO); best = choice.get("recommended", {}); (print("     Empfohlene Quelle:", best or choice) if WSP else check(best.get("explicit") is True, f"Empfohlene Quelle: {best or choice}")); print("     Zweige:", [c["ref"] for c in choice.get("choices", [])][:12])
        ref = wish or best.get("ref") or "main"; commit = next((c["commit"] for c in choice.get("choices", []) if c["ref"] == ref), None) or (await ask("projects/source_head", repository=REPO, ref=ref)).get("commit")
        await ask("deployment/control", repository=REPO, client_id=me); t = time.time(); plan = await ask("deployment/prepare", repository=REPO, ref=ref, commit=commit, client_id=me)
        check("challenge" in plan, f"Vorbereitet in {time.time() - t:.0f} s: { {k: v for k, v in plan.items() if isinstance(v, (int, str)) and k != 'challenge'} }")
        if "challenge" not in plan: return None
        await ask("deployment/control", repository=REPO, client_id=me); job = (await ask("deployment/start", client_id=me, challenge=plan["challenge"], repository=REPO, commit=commit, confirm=True))
        for _ in range(900):
            state = (await ask("deployment/status", operation_id=job["job"]["operation_id"]))["job"]
            if state["status"] not in ("queued", "running", "waiting_for_resource"): break
            await asyncio.sleep(0.5)
        check(state["status"] == "success", f"Installiert: {state['status']}, Neustart nötig: {state.get('restart_required')}")
        again = await ask("deployment/prepare", repository=REPO, ref=ref, commit=commit, client_id=me); print("     erneut vorbereitet:", {k: again.get(k) for k in ("error", "text")})
        return commit

ha = start()
try:
    client = base + "/"; code = call("/api/onboarding/users", {"client_id": client, "name": "Prüferin", "username": "pruefung", "password": secrets.token_urlsafe(16), "language": "de"})["auth_code"]
    tokens = call("/auth/token", {"grant_type": "authorization_code", "code": code, "client_id": client}, form=True); token = tokens["access_token"]
    for step in ("core_config", "analytics"): call(f"/api/onboarding/{step}", {}, token)
    call("/api/onboarding/integration", {"client_id": client, "redirect_uri": client}, token)
    check(setup("deploy_relay_v2_dev", token)["type"] == "create_entry", f"DRA {json.loads((dra / 'manifest.json').read_text())['version']} eingerichtet"); time.sleep(2)
    commit = asyncio.run(relay(token))
    if commit:
        tree = subprocess.run(["git", "ls-tree", "-r", "--name-only", commit, f"custom_components/{DOMAIN}"], cwd=ROOT, capture_output=True, text=True).stdout.split()
        same = all((config / n).is_file() and (config / n).read_bytes() == subprocess.run(["git", "show", f"{commit}:{n}"], cwd=ROOT, capture_output=True).stdout for n in tree); check(bool(tree) and same, f"Alle {len(tree)} Dateien stimmen mit Commit {commit[:12]} überein")
        ha.send_signal(signal.SIGTERM); ha.wait(60); ha = start(); time.sleep(3); check(setup(DOMAIN, token)["type"] == "create_entry", f"{TITLE} nach dem Neustart eingerichtet")
        if not WSP:
         with sync_playwright() as p:
            b = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]); c = b.new_context(viewport={"width": 1280, "height": 900}, locale="de-DE", service_workers="block")
            c.add_init_script("localStorage.setItem('hassTokens'," + json.dumps(json.dumps({**tokens, "hassUrl": base, "clientId": client, "expires": int(time.time() * 1000) + 1_700_000})) + ")"); page = c.new_page(); page.goto(base + "/premium-map-engine")
            page.locator("pme-admin-panel").get_by_text("Alles in Ordnung").first.wait_for(timeout=60000); check(True, "Verwaltung meldet: Alles in Ordnung"); c.close(); b.close()
    ours = [l for l in (config / "lauf.log").read_text().splitlines() if ("premium_map_engine" in l or "deploy_relay" in l) and (" ERROR " in l or " WARNING " in l) and "has not been tested" not in l]; print("     Protokoll:", ours[:4])
finally:
    if ha.poll() is None: ha.send_signal(signal.SIGTERM); ha.wait(60)
    shutil.rmtree(config, ignore_errors=True)
print(f"\n{len(failures)} Fehler"); sys.exit(1 if failures else 0)
