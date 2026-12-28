"""Diagnosevertrag der Module (`pme.diagnosis_contract.v1`): Meldungen der Anbieter prüfen und in Prüfpunkte übersetzen.

Bekannte Anbieter stehen in contracts/diagnosis.json. Unbekannte, spätere Anbieter kommen mit derselben Form durch,
erscheinen unter ihrer Kennung und brauchen weder hier noch in Export2Git eine Änderung.
"""

from __future__ import annotations

import math
import re
from typing import Any

IDENT = re.compile(r"[a-z][a-z0-9_-]{0,31}(\.[a-z][a-z0-9_-]{0,31}){0,2}")
KEY = re.compile(r"[a-z][a-z0-9_]{0,31}")
WORD = re.compile(r"[a-z0-9][a-z0-9_-]{0,31}")
TEXT = re.compile(r"\d{1,4}(\.\d{1,4}){1,2}(-[a-z0-9.]{1,12})?|[A-Za-z][A-Za-z ]{1,30}( \d{1,4})?")
STATUSES = ("pass", "warn", "fail", "not_checkable", "not_required", "inactive")


def _value(value: Any) -> Any:
    """Zahl, Schalter, Wort, Name mit Version oder Wortliste. Alles andere gilt als nicht verfügbar."""
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return (round(value, 2) if isinstance(value, float) else value) if math.isfinite(value) and abs(value) < 1e12 else None
    if isinstance(value, str):
        return value if WORD.fullmatch(value) or TEXT.fullmatch(value) else None
    if isinstance(value, list):
        return [v for v in value[:24] if isinstance(v, str) and WORD.fullmatch(v)]
    return None


def clean(reports: Any, contract: dict[str, Any], codes: dict[str, Any]) -> list[dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    categories = {c["id"] for c in contract["categories"]}
    limits = contract["limits"]
    for item in reports[: limits["providers"]] if isinstance(reports, list) else []:
        if not isinstance(item, dict) or not isinstance(item.get("id"), str) or not IDENT.fullmatch(item["id"]):
            continue
        known = contract["providers"].get(item["id"])
        category = known["category"] if known else item.get("category")
        if category not in categories:
            continue
        values = item.get("values") if isinstance(item.get("values"), dict) else {}
        module = known["module"] if known else item.get("module")
        out[item["id"]] = {
            "id": item["id"], "category": category, "module": module if isinstance(module, str) and WORD.fullmatch(module) else None,
            "status": item["status"] if item.get("status") in STATUSES else "not_checkable", "code": item["code"] if item.get("code") in codes else None,
            "values": {k: _value(v) for k, v in list(values.items())[: limits["values"]] if isinstance(k, str) and KEY.fullmatch(k)}, "known": bool(known),
        }
    return list(out.values())


def words(report: dict[str, Any], contract: dict[str, Any]) -> dict[str, str]:
    """Messwerte lesbar, mit Einheit. Fehlendes heißt „nicht verfügbar“."""
    spec = contract["providers"].get(report["id"], {}).get("values", {})
    out = {}
    for key in [*spec, *(k for k in report["values"] if k not in spec)]:
        rule, value = spec.get(key, {}), report["values"].get(key)
        if value is None:
            text = "nicht verfügbar"
        elif isinstance(value, bool):
            text = "ja" if value else "nein"
        elif isinstance(value, list):
            text = ", ".join(value) or "keine"
        elif isinstance(value, (int, float)):
            text = f"{value:.{rule.get('digits', 0 if rule or float(value).is_integer() else 2)}f} {rule.get('unit', '')}".strip()
        else:
            text = value
        out[rule.get("title", key)] = text
    return out
