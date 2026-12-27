#!/usr/bin/env python3
"""Einbettung: Shadow DOM, strenge CSP, Anmeldung im Kopf, mehrere Karten, Umhängen, Abbau, fehlende Worker, Handy."""
import io, re, sys
from common import *
from playwright.sync_api import sync_playwright
from PIL import Image

READY = "n => window.pmeEmbed && pmeEmbed.cards().length === n && pmeEmbed.cards().every(c => c.hasAttribute('ready'))"
srv, lab = serve(); url = lab + "einbettung.html"
png = io.BytesIO(); Image.new("RGBA", (256, 256), (1, 153, 52, 255)).save(png, "PNG")

def open_page(browser, query="", noworker=False, **ctx):
    c = browser.new_context(**ctx); page = c.new_page(); errors = watch(page); seen = []
    page.add_init_script("window.blocked=[];addEventListener('securitypolicyviolation',e=>blocked.push(e.violatedDirective+' '+e.blockedURI))")
    def tile(route):
        seen.append((route.request.url, route.request.headers.get("authorization"))); route.fulfill(status=200, content_type="image/png", body=png.getvalue())
    page.route("**/api/weather_router/**", tile)
    if noworker:
        page.route("**/einbettung.html*", lambda r: r.fulfill(status=200, content_type="text/html", body=(ROOT / "lab/einbettung.html").read_text().replace("worker-src 'self'", "worker-src 'none'")))
    page.goto(url + query); return page, errors, seen

