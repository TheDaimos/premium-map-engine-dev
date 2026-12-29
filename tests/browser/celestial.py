#!/usr/bin/env python3
"""0.9.2 Celestial Engine: Sonne, Mond, Finsternis, Sterne, Sternschnuppen, Verhalten je Ansicht. Wetter simuliert, Himmelsstand berechnet."""
import io, re, sys
from PIL import Image, ImageChops, ImageFilter, ImageStat
from playwright.sync_api import sync_playwright
from common import *

FX = "pmeLab.map.getDiagnostics().layers.lightning"
srv, url = serve()

def grab(page): return Image.open(io.BytesIO(shoot(page.locator("#map canvas.maplibregl-canvas")))).convert("RGB")
def rms(a, b): s = ImageStat.Stat(ImageChops.difference(a, b)); return (sum(v * v for v in s.rms) / 3) ** 0.5
def rest(page, ms=600): page.wait_for_function("()=>{const s=pmeLab.map.getDiagnostics().layers.clouds;return pmeLab.map.ready&&pmeLab.map.map.loaded()&&(!s||s.pending===0&&s.refined>=s.refineTarget)}", timeout=120000); page.wait_for_timeout(ms)
def panel(page, key, value): page.evaluate("([k,v])=>{const e=document.querySelector(`#fxPanel [data-effect=${k}]`);if(e.type==='checkbox')e.checked=v;else e.value=String(v);e.dispatchEvent(new Event('change'))}", [key, value])

