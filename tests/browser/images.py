#!/usr/bin/env python3
"""Kein Symbol und keine Zahl ohne Bild: nach Szenario-, Zoom-, Zeit- und Stilwechseln muss jedes benannte Kartenbild vorhanden sein."""
import sys
from common import *
from playwright.sync_api import sync_playwright
AUDIT = """()=>{const m=pmeLab.map.map,s=m.getStyle(),miss=new Set();let n=0;for(const l of s.layers){const e=l.layout?.['icon-image'],d=s.sources[l.source]?.data;if(l.type!=='symbol'||l.layout?.visibility==='none'||!Array.isArray(e)||e[0]!=='get'||!d?.features)continue;
for(const f of d.features){const i=f.properties?.[e[1]];if(i){n++;if(!m.hasImage(i))miss.add(l.id+': '+i)}}}return [n,[...miss]]}"""
srv, url = serve()
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS); page, errors = open_lab(b, url, "still=1&embed=1&quality=eco&scenario=w08&theme=platin", viewport={"width": 900, "height": 600}); js = page.evaluate; total = 0
    def quiet(ms=900): page.wait_for_timeout(300); page.wait_for_function("()=>pmeLab.map.ready&&pmeLab.map.map.loaded()", timeout=90000); page.wait_for_timeout(ms)
    for sc in (sys.argv[1].split(",") if len(sys.argv) > 1 else ["w08", "w09", "w10", "w14", "w18", "x14", "x15", "x19", "winter", "y03", "y06", "y07", "y08", "y10"]):
        js("id=>pmeLab.loadScenario(id)", sc); quiet(); missing = []
        zoom = js("()=>pmeLab.map.getCamera().zoom")
        # Wechsel ohne Ruhepause: Bilder dürfen nicht freigegeben werden, während ein neuer Aufbau sie schon wieder braucht
        for d in (-0.5, 0.4, -0.8):
            js("([id,z])=>{pmeLab.loadScenario(id);pmeLab.map.setCamera({zoom:z},{animate:false})}", [sc, zoom + d]); quiet(700); n, miss = js(AUDIT); total += n; missing += [f"rasch {d:+}: {m}" for m in miss]
        steps = [("Start", None)] + [(f"Zoom {d:+}", ("d=>pmeLab.map.setCamera({zoom:d},{animate:false})", zoom + d)) for d in (-0.6, 0.7, 0)] + [("Zeit zurück", ("()=>pmeLab.timeline.step(-2)", None)), ("jetzt", ("()=>pmeLab.timeline.live()", None)), ("Zoom und Zeit", ("d=>{pmeLab.map.setCamera({zoom:d},{animate:false});pmeLab.applyTime()}", zoom - 0.9)), ("zurück", ("d=>pmeLab.map.setCamera({zoom:d},{animate:false})", zoom)), ("Stil", ("()=>pmeLab.setTheme(pmeLab.map.themeId==='platin'?'horizont':'platin')", None))]
        for label, act in steps:
            if act: js(act[0], act[1]); quiet(700)
            n, miss = js(AUDIT); total += n; missing += [f"{label}: {m}" for m in miss]
        check(not missing, f"{sc}: alle benannten Kartenbilder vorhanden {missing[:4]}")
    # Frische Seite, sofortiger Zoom: So verschwanden in der Entwicklung von 0.9 die Zahlen 984 und 1032
    for sc, view in (("w08", {"zoom": 4.1, "center": [8, 54]}), ("w18", {"zoom": 4.1, "center": [8, 54]}), ("y06", {"zoom": 4.4, "center": [1, 52]})):
        other, _ = open_lab(b, url, f"still=1&embed=1&scenario={sc}&theme=platin", viewport={"width": 1600, "height": 900}); other.evaluate("v=>pmeLab.map.setCamera(v,{animate:false})", view); other.wait_for_timeout(5000)
        n, miss = other.evaluate(AUDIT); total += n; check(not miss, f"{sc} frisch geladen und sofort gezoomt {miss[:4]}"); other.close()
    check(total > 300, f"Prüfung war nicht leer: {total} Bildverweise"); b.close()
print(f"\n{len(failures)} Fehler"); sys.exit(1 if failures else 0)
