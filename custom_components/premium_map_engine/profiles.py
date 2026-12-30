"""Profilverwaltung: unveränderliche Revisionen, Aktivierung, Rückfall, Zuordnung zu Anwendungen.

Der gesamte Zustand ist ein JSON-Objekt. Jede Änderung arbeitet auf einer Kopie und gilt erst, wenn sie gespeichert ist
(siehe runtime.async_change). Kein Dateizugriff, kein Home Assistant.
"""

from __future__ import annotations

import copy
from typing import Any

from .contract import (
    PROFILE_ID, ContractError, build_profile, check_profile, compare_profiles, profile_digest,
)
from .pool import VersionPool

STATE_SCHEMA = 1
POLICIES = ("manual", "notify", "auto")  # auto nur für nicht abgenommene DEV- und EXPERIMENTAL-Profile
MAX_REVISIONS = 60
MAX_HISTORY = 100  # 0.11.8: genug für den Erinnerungsschatz (zehn Stände) neben Revisionen, Abnahmen und Rückfällen
ACCEPT_PHRASE = "ABGENOMMEN"
EDITABLE = ("title", "suite", "features", "rendering", "views", "budgets", "consumers", "dataContracts", "resources", "modulesOff", "note", "channel")


def empty_state() -> dict[str, Any]:
    return {"schema": STATE_SCHEMA, "profiles": {}, "assignments": {}, "references": {}, "seeds": {}, "import": None}


