"""Höhendaten: nur auf Knopfdruck, geprüft, fortsetzbar, eigene Daten bleiben unberührt."""

import asyncio
import json

from aiohttp import web
from aiohttp.test_utils import TestServer

from conftest import DOMAIN, ROOT

from custom_components.premium_map_engine.contract import load_contract

DEM = ROOT / "fixtures/dem"
SOME = ["3/4/2.webp", "4/8/5.webp"]


async def _serve(runtime, faults=None, gate=None):
    """Kleiner Teil der echten Kacheln von einem örtlichen Server."""
    asked = []

    async def tile(request):
        name = request.match_info["name"]
        asked.append(name)
        if gate:
            await gate.wait()
        fault = (faults or {}).get(name)
        if isinstance(fault, int):
            return web.Response(status=fault)
        return web.Response(body=fault or (DEM / name).read_bytes())

    app = web.Application()
    app.router.add_get("/{name:.+}", tile)
    server = TestServer(app, host="127.0.0.1")
    await server.start_server()
    offer = load_contract("terrain.json")
    files = {k: v for k, v in offer["files"].items()}
    names = [n for n in SOME if n in files] or list(files)[:2]
    runtime.terrain.offer = {**offer, "source": str(server.make_url("/")), "files": {n: files[n] for n in names}, "bytes": sum(files[n][0] for n in names)}
    return server, names, asked


async def _until(runtime):
    for _ in range(400):
        if not runtime.terrain.running:
            return runtime.terrain.status()
        await asyncio.sleep(0.02)
    raise AssertionError("läuft noch")


async def test_manifest_matches_tiles():
    offer = load_contract("terrain.json")
    tiles = {str(p.relative_to(DEM)): p.stat().st_size for p in DEM.rglob("*.webp")}
    assert {k: v[0] for k, v in offer["files"].items()} == tiles and offer["bytes"] == sum(tiles.values())
    assert "GeoBasis-DE" in offer["dem"]["attribution"] and "Daten verändert" in offer["dem"]["attribution"]


async def test_load_serve_remove(hass, runtime, ask, hass_client_no_auth):
    server, names, asked = await _serve(runtime)
    hello = {"status": (await ask("admin/overview"))["terrain"]["state"]}
    assert hello["status"] == "none" and not asked, "Ohne Knopfdruck keine Anfrage"
    first = await ask("admin/terrain", action="load")
    assert first["state"] == "loading"
    assert (await _until(runtime))["state"] == "ready" and sorted(asked) == sorted(names)
    client = await hass_client_no_auth()
    dem = await (await client.get(f"/{DOMAIN}/terrain/dem.json")).json()
    assert dem["dataset"] == "dgm200-2026" and dem["tiles"] == ["{z}/{x}/{y}.webp"] and "BKG" in dem["attribution"]
    r = await client.get(f"/{DOMAIN}/terrain/{names[0]}")
    assert r.status == 200 and await r.read() == (DEM / names[0]).read_bytes()
    suite = runtime.pool.suites["0.10.4-dev"]
    assert runtime._delivery(suite)["terrain"] == f"/{DOMAIN}/terrain/"
    await ask("admin/clear_cache")
    assert runtime.terrain._look() == "dgm200-2026", "Cache leeren lässt Höhendaten liegen"
    assert (await ask("admin/terrain", action="remove"))["state"] == "none"
    assert (await client.get(f"/{DOMAIN}/terrain/dem.json")).status == 404 and runtime._delivery(suite)["terrain"] is None
    await server.close()


async def test_damaged_and_resumed(hass, runtime, ask):
    names = SOME
    server, names, asked = await _serve(runtime)
    await server.close()
    server, names, asked = await _serve(runtime, {names[1]: 404})
    await ask("admin/terrain", action="load")
    state = await _until(runtime)
    assert state["state"] == "none" and state["error"]["code"] == "terrain.download_failed" and names[1] in state["error"]["detail"]
    assert not (runtime.cache / "terrain").exists(), "Unvollständiges wird nie ausgeliefert"
    await server.close()
    runtime.terrain._store(names[0], (DEM / names[0]).read_bytes())
    server, names, asked = await _serve(runtime)
    await ask("admin/terrain", action="load")
    assert (await _until(runtime))["state"] == "ready" and asked == [names[1]], "Vorhandenes wird nicht erneut geladen"
    await server.close()


async def test_wrong_content(hass, runtime, ask, monkeypatch):
    monkeypatch.setattr("custom_components.premium_map_engine.terrain.TRIES", 1)
    server, names, _ = await _serve(runtime, {SOME[0]: b"x", list(load_contract("terrain.json")["files"])[0]: b"x"})
    await ask("admin/terrain", action="load")
    state = await _until(runtime)
    assert state["state"] == "none" and "Prüfsumme" in state["error"]["detail"]
    await server.close()


async def test_cancel_and_own_data(hass, runtime, ask):
    gate = asyncio.Event()
    server, _, _ = await _serve(runtime, gate=gate)
    await ask("admin/terrain", action="load")
    await asyncio.sleep(0.1)
    state = await ask("admin/terrain", action="cancel")
    assert state["state"] == "none" and state["error"] is None and not runtime.terrain.running
    gate.set()
    await server.close()
    folder = runtime.cache / "terrain"
    folder.mkdir(parents=True)
    (folder / "dem.json").write_text(json.dumps({"tiles": ["{z}.png"], "encoding": "terrarium", "attribution": "Eigene"}))
    runtime.terrain.present = runtime.terrain._look()
    assert (await ask("admin/overview"))["terrain"]["state"] == "own"
    assert await ask("admin/terrain", action="load") == "terrain.own_data"
    assert json.loads((folder / "dem.json").read_text())["attribution"] == "Eigene"
