"""Diagnosezentrale: fünf Ebenen, feste Prüfpunkte, ehrliche Zustände.

pass, warn, fail zählen als geprüft. not_checkable, not_required und inactive zählen nie als bestanden.
Messwerte stammen ausschließlich aus Meldungen der Browser; fehlt einer, heißt er „nicht verfügbar“.
"""

from __future__ import annotations

import hashlib
import re
import secrets
from typing import Any

from homeassistant.const import __version__ as HA_VERSION
from homeassistant.loader import async_get_custom_components

from .const import DOMAIN, INTEGRATION_VERSION
from .contract import API_VERSIONS, ContractError, profile_digest
from .export2git import REPOSITORY, archive
from .module_reports import words
from .runtime import stamp

SCHEMA = "pme.diagnosis.v1"
EXPORT_SCHEMA = "pme.export.v1"
CATEGORY = {"A": "integration", "B": "engine", "C": "engine", "D": "consumers", "E": "consumers"}  # Ebene F nennt ihren Bereich selbst
RANK = {"fail": 3, "warn": 2, "pass": 1}
SEVERITY = {"error": "fail", "warning": "warn", "info": "inactive"}


def check(ident: str, title: str, ok: bool | None, *, code: str | None = None, detail: str = "", other: str = "fail") -> dict[str, Any]:
    """ok True = bestanden, False = `other`, None = nicht prüfbar."""
    status = "pass" if ok else "not_checkable" if ok is None else other
    return {"id": ident, "title": title, "status": status, "code": code if status not in ("pass", "not_checkable") else None, "detail": detail}


def group(level: str, ident: str, title: str, checks: list[dict[str, Any]], **facts: Any) -> dict[str, Any]:
    counted = [c for c in checks if c["status"] in RANK]
    worst = max((c["status"] for c in counted), key=RANK.__getitem__, default="inactive" if any(c["status"] == "inactive" for c in checks) or not checks else "not_checkable")
    return {"level": level, "category": CATEGORY.get(level), "id": ident, "title": title, "status": worst, "passed": sum(c["status"] == "pass" for c in counted), "counted": len(counted), "checks": checks, **facts}


async def collect(runtime: Any) -> dict[str, Any]:
    """Vollständiger Befund aller Ebenen."""
    runtime.registry.sweep()
    await runtime.hass.async_add_executor_job(runtime.measure_disk)
    installed = await async_get_custom_components(runtime.hass)
    groups = [_integration(runtime), *_modules(runtime), *_profiles(runtime), *_consumers(runtime, installed), *_sessions(runtime), *_areas(runtime)]
    counts = {s: sum(g["status"] == s for g in groups) for s in ("pass", "warn", "fail", "inactive", "not_checkable")}
    return {
        "schema": SCHEMA, "at": stamp(), "integration": INTEGRATION_VERSION, "homeassistant": HA_VERSION, "api": list(API_VERSIONS), "started": runtime.started,
        "status": max((g["status"] for g in groups if g["status"] in RANK), key=RANK.__getitem__, default="pass"),
        "counts": counts, "passed": sum(g["passed"] for g in groups), "counted": sum(g["counted"] for g in groups), "groups": groups, "sessions": [{k: v for k, v in s.items() if k not in ("user", "link", "modules")} for s in runtime.registry.view()],
    }


# ---------- A Integration ----------


