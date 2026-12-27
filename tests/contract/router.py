#!/usr/bin/env python3
"""Erzeugt Antworten im Format des veröffentlichten WeatherRouter, indem dessen eigene Rechenfunktionen laufen (nur lesend, ohne Netz,
ohne Home Assistant). ALLE EINGABEN SIND ERFUNDEN. Aufruf: python3 tests/contract/router.py ORDNER_weather-router-pub
Ergebnis: fixtures/router/antworten.json (Aufzeichnung für die Unit-Tests)."""
import base64, importlib, json, pathlib, sys, types
sys.dont_write_bytecode = True  # der Quellordner bleibt unberührt
from datetime import datetime, timedelta, timezone
ROOT = pathlib.Path(__file__).resolve().parents[2]; SRC = pathlib.Path(sys.argv[1]) / "custom_components/weather_router"
class Stub(types.ModuleType):
    def __getattr__(self, name):
        if name.startswith("__"): raise AttributeError(name)
        return lambda *a, **k: (a[0] if len(a) == 1 and callable(a[0]) else (lambda f=None: f))
for n in ("homeassistant", "homeassistant.components", "homeassistant.components.websocket_api", "homeassistant.components.http", "homeassistant.core", "homeassistant.helpers", "homeassistant.helpers.aiohttp_client", "voluptuous", "aiohttp"):
    sys.modules[n] = Stub(n)
    if "." in n: setattr(sys.modules[n.rsplit(".", 1)[0]], n.rsplit(".", 1)[1], sys.modules[n])
pkg = types.ModuleType("wr"); pkg.__path__ = [str(SRC)]; sys.modules["wr"] = pkg
prov = Stub("wr.providers"); prov.__path__ = [str(SRC / "providers")]; sys.modules["wr.providers"] = prov
mod = lambda n: importlib.import_module("wr." + n)
NOW = datetime(2030, 1, 15, 12, 0, tzinfo=timezone.utc); iso = lambda t: t.isoformat().replace("+00:00", "Z"); out = {"hinweis": "Erfundene Werte im Format des WeatherRouter", "version": json.loads((SRC / "manifest.json").read_text())["version"], "jetzt": iso(NOW)}

# --- Radarmosaik: DWD vor OPERA, geplant vom Router selbst
pal, pol, ada, frame = mod("opera_rate_palette"), mod("raster_mosaic_policy"), mod("raster_mosaic_adapter"), mod("dwd_frame_mask")
sem = {"quantity": "precipitation_rate", "unit": "mm/h", "measurement_method": "ground_radar", "observation_kind": "observation"}
def candidate(sid, url, bbox, legend, att, zoom, at, internal=False):
    c = ada.make_mosaic_candidate
    return c(source_id=sid, eligible=True, payload={"tile_url": url, "attribution": att, "legend": legend, "tile_size": 256, "max_zoom": zoom, "default_opacity": 0.9}, semantics=sem, machine_coverage={"scope": "bbox", "bbox": bbox}, data_time=iso(at), retrieved_at=iso(NOW), routing_score=(1, 1, 1), **({"trusted_internal_opera": True} if internal else {}))
DWD = {"west": 3.0, "south": 46.0, "east": 17.0, "north": 56.0}; OPERA = {"west": -40.0, "south": 31.0, "east": 60.0, "north": 72.0}
cands = [candidate("opera/opera_rate_raster", "/api/weather_router/opera_tile/RATE/20300115T113000Z/{z}/{x}/{y}.png", OPERA, pal.rate_legend(), "ERFUNDEN (Form: OPERA-Komposit)", 8, NOW - timedelta(minutes=30), True),
         candidate("dwd/radar_precipitation", "https://maps.example.invalid/wms?request=GetMap&layers=radar&format=image/png&bbox={bbox-epsg-3857}", DWD, pal.dwd_rate_legend(), "ERFUNDEN (Form: DWD-Radar)", 12, NOW - timedelta(minutes=5))]
