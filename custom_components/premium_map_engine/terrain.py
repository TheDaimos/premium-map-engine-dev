"""Höhendaten: auf Knopfdruck einmal laden, prüfen, ablegen, entfernen.

Kein Abruf ohne Knopfdruck, nichts wird nachgeladen oder von selbst erneuert. Quelle ist ein fester Stand des öffentlichen
PME-Repositorys; Größe und Prüfsumme jeder Datei stehen in contracts/terrain.json. Geladen wird in einen Nebenordner.
Erst wenn alles stimmt, tritt er an die Stelle des alten. Selbst abgelegte Höhendaten werden nie überschrieben.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import shutil
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any

from aiohttp import ClientError, ClientTimeout

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .contract import ContractError, load_contract

_LOGGER = logging.getLogger(__name__)
PARALLEL = 6
TRIES = 3
RESERVE = 200_000_000  # so viel Platz bleibt mindestens frei
NOTIFY_SECONDS = 1.5


class Terrain:
    def __init__(self, hass: HomeAssistant, cache: Path, notify: Callable[[], None], note: Callable[..., None]) -> None:
        self.hass, self.folder, self.part = hass, cache / "terrain", cache / "terrain.neu"
        self.notify, self.note = notify, note
        self.offer: dict[str, Any] = {}
        self.present: str | None = None  # Kennung des abgelegten Datensatzes; "own" = selbst abgelegt
        self.task: asyncio.Task | None = None
        self.done = 0
        self.error: dict[str, str] | None = None
        self._told = 0.0

    def load(self) -> None:
        """Beim Start, im Hintergrund-Thread."""
        self.offer = load_contract("terrain.json")
        self.present = self._look()

    def _look(self) -> str | None:
        try:
            return json.loads((self.folder / "dem.json").read_text(encoding="utf-8")).get("dataset") or "own"
        except (OSError, ValueError, AttributeError):
            return None

    @property
    def running(self) -> bool:
        return self.task is not None and not self.task.done()

    def status(self) -> dict[str, Any]:
        state = "loading" if self.running else "none" if self.present is None else "own" if self.present == "own" else "ready" if self.present == self.offer["id"] else "outdated"
        return {"state": state, "title": self.offer["title"], "bytes": self.offer["bytes"], "files": len(self.offer["files"]), "done": self.done if self.running else 0, "resolutionM": self.offer["dem"]["resolutionM"], "error": self.error}

    # ---------- Laden ----------

    @callback
    def start(self, create: Callable[..., asyncio.Task]) -> None:
        if self.running:
            return
        if self.present == "own":
            raise ContractError("terrain.own_data", "Selbst abgelegte Höhendaten zuerst entfernen")
        self.done, self.error, self._told = 0, None, 0.0
        self.task = create(self._run())

    async def async_cancel(self) -> None:
        if self.running:
            self.task.cancel()
            await asyncio.gather(self.task, return_exceptions=True)
        self.notify()

    async def _run(self) -> None:
        try:
            await self._fetch_all()
        except asyncio.CancelledError:
            self.note("Laden der Höhendaten abgebrochen")
            raise
        except ContractError as err:
            self._failed(err.code, err.detail)
        except OSError as err:
            self._failed("storage.write_failed", type(err).__name__)
        except Exception as err:  # noqa: BLE001 - ein Hintergrundauftrag darf nie still enden
            _LOGGER.exception("Höhendaten nicht geladen")
            self._failed("terrain.download_failed", type(err).__name__)
        else:
            self.note("Höhendaten geladen", detail=f"{self.offer['id']}: {len(self.offer['files'])} Dateien")
        finally:
            self.task = None
            self.notify()

    def _failed(self, code: str, detail: str) -> None:
        self.error = {"code": code, "detail": detail[:120]}
        self.note("Höhendaten nicht geladen", code=code, detail=detail)

    async def _fetch_all(self) -> None:
        job = self.hass.async_add_executor_job
        todo = await job(self._prepare)
        self.done = self.offer["bytes"] - sum(size for _, size, _ in todo)
        gate = asyncio.Semaphore(PARALLEL)

        async def one(name: str, size: int, sha: str) -> None:
            async with gate:
                data = await self._fetch(name, size, sha)
            await job(self._store, name, data)
            self.done += size
            if time.monotonic() - self._told > NOTIFY_SECONDS:
                self._told = time.monotonic()
                self.notify()

        try:
            async with asyncio.TaskGroup() as group:
                for item in todo:
                    group.create_task(one(*item))
        except ExceptionGroup as errors:
            raise errors.exceptions[0] from None
        await job(self._finish)

    async def _fetch(self, name: str, size: int, sha: str) -> bytes:
        reason = ""
        for attempt in range(TRIES):
            if attempt:
                await asyncio.sleep(2 * attempt)
            try:
                async with async_get_clientsession(self.hass).get(self.offer["source"] + name, timeout=ClientTimeout(total=60), allow_redirects=False) as answer:
                    if answer.status != 200:
                        reason = f"HTTP {answer.status}"
                        if answer.status in (401, 403, 404):
                            break
                        continue
                    data = b""
                    async for piece in answer.content.iter_chunked(65536):
                        data += piece
                        if len(data) > size:
                            break
            except (ClientError, TimeoutError) as err:
                reason = type(err).__name__
                continue
            if len(data) == size and hashlib.sha256(data).hexdigest() == sha:
                return data
            reason = "Prüfsumme"
        raise ContractError("terrain.download_failed", f"{name}: {reason}")

    def _prepare(self) -> list[tuple[str, int, str]]:
        """Was fehlt noch? Ein abgebrochener Versuch wird fortgesetzt."""
        self.part.mkdir(parents=True, exist_ok=True)
        todo = []
        for name, (size, sha) in self.offer["files"].items():
            path = self.part / name
            if not (path.is_file() and path.stat().st_size == size and hashlib.sha256(path.read_bytes()).hexdigest() == sha):
                todo.append((name, size, sha))
        if shutil.disk_usage(self.part).free < sum(size for _, size, _ in todo) + RESERVE:
            raise ContractError("storage.write_failed", "Zu wenig freier Speicher")
        return todo

    def _store(self, name: str, data: bytes) -> None:
        path = self.part / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)

    def _finish(self) -> None:
        (self.part / "dem.json").write_text(json.dumps({**self.offer["dem"], "dataset": self.offer["id"]}, ensure_ascii=False), encoding="utf-8")
        shutil.rmtree(self.folder, ignore_errors=True)
        self.part.rename(self.folder)
        self.present = self._look()

    # ---------- Entfernen ----------

    async def async_remove(self) -> None:
        if self.running:
            await self.async_cancel()
        await self.hass.async_add_executor_job(lambda: [shutil.rmtree(p, ignore_errors=True) for p in (self.folder, self.part)])
        self.present, self.error = await self.hass.async_add_executor_job(self._look), None
        self.note("Höhendaten entfernt")
        self.notify()
