import test from 'node:test';
import assert from 'node:assert/strict';
import { circleRing, distanceKm, destination } from '../../src/core/geo.js';
import { LayerManager } from '../../src/core/layer-manager.js';
import { createTimeline } from '../../src/core/timeline.js';
import { normalizeMeta } from '../../src/core/contract.js';
import { THEME_IDS, THEMES } from '../../src/styles/themes.js';
import { buildStyle } from '../../src/styles/build-style.js';
import { sampleField } from '../../src/layers/wind.js';

test('Radiusringe sind geodätisch (auch bei 300 km)', () => {
  const c = [8.48, 53.33];
  for (const p of circleRing(c, 300, 36)) assert.ok(Math.abs(distanceKm(c, p) - 300) < 0.01);
  assert.ok(Math.abs(distanceKm(c, destination(c, 50, 90)) - 50) < 0.001);
});

test('zehn Themen, vier Instruments mit den vereinbarten Farben', () => {
  assert.equal(THEME_IDS.length, 10);
  assert.deepEqual([THEMES.platin.land, THEMES.bronze.water, THEMES.graphit.land, THEMES.mitternacht.water], ['#e9ebee', '#c8d4d8', '#22262b', '#0a1320']);
  assert.equal(new Set(THEME_IDS.map((t) => `${THEMES[t].land}${THEMES[t].water}`)).size, 10);
});

