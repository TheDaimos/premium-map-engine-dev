"""Gestenmessung und Export2Git in echtem Home Assistant mit Browser und Fingereingabe.

Finger, Phantomkontakte und GitHub sind nachgestellt. Das belegt die Messung und den Übertragungsweg,
nicht das Verhalten eines Android-Geräts nach einem Drei-Finger-Screenshot.
Aufruf: gesten.py [--shots Ordner]
"""
import asyncio, json, pathlib, re, sys, threading, time
from aiohttp import web
from playwright.sync_api import sync_playwright
from github import GOOD, GitHub
from stand import ARGS, FIND, PME, ROOT, Stand

shots = pathlib.Path(sys.argv[sys.argv.index("--shots") + 1]) if "--shots" in sys.argv else None
hub, st = GitHub(), Stand(); check = st.check
loop = asyncio.new_event_loop(); threading.Thread(target=loop.run_forever, daemon=True).start()
async def serve():
    runner = web.AppRunner(hub.app); await runner.setup(); site = web.TCPSite(runner, "127.0.0.1", 0); await site.start(); return runner.addresses[0][1]
git_port = asyncio.run_coroutine_threadsafe(serve(), loop).result(10)
st.unpack(next((ROOT / "dist").glob(f"{PME}-*.zip")))
module = st.config / "custom_components" / PME / "export2git.py"; module.write_text(module.read_text().replace('"https://api.github.com"', f'"http://127.0.0.1:{git_port}"'))  # nur in dieser Wegwerf-Kopie

PANEL = "pme-admin-panel"
MAP = "document.__lab().card.map.map"
def snap(page, name):
    if shots: shots.mkdir(parents=True, exist_ok=True); page.wait_for_timeout(400); page.screenshot(path=str(shots / f"{name}.png"))
def camera(page): return page.evaluate(f"()=>{{const m={MAP},c=m.getCenter();return {{b:m.getBearing(),z:m.getZoom(),p:m.getPitch(),lng:c.lng,lat:c.lat}}}}")
def rest(page): page.wait_for_function(f"()=>!{MAP}.isMoving()", timeout=20000); page.wait_for_timeout(200)
def fingers(cdp, page, *paths, steps=14):
    """Echte Fingereingabe über den Browser: paths = [(x0,y0,x1,y1), …]"""
    at = lambda k: [{"x": a + (c - a) * k / steps, "y": b + (d - b) * k / steps, "id": i} for i, (a, b, c, d) in enumerate(paths)]
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": at(0)})
    for k in range(1, steps + 1): cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": at(k)}); page.wait_for_timeout(16)
    page.wait_for_timeout(250); cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []}); rest(page)
