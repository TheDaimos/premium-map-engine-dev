"""Einrichtung und Optionen über die Oberfläche."""

from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlowWithReload
from homeassistant.core import callback
from homeassistant.helpers.selector import NumberSelector, NumberSelectorConfig, NumberSelectorMode, TextSelector, TextSelectorConfig, TextSelectorType

from .const import CONF_TOKEN, DEFAULTS, DOMAIN, OPT_CLEAN, OPT_DAYS, OPT_PANEL, OPT_VERIFY
from .contract import ContractError
from .export2git import REPOSITORY, Export2Git


class PmeConfigFlow(ConfigFlow, domain=DOMAIN):
    """Genau ein Eintrag; Zugangsdaten braucht nur, wer Export2Git benutzt."""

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
    """Betrieb der Verwaltung und Zugang für Export2Git; Profile werden in der Verwaltung geändert, nicht hier."""

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return self.async_show_menu(step_id="init", menu_options=["general", "export2git"])

    async def async_step_general(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(data={**user_input, OPT_DAYS: int(user_input[OPT_DAYS])})
        now = {**DEFAULTS, **self.config_entry.options}
        return self.async_show_form(step_id="general", data_schema=vol.Schema({
            vol.Required(OPT_PANEL, default=now[OPT_PANEL]): bool,
            vol.Required(OPT_VERIFY, default=now[OPT_VERIFY]): bool,
            vol.Required(OPT_CLEAN, default=now[OPT_CLEAN]): bool,
            vol.Required(OPT_DAYS, default=now[OPT_DAYS]): NumberSelector(NumberSelectorConfig(min=1, max=90, step=1, mode=NumberSelectorMode.BOX)),
        }))

    async def async_step_export2git(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Schlüssel eintragen oder entfernen. Gespeichert wird nur ein geprüfter; angezeigt wird er nie."""
        entry, errors = self.config_entry, {}
        stored = bool(entry.data.get(CONF_TOKEN))
        if user_input is not None:
            token = (user_input.get("token") or "").strip()
            rest = {k: v for k, v in entry.data.items() if k != CONF_TOKEN}
            if user_input.get("remove"):
                self.hass.config_entries.async_update_entry(entry, data=rest)
                return self.async_create_entry(data=dict(entry.options))
            if token:
                try:
                    await Export2Git(self.hass, entry).async_verify(token)
                except ContractError as err:
                    errors["token"] = err.code.split(".", 1)[1]
                else:
                    self.hass.config_entries.async_update_entry(entry, data={**rest, CONF_TOKEN: token})
                    return self.async_create_entry(data=dict(entry.options))
            elif stored:
                return self.async_create_entry(data=dict(entry.options))
            else:
                errors["token"] = "empty"
        german = self.hass.config.language.startswith("de")
        state = ("Schlüssel gespeichert" if german else "key stored") if stored else ("nicht eingerichtet" if german else "not set up")
        return self.async_show_form(step_id="export2git", errors=errors, description_placeholders={"repository": REPOSITORY, "state": state}, data_schema=vol.Schema({
            vol.Optional("token"): TextSelector(TextSelectorConfig(type=TextSelectorType.PASSWORD, autocomplete="off")),
            **({vol.Optional("remove", default=False): bool} if stored else {}),
        }))
