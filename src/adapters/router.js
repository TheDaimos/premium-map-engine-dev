// Übersetzt Antworten des WeatherRouter ab 1.0.7 (docs/ADAPTER.md). Nicht verfügbar: KEINE Ebene, genannter Grund.
import { destination, feature, featureCollection } from '../core/geo.js';
import { fromGewitterRadar, gaugesToLayer, layerSpec, synopticToLayer } from './index.js';

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null), past = (t, now) => !!t && Date.parse(t) <= new Date(now).getTime();
const why = (a) => a?.unavailable?.code ?? a?.reason ?? a?.status ?? 'nicht verfügbar', none = (what, reason) => ({ layers: [], rejected: [{ what, reason }] });
/** Fehler in der Antwort werden zum genannten Grund, nie zu einer leeren oder halben Ebene. */
const guarded = (what, fn) => (answer, o = {}) => { try { return fn(answer, { now: Date.now(), ...o }); } catch (error) { return none(what, error.message); } };
const need = (ok, reason) => { if (!ok) throw new TypeError(reason); };
const layer = (id, type, data, meta, options) => ({ id, ...layerSpec(type, data, meta, options) }), credit = (a) => a.provenance?.attribution ?? a.attribution;

const WORLD = { west: -180, east: 180, south: -90, north: 90 };
/** resolve_mosaic, Vertrag 2. load(url, { signal, source }) holt eine Kachel. Ausschlüsse und Masken des Routers werden ausgeführt, nicht ersetzt. */
export const radarFromRouter = guarded('Radar', (answer, { load, mode = 'soft', now }) => {
  need(answer?.contract_version === 2 && Array.isArray(answer.layers), 'unbekannter Vertrag'); need(answer.layers.length, why(answer));
  const rejected = [], sources = answer.layers.flatMap((l) => {
    const t = l.times ?? {}, m = l.dwd_nodata_mask, reason = l.resource_type !== 'raster_tile' || !l.tile_url ? 'keine Kacheln' : l.coverage_verified !== true ? 'Abdeckung nicht bestätigt' : l.raster_plan?.plan_complete === false ? `Kachelplan unvollständig: ${l.raster_plan.reason}` : null;
    if (reason) { rejected.push({ what: l.source_id ?? 'Radarquelle', reason }); return []; }
    return [{ id: l.source_id, template: l.tile_url, bounds: l.coverage_scope === 'global' ? WORLD : l.coverage, maxzoom: Math.floor(l.render?.max_zoom ?? 18), opacity: num(l.render?.opacity) ?? 1, attribution: l.attribution,
      legend: { unit: l.legend?.unit ?? l.semantics?.unit ?? null, entries: l.legend?.entries ?? [] }, validAt: t.valid_at ?? null, stale: t.stale === true || past(t.valid_until, now), note: l.quality_note ?? null,
      // Die Maske gilt nur für genau das Radarbild, aus dem sie stammt.
      noData: m && Date.parse(m.valid_at) === Date.parse(t.valid_at) ? { width: m.width, height: m.height, bounds: m.bounds, bits: m.bits } : null,
      ...(l.raster_plan ? { plan: { zoom: l.raster_plan.zoom, tiles: l.raster_plan.tiles } } : {}), exclude: (l.draw_exclusions ?? []).map((x) => ({ ...(x.scope === 'global' ? WORLD : x.bbox), unlessNoDataOf: x.dwd_mask_source })) }];
  });
  if (!sources.length) return { layers: [], rejected };
  const stale = sources.filter((s) => s.stale).length;
  return { rejected, layers: [layer('radar', 'radar-tiles', { sources }, { title: 'Niederschlagsradar', source: sources.map((s) => s.attribution).join(' · '), semantics: 'observation', quality: stale === sources.length ? 'stale' : stale || rejected.length ? 'partial' : 'ok', validAt: answer.reference_time ?? sources.at(-1).validAt }, { load, mode })] };
});