def _integration(rt: Any) -> dict[str, Any]:
    pool, faults = rt.pool, rt.faults
    return group("A", "integration", "Integration und System", [
        check("loaded", "Integration geladen", True, detail=INTEGRATION_VERSION),
        check("bundle_matches", "Paket passt zur Integration", rt.bundle.get("integration") == INTEGRATION_VERSION, code="update.aborted", detail=str(rt.bundle.get("integration"))),
        check("bundle_imported", "Mitgeliefertes Bündel übernommen", "bundle" not in faults and (rt.state["import"] or {}).get("content") == rt.bundle.get("content"), code="update.aborted", detail=faults.get("bundle", {}).get("detail", "")),
        check("pool_readable", "Versionspool lesbar", not pool.unreadable, code="storage.write_failed", detail=", ".join(pool.unreadable[:4])),
        check("recoverable", "Aus dem Paket wiederherstellbar", rt.bundle_ready, code="module.missing", detail=f"Bündel vom {(rt.state['import'] or {}).get('at', '–')}"),
        check("storage", "Speicherplatz", None if rt.disk_free is None else rt.disk_free > 300_000_000, code="budget.exceeded", detail=f"Pool {sum({f['sha256']: f['bytes'] for m in pool.modules.values() for f in m['files'].values()}.values()) / 1e6:.1f} MB" + ("" if rt.disk_free is None else f", frei {rt.disk_free / 1e9:.1f} GB"), other="warn"),
        check("state_saved", "Zustand gespeichert", "state" not in faults, code="storage.write_failed", detail=faults.get("state", {}).get("detail", "")),
        check("client", "Browser-Client bereit", "client/pme-client.js" in rt.client_files, code="module.missing", detail=rt.client_digest),
        check("api", "Schnittstellen angemeldet", True, detail=f"Handshake {', '.join(map(str, API_VERSIONS))}"),
        check("panel", "Verwaltung in der Seitenleiste", True, detail="") if rt.panel else {"id": "panel", "title": "Verwaltung in der Seitenleiste", "status": "not_required", "code": None, "detail": "in den Optionen ausgeschaltet"},
        check("integrity", "Prüfsummen vollständig nachgerechnet", None if pool.checked_at is None else not pool.damaged, code="module.damaged", detail=pool.checked_at or "noch nicht geprüft"),
    ])


# ---------- B Module ----------


def _modules(rt: Any) -> list[dict[str, Any]]:
    pool = rt.pool
    used: dict[str, list[str]] = {}
    for profile_id in rt.state["profiles"]:
        profile = rt.manager().revision(profile_id)
        for module in profile["modules"]:
            if module["enabled"]:
                used.setdefault(f"{module['id']}@{module['version']}", []).append(profile_id)
    out = []
    for key, profiles in sorted(used.items()):
        manifest = pool.modules.get(key)
        missing, damaged = pool.missing.get(key, []), pool.damaged.get(key, [])
        checks = [
            check("manifest", "Manifest vorhanden", manifest is not None, code="module.missing", detail=key),
            check("files", "Alle Dateien vorhanden", manifest is not None and not missing, code="module.missing", detail=", ".join(missing[:3]) or f"{len(manifest['files']) if manifest else 0} Dateien"),
            check("checksums", "Prüfsummen richtig", False if damaged else None if pool.checked_at is None else True, code="module.damaged", detail=", ".join(damaged[:3])),
        ]
        reported = [c for s in rt.registry.sessions.values() for c in s["codes"] if rt.codes[c["code"]]["scope"] in ("module", "core") and key.split("@")[0] in c["detail"]]
        running = [s for s in rt.registry.active() if (s["assigned"] or {}).get("id") in profiles and s["phase"] == "running"]
        checks.append(
            {"id": "runtime", "title": "Läuft im Browser", "status": "fail", "code": reported[0]["code"], "detail": reported[0]["detail"]} if reported
            else check("runtime", "Läuft im Browser", True, detail=f"{len(running)} Karten") if running
            else {"id": "runtime", "title": "Läuft im Browser", "status": "inactive", "code": None, "detail": "keine laufende Karte"}
        )
        out.append(group("B", key, f"{manifest['title'] if manifest else key.split('@')[0]} {key.split('@')[1]}", checks, usedBy=profiles, kind=(manifest or {}).get("kind")))
    return out


# ---------- C Profile ----------


