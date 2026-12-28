"""Export2Git: Diagnosen ausschließlich in das private Exportrepository legen.

Grundsätze
- Ziel ist fest im Code. Es gibt keine Einstellung dafür und keinen Ersatzweg in ein anderes Repository.
- Übertragen wird nur nach einer ausdrücklichen Aktion eines Administrators.
- Der Zugangsschlüssel liegt im Konfigurationseintrag auf dem Server und verlässt ihn nur Richtung api.github.com.
- Vor jeder Übertragung wird geprüft: richtiges Repository, privat, beschreibbar.
- Eine Datei wird nur angelegt, nie überschrieben. Scheitert die Übertragung, wartet genau dieser Export unverändert.
"""

from __future__ import annotations

import asyncio
import base64
import hashlib
import json
import re
import uuid
from datetime import datetime
from typing import Any

from aiohttp import ClientError, ClientTimeout

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.storage import Store

from .const import CONF_TOKEN, INTEGRATION_VERSION, STORAGE_EXPORT, STORAGE_VERSION
from .contract import ContractError

API = "https://api.github.com"
REPOSITORY = "TheDaimos/Project-Log-And-Export"
APPLICATION_ID, APPLICATION_NAME = "premium-map-engine", "Premium Map Engine"
ROOT = f"exports/{APPLICATION_ID}"
SOURCE = "TheDaimos/premium-map-engine-dev"
STANDARD = "daimos-project-log-export-v1"
CONTENT = "pme.archive.v1"
TYPES = ("diagnostics", "gestures")
MAX_BYTES = 900_000
MAX_ANSWER = 65_536
TOKEN = re.compile(r"[A-Za-z0-9_]{20,255}")
_ID = re.compile(r"[0-9a-f]{32}")
_SECRETS = re.compile(
    r"github_pat_[A-Za-z0-9_]{10,}|\bgh[pousr]_[A-Za-z0-9]{20,}|\b[Bb]earer\s+[A-Za-z0-9._~+/-]{12,}|\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}"
    r"|-----BEGIN [A-Z ]*PRIVATE KEY-----|https?://|\b(?:10|127)\.\d{1,3}\.\d{1,3}\.\d{1,3}\b|\b192\.168\.\d{1,3}\.\d{1,3}\b|\b172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}\b"
)
_FORBIDDEN_KEYS = {"token", "password", "secret", "authorization", "cookie", "api_key", "latitude", "longitude", "lat", "lon", "lng", "center", "coordinates", "url", "user", "user_id"}


def _now() -> datetime:
    from homeassistant.util import dt as dt_util

    return dt_util.utcnow().replace(microsecond=0)


def _iso(when: datetime) -> str:
    return when.isoformat().replace("+00:00", "Z")


def blob_sha(data: bytes) -> str:
    """Kennung, unter der Git genau diesen Inhalt führt."""
    return hashlib.sha1(b"blob %d\0" % len(data) + data, usedforsecurity=False).hexdigest()


def guard(document: Any, token: str = "") -> None:
    """Letzte Schranke vor dem Senden: Bei jedem Verdacht wird nichts übertragen, auch nicht geschwärzt."""

    def walk(value: Any, path: str) -> None:
        if isinstance(value, dict):
            for key, item in value.items():
                if str(key).lower() in _FORBIDDEN_KEYS and item not in (None, "", False):
                    raise ContractError("export.secret_found", f"{path}/{key}"[:120])
                walk(item, f"{path}/{key}")
        elif isinstance(value, (list, tuple)):
            for item in value:
                walk(item, path)
        elif isinstance(value, str) and (_SECRETS.search(value) or (token and token in value)):
            raise ContractError("export.secret_found", path[:120])

    walk(document, "")


