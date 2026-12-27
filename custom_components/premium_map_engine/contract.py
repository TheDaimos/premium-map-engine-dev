"""Verträge der PME-Plattform: Versionen, Prüfsummen, Profile, Handshake.

Reine Logik ohne Home Assistant und ohne Dateizugriff. Dieselben Regeln gelten im Browser
(platform/client/evaluate.js); tests/platform/vectors.json hält beide Seiten gleich.
"""

from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path
from typing import Any

HERE = Path(__file__).parent
API_VERSIONS = (1,)
HANDSHAKE_SCHEMA = "pme.handshake.v1"
REQUEST_SCHEMA = "pme.handshake.request.v1"
PROFILE_SCHEMA = "pme.profile.v1"
CHANNELS = ("stable", "dev", "experimental")
STATUSES = ("DEV", "REVIEW", "ACCEPTED")
PROFILE_ID = re.compile(r"^[A-Z0-9][A-Z0-9-]{2,31}$")
IDENT = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.:\-]{0,63}$")
_VERSION = re.compile(r"^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:[-.]?([0-9A-Za-z][0-9A-Za-z.\-]*))?(?:\+.*)?$")

# Felder, die eine Profilrevision ausmachen. Alles andere (aktiv, Rückfall, Verlauf) liegt außerhalb des Manifests.
PROFILE_FIELDS = (
    "id", "family", "channel", "title", "suite", "tree", "modules", "features", "rendering", "views",
    "budgets", "consumers", "dataContracts", "resources", "api",
)


class ContractError(ValueError):
    """Verletzung eines Vertrags mit stabilem Diagnosecode."""

    def __init__(self, code: str, detail: str = "") -> None:
        super().__init__(f"{code}: {detail}" if detail else code)
        self.code = code
        self.detail = detail


def load_contract(name: str) -> dict[str, Any]:
    """Vertragsdatei des Pakets lesen (blockierend)."""
    return json.loads((HERE / "contracts" / name).read_text(encoding="utf-8"))


def canonical(value: Any) -> str:
    """Eindeutige JSON-Form: sortierte Schlüssel, keine Leerzeichen, UTF-8."""
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False)


def digest(value: Any) -> str:
    return hashlib.sha256(canonical(value).encode()).hexdigest()


def tree_digest(pins: list[dict[str, Any]]) -> str:
    """Adresse einer Modulzusammenstellung. Gleiche Module ergeben überall dieselbe Adresse."""
    lines = sorted(f"{p['id']}@{p['version']}:{p['digest']}" for p in pins)
    return hashlib.sha256("\n".join(lines).encode()).hexdigest()[:24]


# ---------- Versionen ----------


def version_key(text: str) -> tuple:
    """Reihenfolge nach SemVer: Vorabversionen liegen vor der Freigabe, Zahlen zählen als Zahlen."""
    match = _VERSION.match(str(text).strip())
    if not match:
        raise ContractError("pme.request_invalid", f"Version {text!r}")
    major, minor, patch, pre = match.groups()
    core = (int(major), int(minor or 0), int(patch or 0))
    if not pre:
        return (*core, 1, ())
    parts = tuple((0, int(p), "") if p.isdigit() else (1, 0, p) for p in re.split(r"[.\-]", pre) if p)
    return (*core, 0, parts)


def in_range(version: str, expression: str) -> bool:
    """`>=0.9.0 <0.11.0`, `=1.2.0` oder `*`; alle Bedingungen müssen gelten."""
    key = version_key(version)
    for token in expression.split():
        if token == "*":
            continue
        match = re.match(r"^(>=|<=|>|<|=)?(.+)$", token)
        op, other = match.group(1) or "=", version_key(match.group(2))
        # `<0.11.0` schließt auch Vorabversionen von 0.11.0 aus.
        if op == "<" and other[3] == 1 and key[:3] == other[:3]:
            return False
        if not {">=": key >= other, "<=": key <= other, ">": key > other, "<": key < other, "=": key == other}[op]:
            return False
    return True


# ---------- Profile ----------


def profile_body(profile: dict[str, Any]) -> dict[str, Any]:
    return {k: profile[k] for k in PROFILE_FIELDS}


def profile_digest(profile: dict[str, Any]) -> str:
    return digest(profile_body(profile))


def _require(condition: bool, detail: str) -> None:
    if not condition:
        raise ContractError("pme.request_invalid", detail)


