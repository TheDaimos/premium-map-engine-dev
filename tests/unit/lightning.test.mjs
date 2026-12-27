import test from 'node:test';
import assert from 'node:assert/strict';
import { createClusterEngine, groupStrikes, readStrikes, styleStrikes } from '../../src/lightning/cluster-engine.js';
import { RESOLUTION_PROFILES, clusterZoom, worldPixel } from '../../src/lightning/cluster-profiles.js';
import { LayerManager } from '../../src/core/layer-manager.js';
import { fromGewitterRadar } from '../../src/adapters/index.js';
import { VIEW_PROFILES } from '../../src/views/profiles.js';
import { effectsAllowed, isGrouped, lightningLayer, modeOf, LIGHTNING_MODES } from '../../src/layers/lightning.js';
import { createFlashQueue, FLASH_PERIOD, FLASH_LENGTH } from '../../src/fx/flash-queue.js';
import { CASES, HOME, T0 } from '../parity/cases.mjs';

const radii = { observation: 120, storm: 45, danger: 15 };
const strikes = CASES['mehrere tausend'][0].strikes;
const sum = (r) => r.drafts.reduce((n, d) => n + d.count, 0) + r.individual.length;

test('kein Blitz geht verloren und keiner zählt doppelt – alle Profile und Zoomstufen', () => {
  for (const profile of Object.keys(RESOLUTION_PROFILES)) for (let zoom = 2; zoom <= 15; zoom++) {
    const r = groupStrikes({ strikes, now: T0, zoom, radii, profile });
    assert.equal(sum(r), strikes.length);
    const ids = [...r.drafts.flatMap((d) => d.memberIds), ...r.individual.map((i) => i.id)];
    assert.equal(new Set(ids).size, strikes.length);
  }
});

test('Gefahrenblitze verschwinden nie in einem Cluster; Rot nur bei aktueller Gefahr', () => {
  for (let zoom = 2; zoom <= 12; zoom++) {
    const r = groupStrikes({ strikes, now: T0, zoom, radii });
    const zone = new Set(strikes.filter((s) => s.distance <= 15).map((s) => s.id));
    assert.ok(r.drafts.every((d) => d.memberIds.every((id) => !zone.has(id))));
    for (const i of r.individual) assert.equal(i.status === 'danger', zone.has(i.id) && i.age <= 10);
  }
});

test('Einstufung der Anwendung hat Vorrang; ohne Angaben keine Gefahr', () => {
  const s = { id: 'a', lon: 8.48, lat: 53.33, time: T0, distance: null, danger: null };
  const status = (x, r) => groupStrikes({ strikes: [{ ...s, ...x }], now: T0, zoom: 7, radii: r });
  assert.equal(status({}, {}).individual.length, 0);
  assert.equal(status({ danger: true }, {}).individual[0].status, 'danger');
  assert.equal(status({ danger: false, distance: 3 }, radii).individual.length, 0);
  assert.equal(status({ distance: 3 }, radii).individual[0].status, 'danger');
});

test('Verschieben ohne Zoom ändert keinen Cluster: Zellen hängen nicht vom Ausschnitt ab', () => {
  const [x, y] = worldPixel(8.48, 53.33, 7);
  assert.ok(Math.abs(x - 256 * 128 * (8.48 / 360 + 0.5)) < 1e-6 && y > 0);
  assert.equal(clusterZoom(6), 7, 'MapLibre-Zoom 6 entspricht Stufe 7 des Originals');
});

test('Wiedergabe ist deterministisch: gleicher Zeitpunkt ergibt gleiche IDs und Orte, auch nach Rücksprung', () => {
  const at = (engine, minutes) => engine.compute({ strikes, now: T0 + minutes * 60000, zoom: 7, radii, replay: true }).clusters.map((c) => [c.id, c.lat, c.lon, c.count]);
  const a = createClusterEngine(), b = createClusterEngine();
  const first = at(a, -20); at(a, 0); at(a, -60);
  assert.deepEqual(at(a, -20), first);
  at(b, 0);
  assert.deepEqual(at(b, -20), first);
});

test('Auswahl folgt ihren Blitzen über Zoom- und Datenwechsel; Durchlauf behält Reihenfolge', () => {
  const e = createClusterEngine();
  const run = (zoom, n = strikes.length) => e.compute({ strikes: strikes.slice(0, n), now: T0, zoom, radii, reference: HOME, wallClock: 0 });
  run(7);
  const hit = e.step(1), members = new Set(e.get(hit.cluster.id).memberIds);
  assert.equal(hit.index, 0);
  assert.ok(e.ordered().every((c, i, all) => !i || c.distance >= all[i - 1].distance));
  run(6);
  assert.ok(e.selectedId && e.get(e.selectedId).memberIds.some((id) => members.has(id)));
  e.select(null);
  run(7);
  const first = e.step(1);
  run(7, 4000); // neue Daten während des Durchlaufs
  const second = e.step(1);
  assert.deepEqual([first.index, second.index, second.total, e.step(-1).index], [0, 1, first.total, 0]);
  e.select(null);
  assert.equal(e.selectedId, null);
});

