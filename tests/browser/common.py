"""Gemeinsames für die Browser-Prüfungen: lokaler Server, Software-WebGL, Ergebnisliste."""
import functools, http.server, pathlib, threading

ROOT = pathlib.Path(__file__).resolve().parents[2]
ARGS = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
failures = []

class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".mjs": "text/javascript", ".js": "text/javascript", ".geojson": "application/json"}
    def log_message(self, *a):
        pass

def serve():
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{srv.server_port}/lab/"

def check(cond, msg):
    print(("OK   " if cond else "FAIL ") + msg, flush=True)
    if not cond:
        failures.append(msg)

def watch(page):
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type in ("error", "warning") and "GPU stall" not in m.text and "cannot be restored" not in m.text else None)
    return errors

def shoot(target, tries=4):
    """Bildschirmfoto; Playwright bricht nach 30 s ab, auch wenn ein Kartenbild ohne Grafikkarte nur lange dauert."""
    for i in range(tries):
        try: return target.screenshot(timeout=150000)
        except Exception as e:
            if i == tries - 1 or "Timeout" not in str(e): raise
            print("     Foto dauert, neuer Versuch", flush=True)

def open_lab(browser, url, query="still=1", **ctx):
    page = browser.new_page(**ctx)
    errors = watch(page)
    page.goto(f"{url}?{query}")
    page.wait_for_selector("body[data-ready]", timeout=90000)
    return page, errors
