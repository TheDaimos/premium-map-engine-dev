"""Handshake, Sitzungen, Diagnose, Export, Rechte."""

import json
import re

import pytest
from conftest import DOMAIN, request


@pytest.fixture
def clock(runtime):
    now = {"t": 1000.0}
    runtime.registry.now = lambda: now["t"]
    return now


async def _groups(ask, level):
    return {g["id"]: g for g in (await ask("admin/overview"))["diagnosis"]["groups"] if g["level"] == level}


async def test_two_consumers_two_profiles(ask):
    gr = await ask("consumer/handshake", request=request(session="g", required=["lightning.clusters"]))
    wsp = await ask("consumer/handshake", request=request("weather_station_premium", "3.8.65", "w", profile="WSP-DEV"))
    assert gr["status"] == wsp["status"] == "ready"
    assert gr["delivery"]["root"] != wsp["delivery"]["root"], "verschiedene Verbünde gleichzeitig"
    d = await _groups(ask, "D")
    assert d["gewitterradar"]["active"] == d["weather_station_premium"]["active"] == 1


async def test_degraded_and_fallback(ask):
    soft = await ask("consumer/handshake", request=request(session="1", optional=["terrain.relief3d", "zukunft.erde3d"]))
    assert soft["status"] == "degraded" and set(soft["features"]["missing"]) == {"terrain.relief3d", "zukunft.erde3d"} and soft["delivery"]
    hard = await ask("consumer/handshake", request=request(session="2", required=["zukunft.erde3d"]))
    assert hard["status"] == "fallback" and hard["fallback"]["reason"] == "feature.required_missing"
    assert (await ask("consumer/handshake", request=request(session="3", version="0.1.0")))["fallback"]["reason"] == "consumer.version_incompatible"
    assert (await ask("consumer/handshake", request=request(session="4", api=[7])))["fallback"]["reason"] == "pme.api_incompatible"
    assert (await ask("consumer/handshake", request=request(session="5", dataContracts={"weather_router.consumer": [9]})))["fallback"]["reason"] == "contract.data_incompatible"
    assert (await ask("consumer/handshake", request=request(session="6", profile="NIX")))["fallback"]["reason"] == "profile.unknown"
    assert await ask("consumer/handshake", request={"schema": "x"}) == "pme.request_invalid"


async def test_heartbeat_timeout(runtime, ask, clock):
    before = json.dumps(runtime.state, sort_keys=True)
    await ask("consumer/handshake", request=request())
    await ask("consumer/report", session="s1", report={"phase": "running", "metrics": {"maps": 1, "webgl2": True}})
    clock["t"] += 80
    assert not runtime.registry.sweep()
    clock["t"] += 20
    assert runtime.registry.sweep() == ["s1"]
    group = (await _groups(ask, "D"))["gewitterradar"]
    assert group["active"] == 0 and group["status"] == "inactive"
    await ask("consumer/heartbeat", session="s1", visible=False)
    clock["t"] += 300
    assert not runtime.registry.sweep(), "verborgene Fenster haben länger Zeit"
    clock["t"] += 5000
    runtime.registry.sweep()
    clock["t"] += 5000
    runtime.registry.sweep()
    assert not runtime.registry.sessions
    assert json.dumps(runtime.state, sort_keys=True) == before, "Browserfenster erzeugen keine Konfiguration"
    assert await ask("consumer/heartbeat", session="s1") == "pme.request_invalid"


async def test_closed_connection_marks_window(hass, runtime, ask, clock):
    await ask("consumer/handshake", request=request())
    await ask.clients[None].close()
    await hass.async_block_till_done()
    assert runtime.registry.sessions["s1"]["connected"] is False


async def test_errors_stay_with_their_owner(ask):
    """Ein Consumer mit Fehler färbt weder den anderen noch die Engine."""
    await ask("consumer/handshake", request=request(session="g"))
    await ask("consumer/handshake", request=request("weather_station_premium", "3.8.65", "w"))
    await ask("consumer/report", session="g", report={"phase": "fallback", "codes": [{"code": "browser.webgl_unavailable"}, {"code": "renderer.fallback_active"}], "metrics": {"webgl2": False}})
    await ask("consumer/report", session="w", report={"phase": "running", "codes": [{"code": "weather.missing", "detail": "WeatherRouter"}, {"code": "erfunden"}], "metrics": {"webgl2": True, "workers": True, "maps": 1, "fps": 58.4}})
    d, b, e = await _groups(ask, "D"), await _groups(ask, "B"), await _groups(ask, "E")
    assert d["gewitterradar"]["status"] == "warn" and d["weather_station_premium"]["status"] == "pass"
    weather = next(c for c in d["weather_station_premium"]["checks"] if c["id"] == "weather")
    assert weather["status"] == "inactive" and weather["code"] == "weather.missing"
    assert all(g["status"] == "pass" for g in b.values()), "fehlende Wetterdaten sind kein Fehler der Engine"
    assert e["g"]["status"] == "fail" and e["w"]["status"] == "pass"
    assert e["w"]["measured"]["Bildrate"] == "58 Bilder/s" and e["w"]["measured"]["Temperatur"] == "nicht verfügbar" and e["w"]["measured"]["GPU-Zeit"] == "nicht verfügbar"


