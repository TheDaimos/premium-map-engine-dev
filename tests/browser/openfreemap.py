#!/usr/bin/env python3
"""Netzprüfung mit der echten OpenFreeMap-Grundkarte (läuft nur, wo der Dienst erreichbar ist, z. B. in CI).
Prüft, dass Kacheln ankommen und Grenzen, Straßen und Orte gezeichnet werden; legt je Stil ein Bild ab."""
import argparse, sys, urllib.request
from playwright.sync_api import sync_playwright
from common import ARGS, check, failures, open_lab, serve

ap = argparse.ArgumentParser(); ap.add_argument("--shots"); args = ap.parse_args()
try:
    urllib.request.urlopen(urllib.request.Request("https://tiles.openfreemap.org/planet", headers={"User-Agent": "pme-ci"}), timeout=20).read(100)
except Exception as e:
    print("NICHT GEPRÜFT: OpenFreeMap von hier nicht erreichbar:", e); sys.exit(2)
srv, url = serve()
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    for theme in ["platin", "bronze", "graphit", "mitternacht", "meteo-light", "meteo-dark", "aurora-dark", "aurora-light", "aurora-color"]:
        page, errors = open_lab(b, url, f"still=1&embed=1&quality=low&scenario=complex&base=openfreemap&theme={theme}", viewport={"width": 1100, "height": 720})
        count = lambda layers: page.evaluate("(ls) => Object.fromEntries(ls.map(l=>[l,pmeLab.map.map.queryRenderedFeatures({layers:[l]}).length]))", layers)
        # Übersicht: Orte ohne darüberliegende Fachsymbole. Nah: Landkreise liefert der Kacheldienst erst ab Kachelstufe 9.
        page.evaluate("pmeLab.loadScenario('calm');pmeLab.map.setCamera({zoom:7,center:[9.2,53.2]},{animate:false})")
        page.wait_for_timeout(7000)
        far = count(["water", "road-major", "border-state", "label-city", "label-town", "label-water", "coast"])
        page.evaluate("pmeLab.loadScenario('complex');pmeLab.map.setCamera({pitch:0,bearing:0,zoom:9.3,center:[8.8,53.1]},{animate:false})")
        page.wait_for_timeout(7000)
        near = count(["road-major", "border-district", "waterway", "label-town", "label-city"])
        check(all(far[k] > 0 for k in ["water", "road-major", "border-state", "label-city", "coast"]) and near["border-district"] > 0 and not errors, f"{theme}: weit {far} nah {near} {errors[:2]}")
        if args.shots: page.screenshot(path=f"{args.shots}/openfreemap-{theme}.png")
        page.close()
    b.close()
srv.shutdown()
print(f"\n{len(failures)} Fehler"); sys.exit(1 if failures else 0)