const PHENOMENA = [['storm_surge', /sturmflut|storm_surge/], ['black_ice', /glatteis|blitzeis/], ['freezing_rain', /gefrierend/], ['ice', /glätte/], ['snow', /schnee|snow/], ['frost', /frost|cold/], ['thunderstorm', /thunder|gewitter|hail|lightning|supercell/], ['rain', /rain|regen/], ['flood', /flood|hochwasser/], ['wind', /wind|storm|gale|tornado|waterspout|downburst|cyclone|hurricane|typhoon/], ['fog', /fog|nebel/], ['heat', /heat|hitze/]];
/** Gefahrenart aus dem amtlichen Ereignisnamen, sonst aus der Einordnung des Routers. */
const phenomenonOf = (e) => [e.event, e.hazard_type].map((t) => PHENOMENA.find(([, r]) => r.test(String(t ?? '').toLowerCase()))?.[0]).find(Boolean) ?? 'other';
/** warning_center, Vertrag 1. Ohne amtliche Stufe oder Fläche entsteht keine Warnfläche. */
export const warningsFromRouter = guarded('Warnungen', (answer, { now, history = false }) => {
  need(answer?.status === 'available' && Array.isArray(answer.events), why(answer));
  const rejected = [], features = [...answer.events, ...(history ? answer.history ?? [] : [])].flatMap((e) => {
    const reason = !e.geometry ? 'keine amtliche Fläche geliefert' : !num(e.official_warning_level) ? 'keine amtliche Stufe geliefert' : null;
    if (reason) { rejected.push({ what: e.headline ?? e.id, reason }); return []; }
    return [feature(e.geometry, { id: e.sent ? `${e.id}@${e.sent}` : e.id, level: e.official_warning_level, phenomenon: phenomenonOf(e), onset: e.onset ?? e.effective ?? e.sent, expires: e.period === 'cancelled' ? e.cancelled_at : e.expires, issued: e.sent, headline: e.headline, description: e.description, instruction: e.instruction, area: e.area_desc, source: e.sender_name ?? answer.attribution, url: e.web_url })];
  });
  return { rejected, status: answer.spatial_filter?.official_warning_status ?? null, layers: [layer('warnings', 'warnings', featureCollection(features), { title: 'Amtliche Warnungen', source: answer.attribution, semantics: 'official_warning', quality: answer.source_stale ? 'stale' : answer.map_complete === false || rejected.length ? 'partial' : 'ok', validAt: answer.last_success_at }, { now, showExpired: history })] };
});

/** weather.lightning.observed.events. „Wolke“ oder „Boden oder unbestimmt“ ist kein PME-Blitztyp; „Wolke“ schließt aber einen Einschlag am Boden aus (ground: false). */
export const lightningFromRouter = guarded('Blitze', (payload, o) => {
  need(Array.isArray(payload?.events), why(payload));
  return fromGewitterRadar({ source: payload.events[0]?.provenance?.attribution ?? 'WeatherRouter', quality: payload.time_normalization_error ? 'partial' : 'ok', ...o,
    strikes: payload.events.filter((e) => /lightning/.test(e.event_type)).map((e) => ({ id: e.id, lat: e.latitude, lon: e.longitude, firstSeen: Date.parse(e.observed_at), distance: e.distance_km, ...(e.lightning_type === 'cloud' ? { ground: false } : {}) })) });
});

