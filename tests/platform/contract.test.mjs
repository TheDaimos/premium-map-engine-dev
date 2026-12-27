import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildProfile, canonical, checkRequest, compareVersions, evaluate, inRange } from '../../platform/client/evaluate.js';
import { createLocalHost } from '../../platform/client/local-host.js';
import { allowScene, connectPme, guard } from '../../platform/client/pme-client.js';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url))), v = read('./vectors.json'), { features } = read('../../contracts/features.json'), { codes } = read('../../contracts/codes.json');
globalThis.document ??= { addEventListener() {}, removeEventListener() {}, hidden: false }; globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {};

test('Versionen und Bereiche', () => {
  for (let i = 1; i < v.order.length; i++) { assert.equal(compareVersions(v.order[i - 1], v.order[i]), -1, v.order[i]); assert.equal(compareVersions(v.order[i], v.order[i - 1]), 1); }
  for (const [version, range, want] of v.ranges) assert.equal(inRange(version, range), want, `${version} ${range}`);
  assert.equal(canonical(v.canonical[0]), v.canonical[1]);
});
for (const c of v.handshakes) test(`Handshake: ${c.name}`, async () => {
  assert.deepEqual(await evaluate(checkRequest(c.request), c.profile, c.suite ? v.suites[c.suite] : null, { features, codes, missing: c.missing, damaged: c.damaged }), c.answer);
});
test('Browser und Integration bauen dasselbe Profil', async () => {
  const want = v.handshakes[0].profile, made = await buildProfile(read('../../contracts/profiles/GR-STABLE.json'), v.suites['0.9.2-dev']);
  assert.equal(made.digest, want.digest);
});
test('Ungültige Anfragen', () => { for (const bad of [null, {}, { ...v.handshakes[0].request, consumer: { id: '../x', version: '1' } }, { ...v.handshakes[0].request, api: [] }]) assert.throws(() => checkRequest(bad)); });

const platform = { suites: Object.values(v.suites), profiles: ['GR-STABLE', 'GR-DEV', 'WSP-STABLE'].map((p) => read(`../../contracts/profiles/${p}.json`)), features, codes, consumers: read('../../contracts/consumers.json').consumers };
const local = () => createLocalHost(platform, 'https://example.org/pme/'), gr = { consumer: { id: 'gewitterradar', version: '4.14.46' } };
test('Client wirft nie und nennt den Grund', async () => {
  const host = await local(), try_ = async (faults) => { Object.assign(host.faults, faults); const c = await connectPme(host, gr, { handshakeTimeout: 200 }); await c.dispose(); return c.fallback.reason; };
  assert.equal(await try_({ notInstalled: true }), 'pme.not_installed');
  assert.equal(await try_({ notInstalled: false, unavailable: true }), 'pme.unavailable');
  assert.equal(await try_({ unavailable: false, slow: 400 }), 'pme.unavailable');
  assert.equal(await try_({ slow: 0, missing: ['lightning'] }), 'module.missing');
  assert.equal(await try_({ missing: [], mixed: true }), 'profile.combination_unverified');
  assert.equal(await try_({ mixed: false, profileDamaged: true }), 'profile.damaged');
  assert.equal(await try_({ profileDamaged: false }), null);
});
test('Entwicklungsstand 4.14 von GewitterRadar wird angenommen, 5.0 nur in DEV, die Manifestnummer nie', async () => {
  const host = await local(), ask = async (version, profile) => { const c = await connectPme(host, { consumer: { id: 'gewitterradar', version }, profile }); await c.dispose(); return c.fallback.reason; };
  for (const [version, profile, want] of [['4.14.46', 'GR-STABLE', null], ['4.13.7', 'GR-STABLE', null], ['4.14.1-dev', 'GR-DEV', null], ['5.0.0-dev', 'GR-DEV', null], ['5.0.0-dev', 'GR-STABLE', 'consumer.version_incompatible'], ['0.25.232', 'GR-DEV', 'consumer.version_incompatible']]) assert.equal(await ask(version, profile), want, `${version} ${profile}`);
});
test('Zwei Anwendungen, zwei Verbünde, getrennte Sitzungen', async () => {
  const host = await local(); host.assignments.set('gewitterradar', 'GR-DEV');
  const a = await connectPme(host, gr), b = await connectPme(host, { consumer: { id: 'weather_station_premium', version: '3.8.65' } });
  assert.notEqual(a.answer.delivery.root, b.answer.delivery.root); assert.equal(host.sessions.size, 2);
  a.setWeatherState('weather.stale'); await a.refresh(); await b.refresh();
  assert.deepEqual([...host.sessions.values()].map((s) => s.report.codes.map((c) => c.code)), [['weather.stale'], []]);
  await a.dispose(); await b.dispose(); assert.deepEqual([...host.sessions.values()].map((s) => s.state), ['closed', 'closed']);
});
test('Nicht freigegebene Ebenen werden übergangen statt mit Fehler beantwortet', () => {
  const calls = [], map = { ready: true, addLayer: (id, s) => calls.push(['add', id, s.options]), updateLayer: (id, p) => calls.push(['update', id, p.options]), removeLayer: (id) => calls.push(['remove', id]), applyView: (id) => calls.push(['view', id]), setScene: (s) => calls.push(['scene', s]), getView() { return this === map; } };
  const off = new Set(['synoptic.pressure', 'lightning.atmospheric']), refused = [], g = guard(map, (f) => !off.has(f), { views: { allowed: ['classic'] } }, (f) => refused.push(f));
  g.addLayer('druck', { type: 'synoptic' }); g.updateLayer('druck', {}); g.removeLayer('druck'); g.addLayer('blitz', { type: 'lightning', options: { atmosphere: true } }); g.updateLayer('blitz', { options: { atmosphere: true } }); g.applyView('synoptic'); g.applyView('classic');
  assert.deepEqual(calls, [['add', 'blitz', { atmosphere: false }], ['update', 'blitz', { atmosphere: false }], ['view', 'classic']]);
  assert.deepEqual(refused, ['synoptic.pressure', 'core.views']); assert.equal(g.ready, true); assert.equal(g.getView(), true);
  assert.equal(allowScene({ terrain: true, stars: 'figures' }, () => false).celestial, 'off');
});
test('Ohne PME läuft die eigene Karte weiter; Einstellung bleibt, Rückkehr ohne Neueinrichtung', async () => {
  const { createRenderer } = await import('../../platform/examples/pme-guard.js'), notes = [], alive = new Set(); let loads = 0;
  const own = () => { const card = { destroy: () => alive.delete(card) }; alive.add(card); return card; }, hass = { config: { components: ['gewitterradar'] } };
  const r = createRenderer({ hass, target: null, choice: 'pme', consumer: gr, own, start() {}, notice: (text, code) => notes.push([code, !!text]), load: async () => { loads++; throw new TypeError('404'); } });
  await r.ready; assert.deepEqual({ ...r.state }, { renderer: 'own', choice: 'pme', code: 'pme.not_installed' }); assert.equal(loads, 0, 'ohne Integration wird nichts abgerufen');
  hass.config.components.push('premium_map_engine'); await r.retry(); assert.equal(r.state.code, 'pme.unavailable'); assert.equal(loads, 1); assert.equal(alive.size, 1); assert.equal(r.state.choice, 'pme');
  await r.choose('own'); assert.equal(r.state.code, null); assert.deepEqual(notes.at(-1), [null, false]); await r.destroy(); assert.equal(alive.size, 0);
});
