import test from 'node:test';
import assert from 'node:assert/strict';
import { adapters } from '../../src/index.js';

const now = Date.UTC(2026, 0, 1, 12);

test('GewitterRadar: IDs, Zeiten, Entfernung und Gefahr bleiben erhalten, Unvollständiges wird gemeldet', () => {
  const r = adapters.fromGewitterRadar({ home: { lat: 53, lon: 8 }, radii: { observation: 120, storm: 45, danger: 15 }, profile: 'late', now, strikes: [{ id: 7, lat: 53, lon: 8, firstSeen: now, distance: 3, danger: true }, { id: 8, lat: 53, lon: 8 }] });
  const [l] = r.layers;
  assert.deepEqual(l.data.features[0].properties, { id: '7', time: now, distance: 3, danger: true });
  assert.deepEqual([l.options.mode, l.options.profile, l.options.phase, l.meta.semantics], ['cluster', 'late', 'live', 'observation']);
  assert.equal(r.rejected.length, 1);
  assert.equal(adapters.fromGewitterRadar({ now, replay: true, strikes: [] }).layers[0].options.phase, 'replay');
});

test('Weather Station: Simulation bleibt Simulation; Abschnitte werden durchgereicht', () => {
  const r = adapters.fromWeatherStation({ simulated: true, station: { lat: 53, lon: 8 }, radiusKm: 80, now, lightning: { radii: { storm: 40, danger: 10 }, strikes: [] }, sections: { features: [] } });
  assert.deepEqual(r.layers.map((l) => l.id).sort(), ['lightning', 'sections']);
  assert.ok(r.layers.every((l) => l.meta.simulated));
});
