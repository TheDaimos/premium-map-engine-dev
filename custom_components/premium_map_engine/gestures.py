"""Gestenmessungen aus dem Browser prüfen und begrenzt im Speicher halten.

Eine Messung enthält nur Zahlen, Schalter und feste Wörter. Positionen sind Promille der Kartenfläche, nie Koordinaten.
"""

from __future__ import annotations

import math
import re
from collections.abc import Callable
from datetime import datetime
from typing import Any

from .contract import ContractError

SCHEMA = "pme.gestures.v1"
MAX_EVENTS = 4200
MAX_KEPT = 4
KEEP_SECONDS = 7200
EVENTS = frozenset((
    "pointerdown", "pointermove", "pointerup", "pointercancel", "gotpointercapture", "lostpointercapture", "touchstart", "touchmove", "touchend", "touchcancel", "mousedown", "mouseup", "wheel", "dblclick",
    "dragstart", "dragend", "zoomstart", "zoomend", "rotatestart", "rotateend", "pitchstart", "pitchend", "movestart", "moveend", "handlers", "blur", "focus", "hidden", "visible", "pagehide", "pageshow", "resize",
    "contradiction", "mark", "recovery", "start", "stop",
))
_FIELDS = frozenset(("id", "p", "pt", "n", "c", "ids", "ch", "x", "y", "live", "cam", "d", "h", "code", "label", "ok", "k", "byhand", "on", "b", "w", "f", "ms", "seq"))
_WORD = re.compile(r"[a-z][a-z0-9_.]{0,39}")
_ID = re.compile(r"[0-9a-f-]{16,36}")
_VERSION = re.compile(r"\d{1,4}\.\d{1,4}\.\d{1,4}(-[a-z0-9.]{1,12})?")
_NAME = re.compile(r"[A-Za-z][A-Za-z ]{1,30}( \d{1,4})?")


def _bad(what: str) -> ContractError:
    return ContractError("pme.request_invalid", f"Messung: {what}")


def _number(value: Any, what: str) -> int | float:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or abs(value) > 1e10:
        raise _bad(what)
    return round(value, 2) if isinstance(value, float) else value


def _plain(value: Any, what: str, depth: int = 0) -> Any:
    """Zahl, Schalter, festes Wort oder kurze Liste davon."""
    if value is None or isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return _number(value, what)
    if isinstance(value, str) and _WORD.fullmatch(value):
        return value
    if isinstance(value, list) and len(value) <= 16 and depth < 2:
        return [_plain(v, what, depth + 1) for v in value]
    raise _bad(what)


def _table(value: Any, what: str) -> dict[str, Any]:
    if not isinstance(value, dict) or len(value) > 40:
        raise _bad(what)
    out = {}
    for key, item in value.items():
        if not isinstance(key, str) or not re.fullmatch(r"[A-Za-z][A-Za-z0-9_.]{0,39}", key):
            raise _bad(what)
        out[key] = _table(item, what) if isinstance(item, dict) else _plain(item, what)
    return out


def clean(value: Any) -> dict[str, Any]:
    """Messung streng nach Vertrag; Unbekanntes lehnt sie ab, statt es weiterzureichen."""
    if not isinstance(value, dict) or value.get("schema") != SCHEMA or not isinstance(value.get("id"), str) or not _ID.fullmatch(value["id"]):
        raise _bad("Schema")
    try:
        started = datetime.fromisoformat(str(value.get("startedAt")).replace("Z", "+00:00"))
    except ValueError:
        raise _bad("startedAt") from None
    if started.tzinfo is None:
        raise _bad("startedAt")
    events, last = [], 0
    raw = value.get("events")
    if not isinstance(raw, list) or len(raw) > MAX_EVENTS:
        raise _bad("events")
    for item in raw:
        if not isinstance(item, list) or len(item) not in (2, 3) or item[1] not in EVENTS:
            raise _bad("Ereignis")
        at = _number(item[0], "Zeit")
        if at < last:
            raise _bad("Reihenfolge")
        last = at
        facts = item[2] if len(item) == 3 else {}
        if not isinstance(facts, dict) or not _FIELDS.issuperset(facts):
            raise _bad("Ereignisdaten")
        events.append([at, item[1], {k: _plain(v, k) for k, v in facts.items()}])
    device = value.get("device") if isinstance(value.get("device"), dict) else {}
    text = lambda key, pattern: device[key] if isinstance(device.get(key), str) and pattern.fullmatch(device[key]) else None
    return {
        "schema": SCHEMA, "id": value["id"], "startedAt": started.isoformat().replace("+00:00", "Z"), "durationMs": _number(value.get("durationMs"), "durationMs"),
        "versions": {k: v if isinstance(v := (value.get("versions") or {}).get(k), str) and _VERSION.fullmatch(v) else None for k in ("client", "engine", "maplibre")},
        "simulated": value.get("simulated") is True,
        "device": {"browser": text("browser", _NAME), "platform": text("platform", _NAME), "embed": text("embed", _WORD), **{k: _number(device[k], k) for k in ("touchPoints", "pixelRatio", "width", "height") if isinstance(device.get(k), (int, float))}},
        "ring": _table(value.get("ring"), "ring"), "summary": _table(value.get("summary"), "summary"), "events": events,
        "positions": "Promille der Kartenfläche, keine Koordinaten",
    }


class Measurements:
    """Höchstens vier Messungen, zwei Stunden, nur im Arbeitsspeicher."""

    def __init__(self, now: Callable[[], float], stamp: Callable[[], str]) -> None:
        self.now, self.stamp = now, stamp
        self.items: dict[str, dict[str, Any]] = {}
        self.armed: dict[str, float] = {}  # Anwendung → bis wann ihre nächste Karte die Messung anbietet

    def add(self, report: dict[str, Any], consumer: str) -> dict[str, Any]:
        self.sweep()
        before = self.items.pop(report["id"], {})
        while len(self.items) >= MAX_KEPT:
            del self.items[next(iter(self.items))]
        self.items[report["id"]] = {"report": report, "consumer": consumer, "at": self.stamp(), "until": self.now() + KEEP_SECONDS, "archived": before.get("archived")}
        return self.view()[-1]

    def get(self, key: str) -> dict[str, Any]:
        self.sweep()
        if key not in self.items:
            raise ContractError("pme.request_invalid", "Messung nicht mehr vorhanden")
        return self.items[key]

    def drop(self, key: str) -> None:
        self.items.pop(key, None)

    def arm(self, consumer: str, on: bool, seconds: int = 1800) -> None:
        if on:
            self.armed[consumer] = self.now() + seconds
        else:
            self.armed.pop(consumer, None)

    def wanted(self, consumer: str) -> bool:
        return self.armed.get(consumer, 0) > self.now()

    def sweep(self) -> None:
        now = self.now()
        self.items = {k: v for k, v in self.items.items() if v["until"] > now}
        self.armed = {k: v for k, v in self.armed.items() if v > now}

    def view(self) -> list[dict[str, Any]]:
        out = []
        for key, item in self.items.items():
            r = item["report"]
            out.append({"id": key, "consumer": item["consumer"], "at": item["at"], "startedAt": r["startedAt"], "durationMs": r["durationMs"], "device": r["device"], "versions": r["versions"], "simulated": r["simulated"], "events": len(r["events"]), "ring": r["ring"], "summary": r["summary"], "archived": item["archived"]})
        return out
