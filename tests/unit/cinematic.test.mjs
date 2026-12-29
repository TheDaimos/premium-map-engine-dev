// Prüfungen der Ausbaustufe 0.8: Bewegung, Blitzarten, gemeinsames Licht, Gelände (ohne Browser).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMotion, driftAt, motionHash, MOTION_PROFILES, WARP, WARP_LIMIT } from '../../src/fx/cloud-motion.js';
import { bakeVolume, BODY_STYLES, buildBody } from '../../src/fx/cloud-volume.js';
import { chooseEffect, depthAt, planEffect, strikeType } from '../../src/lightning/strike-effects.js';
import { effectStrikes, prepareStrikes } from '../../src/layers/lightning.js';
import { flashIntensity, FLASH_LENGTH, createFlashQueue } from '../../src/fx/flash-queue.js';
import { LIGHT_PROFILES, resolveLight, skyColors, sunAt } from '../../src/core/lighting.js';
import { buildStyle, shadeAt, validateDem } from '../../src/styles/build-style.js';
import { THEME_IDS, theme } from '../../src/styles/themes.js';
import { capabilities } from '../../src/views/profiles.js';
import { mercator } from '../../src/fx/gl.js';

const box = { x0: -1.2, x1: 1.6, y0: -1, y1: 1, z1: 1 };
test('MOT8: gleiche Zeit ergibt denselben Zustand, auch rückwärts und nach Neuaufbau', () => {
  const a = createMotion(77, box), b = createMotion(77, box), at = (m, t) => motionHash(m.at(t));
  const forward = [0, 10, 20, 30].map((t) => at(a, t));
  assert.equal(new Set(forward).size, 4, 'Zustände unterscheiden sich');
  assert.deepEqual([30, 20, 10, 0].map((t) => at(a, t)).reverse(), forward);
  assert.deepEqual([0, 10, 20, 30].map((t) => at(b, t)), forward);
  assert.notEqual(at(createMotion(78, box), 10), forward[1], 'andere Wolke, andere Bewegung');
});
test('MOT8: Bewegung bleibt klein, stetig und lässt Basis und Rand stehen', () => {
  const m = createMotion(5, box), [nx, ny, nz] = WARP;
  let step = 0, most = 0;
  for (let t = 0; t < 120; t += 2) {
    const p = Float32Array.from(m.at(t)), q = m.at(t + 0.125); // Abstand zweier Bilder bei 8 Bildern je Sekunde
    for (let i = 0; i < p.length; i++) { step = Math.max(step, Math.abs(p[i] - q[i])); most = Math.max(most, Math.abs(p[i])); }
    for (let i = 0; i < nx * ny * 4; i++) assert.ok(Math.abs(p[i]) < 0.02, 'unterste Schicht ruht nahezu');
    for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) assert.ok(Math.abs(p[((z * ny + y) * nx) * 4]) < 0.012, 'Rand des Kastens ruht');
  }
  assert.ok(most <= WARP_LIMIT && most > 0.01, `größte Verschiebung ${most}`);
  assert.ok(step < 0.0025, `Sprung je Bild ${step}`);
});
test('MOT8: kein gemeinsamer Takt und kein Rücksprung', () => {
  const m = createMotion(9, box), base = Float32Array.from(m.at(0)), diff = (t) => { const f = m.at(t); let s = 0; for (let i = 0; i < f.length; i++) s += (f[i] - base[i]) ** 2; return Math.sqrt(s); };
  const far = Array.from({ length: 300 }, (_, i) => diff(20 + i * 2)); // 20 s bis 10 min
  assert.ok(Math.min(...far) > 0.25 * (far.reduce((a, b) => a + b) / far.length), 'kehrt nie zum Anfangszustand zurück');
  assert.ok(motionHash(m.at(50, 0)) === motionHash(new Float32Array(base.length)), 'Weite 0 = keine Verformung');
  assert.equal(MOTION_PROFILES.static.rate, 0);
  for (const t of [0, 1e4, 3e7]) assert.ok(driftAt(t).every((v) => v >= 0 && v < 1), 'Rauschversatz bleibt genau');
});
test('ATM8: alle zehn Körper bauen sich reproduzierbar und ohne ungültige Werte', () => {
  assert.equal(BODY_STYLES.length, 10);
  for (const style of BODY_STYLES) {
    const job = { style, seed: 42, rise: 0.4, sun: [0.5, 0.3, 0.7], k: 70, size: 40 }, a = bakeVolume(job), b = bakeVolume(job);
    assert.deepEqual(a.data, b.data, style);
    assert.ok(a.data.some((v, i) => i % 4 === 0 && v > 150), `${style} hat einen Körper`);
    assert.ok(buildBody(style, 42, 0.4).puffs.every((p) => [p.x, p.y, p.z, p.r].every(Number.isFinite)));
  }
});

