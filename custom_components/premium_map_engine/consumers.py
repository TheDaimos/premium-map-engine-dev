"""Consumer Registry: laufende Sitzungen der Anwendungen.

Sitzungen leben nur im Speicher. Ein geschlossenes Browserfenster hinterlässt keine Konfiguration.
Ob eine Anwendung installiert oder eingerichtet ist, wird aus Home Assistant gelesen, nicht aus Sitzungen.
"""

from __future__ import annotations

import math
import re
from collections import deque
from collections.abc import Callable
from typing import Any

from .contract import ContractError
from .module_reports import clean as clean_modules

PHASES = ("handshake", "loading", "starting", "running", "paused", "fallback", "failed", "closed")
MAX_SESSIONS = 96
MAX_CODES = 24
HIDDEN_FACTOR = 8  # verborgene Fenster melden sich seltener, Browser bremsen ihre Zeitgeber
KEEP_CLOSED = 600

_NUMBERS = {
    "fps": (0, 1000), "frameMs": (0, 60_000), "frameMsP95": (0, 60_000), "gpuMs": (0, 60_000), "loadMs": (0, 600_000), "readyMs": (0, 600_000),
    "graphicsMemoryMB": (0, 65_536), "contextLosses": (0, 10_000), "contextRestores": (0, 10_000), "maps": (0, 64), "pixelRatio": (0, 16), "width": (0, 32_768), "height": (0, 32_768),
    "errors": (0, 1_000_000), "tileErrors": (0, 1_000_000), "idleSeconds": (0, 31_536_000),
}
_TEXTS = {"browser": 60, "platform": 60, "renderer": 120, "quality": 20, "view": 20, "webgl": 20, "worker": 20, "lifecycle": 20}
_FLAGS = ("visible", "webgl2", "workers", "softwareRenderer", "fallback2d")
_NAMES = {"browser": re.compile(r"^[A-Za-z][A-Za-z ]{1,30}( \d{1,4})?$"), "platform": re.compile(r"^[A-Za-z][A-Za-z ]{1,19}$"), "quality": re.compile(r"^[a-z]{2,12}$"), "view": re.compile(r"^[a-z0-9]{2,16}$")}
_LAYER = re.compile(r"^[a-z][a-z-]{1,23}$")
_SAFE = re.compile(r"[^\w .,:;()/+\-äöüÄÖÜß®™@]")


def clean_metrics(value: Any) -> dict[str, Any]:
    """Nur bekannte Messwerte in plausiblen Grenzen. Nicht Messbares bleibt weg und gilt als „nicht verfügbar“."""
    out: dict[str, Any] = {}
    if not isinstance(value, dict):
        return out
    for key, (low, high) in _NUMBERS.items():
        number = value.get(key)
        if isinstance(number, (int, float)) and not isinstance(number, bool) and math.isfinite(number) and low <= number <= high:
            out[key] = round(float(number), 2) if isinstance(number, float) else number
    for key, limit in _TEXTS.items():
        if isinstance(value.get(key), str) and value[key] and (key not in _NAMES or _NAMES[key].match(value[key])):
            out[key] = _SAFE.sub("", value[key])[:limit]
    if isinstance(value.get("layers"), list):
        out["layers"] = sorted({n for n in value["layers"][:48] if isinstance(n, str) and _LAYER.match(n)})[:24]
    for key in _FLAGS:
        if isinstance(value.get(key), bool):
            out[key] = value[key]
    return out


