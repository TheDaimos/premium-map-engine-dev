#!/usr/bin/env python3
"""Gemeinsame Prüffälle für contract.py und evaluate.js. Erwartungen stehen hier von Hand, Antworten rechnet contract.py."""
import copy, json, pathlib, sys, zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]; own = ROOT / "custom_components/premium_map_engine"; sys.path.insert(0, str(own))
import contract as c  # noqa: E402

features, codes = c.load_contract("features.json")["features"], c.load_contract("codes.json")["codes"]
z = zipfile.ZipFile(own / "bundle/pme-bundle.zip")
mods = {n: json.loads(z.read(n)) for n in z.namelist() if n.startswith("modules/")}
def suite(i):
    s = json.loads(z.read(f"suites/{i}.json"))
    for p in s["modules"]:
        m = mods[f"modules/{p['id']}@{p['version']}.json"]; p.update(requires=m["requires"], provides=m["provides"])
    return s
old, new = suite("0.9.2-dev"), suite("0.10.0-dev"); seed = lambda i: json.loads(z.read(f"profiles/{i}.json"))
stable, dev = (c.build_profile(seed(i), s, revision=1, created="2026-12-28T00:00:00Z", features=features) for i, s in (("GR-STABLE", old), ("GR-DEV", new)))
def req(**k):
    base = {"schema": c.REQUEST_SCHEMA, "consumer": {"id": "gewitterradar", "version": "4.14.46"}, "instance": {"id": "a", "session": "s"}, "api": [1]}
    return {**base, **k}
def sealed(p, **k):
    p = {**copy.deepcopy(p), **k}; return {**p, "digest": c.profile_digest(p)}
off = sealed(dev, modules=[{**m, "enabled": m["id"] != "lightning"} for m in dev["modules"]])
mixed = sealed(dev, modules=[next((x for x in dev["modules"] if x["id"] == m["id"]), m) if m["id"] == "render-core" else m for m in stable["modules"]], suite="0.9.2-dev", tree=old["tree"])
who = lambda i, v="1.0.0": {"id": i, "version": v}
cases = [("bereit", req(), stable, old, {}, "ready", None), ("Wunschfunktion fehlt", req(optional=["terrain.relief3d"]), stable, old, {}, "degraded", None), ("Pflichtfunktion fehlt", req(required=["terrain.relief3d"]), stable, old, {}, "fallback", "feature.required_missing"),
 ("Profil unbekannt", req(profile="NIX", required=["core.map"]), None, None, {}, "fallback", "profile.unknown"), ("falsche Anwendung", req(consumer=who("weather_station_premium")), stable, old, {}, "fallback", "profile.incompatible"), ("alte Anwendung", req(consumer=who("gewitterradar", "0.25.232")), stable, old, {}, "fallback", "consumer.version_incompatible"),
 ("Schnittstelle", req(api=[2, 3]), stable, old, {}, "fallback", "pme.api_incompatible"), ("Datenvertrag", req(dataContracts={"weather_router.consumer": [3]}), stable, old, {}, "fallback", "contract.data_incompatible"), ("Modul fehlt", req(), dev, new, {"missing": ["lightning@0.9.2-dev"]}, "fallback", "module.missing"), ("Modul beschädigt", req(), dev, new, {"damaged": ["synoptic@0.9.2-dev"]}, "fallback", "module.damaged"),
 ("Profil verändert", req(), {**dev, "features": dev["features"][1:]}, new, {}, "fallback", "profile.damaged"), ("ungeprüft gemischt", req(), mixed, old, {}, "fallback", "profile.combination_unverified"), ("Abhängigkeit aus", req(), off, new, {}, "fallback", "module.dependency_missing"), ("Verbund fehlt", req(), dev, None, {}, "fallback", "module.missing")]
out = {"schema": "pme.vectors.v1", "order": ["0.9.0", "0.9.2-dev", "0.9.2", "0.10.0-alpha.1", "0.10.0-alpha.2", "0.10.0-dev", "0.10.0", "0.11.0-dev", "0.11.0", "1.0.0"],
 "ranges": [["0.10.0-dev", ">=0.9.2-dev <0.11.0", True], ["0.11.0-dev", ">=0.9.2-dev <0.11.0", False], ["0.11.0", "<0.11.0", False], ["6.6.0", ">=6.6.0 <7.0.0", True], ["1.2.0", "=1.2.0", True], ["9.9.9", "*", True], ["4.14.46", ">=4.13.0 <5.0.0", True], ["5.0.0-dev", ">=4.13.0 <5.0.0", False], ["2.0.0-beta", "<2.0.0", False]],
 "canonical": [{"b": [1, 0.5, None, True], "a": {"ü": "Größe „x“", "z": ""}}, c.canonical({"b": [1, 0.5, None, True], "a": {"ü": "Größe „x“", "z": ""}})], "handshakes": []}
for name, request, profile, s, extra, status, reason in cases:
    answer = c.evaluate(c.check_request(request), profile, s, features=features, codes=codes, **extra)
    assert (answer["status"], answer["fallback"]["reason"]) == (status, reason), (name, answer["status"], answer["reasons"])
    out["handshakes"].append({"name": name, "request": request, "profile": profile, "suite": s and s["id"], **extra, "answer": answer})
out["suites"] = {s["id"]: s for s in (old, new)}
target = ROOT / "tests/platform/vectors.json"; target.parent.mkdir(parents=True, exist_ok=True); text = json.dumps(out, ensure_ascii=False) + "\n"
if "--check" in sys.argv:
    sys.exit(0 if target.read_text(encoding="utf-8") == text else "tests/platform/vectors.json ist veraltet: scripts/platform_vectors.py")
target.write_text(text, encoding="utf-8"); print(len(cases), "Fälle")