# Künstliche Finger nach dem Muster der Gerätemessung. keep: Phantome vom vorigen Aufruf behalten. Beim Screenshot nennt touchcancel nur einen von drei Fingern, für die anderen kommt kein Ende. Zwei Phantome, eines verschwindet, sobald ein echter Finger seine Kennung übernimmt.
PHANTOM = """async({moves,keep=false,taps=1,ende='gemessen'})=>{const m=document.__lab().card.map.map,t=m.getCanvas(),r=t.getBoundingClientRect(),wait=(ms)=>new Promise(k=>setTimeout(k,ms)),frame=()=>new Promise(requestAnimationFrame);
 const T=(id,x,y)=>new Touch({identifier:id,target:t,clientX:r.left+x*r.width,clientY:r.top+y*r.height}),fire=(type,list,changed)=>t.dispatchEvent(new TouchEvent(type,{touches:list,targetTouches:list,changedTouches:changed,bubbles:true,cancelable:true,composed:true})),P=(type,id,x,y)=>t.dispatchEvent(new PointerEvent(type,{pointerId:id,pointerType:'touch',isPrimary:false,clientX:r.left+x*r.width,clientY:r.top+y*r.height,bubbles:true,composed:true}));
 let on=window.__on??new Map();const all=()=>[...on].sort((a,b)=>a[0]-b[0]).map(([,v])=>v);
 if(!keep){on=window.__on=new Map();for(const i of [0,1,2]){P('pointerdown',200+i,.3+i*.2,.4);const f=T(i,.3+i*.2,.4);on.set(i,f);fire('touchstart',all(),[f])}if(ende==='gemessen'){const f=on.get(0);on.delete(0);fire('touchcancel',all(),[f])}else{for(const i of [0,1,2])P('pointercancel',200+i,0,0);on.delete(0)}await wait(1700)}
 for(let n=0;n<taps;n++){if(!moves.length)break;const id=moves.map((_,i)=>i);window.__p=(window.__p??300);const pid=id.map(()=>window.__p++);
  for(const i of id){P('pointerdown',pid[i],moves[i][0],moves[i][1]);const f=T(i,moves[i][0],moves[i][1]);on.set(i,f);fire('touchstart',all(),[f])}
  if(taps===1)for(let k=1;k<=16;k++){await frame();const ch=id.map((i)=>{const [a,b,c,d]=moves[i],x=a+(c-a)*k/16,y=b+(d-b)*k/16;P('pointermove',pid[i],x,y);const f=T(i,x,y);on.set(i,f);return f});fire('touchmove',all(),ch)}else await wait(40);
  if(taps===1)await wait(250);for(const i of id){const f=on.get(i);P('pointerup',pid[i],moves[i][2],moves[i][3]);on.delete(i);fire('touchend',all(),[f])}await wait(90)}}"""
COUNT = "(()=>{const a=EventTarget.prototype.addEventListener,r=EventTarget.prototype.removeEventListener,n=window.__horcher={touch:0},hit=(t)=>/^(touch|pointer|gotpointer|lostpointer)/.test(t);const seen=new WeakMap(),key=(t,f,o)=>t+(typeof o==='object'?!!o?.capture:!!o);EventTarget.prototype.addEventListener=function(t,f,o){if(f&&hit(t)){const m=seen.get(this)??seen.set(this,new Map()).get(this),k=m.get(f)??m.set(f,new Set()).get(f);if(!k.has(key(t,f,o))){k.add(key(t,f,o));n.touch++}}return a.call(this,t,f,o)};EventTarget.prototype.removeEventListener=function(t,f,o){if(f&&hit(t)&&seen.get(this)?.get(f)?.delete(key(t,f,o)))n.touch--;return r.call(this,t,f,o)}})()"