test('Stile: Anker vorhanden, Grenzen über Wetterflächen, keine erfundenen Landkreise offline', () => {
  for (const id of THEME_IDS) for (const base of ['offline', 'openfreemap']) {
    const ids = buildStyle(id, { base }).layers.map((l) => l.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(ids.indexOf('pme-anchor-field') < ids.indexOf('pme-anchor-area'));
    assert.ok(ids.indexOf('border-state') < ids.indexOf('pme-anchor-atmosphere') && ids.indexOf('pme-anchor-tint') < ids.indexOf('border-state'));
    assert.equal(ids.includes('border-district'), base === 'openfreemap');
  }
  assert.equal(buildStyle('platin', { base: 'openfreemap' }).sources.omt.attribution.includes('OpenStreetMap'), true);
});

function fakeMap() {
  const layers = new Map();
  return { layers, getLayer: (id) => layers.get(id), moveLayer() {} };
}
const calls = [];
const type = (slot) => ({ slot, mount: ({ id }) => ({ layerIds: [id], selectable: [id], setVisible() {}, setOpacity() {}, update(d) { calls.push([id, d]); }, remove() { calls.push([id, 'removed']); } }) });

test('LayerManager: Reihenfolge, inkrementell, Neuaufbau, Abbau', () => {
  const m = new LayerManager(fakeMap(), { area: type('area'), point: type('point') });
  m.add('p', { type: 'point' });
  m.add('a1', { type: 'area' });
  m.add('a2', { type: 'area' });
  assert.deepEqual(m.list().map((l) => l.id), ['a1', 'a2', 'p']);
  m.move('a2', -1);
  assert.deepEqual(m.list().map((l) => l.id), ['a2', 'a1', 'p']);
  m.setOpacity('p', 4);
  assert.equal(m.list().find((l) => l.id === 'p').opacity, 1);
  m.update('p', { data: 42 });
  assert.deepEqual(calls.at(-1), ['pme-p', 42]);
  m.remountAll();
  assert.equal(m.list().length, 3);
  assert.throws(() => m.add('p', { type: 'point' }), /bereits/);
  m.destroy();
  assert.equal(m.list().length, 0);
});

test('Zeitachse: Live, Historie, Prognose und Wiedergabe ohne echte Uhr', () => {
  let tick;
  const t = createTimeline({ times: ['2026-01-01T10:00Z', '2026-01-01T11:00Z', '2026-01-01T12:00Z'], now: '2026-01-01T11:00Z', schedule: (fn) => { tick = fn; return 1; }, cancel: () => { tick = null; } });
  assert.equal(t.state().phase, 'live');
  t.step(1); assert.equal(t.state().phase, 'forecast');
  t.seek(-5); assert.equal(t.state().phase, 'history');
  t.play(); tick(); assert.equal(t.state().index, 1);
  t.destroy(); assert.equal(tick, null);
});

test('Metadaten: Unbekanntes wird abgelehnt, Simulation markiert', () => {
  assert.equal(normalizeMeta().simulated, true);
  assert.throws(() => normalizeMeta({ semantics: 'guess' }));
  assert.throws(() => normalizeMeta({ validAt: 'gestern' }));
});

test('Windfeld: außerhalb oder mit Lücke kein Wert', () => {
  const f = { west: 0, south: 0, east: 1, north: 1, width: 2, height: 2, u: [1, 1, 1, 1], v: [2, 2, 2, null] };
  assert.equal(sampleField(f, 2, 0), null);
  assert.equal(sampleField(f, 0.5, 0.5), null);
});

test('Ebenen: bestätigte Abschnitte über Grenzen und Ringen, Wolken unter Warnflächen', async () => {
  const { sectionsLayer } = await import('../../src/layers/hydrology.js');
  const { createCloudsLayerType } = await import('../../src/layers/clouds.js');
  const { SLOTS } = await import('../../src/core/layer-manager.js');
  assert.ok(SLOTS.indexOf(sectionsLayer.slot) > SLOTS.indexOf('ring'));
  assert.ok(SLOTS.indexOf(createCloudsLayerType({}).slot) < SLOTS.indexOf('area'));
});

test('Zugrichtung: Kompassrichtung und Wolken in der Draufsicht zurückhaltend', async () => {
  const { compass } = await import('../../src/layers/points.js');
  const { cloudViewFactor } = await import('../../src/layers/cloud-model.js');
  assert.deepEqual([compass(0), compass(70), compass(359), compass(-90)], ['N', 'ONO', 'N', 'W']);
  assert.ok(cloudViewFactor(0) < 0.2 && cloudViewFactor(60) > 0.7);
});

test('OpenFreeMap: Straßen unter den Wetterflächen, Ortsnamen unter den Fachsymbolen', () => {
  const ids = buildStyle('mitternacht', { base: 'openfreemap' }).layers.map((l) => l.id);
  const at = (id) => { assert.ok(ids.includes(id), id); return ids.indexOf(id); };
  assert.ok(at('road-major') < at('pme-anchor-field'));
  assert.ok(at('coast') > at('pme-anchor-field'));
  for (const name of ['label-town', 'label-city']) {
    assert.ok(at(name) > at('pme-anchor-boundary'));
    for (const slot of ['hazard', 'point', 'label']) assert.ok(at(name) < at(`pme-anchor-${slot}`));
  }
});

test('Effekte: schonende Blitzfolge, reproduzierbare Form, Drosselung und Zoomrücknahme', async () => {
  const { flashIntensity, boltSegments, FLASH_PERIOD } = await import('../../src/fx/bolt.js');
  const { cloudZoomFactor, lowerTier, CLOUD_TIERS } = await import('../../src/layers/cloud-model.js');
  const { effectStrikes, prepareStrikes } = await import('../../src/layers/lightning.js');
  // höchstens drei Lichtimpulse je Sekunde
  let pulses = 0, on = false;
  for (let s = 0; s < FLASH_PERIOD; s += 0.01) { const bright = flashIntensity(s) > 0.5; if (bright && !on) pulses++; on = bright; }
  assert.ok(pulses / FLASH_PERIOD <= 3 && pulses === 2);
  assert.deepEqual(boltSegments(7), boltSegments(7));
  assert.ok(boltSegments(7).every((seg) => seg[2] >= -0.2 && seg[5] <= 1.2));
  assert.equal(lowerTier(CLOUD_TIERS.high, 5), CLOUD_TIERS.low);
  assert.ok(cloudZoomFactor(7) === 1 && cloudZoomFactor(11) < 0.4);
  // Effekte nur für frische Einschläge
  const at = (min, id) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [8, 53] }, properties: { id, time: new Date(Date.UTC(2026, 0, 1, 12, min)).toISOString() } });
  const prepared = prepareStrikes({ features: [at(0, 'alt'), at(58, 'neu')] }, { now: Date.UTC(2026, 0, 1, 13) });
  assert.equal(effectStrikes(prepared).length, 1);
});
