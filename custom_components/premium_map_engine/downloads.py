"""Berichte als gewöhnlicher Download vom Server.

Dateien, die erst im Browser entstehen, speichert die Home-Assistant-App für Android unter einem Namen aus Zufallszeichen.
Kommt die Datei vom Server, bleibt ihr Name erhalten. Bereitgelegt wird nur auf Knopfdruck, zehn Minuten lang, nur im Arbeitsspeicher.
"""

from __future__ import annotations

import secrets
from collections.abc import Callable
from datetime import timedelta
from typing import Any

from aiohttp import web

from homeassistant.components.http import KEY_HASS, HomeAssistantView
from homeassistant.components.http.auth import async_sign_path
from homeassistant.core import HomeAssistant, callback

from .const import DOMAIN

MAX_FILES = 6
KEEP_SECONDS = 600
TYPES = {"json": "application/json", "txt": "text/plain"}


class Downloads:
    def __init__(self, now: Callable[[], float]) -> None:
        self.now = now
        self.items: dict[str, dict[str, Any]] = {}

    def sweep(self) -> None:
        self.items = {k: v for k, v in self.items.items() if v["until"] > self.now()}

    @callback
    def offer(self, hass: HomeAssistant, connection: Any, name: str, text: str) -> dict[str, str]:
        """Datei bereitlegen. Die Adresse gilt nur für diese Datei und läuft ab."""
        self.sweep()
        while len(self.items) >= MAX_FILES:
            del self.items[next(iter(self.items))]
        key = secrets.token_urlsafe(18)
        self.items[key] = {"name": name, "body": text.encode(), "until": self.now() + KEEP_SECONDS}
        return {"name": name, "url": async_sign_path(hass, f"/api/{DOMAIN}/download/{key}/{name}", timedelta(seconds=KEEP_SECONDS), refresh_token_id=connection.refresh_token_id)}


class DownloadView(HomeAssistantView):
    url = f"/api/{DOMAIN}/download/{{key}}/{{name}}"
    name = f"api:{DOMAIN}:download"

    async def get(self, request: web.Request, key: str, name: str) -> web.Response:
        runtime = request.app[KEY_HASS].data.get(DOMAIN)
        if runtime:
            runtime.downloads.sweep()
        item = runtime.downloads.items.get(key) if runtime else None
        if item is None or item["name"] != name:
            return web.Response(status=404)
        return web.Response(body=item["body"], headers={"Content-Type": f"{TYPES[name.rsplit('.', 1)[-1]]}; charset=utf-8", "Content-Disposition": f'attachment; filename="{name}"', "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"})