class ConsumerRegistry:
    """Verwaltet Sitzungen. `now` liefert Sekunden, `stamp` einen lesbaren Zeitpunkt."""

    def __init__(self, codes: dict[str, Any], now: Callable[[], float], stamp: Callable[[], str], timeout: int = 90) -> None:
        self.codes, self.now, self.stamp, self.timeout = codes, now, stamp, timeout
        self.sessions: dict[str, dict[str, Any]] = {}
        self.events: deque[dict[str, Any]] = deque(maxlen=200)
        self.contract: dict[str, Any] = {}  # Diagnosevertrag der Module

    def note(self, kind: str, session: dict[str, Any] | None = None, **facts: Any) -> None:
        self.events.appendleft({"at": self.stamp(), "kind": kind, **({"consumer": session["consumer"], "session": session["session"][:8]} if session else {}), **facts})

    def open(self, request: dict[str, Any], answer: dict[str, Any]) -> dict[str, Any]:
        self.sweep()
        key = request["instance"]["session"]
        if key not in self.sessions and len(self.sessions) >= MAX_SESSIONS:
            closed = [k for k, s in sorted(self.sessions.items(), key=lambda i: i[1]["seen"]) if s["state"] != "active"]
            if not closed:
                raise ContractError("budget.exceeded", f"Mehr als {MAX_SESSIONS} gleichzeitige Sitzungen")
            del self.sessions[closed[0]]
        before = self.sessions.get(key)
        session = self.sessions[key] = {
            "session": key, "consumer": request["consumer"]["id"], "version": request["consumer"]["version"], "instance": request["instance"]["id"], "kind": request["instance"]["kind"],
            "client": request["client"], "state": "active", "connected": True, "visible": True, "phase": "fallback" if answer["status"] == "fallback" else "handshake",
            "opened": before["opened"] if before else self.stamp(), "seen": self.now(), "lastContact": self.stamp(), "handshakes": (before["handshakes"] if before else 0) + 1,
            "requested": {"profile": request["profile"], "required": request["required"], "optional": request["optional"], "api": request["api"], "dataContracts": request["dataContracts"]},
            "status": answer["status"], "reasons": answer["reasons"], "assigned": answer["profile"], "loaded": None, "features": answer["features"], "metrics": {}, "codes": [], "modules": [], "maps": 0,
        }
        self.note("handshake", session, status=answer["status"], profile=(answer["profile"] or {}).get("id"))
        return session

    def get(self, key: str) -> dict[str, Any]:
        session = self.sessions.get(key)
        if session is None or session["state"] == "closed":
            raise ContractError("pme.request_invalid", "session_unknown")
        return session

    def beat(self, key: str, *, visible: bool = True) -> dict[str, Any]:
        session = self.get(key)
        session.update(seen=self.now(), lastContact=self.stamp(), visible=visible, state="active", connected=True)
        return session

    def report(self, key: str, message: dict[str, Any]) -> dict[str, Any]:
        """Meldung eines Fensters: Phase, geladenes Profil, Befunde, Messwerte. Unbekanntes wird verworfen."""
        session = self.beat(key, visible=message.get("visible", True) is not False)
        phase = message.get("phase")
        if phase in PHASES and phase != "closed":
            session["phase"] = phase
        loaded = message.get("loaded")
        if isinstance(loaded, dict) and isinstance(loaded.get("tree"), str):
            session["loaded"] = {"profile": str(loaded.get("profile"))[:32], "revision": loaded.get("revision") if isinstance(loaded.get("revision"), int) else None, "tree": loaded["tree"][:32], "engine": str(loaded.get("engine") or "")[:40]}
        session["metrics"] = {**session["metrics"], **clean_metrics(message.get("metrics"))}
        session["maps"] = int(session["metrics"].get("maps", session["maps"]) or 0)
        if self.contract and isinstance(message.get("modules"), list):
            session["modules"] = clean_modules(message["modules"], self.contract, self.codes)
        if isinstance(message.get("codes"), list):
            seen, codes = set(), []
            for item in message["codes"][:MAX_CODES]:
                code = item.get("code") if isinstance(item, dict) else None
                if code in self.codes and code not in seen:
                    seen.add(code)
                    codes.append({"code": code, "detail": _SAFE.sub("", str(item.get("detail") or ""))[:120]})
            fresh = seen - {c["code"] for c in session["codes"]}
            session["codes"] = codes
            for code in sorted(fresh):
                self.note("Befund", session, code=code)
        return session

    def close(self, key: str, *, lost: bool = False) -> None:
        """Abmeldung oder getrennte Verbindung."""
        session = self.sessions.get(key)
        if session is None or session["state"] == "closed":
            return
        if lost:
            session["connected"] = False
            return
        session.update(state="closed", phase="closed", seen=self.now(), connected=False, maps=0)
        self.note("abgemeldet", session)

    def sweep(self) -> list[str]:
        """Verwaiste Fenster erkennen und alte Einträge vergessen."""
        now, lost = self.now(), []
        for key, session in list(self.sessions.items()):
            age = now - session["seen"]
            limit = self.timeout * (HIDDEN_FACTOR if session["connected"] and not session["visible"] else 1)
            if session["state"] == "active" and age > limit:
                session.update(state="lost", maps=0)
                lost.append(key)
                self.note("verstummt", session, code="consumer.heartbeat_lost")
            elif session["state"] != "active" and age > KEEP_CLOSED + limit:
                del self.sessions[key]
        return lost

    def active(self) -> list[dict[str, Any]]:
        return [s for s in self.sessions.values() if s["state"] == "active"]

    def view(self) -> list[dict[str, Any]]:
        now = self.now()
        return [{**{k: v for k, v in s.items() if k != "seen"}, "ageSeconds": round(now - s["seen"])} for s in sorted(self.sessions.values(), key=lambda s: s["seen"], reverse=True)]
