"""Feste Größen der Integration."""

from pathlib import Path

DOMAIN = "premium_map_engine"
INTEGRATION_VERSION = "0.11.10-dev"
HERE = Path(__file__).parent

URL = f"/{DOMAIN}"
PANEL_PATH = "premium-map-engine"
PANEL_ELEMENT = "pme-admin-panel"

STORAGE_VERSION = 1
STORAGE_STATE = f"{DOMAIN}.state"
STORAGE_SNAPSHOTS = f"{DOMAIN}.snapshots"
STORAGE_HISTORY = f"{DOMAIN}.history"
STORAGE_EXPORT = f"{DOMAIN}.export2git"
CONF_TOKEN = "export_token"  # Konfigurationseintrag, nie Optionen, nie Browser

HEARTBEAT = 30
TIMEOUT = 90
MAX_SNAPSHOTS = 8
MAX_HISTORY = 200

OPT_PANEL = "show_panel"
OPT_DAYS = "history_days"
OPT_VERIFY = "verify_daily"
OPT_CLEAN = "cleanup_auto"
DEFAULTS = {OPT_PANEL: True, OPT_DAYS: 30, OPT_VERIFY: True, OPT_CLEAN: False}
