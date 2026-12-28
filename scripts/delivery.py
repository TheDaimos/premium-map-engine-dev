#!/usr/bin/env python3
"""Auslieferung über den Deploy Relay Agent.

delivery.py check                 Beschreibung und Versionsangaben prüfen
delivery.py ready <Zweig>         zusätzlich: geänderte Integration braucht eine neue Version gegenüber dem Auslieferungszweig
delivery.py version <0.10.1-dev>  Version der Integration überall setzen (danach build_platform.py --publish)
"""
import json, pathlib, re, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]; PATH = "custom_components/premium_map_engine"
PLACES = [(f"{PATH}/const.py", r'(INTEGRATION_VERSION = ")[^"]+'), (f"{PATH}/manifest.json", r'("version": ")[^"]+'), ("contracts/suites.json", r'("integration": ")[^"]+'), ("platform/client/pme-client.js", r"(CLIENT_VERSION = ')[^']+")]
git = lambda *a: subprocess.run(["git", *a], cwd=ROOT, capture_output=True, text=True)


def problems():
    out = []; relay, channel = (json.loads((ROOT / n).read_text()) for n in ("deploy-relay.json", "deploy-relay-channel.json"))
    # DRA V2 leitet die Projektkennung aus dem Repository-Namen ab und lehnt jede andere ab.
    want = re.sub(r"[^a-z0-9_]", "_", relay["source"]["repository"].split("/")[1].casefold()).strip("_")[:55]
    out += [f"{n}: Kennung muss {want} heißen" for n, v in (("deploy-relay.json", relay["project"]["id"]), ("deploy-relay-channel.json", channel["project_id"])) if v != want]
    found = {f: re.search(p, (ROOT / f).read_text())[0] for f, p in PLACES}; versions = {re.split("[\"']", v)[-1] for v in found.values()}
    if len(versions) != 1:
        out.append(f"Versionsangaben weichen ab: {found}")
    if relay["deployment"]["groups"][0]["source"] != PATH:
        out.append("deploy-relay.json zeigt nicht auf die Integration")
    return out


if sys.argv[1] == "version":
    for file, pattern in PLACES:
        p = ROOT / file; p.write_text(re.sub(pattern, lambda m: m[1] + sys.argv[2], p.read_text(), count=1))
    print("gesetzt:", sys.argv[2]); sys.exit()
found = problems()
if sys.argv[1] == "ready":
    old = git("show", f"origin/{sys.argv[2]}:{PATH}/manifest.json")
    if old.returncode == 0 and git("diff", "--quiet", f"origin/{sys.argv[2]}", "HEAD", "--", PATH).returncode:
        now = json.loads((ROOT / PATH / "manifest.json").read_text())["version"]
        if json.loads(old.stdout)["version"] == now:
            found.append(f"Integration geändert, Version aber weiter {now}: scripts/delivery.py version <neu>")
print("\n".join(found) or "Auslieferung in Ordnung"); sys.exit(1 if found else 0)