def build_profile(draft: dict[str, Any], suite: dict[str, Any], *, revision: int, created: str, features: dict[str, Any]) -> dict[str, Any]:
    """Entwurf + geprüfter Verbund → unveränderliches Profilmanifest."""
    _require(bool(PROFILE_ID.match(str(draft.get("id", "")))), "Profilkennung: A–Z, 0–9 und Bindestrich, 3 bis 32 Zeichen")
    _require(draft.get("channel") in CHANNELS, "Kanal")
    _require(draft.get("status", "DEV") in STATUSES, "Status")
    switched = draft.get("modulesOff") or []
    pins = [{"id": m["id"], "version": m["version"], "digest": m["digest"], "enabled": m["id"] not in switched} for m in suite["modules"]]
    wanted = sorted(set(draft.get("features") or []))
    unknown = [f for f in wanted if f not in features]
    _require(not unknown, f"Unbekannte Funktionen: {', '.join(unknown)}")
    budgets = draft.get("budgets") or {}
    _require(all(isinstance(v, (int, float)) and not isinstance(v, bool) and 0 < v <= 100_000 for v in budgets.values()), "Ressourcenbudget")
    for expression in (draft.get("consumers") or {}).values():
        in_range("1.0.0", expression)
    views = draft.get("views") or {}
    _require(views.get("default") in (views.get("allowed") or []), "Standardansicht muss erlaubt sein")
    body = {
        "id": draft["id"], "family": str(draft["family"]), "channel": draft["channel"], "title": str(draft.get("title") or draft["id"])[:80],
        "suite": suite["id"], "tree": suite["tree"], "modules": pins, "features": wanted, "rendering": dict(draft.get("rendering") or {}),
        "views": views, "budgets": budgets, "consumers": dict(draft.get("consumers") or {}), "dataContracts": dict(draft.get("dataContracts") or {}),
        "resources": list(draft.get("resources") or []), "api": list(draft.get("api") or [1]),
    }
    profile = {
        "schema": PROFILE_SCHEMA, "revision": revision, **body, "status": draft.get("status", "DEV"), "created": created,
        "parent": draft.get("parent"), "note": str(draft.get("note") or "")[:400], "digest": digest(body),
    }
    problems = check_profile(profile, suite)
    if problems:
        raise ContractError(problems[0]["code"], problems[0]["detail"])
    return profile


def check_profile(profile: dict[str, Any], suite: dict[str, Any] | None) -> list[dict[str, str]]:
    """Verträglichkeit einer Revision mit ihrem geprüften Verbund. Leere Liste = in Ordnung."""
    out: list[dict[str, str]] = []

    def add(code: str, detail: str) -> None:
        out.append({"code": code, "detail": detail})

    if profile.get("schema") != PROFILE_SCHEMA or profile_digest(profile) != profile.get("digest"):
        add("profile.damaged", f"{profile.get('id')} r{profile.get('revision')}")
        return out
    if suite is None:
        add("module.missing", f"Verbund {profile['suite']}")
        return out
    verified = {(m["id"], m["version"], m["digest"]) for m in suite["modules"]}
    pins = {(m["id"], m["version"], m["digest"]) for m in profile["modules"]}
    if pins != verified or tree_digest(profile["modules"]) != profile["tree"]:
        add("profile.combination_unverified", ", ".join(sorted(f"{i}@{v}" for i, v, _ in pins ^ verified)) or profile["tree"])
        return out
    have = {m["id"]: m for m in profile["modules"]}
    requires = {m["id"]: m.get("requires") or {} for m in suite["modules"]}
    provides = {f: m["id"] for m in suite["modules"] for f in m.get("provides", [])}
    for module in profile["modules"]:
        for other, expression in requires[module["id"]].items():
            if module["enabled"] and not (have.get(other) or {}).get("enabled"):
                add("module.dependency_missing", f"{module['id']} braucht {other}")
            elif other in have and not in_range(have[other]["version"], expression):
                add("core.incompatible" if other == "render-core" else "module.dependency_missing", f"{module['id']} braucht {other} {expression}")
    for name in ("render-core", "maplibre"):
        if not (have.get(name) or {}).get("enabled"):
            add("module.dependency_missing", f"{name} ist unverzichtbar")
    for feature in profile["features"]:
        owner = provides.get(feature)
        if owner is None:
            add("module.missing", f"Funktion {feature}")
        elif not have[owner]["enabled"]:
            add("module.dependency_missing", f"{feature} braucht {owner}")
    return out


def compare_profiles(a: dict[str, Any], b: dict[str, Any]) -> dict[str, Any]:
    """Unterschiede zweier Revisionen, nach Bereichen."""
    ma, mb = ({m["id"]: m for m in p["modules"]} for p in (a, b))
    modules = [
        {"id": i, "from": _pin(ma.get(i)), "to": _pin(mb.get(i))}
        for i in sorted(ma.keys() | mb.keys()) if ma.get(i) != mb.get(i)
    ]
    fields = {k: {"from": a.get(k), "to": b.get(k)} for k in PROFILE_FIELDS if k not in ("modules", "features", "tree") and a.get(k) != b.get(k)}
    fa, fb = set(a["features"]), set(b["features"])
    return {
        "same": a["digest"] == b["digest"], "modules": modules,
        "features": {"added": sorted(fb - fa), "removed": sorted(fa - fb)}, "fields": fields,
    }


def _pin(module: dict[str, Any] | None) -> str | None:
    if module is None:
        return None
    return f"{module['version']} ({module['digest'][:8]}){'' if module['enabled'] else ' aus'}"


