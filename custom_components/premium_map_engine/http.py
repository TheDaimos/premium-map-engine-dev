"""Auslieferung an den Browser: unveränderliche Modulbäume, Client, Gelände.

Alle Inhalte sind öffentlicher Programmcode oder öffentliche Geodaten, deshalb ohne Anmeldung: Browser laden ES-Module
und Worker ohne Zugriffsschlüssel. Ausgeliefert wird nur, was in einem Manifest steht; Pfade werden nie zusammengesetzt.
"""

from __future__ import annotations

import gzip
import hashlib
import os
import uuid
from pathlib import Path
from typing import Any

from aiohttp import web

from homeassistant.components.http import KEY_HASS, HomeAssistantView
from homeassistant.core import HomeAssistant

from .const import DOMAIN, URL
from .pool import safe_path

IMMUTABLE = "public, max-age=31536000, immutable"
TEXT = ("text/", "application/json", "application/geo+json", "image/svg+xml")
TYPES = {".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".webp": "image/webp", ".png": "image/png"}


def runtime_of(hass: HomeAssistant) -> Any | None:
    """Laufzeit der geladenen Integration; None nach dem Entladen (Adressen lassen sich in HA nicht abmelden)."""
    return hass.data.get(DOMAIN)


def _answer(body: bytes, kind: str, *, cache: str = IMMUTABLE, encoding: str | None = None, etag: str | None = None) -> web.Response:
    headers = {"Content-Type": f"{kind}; charset=utf-8" if kind.startswith(TEXT) else kind, "Cache-Control": cache, "X-Content-Type-Options": "nosniff", "Vary": "Accept-Encoding"}
    if encoding:
        headers["Content-Encoding"] = encoding
    if etag:
        headers["ETag"] = f'"{etag}"'
    return web.Response(body=body, headers=headers)


def _gone(code: str, status: int) -> web.Response:
    return web.json_response({"code": code}, status=status, headers={"Cache-Control": "no-store"})


class TreeView(HomeAssistantView):
    """`/premium_map_engine/t/<Baum>/<Pfad>`: ein geprüfter Verbund unter seiner Prüfsumme."""

    url = URL + "/t/{tree}/{path:.+}"
    name = f"{DOMAIN}:tree"
    requires_auth = False

    async def get(self, request: web.Request, tree: str, path: str) -> web.Response:
        hass = request.app[KEY_HASS]
        runtime = runtime_of(hass)
        if runtime is None:
            return _gone("pme.unavailable", 503)
        found = runtime.pool.find(tree, path)
        if found is None:
            return _gone("module.missing", 404)
        file, entry = found
        if request.headers.get("If-None-Match") == f'"{entry["sha256"]}"':
            return web.Response(status=304, headers={"ETag": f'"{entry["sha256"]}"', "Cache-Control": IMMUTABLE})
        packed = entry["type"].startswith(TEXT) and "gzip" in request.headers.get("Accept-Encoding", "")
        body = await hass.async_add_executor_job(_read, file, entry, runtime.cache / "runtime", packed, runtime.verified)
        if body is None:
            runtime.pool.report_damage(entry["sha256"])
            runtime.async_refresh_issues()
            return _gone("module.damaged", 503)
        return _answer(body, entry["type"], encoding="gzip" if packed else None, etag=entry["sha256"])


def _read(file: Path, entry: dict[str, Any], cache: Path, packed: bool, verified: set[str]) -> bytes | None:
    """Inhalt lesen und beim ersten Mal gegen seine Prüfsumme halten. Beschädigtes wird nie ausgeliefert."""
    sha = entry["sha256"]
    small = cache / f"{sha}.gz"
    try:
        if packed and sha in verified:
            try:
                return small.read_bytes()
            except OSError:
                pass
        data = file.read_bytes()
    except OSError:
        return None
    if sha not in verified:
        if hashlib.sha256(data).hexdigest() != sha:
            return None
        verified.add(sha)
    if not packed:
        return data
    out = gzip.compress(data, 6, mtime=0)
    try:
        cache.mkdir(parents=True, exist_ok=True)
        temporary = cache / f".{sha}.{uuid.uuid4().hex[:8]}"
        temporary.write_bytes(out)
        os.replace(temporary, small)
    except OSError:
        pass  # der Cache ist nur eine Beschleunigung
    return out


class ClientView(HomeAssistantView):
    """`/premium_map_engine/client/<Prüfsumme>/<Pfad>`: Browser-Client und Verwaltung dieser Integrationsversion."""

    url = URL + "/client/{mark}/{path:.+}"
    name = f"{DOMAIN}:client"
    requires_auth = False

    async def get(self, request: web.Request, mark: str, path: str) -> web.Response:
        runtime = runtime_of(request.app[KEY_HASS])
        if runtime is None:
            return _gone("pme.unavailable", 503)
        body = runtime.client_files.get(path)
        if body is None:
            return _gone("module.missing", 404)
        # Ein altes Fenster bekommt weiter eine Antwort, sie wird aber nicht unter fremder Prüfsumme festgehalten.
        return _answer(body, TYPES[Path(path).suffix], cache=IMMUTABLE if mark == runtime.client_digest else "no-store")


class EntryView(HomeAssistantView):
    """`/premium_map_engine/client.js`: fester Einstieg, der auf die aktuelle Fassung zeigt."""

    url = URL + "/client.js"
    name = f"{DOMAIN}:entry"
    requires_auth = False

    async def get(self, request: web.Request) -> web.Response:
        runtime = runtime_of(request.app[KEY_HASS])
        if runtime is None:
            return _gone("pme.unavailable", 503)
        return _answer(f"export * from './client/{runtime.client_digest}/client/pme-client.js';\n".encode(), "text/javascript", cache="no-cache")


class TerrainView(HomeAssistantView):
    """`/premium_map_engine/terrain/<Pfad>`: Höhenkacheln, falls der Betreiber sie abgelegt hat."""

    url = URL + "/terrain/{path:.+}"
    name = f"{DOMAIN}:terrain"
    requires_auth = False

    async def get(self, request: web.Request, path: str) -> web.StreamResponse:
        hass = request.app[KEY_HASS]
        runtime = runtime_of(hass)
        if runtime is None:
            return _gone("pme.unavailable", 503)
        file = runtime.cache / "terrain" / path
        if not safe_path(path) or file.suffix not in (".webp", ".png", ".json") or not await hass.async_add_executor_job(_inside, file, runtime.cache / "terrain"):
            return _gone("module.missing", 404)
        return web.FileResponse(file, headers={"Content-Type": TYPES[file.suffix], "Cache-Control": "no-cache" if file.suffix == ".json" else "public, max-age=604800"})


def _inside(file: Path, folder: Path) -> bool:
    return file.is_file() and file.resolve().is_relative_to(folder.resolve())


VIEWS = (TreeView, ClientView, EntryView, TerrainView)