try:
    st.start(); st.onboard(); entry = st.add(PME)
    flow = st.call("/api/config/config_entries/options/flow", {"handler": entry}); check(flow["type"] == "menu" and flow["menu_options"] == ["general", "export2git"], "Konfigurieren: Auswahl Betrieb und Export2Git")
    form = st.call(f"/api/config/config_entries/options/flow/{flow['flow_id']}", {"next_step_id": "export2git"}); bad = st.call(f"/api/config/config_entries/options/flow/{flow['flow_id']}", {"token": "falscher_schluessel_00000000"}); check(bad["errors"] == {"token": "auth_failed"}, "Falscher Schlüssel wird nicht gespeichert")
    with sync_playwright() as p:
        b = p.chromium.launch(args=ARGS); page = st.page(b, "/premium-map-engine#laboratory", 412, 860, init=COUNT, has_touch=True, is_mobile=True, device_scale_factor=1)
        page.wait_for_function(f"()=>({FIND})('{PANEL}')?.state?.data", timeout=60000); st.confirm_port(page); page.wait_for_function(f"()=>({FIND})('{PANEL}')?.state?.data", timeout=60000)
        page.evaluate(f"()=>{{document.__panel=({FIND})('{PANEL}');document.__lab=()=>document.__panel.state.lab;document.__client=performance.getEntriesByType('resource').map(r=>r.name).find(n=>/client\\/gesture-panel\\.js/.test(n)).replace('gesture-panel','touch-guard')}}"); lab = page.locator(PANEL)
        # So wie eine Person: Zahnrad führt zu den Optionen, der Schlüssel geht auch direkt in der Verwaltung
        gear = st.page(b, f"/config/integrations/integration/{PME}", 412, 860); gear.wait_for_timeout(6000); gear.get_by_label("Konfigurieren").last.click(); gear.get_by_text("Export2Git").first.wait_for(timeout=20000); snap(gear, "0-zahnrad"); check("premium-map-engine?" not in gear.url, "Zahnrad öffnet die Einstellungen, nicht die Verwaltung"); gear.context.close()
        lab.get_by_role("button", name="Menü", exact=True).click(); lab.locator("nav").get_by_role("button", name="Diagnose").click(); lab.get_by_role("button", name="GitHub-Schlüssel eintragen").click(); field = lab.locator("dialog input[type=password]"); field.fill("falscher_schluessel_00000000"); snap(page, "0-schluessel"); lab.get_by_role("button", name="Prüfen und speichern").click(); lab.get_by_text("GitHub lehnt den Zugangsschlüssel ab").first.wait_for(timeout=15000)
        lab.get_by_role("button", name="GitHub-Schlüssel eintragen").click(); field.fill(GOOD); lab.get_by_role("button", name="Prüfen und speichern").click(); lab.get_by_role("button", name="Verbindung prüfen").wait_for(timeout=15000); check(True, "Schlüssel in der Verwaltung eingetragen, geprüft und gespeichert"); snap(page, "0-bereit"); lab.get_by_role("button", name="Menü", exact=True).click(); lab.locator("nav").get_by_role("button", name="Laboratory").click(); lab.get_by_label("Grundkarte").wait_for()
        lab.get_by_label("Grundkarte").select_option("offline"); lab.get_by_role("button", name="Testkarte starten").click(); page.wait_for_function("()=>['running','failed'].includes(document.__lab().status)", timeout=120000); check(page.evaluate("()=>document.__lab().status") == "running", "Testkarte läuft")
        page.wait_for_timeout(1500); before = page.evaluate("()=>__horcher.touch"); lab.get_by_role("button", name="Gestenmessung").click(); page.wait_for_function("()=>document.__lab().card.root.querySelector('div[style*=\"z-index: 30\"], div[style*=\"z-index:30\"]')", timeout=15000)
        box = lab.locator("section.box"); snap(page, "1-gestenmessung"); check(page.evaluate("()=>__horcher.touch") == before, "Offenes Feld ohne Messung hört nichts mit")
        box.get_by_role("button", name="Messung starten").click(); page.wait_for_timeout(300); check(page.evaluate("()=>__horcher.touch") > before and "small" in box.get_attribute("class"), "Messung läuft, Feld ist verkleinert")
        page.evaluate("()=>document.__lab().stage.scrollIntoView({block:'center'})"); page.wait_for_timeout(300); r = page.evaluate(f"()=>{{const b={MAP}.getCanvas().getBoundingClientRect();return [b.left,b.top,b.width,b.height]}}"); X = lambda f: r[0] + f * r[2]; Y = lambda f: r[1] + f * r[3]
        cdp = page.context.new_cdp_session(page); state = lambda: page.evaluate("()=>document.__lab().link.diagnostics.snapshot(['interaction.gestures'])[0].values"); odd = lambda: page.evaluate("async()=>(await document.__lab().link.measureGestures()).probe.state().contradictions")
        a = camera(page); fingers(cdp, page, (X(.5), Y(.7), X(.75), Y(.5))); c = camera(page); check(abs(c["lng"] - a["lng"]) > .01 and abs(c["b"] - a["b"]) < .01 and abs(c["z"] - a["z"]) < .01, f"Ein Finger verschiebt, dreht nicht: {c['b']:.2f}°")
        fingers(cdp, page, (X(.35), Y(.6), X(.2), Y(.6)), (X(.65), Y(.6), X(.8), Y(.6))); d = camera(page); check(d["z"] > c["z"] + .3, f"Zwei Finger zoomen: {c['z']:.2f} → {d['z']:.2f}")
        fingers(cdp, page, (X(.3), Y(.6), X(.4), Y(.42)), (X(.7), Y(.6), X(.6), Y(.78))); e = camera(page); check(abs(e["b"] - d["b"]) > 5, f"Zwei Finger drehen: {e['b']:.1f}°")
        if "--debug" in sys.argv: print(r, json.dumps(page.evaluate("async()=>(await document.__lab().link.measureGestures()).probe.report().events.slice(-45)")))
        check(odd() == {}, f"Gewöhnliche Gesten ergeben keinen Widerspruch: {odd()}")
        report = page.evaluate("async()=>(await document.__lab().link.measureGestures()).probe.report()"); spots = [q for x in report["events"] if x[1] == "touchmove" for q in x[2]["ch"]]; check(report["device"]["height"] > 100 and spots and all(0 <= v <= 1000 for q in spots for v in q[1:]), f"Positionen in Promille der Kartenfläche: {spots[0]}")
        lab.get_by_role("button", name="Öffnen").click(); box.get_by_role("button", name="Screenshot gemacht").click(); snap(page, "2-waehrend-der-messung"); box.get_by_role("button", name="Verkleinern").click()
        # Gemessene Lage auf dem Gerät (28.12.2026, 17:57), danach Bedienung mit echten Fingern.
        reset = lambda: (page.evaluate(f"()=>{{{MAP}.stop();{MAP}.jumpTo({{bearing:0,pitch:0,zoom:8}})}}"), camera(page))[1]  # nie die Karte selbst zurückgeben: Playwright zerlegt sie sonst
        page.evaluate("()=>document.__lab().card.touchGuard.stop()"); before -= 7  # Gegenprobe ohne Schutz: seine sieben Horcher sind weg
        f = reset(); page.evaluate(PHANTOM, {"moves": [[.5, .7, .8, .65]]}); page.wait_for_timeout(500); g = camera(page); check(abs(g["b"] - f["b"]) > 3 or abs(g["z"] - f["z"]) > .2, f"Ohne Schutz: ein Finger dreht oder zoomt, wie gemeldet ({g['b']:.1f}°, Zoom {f['z']:.2f} → {g['z']:.2f})"); found = odd()
        check({"gesture.two_finger_with_one", "pointer.first_not_primary"} <= set(found), f"Messung erkennt den Widerspruch: {found}")
        page.evaluate("async()=>{const l=document.__lab(),m=await import(document.__client);window.__guard=m.guardTouches(l.card.map.map);return 0}"); page.evaluate(PHANTOM, {"moves": []})
        f = reset(); page.evaluate(PHANTOM, {"moves": [[.5, .7, .8, .65]], "keep": True}); rest(page); g = camera(page); check(abs(g["b"] - f["b"]) < .01 and abs(g["z"] - f["z"]) < .01 and abs(g["lng"] - f["lng"]) > .05, f"Mit Schutz: ein Finger verschiebt ({g['lng'] - f['lng']:.2f}° Länge), dreht {g['b']:.1f}°, Zoom {g['z']:.2f}")
        f = reset(); page.evaluate(PHANTOM, {"moves": [[.4, .6, .25, .6], [.6, .6, .75, .6]], "keep": True}); rest(page); g = camera(page); check(g["z"] > f["z"] + .5 and abs(g["b"]) < 1, f"Mit Schutz: zwei Finger zoomen, {f['z']:.2f} → {g['z']:.2f}")
        f = reset(); page.evaluate(PHANTOM, {"moves": [[.3, .6, .4, .42], [.7, .6, .6, .78]], "keep": True}); rest(page); g = camera(page); check(abs(g["b"]) > 20, f"Mit Schutz: zwei Finger drehen, {g['b']:.1f}°")
        f = reset(); page.evaluate(PHANTOM, {"moves": [[.4, .75, .4, .45], [.6, .75, .6, .45]], "keep": True}); rest(page); g = camera(page); check(g["p"] > 10 and abs(g["b"]) < 1, f"Mit Schutz: zwei Finger neigen, {g['p']:.0f}°")
        f = reset(); page.evaluate(PHANTOM, {"moves": [[.5, .5, .5, .5]], "keep": True, "taps": 2}); page.wait_for_timeout(900); rest(page); g = camera(page); check(.8 < g["z"] - f["z"] < 1.2, f"Mit Schutz: Doppeltipp zoomt genau eine Stufe, {f['z']:.2f} → {g['z']:.2f}")
        guard = page.evaluate("()=>__guard.state"); check(guard["active"] and guard["phantoms"] == 1 and guard["episodes"] == 1, f"Eine Störung, ein Eingriff in die Karte: {guard}")
        f = reset(); page.evaluate(PHANTOM, {"moves": [[.5, .7, .8, .65]], "ende": "zeiger"}); rest(page); g = camera(page); check(abs(g["b"] - f["b"]) < .01 and abs(g["z"] - f["z"]) < .01 and g["lng"] != f["lng"], "Mit Schutz, andere Art der Störung (Zeiger abgebrochen, kein touchcancel): ein Finger verschiebt")
        fingers(cdp, page, (X(.5), Y(.7), X(.6), Y(.6))); check(not page.evaluate("()=>__guard.state.active"), "Meldet der Browser wieder richtig, ist der Schutz von selbst aus"); page.evaluate("()=>__guard.stop()")
        lab.get_by_role("button", name="Öffnen").click(); box.get_by_role("button", name="Fehler ist da").click(); box.get_by_role("button", name="Gesten der Karte neu starten").click(); check(page.evaluate(f"()=>[{MAP}.touchZoomRotate.isEnabled(),{MAP}.dragPan.isEnabled(),{MAP}.dragRotate.isEnabled()]") == [True] * 3, "Versuch „Gesten neu starten“ lässt alle Gesten eingeschaltet")
        a = camera(page); box.get_by_role("button", name="Messung beenden").click(); page.wait_for_timeout(300); check(page.evaluate("()=>__horcher.touch") == before, "Nach dem Ende sind alle Horcher weg"); snap(page, "3-ergebnis")
        with page.expect_download() as dl: box.get_by_role("button", name="Bericht speichern").click()
        check(dl.value.url.startswith(st.base) and re.fullmatch(r"pme-gesten-[\d-]{19}\.json", dl.value.suggested_filename), f"Kommt vom Server und behält den Namen: {dl.value.suggested_filename}")
        report = json.loads(pathlib.Path(dl.value.path()).read_text()); blob = json.dumps(report); check(report["schema"] == "pme.gestures.v1" and [x[1] for x in report["summary"]["phases"]] == ["screenshot", "faulty"] and report["summary"]["recoveries"] == 1, f"Bericht lokal gespeichert: {len(report['events'])} Ereignisse, {len(blob) // 1000} kB")
        check("lng" not in blob and "center" not in blob and not re.search(r"\b\d{1,2}\.\d{4,}\b", blob), "Bericht ohne Koordinaten")
        box.get_by_role("button", name="Nach Git übertragen").click(); page.wait_for_function("()=>/Übertragen:|Fehlgeschlagen/.test(document.__lab().card.root.lastElementChild.shadowRoot.textContent)", timeout=20000); snap(page, "4-uebertragen"); print("    ", page.evaluate("()=>[...document.__lab().card.root.lastElementChild.shadowRoot.querySelectorAll('p')].at(-1).textContent"))
        docs = hub.documents(); path, doc = next(iter(docs.items())); check(len(docs) == 1 and doc["export"]["type"] == "gestures" and doc["test"]["runId"] == report["id"] and doc["diagnosis"]["measurement"]["events"] == report["events"], f"Im nachgestellten Archiv: {path}")
        page.evaluate("async()=>{const l=document.__lab().link,p=await l.measureGestures();for(let i=0;i<25;i++){p.probe.start();p.probe.stop()}p.close()}"); check(page.evaluate("()=>__horcher.touch") == before, "25-mal gestartet und beendet: kein Horcher bleibt übrig")
        # Ausgelieferter Weg: neue Karte mit ihrem eigenen Schutz, Messung daneben sieht weiter, was der Browser wirklich meldet
        page.evaluate("()=>document.__lab().start()"); page.wait_for_function("()=>document.__lab().status==='running'", timeout=120000); page.wait_for_timeout(800); page.evaluate("async()=>{(await document.__lab().link.measureGestures()).probe.start()}")
        page.evaluate("()=>{delete window.__on}"); f = camera(page); page.evaluate(PHANTOM, {"moves": [[.5, .7, .8, .65]]}); rest(page); g = camera(page); seen = page.evaluate("async()=>{const l=document.__lab().link;return [l.diagnostics.snapshot(['interaction.touch_guard'])[0],(await l.measureGestures()).probe.report().events.filter(e=>e[1]==='touchmove').at(-1)[2],l.codes]}")
        check(abs(g["b"] - f["b"]) < .01 and abs(g["z"] - f["z"]) < .01 and g["lng"] != f["lng"] and seen[0]["values"]["active"] and seen[1]["n"] == 3 and seen[1]["f"] == 1 and "interaction.contact_mismatch" in seen[2], f"Ausgelieferter Schutz: verschiebt statt zu drehen; gemeldet {seen[1]['n']} Finger, Karte zählt {seen[1]['f']}"); page.evaluate("async()=>{(await document.__lab().link.measureGestures()).close()}")
        # Dasselbe mit echten Browser-Ereignissen: Ein Finger liegt still, sein Zeiger gilt als abgebrochen; der zweite bewegt sich.
        page.evaluate("()=>{delete window.__on;const l=document.__lab(),b=l.card.map.map.getCanvasContainer();window.__ids=[];b.addEventListener('pointerdown',e=>__ids.push(e.pointerId),true);l.card.map.map.stop();l.card.map.map.jumpTo({bearing:0,pitch:0,zoom:8})}"); page.evaluate("()=>document.__lab().stage.scrollIntoView({block:'center'})"); page.wait_for_timeout(300)
        def trusted(cancel):
            rest(page); f = camera(page); send = lambda kind, *pts: cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i} for i, x, y in pts]}); a = (0, X(.25), Y(.4)); send("touchStart", a)
            if cancel: page.evaluate("()=>{document.__lab().card.map.map.getCanvas().dispatchEvent(new PointerEvent('pointercancel',{pointerId:__ids.at(-1),pointerType:'touch',bubbles:true}))}")
            page.wait_for_timeout(1700); send("touchStart", a, (1, X(.5), Y(.7)))
            for k in range(1, 13): send("touchMove", a, (1, X(.5 + .02 * k), Y(.7 - .02 * k))); page.wait_for_timeout(20)
            page.wait_for_timeout(200); send("touchEnd"); page.wait_for_timeout(400); rest(page); return f, camera(page)
        f, g = trusted(True); check(abs(g["b"] - f["b"]) < .01 and abs(g["z"] - f["z"]) < .01 and abs(g["lng"] - f["lng"]) > .02, f"Echte Browser-Ereignisse, Phantom: verschiebt, dreht {g['b'] - f['b']:.1f}°")
        f, g = trusted(False); check(abs(g["b"] - f["b"]) > 3, f"Echte Browser-Ereignisse, echter ruhender Finger: zwei Finger drehen weiter, {g['b'] - f['b']:.1f}°")
        # Freigabe für eine Anwendung: Die nächste Karte bietet die Messung an und gibt sie beim Schließen ab.
        got = page.evaluate("""async()=>{const p=document.__panel;p.stopLab();await p.call('admin/measurement/arm',{consumer:'weather_station_premium',on:true});const pme=await import('/premium_map_engine/client.js'),l=await pme.connectPme(pme.hassHost(p.hass),{consumer:{id:'weather_station_premium',version:'3.9.0'},instance:{id:'probe',kind:'card'},required:['core.map']}),box=document.createElement('div');Object.assign(box.style,{position:'fixed',inset:'0',zIndex:99});document.body.append(box);const c=await l.mount(box);await new Promise(k=>setTimeout(k,1500));const panel=await l.measureGestures(),shown=!!c.root.querySelector('div').parentNode&&!!panel;panel.probe.start();await new Promise(k=>setTimeout(k,300));c.destroy();await new Promise(k=>setTimeout(k,800));await l.dispose();box.remove();await p.call('admin/measurement/arm',{consumer:'weather_station_premium',on:false});return [shown,(await p.call('admin/overview')).measurements.map(m=>m.consumer)]}""")
        check(got == [True, ["pme_laboratory", "weather_station_premium"]], f"Freigegebene Messung erscheint und wird beim Schließen der Karte übergeben: {got}")
        # Diagnose: Bereiche, Auswahl, Übertragung, Ausfall und Wiederholung
        lab.get_by_role("button", name="Menü", exact=True).click(); lab.locator("nav").get_by_role("button", name="Diagnose").click(); lab.get_by_text("Export2Git").first.wait_for(); check(lab.locator("section.area details[open]").count() == 0 and lab.locator("section.area").count() == 10, "Zehn Diagnosebereiche, anfangs eingeklappt"); snap(page, "5-diagnose")
        lab.locator("section.area").nth(9).locator("summary").first.click(); lab.get_by_text("Gestenmessungen").wait_for(); lab.locator("section.area").nth(9).scroll_into_view_if_needed(); snap(page, "6-interaktion")
        lab.get_by_role("button", name="Keinen auswählen").click(); check(lab.get_by_role("button", name="Nach Git übertragen").first.is_disabled(), "Ohne Auswahl kein Export"); lab.locator(".chips button", has_text="Rendering").click(); lab.locator(".chips button", has_text="Kartenmaterial").click(); lab.get_by_role("button", name="Nach Git übertragen").first.click(); page.wait_for_function("()=>document.__panel.state.data.export2git.last?.type==='diagnostics'", timeout=20000)
        doc = [d for d in hub.documents().values() if d["export"]["type"] == "diagnostics"][0]; check(doc["diagnosis"]["scope"] == {"categories": ["rendering", "map"], "complete": False}, "Auswahl aus zwei Bereichen übertragen"); check(lab.get_by_text("exports/premium-map-engine/").count() >= 1, "Archivpfad und Commit stehen in der Verwaltung"); page.evaluate("()=>scrollTo(0,0)"); snap(page, "7-letzter-export")
        hub.fail = "500"; lab.get_by_role("button", name="Nach Git übertragen").first.click(); lab.get_by_text("Ein Export wartet").wait_for(timeout=20000); snap(page, "8-wartet"); n = len(hub.files); hub.fail = None; lab.get_by_role("button", name="Erneut senden").click(); page.wait_for_function("()=>!document.__panel.state.data.export2git.pending", timeout=20000); check(len(hub.files) == n + 1, "GitHub-Ausfall: Export wartet und kommt beim Wiederholen genau einmal an")
        html = page.evaluate("()=>JSON.stringify(document.__panel.state)+document.__panel.shadowRoot.innerHTML"); check(GOOD not in html, "Schlüssel nicht im Browser")
        wide = page.evaluate("()=>[document.__panel.scrollWidth,document.__panel.clientWidth]"); check(wide[0] <= wide[1], f"Kein seitliches Verschieben: {wide}"); check(not page.errors, f"Keine Skriptfehler: {page.errors[:3]}"); page.context.close()
        for name, w, h in (("ipad", 1024, 768), ("desktop", 1440, 900)):
            page = st.page(b, "/premium-map-engine#diagnosis", w, h, has_touch=name == "ipad"); page.locator(PANEL).get_by_text("Export2Git").first.wait_for(timeout=60000); snap(page, f"9-{name}"); check(not page.errors, f"{name}: keine Skriptfehler"); page.context.close()
        b.close()
    log = (st.config / "lauf.log").read_text(); check(GOOD not in log, "Schlüssel nicht im Protokoll")
    ours = [l for l in log.splitlines() if PME in l and (" ERROR " in l or " WARNING " in l) and "has not been tested" not in l]; check(not ours, f"Protokoll ohne eigene Warnungen: {ours[:3]}")
finally: st.end()
print(f"\n{len(st.failures)} Fehler"); sys.exit(1 if st.failures else 0)
