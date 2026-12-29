import test from 'node:test';
import assert from 'node:assert/strict';
import { CLOUD_STYLES, CLOUD_TIERS, bufferSize, stepBudget, resolveLight, curtainImage, validateCloudAreas } from '../../src/layers/cloud-model.js';
import { createGovernor, AUTO_LEVELS, STILL_MS, MOVE_FENCE_MS } from '../../src/fx/quality.js';
import { compile, createPool } from '../../src/fx/gl.js';
import { auraStops } from '../../src/layers/radius-aura.js';
import { SLOTS } from '../../src/core/layer-manager.js';
import { buildStyle, graticule } from '../../src/styles/build-style.js';
import { THEME_IDS } from '../../src/styles/themes.js';
import { describe } from '../../src/core/details.js';
import { prepareWarnings } from '../../src/layers/warnings.js';

test('zehn Wolkenarten als grafische Profile; Höhen aus Daten bleiben unzulässig', () => {
  assert.equal(Object.keys(CLOUD_STYLES).length, 10);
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
    open, isProgram: (o) => open.has(o), VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4, ACTIVE_UNIFORMS: 5,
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
  // Seit 0.9 gehören fertige Programme dem Kontext und werden wiederverwendet; alles andere wird frei.
  assert.deepEqual([...gl.open].map((o) => o.kind), ['Program']);
  const again = createPool(gl); again.program('vs', 'fs'); again.dispose();
  assert.equal(gl.open.size, 1, 'gleiches Shaderpaar wird nicht erneut übersetzt');
});

