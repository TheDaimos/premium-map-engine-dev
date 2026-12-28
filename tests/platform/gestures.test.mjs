// Buchführung der Gestenmessung mit künstlichen Fingern. Belegt die Rechnung, nicht das Verhalten eines Android-Geräts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createContactLedger, createRing } from '../../platform/client/gestures.js';
import { createPhantomTracker } from '../../platform/client/touch-guard.js';
import { BUILT_IN, createRegistry } from '../../platform/client/diagnostics.js';
import { readFileSync } from 'node:fs';

const finger = (l, id, at, reported, primary = true) => [...l.pointer('pointerdown', { id: 100 + id, primary, kind: 'touch' }, at), ...l.touch('touchstart', { reported, changed: [id] }, at + 2)];
const lift = (l, id, at, reported) => [...l.pointer('pointerup', { id: 100 + id, primary: true, kind: 'touch' }, at), ...l.touch('touchend', { reported, changed: [id] }, at + 1)];

test('gewöhnliche Bedienung ergibt keinen Widerspruch', () => {
  const l = createContactLedger();
  assert.deepEqual([...finger(l, 0, 0, [0]), ...l.touch('touchmove', { reported: [0], changed: [0] }, 30), ...lift(l, 0, 60, [])], []);
  assert.deepEqual([...finger(l, 0, 500, [0]), ...finger(l, 1, 520, [0, 1], false), ...l.touch('touchmove', { reported: [0, 1], changed: [0, 1] }, 560), ...lift(l, 1, 600, [0]), ...lift(l, 0, 620, [])], []);
  assert.equal(l.live, 0); assert.equal(l.livePointers, 0);
});
test('Phantomkontakte: Zeiger beendet, Finger bleiben gemeldet', () => {
  const l = createContactLedger(); finger(l, 0, 0, [0]); finger(l, 1, 5, [0, 1], false); finger(l, 2, 10, [0, 1, 2], false);
  for (const id of [0, 1, 2]) l.pointer('pointercancel', { id: 100 + id, primary: id === 0, kind: 'touch' }, 200); // Systemgeste; touchcancel bleibt aus
  assert.equal(l.live, 3); assert.equal(l.livePointers, 0);
  const found = finger(l, 3, 5000, [0, 1, 2, 3]);
  assert.ok(found.includes('touch.more_than_pointers') && found.includes('touch.silent_contact'));
  l.touch('touchmove', { reported: [0, 1, 2, 3], changed: [3] }, 5100); assert.equal(l.movingSince(5000), 1, 'nur ein Finger bewegt sich wirklich');
});
test('Phantomkontakte, deren Beginn nie kam', () => {
  const l = createContactLedger(); assert.deepEqual(finger(l, 5, 0, [3, 4, 5]), ['touch.more_than_pointers', 'touch.ghost_reported']); assert.equal(l.ghosts([3, 4, 5]), 2);
});
test('nur Touch, kein Zeiger; erster Zeiger nicht der erste; verlorenes Ende', () => {
  const l = createContactLedger(); assert.deepEqual(l.touch('touchstart', { reported: [7], changed: [7] }, 1000), ['touch.without_pointer']);
  assert.deepEqual(createContactLedger().pointer('pointerdown', { id: 1, primary: false, kind: 'touch' }, 0), ['pointer.first_not_primary']);
  assert.deepEqual(l.touch('touchstart', { reported: [8], changed: [8] }, 2000), ['touch.without_pointer', 'touch.lost_end']); assert.equal(l.live, 1);
  assert.deepEqual(createContactLedger().pointer('pointerdown', { id: 1, primary: true, kind: 'mouse' }, 0), []);
});
test('Ring: begrenzt, Bewegungen verdrängen keine Marken, Lücken benannt', () => {
  const r = createRing({ moves: 10, events: 5 }); r.push(0, 'mark', { label: 'normal' }); for (let i = 1; i <= 100; i++) r.push(i, 'touchmove', { n: 1 });
  assert.equal(r.size, 11); assert.equal(r.dropped, 90); assert.deepEqual(r.list()[0], [0, 'mark', { label: 'normal' }]); assert.equal(r.facts().gapMovesUntilMs, 90); assert.equal(r.facts().gapEventsUntilMs, null);
  r.clear(); assert.equal(r.size + r.dropped, 0);
});
test('Anbieter: an- und abmelden, Fehler bleiben beim Verursacher', () => {
  const g = createRegistry(), off = g.register({ id: 'neu.modul', category: 'weather', read: () => ({ status: 'pass', values: { a: 1 } }) }); g.register({ id: 'neu.kaputt', category: 'map', read: () => { throw new Error('x'); } });
  assert.throws(() => g.register({ id: 'neu.modul', read: () => {} })); assert.throws(() => g.register({ id: 'Falsch!', read: () => {} }));
  assert.deepEqual(g.snapshot({}).map((r) => [r.id, r.status]), [['neu.modul', 'pass'], ['neu.kaputt', 'not_checkable']]); assert.equal(g.snapshot({}, ['weather']).length, 1); off(); off(); assert.deepEqual(g.ids, ['neu.kaputt']);
});
test('jeder eingebaute Anbieter steht im Vertrag und umgekehrt', () => {
  const c = JSON.parse(readFileSync(new URL('../../contracts/diagnosis.json', import.meta.url)));
  assert.deepEqual(BUILT_IN.map((p) => p.id).sort(), Object.keys(c.providers).sort()); for (const p of BUILT_IN) { assert.equal(p.category, c.providers[p.id].category, p.id); assert.equal(p.module ?? null, c.providers[p.id].module, p.id); }
});

