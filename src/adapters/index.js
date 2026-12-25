// Adapter: wandeln Anwendungsdaten in PME-Layerdaten. Keine Abrufe, keine Bewertung.
// Die WeatherRouter-Formen sind noch NICHT an echten Antworten geprüft (siehe docs/ADAPTER.md).
import { feature, featureCollection, assertLngLat } from '../core/geo.js';
import { normalizeMeta } from '../core/contract.js';
import { normalizeFrame } from '../synoptic/frame.js';

/** Stationsliste [{lat,lon,...}] -> Punkt-FeatureCollection. */
export function stationsToPoints(list = [], semantics = 'observation') {
  return featureCollection(list.filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lon))
    .map((s, i) => { const { lat, lon, ...rest } = s; return feature({ type: 'Point', coordinates: assertLngLat([lon, lat]) }, { semantics, ...rest }, i); }));
}

/** Rate aus 10-Minuten-Summe nur ausdrücklich und benannt umrechnen. */
export function mmPer10MinToRate(mm) { return Number.isFinite(mm) ? mm * 6 : null; }

export function layerSpec(type, data, meta, options) { return { type, data, meta: normalizeMeta(meta), ...(options ? { options } : {}) }; }

// ---------------------------------------------------------------------------------------------
// Beispieladapter. Jeder nimmt eine hier festgelegte, neutrale Form an und liefert Ebenen für addLayer().
// Die Anwendung bildet ihre internen Daten auf diese Form ab; PME kennt weder Home Assistant noch private Feldnamen.
// Rückgabe: { reference?, radii?, layers: [{ id, type, data, meta, options }], rejected: [{ what, reason }] }
// ---------------------------------------------------------------------------------------------
const finite = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const place = (p) => (finite(p?.lat) !== null && finite(p?.lon) !== null ? assertLngLat([p.lon, p.lat]) : null);
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined && o[k] !== null).map((k) => [k, o[k]]));
const semanticsOf = (o, fallback) => (o.simulated ? 'simulation' : fallback);

/**
 * GewitterRadar: { home:{lat,lon}, radii:{observation,storm,danger}, profile, grouped, now, replay, aura,
 *   strikes:[{ id, lat, lon, firstSeen (ms), distance?, danger?, strikeType?: 'ic'|'cc'|'cg', cloudId?, cloudIds?, to?, ground? }], source, quality }
 * strikeType und Zuordnungen nur weitergeben, wenn die Quelle sie ausdrücklich liefert. Fehlt der Typ, bleibt er unbekannt.
 * firstSeen, distance und die Radien entsprechen den Begriffen der GewitterRadar-Karte.
 */
export function fromGewitterRadar(input) {
  const rejected = [], home = place(input.home);
  const features = (input.strikes ?? []).flatMap((s) => {
    const at = place(s);
    if (!at || finite(s.firstSeen) === null || s.id === undefined) { rejected.push({ what: `Blitz ${s.id ?? '?'}`, reason: 'Ort, Zeit oder ID fehlt' }); return []; }
    return [feature({ type: 'Point', coordinates: at }, { id: String(s.id), time: s.firstSeen, ...(finite(s.distance) !== null ? { distance: s.distance } : {}), ...(typeof s.danger === 'boolean' ? { danger: s.danger } : {}), ...pick(s, ['strikeType', 'cloudId', 'cloudIds', 'to', 'ground']) })];
  });
  return {
    ...(home ? { reference: home } : {}), ...(input.radii ? { radii: { ...input.radii, ...(input.aura !== undefined ? { aura: input.aura } : {}) } } : {}),
    layers: [{ id: 'lightning', ...layerSpec('lightning', featureCollection(features), { title: 'Blitze', source: input.source ?? 'Anwendung', semantics: semanticsOf(input, 'observation'), quality: input.quality, validAt: input.now }, {
      now: input.now, profile: input.profile ?? 'classic', mode: input.mode ?? (input.grouped === false ? 'single' : 'cluster'), phase: input.simulated ? 'simulation' : input.replay ? 'replay' : 'live',
    }) }],
    rejected,
  };
}

/**
 * Weather Station Premium: { station:{lat,lon}, radiusKm, now, warnings: GeoJSON, warningSource, stations:[{lat,lon,condition,name,time}],
 *   gauges:[…siehe gaugesToLayer], radar: Raster, radarMeta:{source,validAt,quality,coverage} }
 */