test('Zeichenhierarchie: Information liegt über Darstellung, Warnfüllung unter den Wolken', () => {
  const at = (s) => { const i = SLOTS.indexOf(s); assert.ok(i >= 0, s); return i; };
  const order = ['field', 'tint', 'boundary', 'atmosphere', 'flash', 'area', 'ring', 'hazard', 'point', 'cluster', 'selected', 'label'];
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

import { bakeVolume, buildBody, seedOf, sweep, BODY_STYLES, SDF_RANGE } from '../../src/fx/cloud-volume.js';
import { cloudViewFactor, heightScale } from '../../src/layers/cloud-model.js';

test('ATM-01/02: Wolkenkörper sind aus der Kennung reproduzierbar und je Profil verschieden', () => {
  const job = { seed: seedOf('zelle-7'), rise: 0.6, sun: [0.5, 0.4, 0.6], k: 80, size: 48 }, prints = new Set();
  assert.equal(seedOf('zelle-7'), seedOf('zelle-7')); assert.notEqual(seedOf('zelle-7'), seedOf('zelle-8'));
  for (const style of BODY_STYLES) {
    const a = bakeVolume({ ...job, style }), b = bakeVolume({ ...job, style });
    assert.deepEqual(a.data, b.data, `${style}: gleiche Kennung, gleicher Körper`);
    assert.equal(a.data.length, a.nx * a.ny * a.nz * 4);
    let solid = 0; for (let i = 0; i < a.data.length; i += 4) if (a.data[i] > 128) solid++;
    assert.ok(solid > 40, `${style}: Körper nicht leer`);
    prints.add(`${a.nx}|${a.ny}|${a.nz}|${solid}`);
  }
  assert.equal(prints.size, BODY_STYLES.length);
  for (const s of Object.values(CLOUD_STYLES)) assert.ok(BODY_STYLES.includes(s.body));
});

test('ATM-01: Gewitterwolke hat Turm, einseitig ausgezogenen Schirm und breite Basis', () => {
  const { puffs, box } = buildBody('storm', 5, 0.86), top = puffs.filter((p) => p.z > 0.65 && p.soft > 0.5);
  assert.ok(Math.max(...top.map((p) => p.x)) > 0.9, 'Amboss reicht weit in Abströmrichtung');
  assert.ok(box.x1 > -box.x0 * 1.15, 'Silhouette ist unsymmetrisch');
  assert.ok(puffs.filter((p) => p.z < 0.12).length > 20, 'geschlossene Basis');
  assert.ok(Math.max(...puffs.map((p) => p.z)) > 0.8);
});

test('ATM-03: Besonnung fällt vom Licht weg ab und bleibt von der Lichtrichtung abhängig', () => {
  const n = [8, 8, 8], mass = new Float32Array(512).fill(1), up = sweep(mass, n, [0.1, 0.1, 0.1], [0, 0, 1], 10);
  assert.ok(up[0] > up[448] * 5, 'unten liegt mehr Wolke über dem Punkt als oben');
  const side = sweep(mass, n, [0.1, 0.1, 0.1], [1, 0, 0.05], 10);
  assert.ok(side[0] > side[7]);
});

test('Darstellung: hohe Bewölkung ohne Vorhang, große Gebiete gedeckelt, Deckung nach Ansicht', () => {
  assert.ok(CLOUD_STYLES.veil.high && CLOUD_STYLES.altocumulus.high && !CLOUD_STYLES.storm.high);
  assert.equal(heightScale(50), 1); assert.ok(heightScale(400) < 0.3);
  assert.ok(cloudViewFactor(0) < 0.2 && cloudViewFactor(0, 0.9) === 0.9 && cloudViewFactor(60) > 0.95);
  assert.throws(() => validateCloudAreas({ areas: [{ id: 'a', center: [8, 53], radiusKm: 5 }, { id: 'a', center: [9, 53], radiusKm: 5 }] }), /doppelt/);
  assert.throws(() => validateCloudAreas({ areas: [{ center: [NaN, 53], radiusKm: 5 }] }));
  assert.equal(SDF_RANGE > 0, true);
});

test('Gewitterformen: sechs verschiedene Körper, je Kennung anders, der bisherige bleibt bitgleich', async () => {
  const { STORM_FORMS, bodyName } = await import('../../src/layers/cloud-model.js'), prints = new Set(), storm = CLOUD_STYLES.storm;
  assert.equal(Object.keys(STORM_FORMS).length, 6);
  assert.equal(bodyName(storm), 'storm'); assert.equal(bodyName(CLOUD_STYLES.cumulus, 'super'), 'cumulus');
  for (const form of Object.keys(STORM_FORMS)) for (const seed of [1, 2, 77]) {
    const a = buildBody(bodyName(storm, form), seed, 0.86), b = buildBody(bodyName(storm, form), seed, 0.86);
    assert.deepEqual(a, b, 'wiederholbar'); assert.ok(a.puffs.every((p) => [p.x, p.y, p.z, p.r].every(Number.isFinite) && p.r > 0)); assert.ok(a.puffs.length < 3200);
    assert.ok(a.box.x1 - a.box.x0 < 3.9 && a.box.y1 - a.box.y0 < 3.7 && a.box.z1 < 1.35, `${form} ${seed}`); prints.add([a.puffs.length, a.box.x1.toFixed(4)].join());
  }
  assert.equal(prints.size, 18);
  assert.ok(buildBody('storm.growing', 4, 0.86).puffs.every((p) => p.soft < 0.2), 'wachsende Zelle ohne Schirm');
  assert.throws(() => buildBody('storm.quatsch', 1, 0.86)); assert.throws(() => validateCloudAreas({ areas: [{ center: [9, 53], radiusKm: 40, form: 'quatsch' }] }), /Gewitterform/);
  assert.equal(validateCloudAreas({ areas: [{ center: [9, 53], radiusKm: 40, form: 'super' }] })[0].form, 'super');
});

test('Automatik: im Stand scharf, in Bewegung nach Zeit; Messung mit Wartezeit drückt nicht auf die unterste Stufe', () => {
  const run = (g, ms, n = 200) => { for (let i = 0; i < n; i++) g.sample(ms + (i % 3), i * 40); return g.level; };
  assert.equal(run(createGovernor(), 18), 'eco', 'so blieb die Wolke auf Telefonen bisher grob');
  const move = createGovernor(); move.budget(MOVE_FENCE_MS); assert.equal(run(move, 18), 'medium');
  const rest = () => createGovernor({ start: 'high', budgetMs: STILL_MS });
  assert.equal(run(rest(), 35), 'high'); assert.equal(run(rest(), 90, 6), 'medium'); assert.equal(run(rest(), 400), 'eco', 'ohne Grafikkarte weiter sparsam');
});

test('Nachtlicht: Tag bleibt unverändert, Nacht wird heller, Richtung und Reihenfolge bleiben', async () => {
  const { nightReadable, resolveLight } = await import('../../src/core/lighting.js'), day = resolveLight('auto', { altitudeDeg: 40, azimuthDeg: 180 }), night = resolveLight('auto', { altitudeDeg: -40, azimuthDeg: 20 });
  assert.equal(nightReadable(day, 1), day); assert.equal(nightReadable(night, 0), night); assert.equal(nightReadable(night), night);
  const lit = nightReadable(night, 1), half = nightReadable(night, 0.5);
  for (const k of ['sun', 'sky', 'bounce']) for (let i = 0; i < 3; i++) assert.ok(lit[k][i] > half[k][i] && half[k][i] > night[k][i] && lit[k][i] < day.sun[2]);
  assert.deepEqual(lit.dir, night.dir); assert.ok(lit.sun[2] > lit.sun[1] && lit.sun[1] > lit.sun[0], 'kühles Licht');
});

test('Gewässernamen: in jedem Stil mit lesbarem Saum', async () => {
  const { buildStyle, contrast } = await import('../../src/styles/build-style.js'), { THEME_IDS } = await import('../../src/styles/themes.js');
  for (const id of THEME_IDS) { const { paint } = buildStyle(id, { base: 'openfreemap' }).layers.find((l) => l.id === 'label-water'); assert.ok(contrast(paint['text-color'], paint['text-halo-color']) >= 3, id); }
});