// --- Blitzarten ---
const cloud = (id, center, radiusKm, style = 'storm') => {
  const c = mercator(center), volume = bakeVolume({ style, seed: 11, rise: 0.8, sun: [0.4, 0.3, 0.8], k: 80, size: 48 }), { box: b } = volume, zb = 0.3;
  return { id, c, radius: radiusKm * 1000 * c.unit, axis: [1, 0], ground: 0, zb, lo: [b.x0, b.y0, zb], hi: [b.x1, b.y1, zb + b.z1], high: false, volume };
};
const A = cloud('a', [8, 53.5], 60), B = cloud('b', [10, 53.5], 45), sky = [A, B];
const strike = (o) => ({ id: 'x', seed: 5, lngLat: [8.1, 53.4], type: 'unknown', ...o });
test('LGT8-01: Typ nur aus dem gelieferten Feld, nie geraten', () => {
  assert.equal(strikeType({ strikeType: 'IC' }), 'ic'); assert.equal(strikeType({}), 'unknown'); assert.equal(strikeType({ strikeType: 'toString' }), 'unknown'); assert.equal(strikeType({ type: 'cg', polarity: -1 }), 'unknown');
  assert.equal(chooseEffect(strike({}), sky).kind, 'diffuse');
  assert.equal(chooseEffect(strike({ lngLat: [20, 40] }), sky).kind, 'none', 'ohne Wolke kein Licht');
  assert.equal(chooseEffect(strike({}), []).kind, 'none');
  assert.equal(chooseEffect(strike({ type: 'ic', lngLat: [20, 40] }), sky).kind, 'none');
  assert.equal(chooseEffect(strike({ cloudId: 'weg' }), sky).kind, 'none', 'unbekannte Zuordnung wird nicht ersetzt');
  assert.equal(planEffect(strike({}), sky).segments.length, 0, 'unbekannter Typ zeigt keinen Kanal');
  assert.equal(chooseEffect(strike({}), [{ ...A, high: true }]).kind, 'none', 'Schleierwolken leuchten nicht');
});
test('LGT8-02: Kanal in der Wolke liegt im Körper und nie am Boden', () => {
  for (let seed = 1; seed < 40; seed++) {
    const p = planEffect(strike({ type: 'ic', seed }), sky);
    assert.equal(p.kind, 'ic'); assert.equal(p.foot, null); assert.ok(p.segments.length > 60);
    const z = p.segments.flatMap((s) => [s[2], s[5]]).map((v) => (p.origin.z + v * p.scale) / A.radius);
    assert.ok(Math.min(...z) >= A.lo[2], `Seed ${seed}: tiefster Punkt ${Math.min(...z)} unter der Basis`);
    const inside = p.segments.filter((s) => depthAt(A, [(p.origin.x - A.c.x) / A.radius + s[0], (p.origin.y - A.c.y) / A.radius + s[1], (p.origin.z + s[2] * p.scale) / A.radius]) > -0.06).length;
    assert.ok(inside / p.segments.length > 0.6, `Seed ${seed}: nur ${inside}/${p.segments.length} am oder im Körper`);
    assert.ok(p.lights.length <= 4 && p.lights.every((l) => Number.isFinite(l.x + l.y + l.z) && l.power > 0));
  }
  assert.deepEqual(planEffect(strike({ type: 'ic' }), sky), planEffect(strike({ type: 'ic' }), sky), 'wiederholbar');
});
test('LGT8-03: Wolke zu Wolke nur mit Zuordnung, Bodenblitz nur mit Bodenpunkt', () => {
  assert.equal(chooseEffect(strike({ type: 'cc' }), sky).kind, 'diffuse', 'ohne zweite Region keine Verbindung');
  assert.equal(chooseEffect(strike({ type: 'cc', cloudIds: ['a', 'fehlt'] }), sky).kind, 'diffuse');
  assert.equal(chooseEffect(strike({ type: 'cc', cloudIds: ['a', 'a'] }), sky).kind, 'diffuse');
  assert.equal(chooseEffect(strike({ type: 'cc', to: [10.05, 53.45] }), sky).to.id, 'b');
  const cc = planEffect(strike({ type: 'cc', cloudIds: ['a', 'b'] }), sky);
  assert.ok(cc.segments.every((s) => cc.origin.z + Math.min(s[2], s[5]) * cc.scale > A.zb * A.radius * 0.5), 'keine Bodenberührung'); assert.equal(cc.foot, null);
  const cg = planEffect(strike({ type: 'cg' }), sky), m = mercator([8.1, 53.4]);
  assert.deepEqual([cg.foot.x, cg.foot.y], [m.x, m.y], 'Fußpunkt genau am gelieferten Ort');
  assert.ok(cg.segments.some((s) => Math.hypot(s[3], s[4], s[5]) < 1e-9), 'Kanal endet am Fußpunkt');
  const own = planEffect(strike({ type: 'cg', ground: [8.2, 53.3] }), sky), g = mercator([8.2, 53.3]); assert.deepEqual([own.foot.x, own.foot.y], [g.x, g.y]);
  assert.equal(chooseEffect(strike({ type: 'cg', ground: false }), sky).kind, 'diffuse', 'ohne bestätigten Bodenpunkt kein Einschlag');
});
test('LGT8-04: ein weicher Impuls, begrenzte Rate, kein Ereignis verloren oder doppelt', () => {
  for (const soft of [false, true]) {
    const v = Array.from({ length: 700 }, (_, i) => flashIntensity(i / 1000, soft)), top = v.indexOf(Math.max(...v));
    assert.ok(v.slice(1, top).every((x, i) => x >= v[i]) && v.slice(top + 1).every((x, i) => x <= v[top + i] + 1e-9), 'genau ein Maximum');
    assert.equal(flashIntensity(FLASH_LENGTH + 0.01, soft), 0);
  }
  const q = createFlashQueue(), list = Array.from({ length: 200 }, (_, i) => ({ id: `s${i}` })), seen = []; q.sync(list);
  let impulses = 0; for (let t = 0; t < 60; t += 0.02) { const h = q.at(t); if (h.strike && h.age === 0) { impulses++; seen.push(h.strike.id, ...h.also.map((s) => s.id)); } }
  assert.ok(impulses <= 6 && new Set(seen).size === seen.length);
  q.sync(list); assert.equal(q.at(1000).strike, null, 'kein zweites Aufleuchten');
  const r = createFlashQueue(); r.sync([{ id: 'a' }, { id: 'b' }]); r.skip(); r.sync([{ id: 'a' }, { id: 'b' }]); assert.equal(r.at(5).strike, null, 'nach einer Pause wird nichts nachgeholt'); r.sync([{ id: 'c' }, { id: 'a' }]); assert.equal(r.at(9).strike.id, 'c', 'Neues leuchtet');
});
test('LGT8: Zuordnungsfelder werden unverändert durchgereicht, Zählung bleibt unberührt', () => {
  const f = (id, p) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [8, 53] }, properties: { id, time: '2026-01-01T12:00:00Z', ...p } }), fc = { features: [f('1', { strikeType: 'cc', cloudIds: ['a', 'b'] }), f('2', { strikeType: 'cg', ground: false }), f('3', {})] };
  const before = JSON.stringify(fc), out = effectStrikes(prepareStrikes(fc, { now: '2026-01-01T12:01:00Z' }));
  assert.deepEqual(out.map((s) => s.type).sort(), ['cc', 'cg', 'unknown']); assert.deepEqual(out.find((s) => s.id === '1').cloudIds, ['a', 'b']); assert.equal(out.find((s) => s.id === '2').ground, false);
  assert.equal(JSON.stringify(fc), before);
});

