// 0.11.8: Erinnerungsschatz der Verwaltung – letzte zehn Stände, Rückgängig, Zeiträume.
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryOf, undoTarget, MEMORY_SIZE } from '../../custom_components/premium_map_engine/frontend/panel/memory.js';

const act = (at, revision, previous, action = 'aktiviert') => ({ at, action, revision, previous });

test('Zeiträume aus dem Verlauf, neueste zuerst; Revisionen ohne Umschalten zählen nicht', () => {
  const h = [act('5', 3, 2), { at: '4', action: 'Revision erzeugt', revision: 3 }, act('3', 2, 1, 'zurückgerollt'), act('2', 1, 2)];
  const m = memoryOf(h, 3);
  assert.deepEqual(m.map((p) => [p.revision, p.from, p.until, p.current]), [[3, '5', null, true], [2, '3', '5', false], [1, '2', '3', false], [2, null, '2', false]]);
});

test('Rückgängig führt zum davor aktiven, lauffähigen Stand; zweimal ist hin und her', () => {
  let h = [act('2', 2, 1)], m = memoryOf(h, 2);
  assert.equal(undoTarget(m, new Set([1, 2])), 1);
  h = [act('3', 1, 2), ...h]; m = memoryOf(h, 1);
  assert.equal(undoTarget(m, new Set([1, 2])), 2, 'zweiter Tipp schaltet zurück');
  assert.equal(undoTarget(m, new Set([1])), null, 'gelöschte oder kaputte Stände werden übersprungen');
});

test('höchstens zehn Stände; leerer Verlauf zeigt den aktiven Stand', () => {
  const h = Array.from({ length: 30 }, (_, i) => act(String(30 - i), 30 - i, 29 - i));
  assert.equal(memoryOf(h, 30).length, MEMORY_SIZE);
  assert.deepEqual(memoryOf([], 4), [{ revision: 4, from: null, until: null, current: true }]);
});

test('unvollständiger Verlauf: der aktive Stand steht trotzdem oben', () => {
  const m = memoryOf([act('2', 2, 1)], 5);
  assert.equal(m[0].revision, 5); assert.equal(m[0].current, true); assert.equal(m[1].until, '2');
});

test('ältester Stand beginnt mit seiner Auslieferung', () => {
  const m = memoryOf([act('3', 2, 1), { at: '2', action: 'Revision erzeugt', revision: 2 }, { at: '1', action: 'mitgeliefert', revision: 1 }], 2);
  assert.deepEqual(m.at(-1), { revision: 1, from: '1', until: '3', current: false });
});