def _profiles(rt: Any) -> list[dict[str, Any]]:
    manager, out = rt.manager(), []
    for profile_id, entry in rt.state["profiles"].items():
        profile = manager.revision(profile_id)
        problems = manager.problems(profile)
        kinds = {p["code"]: p["detail"] for p in problems}
        of = lambda *codes: next(((c, kinds[c]) for c in codes if c in kinds), None)
        gone, combo, deps = of("module.missing", "module.damaged"), of("profile.combination_unverified"), of("module.dependency_missing", "core.incompatible")
        fallback = entry["fallback"]
        newest = max(map(int, entry["revisions"]))
        checks = [
            check("digest", "Manifest unverändert", profile_digest(profile) == profile["digest"], code="profile.damaged", detail=profile["digest"][:12]),
            check("modules", "Module vorhanden", gone is None, code=gone and gone[0], detail=gone[1] if gone else f"Verbund {profile['suite']}"),
            check("combination", "Zusammenstellung geprüft", combo is None, code=combo and combo[0], detail=combo[1] if combo else profile["tree"][:12]),
            check("dependencies", "Abhängigkeiten erfüllt", deps is None, code=deps and deps[0], detail=deps[1] if deps else ""),
            {"id": "fallback", "title": "Rückfallrevision", "status": "not_required", "code": None, "detail": "keine frühere Revision"} if fallback is None
            else check("fallback", "Rückfallrevision lauffähig", not manager.problems(manager.revision(profile_id, fallback)), code="module.missing", detail=f"Revision {fallback}", other="warn"),
            {"id": "acceptance", "title": "Abnahme", "status": "pass" if profile["status"] == "ACCEPTED" else "not_required", "code": None, "detail": profile["status"]},
        ]
        out.append(group("C", profile_id, profile["title"], checks, revision=entry["active"], newest=newest, channel=profile["channel"], acceptance=profile["status"]))
    return out


# ---------- D Consumer ----------


def _consumers(rt: Any, installed: dict[str, Any]) -> list[dict[str, Any]]:
    out = []
    names = [*rt.known, *sorted({s["consumer"] for s in rt.registry.sessions.values()} - set(rt.known))]
    for name in names:
        known = rt.known.get(name, {"title": name, "domains": [], "default": None})
        domains = known["domains"]
        found = next((installed[d] for d in domains if d in installed), None)
        entries = [e for d in domains for e in rt.hass.config_entries.async_entries(d)]
        sessions = [s for s in rt.registry.sessions.values() if s["consumer"] == name]
        active = [s for s in sessions if s["state"] == "active"]
        checks: list[dict[str, Any]] = []
        if domains:
            idle = lambda i, t, d: {"id": i, "title": t, "status": "inactive", "code": None, "detail": d}
            checks.append(check("installed", "Installiert", True, detail=str(found.version or "")) if found else idle("installed", "Installiert", "nicht installiert"))
            checks.append(check("configured", "Eingerichtet", True, detail=f"{len(entries)} Einträge") if entries else idle("configured", "Eingerichtet", "nicht eingerichtet"))
        else:
            checks.append({"id": "installed", "title": "Installiert", "status": "not_required", "code": None, "detail": "läuft ohne Integration"})
        if not active:
            checks.append({"id": "active", "title": "Aktive Karten", "status": "inactive", "code": None, "detail": "keine laufende Anmeldung"})
        else:
            checks.append(check("active", "Aktive Karten", True, detail=f"{len(active)} Fenster, {sum(s['maps'] for s in active)} Karten"))
            blocked = [s for s in active if s["status"] == "fallback"]
            checks.append(check("handshake", "Handshake angenommen", not blocked, code=blocked[0]["reasons"][0]["code"] if blocked and blocked[0]["reasons"] else None, detail=blocked[0]["reasons"][0]["detail"] if blocked and blocked[0]["reasons"] else ""))
            why = {r["code"]: r["detail"] for s in active for r in s["reasons"]}
            for ident, title, code in (("app_version", "Anwendungsversion passt", "consumer.version_incompatible"), ("app_api", "Schnittstelle passt", "pme.api_incompatible"), ("app_data", "Datenvertrag passt", "contract.data_incompatible")):
                checks.append(check(ident, title, code not in why, code=code, detail=why.get(code, "")))
            drawn = [s for s in active if s["loaded"]]
            checks.append(check("loaded", "Zugewiesenes Profil geladen", None if not drawn else all(s["loaded"]["tree"] == (s["assigned"] or {}).get("tree") for s in drawn), code="profile.incompatible", detail=", ".join(sorted({f"{s['loaded']['profile']} r{s['loaded']['revision']}" for s in drawn})) or "noch nichts geladen"))
            lacking = sorted({r["detail"] for s in active for r in s["reasons"] if r["code"] == "feature.missing"})
            checks.append(check("features", "Gewünschte Funktionen verfügbar", not lacking, code="feature.missing", detail=", ".join(lacking[:6]), other="warn"))
            fallen = [s for s in active if s["phase"] == "fallback" and s["status"] != "fallback"]
            checks.append(check("renderer", "PME zeichnet", not fallen, code="renderer.fallback_active", detail=f"{len(fallen)} im eigenen Renderer" if fallen else "", other="warn"))
            weather = [c for s in active for c in s["codes"] if rt.codes[c["code"]]["scope"] == "weather"]
            if weather:
                first = max(weather, key=lambda c: RANK.get(SEVERITY[rt.codes[c["code"]]["severity"]], 0))
                checks.append({"id": "weather", "title": "Wetterdaten der Anwendung", "status": SEVERITY[rt.codes[first["code"]]["severity"]], "code": first["code"], "detail": first["detail"] or "kein Fehler der Engine"})
            else:
                checks.append({"id": "weather", "title": "Wetterdaten der Anwendung", "status": "not_required", "code": None, "detail": "keine Einschränkung gemeldet"})
        lost = [s for s in sessions if s["state"] == "lost"]
        if lost:
            checks.append({"id": "heartbeat", "title": "Verstummte Fenster", "status": "inactive", "code": "consumer.heartbeat_lost", "detail": str(len(lost))})
        assigned = rt.manager().resolve(name, "", None)
        out.append(group("D", name, known["title"], checks, profile=assigned, version=str(found.version or "") if found else next((s["version"] for s in active), None), reported=sorted({s["version"] for s in active}), basis=known.get("basis", {}).get("text"), installed=bool(found), configured=bool(entries), active=len(active)))
    return out


