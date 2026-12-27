"""Versionspool: unveränderliche Module, nach Inhalt abgelegt und nur einmal gespeichert.

Aufbau unter <config>/premium_map_engine/pool:
  objects/ab/<sha256>          Inhalte, jeder genau einmal
  modules/<id>@<version>.json  Modulmanifest mit Dateiliste und Prüfsummen
  suites/<id>.json             geprüfter Verbund; wird als LETZTES geschrieben und macht einen Import gültig
  .staging/                    unfertige Importe, beim Start gelöscht
Alle Methoden blockieren und laufen im Executor. Kein Wissen über Home Assistant.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import threading
import uuid
import zipfile
from collections.abc import Callable
from pathlib import Path, PurePosixPath
from typing import Any

from .contract import ContractError, digest, tree_digest

_NAME = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.@+\-]{0,95}$")
_SHA = re.compile(r"^[0-9a-f]{64}$")
MAX_OBJECT = 32 * 1024 * 1024
MAX_BUNDLE = 256 * 1024 * 1024


def _write(path: Path, data: bytes) -> None:
    """Datei vollständig oder gar nicht: schreiben, sichern, umbenennen."""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(f".{path.name}.{uuid.uuid4().hex[:8]}")
    try:
        with temporary.open("wb") as handle:
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)


def _file_digest(path: Path) -> str:
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def safe_path(name: str) -> bool:
    """Nur relative Pfade ohne Rücksprung."""
    parts = PurePosixPath(name).parts
    return bool(parts) and not name.startswith("/") and "\\" not in name and "\0" not in name and all(p not in ("..", ".") for p in parts)


class VersionPool:
    """Bestand aller Modul- und Verbundversionen."""

    def __init__(self, root: Path) -> None:
        self.root = root
        self.modules: dict[str, dict[str, Any]] = {}
        self.suites: dict[str, dict[str, Any]] = {}
        self.trees: dict[str, dict[str, dict[str, Any]]] = {}
        self.damaged: dict[str, list[str]] = {}
        self.missing: dict[str, list[str]] = {}
        self.unreadable: list[str] = []
        self.checked_at: str | None = None
        self._lock = threading.RLock()

    # ---------- Laden ----------

    def object_path(self, sha: str) -> Path:
        return self.root / "objects" / sha[:2] / sha

    def open(self) -> None:
        """Bestand einlesen und Reste abgebrochener Importe entfernen."""
        with self._lock:
            for part in ("objects", "modules", "suites"):
                (self.root / part).mkdir(parents=True, exist_ok=True)
            shutil.rmtree(self.root / ".staging", ignore_errors=True)
            self.modules, self.suites, self.trees, self.unreadable = {}, {}, {}, []
            for path in sorted((self.root / "modules").glob("*.json")):
                manifest = self._read(path)
                if manifest and digest({n: f["sha256"] for n, f in manifest.get("files", {}).items()}) == manifest.get("digest"):
                    self.modules[f"{manifest['id']}@{manifest['version']}"] = manifest
                else:
                    self.unreadable.append(f"modules/{path.name}")
            for path in sorted((self.root / "suites").glob("*.json")):
                suite = self._read(path)
                if suite and tree_digest(suite.get("modules", [])) == suite.get("tree"):
                    self.suites[suite["id"]] = suite
                else:
                    self.unreadable.append(f"suites/{path.name}")
            self._index()
            self._presence()

    @staticmethod
    def _read(path: Path) -> dict[str, Any] | None:
        try:
            value = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return None
        return value if isinstance(value, dict) else None

    def _index(self) -> None:
        self.trees = {}
        for suite in self.suites.values():
            files: dict[str, dict[str, Any]] = {}
            for pin in suite["modules"]:
                files.update(self.modules.get(f"{pin['id']}@{pin['version']}", {}).get("files", {}))
            self.trees[suite["tree"]] = files

    def _presence(self) -> None:
        """Schnelle Prüfung: Dateien vorhanden und richtig groß."""
        self.missing = {}
        for suite in self.suites.values():
            for pin in suite["modules"]:
                key = f"{pin['id']}@{pin['version']}"
                manifest = self.modules.get(key)
                if manifest is None or manifest["digest"] != pin["digest"]:
                    self.missing[key] = ["Modulmanifest"]
                    continue
                gone = [n for n, f in manifest["files"].items() if not self._fits(f)]
                if gone:
                    self.missing[key] = gone

    def _fits(self, entry: dict[str, Any]) -> bool:
        try:
            return self.object_path(entry["sha256"]).stat().st_size == entry["bytes"]
        except OSError:
            return False

    # ---------- Auskunft ----------

    def suite(self, suite_id: str) -> dict[str, Any] | None:
        """Verbund samt Abhängigkeiten und Funktionen seiner Module."""
        suite = self.suites.get(suite_id)
        if suite is None:
            return None
        pins = []
        for pin in suite["modules"]:
            manifest = self.modules.get(f"{pin['id']}@{pin['version']}", {})
            pins.append({**pin, "requires": manifest.get("requires", {}), "provides": manifest.get("provides", [])})
        return {**suite, "modules": pins}

    def problems(self, suite_id: str) -> tuple[list[str], list[str]]:
        """Fehlende und beschädigte Module eines Verbunds."""
        suite = self.suites.get(suite_id)
        if suite is None:
            return [f"Verbund {suite_id}"], []
        keys = [f"{p['id']}@{p['version']}" for p in suite["modules"]]
        return [k for k in keys if k in self.missing], [k for k in keys if k in self.damaged and k not in self.missing]

    def find(self, tree: str, name: str) -> tuple[Path, dict[str, Any]] | None:
        entry = self.trees.get(tree, {}).get(name)
        return None if entry is None else (self.object_path(entry["sha256"]), entry)

    def report_damage(self, sha: str) -> None:
        """Beim Ausliefern erkannter Schaden: alle betroffenen Module vermerken."""
        for key, manifest in self.modules.items():
            names = [n for n, f in manifest["files"].items() if f["sha256"] == sha]
            if names:
                self.damaged[key] = sorted({*self.damaged.get(key, []), *names})

    # ---------- Prüfen ----------

    def verify(self, suite_ids: list[str] | None = None) -> dict[str, Any]:
        """Alle Prüfsummen neu rechnen. Ergebnis steht danach in missing und damaged."""
        with self._lock:
            self._presence()
            wanted = {f"{p['id']}@{p['version']}" for s in (suite_ids or self.suites) if s in self.suites for p in self.suites[s]["modules"]}
            seen: dict[str, bool] = {}
            checked = 0
            for key in sorted(wanted):
                manifest = self.modules.get(key)
                self.damaged.pop(key, None)
                if manifest is None:
                    continue
                bad = []
                for name, entry in manifest["files"].items():
                    sha = entry["sha256"]
                    if sha not in seen:
                        checked += 1
                        try:
                            seen[sha] = _file_digest(self.object_path(sha)) == sha
                        except OSError:
                            seen[sha] = False
                    if not seen[sha] and name not in self.missing.get(key, []):
                        bad.append(name)
                if bad:
                    self.damaged[key] = bad
            return {"objects": checked, "missing": dict(self.missing), "damaged": dict(self.damaged)}

    # ---------- Einspielen ----------

    def import_bundle(self, source: Path, expected_sha: str | None = None, *, step: Callable[[str], None] | None = None) -> dict[str, Any]:
        """Bündel prüfen und übernehmen. Bricht etwas ab, bleibt der bisherige Bestand gültig.

        Reihenfolge: alles prüfen → Inhalte → Modulmanifeste → Verbünde. Vorhandene Versionen werden nie überschrieben,
        fehlende oder beschädigte Inhalte aber ersetzt. `step` dient Tests, um an jeder Stelle abzubrechen.
        """
        step = step or (lambda _name: None)
        with self._lock:
            if source.stat().st_size > MAX_BUNDLE or (expected_sha and _file_digest(source) != expected_sha):
                raise ContractError("module.damaged", f"{source.name}: Prüfsumme des Bündels")
            staging = self.root / ".staging" / uuid.uuid4().hex
            staging.mkdir(parents=True)
            try:
                try:
                    archive = zipfile.ZipFile(source)
                except zipfile.BadZipFile as err:
                    raise ContractError("module.damaged", f"{source.name}: kein gültiges Bündel") from err
                with archive:
                    names = archive.namelist()
                    if any(not safe_path(n) for n in names) or any(i.file_size > MAX_OBJECT for i in archive.infolist()):
                        raise ContractError("module.damaged", "Unzulässiger Eintrag im Bündel")
                    pick = lambda area: {n: json.loads(archive.read(n)) for n in names if n.startswith(f"{area}/") and n.endswith(".json")}
                    modules, suites, profiles = pick("modules"), pick("suites"), pick("profiles")
                    self._check_manifests(modules, suites)
                    step("geprüft")
                    fresh: list[str] = []
                    needed = {f["sha256"]: f["bytes"] for m in modules.values() for f in m["files"].values()}
                    for sha, size in needed.items():
                        path = self.object_path(sha)
                        if path.is_file() and path.stat().st_size == size and _file_digest(path) == sha:
                            continue
                        try:
                            data = archive.read(f"objects/{sha}")
                        except (KeyError, zipfile.BadZipFile) as err:
                            raise ContractError("module.damaged", f"Inhalt {sha[:12]} fehlt oder ist unlesbar") from err
                        if len(data) != size or hashlib.sha256(data).hexdigest() != sha:
                            raise ContractError("module.damaged", f"Inhalt {sha[:12]}: Prüfsumme")
                        _write(staging / sha, data)
                        fresh.append(sha)
                    step("bereitgelegt")
                for number, sha in enumerate(fresh):
                    target = self.object_path(sha)
                    target.parent.mkdir(parents=True, exist_ok=True)
                    os.replace(staging / sha, target)
                    if number == len(fresh) // 2:
                        step("Inhalte zur Hälfte")
                step("Inhalte")
                added = {"modules": [], "suites": []}
                for manifest in modules.values():
                    key = f"{manifest['id']}@{manifest['version']}"
                    if key not in self.modules:
                        added["modules"].append(key)
                    _write(self.root / "modules" / f"{key}.json", _json(manifest))
                step("Module")
                for suite in suites.values():
                    if suite["id"] not in self.suites:
                        added["suites"].append(suite["id"])
                    _write(self.root / "suites" / f"{suite['id']}.json", _json(suite))
                step("Verbünde")
            finally:
                shutil.rmtree(self.root / ".staging", ignore_errors=True)
                damaged = self.damaged
                self.open()
                self.damaged = {k: v for k, v in damaged.items() if k in self.modules}
            for manifest in modules.values():
                self.damaged.pop(f"{manifest['id']}@{manifest['version']}", None)
            return {**added, "objects": len(fresh), "profiles": list(profiles.values())}

    def _check_manifests(self, modules: dict[str, Any], suites: dict[str, Any]) -> None:
        found = {}
        for name, manifest in modules.items():
            key = f"{manifest.get('id')}@{manifest.get('version')}"
            files = manifest.get("files", {})
            if manifest.get("schema") != "pme.module.v1" or name != f"modules/{key}.json" or not _NAME.match(key):
                raise ContractError("module.damaged", f"Modulmanifest {name}")
            if any(not safe_path(n) or not _SHA.match(f["sha256"]) for n, f in files.items()) or digest({n: f["sha256"] for n, f in files.items()}) != manifest["digest"]:
                raise ContractError("module.damaged", f"{key}: Dateiliste passt nicht zur Prüfsumme")
            known = self.modules.get(key)
            if known and known["digest"] != manifest["digest"]:
                raise ContractError("module.damaged", f"{key} ist bereits mit anderem Inhalt vorhanden; Versionen sind unveränderlich")
            found[key] = manifest["digest"]
        for name, suite in suites.items():
            if suite.get("schema") != "pme.suite.v1" or name != f"suites/{suite.get('id')}.json" or not _NAME.match(suite["id"]) or tree_digest(suite["modules"]) != suite["tree"]:
                raise ContractError("module.damaged", f"Verbund {name}")
            if any(found.get(f"{p['id']}@{p['version']}") != p["digest"] for p in suite["modules"]):
                raise ContractError("module.missing", f"Verbund {suite['id']} ist unvollständig")
            known = self.suites.get(suite["id"])
            if known and known["tree"] != suite["tree"]:
                raise ContractError("module.damaged", f"Verbund {suite['id']} ist bereits mit anderem Inhalt vorhanden; Verbünde sind unveränderlich")

    # ---------- Speicher ----------

    def usage(self, keep: set[str]) -> dict[str, Any]:
        """Belegung je Verbund. keep: Verbünde mit gültiger Referenz."""
        with self._lock:
            sizes, owners = {}, {}
            for suite in self.suites.values():
                for entry in self.trees[suite["tree"]].values():
                    sizes[entry["sha256"]] = entry["bytes"]
                    owners.setdefault(entry["sha256"], set()).add(suite["id"])
            stored, count = 0, 0
            orphans = []
            for path in (self.root / "objects").rglob("*"):
                if path.is_file():
                    size = path.stat().st_size
                    stored += size
                    count += 1
                    if path.name not in owners:
                        orphans.append({"sha256": path.name, "bytes": size})
            suites = []
            for suite in self.suites.values():
                shas = {e["sha256"]: e["bytes"] for e in self.trees[suite["tree"]].values()}
                own = sum(b for s, b in shas.items() if owners[s] == {suite["id"]})
                suites.append({"id": suite["id"], "tree": suite["tree"], "bytes": sum(shas.values()), "exclusiveBytes": own, "sharedBytes": sum(shas.values()) - own, "referenced": suite["id"] in keep})
            return {"bytes": stored, "objects": count, "logicalBytes": sum(s["bytes"] for s in suites), "suites": suites, "orphans": {"objects": len(orphans), "bytes": sum(o["bytes"] for o in orphans)}}

    def cleanup(self, keep: set[str], *, remove: set[str], dry_run: bool) -> dict[str, Any]:
        """Verbünde ohne Referenz und verwaiste Inhalte entfernen. Referenzierte Verbünde bleiben ausnahmslos."""
        with self._lock:
            blocked = sorted(remove & keep)
            if blocked:
                raise ContractError("pme.request_invalid", f"Noch in Gebrauch: {', '.join(blocked)}")
            stay = {i: s for i, s in self.suites.items() if i not in remove}
            modules = {f"{p['id']}@{p['version']}" for s in stay.values() for p in s["modules"]}
            shas = {f["sha256"] for k in modules for f in self.modules.get(k, {}).get("files", {}).values()}
            drop = [p for p in (self.root / "objects").rglob("*") if p.is_file() and p.name not in shas]
            result = {
                "suites": sorted(set(self.suites) - set(stay)), "modules": sorted(set(self.modules) - modules),
                "objects": len(drop), "bytes": sum(p.stat().st_size for p in drop), "dryRun": dry_run,
            }
            if dry_run:
                return result
            # Erst der Verbund, zuletzt die Inhalte: Ein Abbruch hinterlässt höchstens verwaiste Inhalte, nie einen kaputten Verbund.
            for name in result["suites"]:
                (self.root / "suites" / f"{name}.json").unlink(missing_ok=True)
            for name in result["modules"]:
                (self.root / "modules" / f"{name}.json").unlink(missing_ok=True)
            for path in drop:
                path.unlink(missing_ok=True)
            self.open()
            return result


def _json(value: Any) -> bytes:
    return (json.dumps(value, ensure_ascii=False, sort_keys=True, indent=1) + "\n").encode()


def folder_size(path: Path) -> int:
    return sum(p.stat().st_size for p in path.rglob("*") if p.is_file()) if path.is_dir() else 0
