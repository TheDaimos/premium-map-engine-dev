"""Profile: Revisionen, Aktivierung, Rückfall, Zuordnung, Abnahme, Updates."""

import copy
import json

from conftest import BUNDLE, DOMAIN, rebuilt_bundle, request


async def test_seeds_never_accepted(runtime):
    for profile_id in runtime.state["profiles"]:
        detail = runtime.manager().detail(profile_id)
        assert detail["status"] in ("DEV", "REVIEW") and detail["policy"] == "manual" and not detail["problems"]
    stable = [runtime.manager().revision(f"{f}-STABLE") for f in ("GR", "WSP", "LAB")]
    assert {p["suite"] for p in stable} == {"0.9.2-dev"}
    assert "celestial.meteors" in stable[0]["features"] and "terrain.relief3d" not in stable[0]["features"], "Experimentelles gehört nicht in STABLE"


async def test_revision_lifecycle(runtime, ask):
    features = runtime.manager().revision("GR-DEV")["features"]
    r2 = await ask("admin/revise", profile="GR-DEV", changes={"features": [f for f in features if f != "wind.flow"], "note": "ohne Windströmung"})
    assert r2["revision"] == 2 and r2["parent"]["revision"] == 1
    assert runtime.state["profiles"]["GR-DEV"]["active"] == 1, "neue Revision ist nicht von selbst aktiv"
    diff = await ask("admin/compare", a=["GR-DEV", 1], b=["GR-DEV", 2])
    assert diff["features"] == {"added": [], "removed": ["wind.flow"]} and not diff["modules"]
    other = copy.deepcopy(runtime.state["profiles"]["GR-STABLE"])
    await ask("admin/activate", profile="GR-DEV", revision=2)
    entry = runtime.state["profiles"]["GR-DEV"]
    assert entry["active"] == 2 and entry["fallback"] == 1
    assert runtime.state["profiles"]["GR-STABLE"] == other, "andere Profile bleiben unberührt"
    await ask("admin/rollback", profile="GR-DEV")
    assert runtime.state["profiles"]["GR-DEV"]["active"] == 1
    assert not runtime.manager().summary("GR-DEV")["updateAvailable"], "eine zurückgerollte Revision wird nicht wieder angeboten"
    assert await ask("admin/delete", profile="GR-DEV", revision=1) == "pme.request_invalid"
    assert await ask("admin/revise", profile="GR-DEV", changes={}) == "pme.request_invalid"


async def test_dependencies_enforced(ask):
    """Freies Mischen ist unmöglich: Abhängigkeiten und geprüfte Zusammenstellung gelten immer."""
    assert await ask("admin/revise", profile="GR-DEV", changes={"modulesOff": ["lightning"]}) == "module.dependency_missing"
    assert await ask("admin/revise", profile="GR-DEV", changes={"modulesOff": ["render-core"]}) == "module.dependency_missing"
    assert await ask("admin/revise", profile="GR-DEV", changes={"suite": "9.9.9"}) == "module.missing"
    assert await ask("admin/revise", profile="GR-DEV", changes={"features": ["erfunden.x"]}) == "pme.request_invalid"
    assert await ask("admin/revise", profile="GR-DEV", changes={"tree": "x"}) == "pme.request_invalid"


async def test_module_off_with_features(runtime, ask):
    provided = set(runtime.pool.modules["hydrology@0.9.2-dev"]["provides"])
    features = [f for f in runtime.manager().revision("GR-DEV")["features"] if f not in provided]
    made = await ask("admin/revise", profile="GR-DEV", changes={"modulesOff": ["hydrology"], "features": features})
    assert not next(m for m in made["modules"] if m["id"] == "hydrology")["enabled"]


async def test_accept_only_with_phrase_and_protected(runtime, ask):
    assert await ask("admin/accept", profile="GR-STABLE", revision=1, phrase="ja") == "pme.request_invalid"
    before = runtime.manager().revision("GR-STABLE")["digest"]
    done = await ask("admin/accept", profile="GR-STABLE", revision=1, phrase="ABGENOMMEN")
    assert done["status"] == "ACCEPTED" and done["digest"] == before
    assert await ask("admin/policy", profile="GR-STABLE", policy="auto") == "pme.request_invalid"
    assert await ask("admin/delete", profile="GR-STABLE") == "pme.request_invalid"
    new = await ask("admin/revise", profile="GR-STABLE", changes={"title": "Neu"})
    assert new["status"] == "DEV" and runtime.manager().revision("GR-STABLE")["status"] == "ACCEPTED"


async def test_assignment_and_incompatible(runtime, ask):
    assert await ask("admin/assign", consumer="gewitterradar", profile="WSP-DEV") == "profile.incompatible"
    assert await ask("admin/assign", consumer="gewitterradar", profile="NIX") == "profile.unknown"
    await ask("admin/assign", consumer="gewitterradar", profile="GR-DEV")
    await ask("admin/assign", consumer="gewitterradar", profile="GR-EXPERIMENTAL", instance="tablet")
    assert (await ask("consumer/handshake", request=request(session="a")))["profile"]["id"] == "GR-DEV"
    assert (await ask("consumer/handshake", request=request(session="b", instance="tablet")))["profile"]["id"] == "GR-EXPERIMENTAL"
    assert await ask("admin/delete", profile="GR-DEV") == "pme.request_invalid"