// ---------- Schutz vor Phantomfingern ----------
const down = (g, id, reported, pointer = 100 + id) => { if (pointer !== null) g.pointer('pointerdown', pointer); return [...g.touch('touchstart', reported, [id])]; };
test('Schutz: gewöhnliche Gesten kennen keine Phantome', () => {
  const g = createPhantomTracker(); assert.deepEqual(down(g, 0, [0]), []); assert.deepEqual(down(g, 1, [0, 1]), []); assert.deepEqual([...g.touch('touchmove', [0, 1], [1])], []);
  g.pointer('pointerup', 101); assert.deepEqual([...g.touch('touchend', [0], [1])], []); assert.deepEqual(down(g, 1, [0, 1]), [], 'ein ruhender erster Finger bleibt echt'); assert.deepEqual(down(g, 2, [0, 1, 2]), []);
});
test('Schutz: nach dem Drei-Finger-Screenshot, wie auf dem Gerät gemessen', () => {
  const g = createPhantomTracker(); for (const id of [0, 1, 2]) down(g, id, [0, 1, 2].slice(0, id + 1)); for (const id of [0, 1, 2]) g.pointer('pointercancel', 100 + id); // touchcancel bleibt aus
  assert.deepEqual(down(g, 0, [0, 1, 2], 26), [1, 2], 'der neue Finger bekommt eine alte Kennung und ist echt'); assert.deepEqual([...g.touch('touchmove', [0, 1, 2], [0])], [1, 2]);
  g.pointer('pointerup', 26); assert.deepEqual([...g.touch('touchend', [1, 2], [0])], [1, 2]);
  down(g, 0, [0, 1, 2], 27); assert.deepEqual(down(g, 1, [0, 1, 2], 21), [2], 'zweiter echter Finger übernimmt eine Phantomkennung'); g.pointer('pointerup', 27); g.touch('touchend', [1, 2], [0]); g.pointer('pointerup', 21); assert.deepEqual([...g.touch('touchend', [2], [1])], [2]);
  down(g, 0, [0, 2], 28); assert.deepEqual(g.phantoms, [2]); assert.deepEqual([...g.touch('touchmove', [0, 2], [0, 2])], [], 'rührt er sich doch, ist er echt');
});
test('Schutz: Finger ohne Zeiger bleiben echt, unbekannte sind Phantome', () => {
  const g = createPhantomTracker(); assert.deepEqual(down(g, 4, [4], null), []); assert.deepEqual(down(g, 5, [4, 5], null), []); assert.deepEqual(down(createPhantomTracker(), 5, [3, 4, 5]), [3, 4]);
});
