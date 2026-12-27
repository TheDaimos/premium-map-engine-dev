// Fachliche Sperren: diese Tests dürfen nicht "angepasst" werden, um Grafikwünsche zu erfüllen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareWarnings } from '../../src/layers/warnings.js';
import { prepareSections, prepareGauges } from '../../src/layers/hydrology.js';
import { preparePoints } from '../../src/layers/points.js';
import { toMercator, toMercatorSmooth, noDataPoints, renderPrecise, renderSoft, renderSmooth, blendColor, validateGrid } from '../../src/layers/raster-field.js';
import { validateCloudAreas } from '../../src/layers/cloud-model.js';
import { prepareStrikes } from '../../src/layers/lightning.js';
import { createTimeMachine } from '../../src/core/time-machine.js';

const poly = { type: 'Polygon', coordinates: [[[8, 53], [9, 53], [9, 54], [8, 53]]] };
const line = { type: 'LineString', coordinates: [[8, 53], [8.5, 53.3]] };
const f = (geometry, properties) => ({ type: 'Feature', geometry, properties });
const fc = (...features) => ({ type: 'FeatureCollection', features });
const now = '2026-01-15T12:00:00Z';

test('keine Warnung aus fehlenden oder unvollständigen Daten', () => {
  assert.equal(prepareWarnings(undefined).features.length, 0);
  assert.equal(prepareWarnings(fc(f(poly, {}), f(poly, { level: 9 }), f({ type: 'Point', coordinates: [8, 53] }, { level: 3 })), { now }).features.length, 0);
});

test('amtliche Geometrie bleibt unverändert, Eingabe wird nicht mutiert', () => {
  const input = fc(f(poly, { level: 3, phenomenon: 'black_ice' }));
  const copy = structuredClone(input);
  const out = prepareWarnings(input, { now });
  assert.deepEqual(out.features[0].geometry, copy.features[0].geometry);
  assert.deepEqual(input, copy);
});

test('angekündigt, aktiv und abgelaufen werden unterschieden', () => {
  const at = (onset, expires) => prepareWarnings(fc(f(poly, { level: 1, onset, expires })), { now }).features[0]?.properties.status;
  assert.equal(at('2026-01-15T13:00:00Z', '2026-01-15T14:00:00Z'), 'announced');
  assert.equal(at('2026-01-15T11:00:00Z', '2026-01-15T14:00:00Z'), 'active');
  assert.equal(at('2026-01-15T09:00:00Z', '2026-01-15T10:00:00Z'), undefined);
});

test('keine Gewässerlinie ohne amtliche Grundlage', () => {
  const out = prepareSections(fc(
    f(line, { status: 'confirmed' }),
    f(line, { status: 'confirmed', basis: 'gauge_reading' }),
    f(line, { status: 'possible', basis: 'official_warning' }),
    f(line, { status: 'confirmed', basis: 'official_warning' }),
  ));
  assert.equal(out.features.length, 1);
});

test('Pegelwert nur mit Einheit und Bezug; Punkt erzeugt nie eine Linie oder Fläche', () => {
  const p = { type: 'Point', coordinates: [8, 53] };
  const out = prepareGauges(fc(f(p, { level: 700 }), f(p, { level: 700, unit: 'cm', datum: 'PNP' })));
  assert.equal(out.features[0].properties.text, 'kein Wert');
  assert.match(out.features[1].properties.text, /700 cm/);
  for (const x of [...out.features, ...preparePoints(fc(f(p, { condition: 'ice' }))).features]) assert.equal(x.geometry.type, 'Point');
});

const grid = { west: 8, south: 53, east: 9, north: 54, width: 20, height: 20, unit: 'mm/h', values: Array.from({ length: 400 }, (_, i) => { const x = i % 20, y = (i / 20) | 0; return x >= 15 ? null : x > 5 && x < 10 && y > 5 && y < 10 ? 7 : 0; }) };

test('Summen (mm) werden nicht als Rate angenommen', () => {
  assert.throws(() => validateGrid({ ...grid, unit: 'mm' }), /mm\/h/);
});