# ---------- E Browser ----------

PHASE_WORDS = {"handshake": "angemeldet", "loading": "lädt", "starting": "startet", "running": "läuft", "paused": "keine Karte geöffnet", "fallback": "Anwendung zeichnet selbst", "failed": "fehlgeschlagen", "closed": "geschlossen"}
LAYER_WORDS = {
    "radar-tiles": "Radar", "precipitation": "Niederschlag", "warnings": "Warnflächen", "lightning": "Blitze", "clouds": "Wolken", "points": "Messpunkte", "gauges": "Pegel", "motion": "Zugrichtung", "synoptic": "Synoptik",
    "wind-arrows": "Windpfeile", "wind-flow": "Windströmung", "water-sections": "Gewässerabschnitte", "track": "Zugbahn",
}


def _sessions(rt: Any) -> list[dict[str, Any]]:
    out = []
    for view in rt.registry.view():
        if view["state"] == "closed":
            continue
        out.append(_session(rt, view))
    return out


def _session(rt: Any, s: dict[str, Any]) -> dict[str, Any]:
    m, codes = s["metrics"], {c["code"]: c["detail"] for c in s["codes"]}
    hit = lambda *names: next((n for n in names if n in codes), None)
    budget = (rt.state["profiles"].get((s["assigned"] or {}).get("id"), {}).get("revisions", {}).get(str((s["assigned"] or {}).get("revision")), {}) or {}).get("budgets", {})
    gl, worker, core = hit("browser.webgl_unavailable", "browser.unsupported"), hit("browser.worker_blocked"), hit("module.load_failed", "module.dependency_missing", "core.init_failed", "core.incompatible", "module.missing", "module.damaged")
    running = s["phase"] in ("running", "paused")
    memory, maps = m.get("graphicsMemoryMB"), m.get("maps")
    fell = s["phase"] == "fallback"
    checks = [
        check("contact", "Verbindung", s["state"] == "active", code="consumer.heartbeat_lost", detail=f"vor {s['ageSeconds']} s", other="inactive"),
        check("webgl", "WebGL 2", False if gl else m.get("webgl2"), code=gl or "browser.webgl_unavailable", detail=m.get("renderer", "")),
        check("worker", "Hintergrundrechner (Worker)", False if worker else m.get("workers"), code=worker or "browser.worker_blocked"),
        check("engine", "Engine gestartet", False if core else True if running else None, code=core, detail=codes.get(core, "") if core else s["phase"]),
        check("revision", "Zugewiesene Revision geladen", None if not s["loaded"] else s["loaded"]["tree"] == (s["assigned"] or {}).get("tree"), code="profile.incompatible", detail=f"{s['loaded']['profile']} r{s['loaded']['revision']}" if s["loaded"] else "nichts geladen"),
        check("contexts", "Grafikkontext stabil", None if "contextLosses" not in m else m["contextLosses"] <= m.get("contextRestores", 0), code="browser.context_lost", detail=f"{m.get('contextLosses', 0)} verloren, {m.get('contextRestores', 0)} wiederhergestellt" if "contextLosses" in m else "", other="warn"),
        check("memory", "Grafikspeicher im Budget", None if memory is None or "graphicsMemoryMB" not in budget else memory <= budget["graphicsMemoryMB"], code="budget.exceeded", detail=f"{memory:g} MB geschätzt von {budget['graphicsMemoryMB']} MB" if memory is not None and "graphicsMemoryMB" in budget else "nicht verfügbar", other="warn"),
        check("maps", "Kartenzahl im Budget", None if maps is None or "maps" not in budget else maps <= budget["maps"], code="budget.exceeded", detail=f"{maps} von {budget.get('maps')}" if maps is not None else "nicht verfügbar", other="warn"),
    ]
    if fell:
        why = next((c for c in codes if c != "renderer.fallback_active"), None) or (s["reasons"][0]["code"] if s["reasons"] else "renderer.fallback_active")
        checks.append({"id": "renderer", "title": "Eigener Renderer der Anwendung aktiv", "status": "warn", "code": why, "detail": codes.get(why, "")})
    title = rt.known.get(s["consumer"], {}).get("title", s["consumer"])
    unit = lambda key, suffix, digits=0: f"{m[key]:.{digits}f} {suffix}" if key in m else "nicht verfügbar"
    return group("E", s["session"], f"{title} · {m.get('browser', 'Browser unbekannt')}", checks, consumer=s["consumer"], phase=s["phase"], state=s["state"], visible=s["visible"], version=s["version"], instance=s["instance"], measured={
        "Anwendung": f"{title} {s['version']}", "Karteninstanz": s["instance"], "Profil": f"{s['assigned']['id']} r{s['assigned']['revision']}" if s["assigned"] else "nicht verfügbar", "Engine": (s["loaded"] or {}).get("engine") or "nicht geladen",
        "Zustand": PHASE_WORDS.get(s["phase"], s["phase"]), "Kartenebenen": ", ".join(LAYER_WORDS.get(n, n) for n in m["layers"]) or "keine" if "layers" in m else "nicht verfügbar", "Funktionen": f"{len(s['features']['granted'])} freigegeben, {len(s['features']['missing'])} fehlen",
        "Letzte Meldung": f"vor {s['ageSeconds']} s", "Letzte Änderung an der Karte": f"vor {m['idleSeconds'] + s['ageSeconds']} s" if "idleSeconds" in m else "nicht verfügbar", "Kartenfehler": str(m["errors"]) if "errors" in m else "nicht verfügbar", "Fehlende Kacheln": str(m["tileErrors"]) if "tileErrors" in m else "nicht verfügbar",
        "Bildrate": unit("fps", "Bilder/s"), "Bildzeit 95 %": unit("frameMsP95", "ms", 1), "GPU-Zeit": unit("gpuMs", "ms", 1), "Ladezeit": unit("loadMs", "ms"), "Bereit nach": unit("readyMs", "ms"),
        "Grafikspeicher (geschätzt)": unit("graphicsMemoryMB", "MB"), "Qualitätsstufe": m.get("quality", "nicht verfügbar"), "Ansicht": m.get("view", "nicht verfügbar"), "Größe": f"{m['width']} × {m['height']} bei {m.get('pixelRatio', 1)}" if "width" in m and "height" in m else "nicht verfügbar",
        "Temperatur": "nicht verfügbar", "Akku": "nicht verfügbar", "GPU-Auslastung": "nicht verfügbar",
    })


