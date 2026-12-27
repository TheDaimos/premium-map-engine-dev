"""Prüfumgebung mit echtem Home-Assistant-Kern und eigenem Konfigurationsordner je Test."""

import json
import pathlib
import sys
import zipfile

import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
DOMAIN = "premium_map_engine"
BUNDLE = ROOT / "custom_components" / DOMAIN / "bundle"


@pytest.fixture
def hass_config_dir(tmp_path):
    return str(tmp_path)


@pytest.fixture(autouse=True)
def _custom(enable_custom_integrations):
    yield


@pytest.fixture
def mock_bluetooth_adapters():
    """Bluetooth gehört nicht zu diesen Prüfungen."""
    yield


@pytest.fixture
def hass_storage():
    """Absichtlich nicht die Attrappe der Testbibliothek: hier zählt die echte Speicherung."""
    return {}


@pytest.fixture
async def entry(hass):
    from homeassistant.setup import async_setup_component

    assert await async_setup_component(hass, "repairs", {})
    item = MockConfigEntry(domain=DOMAIN, title="Premium Map Engine", data={}, unique_id=DOMAIN)
    item.add_to_hass(hass)
    assert await hass.config_entries.async_setup(item.entry_id)
    await hass.async_block_till_done(wait_background_tasks=True)
    return item


@pytest.fixture
def runtime(hass, entry):
    return hass.data[DOMAIN]


@pytest.fixture
def ask(hass, hass_ws_client, entry):
    """Befehl schicken, Antwort oder Fehlercode zurück."""
    clients = {}

    async def run(kind, _token=None, **data):
        if _token not in clients:
            clients[_token] = await (hass_ws_client(hass, _token) if _token else hass_ws_client(hass))
        client = clients[_token]
        await client.send_json_auto_id({"type": f"{DOMAIN}/{kind}", **data})
        answer = await client.receive_json()
        return answer["result"] if answer["success"] else answer["error"]["code"]

    run.clients = clients
    return run


def request(consumer="gewitterradar", version="0.25.186", session="s1", instance="karte-1", **more):
    return {"schema": "pme.handshake.request.v1", "consumer": {"id": consumer, "version": version}, "instance": {"id": instance, "session": session, "kind": "card"}, "api": [1], "client": {"version": "0.10.0-dev"}, **more}


def rebuilt_bundle(target, change):
    """Bündel mit veränderten Einträgen. change(name, bytes) → bytes oder None zum Weglassen."""
    with zipfile.ZipFile(BUNDLE / "pme-bundle.zip") as old, zipfile.ZipFile(target, "w") as new:
        for name in old.namelist():
            data = change(name, old.read(name))
            if data is not None:
                new.writestr(name, data)
    return target


@pytest.fixture(scope="session")
def index():
    return json.loads((BUNDLE / "index.json").read_text())