// --- Licht ---
test('LIT8-01: ein Licht für alles, Herkunft benannt, stetiger Tagesgang', () => {
  assert.equal(resolveLight('golden').source, 'style'); assert.equal(resolveLight('auto').label, 'Tag');
  assert.equal(resolveLight('auto', { altitudeDeg: 50, azimuthDeg: 180 }).source, 'caller');
  assert.equal(resolveLight('day', { altitudeDeg: NaN, azimuthDeg: 1 }).source, 'style');
  let last = null;
  for (let h = 60; h > -30; h -= 0.25) {
    const l = resolveLight('auto', { altitudeDeg: h, azimuthDeg: 200 + (60 - h) }), v = [...l.sun, ...l.sky, ...l.dir.map((x) => x * Math.min(1, Math.max(...l.sun))), l.veil]; // Richtung zählt nur, soweit Licht da ist
    assert.ok(Math.abs(Math.hypot(...l.dir) - 1) < 1e-9 && l.dir[2] > 0.15, 'Richtung gültig, nie endlose Schatten');
    if (last) assert.ok(Math.max(...v.map((x, i) => Math.abs(x - last[i]))) < 0.14, `Sprung bei ${h}°`);
    last = v;
  }
  for (const id of THEME_IDS) for (const p of Object.keys(LIGHT_PROFILES)) { const c = skyColors(theme(id), resolveLight(p)); assert.ok([...c.top, ...c.low, ...c.glow].every((x) => x >= 0 && x <= 1.2), `${id}/${p}`); }
});
test('LIT8-01: Sonnenstand stimmt mit bekannten Werten überein', () => {
  const near = (t, p, alt, az, tol = 0.35) => { const s = sunAt(t, p); assert.ok(Math.abs(s.altitudeDeg - alt) < tol && Math.abs(s.azimuthDeg - az) < tol * 2, `${t}: ${s.altitudeDeg.toFixed(2)}/${s.azimuthDeg.toFixed(2)}`); };
  // Höchststand: 90° − Breite + Deklination; Greenwich zur Tagundnachtgleiche und zur Sommersonnenwende
  near('2026-06-21T12:02:00Z', [0, 50], 63.44, 180); near('2026-12-21T11:58:00Z', [0, 50], 16.56, 180); near('2026-03-20T12:07:30Z', [0, 0], 90, 180, 200);
  assert.ok(sunAt('2026-06-21T00:00:00Z', [0, 50]).altitudeDeg < -15); assert.ok(sunAt('2026-03-20T06:00:00Z', [0, 50]).azimuthDeg < 95);
  assert.throws(() => sunAt('Unsinn', [0, 0]));
});