def _next_suite(tmp_path):
    """Künftiges Update: neuer Verbund 0.11.0-dev mit neuer Blitz-Engine, DEV-Profil zieht nach."""
    import zipfile
    from custom_components.premium_map_engine.contract import digest, tree_digest
    import hashlib

    with zipfile.ZipFile(BUNDLE / "pme-bundle.zip") as z:
        suite, module = json.loads(z.read("suites/0.10.1-dev.json")), json.loads(z.read("modules/lightning@0.9.2-dev.json"))
    data = b"export const NEU = true;\n"
    sha = hashlib.sha256(data).hexdigest()
    module["version"] = "0.11.0-dev"
    module["files"]["src/neu.js"] = {"sha256": sha, "bytes": len(data), "type": "text/javascript"}
    module["digest"] = digest({n: f["sha256"] for n, f in module["files"].items()})
    suite["id"], suite["title"] = "0.11.0-dev", "PME 0.11.0 DEV"
    for pin in suite["modules"]:
        if pin["id"] == "lightning":
            pin.update(version="0.11.0-dev", digest=module["digest"])
    suite["tree"] = tree_digest(suite["modules"])
    out = tmp_path / "update.zip"

    def change(name, raw):
        if name.startswith("profiles/") and "-STABLE" not in name:
            return json.dumps({**json.loads(raw), "suite": "0.11.0-dev"}).encode()
        return raw

    rebuilt_bundle(out, change)
    with zipfile.ZipFile(out, "a") as z:
        z.writestr("suites/0.11.0-dev.json", json.dumps(suite))
        z.writestr("modules/lightning@0.11.0-dev.json", json.dumps(module))
        z.writestr(f"objects/{sha}", data)
    return out


async def test_update_offers_but_does_not_switch(hass, runtime, ask, tmp_path):
    folder = runtime.base / "import"
    folder.mkdir()
    _next_suite(tmp_path).rename(folder / "update.zip")
    await ask("admin/policy", profile="LAB-EXPERIMENTAL", policy="auto")
    running = await ask("consumer/handshake", request=request(session="läuft".replace("ä", "ae"), profile="GR-DEV"))
    result = await ask("admin/import", file="update.zip")
    assert result["suites"] == ["0.11.0-dev"] and len(result["revisions"]) == 6
    assert result["activated"] == ["LAB-EXPERIMENTAL r2"], "nur ausdrücklich gewählte Automatik schaltet um"
    state = runtime.state["profiles"]
    assert state["GR-DEV"]["active"] == 1 and "2" in state["GR-DEV"]["revisions"]
    assert set(state["GR-STABLE"]["revisions"]) == {"1"}, "neues DEV-Modul gelangt nie in STABLE"
    beat = await ask("consumer/heartbeat", session=running["session"])
    assert not beat["updateAvailable"]
    await ask("admin/activate", profile="GR-DEV", revision=2)
    beat = await ask("consumer/heartbeat", session=running["session"])
    assert beat["updateAvailable"] and beat["current"]["revision"] == 2
    # Der alte Verbund wird von der laufenden Karte und dem Rückfall gehalten.
    plan = await ask("admin/cleanup", dry_run=True)
    assert sorted(plan["suites"]) == ["0.10.0-dev", "0.10.1-dev", "0.10.2-dev", "0.10.3-dev", "0.10.4-dev", "0.10.5-dev", "0.10.6-dev"], "nur unbenutzte ältere Verbünde werden angeboten"
    assert await ask("admin/cleanup", dry_run=False, suites=["0.10.7-dev"]) == "pme.request_invalid"


async def test_save_failure_changes_nothing(runtime, ask, monkeypatch):
    before = copy.deepcopy(runtime.state)

    async def broken(_data):
        raise OSError("Platte voll")

    monkeypatch.setattr(runtime._store, "async_save", broken)
    assert await ask("admin/assign", consumer="gewitterradar", profile="GR-DEV") == "storage.write_failed"
    assert runtime.state == before and "state" in runtime.faults
    monkeypatch.undo()
    await ask("admin/assign", consumer="gewitterradar", profile="GR-DEV")
    assert "state" not in runtime.faults


async def test_restore_single_profile(runtime, ask):
    features = runtime.manager().revision("GR-DEV")["features"]
    await ask("admin/revise", profile="GR-DEV", changes={"features": features[:-1] if features[-1] != "core.map" else features[1:]})
    await ask("admin/activate", profile="GR-DEV", revision=2)
    await ask("admin/policy", profile="WSP-DEV", policy="notify")
    snapshots = (await ask("admin/storage"))["snapshots"]
    target = next(s["index"] for s in snapshots if s["profiles"]["GR-DEV"] == 1)
    out = await ask("admin/restore", snapshot=target, profile="GR-DEV")
    assert out["restored"] == ["GR-DEV"]
    entry = runtime.state["profiles"]["GR-DEV"]
    assert entry["active"] == 1 and "2" in entry["revisions"], "spätere Revisionen bleiben erhalten"
    assert runtime.state["profiles"]["WSP-DEV"]["policy"] == "notify"


async def test_damaged_profile_reported(runtime, ask):
    runtime.state["profiles"]["GR-DEV"]["revisions"]["1"]["features"].append("wind.flow2")
    answer = await ask("consumer/handshake", request=request(profile="GR-DEV"))
    assert answer["status"] == "fallback" and answer["fallback"]["reason"] == "profile.damaged"
    assert (await ask("consumer/handshake", request=request(session="ok")))["status"] == "ready", "GR-STABLE nicht betroffen"


async def test_import_and_cleanup_at_the_same_time(hass, runtime, tmp_path):
    """Gerade eingespielte Verbünde sind noch nicht referenziert; eine gleichzeitige Bereinigung darf sie nicht treffen."""
    import asyncio

    path = _next_suite(tmp_path)
    result, _ = await asyncio.gather(runtime.async_import(path, None, origin="Prüfung"), runtime.async_cleanup(dry_run=False))
    assert "0.11.0-dev" in runtime.pool.suites and len(result["revisions"]) == 6
    assert not (await runtime.async_verify())["missing"]