view = {"west": 5.0, "south": 50.0, "east": 21.0, "north": 57.0}
mosaic = pol.plan_raster_mosaic(cands, viewport=view, focus={"latitude": 53.0, "longitude": 9.0}, now=iso(NOW), max_data_age_seconds=3600, max_time_delta_seconds=3600)
if len(mosaic["layers"]) < 2: raise SystemExit(f"Mosaik: {json.dumps(mosaic, default=str)[:900]}")
W, H = 28, 20; bits = bytearray((W * H + 7) // 8)
for y in range(H):
    for x in range(W):
        if x >= 24: i = y * W + x; bits[i >> 3] |= 1 << (i & 7)      # östlicher Rand: DWD hat hier nachweislich nicht gemessen
valid = iso(NOW - timedelta(minutes=5)); mask = frame.validate_mask({"kind": frame.SCHEMA, "valid_at": valid, "reference_at": valid, "width": W, "height": H, "bounds": [DWD["west"], DWD["south"], DWD["east"], DWD["north"]], "bits": base64.b64encode(bytes(bits)).decode()})
by = {l["source_id"]: l for l in mosaic["layers"]}
by["dwd/radar_precipitation"]["dwd_nodata_mask"] = mask; by["opera/opera_rate_raster"]["draw_exclusions"] = [{"scope": "bbox", "bbox": DWD, "dwd_mask_source": "dwd/radar_precipitation"}]
mosaic["layers"].sort(key=lambda l: l["composition"]["draw_order"]); mosaic.pop("_internal_source_rejections", None); out["mosaic"] = mosaic

# --- Pegel: Rohliste -> Router-Form
peg = mod("pegelonline"); rohe = lambda n, name, water, lat, lon, value, state, trend: {"uuid": f"{n:08x}-0000-4000-8000-{n:012x}", "longname": name, "latitude": lat, "longitude": lon, "water": {"longname": water}, "timeseries": [{"shortname": "W", "unit": "cm", "currentMeasurement": {"timestamp": iso(NOW - timedelta(minutes=8)), "value": value, "trend": trend, "stateMnwMhw": state, "stateNswHsw": "normal"}}]}
stations = peg.normalize([rohe(1, "ERFUNDEN AN DER WESER", "WESER", 53.2, 8.5, 512.0, "high", 1), rohe(2, "ERFUNDEN AN DER HUNTE", "HUNTE", 53.15, 8.3, 288.0, "normal", 0), rohe(3, "ERFUNDEN AN DER ELBE", "ELBE", 53.5, 9.4, 410.0, "commented", -1)], 53.3, 8.7, 120.0)
out["gauges"] = {"schema": "weather_router.consumer.gauges.v1", "contract_version": 1, "status": "available", "reason": None, "stations": stations, "radius_km": 120.0, "source_kind": "observation", "provenance": {"provider_id": "wsv", "attribution": "ERFUNDEN (Form: WSV-Pegel)"}}

# --- Hydrologie-Datensätze: vom Router geprüfte Messungen, Gezeiten und amtliche Vorhersage
hyd = mod("storage_hydrology"); datum = {"kind": "station_gauge_zero", "identity": "erfunden-1"}; records = []
import math
base = {"schema": "weather_router.hydrology.v1", "station_id": "erfunden-weser", "water_body": "WESER", "region": "pilot_weser_hunte_elbe", "quality": "unvalidated_raw_measurement", "unit": "cm", "reference_datum": datum, "ingested_at": iso(NOW)}
for m in range(-36 * 60, 1, 30):
    if -600 <= m <= -420: continue                                 # Lücke in der Messreihe
    t = NOW + timedelta(minutes=m); records.append({**base, "product_kind": "gauge_observation", "source_authority": "WSV PEGELONLINE", "measured_at": iso(t), "value": round(430 + 170 * math.sin(m / 745 * 2 * math.pi) + m / 60, 1)})
issued = iso(NOW - timedelta(hours=1))
for m in range(0, 24 * 60 + 1, 30):
    t = NOW + timedelta(minutes=m); f = {**base, "source_authority": "ERFUNDENER VORHERSAGEDIENST", "forecast_issued_at": issued, "forecast_valid_at": iso(t)}
    records.append({**f, "product_kind": "official_water_level_forecast", "value": round(445 + 185 * math.sin(m / 745 * 2 * math.pi), 1)}); records.append({**f, "product_kind": "tide_prediction", "value": round(425 + 165 * math.sin(m / 745 * 2 * math.pi), 1)})
for r in records: hyd.validate_record(r); r["source_authority"] = f"ERFUNDEN (Form: {r['source_authority']})"  # geprüft mit dem Namen, den der Router verlangt
out["hydrology"] = records

# --- Amtliche Warnung: CAP-Meldung durch den Parser des Routers
import xml.etree.ElementTree as ET
dwd = mod("providers.dwd")
def cap(i, event, color, polygon):
    ns = 'xmlns="urn:oasis:names:tc:emergency:cap:1.2"'; poly = " ".join(f"{la},{lo}" for lo, la in polygon) if polygon else None
    return ET.fromstring(f'<alert {ns}><identifier>erfunden.{i}</identifier><sender>test@example.invalid</sender><sent>{iso(NOW - timedelta(hours=1))}</sent><status>Actual</status><msgType>Alert</msgType><scope>Public</scope><info><language>de-DE</language><category>Met</category><event>{event}</event><urgency>Immediate</urgency><severity>Severe</severity><certainty>Likely</certainty><eventCode><valueName>PROFILE_VERSION</valueName><value>2.1.14</value></eventCode><eventCode><valueName>AREA_COLOR</valueName><value>{color}</value></eventCode><effective>{iso(NOW - timedelta(hours=1))}</effective><onset>{iso(NOW)}</onset><expires>{iso(NOW + timedelta(hours=6))}</expires><senderName>ERFUNDEN</senderName><headline>Erfundene Warnung vor {event}</headline><description>Erfunden.</description><area><areaDesc>Erfundenes Gebiet</areaDesc>{f"<polygon>{poly}</polygon>" if poly else ""}</area></info></alert>')
square = [(8.0, 53.0), (9.0, 53.0), (9.0, 53.6), (8.0, 53.6), (8.0, 53.0)]; inland = [(9.15, 52.85), (10.0, 52.75), (10.2, 53.35), (9.3, 53.5), (9.15, 52.85)]; coast = [(7.6, 53.68), (9.1, 53.68), (9.2, 54.2), (8.4, 54.35), (7.7, 54.1), (7.6, 53.68)]
events = [{**dwd._parse_dwd_cap_alert(cap(i, e, c, p)), "period": "active", "relevance": "regional", "distance_km": 10.0} for i, (e, c, p) in enumerate([("GLATTEIS", "229 57 53", square), ("STURMBÖEN", "251 140 0", coast), ("FROST", "255 235 59", None), ("NEBEL", "1 2 3", square), ("STURMBÖEN", "251 140 0", inland)])]; old = events.pop()
out["warnings"] = {"schema": "weather_router.consumer.warning_center.v1", "contract_version": 1, "status": "available", "provider_id": "dwd", "source_kind": "official_warning", "events": events, "history": [{**old, "id": "dwd:erfunden.alt", "period": "expired", "expires": iso(NOW - timedelta(hours=3)), "onset": iso(NOW - timedelta(hours=9))}], "source_stale": False, "map_complete": True, "spatial_filter": {"official_warning_status": "partial_geography"}, "attribution": "ERFUNDEN (Form: DWD-Warnungen)", "last_success_at": iso(NOW)}

# --- Fronten (Bulletin durch den Parser), Isobaren und Zentren (Prüfung des Routers)
synop = mod("consumer_synoptic_api"); real = datetime.now(timezone.utc); later = {"valid_until": iso(real + timedelta(hours=2)), "model_run": iso(real - timedelta(hours=6)), "valid_at": iso(real - timedelta(hours=1))}
cov = {"type": "bbox", "crs": "EPSG:4326", "west": -30.0, "east": 30.0, "south": 35.0, "north": 70.0}; prv = lambda o, m: {"provider_id": "noaa_nws", "attribution": "ERFUNDEN", "data_origin": o, "measurement_method": m}
def syn(cap_, feats, origin, **x): return {"capability": cap_, "id": "erfunden", "kind": "surface_analysis" if origin == "human_analysis" else "model_forecast", "model": "ERFUNDEN", "unit": x.pop("unit", "hPa"), "coverage": cov, "geometry": {"type": "FeatureCollection", "features": feats}, "provenance": prv(origin, "test"), **later, **x}
feat = lambda t, c, p: {"type": "Feature", "geometry": {"type": t, "coordinates": c}, "properties": p}
frames = {"isobars": syn(synop.ISOBARS_CAPABILITY, [feat("MultiLineString", [[[-10.0, 50.0], [0.0, 52.0], [10.0, 51.0]], [[12.0, 48.0], [14.0, 49.0]]], {"pressure_hpa": 1008}), feat("LineString", [[-12.0, 55.0], [8.0, 56.0]], {"pressure_hpa": 1004})], "model", contour_interval_hpa=4),
          "centers": syn(synop.CENTERS_CAPABILITY, [feat("Point", [2.0, 58.0], {"kind": "L", "pressure_hpa": 986.0}), feat("Point", [-8.0, 42.0], {"kind": "H", "pressure_hpa": 1027.0})], "model"),
          "fronts": syn(synop.FRONTS_CAPABILITY, [feat("LineString", [[0.0, 55.0], [4.0, 52.0], [6.0, 48.0]], {"front_type": "cold", "symbol_side": None, "symbol_side_authorized": False}), feat("LineString", [[4.0, 57.0], [10.0, 56.0]], {"front_type": "warm", "symbol_side": "right", "symbol_side_authorized": True})], "human_analysis", unit="feature")}
assert synop._valid_synoptic_frame(frames["isobars"], synop.ISOBARS_CAPABILITY) and synop._valid_synoptic_frame(frames["centers"], synop.CENTERS_CAPABILITY) and synop._valid_synoptic_fronts(frames["fronts"]), "Router lehnt die Synoptik ab"
fixed = {"valid_until": iso(NOW + timedelta(hours=2)), "model_run": iso(NOW - timedelta(hours=6)), "valid_at": iso(NOW - timedelta(hours=1))}
out["synoptic"] = [{"schema": "weather_router.consumer.synoptic.v2", "contract_version": 2, "status": "ready", "frame": {**f, **fixed}} for f in frames.values()]

# --- Wind und Temperatur: Gitterform aus den Quellmodulen
tf = mod("temperature_field_source"); xs, ys = [6.0 + i * 0.5 for i in range(9)], [51.0 + i * 0.5 for i in range(7)]; n = len(xs) * len(ys); ok = [0 if i == 0 else 1 for i in range(n)]
g = {"crs": "EPSG:4326", "layout": "row_major_south_first", "longitudes": xs, "latitudes": ys, "valid_mask": ok, "cyclic": False}
native = {"id": "erfunden", "grid": g, "arrays": {tf.TEMP: [round(270.0 + (i // len(xs)) * 1.0, 2) for i in range(n)]}, **fixed, "deadline": real + timedelta(hours=1)}
out["temperature"] = {"schema": "weather_router.consumer.temperature_field.v2", "contract_version": 2, "status": "ready", "frame": {**tf.frame_from_native(native), "model": "ERFUNDEN", "provenance": prv("model", "test")}}
out["wind"] = {"schema": "weather_router.consumer.wind_field.v2", "contract_version": 2, "status": "ready", "frame": {"id": "erfunden", "unit": "m/s", "height_m": 10, "model": "ERFUNDEN", "kind": "model_forecast", **fixed, "grid": {**g, "u": [8.0] * n, "v": [float(i // len(xs)) for i in range(n)]}, "coverage": {}, "model": "ERFUNDEN", "provenance": prv("model", "test")}}

# --- Zugrichtung: aus zwei erfundenen Regenfeldern vom Router gerechnet
import numpy as np
mot = mod("dwd_radar_motion"); yy, xx = np.mgrid[0:90, 0:90]; blob = lambda cx, cy: 12 * np.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / 60)
a, b = blob(30, 40), blob(35, 40); m = mot.estimate_motion(a, b, 10.0, 2.0)
out["motion"] = {"schema": "weather_router.consumer.precipitation_motion.v1", "contract_version": 1, "status": "available", "observed_at": iso(NOW - timedelta(minutes=5)), "motion": m, "track": mot.along_track_forecast(b, m, 2.0), "provenance": {"attribution": "ERFUNDEN"}}

# --- Einfache Listen nach den Rückgabezeilen des Routers
out["stations"] = {"schema": "weather_router.consumer.station_ring.v1", "contract_version": 1, "status": "available", "stations": [{"station_id": "1", "name": "Erfunden A", "latitude": 53.1, "longitude": 8.6, "distance_km": 9.0, "temperature_c": -1.4, "precipitation_10min_mm": 0.3, "wind_gust_kmh": 38.0, "observed_at": iso(NOW - timedelta(minutes=10))}, {"station_id": "2", "name": "Erfunden B", "latitude": 53.4, "longitude": 8.9, "distance_km": 20.0, "temperature_c": None, "precipitation_10min_mm": None, "wind_gust_kmh": None, "observed_at": None}], "observed_at": iso(NOW - timedelta(minutes=10)), "provenance": {"attribution": "ERFUNDEN (Form: DWD-Messstellen)"}}
out["nowcast"] = {"schema": "weather_router.consumer.precipitation_nowcast.v1", "contract_version": 1, "status": "available", "series": [{"valid_at": iso(NOW + timedelta(minutes=5 * i)), "rate_mm_h": None if i == 6 else round(max(0, 6 * math.sin(i / 5)), 2), "kind": "observation" if i <= 0 else "forecast"} for i in range(0, 25)], "step_minutes": 5, "unit": "mm/h", "provenance": {"attribution": "ERFUNDEN (Form: DWD-Messstellen)"}}
fmi = mod("providers.fmi_lightning"); out["lightning"] = {"events": [{"id": f"e{i}", "event_type": "lightning_strike", "observed_at": iso(NOW - timedelta(minutes=i)), "latitude": 53.2 + i * 0.03, "longitude": 8.4 + i * 0.05, "distance_km": 12.0 + i, "lightning_type": t, "provenance": {"attribution": "ERFUNDEN"}} for i, t in enumerate(["cloud", "ground_or_unspecified", None])], "event_count": 3, "window_seconds": 1200}
target = ROOT / "fixtures/router/antworten.json"; target.parent.mkdir(exist_ok=True); target.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":"), default=str) + "\n")
print("WeatherRouter", out["version"], "·", target.stat().st_size, "Byte ·", ", ".join(k for k in out if k not in ("hinweis", "version", "jetzt")))
