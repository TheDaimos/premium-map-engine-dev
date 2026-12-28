"""Diagnosevertrag, Bereiche, Gestenmessung und Export2Git. Alle Daten sind künstlich."""

import copy
import importlib.util
import json
import logging
import os
import pathlib
import re
import subprocess
import sys

import pytest
from conftest import DOMAIN, ROOT, request
from github import GOOD, READONLY, REPO, GitHub

RUN = "11111111-2222-4333-8444-555555555555"
MEASUREMENT = {
    "schema": "pme.gestures.v1", "id": RUN, "startedAt": "2026-12-28T10:00:00.123Z", "durationMs": 9000, "simulated": True,
    "versions": {"client": "0.11.0-dev", "engine": "0.10.1-dev", "maplibre": "6.6.0"}, "device": {"browser": "Chrome 140", "platform": "Android", "embed": "home_assistant_app", "touchPoints": 5, "pixelRatio": 2.75, "width": 390, "height": 600},
    "ring": {"capacityMoves": 1500, "droppedMoves": 0, "gapMovesUntilMs": None}, "summary": {"contradictions": {"touch.ghost_reported": 2}, "maxGhosts": 2, "phases": [[4000, "screenshot"]], "gestures": {"rotate": 1}},
    "events": [[0, "start", {"cam": [7, 0, 0], "h": []}], [50, "movestart", {"byhand": True, "cam": [7, 0, 0], "h": ["dragpan"]}], [100, "touchstart", {"n": 3, "c": 1, "ids": [0, 1, 2], "ch": [[2, 500, 480]], "live": 1}], [120, "contradiction", {"code": "touch.ghost_reported", "n": 3}], [4000, "mark", {"label": "screenshot"}], [9000, "stop"]],
}
MODULES = [
    {"id": "rendering.frames", "category": "rendering", "status": "pass", "values": {"fps": 58.4, "frame_ms": 7.25, "gpu": None}},
    {"id": "map.tiles", "category": "map", "status": "warn", "values": {"failed": 9, "loaded": False}},
    {"id": "weather.lightning", "category": "weather", "status": "pass", "values": {"clusters": 4}},
]


@pytest.fixture
async def github(socket_enabled, hass, entry, aiohttp_server, monkeypatch):
    from custom_components.premium_map_engine import export2git

    hub = GitHub()
    server = await aiohttp_server(hub.app)
    monkeypatch.setattr(export2git, "API", f"http://127.0.0.1:{server.port}")
    return hub


@pytest.fixture
def key(hass, entry):
    hass.config_entries.async_update_entry(entry, data={**entry.data, "export_token": GOOD})


async def _open(ask, session="s1", consumer="weather_station_premium", version="3.9.0", modules=MODULES):
    await ask("consumer/handshake", request=request(consumer, version, session, f"karte-{session}"))
    await ask("consumer/report", session=session, report={"phase": "running", "modules": modules, "metrics": {"browser": "Chrome 140", "webgl2": True, "workers": True, "maps": 1}})


# ---------- Vertrag und Bereiche ----------


async def test_areas_per_instance(ask):
    """Zwei Fenster derselben Anwendung bleiben getrennt."""
    await _open(ask, "a")
    await _open(ask, "b", modules=[{**MODULES[1], "status": "pass", "values": {"failed": 0}}])
    data = await ask("admin/overview")
    assert [c["id"] for c in data["categories"]] == ["integration", "system", "engine", "rendering", "resources", "map", "weather", "consumers", "lifecycle", "interaction"]
    f = {g["id"]: g for g in data["diagnosis"]["groups"] if g["level"] == "F"}
    assert set(f) == {"a:rendering", "a:map", "a:weather", "b:map"}
    assert f["a:map"]["status"] == "warn" and f["b:map"]["status"] == "pass"
    shown = f["a:rendering"]["reports"][0]["shown"]
    assert shown["Bildrate"] == "58 Bilder/s" and shown["Rechenzeit je Bild"] == "7.2 ms" and shown["Bildabstand, 95 %"] == "nicht verfügbar"
    assert all(g["category"] for g in data["diagnosis"]["groups"])