def archive(kind: str, content: dict[str, Any], *, captured: str, build: str, loader: str, versions: dict[str, Any], run_id: str | None = None, export_id: str | None = None) -> tuple[str, str, dict[str, Any]]:
    """Pfad, Exportkennung und Dokument nach dem zentralen Exportstandard V1/V1.1."""
    if kind not in TYPES:
        raise ContractError("pme.request_invalid", "Exportart")
    export_id = export_id or uuid.uuid4().hex
    when = datetime.fromisoformat(captured.replace("Z", "+00:00"))
    document = {
        "exportSchema": STANDARD,
        "application": {"id": APPLICATION_ID, "name": APPLICATION_NAME, "version": INTEGRATION_VERSION, "build": build or None, "loader": loader or None, "instanceId": None},
        "export": {"type": kind, "capturedAt": captured, "exportedAt": _iso(_now()), "exportId": export_id},
        # Eine laufende Installation kann ihren Commit nicht belegen; die Prüfsummen unter build und versions tun es.
        "source": {"repository": SOURCE, "commit": None},
        # runId nur für eine tatsächlich durchgeführte Messung. Befund und Messung sind keine Abnahme: kein Status, keine Zählung.
        "test": {"id": None, "caseId": None, "runId": run_id, "attempt": None, "planStep": None, "status": None, "capabilityId": None, "capabilityUiNumber": None, "counts": None},
        "schema": CONTENT, "versions": versions, "diagnosis": content,
    }
    stamp = when.strftime("%Y-%m-%dT%H-%M-%SZ")
    return f"{ROOT}/{when:%Y-%m}/{kind}/{stamp}__{APPLICATION_ID}__{INTEGRATION_VERSION}__{kind}__{export_id}.json", export_id, document


