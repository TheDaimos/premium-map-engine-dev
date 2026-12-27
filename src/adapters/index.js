// Adapter: wandeln Anwendungsdaten in PME-Layerdaten. Keine Abrufe, keine Bewertung.
import { feature, featureCollection, assertLngLat } from '../core/geo.js';
import { normalizeMeta } from '../core/contract.js';
import { normalizeFrame } from '../synoptic/frame.js';
import { gaugesFromRouter, motionFromRouter, radarFromRouter, stationsFromRouter, synopticFromRouter, temperatureFromRouter, warningsFromRouter, windFromRouter } from './router.js';

export function stationsToPoints(list = [], semantics = 'observation') {
  return featureCollection(list.filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lon))
    .map((s, i) => { const { lat, lon, ...rest } = s; return feature({ type: 'Point', coordinates: assertLngLat([lon, lat]) }, { semantics, ...rest }, i); }));
}

export function layerSpec(type, data, meta, options) { return { type, data, meta: normalizeMeta(meta), ...(options ? { options } : {}) }; }

// Rückgabe aller Adapter: { reference?, radii?, layers: [{ id, type, data, meta, options }], rejected: [{ what, reason }] }. Formen: docs/ADAPTER.md
const finite = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const place = (p) => (finite(p?.lat) !== null && finite(p?.lon) !== null ? assertLngLat([p.lon, p.lat]) : null);
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined && o[k] !== null).map((k) => [k, o[k]]));
const semanticsOf = (o, fallback) => (o.simulated ? 'simulation' : fallback);

/** strikes: [{ id, lat, lon, firstSeen (ms), … }]. strikeType und Zuordnungen nur weitergeben, wenn die Quelle sie ausdrücklich liefert. */
export function fromGewitterRadar(input) {
  const rejected = [], home = place(input.home);
  const features = (input.strikes ?? []).flatMap((s) => {
    const at = place(s);
    if (!at || finite(s.firstSeen) === null || s.id === undefined) { rejected.push({ what: `Blitz ${s.id ?? '?'}`, reason: 'Ort, Zeit oder ID fehlt' }); return []; }
    return [feature({ type: 'Point', coordinates: at }, { id: String(s.id), time: s.firstSeen, ...(finite(s.distance) !== null ? { distance: s.distance } : {}), ...(typeof s.danger === 'boolean' ? { danger: s.danger } : {}), ...pick(s, ['strikeType', 'cloudId', 'cloudIds', 'to', 'ground']) })];
  });
  return {
    ...(home ? { reference: home } : {}), ...(input.radii ? { radii: { ...input.radii, ...(input.aura !== undefined ? { aura: input.aura } : {}) } } : {}),
    layers: [{ id: 'lightning', ...layerSpec('lightning', { ...featureCollection(features), ...(input.activity ? { activity: input.activity } : {}) }, { title: 'Blitze', source: input.source ?? 'Anwendung', semantics: semanticsOf(input, 'observation'), quality: input.quality, validAt: input.now }, {
      now: input.now, profile: input.profile ?? 'classic', mode: input.mode ?? 'cluster', grouped: input.grouped ?? input.mode !== 'single', phase: input.simulated ? 'simulation' : input.replay ? 'replay' : 'live',
    }) }],
    rejected,
  };
}

/**
 * Blitzereignisse aus Zuständen von Home Assistant (geo_location der Blitzortung oder gleich gebaute). Die Anwendung übergibt hass.states; hier wird nichts abgerufen.
 * Entfernung und Richtung aus den Attributen gelten für den HA-Standort und bleiben deshalb unbeachtet. Sensoren ohne Ort ergeben kein Ereignis.
 */
