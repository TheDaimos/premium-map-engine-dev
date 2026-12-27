"""Kurzangaben für Einstellungen → System → Reparaturen → Systeminformationen."""

from typing import Any

from homeassistant.components import system_health
from homeassistant.core import HomeAssistant, callback

from .const import DOMAIN, INTEGRATION_VERSION


@callback
def async_register(hass: HomeAssistant, register: system_health.SystemHealthRegistration) -> None:
    register.async_register_info(_info)


async def _info(hass: HomeAssistant) -> dict[str, Any]:
    runtime = hass.data.get(DOMAIN)
    if runtime is None:
        return {"version": INTEGRATION_VERSION, "loaded": False}
    return {"version": INTEGRATION_VERSION, "loaded": True, "suites": ", ".join(runtime.pool.suites), "profiles": len(runtime.state["profiles"]), "active_maps": sum(s["maps"] for s in runtime.registry.active()), "damaged_modules": len({**runtime.pool.missing, **runtime.pool.damaged})}