# ---------- F Bereiche je Karteninstanz ----------


def _areas(rt: Any) -> list[dict[str, Any]]:
    """Meldungen der Module, je Fenster und Bereich getrennt. Der Befund bleibt bei dem Anbieter, der ihn gemeldet hat.

    Auf dem Handy schließt schon der Wechsel in die Verwaltung die Karte. Deshalb bleibt der letzte Stand einer eben beendeten
    Karteninstanz zehn Minuten sichtbar, als beendet gekennzeichnet und ohne Einfluss auf den Gesamtzustand.
    """
    out, seen = [], set()
    for s in sorted(rt.registry.view(), key=lambda s: (s["state"] != "active", s["ageSeconds"])):
        place = (s["consumer"], s["instance"])
        if not s["modules"] or (s["state"] == "closed" and place in seen):
            continue
        seen.add(place)
        ended = s["state"] != "active"
        title = f"{rt.known.get(s['consumer'], {}).get('title', s['consumer'])}{f' · beendet, Stand vor {max(1, round(s['ageSeconds'] / 60))} min' if ended else ''} · {s['metrics'].get('browser', 'Browser unbekannt')}"
        for category in (c["id"] for c in rt.diagnosis["categories"]):
            reports = [r for r in s["modules"] if r["category"] == category]
            if not reports:
                continue
            name = lambda r: rt.diagnosis["providers"].get(r["id"], {}).get("title", r["id"])
            checks = [{"id": r["id"], "title": name(r), "status": r["status"], "code": r["code"], "detail": ""} for r in reports]
            item = group("F", f"{s['session']}:{category}", title, checks, session=s["session"], consumer=s["consumer"], instance=s["instance"], state=s["state"], reports=[{"id": r["id"], "title": name(r), "module": r["module"], "known": r["known"], "values": r["values"], "shown": words(r, rt.diagnosis)} for r in reports])
            out.append({**item, "category": category, "ended": ended, **({"status": "inactive", "passed": 0, "counted": 0} if ended else {})})
    return out