async def test_unknown_provider_needs_no_change(ask, github, key):
    """Ein späteres Modul erscheint in Diagnose und Archiv, ohne dass Integration oder Export2Git es kennen."""
    await _open(ask, modules=[{"id": "zukunft.nebel", "category": "weather", "module": "nebel", "status": "warn", "code": "erfunden.code", "values": {"sichtweite": 120.5, "ort": "wohnzimmer", "text": "sensor.garten 53.8"}}])
    group = next(g for g in (await ask("admin/overview"))["diagnosis"]["groups"] if g["level"] == "F")
    assert group["checks"][0]["code"] is None, "Unbekannte Codes werden keiner Komponente zugeschrieben"
    await ask("admin/export2git/send", categories=["weather"])
    blob = json.dumps(next(iter(github.documents().values())), ensure_ascii=False)
    assert "zukunft.nebel" in blob and "120.5" in blob and "wohnzimmer" not in blob and "garten" not in blob


async def test_module_reports_are_limited(runtime, ask):
    await _open(ask, modules=[{"id": "x" * 80, "category": "map"}, {"id": "map.tiles", "values": {"failed": float(5), "loaded": "http://192.168.1.4/x", "Böse": 1, **{f"k{i}": i for i in range(60)}}}, {"id": "neu.falsch", "category": "gibtsnicht"}, "unsinn", *({"id": f"neu.m{i}", "category": "map"} for i in range(90))])
    got = runtime.registry.sessions["s1"]["modules"]
    assert len(got) <= 48 and "neu.falsch" not in {r["id"] for r in got}
    tiles = next(r for r in got if r["id"] == "map.tiles")
    assert tiles["values"]["loaded"] is None and len(tiles["values"]) <= 24 and "Böse" not in tiles["values"]


async def test_partial_and_full_export(ask):
    await _open(ask)
    full, some, one = await ask("admin/export"), await ask("admin/export", categories=["map", "rendering"]), await ask("admin/export", categories=["weather"])
    assert full["json"]["scope"]["complete"] and not some["json"]["scope"]["complete"]
    assert some["json"]["scope"]["categories"] == ["rendering", "map"] and {g["category"] for g in some["json"]["groups"]} == {"rendering", "map"}
    assert {g["category"] for g in one["json"]["groups"]} == {"weather"} and one["json"]["sessions"] == [] and one["json"]["modules"]
    assert "Kartenmaterial" in some["text"] and "Wettervisualisierung" not in some["text"] and "Auswahl" in some["text"]
    assert await ask("admin/export", categories=["erfunden"]) == "pme.request_invalid"
    session = full["json"]["sessions"][0]
    assert session["engine"] is None and session["modules"] == []


async def test_last_state_survives_closing(ask):
    """Am Handy ist die Karte zu, sobald man die Verwaltung öffnet: Der letzte Stand bleibt lesbar, färbt aber nichts."""
    await _open(ask, "alt")
    await ask("consumer/goodbye", session="alt")
    data = (await ask("admin/overview"))["diagnosis"]
    tiles = next(g for g in data["groups"] if g["id"] == "alt:map")
    assert tiles["ended"] and tiles["status"] == "inactive" and tiles["counted"] == 0 and tiles["checks"][0]["status"] == "warn" and "beendet" in tiles["title"]
    assert data["status"] == "pass"
    await ask("consumer/handshake", request=request("weather_station_premium", "3.9.0", "neu", "karte-alt"))
    await ask("consumer/report", session="neu", report={"phase": "running", "modules": MODULES})
    assert {g["session"] for g in (await ask("admin/overview"))["diagnosis"]["groups"] if g["level"] == "F"} == {"neu"}


# ---------- Gestenmessung ----------


async def test_measurement_roundtrip(ask, runtime):
    await _open(ask)
    assert (await ask("consumer/measurement", session="s1", measurement=MEASUREMENT)).items() >= {"id": RUN, "events": 6}.items()
    listed = (await ask("admin/overview"))["measurements"]
    assert len(listed) == 1 and listed[0]["summary"]["maxGhosts"] == 2 and "events" in listed[0] and listed[0]["events"] == 6
    report = await ask("admin/measurement", measurement=RUN)
    assert report["events"][1] == [50, "movestart", {"byhand": True, "cam": [7, 0, 0], "h": ["dragpan"]}], [100, "touchstart", {"n": 3, "c": 1, "ids": [0, 1, 2], "ch": [[2, 500, 480]], "live": 1}] and report["device"]["embed"] == "home_assistant_app"
    await ask("admin/measurement/delete", measurement=RUN)
    assert (await ask("admin/overview"))["measurements"] == []