class ProfileManager:
    """Regeln auf dem Zustand. `state` gehört immer genau einer Transaktion."""

    def __init__(self, state: dict[str, Any], pool: VersionPool, features: dict[str, Any], consumers: dict[str, Any]) -> None:
        self.state, self.pool, self.features, self.known = state, pool, features, consumers

    # ---------- Lesen ----------

    def entry(self, profile_id: str) -> dict[str, Any]:
        entry = self.state["profiles"].get(profile_id)
        if entry is None:
            raise ContractError("profile.unknown", str(profile_id))
        return entry

    def revision(self, profile_id: str, revision: int | None = None) -> dict[str, Any]:
        entry = self.entry(profile_id)
        found = entry["revisions"].get(str(revision if revision is not None else entry["active"]))
        if found is None:
            raise ContractError("profile.unknown", f"{profile_id} r{revision}")
        return found

    def problems(self, profile: dict[str, Any]) -> list[dict[str, str]]:
        """Verträglichkeit und Verfügbarkeit einer Revision."""
        out = check_profile(profile, self.pool.suite(profile["suite"]))
        if not any(p["code"] == "module.missing" for p in out):
            missing, damaged = self.pool.problems(profile["suite"])
            out += [{"code": "module.missing", "detail": m} for m in missing] + [{"code": "module.damaged", "detail": m} for m in damaged]
        return out

    def resolve(self, consumer: str, instance: str, requested: str | None) -> str | None:
        """Welches Profil gilt: Zuordnung der Instanz, Zuordnung der Anwendung, Wunsch der Anwendung, Vorgabe."""
        rule = self.state["assignments"].get(consumer, {})
        return rule.get("instances", {}).get(instance) or rule.get("profile") or requested or self.known.get(consumer, {}).get("default")

    def suite_references(self) -> dict[str, list[str]]:
        """Alle Gründe, einen Verbund zu behalten."""
        out: dict[str, list[str]] = {}
        for profile_id, entry in self.state["profiles"].items():
            for number, profile in entry["revisions"].items():
                revision = int(number)
                kinds = [k for k, hit in (("aktiv", entry["active"] == revision), ("Rückfall", entry["fallback"] == revision), ("abgenommen", profile["status"] == "ACCEPTED")) if hit] or ["gespeichert"]
                out.setdefault(profile["suite"], []).append(f"{profile_id} r{revision} ({', '.join(kinds)})")
        for suite, reason in self.state["references"].items():
            out.setdefault(suite, []).append(f"Referenzstand: {reason}")
        return out

    def summary(self, profile_id: str) -> dict[str, Any]:
        entry = self.entry(profile_id)
        active = self.revision(profile_id)
        newest = max(map(int, entry["revisions"]))
        return {
            "id": profile_id, "title": active["title"], "family": active["family"], "channel": active["channel"], "status": active["status"],
            "active": entry["active"], "fallback": entry["fallback"], "newest": newest, "updateAvailable": newest > entry["active"] and newest != entry["fallback"], "policy": entry["policy"],
            "suite": active["suite"], "revisions": len(entry["revisions"]), "problems": self.problems(active),
            "consumers": sorted(c for c, rule in self.state["assignments"].items() if rule.get("profile") == profile_id or profile_id in rule.get("instances", {}).values()),
        }

    def detail(self, profile_id: str) -> dict[str, Any]:
        entry = self.entry(profile_id)
        return {**self.summary(profile_id), "history": entry["history"], "manifests": [
            {**profile, "intact": profile_digest(profile) == profile["digest"], "problems": self.problems(profile)}
            for _, profile in sorted(entry["revisions"].items(), key=lambda i: -int(i[0]))
        ]}

    def compare(self, a: tuple[str, int], b: tuple[str, int]) -> dict[str, Any]:
        return compare_profiles(self.revision(*a), self.revision(*b))

    # ---------- Ändern ----------

    @staticmethod
    def log(entry: dict[str, Any], at: str, action: str, **facts: Any) -> None:
        entry["history"] = [{"at": at, "action": action, **facts}, *entry["history"]][:MAX_HISTORY]

    def _add(self, draft: dict[str, Any], at: str, *, action: str) -> dict[str, Any]:
        suite = self.pool.suite(draft["suite"])
        if suite is None:
            raise ContractError("module.missing", f"Verbund {draft['suite']}")
        entry = self.state["profiles"].get(draft["id"])
        number = max(map(int, entry["revisions"])) + 1 if entry else 1
        if entry and len(entry["revisions"]) >= MAX_REVISIONS:
            raise ContractError("budget.exceeded", f"{MAX_REVISIONS} Revisionen je Profil; ältere zuerst löschen")
        profile = build_profile(draft, suite, revision=number, created=at, features=self.features)
        if entry is None:
            entry = self.state["profiles"][draft["id"]] = {"active": number, "fallback": None, "policy": "manual", "revisions": {}, "history": []}
        entry["revisions"][str(number)] = profile
        self.log(entry, at, action, revision=number)
        return profile

    def draft_of(self, profile: dict[str, Any]) -> dict[str, Any]:
        return {
            **{k: copy.deepcopy(profile[k]) for k in ("id", "family", "channel", "title", "suite", "features", "rendering", "views", "budgets", "consumers", "dataContracts", "resources", "api")},
            "modulesOff": [m["id"] for m in profile["modules"] if not m["enabled"]],
        }

    def seed(self, drafts: list[dict[str, Any]], at: str) -> list[str]:
        """Mitgelieferte Profile anlegen oder als NEUE Revision bereitstellen. Aktiv bleibt, was aktiv ist."""
        offered = []
        for draft in drafts:
            suite = self.pool.suite(draft["suite"])
            if suite is None:
                continue
            fresh = {**draft, "status": "DEV" if draft.get("status") == "ACCEPTED" else draft.get("status", "DEV"), "note": f"Mitgeliefert mit {suite['title']}"}
            mark = profile_digest(build_profile(fresh, suite, revision=1, created=at, features=self.features))
            if self.state["seeds"].get(draft["id"]) == mark:
                continue
            known = self.state["profiles"].get(draft["id"])
            if known is None and draft["id"] in self.state["seeds"]:
                continue  # vom Benutzer gelöscht; nicht ungefragt wieder anlegen
            if known is None or mark not in {p["digest"] for p in known["revisions"].values()}:
                profile = self._add({**fresh, "parent": None}, at, action="mitgeliefert")
                offered.append(f"{draft['id']} r{profile['revision']}")
            self.state["seeds"][draft["id"]] = mark
        return offered

    def duplicate(self, profile_id: str, new_id: str, title: str | None, at: str, revision: int | None = None) -> dict[str, Any]:
        source = self.revision(profile_id, revision)
        if not PROFILE_ID.match(new_id or "") or new_id in self.state["profiles"]:
            raise ContractError("pme.request_invalid", "Kennung ungültig oder bereits vergeben")
        return self._add({**self.draft_of(source), "id": new_id, "title": title or f"{source['title']} (Kopie)", "channel": "dev" if source["channel"] == "stable" else source["channel"], "status": "DEV", "parent": {"id": profile_id, "revision": source["revision"], "digest": source["digest"]}}, at, action="dupliziert")

    def create_revision(self, profile_id: str, changes: dict[str, Any], at: str, base: int | None = None) -> dict[str, Any]:
        source = self.revision(profile_id, base)
        unknown = set(changes) - set(EDITABLE)
        if unknown:
            raise ContractError("pme.request_invalid", f"Nicht änderbar: {', '.join(sorted(unknown))}")
        draft = {**self.draft_of(source), **changes, "id": profile_id, "status": "DEV", "parent": {"id": profile_id, "revision": source["revision"], "digest": source["digest"]}}
        suite = self.pool.suite(draft["suite"])
        if suite is None:
            raise ContractError("module.missing", f"Verbund {draft['suite']}")
        built = build_profile(draft, suite, revision=1, created=at, features=self.features)
        if built["digest"] == source["digest"]:
            raise ContractError("pme.request_invalid", "Keine Änderung gegenüber der Ausgangsrevision")
        return self._add(draft, at, action="Revision erzeugt")

    def activate(self, profile_id: str, revision: int, at: str, *, action: str = "aktiviert") -> dict[str, Any]:
        """Umschalten. Vorher müssen alle Module vorhanden und geprüft sein; die bisherige Revision wird Rückfall."""
        entry, profile = self.entry(profile_id), self.revision(profile_id, revision)
        problems = self.problems(profile)
        if problems:
            raise ContractError(problems[0]["code"], problems[0]["detail"])
        before = entry["active"]
        if before != revision:
            if not self.problems(self.revision(profile_id, before)):
                entry["fallback"] = before
            entry["active"] = revision
        self.log(entry, at, action, revision=revision, previous=before)
        return profile

    def rollback(self, profile_id: str, at: str) -> dict[str, Any]:
        entry = self.entry(profile_id)
        if entry["fallback"] is None or entry["fallback"] == entry["active"]:
            raise ContractError("pme.request_invalid", "Keine Rückfallrevision festgelegt")
        return self.activate(profile_id, entry["fallback"], at, action="zurückgerollt")

    def set_fallback(self, profile_id: str, revision: int | None, at: str) -> None:
        entry = self.entry(profile_id)
        if revision is not None and self.problems(self.revision(profile_id, revision)):
            raise ContractError("module.missing", "Rückfallrevision ist nicht lauffähig")
        entry["fallback"] = revision
        self.log(entry, at, "Rückfall festgelegt", revision=revision)

    def set_policy(self, profile_id: str, policy: str, at: str) -> None:
        entry = self.entry(profile_id)
        active = self.revision(profile_id)
        if policy not in POLICIES:
            raise ContractError("pme.request_invalid", "Updatepolitik")
        if policy == "auto" and (active["channel"] == "stable" or active["status"] == "ACCEPTED"):
            raise ContractError("pme.request_invalid", "Stabile und abgenommene Profile werden nie automatisch aktualisiert")
        entry["policy"] = policy
        self.log(entry, at, f"Updatepolitik {policy}")

    def accept(self, profile_id: str, revision: int, phrase: str, by: str, at: str) -> dict[str, Any]:
        """Abnahme durch den Betreiber. Der Inhalt bleibt unverändert, danach ist die Revision geschützt."""
        if phrase != ACCEPT_PHRASE:
            raise ContractError("pme.request_invalid", f"Zur Bestätigung „{ACCEPT_PHRASE}“ eingeben")
        profile = self.revision(profile_id, revision)
        if self.problems(profile):
            raise ContractError(self.problems(profile)[0]["code"], "Nur vollständige Revisionen lassen sich abnehmen")
        profile["status"], profile["accepted"] = "ACCEPTED", {"at": at, "by": by[:60]}
        entry = self.entry(profile_id)
        if entry["policy"] == "auto":
            entry["policy"] = "manual"
        self.log(entry, at, "abgenommen", revision=revision)
        return profile

    def delete_revision(self, profile_id: str, revision: int, at: str) -> None:
        entry, profile = self.entry(profile_id), self.revision(profile_id, revision)
        if profile["status"] == "ACCEPTED" or revision in (entry["active"], entry["fallback"]):
            raise ContractError("pme.request_invalid", "Aktive, abgenommene und Rückfallrevisionen sind geschützt")
        del entry["revisions"][str(revision)]
        self.log(entry, at, "Revision gelöscht", revision=revision)

    def delete_profile(self, profile_id: str) -> None:
        entry = self.entry(profile_id)
        if any(p["status"] == "ACCEPTED" for p in entry["revisions"].values()):
            raise ContractError("pme.request_invalid", "Profil enthält abgenommene Revisionen")
        if self.summary(profile_id)["consumers"]:
            raise ContractError("pme.request_invalid", "Profil ist noch Anwendungen zugeordnet")
        del self.state["profiles"][profile_id]

    def assign(self, consumer: str, profile_id: str | None, instance: str | None = None) -> None:
        """Anwendung oder einzelne Instanz einem Profil zuordnen; None hebt die Zuordnung auf."""
        if profile_id is not None and consumer not in self.revision(profile_id)["consumers"]:
            raise ContractError("profile.incompatible", f"{profile_id} ist für {consumer} nicht vorgesehen")
        rule = self.state["assignments"].setdefault(consumer, {"profile": None, "instances": {}})
        if instance is None:
            rule["profile"] = profile_id
        elif profile_id is None:
            rule["instances"].pop(instance, None)
        else:
            if len(rule["instances"]) >= 50 and instance not in rule["instances"]:
                raise ContractError("budget.exceeded", "Höchstens 50 einzelne Instanzen je Anwendung")
            rule["instances"][instance] = profile_id
        if not rule["profile"] and not rule["instances"]:
            del self.state["assignments"][consumer]

    def apply_policies(self, at: str) -> list[str]:
        """Nur Profile mit ausdrücklich gewählter automatischer Aktualisierung umschalten."""
        done = []
        for profile_id, entry in self.state["profiles"].items():
            newest = max(map(int, entry["revisions"]))
            if entry["policy"] == "auto" and newest > entry["active"] and not self.problems(self.revision(profile_id, newest)):
                self.activate(profile_id, newest, at, action="automatisch aktualisiert")
                done.append(f"{profile_id} r{newest}")
        return done

    def protect(self, suite: str, reason: str | None) -> None:
        """Verbund als freigegebenen Referenzstand schützen oder Schutz aufheben."""
        if reason is None:
            self.state["references"].pop(suite, None)
        elif suite not in self.pool.suites:
            raise ContractError("module.missing", f"Verbund {suite}")
        else:
            self.state["references"][suite] = reason[:120]


def migrate_state(state: dict[str, Any] | None) -> dict[str, Any]:
    """Gespeicherten Zustand auf den aktuellen Aufbau bringen; Unbekanntes nie stillschweigend verwerfen."""
    if not state:
        return empty_state()
    if state.get("schema") != STATE_SCHEMA:
        raise ContractError("storage.write_failed", f"Unbekannter Aufbau des Zustands: {state.get('schema')}")
    return {**empty_state(), **state}