with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    page, errors, seen = open_page(b, "?karten=3&radar", viewport={"width": 1360, "height": 1100})
    page.wait_for_function(READY, arg=3, timeout=90000); page.wait_for_timeout(5000)
    check(page.evaluate("blocked.length") == 0, f"Strenge CSP ohne Verstoß: {page.evaluate('blocked')[:3]}")
    check(not errors, f"Drei Karten in zwei Schattenebenen ohne Fehler: {errors[:3]}")
    style = page.evaluate("()=>{const r=pmeEmbed.cards()[0].shadowRoot,c=r.querySelector('.maplibregl-ctrl-bottom-right'),m=r.querySelector('.pme-marker'),s=r.querySelector('.pme-series svg');return [getComputedStyle(c).position,getComputedStyle(m).width,getComputedStyle(r.querySelector('.pme-status')).listStyleType,!!s,r.querySelectorAll('.pme-status li').length]}")
    check(style[0] == "absolute" and style[1] == "18px" and style[3] and style[4] >= 3, f"Stile gelten im Shadow DOM: {style}")
    check(seen and all(a == "Bearer probe-ohne-bedeutung" for _, a in seen) and not any(re.search("token|key|probe-ohne", u) for u, _ in seen), f"Kacheln kommen über die Ladefunktion, Anmeldung nur im Kopf ({len(seen)} Abrufe)")
    got = page.evaluate("()=>pmeEmbed.cards()[0].engine.inspect([8.48,53.33])")
    check(any(h.get("state") == "class" and h["class"]["label"].startswith("0.4") for h in got), f"Klasse aus der Anbieterlegende: {got}")
    # Auswahl durch die Schattengrenze
    page.evaluate("()=>{window.picked=null;addEventListener('pme-select',e=>picked=e.detail)}")
    box = page.evaluate("()=>{const c=pmeEmbed.cards()[0],m=c.shadowRoot.querySelector('.map').getBoundingClientRect(),p=c.engine.map.project([8.5,53.2]);return [m.x+p.x,m.y+p.y]}")
    page.mouse.click(*box); page.wait_for_function("()=>window.picked?.hits.length", timeout=15000)
    check(page.evaluate("picked.hits.some(h=>h.detail.kind==='gauge'&&h.detail.water==='WESER')"), "Antippen im Shadow DOM liefert Pegel an die Anwendung")
    # Quelle fällt weg: Ebene verschwindet, Grund erscheint
    page.evaluate("()=>{const c=pmeEmbed.cards()[0];c.data={...pmeEmbed.sample,answers:{...pmeEmbed.sample.answers,mosaic:{contract_version:2,status:'unavailable',layers:[]}}}}"); page.wait_for_timeout(800)
    check(page.evaluate("()=>{const c=pmeEmbed.cards()[0];return !c.engine.hasLayer('radar')&&c.engine.hasLayer('warnings')&&/Radar: unavailable/.test(c.shadowRoot.querySelector('.pme-status').textContent)}"), "Weggefallenes Radar bleibt nicht als altes Bild stehen")
    check(page.evaluate("()=>pmeEmbed.cards()[1].engine.hasLayer('radar')"), "Andere Karten bleiben unberührt")
    # Umhängen erhält die Karte
    same = page.evaluate("""async()=>{const c=pmeEmbed.cards()[0],e=c.engine,host=c.parentNode;c.remove();await new Promise(r=>setTimeout(r,50));host.append(c);await new Promise(r=>setTimeout(r,900));return c.engine===e&&c.hasAttribute('ready')}""")
    check(same, "Umsortieren im Dashboard baut die Karte nicht neu auf")
    # Verstecken und Zeigen
    page.evaluate("()=>{pmeEmbed.cards()[1].style.display='none'}"); page.wait_for_timeout(600)
    before = page.evaluate("()=>pmeEmbed.cards()[1].engine.getDiagnostics().frame.frames"); page.wait_for_timeout(1500)
    check(page.evaluate("()=>pmeEmbed.cards()[1].engine.getDiagnostics().frame.frames") - before <= 2, "Versteckte Karte zeichnet nicht weiter")
    page.evaluate("()=>{pmeEmbed.cards()[1].style.display=''}"); page.wait_for_timeout(1200)
    check(page.evaluate("()=>{const c=pmeEmbed.cards()[1].engine.map.getCanvas();return c.width>300&&c.height>300}"), "Wieder gezeigte Karte hat ihre Größe")
    # Abbau
    page.evaluate("()=>{for(const o of [...document.getElementById('cards').children])o.remove()}"); page.wait_for_timeout(1500)
    left = page.evaluate("()=>PME_GL.read()"); check(left == [], f"Nach dem Entfernen lebt kein Grafikkontext mehr: {left[:1]}")
    for i in range(6):
        page.evaluate("()=>{const c=pmeEmbed.add('mitternacht','Wechsel');window.now=c}"); page.wait_for_function("()=>now.hasAttribute('ready')", timeout=60000)
        page.evaluate("()=>{now.getRootNode().host.remove()}"); page.wait_for_timeout(600)
    page.wait_for_function("()=>PME_GL.read().length===0", timeout=20000); left = page.evaluate("()=>PME_GL.read()"); check(left == [], "Sechsmal geöffnet und entfernt: nichts bleibt zurück")
    page.evaluate("()=>{const c=pmeEmbed.add('platin','Kurz');c.getRootNode().host.remove()}"); page.wait_for_timeout(1500)
    check(not errors, f"Abbau während des Aufbaus ohne Fehler: {errors[:3]}")
    page.context.close()
    # Worker verboten
    page, errors, _ = open_page(b, "?karten=1&frist=6000", noworker=True, viewport={"width": 700, "height": 900})
    page.wait_for_function(READY, arg=1, timeout=40000); page.wait_for_timeout(800)
    check("vereinfacht" in page.evaluate("()=>pmeEmbed.cards()[0].shadowRoot.querySelector('.map canvas').getAttribute('aria-label')"), "Ohne Worker folgt nach der Frist die vereinfachte Karte")
    check(page.evaluate("()=>pmeEmbed.cards()[0].engine.hasLayer('warnings')"), "Vereinfachte Karte zeigt die Warnungen")
    page.context.close()
    # Handy
    page, errors, _ = open_page(b, "?karten=2", viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
    page.wait_for_function(READY, arg=2, timeout=90000); page.wait_for_timeout(1500)
    check(page.evaluate("document.documentElement.scrollWidth") <= 390, "Handy: keine waagerechte Verschiebung")
    d = page.evaluate("()=>pmeEmbed.cards()[0].engine.getDiagnostics()"); check(d["antialias"] is False and d["pixelRatio"] == 3, f"Handy: Kantenglättung aus bei hoher Dichte ({d['canvas']})")
    check(not errors, f"Handy ohne Fehler: {errors[:3]}")
    if "--shots" in sys.argv: page.screenshot(path=sys.argv[sys.argv.index("--shots") + 1] + "/einbettung-handy.png")
    b.close()
print(f"\n{len(failures)} Fehler"); sys.exit(1 if failures else 0)