async def test_module_error_is_engine_error(ask):
    await ask("consumer/handshake", request=request(session="g"))
    await ask("consumer/report", session="g", report={"phase": "failed", "codes": [{"code": "module.load_failed", "detail": "synoptic"}]})
    b = await _groups(ask, "B")
    assert b["synoptic@0.9.2-dev"]["status"] == "fail" and b["lightning@0.9.2-dev"]["status"] == "pass"


async def test_metrics_are_filtered(runtime, ask):
    await ask("consumer/handshake", request=request())
    await ask("consumer/report", session="s1", report={"metrics": {"fps": 1e9, "gpuTemp": 80, "latitude": 53.8, "maps": True, "browser": "Chrome 53.8371", "platform": "Android", "frameMs": float(12.345)}, "position": [9.9, 53.8]})
    assert runtime.registry.sessions["s1"]["metrics"] == {"platform": "Android", "frameMs": 12.35}


async def test_export_is_clean(hass, runtime, ask):
    secret = {"consumer": "sensor.wohnzimmer", "instance": "lovelace-schlafzimmer", "detail": "sensor.garten_temperatur 53.8371 9.9612 token=abc"}
    await ask("consumer/handshake", request=request(session="geheim-sitzung", instance=secret["instance"]))
    await ask("consumer/handshake", request=request(secret["consumer"], "1.0", "s2"))
    await ask("consumer/report", session="geheim-sitzung", report={"phase": "running", "codes": [{"code": "weather.stale", "detail": secret["detail"]}, {"code": "module.load_failed", "detail": "lightning"}]})
    out = await ask("admin/export")
    blob = json.dumps(out, ensure_ascii=False)
    for word in ("sensor.", "schlafzimmer", "geheim", "token", "53.83", "latitude", "Mock User", str(hass.config.config_dir)):
        assert word not in blob, word
    assert not re.search(r"\b\d{1,2}\.\d{4,}\b", blob), "keine Koordinaten"
    data = out["json"]
    assert data["schema"] == "pme.export.v1" and {"weather.stale", "module.load_failed"} <= set(data["codes"])
    assert "lightning" in blob and data["open"] and "Prüfungen bestanden" in out["text"]
    assert out["repository"]["userInitiated"] and "content" not in out["repository"]


async def test_native_diagnostics(hass, entry, hass_client):
    from pytest_homeassistant_custom_component.components.diagnostics import get_diagnostics_for_config_entry
    from homeassistant.setup import async_setup_component

    assert await async_setup_component(hass, "diagnostics", {})
    data = await get_diagnostics_for_config_entry(hass, hass_client, entry)
    assert data["schema"] == "pme.export.v1"


async def test_permissions(hass, ask, hass_read_only_access_token):
    token = hass_read_only_access_token
    answer = await ask("consumer/handshake", token, request=request(session="gast"))
    assert answer["status"] == "ready", "auch Gäste dürfen Karten sehen"
    from custom_components.premium_map_engine.websocket_api import COMMANDS
    samples = {"action": "load", "profile": "GR-DEV", "revision": 1, "a": ["GR-DEV", 1], "b": ["GR-DEV", 1], "new_id": "X-1", "changes": {}, "policy": "manual", "phrase": "ABGENOMMEN", "consumer": "gewitterradar", "suite": "0.9.2-dev", "reason": None, "dry_run": True, "snapshot": 0, "file": "a.zip", "measurement": "x", "on": True, "categories": ["map"], "format": "json", "token": "x"}
    names = [c._ws_command.split("/", 1)[1] for c in COMMANDS]
    admin = [n for n in names if n.startswith("admin/")]
    assert len(admin) >= 20 and len(names) - len(admin) == 5
    for command in COMMANDS:
        name = command._ws_command.split("/", 1)[1]
        if name.startswith("admin/"):
            fields = {str(k) for k in command._ws_schema.schema if str(k) not in ("id", "type")} if command._ws_schema else set()
            assert await ask(name, token, **{k: v for k, v in samples.items() if k in fields and (k != "revision" or name not in ("admin/duplicate",))}) == "unauthorized", name
    # fremde Sitzung
    assert await ask("consumer/report", session="gast", report={"phase": "failed"}) == "pme.request_invalid"
    assert await ask("consumer/handshake", request=request(session="gast")) == "pme.request_invalid"


async def test_many_windows(runtime, ask):
    for n in range(100):
        answer = await ask("consumer/handshake", request=request(session=f"f{n}"))
        assert answer == "budget.exceeded" if n >= 96 else answer["status"] == "ready"
    await ask("consumer/goodbye", session="f0")
    assert (await ask("consumer/handshake", request=request(session="neu")))["status"] == "ready"
