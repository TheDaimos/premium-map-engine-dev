// Adapter gegen Antworten, die der veröffentlichte WeatherRouter 1.0.7 selbst gerechnet und geprüft hat (tests/contract/router.py). Werte erfunden.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { adapters, validateSources, coverageOf, classOf, tileUrl, prepareSeries, normalizeMeta } from '../../src/index.js';
import { normalizeFrame } from '../../src/synoptic/frame.js';
import { prepareWarnings } from '../../src/layers/warnings.js';
import { sampleField } from '../../src/layers/wind.js';
import { motionData } from '../../src/layers/points.js';

const A = JSON.parse(fs.readFileSync(new URL('../../fixtures/router/antworten.json', import.meta.url), 'utf8')), now = A.jetzt, clone = (v) => structuredClone(v);
const one = (r) => { assert.equal(r.layers.length, 1, JSON.stringify(r.rejected)); normalizeMeta(r.layers[0].meta); return r.layers[0]; };

test('Radar: Quellen in Router-Reihenfolge, Legende, Ausschluss und Maske werden übernommen', () => {
  const load = () => {}, l = one(adapters.radarFromRouter(A.mosaic, { load, now })), [opera, dwd] = l.data.sources;
  assert.deepEqual([l.type, opera.id, dwd.id, l.options.load === load, l.meta.quality], ['radar-tiles', 'opera/opera_rate_raster', 'dwd/radar_precipitation', true, 'ok']);
  assert.equal(opera.exclude[0].unlessNoDataOf, dwd.id); assert.equal(dwd.noData.width, 28); assert.equal(dwd.legend.unit, 'mm/h');
  validateSources(l.data);
  assert.deepEqual(classOf(dwd.legend, 255, 255, 1), { from: 5, to: 7.5, label: '5–<7.5', unit: 'mm/h' });
  assert.equal(classOf(dwd.legend, 1, 2, 3), null, 'unbekannte Farbe bleibt unbekannt');
});
test('Radar: DWD hat Vorrang, OPERA erscheint außerhalb und dort, wo der DWD nachweislich nicht gemessen hat', () => {
  const { sources } = one(adapters.radarFromRouter(A.mosaic, { now })).data, at = (id, lon, lat) => coverageOf(sources.find((s) => s.id.startsWith(id)), sources, [lon - 1e-6, lon + 1e-6], [lat + 1e-6, lat - 1e-6])[0];
  assert.deepEqual([at('opera', 9, 53), at('dwd', 9, 53)], [0, 1], 'im DWD-Gebiet nur DWD');
  assert.deepEqual([at('opera', 16, 53), at('dwd', 16, 53)], [1, 2], 'DWD ohne Messung: OPERA ergänzt');
  assert.deepEqual([at('opera', 25, 60), at('dwd', 25, 60)], [1, 0]); assert.equal(at('opera', 70, 60), 0);
});
test('Radar: Maske eines anderen Zeitpunkts, unbestätigte Abdeckung und Zugangsdaten werden nicht verwendet', () => {
  const m = clone(A.mosaic); m.layers[1].dwd_nodata_mask.valid_at = '2030-01-15T11:50:00Z';
  assert.equal(one(adapters.radarFromRouter(m, { now })).data.sources[1].noData, null);
  m.layers[0].coverage_verified = false; m.layers[1].times.stale = true;
  const r = adapters.radarFromRouter(m, { now }); assert.equal(r.layers[0].data.sources.length, 1); assert.equal(r.layers[0].meta.quality, 'stale'); assert.match(r.rejected[0].reason, /Abdeckung/);
  assert.equal(one(adapters.radarFromRouter(A.mosaic, { now: '2030-01-15T12:40:00Z' })).meta.quality, 'partial', 'eine von zwei Quellen abgelaufen');
  assert.throws(() => validateSources({ sources: [{ id: 'a', template: 'https://x/{z}/{x}/{y}.png?apikey=1', bounds: A.mosaic.viewport, attribution: 'x' }] }), /Zugangsdaten/);
  assert.equal(tileUrl('https://x/w?bbox={bbox-epsg-3857}', 1, 0, 0), 'https://x/w?bbox=-20037508.342789244,0,0,20037508.342789244');
});
test('Nicht verfügbare oder fremde Antworten ergeben keine Ebene, sondern einen Grund', () => {
  for (const [fn, answer] of [['radarFromRouter', { contract_version: 2, status: 'unavailable', layers: [] }], ['radarFromRouter', { contract_version: 9 }], ['warningsFromRouter', { status: 'unavailable', reason: 'cap_snapshot_stale' }], ['windFromRouter', { status: 'unavailable', unavailable: { code: 'wind_source_timeout' } }], ['temperatureFromRouter', null], ['synopticFromRouter', {}], ['gaugesFromRouter', { status: 'unavailable', reason: 'consent_required' }], ['stationsFromRouter', undefined], ['motionFromRouter', { status: 'available', motion: { status: 'not_assessable', reason: 'too_little_precipitation' } }], ['lightningFromRouter', null]]) {
    const r = adapters[fn](answer, { now, home: { lat: 53, lon: 8 } }); assert.equal(r.layers.length, 0, fn); assert.ok(r.rejected[0].reason?.length > 2, fn);
  }
});
test('Warnungen: Stufe, Geometrie und Texte unverändert; ohne Stufe oder Fläche keine Warnfläche', () => {
  const r = adapters.warningsFromRouter(A.warnings, { now }), l = one(r), out = prepareWarnings(l.data, l.options).features;
  assert.deepEqual(l.data.features.map((f) => [f.properties.phenomenon, f.properties.level]), [['black_ice', 3], ['wind', 2]]);
  assert.equal(l.data.features[0].geometry, A.warnings.events[0].geometry, 'dieselbe Geometrie, nicht kopiert oder geglättet');
  assert.deepEqual(r.rejected.map((x) => x.reason), ['keine amtliche Fläche geliefert', 'keine amtliche Stufe geliefert']);
  assert.deepEqual([l.meta.quality, r.status, out.length], ['partial', 'partial_geography', 2]);
  const h = adapters.warningsFromRouter(A.warnings, { now, history: true }).layers[0]; assert.equal(prepareWarnings(h.data, h.options).features.filter((f) => f.properties.status === 'expired').length, 1);
});
test('Blitze: „Wolke“ oder „Boden oder unbestimmt“ wird nie zu einem Blitztyp', () => {
  const l = one(adapters.lightningFromRouter(A.lightning, { now, home: { lat: 53, lon: 8 } }));
  assert.equal(l.data.features.length, 3); assert.ok(l.data.features.every((f) => f.properties.strikeType === undefined && Number.isFinite(f.properties.time)));
});
test('Wind und Temperatur: Zeile 0 wird Norden, fehlende Knoten bleiben Lücken, Kelvin wird Celsius', () => {
  const w = one(adapters.windFromRouter(A.wind, { now })), g = A.wind.frame.grid;
  assert.deepEqual([w.data.west, w.data.north, w.data.v[0], w.data.v.at(-1)], [6, 54, 6, 0]); assert.equal(w.data.v[(w.data.height - 1) * w.data.width], null, 'maskierter Südwestknoten');
  assert.equal(sampleField(w.data, g.longitudes[4], g.latitudes[5])[1], 5, 'Knotenwert am Knoten');
  const t = one(adapters.temperatureFromRouter(A.temperature, { now })), f = normalizeFrame(t.data).temperature;
  assert.ok(Math.abs(f.values[0] - 2.85) < 1e-9); assert.equal(f.west, 5.75); assert.equal(t.id, 'temperature'); assert.equal(t.meta.semantics, 'forecast');
});
test('Synoptik: jede Antwort eigene Ebene; Seite nur bei Freigabe, Modellzentren als abgeleitet', () => {
  const r = A.synoptic.map((a) => adapters.synopticFromRouter(a, { now }));
  assert.deepEqual(r.map((x) => x.layers[0].id), ['synoptic-isobars', 'synoptic-centers', 'synoptic-fronts']);
  const [iso, cen, fro] = r.map((x) => normalizeFrame(x.layers[0].data));
  assert.deepEqual(iso.isobars.map((l) => l.level), [1008, 1008, 1004]); assert.equal(iso.kind, 'forecast');
  assert.ok(cen.centers.every((c) => c.derived)); assert.deepEqual(fro.fronts.map((f) => f.side), [null, 'right']); assert.equal(fro.kind, 'analysis'); assert.match(r[2].rejected[0].reason, /Zugseite/);
});
test('Pegel, Stationen, Zugrichtung', () => {
  const g = one(adapters.gaugesFromRouter(A.gauges, { now })), by = (w) => g.data.features.find((f) => f.properties.water === w).properties;
  assert.deepEqual([by('WESER').level, by('WESER').trend, by('ELBE').level, by('ELBE').sourceHealth], [512, 'rising', null, 'error']); assert.equal(by('HUNTE').datum, 'über Pegelnullpunkt');
  const s = adapters.stationsFromRouter(A.stations); assert.equal(one(s).data.features[0].properties.text, '-1,4 °C · Böe 38 km/h · 0,3 mm/10 min'); assert.equal(s.rejected.length, 1);
  const m = one(adapters.motionFromRouter(A.motion, { home: { lat: 53, lon: 9 } })), tip = motionData(m.data).features.find((f) => f.properties.part === 'label').geometry.coordinates;
  assert.equal(m.data[0].bearingDeg, 90); assert.ok(Math.hypot(tip[0] - 9, tip[1] - 53) < 0.02, 'Pfeilspitze am Standort');
});
test('Ganglinie: Messung, Gezeiten und Prognose getrennt; Lücke bleibt, Prognose braucht Ausgabezeit, keine gemischten Bezüge', () => {
  const s = adapters.seriesFromRouter(A.hydrology), p = prepareSeries(s), by = Object.fromEntries(p.lines.map((l) => [l.kind, l]));
  assert.deepEqual([s.unit, s.datum, Object.keys(by).sort().join()], ['cm', 'Pegelnullpunkt', 'forecast,observation,tide']); assert.equal(by.observation.parts.length, 2, 'Messlücke unterbricht die Linie');
  assert.ok(by.forecast.issuedAt < now);
  assert.equal(prepareSeries({ unit: 'cm', points: [{ time: now, value: 1, kind: 'forecast' }] }).rejected[0].reason, 'Prognose ohne Ausgabezeit');
  const mixed = clone(A.hydrology); mixed[3].reference_datum = { kind: 'NHN', identity: 'x' }; assert.throws(() => adapters.seriesFromRouter(mixed), /Bezugshöhen/);
  const n = prepareSeries(adapters.seriesFromRouter(A.nowcast)); assert.equal(n.lines.find((l) => l.kind === 'forecast').parts.length, 2, 'fehlender Nowcast-Wert bleibt Lücke');
});
test('Weather Station: alle Antworten in einem Aufruf, Fehlendes benannt', () => {
  const r = adapters.fromWeatherStation({ station: { lat: 53, lon: 8.5 }, radiusKm: 80, now, answers: { mosaic: A.mosaic, warnings: A.warnings, stations: A.stations, gauges: A.gauges, motion: A.motion, wind: { status: 'unavailable', reason: 'provider_disabled' }, temperature: A.temperature, synoptic: A.synoptic }, lightning: { radii: { storm: 40, danger: 10 }, strikes: [] } });
  assert.deepEqual(r.layers.map((l) => l.id), ['radar', 'warnings', 'stations', 'gauges', 'motion', 'temperature', 'synoptic-isobars', 'synoptic-centers', 'synoptic-fronts', 'lightning']);
  assert.equal(new Set(r.layers.map((l) => l.id)).size, r.layers.length); assert.ok(r.rejected.some((x) => x.what === 'Windfeld' && x.reason === 'provider_disabled'));
  assert.deepEqual([r.reference, r.radii], [[8.5, 53], { observation: 80, storm: 40, danger: 10 }]);
});
