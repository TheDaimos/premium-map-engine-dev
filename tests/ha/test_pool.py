"""Versionspool: Prüfsummen, Abbruch, Reparatur, Bereinigung."""

import json
import pathlib
import shutil
import sys

import pytest
from conftest import BUNDLE, DOMAIN, ROOT, rebuilt_bundle, request

sys.path.insert(0, str(ROOT / "custom_components"))
from custom_components.premium_map_engine.contract import ContractError  # noqa: E402
from custom_components.premium_map_engine.pool import VersionPool  # noqa: E402

ZIP = BUNDLE / "pme-bundle.zip"


@pytest.fixture
def pool(tmp_path):
    p = VersionPool(tmp_path / "pool")
    p.open()
    return p


def test_import_deduplicates(pool, index):
    result = pool.import_bundle(ZIP, index["sha256"])
    assert result["suites"] == index["suites"] or set(result["suites"]) == set(index["suites"])
    usage = pool.usage(set())
    assert usage["bytes"] < usage["logicalBytes"] * 0.6 and usage["orphans"]["objects"] == 0
    assert pool.import_bundle(ZIP)["objects"] == 0, "zweites Einspielen schreibt nichts"
    assert not pool.verify()["damaged"]


@pytest.mark.parametrize("at", ["geprüft", "bereitgelegt", "Inhalte zur Hälfte", "Inhalte", "Module"])
def test_abort_keeps_old_state(pool, at):
    """Abbruch an jeder Stelle: kein halber Verbund, der Wiederanlauf gelingt."""

    def step(name):
        if name == at:
            raise OSError("Strom weg")

    with pytest.raises(OSError):
        pool.import_bundle(ZIP, step=step)
    assert not pool.suites and not (pool.root / ".staging").exists()
    fresh = VersionPool(pool.root)
    fresh.open()
    assert not fresh.suites and not fresh.missing
    fresh.import_bundle(ZIP)
    assert len(fresh.suites) == 9 and not fresh.verify()["missing"]


def test_rejects_manipulated(pool, tmp_path):
    first = lambda name, data: data[:-1] + b"x" if name.startswith("objects/") else data
    with pytest.raises(ContractError) as err:
        pool.import_bundle(rebuilt_bundle(tmp_path / "a.zip", first))
    assert err.value.code == "module.damaged"
    with pytest.raises(ContractError):
        pool.import_bundle(rebuilt_bundle(tmp_path / "b.zip", lambda n, d: None if n.startswith("modules/celestial") else d))
    with pytest.raises(ContractError):
        pool.import_bundle(ZIP, "0" * 64)
    (tmp_path / "c.zip").write_bytes(b"kein zip")
    with pytest.raises(ContractError):
        pool.import_bundle(tmp_path / "c.zip")
    assert not pool.suites


def test_versions_are_immutable(pool, tmp_path):
    pool.import_bundle(ZIP)

    def other(name, data):
        if name == "modules/lightning@0.9.2-dev.json":
            m = json.loads(data)
            m["files"].popitem()
            from custom_components.premium_map_engine.contract import digest
            m["digest"] = digest({n: f["sha256"] for n, f in m["files"].items()})
            return json.dumps(m).encode()
        return None if name.startswith("suites/") else data

    with pytest.raises(ContractError) as err:
        pool.import_bundle(rebuilt_bundle(tmp_path / "d.zip", other))
    assert "unveränderlich" in err.value.detail


def test_cleanup_respects_references(pool):
    pool.import_bundle(ZIP)
    with pytest.raises(ContractError):
        pool.cleanup({"0.9.2-dev"}, remove={"0.9.2-dev"}, dry_run=False)
    plan = pool.cleanup({"0.9.2-dev"}, remove={"0.10.0-dev"}, dry_run=True)
    assert plan["suites"] == ["0.10.0-dev"] and "render-core@0.10.0-dev" in plan["modules"] and "lightning@0.9.2-dev" not in plan["modules"]
    assert len(pool.suites) == 9
    pool.cleanup({"0.9.2-dev"}, remove={"0.10.0-dev"}, dry_run=False)
    checked = pool.verify()
    assert sorted(pool.suites) == ["0.10.1-dev", "0.10.2-dev", "0.10.3-dev", "0.10.4-dev", "0.10.5-dev", "0.10.6-dev", "0.10.7-dev", "0.9.2-dev"] and not checked["missing"] and not checked["damaged"]