class Export2Git:
    """Ein wartender Export höchstens; er wird unverändert wiederholt oder verworfen."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.hass, self.entry = hass, entry
        self.store: Store = Store(hass, STORAGE_VERSION, STORAGE_EXPORT, private=True, atomic_writes=True)
        self._lock = asyncio.Lock()
        self.pending: dict[str, Any] | None = None
        self.last: dict[str, Any] | None = None

    async def async_load(self) -> None:
        stored = await self.store.async_load() or {}
        pending = stored.get("pending")
        ok = isinstance(pending, dict) and isinstance(pending.get("body"), str) and _ID.fullmatch(str(pending.get("exportId"))) and str(pending.get("path")).startswith(f"{ROOT}/") and ".." not in pending["path"]
        self.pending, self.last = pending if ok else None, stored.get("last")

    async def _save(self) -> None:
        await self.store.async_save({"pending": self.pending, "last": self.last})

    @property
    def token(self) -> str:
        return self.entry.data.get(CONF_TOKEN) or ""

    def status(self) -> dict[str, Any]:
        """Für die Verwaltung. Nennt nie den Schlüssel, auch keinen Teil davon."""
        return {
            "configured": bool(self.token), "repository": REPOSITORY, "root": ROOT, "last": self.last,
            "pending": self.pending and {k: self.pending[k] for k in ("exportId", "path", "type", "at", "tries", "code")},
        }

    async def async_configure(self, token: str) -> dict[str, Any]:
        """Schlüssel prüfen und erst dann speichern. Er geht einmal vom Eingabefeld zum Server und nie zurück."""
        await self.async_verify(token)
        self.hass.config_entries.async_update_entry(self.entry, data={**self.entry.data, CONF_TOKEN: token})
        return self.status()

    def remove_key(self) -> dict[str, Any]:
        self.hass.config_entries.async_update_entry(self.entry, data={k: v for k, v in self.entry.data.items() if k != CONF_TOKEN})
        return self.status()

    # ---------- GitHub ----------

    async def _call(self, token: str, method: str, path: str, body: dict[str, Any] | None = None, params: dict[str, str] | None = None) -> tuple[int, Any]:
        headers = {"Accept": "application/vnd.github+json", "Authorization": f"Bearer {token}", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "Premium-Map-Engine-Export"}
        try:
            async with async_get_clientsession(self.hass).request(method, f"{API}/repos/{REPOSITORY}{path}", headers=headers, json=body, params=params, timeout=ClientTimeout(total=40), allow_redirects=False) as answer:
                raw = b""
                async for part in answer.content.iter_chunked(8192):
                    raw += part
                    if len(raw) > MAX_ANSWER and method == "GET" and not path.startswith("/contents"):
                        raise ContractError("export.target_rejected", "Antwort zu groß")
                try:
                    return answer.status, json.loads(raw) if raw else None
                except ValueError:
                    return answer.status, None
        except (ClientError, TimeoutError, OSError) as err:
            raise ContractError("export.network", type(err).__name__) from None  # keine Adresse, keine Kopfzeilen

    @staticmethod
    def _refused(status: int) -> ContractError:
        if status == 401:
            return ContractError("export.auth_failed", "HTTP 401")
        if status in (403, 404):
            return ContractError("export.forbidden", f"HTTP {status}")
        if status == 429 or status >= 500 or status == 409:
            return ContractError("export.network", f"HTTP {status}")
        return ContractError("export.target_rejected", f"HTTP {status}")

    async def async_verify(self, token: str) -> str:
        """Richtiges Repository, privat, beschreibbar? Liefert den Standardzweig."""
        if not TOKEN.fullmatch(token or ""):
            raise ContractError("export.not_configured" if not token else "export.auth_failed", "")
        status, repo = await self._call(token, "GET", "")
        if status != 200:
            raise self._refused(status)
        if not isinstance(repo, dict) or repo.get("full_name") != REPOSITORY or repo.get("private") is not True or repo.get("archived"):
            raise ContractError("export.target_rejected", "nicht das private Exportrepository")
        if not (repo.get("permissions") or {}).get("push"):
            raise ContractError("export.forbidden", "nur Lesezugriff")
        branch = repo.get("default_branch")
        if not isinstance(branch, str) or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_./-]{0,99}", branch):
            raise ContractError("export.target_rejected", "Standardzweig")
        return branch

    async def _existing(self, token: str, path: str, branch: str, sha: str) -> str | None:
        """Liegt genau dieser Inhalt schon dort? Dann der Commit. Anderer Inhalt ist ein Konflikt."""
        status, found = await self._call(token, "GET", f"/contents/{path}", params={"ref": branch})
        if status == 404:
            return None
        if status != 200:
            raise self._refused(status)
        if not isinstance(found, dict) or found.get("sha") != sha:
            raise ContractError("export.conflict", path.rsplit("/", 1)[-1])
        status, commits = await self._call(token, "GET", "/commits", params={"path": path, "per_page": "1"})
        commit = commits[0].get("sha") if status == 200 and isinstance(commits, list) and commits else None
        if not commit:
            raise ContractError("export.network", "Commit nicht abrufbar")
        return commit

    # ---------- Abläufe ----------

    async def async_check(self) -> dict[str, Any]:
        await self.async_verify(self.token)
        return {"ok": True, "repository": REPOSITORY}

    async def async_send(self, path: str, export_id: str, kind: str, document: dict[str, Any]) -> dict[str, Any]:
        """Neuen Export vormerken und senden."""
        async with self._lock:
            if self.pending:
                raise ContractError("export.pending", self.pending["exportId"])
            if not self.token:
                raise ContractError("export.not_configured", "")
            guard(document, self.token)
            body = json.dumps(document, ensure_ascii=False, indent=1) + "\n"
            if len(body.encode()) > MAX_BYTES:
                raise ContractError("export.too_large", f"{len(body.encode()) // 1000} kB von {MAX_BYTES // 1000} kB")
            self.pending = {"exportId": export_id, "path": path, "type": kind, "at": _iso(_now()), "tries": 0, "code": None, "body": body}
            await self._save()
            return await self._upload()

    async def async_retry(self) -> dict[str, Any]:
        """Denselben Export mit derselben Kennung noch einmal senden."""
        async with self._lock:
            if not self.pending:
                raise ContractError("pme.request_invalid", "kein wartender Export")
            return await self._upload()

    async def async_discard(self) -> dict[str, Any]:
        async with self._lock:
            self.pending = None
            await self._save()
            return self.status()

    async def _upload(self) -> dict[str, Any]:
        item = self.pending
        again, data = item["tries"] > 0, item["body"].encode()
        sha, token = blob_sha(data), self.token
        item["tries"] += 1
        try:
            branch = await self.async_verify(token)
            # Beim Wiederholen kann der erste Versuch trotz Abbruch angekommen sein.
            commit = await self._existing(token, item["path"], branch, sha) if again else None
            if commit is None:
                status, answer = await self._call(token, "PUT", f"/contents/{item['path']}", {"message": f"chore(archive): Premium Map Engine {item['type']} [skip ci]", "content": base64.b64encode(data).decode(), "branch": branch})
                if status == 422:  # ohne Angabe einer alten Fassung heißt das: Datei gibt es schon
                    commit = await self._existing(token, item["path"], branch, sha)
                    if commit is None:
                        raise self._refused(status)
                elif status != 201:
                    raise self._refused(status)
                else:
                    made = answer if isinstance(answer, dict) else {}
                    commit = (made.get("commit") or {}).get("sha")
                    if (made.get("content") or {}).get("sha") != sha or not isinstance(commit, str) or not re.fullmatch(r"[0-9a-f]{40}", commit):
                        raise ContractError("export.network", "Bestätigung unvollständig")
        except ContractError as err:
            item["code"] = err.code
            await self._save()
            raise
        self.pending, self.last = None, {"exportId": item["exportId"], "type": item["type"], "path": item["path"], "commit": commit, "at": _iso(_now()), "tries": item["tries"]}
        await self._save()
        return self.last