@pytest.mark.parametrize("change", [
    {"events": [[0, "start", {"lat": 53.8}]]}, {"events": [[0, "erfunden"]]}, {"events": [[5, "start"], [1, "stop"]]}, {"events": [[0, "mark", {"label": "Sensor Wohnzimmer"}]]},
    {"events": [[i, "touchmove"] for i in range(4300)]}, {"id": "../../x"}, {"startedAt": "gestern"}, {"schema": "x"}, {"summary": {"note": "http://192.168.1.4"}},
])
async def test_measurement_rejects(ask, runtime, change):
    await _open(ask)
    assert await ask("consumer/measurement", session="s1", measurement={**copy.deepcopy(MEASUREMENT), **change}) == "pme.request_invalid"
    assert not runtime.measurements.items


async def test_measurements_expire_and_stay_bounded(ask, runtime):
    await _open(ask)
    clock = [0.0]
    runtime.measurements.now = lambda: clock[0]
    for n in range(7):
        await ask("consumer/measurement", session="s1", measurement={**MEASUREMENT, "id": f"{n}{RUN[1:]}"})
    assert len(runtime.measurements.items) == 4
    clock[0] = 7300
    runtime.measurements.sweep()
    assert not runtime.measurements.items


async def test_arming_reaches_next_handshake_only_for_that_consumer(ask):
    assert (await ask("consumer/handshake", request=request()))["measure"] is None
    await ask("admin/measurement/arm", consumer="gewitterradar", on=True)
    assert (await ask("consumer/handshake", request=request(session="s2")))["measure"] == "gestures"
    assert (await ask("consumer/handshake", request=request("weather_station_premium", "3.9.0", "s3")))["measure"] is None
    await ask("admin/measurement/arm", consumer="gewitterradar", on=False)
    assert (await ask("consumer/handshake", request=request(session="s4")))["measure"] is None
    assert await ask("admin/measurement/arm", consumer="fremd", on=True) == "pme.request_invalid"


async def test_downloads_keep_their_name(ask, runtime, hass_client_no_auth):
    """Als Server-Download behält der Bericht seinen Namen. Die Adresse gilt nur für diese Datei und läuft ab."""
    web = await hass_client_no_auth()
    await _open(ask)
    first = (await ask("consumer/measurement", session="s1", measurement=MEASUREMENT))["download"]
    files = [first, await ask("admin/download", format="json", measurement=RUN), await ask("admin/download", format="json"), await ask("admin/download", format="txt", categories=["map"])]
    assert first["name"] == "pme-gesten-2026-12-28-10-00-00.json" and re.fullmatch(r"pme-diagnose-[\d-]{19}\.json", files[2]["name"]) and re.fullmatch(r"pme-diagnose-map-[\d-]{19}\.txt", files[3]["name"])
    for file in files:
        answer = await web.get(file["url"])
        assert answer.status == 200 and answer.headers["Content-Disposition"] == f'attachment; filename="{file["name"]}"' and answer.headers["Cache-Control"] == "no-store"
    assert (await (await web.get(first["url"])).json())["id"] == RUN
    assert (await web.get(first["url"].split("?")[0])).status == 401 and (await web.get(first["url"].replace("pme-gesten", "anders"))).status == 401
    for _ in range(9):
        await ask("admin/download", format="json")
    assert len(runtime.downloads.items) == 6 and (await web.get(first["url"])).status == 404
    runtime.downloads.now = lambda: 1e12
    assert (await web.get(files[3]["url"])).status == 404


# ---------- Export2Git ----------


async def test_not_configured_sends_nothing(ask, github):
    assert await ask("admin/export2git/send") == "export.not_configured"
    assert not github.calls and not (await ask("admin/overview"))["export2git"]["configured"]


async def test_archived_export(ask, github, key, tmp_path):
    """Pfad, Metadaten und Eindeutigkeit nach dem zentralen Standard; geprüft auch mit dessen eigenem Prüfer."""
    await _open(ask)
    first, second = await ask("admin/export2git/send"), await ask("admin/export2git/send")
    assert first["exportId"] != second["exportId"] and len(github.files) == 2
    path, doc = next((p, d) for p, d in github.documents().items() if d["export"]["exportId"] == first["exportId"])
    assert first["path"] == path and first["commit"] == github.commits[path] and re.fullmatch(r"[0-9a-f]{40}", first["commit"])
    assert re.fullmatch(rf"exports/premium-map-engine/\d{{4}}-\d\d/diagnostics/\d{{4}}-\d\d-\d\dT\d\d-\d\d-\d\dZ__premium-map-engine__[^_]+__diagnostics__{first['exportId']}\.json", path)
    assert doc["application"]["id"] == "premium-map-engine" and doc["source"] == {"repository": "TheDaimos/premium-map-engine-dev", "commit": None}
    assert set(doc["test"].values()) == {None}, "ein Export ist kein Testlauf"
    assert doc["versions"]["modules"] and doc["application"]["build"] and doc["diagnosis"]["report"]["scope"]["complete"]
    status = (await ask("admin/overview"))["export2git"]
    assert status["last"]["exportId"] == second["exportId"] and status["pending"] is None
    _validate(github, tmp_path)


