"""WebSocket-Schnittstellen.

consumer/*  jede angemeldete Person: Handshake, Lebenszeichen, Meldung, Abmeldung. Ändert keine Konfiguration.
admin/*     nur Administratoren: Verwaltung, Diagnose, Speicher.
"""

from __future__ import annotations

import functools
import json
from collections.abc import Callable
from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback

from .const import DOMAIN
from .contract import ContractError
from .diagnostics_center import archive_diagnosis, archive_measurement, build_export, collect, repository_envelope, text_report
from .gestures import clean as clean_measurement
from .profiles import ACCEPT_PHRASE, POLICIES
from .runtime import PmeRuntime, stamp

COMMANDS: list[Callable] = []


def command(name: str, schema: dict | None = None, *, admin: bool = True) -> Callable:
    """Befehl anmelden: Laufzeit suchen, Vertragsfehler als stabilen Code melden."""

    def wrap(handler: Callable[[HomeAssistant, PmeRuntime, Any, dict[str, Any]], Any]) -> Callable:
        @functools.wraps(handler)
        async def run(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
            runtime = hass.data.get(DOMAIN)
            if runtime is None:
                connection.send_error(msg["id"], "pme.unavailable", "Premium Map Engine ist nicht geladen")
                return
            try:
                result = handler(hass, runtime, connection, msg)
                if hasattr(result, "__await__"):
                    result = await result
            except ContractError as err:
                connection.send_error(msg["id"], err.code, err.detail or err.code)
                return
            connection.send_result(msg["id"], result)

        handler_ws = websocket_api.async_response(run)
        if admin:
            handler_ws = websocket_api.require_admin(handler_ws)
        COMMANDS.append(websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/{name}", **(schema or {})})(handler_ws))
        return handler

    return wrap


SESSION = {vol.Required("session"): vol.All(str, vol.Length(max=64))}
PROFILE = {vol.Required("profile"): vol.All(str, vol.Length(max=32))}
REVISION = {vol.Required("revision"): vol.All(int, vol.Range(min=1))}


def _own(runtime: PmeRuntime, connection: Any, key: str) -> dict[str, Any]:
    """Eine Sitzung gehört der Person, die sie geöffnet hat."""
    session = runtime.registry.get(key)
    if session.get("user") != connection.user.id:
        raise ContractError("pme.request_invalid", "session_unknown")
    return session


# ---------- Consumer ----------


@command("consumer/handshake", {vol.Required("request"): dict}, admin=False)
def _handshake(hass, runtime, connection, msg):
    key = (msg["request"].get("instance") or {}).get("session") if isinstance(msg["request"].get("instance"), dict) else None
    known = runtime.registry.sessions.get(key) if isinstance(key, str) else None
    if known and known.get("user") != connection.user.id:
        raise ContractError("pme.request_invalid", "session_unknown")
    answer = runtime.handshake(msg["request"])
    session = runtime.registry.sessions[answer["session"]]
    session["user"] = connection.user.id
    marker = session["link"] = object()

    @callback
    def lost() -> None:
        # Nur die Verbindung, die zuletzt den Handshake geführt hat, darf die Sitzung als getrennt melden.
        if session.get("link") is marker:
            runtime.registry.close(answer["session"], lost=True)

    connection.subscriptions[msg["id"]] = lost
    return answer


@command("consumer/heartbeat", {**SESSION, vol.Optional("visible", default=True): bool}, admin=False)
def _heartbeat(hass, runtime, connection, msg):
    _own(runtime, connection, msg["session"])
    session = runtime.registry.beat(msg["session"], visible=msg["visible"])
    current, assigned = runtime.current_of(session), session["assigned"]
    return {"current": current, "updateAvailable": bool(current and assigned and (current["id"], current["revision"]) != (assigned["id"], assigned["revision"]))}


@command("consumer/report", {**SESSION, vol.Required("report"): dict}, admin=False)
def _report(hass, runtime, connection, msg):
    _own(runtime, connection, msg["session"])
    runtime.registry.report(msg["session"], msg["report"])
    runtime.async_notify()
    return {"ok": True}


@command("consumer/goodbye", SESSION, admin=False)
def _goodbye(hass, runtime, connection, msg):
    _own(runtime, connection, msg["session"])
    runtime.registry.close(msg["session"])
    runtime.async_notify()
    return {"ok": True}


def _measurement_name(report: dict[str, Any]) -> str:
    return f"pme-gesten-{report['startedAt'][:19].replace(':', '-').replace('T', '-')}.json"


@command("consumer/measurement", {**SESSION, vol.Required("measurement"): dict}, admin=False)
def _measurement(hass, runtime, connection, msg):
    """Abgeschlossene Gestenmessung übergeben. Bleibt im Arbeitsspeicher, bis ein Administrator sie archiviert oder sie verfällt."""
    session = _own(runtime, connection, msg["session"])
    item = runtime.measurements.add(clean_measurement(msg["measurement"]), session["consumer"])
    runtime.async_notify()
    report = runtime.measurements.get(item["id"])["report"]
    return {"id": item["id"], "events": item["events"], "download": runtime.downloads.offer(hass, connection, _measurement_name(report), json.dumps(report, ensure_ascii=False))}


# ---------- Verwaltung: lesen ----------


@command("admin/overview")
async def _overview(hass, runtime, connection, msg):
    data = await collect(runtime)
    manager = runtime.manager()
    return {
        "diagnosis": data, "profiles": [manager.summary(p) for p in runtime.state["profiles"]], "assignments": runtime.state["assignments"],
        "codes": runtime.codes, "features": runtime.features, "consumers": runtime.known, "policies": POLICIES, "acceptPhrase": ACCEPT_PHRASE,
        "suites": [{**s, "requiredBy": runtime.keep().get(s["id"], [])} for s in runtime.pool.suites.values()],
        "modules": [{k: m[k] for k in ("id", "title", "kind", "version", "digest", "requires", "provides")} | {"files": len(m["files"]), "bytes": sum(f["bytes"] for f in m["files"].values()), "state": "damaged" if key in runtime.pool.damaged else "missing" if key in runtime.pool.missing else "ok", "suites": [s["id"] for s in runtime.pool.suites.values() if any(f"{p['id']}@{p['version']}" == key for p in s["modules"])]} for key, m in sorted(runtime.pool.modules.items())],
        "references": runtime.state["references"], "import": runtime.state["import"], "history": runtime.history[:60], "events": list(runtime.registry.events)[:60],
        "categories": runtime.diagnosis["categories"], "measurements": runtime.measurements.view(), "armed": sorted(runtime.measurements.armed), "export2git": runtime.export2git.status(), "terrain": runtime.terrain.status(),
    }


@command("admin/profile", PROFILE)
def _profile(hass, runtime, connection, msg):
    return runtime.manager().detail(msg["profile"])


@command("admin/compare", {vol.Required("a"): vol.ExactSequence([str, int]), vol.Required("b"): vol.ExactSequence([str, int])})
def _compare(hass, runtime, connection, msg):
    return runtime.manager().compare(tuple(msg["a"]), tuple(msg["b"]))


@command("admin/storage")
async def _storage(hass, runtime, connection, msg):
    return {**await runtime.async_storage(), "snapshots": await runtime.async_snapshots()}


AREAS = {vol.Optional("categories"): vol.All([vol.All(str, vol.Length(max=32))], vol.Length(min=1, max=32))}
RUN = {vol.Required("measurement"): vol.All(str, vol.Length(max=36))}


@command("admin/export", AREAS)
async def _export(hass, runtime, connection, msg):
    export = await build_export(runtime, msg.get("categories"))
    return {"json": export, "text": text_report(export, runtime.diagnosis), "repository": repository_envelope(runtime, export)}


@command("admin/download", {**AREAS, vol.Required("format"): vol.In(("json", "txt")), vol.Optional("measurement"): vol.All(str, vol.Length(max=36))})
async def _download(hass, runtime, connection, msg):
    """Bericht unter seinem Namen herunterladen."""
    if "measurement" in msg:
        report = runtime.measurements.get(msg["measurement"])["report"]
        return runtime.downloads.offer(hass, connection, _measurement_name(report), json.dumps(report, ensure_ascii=False))
    export = await build_export(runtime, msg.get("categories"))
    scope = export["scope"]
    part = "" if scope["complete"] else f"-{scope['categories'][0]}" if len(scope["categories"]) == 1 else "-auswahl"
    text = json.dumps(export, ensure_ascii=False, indent=1) if msg["format"] == "json" else text_report(export, runtime.diagnosis)
    return runtime.downloads.offer(hass, connection, f"pme-diagnose{part}-{export['at'][:19].replace(':', '-').replace('T', '-')}.{msg['format']}", text)


@command("admin/measurement", RUN)
def _read_measurement(hass, runtime, connection, msg):
    return runtime.measurements.get(msg["measurement"])["report"]


@command("admin/measurement/delete", RUN)
def _delete_measurement(hass, runtime, connection, msg):
    runtime.measurements.drop(msg["measurement"])
    runtime.async_notify()


@command("admin/measurement/arm", {vol.Required("consumer"): vol.All(str, vol.Length(max=64)), vol.Required("on"): bool})
def _arm(hass, runtime, connection, msg):
    """Die nächste Karte dieser Anwendung bietet 30 Minuten lang die Gestenmessung an."""
    if msg["consumer"] not in runtime.known:
        raise ContractError("pme.request_invalid", "Anwendung unbekannt")
    runtime.measurements.arm(msg["consumer"], msg["on"])
    runtime.async_notify()


# ---------- Export2Git: nur auf ausdrückliche Aktion, nur Administratoren, Schlüssel nur auf dem Server ----------


@command("admin/export2git/configure", {vol.Required("token"): vol.All(str, vol.Length(max=300))})
async def _git_configure(hass, runtime, connection, msg):
    status = await runtime.export2git.async_configure(msg["token"].strip())
    runtime.async_notify()
    return status


@command("admin/export2git/remove_key")
def _git_remove(hass, runtime, connection, msg):
    status = runtime.export2git.remove_key()
    runtime.async_notify()
    return status


@command("admin/export2git/check")
async def _git_check(hass, runtime, connection, msg):
    return await runtime.export2git.async_check()


@command("admin/export2git/send", {**AREAS, vol.Optional("measurement"): vol.All(str, vol.Length(max=36))})
async def _git_send(hass, runtime, connection, msg):
    item = runtime.measurements.get(msg["measurement"]) if "measurement" in msg else None
    path, export_id, document = archive_measurement(runtime, item) if item else archive_diagnosis(runtime, await build_export(runtime, msg.get("categories")))
    try:
        done = await runtime.export2git.async_send(path, export_id, document["export"]["type"], document)
    except ContractError as err:
        runtime.note("Export2Git nicht übertragen", code=err.code)
        runtime.async_notify()
        raise
    if item:
        item["archived"] = done
    runtime.note("Export2Git übertragen", detail=export_id)
    runtime.async_notify()
    return done


@command("admin/export2git/retry")
async def _git_retry(hass, runtime, connection, msg):
    done = await runtime.export2git.async_retry()
    runtime.note("Export2Git übertragen", detail=done["exportId"])
    runtime.async_notify()
    return done


@command("admin/export2git/discard")
async def _git_discard(hass, runtime, connection, msg):
    return await runtime.export2git.async_discard()


@command("admin/subscribe")
def _subscribe(hass, runtime, connection, msg):
    """Meldet, DASS sich etwas geändert hat; die Oberfläche holt sich dann den Stand."""
    waiting = False

    @callback
    def send() -> None:
        nonlocal waiting
        waiting = False
        connection.send_message(websocket_api.event_message(msg["id"], {"changed": stamp()}))

    @callback
    def changed() -> None:
        nonlocal waiting
        if not waiting:
            waiting = True
            hass.loop.call_later(1.0, send)

    connection.subscriptions[msg["id"]] = runtime.async_listen(changed)
    return None


# ---------- Verwaltung: ändern ----------


@command("admin/duplicate", {**PROFILE, vol.Required("new_id"): str, vol.Optional("title"): vol.All(str, vol.Length(max=80)), vol.Optional("revision"): int})
async def _duplicate(hass, runtime, connection, msg):
    return await runtime.async_change("Profil dupliziert", lambda m: m.duplicate(msg["profile"], msg["new_id"], msg.get("title"), stamp(), msg.get("revision")), detail=msg["new_id"])


@command("admin/revise", {**PROFILE, vol.Required("changes"): dict, vol.Optional("base"): int})
async def _revise(hass, runtime, connection, msg):
    return await runtime.async_change("Revision erzeugt", lambda m: m.create_revision(msg["profile"], msg["changes"], stamp(), msg.get("base")), detail=msg["profile"])


@command("admin/activate", {**PROFILE, **REVISION})
async def _activate(hass, runtime, connection, msg):
    """Vor dem Umschalten alle Prüfsummen des Verbunds rechnen."""
    suite = runtime.manager().revision(msg["profile"], msg["revision"])["suite"]
    await hass.async_add_executor_job(runtime.pool.verify, [suite])
    return await runtime.async_change("Revision aktiviert", lambda m: m.activate(msg["profile"], msg["revision"], stamp()), detail=f"{msg['profile']} r{msg['revision']}")


@command("admin/rollback", PROFILE)
async def _rollback(hass, runtime, connection, msg):
    return await runtime.async_change("Profil zurückgerollt", lambda m: m.rollback(msg["profile"], stamp()), detail=msg["profile"])


@command("admin/fallback", {**PROFILE, vol.Required("revision"): vol.Any(int, None)})
async def _fallback(hass, runtime, connection, msg):
    return await runtime.async_change("Rückfall festgelegt", lambda m: m.set_fallback(msg["profile"], msg["revision"], stamp()), detail=msg["profile"])


@command("admin/policy", {**PROFILE, vol.Required("policy"): vol.In(POLICIES)})
async def _policy(hass, runtime, connection, msg):
    return await runtime.async_change("Updatepolitik geändert", lambda m: m.set_policy(msg["profile"], msg["policy"], stamp()), detail=f"{msg['profile']}: {msg['policy']}")


@command("admin/accept", {**PROFILE, **REVISION, vol.Required("phrase"): str})
async def _accept(hass, runtime, connection, msg):
    return await runtime.async_change("Revision abgenommen", lambda m: m.accept(msg["profile"], msg["revision"], msg["phrase"], connection.user.name or "Administrator", stamp()), detail=f"{msg['profile']} r{msg['revision']}")


@command("admin/delete", {**PROFILE, vol.Optional("revision"): int})
async def _delete(hass, runtime, connection, msg):
    if "revision" in msg:
        return await runtime.async_change("Revision gelöscht", lambda m: m.delete_revision(msg["profile"], msg["revision"], stamp()), detail=f"{msg['profile']} r{msg['revision']}")
    return await runtime.async_change("Profil gelöscht", lambda m: m.delete_profile(msg["profile"]), detail=msg["profile"])


@command("admin/assign", {vol.Required("consumer"): vol.All(str, vol.Length(max=64)), vol.Required("profile"): vol.Any(str, None), vol.Optional("instance"): vol.All(str, vol.Length(max=64))})
async def _assign(hass, runtime, connection, msg):
    return await runtime.async_change("Zuordnung geändert", lambda m: m.assign(msg["consumer"], msg["profile"], msg.get("instance")), detail=f"{msg['consumer']}: {msg['profile'] or 'Vorgabe'}")


@command("admin/protect", {vol.Required("suite"): str, vol.Required("reason"): vol.Any(vol.All(str, vol.Length(min=1, max=120)), None)})
async def _protect(hass, runtime, connection, msg):
    return await runtime.async_change("Referenzschutz geändert", lambda m: m.protect(msg["suite"], msg["reason"]), detail=msg["suite"])


@command("admin/verify")
async def _verify(hass, runtime, connection, msg):
    return await runtime.async_verify()


@command("admin/repair")
async def _repair(hass, runtime, connection, msg):
    return await runtime.async_repair()


@command("admin/cleanup", {vol.Required("dry_run"): bool, vol.Optional("suites"): [str]})
async def _cleanup(hass, runtime, connection, msg):
    return await runtime.async_cleanup(dry_run=msg["dry_run"], suites=msg.get("suites"))


@command("admin/clear_cache")
async def _clear(hass, runtime, connection, msg):
    await runtime.async_clear_cache()


@command("admin/terrain", {vol.Required("action"): vol.In(("load", "cancel", "remove"))})
async def _terrain(hass, runtime, connection, msg):
    """Höhendaten laden (läuft im Hintergrund weiter), abbrechen oder entfernen."""
    if msg["action"] == "load":
        runtime.terrain.start(lambda job: runtime.entry.async_create_background_task(hass, job, f"{DOMAIN} Höhendaten"))
        runtime.async_notify()
    elif msg["action"] == "cancel":
        await runtime.terrain.async_cancel()
    else:
        await runtime.terrain.async_remove()
    return runtime.terrain.status()


@command("admin/restore", {vol.Required("snapshot"): vol.All(int, vol.Range(min=0)), vol.Optional("profile"): str})
async def _restore(hass, runtime, connection, msg):
    return await runtime.async_restore(msg["snapshot"], msg.get("profile"))


@command("admin/import", {vol.Required("file"): vol.Match(r"^[A-Za-z0-9][A-Za-z0-9_.\-]{0,80}\.zip$")})
async def _import(hass, runtime, connection, msg):
    """Weiteres Bündel aus <config>/premium_map_engine/import/ übernehmen."""
    path = runtime.base / "import" / msg["file"]
    if not await hass.async_add_executor_job(path.is_file):
        raise ContractError("module.missing", msg["file"])
    return await runtime.async_import(path, None, origin=msg["file"])


@callback
def async_register(hass: HomeAssistant) -> None:
    for handler in COMMANDS:
        websocket_api.async_register_command(hass, handler)
