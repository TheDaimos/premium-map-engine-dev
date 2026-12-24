import test from 'node:test';
import assert from 'node:assert/strict';
import { CLOUD_STYLES, CLOUD_TIERS, bufferSize, stepBudget, resolveLight, curtainImage, validateCloudAreas } from '../../src/layers/cloud-model.js';
import { createGovernor, AUTO_LEVELS } from '../../src/fx/quality.js';
import { compile, createPool } from '../../src/fx/gl.js';
import { auraStops } from '../../src/layers/radius-aura.js';
import { SLOTS } from '../../src/core/layer-manager.js';
import { buildStyle, graticule } from '../../src/styles/build-style.js';
import { THEME_IDS } from '../../src/styles/themes.js';
import { describe } from '../../src/core/details.js';
import { prepareWarnings } from '../../src/layers/warnings.js';

test('acht Wolkenarten als grafische Profile; Höhen aus Daten bleiben unzulässig', () => {
  assert.equal(Object.keys(CLOUD_STYLES).length, 8);
  assert.throws(() => validateCloudAreas({ areas: [{ center: [8, 53], radiusKm: 5, topM: 12000 }] }));
  assert.throws(() => validateCloudAreas({ areas: [{ center: [8, 53], radiusKm: 5, style: 'supercell' }] }), /Wolkenart/);
});

test('Niederschlagsvorhang nur aus geliefertem Niederschlag', () => {
  const g = (values, unit = 'mm/h') => ({ west: 8, east: 9, south: 53, north: 54, width: 2, height: 2, values, unit });
  assert.equal(curtainImage(undefined), null);
  assert.equal(curtainImage(g([null, null, 0, 0.2])), null);
  assert.equal(curtainImage(g([9, 9, 9, 9], 'mm')), null);
  const c = curtainImage(g([null, 1, 10, 50]));
  assert.equal(c.data[0], 0);
  assert.ok(c.data[1] < c.data[2] && c.data[2] < c.data[3], 'mehr Rate, dichterer Vorhang');
});

test('GPU-Budget: Bildpuffer und Schritte sind begrenzt', () => {
  for (const t of Object.values(CLOUD_TIERS)) for (const [w, h] of [[390, 700], [1440, 900], [3840, 2160]]) {
    const [x, y] = bufferSize(w, h, t);
    assert.ok(x * y <= t.pixels * 1.02 && x <= w && y <= h);
    assert.ok(stepBudget([t.pixels, t.pixels, t.pixels], t) < stepBudget([t.pixels / 4], t));
    assert.ok(stepBudget(Array(10).fill(t.pixels), t) >= 12);
  }
});

test('Automatik: schnell herunter, langsam hinauf, gesperrte Stufe pendelt nicht', () => {
  const g = createGovernor({ budgetMs: 10 });
  assert.equal(g.level, 'medium');
  for (let i = 0; i < 6; i++) g.sample(25, i * 16);
  assert.equal(g.level, 'low');
  for (let i = 0; i < 200; i++) g.sample(1, 100 + i * 16);
  assert.equal(g.level, 'low', 'innerhalb der Sperrzeit kein Wechsel');
  for (let i = 0; i < 3; i++) g.sample(1, 25000 + i);
  assert.equal(g.level, 'medium');
  g.sample(300, 26000); g.sample(300, 26016);
  assert.equal(g.level, 'low', 'starker Ausreißer in Folge schaltet sofort');
  for (let i = 0; i < 50; i++) g.sample(400, 27000 + i);
  assert.equal(g.level, AUTO_LEVELS[0]);
  assert.equal(g.sample(NaN, 0), false);
});

test('Licht: gelieferte Sonnenposition wird übernommen, nachts gestaltetes Mondlicht', () => {
  const noon = resolveLight('day', { altitudeDeg: 50, azimuthDeg: 180 });
  assert.ok(noon.dir[1] > 0.6 && Math.abs(noon.dir[0]) < 1e-9, 'Mittagssonne steht im Süden');
  assert.equal(resolveLight('day', { altitudeDeg: -20, azimuthDeg: 0 }).label, 'Nacht');
  assert.equal(resolveLight('storm', { altitudeDeg: 30, azimuthDeg: 90 }).label, 'Gewitter');
});