/** Router: Knotenwerte, Zeile 0 = Süden. nodes: Ausdehnung über die Knoten statt über die Zellränder. */
function flip(grid, keys, { nodes = false, convert = (v) => v } = {}) {
  const { longitudes: x, latitudes: y, valid_mask: ok } = grid, wide = x.length, width = wide - (!nodes && grid.cyclic ? 1 : 0), height = y.length, k = nodes ? 0 : 0.5, dx = (x[1] - x[0]) * k, dy = (y[1] - y[0]) * k;
  need(grid.crs === 'EPSG:4326' && grid.layout === 'row_major_south_first' && width > 1 && height > 1 && ok?.length === wide * height, 'unbekanntes Gitter');
  const cells = (list) => Array.from({ length: width * height }, (_, i) => { const j = (height - 1 - Math.floor(i / width)) * wide + (i % width); return ok[j] ? convert(list[j]) : null; });
  return { west: x[0] - dx, east: x[width - 1] + dx, south: Math.max(-90, y[0] - dy), north: Math.min(90, y[height - 1] + dy), width, height, ...Object.fromEntries(keys.map((n) => [n, cells(grid[n])])) };
}
const frameOf = (a) => { need(a?.status === 'ready' && a.frame, why(a)); return a.frame; };
const model = (f, title, now) => ({ title, source: credit(f) ?? f.model, validAt: f.valid_at, issuedAt: f.model_run, quality: past(f.valid_until, now) ? 'stale' : 'ok' });
/** resolve_wind_field -> Windströmung. */
export const windFromRouter = guarded('Windfeld', (answer, { now }) => { const f = frameOf(answer); return { rejected: [], layers: [layer('windflow', 'wind-flow', flip(f.grid, ['u', 'v'], { nodes: true }), { ...model(f, `Wind in ${f.height_m} m (Modell)`, now), semantics: 'forecast' })] }; });
/** Frame -> eigene Ebene mit eigenem Lauf: Antworten verschiedener Läufe werden nie zu einem Bild vermischt. */
const synoptic = (f, id, title, part, options, now) => {
  const human = f.provenance?.data_origin === 'human_analysis', r = synopticToLayer({ product: f.model, source: credit(f) ?? f.model, kind: human ? 'analysis' : 'forecast', validTime: f.valid_at, runTime: f.model_run, crs: f.coverage?.crs, coverage: f.coverage, ...part }, { options });
  return { ...r, layers: r.layers.map((l) => ({ ...l, id, meta: { ...l.meta, ...model(f, title, now) } })) };
};
/** resolve_temperature_field, Kelvin -> °C. */
export const temperatureFromRouter = guarded('Temperaturfeld', (answer, { now }) => {
  const f = frameOf(answer); need(f.unit === 'K', `Einheit ${f.unit} statt K`);
  return synoptic(f, 'temperature', `Temperatur in ${f.height_m} m (Modell)`, { temperature: { ...flip(f.grid, ['values'], { convert: (v) => v - 273.15 }), unit: '°C' } }, { temperature: true }, now);
});
/** resolve_synoptic: Isobaren, Druckzentren oder Fronten. Fronten ohne freigegebene Zugseite erscheinen neutral. */
export const synopticFromRouter = guarded('Synoptik', (answer, { now }) => {
  const f = frameOf(answer), list = f.geometry?.features ?? [], idOf = (i) => `${f.id}-${i}`, kind = ['isobars', 'centers', 'fronts'].find((k) => f.capability?.endsWith(k));
  need(kind, `${f.capability}: keine passende Ebene`);
  const map = { isobars: (x) => ({ level: x.properties.pressure_hpa, geometry: x.geometry }), centers: (x, i) => ({ id: idOf(i), type: x.properties.kind, lngLat: x.geometry.coordinates, hPa: x.properties.pressure_hpa, derived: f.provenance?.data_origin !== 'human_analysis' }),
    fronts: (x, i) => ({ id: idOf(i), type: x.properties.front_type, side: x.properties.symbol_side_authorized ? x.properties.symbol_side : null, coordinates: x.geometry.coordinates }) }[kind];
  return synoptic(f, `synoptic-${kind}`, { isobars: 'Isobaren', centers: 'Druckzentren', fronts: 'Fronten' }[kind], { [kind]: list.map(map) }, { step: num(f.contour_interval_hpa) ?? 4 }, now);
});

