"""Einrichtung, Neuladen, Entladen, Neustart, Entfernen."""

import pathlib

from conftest import DOMAIN, request
from pytest_homeassistant_custom_component.common import MockConfigEntry

from homeassistant.config_entries import ConfigEntryState


async def test_config_flow(hass):
    flow = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    assert flow["type"] == "form"
    done = await hass.config_entries.flow.async_configure(flow["flow_id"], {})
    assert done["type"] == "create_entry"
    await hass.async_block_till_done(wait_background_tasks=True)
    assert hass.data[DOMAIN].pool.suites.keys() == {"0.9.2-dev", "0.10.0-dev", "0.10.1-dev", "0.10.2-dev", "0.10.3-dev", "0.10.4-dev", "0.10.5-dev", "0.10.6-dev", "0.10.7-dev"}
    again = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    assert again["type"] == "abort"


async def test_works_alone(hass, runtime):
    """Ohne WeatherRouter, GewitterRadar und Weather Station vollständig lauffähig, keine Entitäten."""
    assert {"weather_router", "gewitterradar", "weather_station_premium"}.isdisjoint(hass.config.components)
    assert len(runtime.state["profiles"]) == 9
    assert not [s for s in hass.states.async_all() if DOMAIN in s.entity_id]


async def test_options_reload(hass, entry):
    assert hass.data["frontend_panels"]["premium-map-engine"].config_panel_domain is None, "sonst sind die Optionen über das Zahnrad nicht erreichbar"
    flow = await hass.config_entries.options.async_init(entry.entry_id)
    await hass.config_entries.options.async_configure(flow["flow_id"], {"next_step_id": "general"})
    done = await hass.config_entries.options.async_configure(flow["flow_id"], {"show_panel": False, "verify_daily": False, "cleanup_auto": False, "history_days": 7})
    assert done["type"] == "create_entry"
    await hass.async_block_till_done(wait_background_tasks=True)
    assert "premium-map-engine" not in hass.data["frontend_panels"]
    assert hass.data[DOMAIN].options["history_days"] == 7


async def test_unload_reload_repeatedly(hass, entry, ask, hass_client_no_auth):
    web = await hass_client_no_auth()
    tree = hass.data[DOMAIN].pool.suites["0.10.7-dev"]["tree"]
    for _ in range(3):
        assert await hass.config_entries.async_unload(entry.entry_id)
        assert entry.state is ConfigEntryState.NOT_LOADED and DOMAIN not in hass.data
        assert "premium-map-engine" not in hass.data["frontend_panels"]
        assert await ask("consumer/handshake", request=request()) == "pme.unavailable"
        assert (await web.get(f"/{DOMAIN}/t/{tree}/src/index.js")).status == 503
        assert await hass.config_entries.async_setup(entry.entry_id)
        await hass.async_block_till_done(wait_background_tasks=True)
        assert (await web.get(f"/{DOMAIN}/t/{tree}/src/index.js")).status == 200
    assert (await ask("consumer/handshake", request=request()))["status"] == "ready"


async def test_restart_persistence(hass, entry, ask):
    await ask("admin/duplicate", profile="GR-DEV", new_id="GR-KOPIE")
    await ask("admin/assign", consumer="gewitterradar", profile="GR-KOPIE")
    before = hass.data[DOMAIN].state
    await hass.config_entries.async_unload(entry.entry_id)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done(wait_background_tasks=True)
    after = hass.data[DOMAIN]
    assert after.state == before and after.state is not before
    assert after.manager().resolve("gewitterradar", "x", None) == "GR-KOPIE"
    assert not after.registry.sessions, "Sitzungen dürfen einen Neustart nicht überleben"


async def test_complete_removal(hass, entry):
    base = pathlib.Path(hass.config.path(DOMAIN))
    assert (base / "pool/objects").is_dir()
    assert await hass.config_entries.async_remove(entry.entry_id)
    await hass.async_block_till_done(wait_background_tasks=True)
    assert not base.exists() and not pathlib.Path(hass.config.path(".cache", DOMAIN)).exists()
    assert not list(pathlib.Path(hass.config.path(".storage")).glob(f"{DOMAIN}*"))


async def test_state_lost_uses_snapshot(hass, entry, ask):
    await ask("admin/duplicate", profile="GR-DEV", new_id="GR-KOPIE")
    await ask("admin/assign", consumer="gewitterradar", profile="GR-KOPIE")
    await ask("admin/policy", profile="GR-DEV", policy="notify")  # legt die Sicherung mit beiden Änderungen an
    await hass.config_entries.async_unload(entry.entry_id)
    pathlib.Path(hass.config.path(".storage", f"{DOMAIN}.state")).write_text("{kaputt")
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done(wait_background_tasks=True)
    assert hass.data[DOMAIN].state["assignments"]["gewitterradar"]["profile"] == "GR-KOPIE"


async def test_entry_not_ready_when_folder_blocked(hass):
    pathlib.Path(hass.config.path(DOMAIN)).write_text("keine Ordner möglich")
    item = MockConfigEntry(domain=DOMAIN, unique_id=DOMAIN)
    item.add_to_hass(hass)
    assert not await hass.config_entries.async_setup(item.entry_id)
    assert item.state is ConfigEntryState.SETUP_RETRY