/** Minimale GL-Attrappe zählt offene Objekte. */
function fakeGl(fail = {}) {
  const open = new Set(), make = (kind) => () => { if (fail.create === kind) return null; const o = { kind }; open.add(o); return o; }, drop = (o) => open.delete(o);
  return {
    open, VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4, ACTIVE_UNIFORMS: 5,
    createProgram: make('Program'), createShader: make('Shader'), createTexture: make('Texture'), createBuffer: make('Buffer'), createFramebuffer: make('Framebuffer'), createVertexArray: make('VertexArray'),
    deleteProgram: drop, deleteShader: drop, deleteTexture: drop, deleteBuffer: drop, deleteFramebuffer: drop, deleteVertexArray: drop,
    shaderSource(s, src) { s.src = src; }, compileShader() {}, attachShader() {}, linkProgram() {}, getShaderInfoLog: () => 'kaputt', getProgramInfoLog: () => 'kaputt',
    getShaderParameter: (s) => fail.compile !== s.src, getProgramParameter: (p, k) => (k === 5 ? 0 : !fail.link),
  };
}
test('Shaderfehler hinterlassen keine GL-Objekte', () => {
  for (const fail of [{ compile: 'vs' }, { compile: 'fs' }, { link: true }, { create: 'Shader' }, { create: 'Program' }]) {
    const gl = fakeGl(fail);
    assert.throws(() => compile(gl, 'vs', 'fs'));
    assert.equal(gl.open.size, 0, JSON.stringify(fail));
  }
  const gl = fakeGl({ create: 'Framebuffer' }), pool = createPool(gl);
  pool.texture(); pool.program('vs', 'fs');
  assert.throws(() => pool.framebuffer());
  pool.dispose();
  assert.equal(gl.open.size, 0);
});

test('Zeichenhierarchie: Information liegt über Darstellung, Warnfüllung unter den Wolken', () => {
  const at = (s) => { const i = SLOTS.indexOf(s); assert.ok(i >= 0, s); return i; };
  const order = ['field', 'tint', 'atmosphere', 'flash', 'area', 'boundary', 'ring', 'hazard', 'point', 'cluster', 'selected', 'label'];
  assert.ok(order.every((s, i) => !i || at(s) > at(order[i - 1])));
  for (const id of THEME_IDS) for (const base of ['offline', 'openfreemap']) {
    const ids = buildStyle(id, { base }).layers.map((l) => l.id), anchors = ids.filter((x) => x.startsWith('pme-anchor-')).map((x) => x.slice(11));
    assert.deepEqual(anchors, [...SLOTS]);
    assert.ok(ids.indexOf('pme-night') < ids.indexOf('pme-anchor-field'), 'Nachtschleier liegt unter allen Wetterdaten');
  }
});

test('Aura: Kennlinie der Vorlage, aus bei Intensität 0, Schleier nur in der Gefahrenzone', () => {
  assert.deepEqual(auraStops({ intensity: 0 }), []);
  const full = auraStops({ width: 40, intensity: 70 }), danger = auraStops({ width: 40, intensity: 70 }, true);
  assert.ok(Math.abs(full.at(-1)[1] - 0.4) < 1e-9 && Math.abs(full[0][0] - 0.6) < 1e-9 && full[0][1] === 0);
  assert.ok(Math.abs(danger[0][1] - 0.0605) < 1e-9);
});

test('Gradnetz ist gültig und Detaildaten erfinden nichts', () => {
  assert.ok(graticule().features.every((f) => f.geometry.coordinates.every(([x, y]) => Math.abs(x) <= 180 && Math.abs(y) <= 90)));
  const d = describe({ kind: 'gauge', known: 0, level: 700, name: 'P' });
  assert.deepEqual([d.level, d.unit, d.measuredAt, d.title], [null, null, null, 'P']);
});

test('abgelaufene Warnung nur in der Historie und als abgelaufen gekennzeichnet', () => {
  const f = { type: 'Feature', geometry: { type: 'Polygon', coordinates: [[[8, 53], [9, 53], [9, 54], [8, 53]]] }, properties: { id: 'w', level: 3, phenomenon: 'thunderstorm', expires: '2026-01-01T10:00Z' } };
  const now = '2026-01-01T12:00Z';
  assert.equal(prepareWarnings({ features: [f] }, { now }).features.length, 0);
  assert.equal(prepareWarnings({ features: [f] }, { now, showExpired: true }).features[0].properties.status, 'expired');
});
