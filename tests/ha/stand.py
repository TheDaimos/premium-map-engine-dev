"""Wegwerf-Home-Assistant für Prüfungen: eigener Ordner, eigener Prozess, Anmeldung und Browserfenster.

Benutzer und Kennwort gelten nur für den Ordner dieses Laufs.
"""
import json, pathlib, secrets, shutil, signal, socket, subprocess, sys, tempfile, time, urllib.error, urllib.parse, urllib.request, zipfile

ROOT = pathlib.Path(__file__).resolve().parents[2]; PME = "premium_map_engine"
FIND = "(tag)=>{const f=(r)=>{for(const n of r.querySelectorAll('*')){if(n.localName===tag)return n;if(n.shadowRoot){const x=f(n.shadowRoot);if(x)return x}}};return f(document)}"
ARGS = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]


class Stand:
    def __init__(self, yaml="", lat=0, lon=0):
        with socket.socket() as s: s.bind(("127.0.0.1", 0)); self.port = s.getsockname()[1]
        self.base = f"http://127.0.0.1:{self.port}"; self.config = pathlib.Path(tempfile.mkdtemp(prefix="pme-ha-")); self.token = self.tokens = self.process = None; self.failures = []
        (self.config / "configuration.yaml").write_text(f"homeassistant:\n  name: Prüfstand\n  latitude: {lat}\n  longitude: {lon}\n  elevation: 0\n  unit_system: metric\n  time_zone: Europe/Berlin\nfrontend:\nconfig:\napi:\nrecorder:\nhttp:\n  server_port: {self.port}\n  server_host: 127.0.0.1\nlogger:\n  default: warning\n{yaml}")

    def check(self, ok, text): print("OK  " if ok else "FAIL", text, flush=True); ok or self.failures.append(text); return ok
    def unpack(self, package):
        with zipfile.ZipFile(package) as z: z.extractall(self.config)
    def copy(self, source, domain): shutil.copytree(source, self.config / "custom_components" / domain, ignore=shutil.ignore_patterns("__pycache__"), dirs_exist_ok=True)
    def call(self, path, data=None, method=None, form=False, token=None):
        token = token or self.token; body = None if data is None else urllib.parse.urlencode(data).encode() if form else json.dumps(data).encode()
        r = urllib.request.Request(self.base + path, body, {**({} if form or data is None else {"Content-Type": "application/json"}), **({"Authorization": f"Bearer {token}"} if token else {})}, method=method)
        with urllib.request.urlopen(r, timeout=60) as f: raw = f.read(); return json.loads(raw) if raw else None
    def start(self):
        self.asked = False
        log = open(self.config / "lauf.log", "a"); self.process = p = subprocess.Popen([str(pathlib.Path(sys.executable).parent / "hass"), "--config", str(self.config)], stdout=log, stderr=log)
        for _ in range(300):
            try:
                urllib.request.urlopen(self.base + "/manifest.json", timeout=2)
                if not self.token or self.call("/api/config")["state"] == "RUNNING": return
            except (OSError, urllib.error.URLError): pass
            time.sleep(0.5)
            if p.poll() is not None: break
        print((self.config / "lauf.log").read_text()[-4000:]); sys.exit("Home Assistant startet nicht")
    def stop(self): self.process.send_signal(signal.SIGTERM); self.process.wait(90)
    def onboard(self):
        word, client = secrets.token_urlsafe(16), self.base + "/"
        code = self.call("/api/onboarding/users", {"client_id": client, "name": "Prüferin", "username": "pruefung", "password": word, "language": "de"})["auth_code"]
        self.tokens = self.call("/auth/token", {"grant_type": "authorization_code", "code": code, "client_id": client}, form=True); self.token = self.tokens["access_token"]
        for step in ("core_config", "analytics"): self.call(f"/api/onboarding/{step}", {})
        self.call("/api/onboarding/integration", {"client_id": client, "redirect_uri": client})
    def add(self, domain, data=None):
        flow = self.call("/api/config/config_entries/flow", {"handler": domain}); made = self.call(f"/api/config/config_entries/flow/{flow['flow_id']}", data or {})
        assert made["type"] == "create_entry", made; return made["result"]["entry_id"]
    def page(self, browser, path, width=1280, height=900, init="", prepare=None, **ctx):
        c = browser.new_context(viewport={"width": width, "height": height}, locale="de-DE", service_workers="block", **ctx)
        c.add_init_script("localStorage.setItem('hassTokens'," + json.dumps(json.dumps({**self.tokens, "hassUrl": self.base, "clientId": self.base + "/", "expires": int(time.time() * 1000) + 1_700_000})) + ");localStorage.setItem('selectedLanguage','\"de\"');" + init)
        c.add_init_script("addEventListener('unhandledrejection',e=>{const r=e.reason;console.error('ABGELEHNT '+(JSON.stringify(r)??String(r)).slice(0,200)+' '+String(r?.stack??'').slice(0,300))})")
        if prepare: prepare(c)
        page = c.new_page(); page.errors = []; page.log = []
        page.on("pageerror", lambda e: page.errors.append((str(e) + " " + str(getattr(e, "stack", "") or ""))[:700])); page.on("console", lambda m: m.type in ("error", "warning") and page.log.append(f"{m.type}: {m.text[:200]}")); page.goto(self.base + path); return page
    def confirm_port(self, page):
        """Home Assistant nimmt einen geänderten Port nach fünf Minuten zurück und startet neu, wenn ihn niemand bestätigt."""
        if self.asked: return
        got = page.evaluate("""async()=>{for(let i=0;i<120;i++){const h=document.querySelector('home-assistant')?.hass;if(h?.connection?.connected)try{await h.callWS({type:'http/config/promote'});return 'bestätigt'}catch(e){return e.code}await new Promise(r=>setTimeout(r,500))}return 'keine Verbindung'}"""); self.asked = True
        if got != "bestätigt": print("     Port:", got)
        page.reload(); page.wait_for_timeout(1500)  # ein schon offenes Rückfragefenster verschwindet
    def end(self, keep=False):
        if self.process and self.process.poll() is None: self.stop()
        print(self.config) if keep else shutil.rmtree(self.config, ignore_errors=True)