/** gauges (Vertrag 1). Die Einstufung der WSV beschreibt die Lage zu Mittelwerten und ist keine Warnung. */
export const gaugesFromRouter = guarded('Pegel', (answer, { now }) => {
  need(answer?.status === 'available', why(answer));
  const TREND = { steigend: 'rising', fallend: 'falling', gleichbleibend: 'steady' }, BAD = { commented: 'error', unknown: 'error', 'out-dated': 'stale' };
  const { layer: l, rejected } = gaugesToLayer(answer.stations.map((s) => { const health = BAD[s.state_mnw_mhw] ?? 'ok'; return { id: s.station_id, name: s.name, lat: s.latitude, lon: s.longitude, water: s.water, level: health === 'error' ? null : num(s.water_level_cm), unit: 'cm', datum: `über ${s.reference ?? 'Pegelnullpunkt'}`, measuredAt: s.measured_at, trend: TREND[s.trend] ?? null, classification: s.state_mnw_mhw, source: credit(answer), sourceHealth: health }; }), { now });
  return { layers: [l], rejected };
});
/** station_ring (Vertrag 1) -> Messpunkte mit Werten. */
export const stationsFromRouter = guarded('Messstellen', (answer) => {
  need(answer?.status === 'available', why(answer));
  const de = (v, d = 1) => v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d }), rejected = [], features = answer.stations.flatMap((s) => {
    const text = [num(s.temperature_c) !== null && `${de(s.temperature_c)} °C`, num(s.wind_gust_kmh) !== null && `Böe ${de(s.wind_gust_kmh, 0)} km/h`, s.precipitation_10min_mm > 0 && `${de(s.precipitation_10min_mm)} mm/10 min`].filter(Boolean).join(' · ');
    if (!text) { rejected.push({ what: s.name, reason: 'keine aktuellen Werte' }); return []; }
    return [feature({ type: 'Point', coordinates: [s.longitude, s.latitude] }, { id: s.station_id, name: s.name, condition: 'station', text, time: s.observed_at, source: credit(answer) })];
  });
  return { rejected, layers: [layer('stations', 'points', featureCollection(features), { title: 'Messstellen', source: credit(answer), semantics: 'observation', validAt: answer.observed_at })] };
});
/** precipitation_motion (Vertrag 1): Der Pfeil zeigt, was bei gleichbleibendem Zug in einer Stunde am Standort ankommt. */
export const motionFromRouter = guarded('Zugrichtung', (answer, { home, minutes = 60 }) => {
  const m = answer?.motion; need(answer?.status === 'available' && m?.status === 'ok' && m.speed_km_h > 0, m?.reason ?? why(answer));
  return { rejected: [], layers: [layer('motion', 'motion', [{ from: destination([home.lon, home.lat], (m.speed_km_h * minutes) / 60, m.from_deg), bearingDeg: (m.from_deg + 180) % 360, speedKmh: m.speed_km_h, minutes }], { title: 'Zugrichtung (aus zwei Radarbildern)', source: credit(answer), semantics: 'forecast', issuedAt: answer.observed_at })] };
});

/** Reihe für createSeriesChart: precipitation_nowcast, station_series oder Datensätze nach hydrology.v1. */
export function seriesFromRouter(a) {
  const row = (time, value, kind, issuedAt) => ({ time, value: num(value), kind, issuedAt }), list = a?.series ?? (Array.isArray(a) ? a : a?.records ?? []), r = list[0], { unit = null, reference_datum: d } = r ?? {}, own = !a?.series && !a?.source_kind;
  need(!own || list.every((x) => x.unit === unit && x.station_id === r.station_id && JSON.stringify(x.reference_datum) === JSON.stringify(d)), 'Pegelreihe mischt Messstellen, Einheiten oder Bezugshöhen');
  if (!own) return { unit: a.unit ?? unit, datum: null, source: credit(a), points: list.map((p) => (a.series ? row(p.valid_at, p.rate_mm_h, p.kind, r.valid_at) : row(p.valid_at, p.value, a.source_kind, p.model_run_at ?? p.issued_at))) };
  return { unit, datum: d?.kind === 'station_gauge_zero' ? 'Pegelnullpunkt' : d?.kind ?? null, source: r?.source_authority ?? null, points: list.filter((x) => 'value' in x).map((x) => row(x.measured_at ?? x.forecast_valid_at, x.value, { gauge_observation: 'observation', tide_prediction: 'tide' }[x.product_kind] ?? 'forecast', x.forecast_issued_at)) };
}