export function fromWeatherStation(input) {
  const layers = [], rejected = [], home = place(input.station);
  if (input.radar) layers.push({ id: 'precip', ...layerSpec('precipitation', input.radar, { title: 'Niederschlag (mm/h)', semantics: semanticsOf(input, 'observation'), ...input.radarMeta }, { mode: 'soft' }) });
  if (input.warnings) {
    for (const f of input.warnings.features ?? []) if (!f.geometry) rejected.push({ what: `Warnung ${f.properties?.id ?? '?'}`, reason: 'keine amtliche Fläche geliefert – wird nicht als Kreis ersetzt' });
    layers.push({ id: 'warnings', ...layerSpec('warnings', input.warnings, { title: 'Amtliche Warnungen', source: input.warningSource, semantics: semanticsOf(input, 'official_warning'), quality: rejected.length ? 'partial' : 'ok' }, { now: input.now }) });
  }
  if (input.stations) layers.push({ id: 'points', ...layerSpec('points', stationsToPoints(input.stations), { title: 'Messstellen', semantics: semanticsOf(input, 'observation') }) });
  if (input.gauges) { const g = gaugesToLayer(input.gauges, { now: input.now, simulated: input.simulated }); layers.push(g.layer); rejected.push(...g.rejected); }
  return { ...(home ? { reference: home } : {}), ...(input.radiusKm ? { radii: { observation: input.radiusKm } } : {}), layers, rejected };
}

/** Weather Station PRO: wie Premium, zusätzlich Blitze, Wind, Zugrichtung und amtlich zugeordnete Gewässerabschnitte. */
export function fromWeatherStationPro(input) {
  const out = fromWeatherStation(input);
  if (input.lightning) {
    const l = fromGewitterRadar({ now: input.now, simulated: input.simulated, home: input.station, ...input.lightning });
    out.layers.push(...l.layers); out.rejected.push(...l.rejected);
    if (l.radii) out.radii = { ...out.radii, ...l.radii };
  }
  if (input.wind) out.layers.push({ id: 'wind', ...layerSpec('wind-arrows', stationsToPoints(input.wind), { title: 'Wind', semantics: semanticsOf(input, 'observation') }) });
  if (input.windField) out.layers.push({ id: 'windflow', ...layerSpec('wind-flow', input.windField, { title: 'Windströmung', semantics: semanticsOf(input, 'forecast') }) });
  if (input.motion) out.layers.push({ id: 'motion', ...layerSpec('motion', input.motion, { title: 'Zugrichtung', semantics: semanticsOf(input, 'forecast') }) });
  if (input.sections) out.layers.push({ id: 'sections', ...layerSpec('water-sections', input.sections, { title: 'Gewässerabschnitte', semantics: semanticsOf(input, 'official_warning') }) });
  return out;
}

const HEALTH = { ok: 'ok', fresh: 'ok', stale: 'stale', partial: 'partial', missing: 'missing', error: 'missing' };
/**
 * Synoptik: Frame laut src/synoptic/frame.js. Ungültige Angaben (Stationsdruck, falsche Einheit, fehlender Lauf) werden abgelehnt, nicht geraten.
 */
export function synopticToLayer(frame, { simulated = false, options } = {}) {
  let f;
  try { f = normalizeFrame(frame); } catch (error) { return { layers: [], rejected: [{ what: frame?.product ?? 'Synoptik', reason: error.message }] }; }
  const rejected = f.fronts.filter((x) => !x.side).map((x) => ({ what: `Front ${x.id}`, reason: 'Zugseite fehlt – neutrale Linie ohne Symbole' }));
  return { layers: [{ id: 'synoptic', ...layerSpec('synoptic', frame, { title: f.product || 'Synoptik', source: f.source, semantics: semanticsOf({ simulated }, f.kind === 'forecast' ? 'forecast' : 'observation'), quality: f.quality, validAt: f.validTime, issuedAt: f.runTime, coverage: f.coverage }, options) }], rejected };
}

/**
 * WeatherRouter-Daten in neutraler Form: { fields: [{ kind:'precipitation_rate', grid, validAt, issuedAt?, provider, health, coverage, forecast? }] }.
 * Die Anwendung übersetzt die Antwort des Routers in diese Form; Providerwahl, Frische und Fallback bleiben beim Router.
 */
