#!/usr/bin/env python3
"""Baut das Auslieferungspaket der Home-Assistant-Integration.

1. Verbünde (contracts/suites.json) in Module zerlegen (contracts/modules.json) und mit Prüfsummen versehen
2. Unveränderlichkeit prüfen: gleiche Modulversion = gleicher Inhalt (contracts/published.json)
3. bundle/pme-bundle.zip mit einmaligen Inhalten, Verträge und Client in die Integration legen
4. dist/premium_map_engine-<version>.zip (entpackt nach /config) samt SHA-256

Aufruf: build_platform.py [--check] [--publish]
  --check    nichts schreiben, nur vergleichen, ob die eingecheckte Integration zum Quellstand passt
  --publish  neue Modulversionen in published.json eintragen
"""
import argparse, fnmatch, hashlib, io, json, pathlib, subprocess, sys, tarfile, zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
DOMAIN = "premium_map_engine"
TARGET = ROOT / "custom_components" / DOMAIN
sys.path.insert(0, str(TARGET))
import contract  # noqa: E402  reine Logik der Integration

ap = argparse.ArgumentParser(); ap.add_argument("--check", action="store_true"); ap.add_argument("--publish", action="store_true"); args = ap.parse_args()
read = lambda name: json.loads((ROOT / "contracts" / name).read_text(encoding="utf-8"))
sha = lambda b: hashlib.sha256(b).hexdigest()
TYPES = {".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".geojson": "application/geo+json", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".pbf": "application/x-protobuf", ".txt": "text/plain"}
AREAS = ("src", "vendor", "fixtures/geo")
STAMP = (2026, 1, 1, 0, 0, 0)

modules, features, suites, consumers = read("modules.json")["modules"], read("features.json")["features"], read("suites.json"), read("consumers.json")
published_file = ROOT / "contracts/published.json"
published = json.loads(published_file.read_text(encoding="utf-8")) if published_file.exists() else {"schema": "pme.published.v1", "modules": {}, "suites": {}}


def tree_files(commit):
    if commit is None:
        listed = subprocess.run(["git", "ls-files", "--cached", "--others", "--exclude-standard", *AREAS], cwd=ROOT, capture_output=True, text=True, check=True).stdout.split("\n")
        return {n: (ROOT / n).read_bytes() for n in sorted(filter(None, listed)) if (ROOT / n).is_file()}
    data = subprocess.run(["git", "archive", "--format=tar", commit, *AREAS], cwd=ROOT, capture_output=True, check=True).stdout
    with tarfile.open(fileobj=io.BytesIO(data)) as t:
        return {m.name: t.extractfile(m).read() for m in t.getmembers() if m.isfile()}


def matches(name, pattern):
    return name.startswith(pattern[:-2]) if pattern.endswith("/**") else fnmatch.fnmatchcase(name, pattern)


objects, manifests, built, errors = {}, {}, {}, []
for suite in suites["suites"]:
    files = tree_files(suite["commit"]); owned = {m["id"]: {} for m in modules}
    for name, data in files.items():
        if name.endswith((".txt", ".md")) and "LICENSE" not in name:
            continue
        owner = next((m["id"] for m in modules if any(matches(name, p) for p in m["files"])), None)
        if owner is None:
            errors.append(f"{suite['id']}: {name} gehört zu keinem Modul"); continue
        kind = TYPES.get(pathlib.PurePosixPath(name).suffix)
        if kind is None:
            errors.append(f"{suite['id']}: {name} hat keinen bekannten Dateityp"); continue
        digest = sha(data); objects[digest] = data
        owned[owner][name] = {"sha256": digest, "bytes": len(data), "type": kind}
    pins = []
    for m in modules:
        version = suite["versions"].get(m["id"], m["version"]); listing = owned[m["id"]]
        if not listing:
            errors.append(f"{suite['id']}: Modul {m['id']} ist leer"); continue
        content = contract.digest({n: f["sha256"] for n, f in listing.items()}); key = f"{m['id']}@{version}"
        known = published["modules"].get(key)
        if known and known != content:
            errors.append(f"{key} ist bereits veröffentlicht und hat jetzt anderen Inhalt: Version in contracts/modules.json hochzählen"); continue
        if not known:
            if args.check:
                errors.append(f"{key} fehlt in contracts/published.json (--publish)")
            published["modules"][key] = content
        manifests[key] = {"schema": "pme.module.v1", "id": m["id"], "title": m["title"], "kind": m["kind"], "version": version, "digest": content, "requires": m["requires"], "provides": m["provides"], **({"note": m["note"]} if "note" in m else {}), "files": dict(sorted(listing.items()))}
        pins.append({"id": m["id"], "version": version, "digest": content})
    tree = contract.tree_digest(pins)
    if published["suites"].get(suite["id"], tree) != tree:
        errors.append(f"Verbund {suite['id']} ist bereits veröffentlicht und hat sich geändert: neuen Verbund in contracts/suites.json anlegen")
    published["suites"][suite["id"]] = tree
    built[suite["id"]] = {
        "schema": "pme.suite.v1", "id": suite["id"], "title": suite["title"], "tree": tree, "commit": suite["commit"], "created": suite["created"], "evidence": suite["evidence"],
        "entry": "src/index.js", "library": "vendor/maplibre/maplibre-gl.mjs", "worker": "vendor/maplibre/maplibre-gl-worker.mjs", "styles": ["vendor/maplibre/maplibre-gl.css", "src/pme.css"], "geoBase": "fixtures/geo/",
        "api": 1, "dataContracts": {"pme.layers": [1], "weather_router.consumer": [1, 2]}, "modules": pins,
    }

seeds = {}
for path in sorted((ROOT / "contracts/profiles").glob("*.json")):
    draft = json.loads(path.read_text(encoding="utf-8")); suite = built.get(draft["suite"])
    if suite is None:
        errors.append(f"{path.name}: Verbund {draft['suite']} fehlt"); continue
    full = {**suite, "modules": [{**p, "requires": manifests[f"{p['id']}@{p['version']}"]["requires"], "provides": manifests[f"{p['id']}@{p['version']}"]["provides"]} for p in suite["modules"]]}
    if draft["status"] == "ACCEPTED":
        errors.append(f"{path.name}: ACCEPTED vergibt nur Christian in der Verwaltung")
    try:
        contract.build_profile(draft, full, revision=1, created=suite["created"], features=features)
    except contract.ContractError as e:
        errors.append(f"{path.name}: {e}")
    seeds[draft["id"]] = draft
if errors:
    print("\n".join(errors)); sys.exit(1)


def packed(entries):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for name, data in sorted(entries.items()):
            info = zipfile.ZipInfo(name, STAMP); info.external_attr = 0o644 << 16
            info.compress_type = zipfile.ZIP_STORED if name.startswith("objects/") and data[:4] == b"RIFF" else zipfile.ZIP_DEFLATED
            z.writestr(info, data)
    return buffer.getvalue()


pretty = lambda o: (json.dumps(o, ensure_ascii=False, indent=1, sort_keys=True) + "\n").encode()
content = {f"suites/{k}.json": pretty(v) for k, v in built.items()} | {f"modules/{k}.json": pretty(v) for k, v in manifests.items()} | {f"profiles/{k}.json": pretty(v) for k, v in seeds.items()} | {f"objects/{k}": v for k, v in objects.items()}
bundle = packed(content)
index = {"schema": "pme.bundle.v1", "integration": suites["integration"], "content": contract.digest({n: sha(b) for n, b in content.items()}), "bytes": len(bundle), "sha256": sha(bundle), "suites": list(built), "modules": sorted(manifests), "profiles": list(seeds), "objects": len(objects)}
write = {TARGET / "bundle/pme-bundle.zip": bundle, TARGET / "bundle/index.json": pretty(index)}
for name in ("features.json", "codes.json", "consumers.json", "diagnosis.json", "terrain.json"):
    write[TARGET / "contracts" / name] = (ROOT / "contracts" / name).read_bytes()
for path in sorted((ROOT / "platform/client").glob("*.js")):
    data = path.read_bytes(); write[TARGET / "frontend/client" / path.name] = data
write[TARGET / "frontend/client/contracts.json"] = pretty({"codes": read("codes.json")["codes"], "features": features, "consumers": consumers["consumers"], "diagnosis": read("diagnosis.json")})

if args.check:
    old = json.loads((TARGET / "bundle/index.json").read_text()) if (TARGET / "bundle/index.json").exists() else {}
    stale = [str(p.relative_to(ROOT)) for p, data in write.items() if p.parent.name != "bundle" and (not p.exists() or p.read_bytes() != data)]
    if old.get("content") != index["content"]:  # Inhalt statt Zip-Bytes: zlib-Fassungen packen verschieden
        stale.append("bundle (Inhalt)")
    if old and sha((TARGET / "bundle/pme-bundle.zip").read_bytes()) != old["sha256"]:
        stale.append("bundle (Prüfsumme)")
    if stale:
        print("Nicht aktuell, bitte scripts/build_platform.py --publish ausführen:", *stale, sep="\n  "); sys.exit(1)
    print("Paket passt zum Quellstand:", index["content"][:12]); sys.exit(0)

if args.publish:
    published_file.write_text(json.dumps({**published, "modules": dict(sorted(published["modules"].items()))}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
for path, data in write.items():
    path.parent.mkdir(parents=True, exist_ok=True); path.write_bytes(data)
manifest = json.loads((TARGET / "manifest.json").read_text())
entries = {f"custom_components/{DOMAIN}/{p.relative_to(TARGET)}": p.read_bytes() for p in sorted(TARGET.rglob("*")) if p.is_file() and "__pycache__" not in p.parts}
entries |= {"LICENSE": (ROOT / "LICENSE").read_bytes(), "THIRD_PARTY_NOTICES.md": (ROOT / "THIRD_PARTY_NOTICES.md").read_bytes()}
if (ROOT / "docs/INSTALLATION.md").exists():
    entries["INSTALLATION.md"] = (ROOT / "docs/INSTALLATION.md").read_bytes()
entries["SHA256SUMS"] = "".join(f"{sha(b)}  {n}\n" for n, b in sorted(entries.items())).encode()
out = ROOT / "dist" / f"{DOMAIN}-{manifest['version']}.zip"; out.parent.mkdir(exist_ok=True); out.write_bytes(packed(entries)); (out.with_suffix(".zip.sha256")).write_text(f"{sha(out.read_bytes())}  {out.name}\n")
print(f"{len(objects)} Inhalte, {len(manifests)} Modulstände, {len(built)} Verbünde, {len(seeds)} Profile; Bündel {len(bundle) / 1e6:.2f} MB, Paket {out.stat().st_size / 1e6:.2f} MB")
