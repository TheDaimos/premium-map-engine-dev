"""Premium Map Engine: zentrale Verwaltung und Auslieferung der Kartenbibliothek.

Home Assistant verwaltet und liefert aus, gezeichnet wird ausschließlich im Browser. Diese Integration holt keine
Wetterdaten, bewertet nichts und legt keine Entitäten an.
"""

from __future__ import annotations

from datetime import timedelta

from homeassistant.components import frontend, panel_custom
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EVENT_HOMEASSISTANT_STOP
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.exceptions import ConfigEntryNotReady
from homeassistant.helpers.event import async_track_time_change, async_track_time_interval
from homeassistant.helpers.typing import ConfigType
from homeassistant.helpers import config_validation as cv

from . import websocket_api
from .const import DOMAIN, INTEGRATION_VERSION, OPT_PANEL, OPT_VERIFY, PANEL_ELEMENT, PANEL_PATH, URL
from .contract import ContractError
from .downloads import DownloadView
from .http import VIEWS
from .runtime import PmeRuntime

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Adressen und Befehle einmal je Prozess anmelden; ohne geladenen Eintrag antworten sie „pme.unavailable“."""
    for view in (*VIEWS, DownloadView):
        hass.http.register_view(view())
    websocket_api.async_register(hass)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    runtime = PmeRuntime(hass, entry)
    try:
        await runtime.async_start()
    except (OSError, ContractError, ValueError) as err:
        raise ConfigEntryNotReady(f"Versionspool oder Zustand nicht lesbar: {err}") from err
    hass.data[DOMAIN] = runtime
    if runtime.options[OPT_PANEL]:
        await panel_custom.async_register_panel(
            hass, frontend_url_path=PANEL_PATH, webcomponent_name=PANEL_ELEMENT, sidebar_title="Premium Map Engine", sidebar_icon="mdi:map-legend",
            module_url=f"{URL}/client/{runtime.client_digest}/panel/pme-panel.js", require_admin=True, config={"version": INTEGRATION_VERSION},  # ohne config_panel_domain: Sonst öffnet das Zahnrad diese Verwaltung statt der Einstellungen
        )
        runtime.panel = True

    @callback
    def sweep(_now: object) -> None:
        runtime.measurements.sweep()
        runtime.downloads.sweep()
        if runtime.registry.sweep():
            runtime.async_notify()

    entry.async_on_unload(async_track_time_interval(hass, sweep, timedelta(seconds=30)))
    if runtime.options[OPT_VERIFY]:
        entry.async_on_unload(async_track_time_change(hass, runtime.async_nightly, hour=3, minute=41, second=0))
        entry.async_create_background_task(hass, runtime.async_verify(), f"{DOMAIN} Prüfsummen")

    async def stop(_event: Event) -> None:
        await runtime.async_flush()

    entry.async_on_unload(hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STOP, stop))
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    runtime: PmeRuntime | None = hass.data.pop(DOMAIN, None)
    if runtime:
        if runtime.panel:
            frontend.async_remove_panel(hass, PANEL_PATH)
        await runtime.async_flush()
    return True


async def async_remove_entry(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Vollständig entfernen: Zustand, Verlauf, Sicherungen, Versionspool, Caches."""
    await PmeRuntime(hass, entry).async_remove_files()