test('Eingang: doppelte IDs, fehlende Zeit und ungültige Orte werden gezählt statt gezeichnet', () => {
  const f = (coordinates, properties) => ({ type: 'Feature', geometry: { type: 'Point', coordinates }, properties });
  const r = readStrikes({ features: [f([8, 53], { id: 1, time: T0 }), f([8, 53], { id: 1, time: T0 }), f([8, NaN], { id: 2, time: T0 }), f([8, 53], { id: 3 })] });
  assert.deepEqual([r.strikes.length, r.duplicates, r.invalid], [1, 1, 2]);
  assert.equal(readStrikes(undefined).strikes.length, 0);
});

test('Einzelblitze: Alter bestimmt Farbe und Deckkraft; außerhalb von 120 min und Zukunft nichts', () => {
  const s = (id, min) => ({ id, lon: 1, lat: 1, time: T0 - min * 60000, distance: 500, danger: null });
  const out = styleStrikes({ strikes: [s('a', 1), s('b', 20), s('c', 50), s('d', 100), s('e', 121), s('f', -1)], now: T0, zoom: 8, radii });
  assert.deepEqual(out.map((o) => o.band), ['active', 'recent', 'hour', 'older']);
  assert.ok(out.every((o, i) => !i || o.opacity < out[i - 1].opacity));
});

test('Darstellungsmodi und Altangabe grouped', () => {
  assert.deepEqual(Object.keys(LIGHTNING_MODES), ['cluster', 'single', 'combined', 'atmosphere']);
  assert.deepEqual([modeOf({}), modeOf({ grouped: false }), modeOf({ mode: 'atmosphere', grouped: true })], ['combined', 'single', 'atmosphere']);
});

test('Wahl „Cluster / Einzelblitze“ übersteht Ansichtswechsel und Datenlieferungen', () => {
  let seen;
  const map = { getLayer: () => null, addLayer() {}, removeLayer() {}, hasImage: () => false, removeImage() {}, style: { imageManager: null } };
  const m = new LayerManager(map, { lightning: { slot: 'cluster', keep: lightningLayer.keep, mount: ({ options }) => { seen = options; return { layerIds: [], update: (d, o) => { seen = o; }, setVisible() {}, setOpacity() {}, detach() {}, remove() {} }; } } });
  const app = (o = {}) => fromGewitterRadar({ home: [9, 53], radii: {}, now: 0, strikes: [], ...o }).layers[0].options;
  const view = (id) => m.setViewOptions('l', VIEW_PROFILES[id].options.lightning);
  const now = () => [modeOf(seen), isGrouped(seen)];
  m.add('l', { type: 'lightning', options: app() });
  assert.deepEqual(now(), ['cluster', true], 'Vorgabe: Cluster');
  view('storm3d'); assert.deepEqual(now(), ['combined', true]);
  m.update('l', { options: app({ now: 1 }) }); assert.deepEqual(now(), ['combined', true], 'neue Daten schalten das Licht der Ansicht nicht ab');
  m.update('l', { options: app({ grouped: false }) }); assert.deepEqual(now(), ['combined', false], 'Einzelblitze, Licht der Ansicht bleibt');
  for (const v of ['hazard', 'classic', 'storm3d']) { view(v); assert.equal(isGrouped(seen), false, v); }
  m.remountAll(); assert.deepEqual(now(), ['combined', false], 'Stilwechsel');
  m.update('l', { options: app({ grouped: true }) }); assert.deepEqual(now(), ['combined', true], 'zurück zu Clustern');
  m.update('l', { options: app({ mode: 'single' }) }); view('hazard'); assert.equal(isGrouped(seen), false, 'Wahl über mode');
  m.update('l', { options: app({ mode: 'atmosphere' }) }); assert.equal(modeOf(seen), 'atmosphere', 'geänderte Angabe geht der Ansicht vor');
});

test('Lichteffekte: live nur nahe der Uhrzeit, Historie nur in ausdrücklicher Wiedergabe', () => {
  const now = Date.UTC(2026, 5, 1);
  assert.equal(effectsAllowed({ now }, now + 60000), true);
  assert.equal(effectsAllowed({ now }, now + 3600000), false);
  assert.equal(effectsAllowed({ now, phase: 'replay' }, now + 3600000), true);
  assert.equal(effectsAllowed({ now, phase: 'simulation' }, now + 3600000), true);
});

test('Blitzfolge: jeder Blitz leuchtet live genau einmal, nie öfter als alle 2,4 s', () => {
  const q = createFlashQueue(), list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }], starts = [];
  q.sync(list);
  let last = null;
  for (let t = 0; t < 30; t += 0.05) { if (t > 10 && t < 10.06) q.sync(list); const r = q.at(t); if (r.strike && r.strike !== last) starts.push([r.strike.id, t]); last = r.strike; }
  assert.deepEqual(starts.map(([id]) => id), ['a', 'b', 'c']);
  assert.ok(starts.every(([, t], i) => !i || t - starts[i - 1][1] >= FLASH_PERIOD - 1e-6));
  assert.ok(FLASH_LENGTH < FLASH_PERIOD);
  q.sync([{ id: 'd' }]);
  assert.equal(q.at(100, () => false).strike, null, 'außerhalb des Bildausschnitts kein Effekt');
  assert.equal(q.at(200).next, Infinity, 'danach keine Schleife');
});