# ---------- Handshake ----------


def check_request(request: Any) -> dict[str, Any]:
    """Anfrage eines Consumers prüfen und auf bekannte Felder kürzen."""
    _require(isinstance(request, dict) and request.get("schema") == REQUEST_SCHEMA, "Schema")
    consumer, instance = request.get("consumer"), request.get("instance")
    _require(isinstance(consumer, dict) and isinstance(instance, dict), "consumer und instance")
    for value in (consumer.get("id"), instance.get("id"), instance.get("session")):
        _require(isinstance(value, str) and bool(IDENT.match(value)), "Kennung")
    version_key(consumer.get("version", ""))
    lists = {k: request.get(k) or [] for k in ("required", "optional")}
    for value in lists.values():
        _require(isinstance(value, list) and len(value) <= 64 and all(isinstance(f, str) and IDENT.match(f) for f in value), "Funktionsliste")
    api = request.get("api")
    _require(isinstance(api, list) and 0 < len(api) <= 8 and all(isinstance(v, int) for v in api), "api")
    contracts = request.get("dataContracts") or {}
    _require(isinstance(contracts, dict) and len(contracts) <= 16 and all(isinstance(v, list) and all(isinstance(n, int) for n in v) for v in contracts.values()), "dataContracts")
    wanted = request.get("profile")
    _require(wanted is None or (isinstance(wanted, str) and bool(IDENT.match(wanted))), "profile")
    return {
        "consumer": {"id": consumer["id"], "version": str(consumer["version"])[:40]},
        "instance": {"id": instance["id"], "session": instance["session"], "kind": str(instance.get("kind") or "card")[:20]},
        "profile": wanted, "api": api, **lists, "dataContracts": contracts,
        "client": str((request.get("client") or {}).get("version") or "")[:40] if isinstance(request.get("client") or {}, dict) else "",
    }


def evaluate(
    request: dict[str, Any], profile: dict[str, Any] | None, suite: dict[str, Any] | None, *,
    features: dict[str, Any], codes: dict[str, Any], missing: tuple[str, ...] | list[str] = (), damaged: tuple[str, ...] | list[str] = (),
) -> dict[str, Any]:
    """Antwort auf einen Handshake. Rückgabe ohne Sitzung und Adressen; die ergänzt die Laufzeit."""
    reasons: list[dict[str, str]] = []

    def add(code: str, detail: str = "") -> None:
        reasons.append({"code": code, "detail": detail})

    consumer = request["consumer"]
    granted: list[str] = []
    absent: list[str] = []
    needed = list(dict.fromkeys(request["required"]))
    wished = [f for f in dict.fromkeys(request["optional"]) if f not in needed]
    api = sorted(set(API_VERSIONS) & set(request["api"]))
    if not api:
        add("pme.api_incompatible", f"PME {list(API_VERSIONS)}, Anwendung {request['api']}")
    if profile is None:
        add("profile.unknown", request.get("profile") or "")
        absent = needed + wished
    else:
        expression = profile["consumers"].get(consumer["id"])
        if expression is None:
            add("profile.incompatible", f"{profile['id']} kennt {consumer['id']} nicht")
        elif not in_range(consumer["version"], expression):
            add("consumer.version_incompatible", f"{consumer['version']} passt nicht zu {expression}")
        for name, versions in request["dataContracts"].items():
            if not set(versions) & set(profile["dataContracts"].get(name, [])):
                add("contract.data_incompatible", f"{name} {versions}")
        reasons.extend(check_profile(profile, suite))
        for module in missing:
            add("module.missing", module)
        for module in damaged:
            add("module.damaged", module)
        granted = list(profile["features"])
        absent = [f for f in needed + wished if f not in granted]
        for feature in absent:
            add("feature.required_missing" if feature in needed else "feature.missing", feature)
    blocked = [r for r in reasons if codes[r["code"]]["fallback"]]
    status = "fallback" if blocked else "degraded" if reasons else "ready"
    return {
        "schema": HANDSHAKE_SCHEMA, "status": status, "reasons": reasons, "api": api[-1] if api else None,
        "profile": None if profile is None else {k: profile[k] for k in ("id", "revision", "digest", "status", "channel", "title", "suite", "tree")},
        "modules": [] if profile is None else [{"id": m["id"], "version": m["version"], "digest": m["digest"], "enabled": m["enabled"]} for m in profile["modules"]],
        "features": {
            "granted": granted if status != "fallback" else [],
            "experimental": [f for f in granted if features.get(f, {}).get("state") == "experimental"] if status != "fallback" else [],
            "missing": absent,
        },
        "dataContracts": {} if profile is None else profile["dataContracts"],
        "rendering": {} if profile is None else profile["rendering"], "views": {} if profile is None else profile["views"], "budgets": {} if profile is None else profile["budgets"],
        "fallback": {"required": bool(blocked), "reason": blocked[0]["code"] if blocked else None, "detail": blocked[0]["detail"] if blocked else None},
    }