# ---------- Export ----------

_WORD = re.compile(r"[^\s,;]+")


def _scrubber(rt: Any) -> Any:
    """Freitext aus Browsern nur mit bekanntem Wortschatz übernehmen; Kennungen je Export neu verschlüsseln."""
    salt = secrets.token_bytes(16)
    words = {*rt.features, *rt.codes, *rt.known, *rt.pool.modules, *rt.pool.suites, *rt.state["profiles"], *(m["id"] for m in rt.pool.modules.values())}

    def text(value: str) -> str:
        return " ".join(w if w in words or w.isdigit() else "[gekürzt]" for w in _WORD.findall(value))[:160]

    def ident(value: str) -> str:
        return hashlib.sha256(salt + value.encode()).hexdigest()[:8]

    return text, ident


def chosen(rt: Any, categories: list[str] | None) -> list[str]:
    """Gewählte Bereiche in fester Reihenfolge; ohne Angabe alle."""
    every = [c["id"] for c in rt.diagnosis["categories"]]
    if categories is None:
        return every
    if not categories or not set(categories) <= set(every):
        raise ContractError("pme.request_invalid", "Diagnosebereich")
    return [c for c in every if c in categories]


async def build_export(rt: Any, categories: list[str] | None = None) -> dict[str, Any]:
    """Teilbarer Befund, ganz oder nach Bereichen: keine Koordinaten, Zugangsdaten, Entitäten, Personen oder Wetterwerte."""
    areas = chosen(rt, categories)
    complete = categories is None or len(areas) == len(rt.diagnosis["categories"])
    text, ident = _scrubber(rt)
    consumer = lambda n: n if n in rt.known else f"unbekannt-{ident(n)}"
    data = await collect(rt)
    groups = []
    for g in data["groups"]:
        if g["category"] not in areas:
            continue
        g = {**g, "checks": [dict(c) for c in g["checks"]]}
        if g["level"] == "E":
            g.update(id=ident(g["id"]), consumer=consumer(g["consumer"]), instance=ident(g["instance"]), title=f"{consumer(g['consumer'])} · {g['title'].rsplit(' · ', 1)[-1]}")
            g["measured"] = {**g["measured"], "Anwendung": f"{consumer(g['consumer'])} {g['version']}", "Karteninstanz": ident(g["instance"])}
        if g["level"] == "F":
            g.update(id=f"{ident(g['session'])}:{g['category']}", session=ident(g["session"]), consumer=consumer(g["consumer"]), instance=ident(g["instance"]), title=f"{consumer(g['consumer'])}{' · beendet' if g['ended'] else ''} · {g['title'].rsplit(' · ', 1)[-1]}")
            # Angaben unbekannter Anbieter sind Text aus dem Browser: nur Zahlen, Schalter und bekannte Wörter.
            tidy = lambda v: text(v) if isinstance(v, str) else [text(x) for x in v] if isinstance(v, list) else v
            g["reports"] = [r if r["known"] else {**r, "values": {k: tidy(v) for k, v in r["values"].items()}, "shown": {k: text(v) for k, v in r["shown"].items()}} for r in g["reports"]]
        if g["level"] in "BDE":
            for c in g["checks"]:
                if c["code"] or c["id"] in ("revision", "loaded"):
                    c["detail"] = text(c["detail"])
        if g["level"] == "D" and g["id"] not in rt.known:
            g["id"] = g["title"] = f"unbekannt-{ident(g['id'])}"
        groups.append(g)
    manager = rt.manager()
    counted = [g for g in groups if g["status"] in RANK]
    loaded = {s["tree"]: s for s in rt.pool.suites.values()}
    pins = lambda s: [f"{m['id']}@{m['version']}" for m in loaded.get((s["loaded"] or {}).get("tree"), {}).get("modules", [])]
    people = "consumers" in areas
    return {
        "schema": EXPORT_SCHEMA, "at": data["at"], "scope": {"categories": areas, "complete": complete}, "integration": {"domain": DOMAIN, "version": INTEGRATION_VERSION, "started": data["started"], "bundle": rt.bundle.get("content", "")[:16]},
        "homeassistant": HA_VERSION, "status": max((g["status"] for g in counted), key=RANK.__getitem__, default="pass"), "passed": sum(g["passed"] for g in groups), "counted": sum(g["counted"] for g in groups), "counts": {s: sum(g["status"] == s for g in groups) for s in ("pass", "warn", "fail", "inactive", "not_checkable")},
        "profiles": [{**{k: v for k, v in manager.summary(p).items() if k not in ("title", "consumers")}, "digest": manager.revision(p)["digest"][:16]} for p in rt.state["profiles"]],
        "modules": [{"id": m["id"], "version": m["version"], "digest": m["digest"][:16]} for m in rt.pool.modules.values()],
        "suites": [{"id": s["id"], "tree": s["tree"], "commit": s["commit"]} for s in rt.pool.suites.values()],
        "consumers": [{"id": g["id"], "version": g["version"], "reported": g["reported"], "basis": g["basis"], "profile": g["profile"], "installed": g["installed"], "configured": g["configured"], "active": g["active"]} for g in groups if g["level"] == "D"],
        "sessions": [{
            "id": ident(s["session"]), "instance": ident(s["instance"]), "consumer": consumer(s["consumer"]), "version": s["version"], "client": s["client"], "phase": s["phase"], "state": s["state"], "status": s["status"],
            "engine": (s["loaded"] or {}).get("engine"), "modules": pins(s),
            "profile": s["assigned"] and {k: s["assigned"][k] for k in ("id", "revision", "digest")}, "metrics": s["metrics"], "codes": [{"code": c["code"], "detail": text(c["detail"])} for c in s["codes"]],
            "reasons": [{"code": r["code"], "detail": text(r["detail"])} for r in s["reasons"]],
        } for s in data["sessions"]] if people else [],
        "options": dict(rt.options), "groups": groups,
        "codes": sorted({c["code"] for g in groups for c in g["checks"] if c["code"]}),
        "open": [{"group": g["id"], "check": c["id"], "status": c["status"]} for g in groups for c in g["checks"] if c["status"] == "not_checkable"],
        "history": [{k: e[k] for k in ("at", "action", "code") if k in e} for e in rt.history[:60]] if "integration" in areas else [],
        "privacy": "Ohne Koordinaten, Zugangsdaten, Entitäten, Personen und Wetterwerte. Kennungen gelten nur für diesen Export.",
    }


