"""Laufzeit der Integration: Bestand, Zustand, Sitzungen und ihre Speicherung.

Regel für jede Änderung: auf einer Kopie arbeiten, speichern, dann erst übernehmen. Schlägt das Speichern fehl,
gilt weiter der alte Zustand.
"""

from __future__ import annotations

import asyncio
import copy
import hashlib
import json
import logging
import shutil
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import issue_registry as ir
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import (
    DEFAULTS, DOMAIN, HEARTBEAT, HERE, INTEGRATION_VERSION, MAX_HISTORY, MAX_SNAPSHOTS, OPT_CLEAN, OPT_DAYS,
    STORAGE_HISTORY, STORAGE_SNAPSHOTS, STORAGE_STATE, STORAGE_VERSION, TIMEOUT, URL,
)
from .consumers import ConsumerRegistry
from .contract import ContractError, check_request, evaluate, load_contract
from .downloads import Downloads
from .export2git import Export2Git
from .gestures import Measurements
from .pool import VersionPool, folder_size
from .profiles import ProfileManager, empty_state, migrate_state
from .terrain import Terrain

_LOGGER = logging.getLogger(__name__)


def stamp() -> str:
    return dt_util.utcnow().replace(microsecond=0).isoformat().replace("+00:00", "Z")


class PmeRuntime:
    """Eine Instanz je geladener Integration."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.hass, self.entry = hass, entry
        self.options = {**DEFAULTS, **entry.options}
        self.base = Path(hass.config.path(DOMAIN))
        self.cache = Path(hass.config.path(".cache", DOMAIN))
        self.pool = VersionPool(self.base / "pool")
        self.state: dict[str, Any] = empty_state()
        self.codes: dict[str, Any] = {}
        self.features: dict[str, Any] = {}
        self.known: dict[str, Any] = {}
        self.bundle: dict[str, Any] = {}
        self.client_digest = ""
        self.client_files: dict[str, bytes] = {}
        self.faults: dict[str, dict[str, str]] = {}  # offene Befunde der Integration selbst
        self.history: list[dict[str, Any]] = []
        self.started = stamp()
        self.panel = False
        self.bundle_ready = False
        self.disk_free: int | None = None
        self.verified: set[str] = set()  # in dieser Laufzeit bereits geprüfte Inhalte
        self._store: Store = Store(hass, STORAGE_VERSION, STORAGE_STATE, atomic_writes=True)
        self._snapshots: Store = Store(hass, STORAGE_VERSION, STORAGE_SNAPSHOTS, atomic_writes=True)
        self._history: Store = Store(hass, STORAGE_VERSION, STORAGE_HISTORY, atomic_writes=True)
        self._lock = asyncio.Lock()
        self._pool_lock = asyncio.Lock()  # Einspielen und Bereinigen schließen sich aus: Neues ist erst nach dem Anlegen der Profile referenziert
        self._listeners: set[Callable[[], None]] = set()
        self.registry = ConsumerRegistry({}, time.monotonic, stamp, TIMEOUT)
        self.diagnosis: dict[str, Any] = {}  # Vertrag der Diagnosebereiche und Anbieter
        self.measurements = Measurements(time.monotonic, stamp)
        self.export2git = Export2Git(hass, entry)
        self.downloads = Downloads(time.monotonic)
        self.terrain = Terrain(hass, self.cache, self.async_notify, self.note)

    # ---------- Start ----------

    async def async_start(self) -> None:
        await self.hass.async_add_executor_job(self._load_files)
        self.registry.codes, self.registry.contract = self.codes, self.diagnosis
        await self.export2git.async_load()
        self.history = ((await self._history.async_load()) or {}).get("events", [])
        stored = await self._store.async_load()
        self.state = migrate_state(stored)
        if stored is None and self.pool.suites:
            kept = await self.async_snapshots()
            if kept:
                self.note("Zustand fehlte, letzte Sicherung übernommen", code="storage.write_failed", detail=kept[0]["at"])
                self.state = migrate_state((await self._snapshots.async_load())["items"][0]["state"])
        await self.async_take_bundle()
        await self.hass.async_add_executor_job(self._drop_old_cache)
        self.async_refresh_issues()

    def _load_files(self) -> None:
        self.codes = load_contract("codes.json")["codes"]
        self.features = load_contract("features.json")["features"]
        self.known = load_contract("consumers.json")["consumers"]
        self.diagnosis = load_contract("diagnosis.json")
        self.bundle = json.loads((HERE / "bundle/index.json").read_text(encoding="utf-8"))
        self.client_files = {
            str(p.relative_to(HERE / "frontend")).replace("\\", "/"): p.read_bytes()
            for p in sorted((HERE / "frontend").rglob("*")) if p.is_file() and p.suffix in (".js", ".json", ".css")
        }
        mark = hashlib.sha256()
        for name, data in self.client_files.items():
            mark.update(name.encode() + b"\0" + data)
        self.client_digest = mark.hexdigest()[:16]
        self.terrain.load()
        self.pool.open()
        self.measure_disk()

    def measure_disk(self) -> None:
        try:
            self.bundle_ready = (HERE / "bundle/pme-bundle.zip").stat().st_size == self.bundle["bytes"]
            self.disk_free = shutil.disk_usage(self.base).free
        except OSError:
            self.bundle_ready, self.disk_free = False, None

    async def async_take_bundle(self) -> None:
        """Mitgeliefertes Bündel übernehmen, wenn es neu ist oder etwas fehlt. Fehler lassen den Bestand unberührt."""
        done = self.state["import"] or {}
        lacking = [s for s in self.bundle["suites"] if s not in self.pool.suites]
        broken = self.pool.missing or self.pool.unreadable
        if done.get("content") == self.bundle["content"] and not broken and self._seeds_complete():
            # Ein bereinigter mitgelieferter Verbund kommt nicht von selbst zurück; nur gebrauchte zählen.
            if not any(s in self.manager().suite_references() for s in lacking):
                return
        try:
            await self.async_import(HERE / "bundle/pme-bundle.zip", self.bundle["sha256"], origin="Integration")
        except (ContractError, OSError) as err:
            code = err.code if isinstance(err, ContractError) else "storage.write_failed"
            _LOGGER.error("Bündel nicht übernommen, bisheriger Bestand bleibt aktiv: %s", err)
            self.faults["bundle"] = {"code": "update.aborted", "detail": f"{code}: {getattr(err, 'detail', '') or type(err).__name__}"}
            self.note("Bündel nicht übernommen", code="update.aborted", detail=code)

    def _seeds_complete(self) -> bool:
        return all(p in self.state["seeds"] for p in self.bundle["profiles"])

    async def async_import(self, path: Path, sha: str | None, *, origin: str) -> dict[str, Any]:
        async with self._pool_lock:
            result = await self.hass.async_add_executor_job(lambda: self.pool.import_bundle(path, sha))
            drafts = result.pop("profiles")

            def apply(manager: ProfileManager) -> dict[str, Any]:
                at = stamp()
                offered = manager.seed(drafts, at)
                switched = manager.apply_policies(at)
                if origin == "Integration":
                    manager.state["import"] = {"content": self.bundle["content"], "integration": self.bundle["integration"], "at": at}
                return {**result, "revisions": offered, "activated": switched}

            out = await self.async_change("Bündel übernommen", apply, detail=f"{origin}: {len(result['suites'])} Verbünde, {result['objects']} Inhalte")
            self.faults.pop("bundle", None)
            return out

    # ---------- Zustand ----------

    def manager(self, state: dict[str, Any] | None = None) -> ProfileManager:
        return ProfileManager(self.state if state is None else state, self.pool, self.features, self.known)

    async def async_change(self, action: str, change: Callable[[ProfileManager], Any], *, detail: str = "", snapshot: bool = True) -> Any:
        """Transaktion: ganz oder gar nicht."""
        async with self._lock:
            draft = copy.deepcopy(self.state)
            result = change(self.manager(draft))
            if snapshot and self.state["profiles"]:
                await self._async_snapshot(action)
            try:
                await self._store.async_save(draft)
            except Exception as err:
                self.faults["state"] = {"code": "storage.write_failed", "detail": type(err).__name__}
                self.note(action, code="storage.write_failed", detail=type(err).__name__)
                raise ContractError("storage.write_failed", "Zustand nicht gespeichert, nichts geändert") from err
            self.faults.pop("state", None)
            self.state = draft
        self.note(action, detail=detail)
        self.async_refresh_issues()
        self.async_notify()
        return result

    async def _async_snapshot(self, reason: str) -> None:
        items = ((await self._snapshots.async_load()) or {}).get("items", [])
        items = [{"at": stamp(), "before": reason, "state": copy.deepcopy(self.state)}, *items][:MAX_SNAPSHOTS]
        await self._snapshots.async_save({"items": items})

    async def async_snapshots(self) -> list[dict[str, Any]]:
        items = ((await self._snapshots.async_load()) or {}).get("items", [])
        return [{"index": i, "at": s["at"], "before": s["before"], "profiles": {k: p["active"] for k, p in s["state"]["profiles"].items()}} for i, s in enumerate(items)]

    async def async_restore(self, index: int, profile_id: str | None = None) -> dict[str, Any]:
        """Sicherung zurückholen: alles oder ein einzelnes Profil. Abgenommene Revisionen gehen dabei nie verloren."""
        items = ((await self._snapshots.async_load()) or {}).get("items", [])
        if not 0 <= index < len(items):
            raise ContractError("pme.request_invalid", "Sicherung nicht vorhanden")
        old = migrate_state(copy.deepcopy(items[index]["state"]))

        def apply(manager: ProfileManager) -> dict[str, Any]:
            names = [profile_id] if profile_id else list(old["profiles"])
            if profile_id and profile_id not in old["profiles"]:
                raise ContractError("profile.unknown", profile_id)
            skipped = []
            for name in names:
                entry, now = old["profiles"][name], manager.state["profiles"].get(name)
                problems = manager.problems(entry["revisions"][str(entry["active"])])
                if problems:
                    skipped.append({"profile": name, **problems[0]})
                    continue
                if now:  # neuere Revisionen und Abnahmen behalten, nur Auswahl und Rückfall zurücksetzen
                    entry["revisions"] = {**entry["revisions"], **now["revisions"]}
                    entry["history"] = now["history"]
                manager.log(entry, stamp(), "aus Sicherung wiederhergestellt", revision=entry["active"])
                manager.state["profiles"][name] = entry
            if not profile_id:
                manager.state["assignments"] = {c: r for c, r in old["assignments"].items() if (r.get("profile") or next(iter(r["instances"].values()), None)) in manager.state["profiles"]}
                manager.state["references"] = {**old["references"], **manager.state["references"]}
            if profile_id and skipped:
                raise ContractError(skipped[0]["code"], skipped[0]["detail"])
            return {"restored": [n for n in names if n not in {s["profile"] for s in skipped}], "skipped": skipped}

        return await self.async_change("Sicherung wiederhergestellt", apply, detail=profile_id or "alles")

    # ---------- Verlauf ----------

    @callback
    def note(self, action: str, *, code: str | None = None, detail: str = "") -> None:
        limit = dt_util.utcnow().timestamp() - self.options[OPT_DAYS] * 86_400
        fresh = [e for e in self.history if (dt_util.parse_datetime(e["at"]) or dt_util.utcnow()).timestamp() > limit]
        self.history = [{"at": stamp(), "action": action, **({"code": code} if code else {}), **({"detail": detail[:160]} if detail else {})}, *fresh][:MAX_HISTORY]
        self._history.async_delay_save(lambda: {"events": self.history}, 20)

    @callback
    def async_listen(self, listener: Callable[[], None]) -> Callable[[], None]:
        self._listeners.add(listener)
        return lambda: self._listeners.discard(listener)

    @callback
    def async_notify(self) -> None:
        for listener in list(self._listeners):
            listener()

    # ---------- Consumer ----------

    @callback
    def handshake(self, message: Any) -> dict[str, Any]:
        """Handshake beantworten und Sitzung öffnen. Ablehnung ist eine Antwort, kein Fehler."""
        request = check_request(message)
        manager = self.manager()
        chosen = manager.resolve(request["consumer"]["id"], request["instance"]["id"], request["profile"])
        profile = suite = None
        missing: list[str] = []
        damaged: list[str] = []
        if chosen in self.state["profiles"]:
            profile = manager.revision(chosen)
            suite = self.pool.suite(profile["suite"])
            if suite:
                missing, damaged = self.pool.problems(profile["suite"])
        answer = evaluate({**request, "profile": chosen}, profile, suite, features=self.features, codes=self.codes, missing=missing, damaged=damaged)
        session = self.registry.open({**request, "profile": chosen}, answer)
        self.async_notify()
        return {**answer, "session": session["session"], "heartbeat": HEARTBEAT, "timeout": TIMEOUT, "integration": INTEGRATION_VERSION, "measure": "gestures" if self.measurements.wanted(request["consumer"]["id"]) else None, "delivery": self._delivery(suite) if answer["status"] != "fallback" and suite else None}

    def _delivery(self, suite: dict[str, Any]) -> dict[str, Any]:
        root = f"{URL}/t/{suite['tree']}/"
        return {"root": root, **{k: suite[k] for k in ("entry", "library", "worker", "styles", "geoBase")}, "terrain": f"{URL}/terrain/" if (self.cache / "terrain/dem.json").is_file() else None}

    def current_of(self, session: dict[str, Any]) -> dict[str, Any] | None:
        """Welche Revision bekäme das Fenster jetzt? Umgeschaltet wird erst beim nächsten Handshake."""
        chosen = self.manager().resolve(session["consumer"], session["instance"], session["requested"]["profile"])
        if chosen not in self.state["profiles"]:
            return None
        profile = self.manager().revision(chosen)
        return {"id": profile["id"], "revision": profile["revision"], "tree": profile["tree"]}

    # ---------- Speicher ----------

    def keep(self) -> dict[str, list[str]]:
        """Alle gültigen Referenzen auf Verbünde, einschließlich laufender Karten."""
        out = self.manager().suite_references()
        trees = {s["tree"]: s["id"] for s in self.pool.suites.values()}
        for session in self.registry.sessions.values():
            for source in (session["assigned"], session["loaded"]):
                suite = trees.get((source or {}).get("tree"))
                if suite and session["state"] != "closed":
                    out.setdefault(suite, []).append(f"laufende Karte: {session['consumer']}")
        return out

    async def async_storage(self) -> dict[str, Any]:
        keep = self.keep()

        def measure() -> dict[str, Any]:
            usage = self.pool.usage(set(keep))
            disk = shutil.disk_usage(self.base)
            return {**usage, "runtimeCacheBytes": folder_size(self.cache / "runtime"), "terrainBytes": folder_size(self.cache / "terrain"), "bundleBytes": self.bundle["bytes"], "diskFreeBytes": disk.free}

        out = await self.hass.async_add_executor_job(measure)
        for suite in out["suites"]:
            suite["references"] = keep.get(suite["id"], [])
        return out

    async def async_cleanup(self, *, dry_run: bool, suites: list[str] | None = None) -> dict[str, Any]:
        """Nur Verbünde ohne jede Referenz; ohne Angabe alle solchen."""
        async with self._pool_lock, self._lock:
            keep = set(self.keep())
            remove = set(suites) if suites is not None else set(self.pool.suites) - keep
            unknown = remove - set(self.pool.suites)
            if unknown:
                raise ContractError("module.missing", ", ".join(sorted(unknown)))
            result = await self.hass.async_add_executor_job(lambda: self.pool.cleanup(keep, remove=remove, dry_run=dry_run))
            if not dry_run:
                await self.hass.async_add_executor_job(self._drop_old_cache)
        if not dry_run:
            self.note("Versionspool bereinigt", detail=f"{len(result['suites'])} Verbünde, {result['bytes']} Byte")
            self.async_notify()
        return result

    def _drop_old_cache(self) -> None:
        """Vorgepackte Antworten ohne zugehörigen Inhalt löschen."""
        known = {f["sha256"] for m in self.pool.modules.values() for f in m["files"].values()}
        folder = self.cache / "runtime"
        for path in folder.glob("*") if folder.is_dir() else ():
            if path.name.split(".")[0] not in known:
                path.unlink(missing_ok=True)

    async def async_clear_cache(self) -> None:
        await self.hass.async_add_executor_job(lambda: shutil.rmtree(self.cache / "runtime", ignore_errors=True))
        self.note("Laufzeitcache geleert")

    async def async_verify(self) -> dict[str, Any]:
        result = await self.hass.async_add_executor_job(self.pool.verify)
        self.verified.clear()
        self.pool.checked_at = stamp()
        for key in {**result["missing"], **result["damaged"]}:
            self.note("Modul nicht in Ordnung", code="module.damaged" if key in result["damaged"] else "module.missing", detail=key)
        self.async_refresh_issues()
        self.async_notify()
        return result

    async def async_repair(self) -> dict[str, Any]:
        """Fehlende und beschädigte Inhalte aus dem mitgelieferten Bündel ersetzen."""
        await self.async_verify()
        async with self._pool_lock:
            result = await self.hass.async_add_executor_job(lambda: self.pool.import_bundle(HERE / "bundle/pme-bundle.zip", self.bundle["sha256"]))
        checked = await self.async_verify()
        self.faults.pop("bundle", None)
        self.note("Versionspool repariert", detail=f"{result['objects']} Inhalte ersetzt")
        self.async_refresh_issues()
        return {"replaced": result["objects"], **checked}

    async def async_nightly(self, _now: Any = None) -> None:
        await self.async_verify()
        if self.options[OPT_CLEAN]:
            await self.async_cleanup(dry_run=False)

    # ---------- Hinweise in Home Assistant ----------

    @callback
    def async_refresh_issues(self) -> None:
        """Ein Reparaturhinweis, solange Module eines genutzten Verbunds fehlen oder beschädigt sind."""
        used = {self.manager().revision(p)["suite"] for p in self.state["profiles"]}
        broken = sorted({m for s in used for part in self.pool.problems(s) for m in part})
        if broken:
            ir.async_create_issue(self.hass, DOMAIN, "modules_damaged", is_fixable=True, severity=ir.IssueSeverity.ERROR, translation_key="modules_damaged", translation_placeholders={"modules": ", ".join(broken[:6])})
        else:
            ir.async_delete_issue(self.hass, DOMAIN, "modules_damaged")
        if "bundle" in self.faults:
            ir.async_create_issue(self.hass, DOMAIN, "bundle_aborted", is_fixable=True, severity=ir.IssueSeverity.WARNING, translation_key="bundle_aborted", translation_placeholders={"reason": self.faults["bundle"]["detail"]})
        else:
            ir.async_delete_issue(self.hass, DOMAIN, "bundle_aborted")

    async def async_flush(self) -> None:
        await self._history.async_save({"events": self.history})

    async def async_remove_files(self) -> None:
        """Vollständige Deinstallation: Zustand, Verlauf, Sicherungen, Pool und Caches."""
        for store in (self._store, self._snapshots, self._history, self.export2git.store):
            await store.async_remove()
        await self.hass.async_add_executor_job(lambda: [shutil.rmtree(p, ignore_errors=True) for p in (self.base, self.cache)])