async def test_same_measurement_twice_keeps_run(ask, github, key, tmp_path):
    await _open(ask)
    await ask("consumer/measurement", session="s1", measurement=MEASUREMENT)
    one, two = await ask("admin/export2git/send", measurement=RUN), await ask("admin/export2git/send", measurement=RUN)
    docs = list(github.documents().values())
    assert one["exportId"] != two["exportId"] and {d["test"]["runId"] for d in docs} == {RUN} and {d["export"]["type"] for d in docs} == {"gestures"}
    assert docs[0]["export"]["capturedAt"] == "2026-12-28T10:00:00Z" and docs[0]["diagnosis"]["measurement"]["simulated"] is True
    assert (await ask("admin/overview"))["measurements"][0]["archived"]["exportId"] == two["exportId"]
    _validate(github, tmp_path)


def _validate(github, tmp_path):
    """Nur wenn das private Exportrepository daneben liegt; in der öffentlichen CI entfällt der Schritt."""
    root = pathlib.Path(os.environ.get("PME_ARCHIVE", ROOT.parent / "project-log-and-export"))
    if not (root / "tools/validate_archive.py").exists():
        return
    for name, data in github.files.items():
        p = tmp_path / "archiv" / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)
    subprocess.run(["cp", "-r", str(root / "docs"), str(tmp_path / "archiv/docs")], check=True)
    done = subprocess.run([sys.executable, str(root / "tools/validate_archive.py"), "--root", str(tmp_path / "archiv")], capture_output=True, text=True)
    assert done.returncode == 0, done.stdout
    if importlib.util.find_spec("jsonschema"):
        import jsonschema

        schema = json.loads((root / "docs/EXPORT_METADATA_V1.schema.json").read_text())
        for document in github.documents().values():
            jsonschema.validate(document, schema)


async def test_bad_permissions(hass, entry, ask, github):
    for token, code in (("falscher_schluessel_00000000", "export.auth_failed"), (READONLY, "export.forbidden")):
        hass.config_entries.async_update_entry(entry, data={"export_token": token})
        assert await ask("admin/export2git/check") == code and await ask("admin/export2git/send") == code
        assert (await ask("admin/overview"))["export2git"]["pending"]["code"] == code
        await ask("admin/export2git/discard")
    assert not github.files


async def test_only_private_target(ask, github, key):
    for change in ({"private": False}, {"full_name": "TheDaimos/anderes"}, {"archived": True}):
        for name, value in change.items():
            before = getattr(github, name)
            setattr(github, name, value)
            assert await ask("admin/export2git/send") == "export.target_rejected"
            await ask("admin/export2git/discard")
            setattr(github, name, before)
    assert not github.files and {c[1].split("/")[3] for c in github.calls} == {REPO.split("/")[1]} and all(c[0] == "GET" for c in github.calls)


async def test_answer_lost_after_storing(ask, github, key):
    """GitHub hat gespeichert, die Bestätigung ging verloren: Der Inhalt wird wiedererkannt, nichts entsteht doppelt."""
    github.fail = "danach"
    done = await ask("admin/export2git/send")
    if done == "export.network":
        github.fail = None
        done = await ask("admin/export2git/retry")
    assert list(github.files) == [done["path"]] and done["commit"] == github.commits[done["path"]]


@pytest.mark.parametrize("fault", ["500", "abbruch"])
async def test_interrupted_transfer_is_repeated_once(hass, entry, ask, github, key, fault):
    """Derselbe Export mit derselben Kennung, auch nach einem Neustart, und nie doppelt."""
    github.fail = fault
    assert await ask("admin/export2git/send") == "export.network"
    waiting = (await ask("admin/overview"))["export2git"]["pending"]
    assert waiting["tries"] == 1 and "body" not in waiting
    assert await ask("admin/export2git/send") == "export.pending"
    await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done(wait_background_tasks=True)
    github.fail = None
    done = await ask("admin/export2git/retry")
    assert done["exportId"] == waiting["exportId"] and done["path"] == waiting["path"] and list(github.files) == [done["path"]]
    assert await ask("admin/export2git/retry") == "pme.request_invalid"


