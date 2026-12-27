"""Reparaturhinweise: beschädigte Module und abgebrochene Übernahmen lassen sich mit einem Klick beheben."""

from typing import Any

from homeassistant.components.repairs import ConfirmRepairFlow, RepairsFlow, RepairsFlowResult
from homeassistant.core import HomeAssistant

from .const import DOMAIN
from .contract import ContractError


class RepairPool(ConfirmRepairFlow):
    """Bündel erneut einspielen und alles nachrechnen."""

    async def async_step_confirm(self, user_input: dict[str, str] | None = None) -> RepairsFlowResult:
        if user_input is None:
            return await super().async_step_confirm(None)
        runtime = self.hass.data.get(DOMAIN)
        if runtime is None:
            return self.async_abort(reason="not_loaded")
        try:
            await runtime.async_repair()
            await runtime.async_take_bundle()
        except (ContractError, OSError):
            return self.async_abort(reason="repair_failed")
        return self.async_create_entry(data={})


async def async_create_fix_flow(hass: HomeAssistant, issue_id: str, data: dict[str, Any] | None) -> RepairsFlow:
    return RepairPool()
