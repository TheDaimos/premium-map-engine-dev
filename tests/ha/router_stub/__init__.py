"""Nachgestellter WeatherRouter für Prüfungen: feste, erfundene Antworten in der Form der veröffentlichten Verträge.

Zählt jeden Aufruf (`weather_router/pruefung`). Fragt nichts im Netz ab. Kein Ersatz für den echten WeatherRouter.
"""
import io
import math
from collections import Counter
from datetime import timedelta

import voluptuous as vol
from aiohttp import web
from homeassistant.components import websocket_api
from homeassistant.components.http import HomeAssistantView
from homeassistant.util import dt
from PIL import Image

CONFIG_SCHEMA = vol.Schema({}, extra=vol.ALLOW_EXTRA)
CALLS: Counter = Counter()
DWD = "https://maps.dwd.de/geoserver/dwd/wms?service=WMS&version=1.1.1&request=GetMap&layers=dwd%3ARADAR&format=image%2Fpng&transparent=true&srs=EPSG%3A3857&width=256&height=256&bbox={bbox-epsg-3857}"
COLORS = [(0.1, "#33ffff"), (0.4, "#1acc9a"), (1, "#019934"), (2, "#4dbf1a"), (5, "#ccff00"), (10, "#ffc400"), (20, "#ff0000")]
iso = lambda minutes: (dt.utcnow() + timedelta(minutes=minutes)).replace(microsecond=0).isoformat().replace("+00:00", "Z")
stamp = lambda minutes: (dt.utcnow() + timedelta(minutes=minutes)).strftime("%Y%m%dT%H%M00Z")


def rain(lon: float, lat: float, west: float = 0.0) -> float:
    """Erfundenes Niederschlagsfeld in mm/h, überall gleich berechnet: So müssen beide Karten dasselbe Bild zeigen."""
    x, y = (lon - west) * 3.1, lat * 5.2
    return max(0.0, 9 * math.sin(x) * math.cos(y) * (0.6 + 0.4 * math.sin(x * 3.7 + y * 2.3)) - 1.5)


def tile(west: float, south: float, east: float, north: float, width: int, height: int) -> bytes:
    """Kachel in Web Mercator (Meter) mit harten Klassenfarben."""
    image = Image.new("RGBA", (width, height)); cells = image.load(); k = 6378137.0
    for j in range(height):
        lat = math.degrees(math.atan(math.sinh((north - (j + 0.5) / height * (north - south)) / k)))
        for i in range(width):
            value = rain(math.degrees((west + (i + 0.5) / width * (east - west)) / k), lat)
            color = next((c for v, c in reversed(COLORS) if value >= v), None)
            if color:
                cells[i, j] = (*bytes.fromhex(color[1:]), 255)
    out = io.BytesIO(); image.save(out, "PNG"); return out.getvalue()


class OperaTile(HomeAssistantView):
    url, name = "/api/weather_router/opera_tile/RATE/{time}/{z}/{x}/{y}.png", "api:weather_router:opera"

    async def get(self, request, time, z, x, y):
        CALLS["opera_tile"] += 1
        full, n = 20037508.342789244, 2 ** int(z); size = 2 * full / n; w, t = int(x) * size - full, full - int(y) * size
        return web.Response(body=await request.app["hass"].async_add_executor_job(tile, w, t - size, w + size, t, 256, 256), content_type="image/png")