// --- Gelände ---
const dem = { tiles: ['/dem/{z}/{x}/{y}.webp'], encoding: 'terrarium', attribution: 'Quelle', maxzoom: 6 };
test('TER8-01: Höhenquelle nur mit Kodierung und Quellenangabe; ohne Quelle keine Geländeebene', () => {
  assert.equal(validateDem(null), null);
  assert.throws(() => validateDem({ ...dem, attribution: '' }), /Quellenangabe/); assert.throws(() => validateDem({ ...dem, encoding: 'gray' }), /Kodierung/); assert.throws(() => validateDem({ ...dem, tiles: [] }));
  const without = buildStyle('horizont', { base: 'offline' }), withDem = buildStyle('horizont', { base: 'offline', dem });
  assert.ok(!without.layers.some((l) => l.id.startsWith('terrain-')) && without.layers.some((l) => l.id === 'relief'));
  assert.equal(withDem.sources['pme-dem'].attribution, 'Quelle'); assert.equal(withDem.terrain, undefined, '3D erst auf ausdrücklichen Wunsch');
  const shade = shadeAt(1, 8); assert.deepEqual([shade[3], shade[4], shade[5]], [10, 0.62, 12.5]); assert.ok(shade[6] < 0.2 && shadeAt(2, 8)[4] === 1, 'Stärke begrenzt, ganz nah fast aus');
  const ids = withDem.layers.map((l) => l.id); assert.ok(ids.indexOf('terrain-shade') < ids.indexOf('pme-anchor-field'), 'Gelände liegt unter allen Wetterdaten');
  assert.equal(capabilities([], { terrain: false }).terrain, false); assert.equal(capabilities([], { terrain: true }).terrain, true);
  assert.ok(!JSON.stringify(buildStyle('platin', { base: 'offline' })).includes('http'), 'keine fest eingebaute Netzquelle');
});
