"""Home-Assistant-Diagnose: derselbe bereinigte Befund wie der Export der Verwaltung."""

from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant

from .const import DOMAIN
from .diagnostics_center import build_export


async def async_get_config_entry_diagnostics(hass: HomeAssistant, entry: ConfigEntry) -> dict[str, Any]:
    runtime = hass.data.get(DOMAIN)
    return await build_export(runtime) if runtime else {"status": "pme.unavailable"}