with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    fine = lambda im: ImageChops.difference(im, im.filter(ImageFilter.GaussianBlur(1.6)))
    # Sonne und Mond
    page, errors = open_lab(b, url, "still=1&embed=1&quality=low&scenario=z12", viewport={"width": 412, "height": 760}); js = page.evaluate; page.wait_for_timeout(800)
    sky = js("pmeLab.map.getSky()"); check(sky["sun"] is None and sky["moon"]["source"] == "caller" and 0.7 < sky["moon"]["illuminated"] < 0.85, f"SKY9-03: Abend des 28.01.: Mond mit berechneter Phase, keine Sonne ({sky['moon']})")
    top = lambda: grab(page).crop((60, 0, 350, 230)); bright = lambda im: sum(1 for v in im.convert("L").tobytes() if v > 170)
    moon = bright(top()); js("()=>{pmeLab.timeline.seekTime(Date.parse('2026-01-28T11:30:00Z'))}"); page.wait_for_function("()=>{const s=pmeLab.map.getSky().sun,t=s?.azimuthDeg,ok=t!==undefined&&t===window.sunWas;window.sunWas=t;return ok}", polling=400, timeout=60000); js("document.querySelector('#skyLook').click()"); page.wait_for_function("()=>pmeLab.map.getCamera().pitch===83", timeout=60000); page.wait_for_timeout(1500)
    for _ in range(12):  # langsame Rechner: Sonne und Karte müssen zur selben Zeit gehören
        if abs(js("pmeLab.map.getCamera().bearing-pmeLab.map.getSky().sun.azimuthDeg")) < 0.5: break
        page.wait_for_timeout(1000)
    cam, sky = js("pmeLab.map.getCamera()"), js("pmeLab.map.getSky()"); check(abs(cam["bearing"] - sky["sun"]["azimuthDeg"]) < 0.5 and cam["pitch"] == 83, "SKY9-04: Knopf dreht die Karte zur Sonne")
    check(moon > 300 and bright(top()) > 1500, f"SKY9-05: Mond und Sonne sind im Bild ({moon}, {bright(top())} helle Bildpunkte)")
    js("document.querySelector('#skyLook').click()"); page.wait_for_function("()=>Math.abs(pmeLab.map.getCamera().bearing-160)<0.01", timeout=60000); check(abs(js("pmeLab.map.getCamera().bearing") - 160) < 0.5, "SKY9-06: zweites Tippen kehrt zurück")
    js("pmeLab.loadScenario('storm');0"); page.wait_for_timeout(700); check((lambda k: (k["reason"], k["sun"], k["moon"], k["stars"]) == ("covered", None, None, None))(js("pmeLab.map.getSky()")) and js("document.querySelector('#skyLook').disabled"), "SKY9-07: geschlossene Gewitterdecke zeigt weder Sonne noch Mond noch Sterne")
    js("pmeLab.loadScenario('z12');0"); page.wait_for_timeout(500); js("()=>{pmeLab.map.setCamera({bearing:60,pitch:84},{animate:false})}"); page.wait_for_timeout(1500)
    dots = lambda: sum(1 for v in fine(top()).convert('L').tobytes() if v > 24)
    full = dots(); panel(page, 'stars', 'stars'); page.wait_for_timeout(700); only = dots(); panel(page, 'stars', 'off'); page.wait_for_timeout(700); none = dots()
    check(full > only > none, f"SKY9-08: Sterne und Sternbilder einzeln abschaltbar ({full} > {only} > {none})")
    check(errors == [], f"SKY9: keine Fehler {errors[:2]}"); page.close()

    # Mondbilder: silbern, in der Finsternis rot
    page, errors = open_lab(b, url, "still=1&embed=1&quality=low&scenario=z14", viewport={"width": 412, "height": 640}); js = page.evaluate; page.wait_for_timeout(4000)
    red = lambda: sum(1 for r, g, bl in zip(*[iter(grab(page).crop((60, 0, 350, 260)).tobytes())] * 3) if r > 95 and r > 1.6 * g and g > bl)
    e = js("pmeLab.map.getSky().moon.eclipse"); total = red(); check(e["total"] and total > 200, f"SKY9-17: totale Finsternis zeigt den Blutmond ({e['magnitude']:.2f}, {total} rote Bildpunkte)")
    js("()=>{pmeLab.timeline.seekTime(Date.parse('2028-12-31T20:42:00Z'));pmeLab.map.setCamera({bearing:pmeLab.map.getSky().moon.azimuthDeg},{animate:false})}"); page.wait_for_timeout(2500); check(js("pmeLab.map.getSky().moon.eclipse") is None and red() < 20, f"SKY9-18: danach wieder der Silbermond ({red()})")
    panel(page, "moon", "blood"); page.wait_for_timeout(1200); check(red() > 200, "SKY9-19: Blutmond als Gestaltung wählbar"); check(errors == [], f"SKY9: keine Fehler {errors[:2]}"); page.close()

    # Sternschnuppen laufen nur bei erlaubter Bewegung
    n = "pmeLab.map.getSky().stars.meteors"
    page, errors = open_lab(b, url, "embed=1&quality=low&scenario=z13", viewport={"width": 412, "height": 640}); js = page.evaluate; page.wait_for_function(n + ">=2", timeout=90000); s = js("pmeLab.map.getSky().stars")
    check(s["shower"] == "Perseiden" and [p["name"] for p in s["planets"]] == ["Saturn"], f"SKY9-13: Perseidennacht mit Sternschnuppen, Saturn am Himmel ({s['meteors']})")
    page.emulate_media(reduced_motion="reduce"); page.wait_for_timeout(1500); a = js(n); page.wait_for_timeout(12000); check(js(n) == a, "SKY9-14: „Bewegung reduzieren“: keine Sternschnuppen"); page.emulate_media(reduced_motion="no-preference")
    js("pmeLab.map.setCamera({pitch:50},{animate:false})"); page.wait_for_timeout(1500); a = js(n); page.wait_for_timeout(12000); check(js(n) == a, "SKY9-15: ohne Himmel im Bild ebenfalls keine")
    check(errors == [], f"SKY9: keine Fehler {errors[:2]}"); page.close()

    # Gefahrenlage: Himmel standardmäßig leer, nie entfernt
    page, errors = open_lab(b, url, "still=1&embed=1&quality=low&scenario=z12", viewport={"width": 412, "height": 760}); js = page.evaluate; page.wait_for_timeout(1200)
    look = "pmeLab.map.setCamera({bearing:160,pitch:83},{animate:false});0"; js(look); page.wait_for_timeout(1500)
    top = lambda: grab(page).crop((60, 0, 350, 230)); bright = lambda: sum(1 for v in top().convert("L").tobytes() if v > 170); before = bright()
    def back():  # langsame Rechner brauchen nach dem Ansichtswechsel länger bis zum ersten vollen Bild
        for n in range(16):
            page.wait_for_timeout(1500)
            if bright() - empty > 350: break
        return (n + 1) * 1.5
    js("pmeLab.setView('hazard');0"); js(look); page.wait_for_timeout(1500); sky = js("pmeLab.map.getSky()"); empty = bright()
    check(sky["reason"] == "view" and sky["stars"] is None and before - empty > 350, f"CEL-04: Gefahrenlage ohne Sonne, Mond und Sterne ({before} → {empty} helle Bildpunkte)")
    check(js("document.querySelector('#skyLook').disabled && document.querySelector('#skyLook').title.includes('Gefahrenlage')"), "CEL-05: Knopf ist dort gesperrt und nennt den Grund")
    panel(page, "celestial", "on"); page.wait_for_timeout(1200); check(js("pmeLab.map.getSky().active") and bright() - empty > 350, "CEL-06: auf Wunsch auch in der Gefahrenlage")
    panel(page, "celestial", "auto"); js("pmeLab.setView('storm3d');0"); js(look); took = back(); check(js("pmeLab.map.getSky().active") and bright() - empty > 350, f"CEL-07 ({took} s): zurück in Storm 3D ist alles wieder da")
    panel(page, "celestial", "off"); page.wait_for_timeout(900); check(js("document.querySelector('#fxPanel [data-effect=stars]').disabled && document.querySelector('#fxPanel [data-effect=moon]').disabled") and before - bright() > 350, "CEL-08: ganz abschaltbar, abhängige Schalter gesperrt"); panel(page, "celestial", "auto")
    js("pmeLab.setTheme('platin');0"); page.wait_for_function("()=>pmeLab.map.ready", timeout=60000); js("pmeLab.setTheme('mitternacht');0"); page.wait_for_timeout(1500); page.wait_for_function("()=>pmeLab.map.ready", timeout=60000)
    for _ in range(12):  # langsame Rechner brauchen nach dem Stilwechsel länger bis zum ersten vollen Bild
        page.wait_for_timeout(2500)
        if bright() - empty > 350: break
    check(bright() - empty > 350, "CEL-09: Himmel übersteht den Stilwechsel")
    # Beim doppelten Stilwechsel fragt MapLibre mitunter noch ein Ortsschild oder eine Ringbeschriftung des verworfenen Stils an; das Bild danach stimmt (DEVELOPMENT_STATUS).
    errors = [e for e in errors if not re.search(r"pme-(place|ringlabel)\|platin\|", e)]; check(errors == [], f"CEL: keine Fehler {errors[:2]}"); page.close()

    b.close()
print(f"\n{len(failures)} Fehler"); sys.exit(1 if failures else 0)
