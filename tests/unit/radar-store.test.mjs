// 0.10.5: gemeinsamer Radar-Kachelvorrat. Ein neuer Plan oder eine neue Ebene darf keinen Download verwerfen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTileStore } from '../../src/layers/radar-tiles.js';

const tick = () => new Promise((r) => setTimeout(r, 0)), quiet = (p) => (p.catch(() => {}), p);
function rig(options = {}) {
  const calls = [], pending = new Map();
  const load = (url) => { calls.push(url); return new Promise((res, rej) => pending.set(url, { res, rej })); };
  return { calls, pending, load, store: createTileStore({ parallel: 2, wait: async () => {}, decode: (r) => r, ...options }) };
}

test('Abbruch löst nur den Wartenden, der Download geht an die nächste Ebene über', async () => {
  const { calls, pending, load, store } = rig(), old = new AbortController();
  const first = store.get('t/1', load, {}, old.signal); old.abort();
  await assert.rejects(first, { name: 'AbortError' });
  const next = store.get('t/1', load, {}, new AbortController().signal); await tick();
  assert.equal(calls.length, 1, 'ein einziger Download');
  pending.get('t/1').res('bild');
  assert.equal(await next, 'bild');
  assert.equal(await store.get('t/1', load), 'bild'); assert.equal(store.peek('t/1'), 'bild');
  assert.equal(calls.length, 1, 'Treffer im Vorrat lädt nicht neu');
});

test('Begrenzung, Wiederholung bei 5xx, keine bei 4xx, verwaiste Kachel startet nicht', async () => {
  const { calls, pending, load, store } = rig();
  quiet(store.get('a', load)); quiet(store.get('b', load)); quiet(store.get('c', load)); await tick();
  assert.deepEqual(calls, ['a', 'b']); assert.equal(store.queued(), 1);
  pending.get('a').rej(new Error('tile_http_503')); await tick(); await tick();
  pending.get('b').rej(new Error('tile_http_404')); await tick(); await tick();
  assert.equal(calls.filter((u) => u === 'a').length, 2, '503 wird wiederholt');
  assert.equal(calls.filter((u) => u === 'b').length, 1, '404 nicht');
  const gone = new AbortController(), d = store.get('d', load, {}, gone.signal); gone.abort(); await assert.rejects(d);
  pending.get('a').res('a'); pending.get('c').res('c'); await tick(); await tick();
  assert.ok(!calls.includes('d'), 'Kachel ohne Wartende wird nicht geladen');
});

test('Vorrat ist begrenzt und behält die zuletzt benutzten', async () => {
  const { load, pending, store } = rig({ keep: 2, parallel: 8 });
  for (const k of ['x', 'y']) quiet(store.get(k, load));
  await tick(); for (const k of ['x', 'y']) pending.get(k).res(k); await tick();
  await store.get('x', load); quiet(store.get('z', load)); await tick();
  assert.equal(store.size(), 2); assert.equal(store.peek('x'), 'x'); assert.equal(store.peek('y'), null);
});

test('0.10.7: Bilder altern – nach MAX_AGE_MS wird neu geladen (DWD-Adressen enthalten keine Zeit)', async () => {
  let now = 0; const calls = [];
  const store = createTileStore({ parallel: 4, wait: async () => {}, decode: (r) => r, clock: () => now, maxAgeMs: 1000 });
  const load = async (url) => { calls.push(url); return 'bild' + calls.length; };
  assert.equal(await store.get('k', load, { url: 'https://dwd/x' }), 'bild1');
  assert.deepEqual(calls, ['https://dwd/x'], 'geladen wird die Adresse, nicht der Schlüssel');
  now = 900; assert.equal(await store.get('k', load, { url: 'https://dwd/x' }), 'bild1');
  now = 1200; assert.equal(store.peek('k'), null, 'zu altes Bild gilt nicht mehr');
  assert.equal(await store.get('k', load, { url: 'https://dwd/x' }), 'bild2');
});
