#!/usr/bin/env python3
"""0.9.1: ruhige Wolken bei Kamerabewegung, atmosphärische Blitze, Ereignisblitze, Schalter. Alle Daten sind simuliert."""
import io, sys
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

    # CLD9: Wolkenruhe. Jedes Bewegtbild gegen das verfeinerte Standbild derselben Kamera.
    page, errors = open_lab(b, url, "still=1&embed=1&nodem=1&quality=low&theme=mitternacht&scenario=calm", viewport={"width": 520, "height": 340}); js = page.evaluate
    js("""()=>{const m=pmeLab.map;for(const l of m.listLayers())m.removeLayer(l.id);m.setLighting('golden');m.setScene({water:false});m.addLayer('clouds',{type:'clouds',meta:{semantics:'simulation'},options:{quality:'medium',style:'storm',motion:'static'},data:{areas:[{id:'a',center:[8.3,53.5],radiusKm:62,density:1}]}});m.setCamera({center:[8.3,53.35],zoom:7.1,pitch:64,bearing:-12},{animate:false});for(const l of m.map.getStyle().layers)if(l.type!=='custom'&&l.type!=='background')m.map.setLayoutProperty(l.id,'visibility','none')}"""); page.wait_for_timeout(1500); rest(page)
    SHOT = "(cam,moving)=>new Promise(r=>{const m=pmeLab.map.map;m.jumpTo(cam);if(moving)m.fire('movestart');m.once('render',()=>r(m.getCanvas().toDataURL('image/png')));m.triggerRepaint()})"
    import base64
    def frame(cam, moving): return Image.open(io.BytesIO(base64.b64decode(js(f"([c,v])=>({SHOT})(c,v)", [cam, moving]).split(",")[1]))).convert("RGB")
    cams = [{"center": [8.3, 53.35], "zoom": 7.1 + 0.01 * i, "pitch": 64, "bearing": -12 + 0.7 * i} for i in range(8)]
    fine = lambda im: ImageChops.difference(im, im.filter(ImageFilter.GaussianBlur(1.6)))
    detail = lambda im: sum(ImageStat.Stat(fine(im)).rms)
    refs = []
    for c in cams: js("c=>{pmeLab.map.map.jumpTo(c)}", c); rest(page, 150); refs.append(frame(c, False))
    js("c=>{pmeLab.map.map.jumpTo(c)}", cams[0]); rest(page, 150); run = [frame(c, True) for c in cams]
    err = [rms(a, r) for a, r in zip(run, refs)]; keep = detail(run[-1]) / detail(refs[-1])
    check(max(err[1:]) < 2.6, f"CLD9-02: Bewegtbild bleibt nah am ruhigen Bild ({', '.join(f'{e:.1f}' for e in err)}; 0.9.0: 3,2 bis 3,3)")
    check(keep > 0.7, f"CLD9-02: Wolke bleibt in Bewegung scharf ({keep:.2f} der Feinzeichnung; 0.9.0: 0,64)")
    js("pmeLab.map.map.fire('moveend')"); rest(page); check(rms(frame(cams[-1], False), refs[-1]) < 0.01, "CLD9-03: nach dem Anhalten exakt dasselbe Bild wie ohne Bewegung, kein Nachbild")
    n = js("pmeLab.map.getDiagnostics().layers.clouds.marches"); page.wait_for_timeout(1500); check(js("pmeLab.map.getDiagnostics().layers.clouds.marches") == n, "CLD9-03: danach keine weitere Rechenarbeit")
    # Stehende Karte, lebende Wolke: Die Feinzeichnung folgt der Wolke, sie flimmert nicht.
    js("pmeLab.map.updateLayer('clouds',{options:{motion:'calm',quality:'eco'}})"); page.wait_for_timeout(5000)
    live = js("()=>new Promise(r=>{const m=pmeLab.map.map,o=[];let u=-1;const S=()=>pmeLab.map.getDiagnostics().layers.clouds,g=()=>{const s=S();if(s.updates!==u){u=s.updates;o.push(m.getCanvas().toDataURL('image/png'))}if(o.length>=8){m.off('render',g);r(o)}};m.on('render',g);setTimeout(()=>{m.off('render',g);r(o)},100000)})")
    run = [Image.open(io.BytesIO(base64.b64decode(x.split(",")[1]))).convert("RGB") for x in live]
    noise = [rms(fine(a), fine(b)) for a, b in zip(run, run[1:])]; mean = sum(noise) / max(1, len(noise))
    check(len(run) >= 4 and 0 < mean < 0.45, f"CLD9-04: stehende Karte, bewegte Wolke: Feinzeichnung ruhig ({mean:.2f} je Bild)")
    check(errors == [], f"CLD9: keine Fehler {errors[:2]}"); page.close()

    # ATM9 in echter Zeit
    page, errors = open_lab(b, url, "embed=1&quality=low&scenario=z03", viewport={"width": 760, "height": 480}); js = page.evaluate
    page.wait_for_function(f"{FX}.effect.atmospheric>=2", timeout=90000); fx = js(FX)
    check(fx["activity"]["level"] == 0.75 and fx["effect"]["shown"] == 0, f"ATM9-06: hohe Aktivität blitzt atmosphärisch ohne ein einziges Ereignis ({fx['effect']['atmospheric']} Impulse)")
    check(js("[pmeLab.map.getLightningCounts(),pmeLab.map.getClusters().length]") == [{"delivered": 0, "invalid": 0, "duplicates": 0, "clustered": 0, "individual": 0}, 0], "ATM9-06: keine Zählung, kein Cluster, kein Ereignis entsteht")
    check("Illustration" in page.inner_text("#status"), "ATM9-06: im Bild als Illustration benannt")
    panel(page, "atmosphere", False); page.wait_for_timeout(2500); n = js(FX + ".effect.atmospheric"); frames = js("pmeLab.map.getDiagnostics().layers.clouds.glows"); page.wait_for_timeout(5000); fx = js(FX)
    check(fx["effect"]["atmospheric"] == n and not fx["effectRunning"] and js("pmeLab.map.getDiagnostics().layers.clouds.glows") == frames, "ATM9-07: abgeschaltet: kein Impuls, keine Bildschleife, keine Lichtberechnung")
    check(js("document.querySelector('#fxPanel [data-effect=atmosphereStrength]').disabled && document.querySelector('#fxPanel [data-effect=dynamicActivity]').disabled"), "SET9-02: abhängige Schalter sind gesperrt")
    panel(page, "atmosphere", True); panel(page, "atmosphereStrength", 1.35); panel(page, "eventStrength", 0.55); panel(page, "groundUnknown", True); panel(page, "dynamicActivity", False)
    want = {"atmosphere": True, "atmosphereStrength": 1.35, "eventStrength": 0.55, "groundUnknown": True, "dynamicActivity": False}
    for step in ["pmeLab.setView('hazard')", "pmeLab.setView('classic')", "pmeLab.setView('storm3d')", "pmeLab.setTheme('graphit')", "pmeLab.applyTime()", "pmeLab.loadScenario('z04')"]:
        js(step + ";0"); page.wait_for_timeout(700)
    page.wait_for_function("()=>pmeLab.map.ready", timeout=60000); fxs = js("({...pmeLab.state.fx})"); shown = js("Object.fromEntries([...document.querySelectorAll('#fxPanel [data-effect]')].map(e=>[e.dataset.effect,e.type==='checkbox'?e.checked:e.value]))")
    check(all(fxs[k] == v for k, v in want.items()) and shown["groundUnknown"] is True and float(shown["atmosphereStrength"]) == 1.35, "SET9-02: Einstellungen überstehen Ansichten, Kartenstil, neue Daten und Szenario")
    js("()=>{const a=pmeLab.specs().find(s=>s.type==='lightning').at(0);pmeLab.map.updateLayer('lightning',{data:{...a,activity:{...a.activity,time:a.activity.time-36e5}}})}"); page.wait_for_timeout(300); fx = js(FX)
    check(fx["activity"]["level"] == 0 and fx["activity"]["reason"], f"ATM9-08: abgelaufene Aktivität erlischt sofort ({fx['activity']['reason']})")
    check(js("pmeLab.map.getCapabilities().activity") is True, "SET9-03: gelieferte Aktivität ist als Fähigkeit abfragbar")
    # Kontextverlust während laufender Atmosphäre
    js("pmeLab.applyTime();0"); js("()=>{const g=pmeLab.map.map.painter.context.gl.getExtension('WEBGL_lose_context');g.loseContext();setTimeout(()=>g.restoreContext(),400)}"); page.wait_for_timeout(1500); page.wait_for_function("()=>pmeLab.map.ready&&pmeLab.map.map.loaded()", timeout=90000)
    page.wait_for_function(f"{FX}?.effect.atmospheric>=1", timeout=120000); check(True, "ATM9-09: nach Kontextverlust blitzt es weiter")
    check([e for e in errors if "ontext" not in e] == [], f"ATM9: keine Fehler {errors[:3]}"); page.close()

    # EVT9 in echter Zeit: eintreffende Ereignisse, jedes genau einmal
    page, errors = open_lab(b, url, "embed=1&quality=low&scenario=z06", viewport={"width": 760, "height": 480}); js = page.evaluate
    page.wait_for_function(f"{FX}.effect.shown>=3", timeout=90000); e = page.wait_for_function(f"(()=>{{const e={FX}.effect;return e.kind==='cg'&&e}})()", timeout=30000).json_value()
    check(e["illustrative"] and e["source"] == "event" and e["atmospheric"] == 0, "EVT9-06: unbekannter Typ zeichnet einen Erdblitz, geführt als Illustration")
    js("pmeLab.stopStream();0"); page.wait_for_timeout(9000); n, count = js(FX + ".effect.shown"), js("pmeLab.map.getLightningCounts().delivered")
    for _ in range(3): js("pmeLab.applyTime();0"); page.wait_for_timeout(1500)
    js("pmeLab.setTheme('platin');0"); page.wait_for_timeout(4000); page.wait_for_function("()=>pmeLab.map.ready", timeout=60000)
    after = js(FX + ".effect"); check(n <= count and after["shown"] == 0 and after["pending"] == 0, f"EVT9-07: {count} Ereignisse, höchstens {n} Impulse; Wiederlieferung und Stilwechsel lösen nichts erneut aus")
    js("pmeLab.loadScenario('z01');0"); page.wait_for_timeout(800); check(js("pmeLab.state.fx.groundUnknown") is False, "SET9-04: Szenario darf den Erdblitz ohne Typ abschalten")
    js("pmeLab.loadScenario('z02');0"); page.wait_for_timeout(800); check(js("pmeLab.state.fx.groundUnknown") is True, "SET9-04: Vorgabe eines Szenarios endet mit ihm")
    check(errors == [], f"EVT9: keine Fehler {errors[:2]}"); page.close()

    # Gewitterregler des Labors
    storm = lambda key, v: js("([k,v])=>{const e=document.querySelector(`#stormQuick [data-storm=${k}]`);e.value=v;e.dispatchEvent(new Event('change'))}", [key, v])
    page, errors = open_lab(b, url, "embed=1&quality=low&scenario=wind", viewport={"width": 400, "height": 760}); js = page.evaluate
    page.click("#fxOpen"); check(page.locator("#stormQuick select").count() == 2 and page.locator("#stormQuick select").first.is_visible(), "LAB9-01: Gewitterstärke steht am Handy oben unter dem Effektknopf")
    storm("level", "extreme"); page.wait_for_function("()=>pmeLab.state.scenario==='z11'&&pmeLab.map.ready", timeout=60000)
    page.wait_for_function(f"{FX}?.activity?.level===1", timeout=60000); check(js("[...document.querySelectorAll('[data-storm=level]')].every(e=>e.value==='extreme')"), "LAB9-02: Ohne Gewitterwolke öffnet sich das freie Gewitter; Stufe gilt sofort, beide Bedienfelder stimmen überein")
    storm("level", "none"); storm("rate", "0"); page.wait_for_timeout(900); fx = js(FX); check(fx["activity"]["level"] == 0 and js("pmeLab.map.getLightningCounts().delivered") == 0, "LAB9-03: keine Aktivität und keine Ereignisse bleiben auch aus")
    storm("rate", "60"); page.wait_for_timeout(6500); n = js("pmeLab.map.getLightningCounts().delivered"); check(3 <= n <= 9, f"LAB9-04: 60 je Minute liefern laufend erfundene Ereignisse ({n} nach 6,5 s)")
    page.wait_for_function(f"(()=>{{const e={FX}.effect;return e.kind==='cg'&&e.illustrative}})()", timeout=60000); check(True, "LAB9-05: Erdblitz zum gemeldeten Ort ist Vorgabe und als Illustration geführt")
    js("pmeLab.loadScenario('z03');0"); page.wait_for_timeout(700); check(js("pmeLab.state.storm") == {"level": "", "rate": ""} and js(FX + ".activity.level") == 0.75, "LAB9-06: Ein anderes Szenario zeigt wieder seine eigenen Vorgaben")
    check(errors == [], f"LAB9: keine Fehler {errors[:2]}"); page.close()

    # Sonne und Mond
    page, errors = open_lab(b, url, "still=1&embed=1&quality=low&scenario=z12", viewport={"width": 412, "height": 760}); js = page.evaluate; page.wait_for_timeout(800)
    sky = js("pmeLab.map.getSky()"); check(sky["sun"] is None and sky["moon"]["source"] == "caller" and 0.7 < sky["moon"]["illuminated"] < 0.85, f"SKY9-03: Abend des 28.01.: Mond mit berechneter Phase, keine Sonne ({sky['moon']})")
    top = lambda: grab(page).crop((60, 0, 350, 230)); bright = lambda im: sum(1 for v in im.convert("L").tobytes() if v > 170)
    moon = bright(top()); js("()=>{pmeLab.timeline.seekTime(Date.parse('2026-01-28T11:30:00Z'))}"); page.wait_for_timeout(900); js("document.querySelector('#skyLook').click()"); page.wait_for_function("()=>pmeLab.map.getCamera().pitch===83", timeout=60000); page.wait_for_timeout(1500)
    cam, sky = js("pmeLab.map.getCamera()"), js("pmeLab.map.getSky()"); check(abs(cam["bearing"] - sky["sun"]["azimuthDeg"]) < 0.5 and cam["pitch"] == 83, "SKY9-04: Knopf dreht die Karte zur Sonne")
    check(moon > 300 and bright(top()) > 1500, f"SKY9-05: Mond und Sonne sind im Bild ({moon}, {bright(top())} helle Bildpunkte)")
    js("document.querySelector('#skyLook').click()"); page.wait_for_function("()=>Math.abs(pmeLab.map.getCamera().bearing-160)<0.01", timeout=60000); check(abs(js("pmeLab.map.getCamera().bearing") - 160) < 0.5, "SKY9-06: zweites Tippen kehrt zurück")
    js("pmeLab.loadScenario('storm');0"); page.wait_for_timeout(700); check(js("pmeLab.map.getSky()") == {"sun": None, "moon": None, "stars": None} and js("document.querySelector('#skyLook').disabled"), "SKY9-07: geschlossene Gewitterdecke zeigt weder Sonne noch Mond noch Sterne")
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

    # Verankerung: Der Kanal trifft den gelieferten Ort am Boden, bei jeder Kamera
    page, errors = open_lab(b, url, "still=1&embed=1&quality=low&scenario=z01&flash=0.09", viewport={"width": 900, "height": 560}); js = page.evaluate; rest(page, 800)
    at = [7.95, 53.12]; data = {"type": "FeatureCollection", "features": [{"type": "Feature", "geometry": {"type": "Point", "coordinates": at}, "properties": {"id": "anker", "time": js("pmeLab.specs().find(s=>s.type==='lightning').at(0).features[0].properties.time")}}]}
    js("d=>pmeLab.map.updateLayer('lightning',{data:d,options:{groundUnknown:true,mode:'atmosphere'}})", data)
    for cam in ({"bearing": 0, "pitch": 68}, {"bearing": 55, "pitch": 60, "zoom": 7.7}):
        js("c=>pmeLab.map.setCamera(c,{animate:false})", cam); rest(page, 900); on = grab(page); q = js("a=>{const p=pmeLab.map.map.project(a);return [p.x,p.y]}", at)
        js("pmeLab.map.updateLayer('lightning',{options:{events:false}})"); page.wait_for_timeout(900); off = grab(page); js("pmeLab.map.updateLayer('lightning',{options:{events:true}})")
        d = ImageChops.difference(on, off).convert("L"); box = lambda x, y, r: d.crop((int(x - r), int(y - r), int(x + r), int(y + r))).getextrema()[1]
        rows = [y for y in range(int(q[1]) + 6, min(d.height, int(q[1]) + 60)) if d.crop((int(q[0]) - 40, y, int(q[0]) + 40, y + 1)).getextrema()[1] > 120]
        check(box(q[0], q[1], 7) > 80 and not rows, f"EVT9-08: Fußpunkt am gelieferten Ort, nichts darunter ({cam}: {box(q[0], q[1], 7)})")
    js("d=>pmeLab.map.updateLayer('lightning',{data:d})", {"type": "FeatureCollection", "features": [{"type": "Feature", "geometry": None, "properties": {"id": "x", "time": data["features"][0]["properties"]["time"]}}]}); page.wait_for_timeout(700)
    check(js(FX + ".effect.kind") is None and errors == [], f"EVT9-09: Ereignis ohne Ort: kein Effekt, kein Fehler {errors[:2]}"); page.close()

    # Reduzierte Bewegung: keine Lichtimpulse, alle Angaben bleiben
    page, errors = open_lab(b, url, "embed=1&quality=low&scenario=z07", viewport={"width": 700, "height": 460}, reduced_motion="reduce"); js = page.evaluate; page.wait_for_timeout(8000); fx = js(FX); c = js("pmeLab.map.getLightningCounts()")
    check(fx["effect"]["atmospheric"] == 0 and fx["effect"]["shown"] == 0 and c["clustered"] + c["individual"] > 50, f"A11Y9-01: „Bewegung reduzieren“ zeigt keine Impulse, aber alle Blitze ({c['clustered'] + c['individual']})"); page.close()
    b.close()
print(f"\n{len(failures)} Fehler"); sys.exit(1 if failures else 0)