export function strikesFromHomeAssistant(states, { match = /^geo_location\.lightning_strike/ } = {}) {
  const strikes = [], rejected = [];
  for (const [id, s] of Object.entries(states ?? {})) {
    if (!match.test(id)) continue;
    const a = s.attributes ?? {}, time = Date.parse(a.publication_date ?? s.last_changed ?? s.last_updated ?? '');
    if (finite(a.latitude) === null || finite(a.longitude) === null || !Number.isFinite(time)) { rejected.push({ what: `Blitz ${id}`, reason: 'Ort oder Zeit fehlt' }); continue; }
    strikes.push({ id, lat: a.latitude, lon: a.longitude, firstSeen: time });
  }
  return { strikes, rejected };
}

/** Weather Station: Antworten des WeatherRouter und eigene Daten; layers = fertige eigene Ebenen. */
export function fromWeatherStation({ station, radiusKm, now = Date.now(), load, answers: a = {}, lightning, sections, layers = [], simulated = false }) {
  const parts = [
    a.mosaic && radarFromRouter(a.mosaic, { load, now }), a.warnings && warningsFromRouter(a.warnings, { now }), a.stations && stationsFromRouter(a.stations), a.gauges && gaugesFromRouter(a.gauges, { now }), a.motion && motionFromRouter(a.motion, { home: station }),
    a.wind && windFromRouter(a.wind, { now }), a.temperature && temperatureFromRouter(a.temperature, { now }), ...(a.synoptic ?? []).map((x) => synopticFromRouter(x, { now })), lightning && fromGewitterRadar({ now, home: station, simulated, ...lightning }),
    sections && { layers: [{ id: 'sections', ...layerSpec('water-sections', sections, { title: 'Gewässerabschnitte', semantics: 'official_warning' }) }] }, { layers },
  ].filter(Boolean), home = place(station);
  const out = { ...(home ? { reference: home } : {}), radii: { ...(radiusKm ? { observation: radiusKm } : {}), ...parts.find((p) => p.radii)?.radii }, layers: parts.flatMap((p) => p.layers), rejected: parts.flatMap((p) => p.rejected ?? []) };
  return simulated ? asSimulation(out) : out;
}
/** Testdaten im Format echter Antworten erscheinen nie als Messung. */
export const asSimulation = (r) => ({ ...r, layers: r.layers.map((l) => ({ ...l, meta: { ...l.meta, semantics: 'simulation', simulated: true } })) });

/** Ungültige Angaben (Stationsdruck, falsche Einheit, fehlender Lauf) werden abgelehnt, nicht geraten. */
export function synopticToLayer(frame, { simulated = false, options } = {}) {
  let f;
  try { f = normalizeFrame(frame); } catch (error) { return { layers: [], rejected: [{ what: frame?.product ?? 'Synoptik', reason: error.message }] }; }
  const rejected = f.fronts.filter((x) => !x.side).map((x) => ({ what: `Front ${x.id}`, reason: 'Zugseite fehlt – neutrale Linie ohne Symbole' }));
  return { layers: [{ id: 'synoptic', ...layerSpec('synoptic', frame, { title: f.product || 'Synoptik', source: f.source, semantics: semanticsOf({ simulated }, f.kind === 'forecast' ? 'forecast' : 'observation'), quality: f.quality, validAt: f.validTime, issuedAt: f.runTime, coverage: f.coverage }, options) }], rejected };
}

/** Ohne Einheit oder Bezug erscheint „kein Wert“. Aus Pegeln entstehen nie Flächen oder Linien. */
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

const applied = new WeakMap();
/** Was in derselben Gruppe jetzt fehlt, verschwindet: kein altes Bild ohne Quelle. */
export function applyAdapted(map, { reference, radii, layers }, group = '') {
  const groups = applied.get(map) ?? {}, ids = layers.map((l) => l.id);
  for (const id of groups[group] ?? []) if (!ids.includes(id)) map.removeLayer(id);
  applied.set(map, { ...groups, [group]: ids });
  if (reference) map.setReference(reference);
  if (radii) map.setRadii(radii);
  for (const { id, ...spec } of layers) map[map.hasLayer(id) ? 'updateLayer' : 'addLayer'](id, spec);
}
export * from './router.js';