test('Weich: Kern identisch, außen Saum, nichts in Gebiete ohne Abdeckung', () => {
  const field = toMercator(grid, 4);
  const before = Float32Array.from(field.values);
  const precise = renderPrecise(field), soft = renderSoft(field, { radius: 5 });
  let halo = 0;
  for (let i = 0; i < field.values.length; i++) {
    const a = i * 4 + 3;
    if (precise[a]) assert.deepEqual([...soft.subarray(i * 4, i * 4 + 4)], [...precise.subarray(i * 4, i * 4 + 4)]);
    else if (soft[a]) { halo++; assert.equal(field.mask[i], 1); }
  }
  assert.ok(halo > 100, 'beide Modi müssen sich sichtbar unterscheiden');
  assert.deepEqual(field.values, before);
});

test('stilisierte Wolken nehmen keine Höhen an', () => {
  assert.throws(() => validateCloudAreas({ areas: [{ center: [8, 53], radiusKm: 10, heightM: 3000 }] }), /stilisiert/);
});

test('Gefahr bei Blitzen kommt nur aus der Anwendung; Zukunft wird nicht gezeigt', () => {
  const p = { type: 'Point', coordinates: [8, 53] };
  const out = prepareStrikes(fc(f(p, { time: '2026-01-15T11:58:00Z' }), f(p, { time: '2026-01-15T12:05:00Z' }), f(p, {})), { now });
  assert.equal(out.features.length, 1);
  assert.equal(out.features[0].properties.danger, 0);
});

test('Datenlücke bleibt Lücke', () => {
  const t = createTimeMachine({ now }); t.addSource('r', { maxAgeMs: 15 * 60000, frames: ['10:00', '11:50'].map((h, i) => ({ kind: 'observation', validTime: `2026-01-15T${h}:00Z`, data: i + 1 })) });
  assert.deepEqual([t.at('r', '2026-01-15T11:00:00Z').frame, t.at('r', '2026-01-15T11:00:00Z').status], [null, 'gap']);
  assert.equal(t.at('r', now).frame.data, 2);
});

test('Geglättet: Abdeckung gleich, nass bleibt nass, keine höheren Werte, Zellmitten erhalten', () => {
  const raw = toMercator(grid, 5), smooth = toMercatorSmooth(grid, 5);
  assert.deepEqual(smooth.mask, raw.mask);
  for (let i = 0; i < raw.values.length; i++) {
    if (raw.values[i] >= 0.1) assert.ok(smooth.values[i] >= 0.1);
    assert.ok(smooth.values[i] <= 7);
    if (!raw.mask[i]) assert.equal(smooth.values[i], 0);
  }
  const centre = (7 * 5 + 2) * smooth.width + 7 * 5 + 2;
  assert.ok(Math.abs(smooth.values[centre] - 7) < 0.3);
  assert.equal(grid.values[7 * 20 + 7], 7);
});

test('„Keine Daten“ wird nur in Gebieten ohne Abdeckung beschriftet', () => {
  const points = noDataPoints(grid, 0.1, 0.1).features;
  assert.ok(points.length > 0);
  for (const p of points) assert.ok(p.geometry.coordinates[0] >= 8.75);
});

test('Geglättete Ausgabe: nichts ohne Abdeckung, belegter Niederschlag bleibt sichtbar, schwacher Rand läuft aus', () => {
  const field = toMercatorSmooth(grid, 5), out = renderSmooth(field, { radius: 3 });
  for (let i = 0; i < field.values.length; i++) {
    if (!field.mask[i]) assert.equal(out[i * 4 + 3], 0);
    else if (field.values[i] >= 5) assert.ok(out[i * 4 + 3] > 100);
  }
  assert.ok(blendColor(0.12)[3] < 80 && blendColor(0.49)[3] > 130);
  assert.deepEqual(blendColor(3).slice(0, 3), [30, 105, 215], 'Klassenmitte behält die Legendenfarbe');
  assert.equal(blendColor(0.05), null);
});
