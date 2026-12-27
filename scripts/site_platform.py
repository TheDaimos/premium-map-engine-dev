#!/usr/bin/env python3
"""Plattform ohne Home Assistant: Verbünde aus dem Paket als statische Dateien ablegen (Laboratory, öffentliche Seiten).

Aufruf: site_platform.py <Zielordner>   schreibt <Ziel>/platform.json, <Ziel>/t/<Baum>/…
"""
import json, pathlib, shutil, sys, zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]; out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / "pme")
if out.exists() and not (out / "platform.json").exists():
    sys.exit(f"{out} gehört nicht zu diesem Skript")
shutil.rmtree(out, ignore_errors=True)
own = ROOT / "custom_components/premium_map_engine"; read = lambda n: json.loads((own / "contracts" / n).read_text(encoding="utf-8"))
with zipfile.ZipFile(own / "bundle/pme-bundle.zip") as z:
    load = lambda area: [json.loads(z.read(n)) for n in z.namelist() if n.startswith(area)]
    modules = {f"{m['id']}@{m['version']}": m for m in load("modules/")}; suites = load("suites/")
    for s in suites:
        for pin in s["modules"]:
            m = modules[f"{pin['id']}@{pin['version']}"]; pin.update(requires=m["requires"], provides=m["provides"], title=m["title"])
            for name, f in m["files"].items():
                p = out / "t" / s["tree"] / name; p.parent.mkdir(parents=True, exist_ok=True); p.write_bytes(z.read(f"objects/{f['sha256']}"))
    data = {"schema": "pme.platform.v1", "suites": suites, "profiles": load("profiles/"), "features": read("features.json")["features"], "codes": read("codes.json")["codes"], "consumers": read("consumers.json")["consumers"], "terrain": "../fixtures/dem/"}
(out / "platform.json").write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
shutil.copytree(own / "frontend", out / "frontend")
print(f"{len(suites)} Verbünde nach {out}")