async def test_never_overwrites(ask, github, key):
    github.fail = "500"
    await ask("admin/export2git/send")
    path = (await ask("admin/overview"))["export2git"]["pending"]["path"]
    github.fail, github.files[path] = None, b"anderer Inhalt"
    assert await ask("admin/export2git/retry") == "export.conflict" and github.files[path] == b"anderer Inhalt"


async def test_secret_never_leaves(hass, ask, github, key, caplog, hass_storage):
    """Schlüssel nur im Konfigurationseintrag und in der Kopfzeile an GitHub: nicht im Export, nicht im Browser, nicht im Protokoll."""
    from custom_components.premium_map_engine.contract import ContractError
    from custom_components.premium_map_engine.export2git import guard
    from homeassistant.components.diagnostics import DOMAIN as _  # noqa: F401

    caplog.set_level(logging.DEBUG)
    await _open(ask)
    answers = [await ask(name) for name in ("admin/overview", "admin/export", "admin/export2git/check", "admin/export2git/send")]
    github.fail = "abbruch"
    answers.append(await ask("admin/export2git/send"))
    assert GOOD not in json.dumps(answers) and GOOD not in caplog.text and all(GOOD.encode() not in f for f in github.files.values())
    assert GOOD not in pathlib.Path(hass.config.path(".storage", f"{DOMAIN}.export2git")).read_text()
    for bad in ({"a": "Bearer abcdefghijklmnop"}, {"a": ["github_pat_" + "a" * 20]}, {"latitude": 53.1}, {"x": {"token": "abc"}}, {"u": "http://ha.local:8123"}, {"ip": "192.168.178.20"}, {"k": f"x{GOOD}y"}):
        with pytest.raises(ContractError, match="export.secret_found"):
            guard(bad, GOOD)
    guard({"token": None, "version": "1.0.5.9"}, GOOD)


async def test_key_from_administration(hass, entry, ask, github):
    """Eintragen in der Verwaltung: nur geprüft gespeichert, ein guter Schlüssel überlebt einen falschen Versuch."""
    assert await ask("admin/export2git/configure", token="falscher_schluessel_00000000") == "export.auth_failed" and "export_token" not in entry.data
    done = await ask("admin/export2git/configure", token=f" {GOOD} ")
    assert done["configured"] and GOOD not in json.dumps(done) and entry.data["export_token"] == GOOD
    assert await ask("admin/export2git/configure", token=READONLY) == "export.forbidden" and entry.data["export_token"] == GOOD
    assert (await ask("admin/export2git/send"))["commit"]
    assert not (await ask("admin/export2git/remove_key"))["configured"] and "export_token" not in entry.data


async def test_too_large(ask, github, key, monkeypatch):
    from custom_components.premium_map_engine import export2git

    monkeypatch.setattr(export2git, "MAX_BYTES", 1000)
    assert await ask("admin/export2git/send") == "export.too_large" and not github.calls


async def test_options_store_only_checked_key(hass, entry, github, ask):
    async def step(**data):
        flow = await hass.config_entries.options.async_init(entry.entry_id)
        assert flow["type"] == "menu"
        await hass.config_entries.options.async_configure(flow["flow_id"], {"next_step_id": "export2git"})
        return await hass.config_entries.options.async_configure(flow["flow_id"], data)

    runtime = hass.data[DOMAIN]
    assert (await step())["errors"] == {"token": "empty"}
    assert (await step(token="falscher_schluessel_00000000"))["errors"] == {"token": "auth_failed"}
    assert (await step(token=READONLY))["errors"] == {"token": "forbidden"}
    github.private = False
    assert (await step(token=GOOD))["errors"] == {"token": "target_rejected"} and "export_token" not in entry.data
    github.private = True
    assert (await step(token=GOOD))["type"] == "create_entry" and entry.data["export_token"] == GOOD and "export_token" not in entry.options
    assert (await ask("admin/overview"))["export2git"]["configured"]
    form = await step(token="falscher_schluessel_00000000")
    assert GOOD not in str(form["data_schema"].schema) + str(form["description_placeholders"]) and entry.data["export_token"] == GOOD
    assert (await step(remove=True))["type"] == "create_entry" and "export_token" not in entry.data
    await hass.async_block_till_done(wait_background_tasks=True)
    assert hass.data[DOMAIN] is runtime, "kein Neuladen: offene Karten bleiben angemeldet"