def answer(hass, msg):
    kind, lat, lon = msg["type"].rsplit("/", 1)[-1], hass.config.latitude, hass.config.longitude
    at = lambda km_east, km_north: {"latitude": round(lat + km_north / 111.2, 4), "longitude": round(lon + km_east / (111.2 * math.cos(math.radians(lat))), 4)}
    if kind == "discovery":
        return {"schema": "weather_router.consumer.discovery.v1", "contract": {"supported_versions": [1]}, "router": {"ready": True, "enabled": True, "integration_version": "0.0.0", "status": "ready"}, "extensions": {"warning_center": True}}
    if kind == "capabilities":
        point = {"enabled": True, "available": True, "spatial_contexts": ["point"], "time_modes": ["latest"]}
        return {"schema": "weather_router.consumer.capabilities.v1", "contract_version": 1, "capabilities": [{"id": f"weather.observation.{n}", "resource_types": ["value"], **point} for n in ("temperature", "relative_humidity", "wind_speed")] + [{"id": "weather.warning.official", "resource_types": ["hazard_feed"], **point}]}
    if kind == "resolve_mosaic":
        box = {k: msg["context"][k] for k in ("west", "south", "east", "north")}
        layer = lambda source, order, url, minutes, cover, zoom, **more: {
            "source_id": source, "resource_type": "raster_tile", "composition": {"draw_order": order, "role": "overlay"}, "render": {"tile_size": 256, "min_zoom": 0, "max_zoom": zoom, "opacity": 0.9}, "coverage": cover, "coverage_verified": True, "coverage_scope": "bbox",
            "tile_url": url, "semantics": {"quantity": "precipitation_rate", "unit": "mm/h", "observation_kind": "observation"}, "times": {"valid_at": iso(minutes), "valid_until": iso(minutes + 60), "stale": False}, "attribution": f"ERFUNDEN ({source})",
            "legend": {"unit": "mm/h", "entries": [{"value": v, "label": f"ab {v}", "color": c} for v, c in COLORS]}, **more}
        inside = {"west": 3.0, "south": 46.0, "east": 17.0, "north": 56.0}
        return {"contract_version": 2, "capability": msg["capability"], "status": "ready", "viewport": box, "reference_time": iso(-5), "layers": [
            layer("opera/opera_rate_raster", 0, f"/api/weather_router/opera_tile/RATE/{stamp(-25)}/{{z}}/{{x}}/{{y}}.png", -25, {"west": -40.0, "east": 60.0, "south": 31.0, "north": 72.0}, 8, draw_exclusions=[{"scope": "bbox", "bbox": inside, "dwd_mask_source": "dwd/radar_precipitation"}]),
            layer("dwd/radar_precipitation", 1, DWD, -5, inside, 12)]}
    if kind == "warning_center":
        square = lambda e, n, s: [[[at(e + a, n + b)["longitude"], at(e + a, n + b)["latitude"]] for a, b in ((-s, -s), (s, -s * 0.7), (s * 0.8, s), (-s * 0.6, s * 0.9), (-s, -s))]]
        event = lambda i, name, level, e, n, s, relevance: {"id": f"dwd:erfunden.{i}", "hazard_type": "windstorm", "event": name, "headline": f"Erfundene Warnung vor {name}", "severity": "moderate", "official_warning_level": level, "official_level_basis": "CAP-DWD-2.1.14/AREA_COLOR", "status": "actual", "message_type": "alert", "sent": iso(-60), "effective": iso(-60), "onset": iso(-30),
            "expires": iso(600), "ends": iso(600), "area_desc": "Erfundenes Gebiet", "geometry": {"type": "Polygon", "coordinates": square(e, n, s)}, "description": "Erfundener Text.", "instruction": None, "sender_name": "ERFUNDEN", "source_semantics": "warning_authority", "period": "active", "relevance": relevance, "distance_km": 0.0}
        return {"schema": "weather_router.consumer.warning_center.v1", "contract_version": 1, "status": "available", "provider_id": "dwd", "source_kind": "official_warning", "events": [event(0, "STURMBÖEN", 2, 4, 3, 16, "local"), event(1, "GLÄTTE", 1, -26, -12, 9, "regional")], "history": [], "last_success_at": iso(-2), "source_status": "ready", "source_stale": False, "map_complete": True, "spatial_filter": {"official_warning_status": "active_warnings"}, "history_from": iso(-1440)}
    if kind == "resolve" and msg.get("capability") == "weather.warning.official":
        events = [e for e in answer(hass, {**msg, "type": "weather_router/consumer/warning_center"})["events"] if e["relevance"] == "local"]
        return {"schema": "weather_router.consumer.resolution.v1", "contract_version": 1, "capability": msg["capability"], "status": "ready", "provenance": {"provider_id": "dwd", "source_class": "warning"}, "freshness": {"stale": False, "fetched_at": iso(-1)}, "routing": {"degraded": False},
            "resource": {"type": "hazard_feed", "payload": {"events": [{**e, "provenance": {"provider_id": "dwd"}} for e in events], "spatial_filter": {"mode": "point", "event_relevance_evidence": "runtime_event_geometry", "matched_event_count": 1, "excluded_missing_geometry": 0, "authority_coverage_status": "event_match_proven", "zero_matches_mean": "no_active_matching_warning_not_outside_coverage", "official_warning_status": "active_warnings", "source_status": "ready", "source_reason": "ok"}}}}
    if kind == "station_ring":
        rows = [("A", 12, 9, 4.6, 0.2, 48), ("B", -15, 6, 3.1, 0.0, 71), ("C", 5, -17, 5.2, 0.0, 39)]
        return {"schema": "weather_router.consumer.station_ring.v1", "contract_version": 1, "status": "available", "observed_at": iso(-8), "provenance": {"attribution": "ERFUNDEN"}, "stations": [{"station_id": n, "name": f"Erfunden {n}", **at(e, k), "distance_km": round(math.hypot(e, k), 1), "temperature_c": t, "precipitation_10min_mm": p, "wind_gust_kmh": g, "observed_at": iso(-8)} for n, e, k, t, p, g in rows]}
    if kind == "gauges":
        return {"schema": "weather_router.consumer.gauges.v1", "contract_version": 1, "status": "available", "provenance": {"provider_id": "wsv", "attribution": "ERFUNDEN"}, "stations": [{"station_id": "1", "name": "ERFUNDEN", "water": "ELBE", **at(-9, -14), "distance_km": 16.6, "water_level_cm": 512, "reference": "Pegelnullpunkt", "measured_at": iso(-6), "trend": "steigend", "state_mnw_mhw": "normal"}]}
    if kind == "precipitation_motion":
        return {"schema": "weather_router.consumer.precipitation_motion.v1", "contract_version": 1, "status": "available", "observed_at": iso(-5), "motion": {"status": "ok", "speed_km_h": 24.0, "from_deg": 245, "from_compass": "WSW"}, "track": {"status": "ok", "nearest_wet_km": 14.0, "series": []}, "provenance": {"attribution": "ERFUNDEN"}}
    return None


async def async_setup(hass, config):
    hass.http.register_view(OperaTile())
    names = ["resolve", "resolve_mosaic", "warning_center", "station_ring", "gauges", "precipitation_motion", "precipitation_nowcast", "station_series", "capabilities", "discovery"]

    def register(name):
        @websocket_api.async_response
        async def handle(hass, connection, msg):
            CALLS[name] += 1
            data = answer(hass, msg)
            connection.send_result(msg["id"], data) if data else connection.send_error(msg["id"], "not_available", "nicht nachgestellt")

        command = websocket_api.websocket_command({vol.Required("type"): f"weather_router/consumer/{name}", vol.Extra: object})(handle)
        websocket_api.async_register_command(hass, command)

    for name in names:
        register(name)

    @websocket_api.websocket_command({vol.Required("type"): "weather_router/pruefung", vol.Optional("reset", default=False): bool})
    @websocket_api.async_response
    async def count(hass, connection, msg):
        connection.send_result(msg["id"], dict(CALLS))
        if msg["reset"]:
            CALLS.clear()

    websocket_api.async_register_command(hass, count)
    return True