export function fromWeatherRouter({ fields = [], simulated = false }) {
  const layers = [], rejected = [];
  fields.forEach((f, i) => {
    if (f.kind === 'synoptic') { const s = synopticToLayer(f.frame, { simulated }); layers.push(...s.layers); rejected.push(...s.rejected); return; }
    if (f.kind !== 'precipitation_rate') { rejected.push({ what: f.kind ?? `Feld ${i}`, reason: 'keine passende Ebene' }); return; }
    if (f.grid?.unit !== 'mm/h') { rejected.push({ what: 'precipitation_rate', reason: `Einheit ${f.grid?.unit ?? 'fehlt'} statt mm/h` }); return; }
    layers.push({ id: `precip${layers.length || ''}`, ...layerSpec('precipitation', f.grid, { title: 'Niederschlag (mm/h)', source: f.provider, semantics: semanticsOf({ simulated }, f.forecast ? 'forecast' : 'observation'), quality: HEALTH[f.health] ?? 'partial', validAt: f.validAt, issuedAt: f.issuedAt, coverage: f.coverage }) });
  });
  return { layers, rejected };
}

/**
 * Pegel: [{ id, name, lat, lon, water, level, unit, datum, measuredAt, trend?, forecast?, forecastAt?, classification?, source, sourceHealth }].
 * Ohne Einheit oder Bezug erscheint „kein Wert“. Aus Pegeln entstehen nie Flächen oder Linien.
 */
export function gaugesToLayer(list, { now = Date.now(), simulated = false, staleMinutes = 90 } = {}) {
  const rejected = [], t = new Date(now).getTime();
  const features = list.flatMap((g) => {
    const at = place(g);
    if (!at) { rejected.push({ what: `Pegel ${g.name ?? g.id ?? '?'}`, reason: 'kein Ort' }); return []; }
    const age = g.measuredAt ? (t - new Date(g.measuredAt).getTime()) / 60000 : Infinity;
    const { lat, lon, measuredAt, ...rest } = g;
    return [feature({ type: 'Point', coordinates: at }, { ...rest, time: measuredAt ?? null, stale: !(age <= staleMinutes) })];
  });
  const stale = features.length > 0 && features.every((f) => f.properties.stale);
  return { layer: { id: 'gauges', ...layerSpec('gauges', featureCollection(features), { title: 'Pegel', source: list[0]?.source, semantics: semanticsOf({ simulated }, 'observation'), quality: !features.length ? 'missing' : stale ? 'stale' : 'ok' }, { stale }) }, rejected };
}

/**
 * PEGELONLINE (WSV) REST v2, bereits von der Anwendung oder dem Router geladene Stationsliste
 * (stations.json?includeTimeseries=true&includeCurrentMeasurement=true). Feldnamen laut Dokumentation; noch nicht an einer Live-Antwort geprüft.
 * stateMnwMhw beschreibt nur die Lage zu Mittelwerten und ist KEINE Hochwasserwarnung.
 */
export function pegelonlineToGauges(stations = []) {
  return stations.map((s) => {
    const w = (s.timeseries ?? []).find((x) => x.shortname === 'W'), m = w?.currentMeasurement, usable = m && !['commented', 'unknown'].includes(m.stateMnwMhw);
    return {
      id: s.uuid, name: s.longname ?? s.shortname, lat: s.latitude, lon: s.longitude, water: s.water?.longname ?? s.water?.shortname ?? null,
      level: usable ? m.value : null, unit: w?.unit ?? null, datum: w ? 'über Pegelnull' : null, measuredAt: m?.timestamp ?? null,
      classification: m?.stateMnwMhw ?? null, source: 'WSV / PEGELONLINE', sourceHealth: !m ? 'missing' : m.stateMnwMhw === 'out-dated' ? 'stale' : usable ? 'ok' : 'error',
    };
  });
}

/** Überträgt ein Adapterergebnis auf eine Karte: vorhandene Ebenen werden aktualisiert, nicht neu aufgebaut. */
export function applyAdapted(map, { reference, radii, layers }) {
  if (reference) map.setReference(reference);
  if (radii) map.setRadii(radii);
  for (const { id, ...spec } of layers) map[map.hasLayer(id) ? 'updateLayer' : 'addLayer'](id, spec);
}
