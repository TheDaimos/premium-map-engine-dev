import test from 'node:test';
import assert from 'node:assert/strict';
import { adapters } from '../../src/index.js';

const now = Date.UTC(2026, 0, 1, 12), grid = { west: 8, east: 9, south: 53, north: 54, width: 1, height: 1, values: [2], unit: 'mm/h' };

test('GewitterRadar: IDs, Zeiten, Entfernung und Gefahr bleiben erhalten, Unvollständiges wird gemeldet', () => {
  const r = adapters.fromGewitterRadar({ home: { lat: 53, lon: 8 }, radii: { observation: 120, storm: 45, danger: 15 }, profile: 'late', now, strikes: [{ id: 7, lat: 53, lon: 8, firstSeen: now, distance: 3, danger: true }, { id: 8, lat: 53, lon: 8 }] });
  const [l] = r.layers;
  assert.deepEqual(l.data.features[0].properties, { id: '7', time: now, distance: 3, danger: true });
  assert.deepEqual([l.options.mode, l.options.profile, l.options.phase, l.meta.semantics], ['cluster', 'late', 'live', 'observation']);
  assert.equal(r.rejected.length, 1);
  assert.equal(adapters.fromGewitterRadar({ now, replay: true, strikes: [] }).layers[0].options.phase, 'replay');
});

test('WSP: Warnung ohne Fläche wird gemeldet, nie durch einen Kreis ersetzt', () => {
  const r = adapters.fromWeatherStation({ station: { lat: 53, lon: 8 }, now, warnings: { features: [{ type: 'Feature', geometry: null, properties: { id: 'w' } }] }, radar: grid, radarMeta: { source: 'X', quality: 'partial' } });
  assert.equal(r.rejected.length, 1);
  assert.equal(r.layers.find((l) => l.id === 'warnings').meta.quality, 'partial');
  assert.equal(r.layers.find((l) => l.id === 'warnings').data.features[0].geometry, null);
});

test('WSP PRO bündelt Blitze, Wind und Abschnitte; Simulation bleibt Simulation', () => {
  const r = adapters.fromWeatherStationPro({ simulated: true, station: { lat: 53, lon: 8 }, radiusKm: 80, now, lightning: { radii: { storm: 40, danger: 10 }, strikes: [] }, wind: [{ lat: 53, lon: 8, fromDeg: 90, speedKmh: 20 }], sections: { features: [] } });
  assert.deepEqual(r.layers.map((l) => l.id), ['lightning', 'wind', 'sections']);
  assert.ok(r.layers.every((l) => l.meta.simulated));
  assert.deepEqual(r.radii, { observation: 80, storm: 40, danger: 10 });
});

test('WeatherRouter: Einheit und Zustand werden geprüft, Unbekanntes abgelehnt', () => {
  const r = adapters.fromWeatherRouter({ fields: [{ kind: 'precipitation_rate', grid, provider: 'P', health: 'stale', validAt: now }, { kind: 'precipitation_rate', grid: { ...grid, unit: 'mm' } }, { kind: 'temperature' }] });
  assert.deepEqual([r.layers.length, r.layers[0].meta.quality, r.rejected.length], [1, 'stale', 2]);
});

test('PEGELONLINE: gestörter Wert entfällt, Zustand wird nicht zur Warnung', () => {
  const s = (state) => ({ uuid: 'u', longname: 'TEST', latitude: 53, longitude: 8, water: { longname: 'WESER' }, timeseries: [{ shortname: 'W', unit: 'cm', currentMeasurement: { timestamp: '2026-01-01T11:45:00+00:00', value: 512, stateMnwMhw: state } }] });
  const [ok, bad] = adapters.pegelonlineToGauges([s('high'), s('commented')]);
  assert.deepEqual([ok.level, ok.sourceHealth, bad.level, bad.sourceHealth], [512, 'ok', null, 'error']);
  const { layer } = adapters.gaugesToLayer([ok, bad], { now });
  assert.equal(layer.type, 'gauges');
  assert.ok(layer.data.features.every((f) => f.geometry.type === 'Point' && f.properties.level !== undefined));
});