WORDS = {"pass": "bestanden", "warn": "Hinweis", "fail": "Fehler", "not_checkable": "nicht prüfbar", "not_required": "nicht erforderlich", "inactive": "inaktiv"}


def text_report(export: dict[str, Any], contract: dict[str, Any]) -> str:
    """Kurzfassung zum Lesen, nach Bereichen."""
    scope = export["scope"]
    lines = [
        f"Premium Map Engine {export['integration']['version']} – Diagnose vom {export['at']}",
        f"Home Assistant {export['homeassistant']} · Zustand: {WORDS[export['status']]} · {export['passed']}/{export['counted']} Prüfungen bestanden" + ("" if scope["complete"] else " · Auswahl"), "",
    ]
    for category in contract["categories"]:
        if category["id"] not in scope["categories"]:
            continue
        lines.append(category["title"])
        groups = [g for g in export["groups"] if g["category"] == category["id"]]
        if not groups:
            lines.append("  keine laufende Karte")
        for g in groups:
            lines.append(f"  {g['title']}: {WORDS[g['status']]}, {g['passed']}/{g['counted']}")
            lines += [f"    - {c['title']}: {WORDS[c['status']]}{' [' + c['code'] + ']' if c['code'] else ''}{' – ' + c['detail'] if c['detail'] else ''}" for c in g["checks"] if c["status"] != "pass"]
            lines += [f"    · {k}: {v}" for k, v in g.get("measured", {}).items()]
            lines += [f"    · {r['title']} – {k}: {v}" for r in g.get("reports", []) for k, v in r["shown"].items()]
        lines.append("")
    return "\n".join([*lines, export["privacy"]]) + "\n"