def _damage(runtime, module, how):
    entry = next(iter(runtime.pool.modules[module]["files"].values()))
    path = runtime.pool.object_path(entry["sha256"])
    path.unlink() if how == "missing" else path.write_bytes(b"\0" * entry["bytes"])
    return entry


@pytest.mark.parametrize("how", ["missing", "damaged"])
async def test_damage_detected_and_repaired(hass, runtime, ask, how):
    from homeassistant.helpers import issue_registry as ir

    _damage(runtime, "lightning@0.9.2-dev", how)
    result = await ask("admin/verify")
    assert "lightning@0.9.2-dev" in result[how]
    answer = await ask("consumer/handshake", request=request())
    assert answer["status"] == "fallback" and answer["fallback"]["reason"] == f"module.{how}" and answer["delivery"] is None
    assert ir.async_get(hass).async_get_issue(DOMAIN, "modules_damaged")
    fixed = await ask("admin/repair")
    assert fixed["replaced"] == 1 and not fixed["damaged"] and not fixed["missing"]
    assert ir.async_get(hass).async_get_issue(DOMAIN, "modules_damaged") is None
    assert (await ask("consumer/handshake", request=request(session="s2")))["status"] == "ready"


async def test_missing_bundle_keeps_running(hass, entry, monkeypatch, tmp_path):
    """Kaputtes Update: alter Bestand bleibt aktiv, Hinweis erscheint."""
    import custom_components.premium_map_engine.runtime as module

    await hass.config_entries.async_unload(entry.entry_id)
    here = tmp_path / "integration"
    shutil.copytree(module.HERE, here, ignore=shutil.ignore_patterns("__pycache__"))
    index = json.loads((here / "bundle/index.json").read_text())
    index["content"] = "neu"
    (here / "bundle/index.json").write_text(json.dumps(index))
    (here / "bundle/pme-bundle.zip").write_bytes(b"abgebrochene Kopie")
    monkeypatch.setattr(module, "HERE", here)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done(wait_background_tasks=True)
    runtime = hass.data[DOMAIN]
    assert runtime.faults["bundle"]["code"] == "update.aborted"
    assert runtime.manager().problems(runtime.manager().revision("GR-STABLE")) == []


async def test_delivery(hass, runtime, hass_client_no_auth):
    web = await hass_client_no_auth()
    old, new = (runtime.pool.suites[s]["tree"] for s in ("0.9.2-dev", "0.10.7-dev"))
    texts = []
    for tree in (old, new):
        r = await web.get(f"/{DOMAIN}/t/{tree}/src/version.js")
        assert r.status == 200 and "immutable" in r.headers["Cache-Control"] and r.headers["Content-Type"].startswith("text/javascript")
        texts.append(await r.text())
    assert "0.9.2-dev" in texts[0] and "0.10.7-dev" in texts[1], "zwei Versionen gleichzeitig"
    again = await web.get(f"/{DOMAIN}/t/{new}/src/version.js", headers={"If-None-Match": r.headers["ETag"]})
    assert again.status == 304
    for bad in ("../../../secrets.yaml", "..%2f..%2fsecrets.yaml", "src/../../x", "gibtesnicht.js"):
        assert (await web.get(f"/{DOMAIN}/t/{new}/{bad}")).status in (400, 404)
    assert (await web.get(f"/{DOMAIN}/t/{'0' * 24}/src/index.js")).status == 404
    assert (await web.get(f"/{DOMAIN}/terrain/../state.json")).status == 404
    assert "pme-client.js" in await (await web.get(f"/{DOMAIN}/client.js")).text()
    entry = _damage(runtime, "synoptic@0.9.2-dev", "damaged")
    name = next(iter(runtime.pool.modules["synoptic@0.9.2-dev"]["files"]))
    runtime.verified.discard(entry["sha256"])
    assert (await web.get(f"/{DOMAIN}/t/{new}/{name}")).status == 503, "Beschädigtes wird nie ausgeliefert"
    assert "synoptic@0.9.2-dev" in runtime.pool.damaged


async def test_storage_outside_backup(hass, runtime):
    base = pathlib.Path(hass.config.path(DOMAIN))
    assert sum(p.stat().st_size for p in base.rglob("*") if p.is_file()) < 20_000_000
    assert str(runtime.cache).startswith(hass.config.path(".cache"))
