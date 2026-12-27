"""Einrichtung und Optionen über die Oberfläche."""

from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlowWithReload
from homeassistant.core import callback
from homeassistant.helpers.selector import NumberSelector, NumberSelectorConfig, NumberSelectorMode

from .const import DEFAULTS, DOMAIN, OPT_CLEAN, OPT_DAYS, OPT_PANEL, OPT_VERIFY


class PmeConfigFlow(ConfigFlow, domain=DOMAIN):
    """Genau ein Eintrag, keine Zugangsdaten nötig."""

    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is None:
            return self.async_show_form(step_id="user")
        await self.async_set_unique_id(DOMAIN)
        self._abort_if_unique_id_configured()
        return self.async_create_entry(title="Premium Map Engine", data={})

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> "PmeOptionsFlow":
        return PmeOptionsFlow()


class PmeOptionsFlow(OptionsFlowWithReload):
    """Betrieb der Verwaltung; Profile werden dort geändert, nicht hier."""

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(data={**user_input, OPT_DAYS: int(user_input[OPT_DAYS])})
        now = {**DEFAULTS, **self.config_entry.options}
        return self.async_show_form(step_id="init", data_schema=vol.Schema({
            vol.Required(OPT_PANEL, default=now[OPT_PANEL]): bool,
            vol.Required(OPT_VERIFY, default=now[OPT_VERIFY]): bool,
            vol.Required(OPT_CLEAN, default=now[OPT_CLEAN]): bool,
            vol.Required(OPT_DAYS, default=now[OPT_DAYS]): NumberSelector(NumberSelectorConfig(min=1, max=90, step=1, mode=NumberSelectorMode.BOX)),
        }))