def _versions(rt: Any, export: dict[str, Any] | None = None) -> dict[str, Any]:
    """Tatsächliche Versionen: Integration, laufende Engines, Module mit Prüfsumme."""
    return {
        "integration": INTEGRATION_VERSION, "homeassistant": HA_VERSION, "engines": sorted({s["loaded"]["engine"] for s in rt.registry.active() if s["loaded"]}),
        "suites": [{"id": s["id"], "tree": s["tree"], "commit": s["commit"]} for s in rt.pool.suites.values()],
        "modules": [{"id": m["id"], "version": m["version"], "digest": m["digest"][:16]} for m in rt.pool.modules.values()],
    }


def _wrap(rt: Any, kind: str, content: dict[str, Any], captured: str, run_id: str | None = None) -> tuple[str, str, dict[str, Any]]:
    return archive(kind, content, captured=captured, build=rt.bundle.get("content", "")[:16], loader=rt.client_digest, versions=_versions(rt), run_id=run_id)


def archive_diagnosis(rt: Any, export: dict[str, Any]) -> tuple[str, str, dict[str, Any]]:
    return _wrap(rt, "diagnostics", {"scope": export["scope"], "report": export}, export["at"])


def archive_measurement(rt: Any, item: dict[str, Any]) -> tuple[str, str, dict[str, Any]]:
    """Jede Übertragung bekommt eine neue Exportkennung; die Kennung der Messung bleibt als runId."""
    report = item["report"]
    consumer = item["consumer"] if item["consumer"] in rt.known else "unbekannt"
    return _wrap(rt, "gestures", {"scope": {"categories": ["interaction"], "complete": False}, "consumer": consumer, "measurement": report}, report["startedAt"].split(".")[0].replace("Z", "") + "Z", report["id"])


def repository_envelope(rt: Any, export: dict[str, Any]) -> dict[str, Any]:
    """Wohin dieser Befund mit Export2Git käme. Versendet wird hier nichts; die Exportkennung entsteht erst beim Senden."""
    path, export_id, document = archive_diagnosis(rt, export)
    return {"schema": "pme.repository_export.v2", "repository": REPOSITORY, "path": path.replace(export_id, "<exportId>"), "userInitiated": True, "metadata": {k: {**document[k], **({"exportId": None, "exportedAt": None} if k == "export" else {})} for k in ("exportSchema", "application", "export", "source", "test") if k != "exportSchema"}}
