// 0.9.1: ruhige Wolken, atmosphärische Blitze, Ereignisblitze.
import test from 'node:test';
import assert from 'node:assert/strict';
import { follows, reprojection, settle } from '../../src/fx/steady.js';
import { ACTIVITY_LEVELS, activityValue, levelOfBody, readActivity } from '../../src/lightning/storm-activity.js';
import { AIR_PAUSE, airIntensity, airLength, createAtmosphere, meanGap, shares } from '../../src/fx/atmosphere.js';
import { bodyPoint, chooseEffect, depthAt, planEffect } from '../../src/lightning/strike-effects.js';
import { createFlashQueue, FLASH_LENGTH } from '../../src/fx/flash-queue.js';
import { effectsAllowed, effectStrikes, lightningLayer, prepareStrikes, strengthOf } from '../../src/layers/lightning.js';
import { LayerManager } from '../../src/core/layer-manager.js';
import { VIEW_PROFILES } from '../../src/views/profiles.js';
import { EFFECT_DEFAULTS, lightningOptions } from '../../src/ui/effects-panel.js';
import { fromGewitterRadar, lightningFromRouter, strikesFromHomeAssistant } from '../../src/adapters/index.js';
import { groupStrikes, readStrikes } from '../../src/lightning/cluster-engine.js';
import { mercator } from '../../src/fx/gl.js';
import { FIGURE_SCALE, limitingMagnitude, starField } from '../../src/sky/star-field.js';
import { planetsAt } from '../../src/sky/planets.js';
import { createMeteors, meteorGap, showerAt } from '../../src/sky/meteors.js';
import { moonAt, resolveLight, shownAltitude, skyBodies, sunAt } from '../../src/core/lighting.js';

const NOW = Date.UTC(2026, 11, 27, 12), MIN = 60000;
const mul = (a, b) => { const o = new Float64Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const camera = (turn, tilt, away = 500) => { const f = 2, n = 10, F = 5000, c = Math.cos(turn), s = Math.sin(turn), C = Math.cos(-tilt), S = Math.sin(-tilt);
  return mul([f, 0, 0, 0, 0, f, 0, 0, 0, 0, (F + n) / (n - F), -1, 0, 0, (2 * F * n) / (n - F), 0], mul([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -away, 1], mul([1, 0, 0, 0, 0, C, S, 0, 0, -S, C, 0, 0, 0, 0, 1], [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]))); };
const clip = (m, p) => [0, 1, 2, 3].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);

test('CLD9-01: Bildübernahme trifft den früheren Bildpunkt genau, in jeder Tiefe', () => {
  const now = camera(0.12, 1.02, 480), old = camera(0.1, 1, 500), rows = reprojection(now, old, 500);
  for (const p of [[60, -40, 80], [-120, 90, 0], [10, 200, 140]]) {
    const n = clip(now, p), o = clip(old, p), v = [n[0] / n[3], n[1] / n[3], 1, 500 / n[3]], [x, y, w] = rows.map((r) => r.reduce((q, a, i) => q + a * v[i], 0));
    assert.ok(Math.abs(x / w - o[0] / o[3]) < 1e-9 && Math.abs(y / w - o[1] / o[3]) < 1e-9);
  }
  assert.equal(reprojection(new Float64Array(16), old), null);
});

test('CLD9-01: kleine Schritte werden fortgeführt, Sprünge beginnen neu, am Ende zählt nur das saubere Bild', () => {
  assert.equal(follows(camera(0.12, 1), camera(0.1, 1), 500), true);
  assert.equal(follows(camera(1.4, 1), camera(0.1, 1), 500), false);
  assert.equal(follows(camera(0.1, 1, 200), camera(0.1, 1, 500), 200), false);
  assert.deepEqual([settle(1, 8), settle(8, 8), settle(20, 8)], [0, 1, 1]);
  for (let i = 1; i < 8; i++) assert.ok(settle(i + 1, 8) > settle(i, 8));
});

test('ATM9-01: Aktivität nur aus gelieferten, gültigen Angaben', () => {
  assert.deepEqual(Object.values(ACTIVITY_LEVELS).map((l) => l.value), [0, 0.25, 0.5, 0.75, 1]);
  const at = (a) => readActivity(a, { now: NOW }), time = NOW - MIN;
  for (const [a, why] of [[undefined, /keine Aktivität/], [{ level: 'high' }, /Zeitpunkt/], [{ time, level: 'viel' }, /ohne Wert/], [{ time: NOW - 20 * MIN, level: 'high' }, /abgelaufen/], [{ time: NOW + 10 * MIN, level: 'high' }, /Zukunft/], [{ time, level: 'none' }, /keine Gewitter/], [{ time, areas: [] }, /keine Gewitter/]]) { const r = at(a); assert.equal(r.level, 0); assert.match(r.reason, why); }
  assert.equal(at({ time, level: 'high' }).level, 0.75);
  assert.equal(at({ time: NOW - 20 * MIN, validMinutes: 30, level: 0.4 }).level, 0.4);
  assert.equal(activityValue({ strikesPerMinute: 0 }), 0);
  assert.ok(activityValue({ strikesPerMinute: 3 }) < activityValue({ strikesPerMinute: 20 }) && activityValue({ strikesPerMinute: 500 }) === 1);
  assert.equal(activityValue({ strikesPerMinute: -4 }), null);
});

// Kugelförmiger Prüfkörper im Format der echten Wolkenkörper
function body(id, lon, lat, radiusKm, kind = 'storm', extra = {}) {
  const n = 24, data = new Uint8Array(n * n * n * 4), c = mercator([lon, lat]);
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const d = 0.9 - Math.hypot(x / 11.5 - 1, y / 11.5 - 1, z / 11.5 - 1); data[((z * n + y) * n + x) * 4] = Math.round(Math.min(1, Math.max(0, 0.5 + d)) * 255); }
  return { id, c, radius: radiusKm * 1000 * c.unit, axis: [1, 0], ground: 0, zb: 0.3, lo: [-1, -1, 0.3], hi: [1, 1, 1.2], high: false, style: { body: kind }, volume: { nx: n, ny: n, nz: n, data }, ...extra };
}
const cells = [body('a', 7.7, 53.5, 50), body('b', 9.2, 53.5, 44, 'showers')], how = (level, o = {}) => ({ bodies: cells, activity: { level, areas: null }, ...o });
function run(sky, seconds, make) { const out = []; for (let t = 0; t < seconds;) { const r = sky.at(t, make(t)); if (r.strike) { out.push({ t, ...r.strike }); t += airLength(r.strike.shape) + 1e-3; } else t += Number.isFinite(r.next) ? Math.max(0.02, r.next) : 1; } return out; }

test('ATM9-02: ohne Aktivität oder ohne Wolke entsteht kein einziger Impuls', () => {
  assert.equal(run(createAtmosphere(), 600, () => how(0)).length, 0);
  assert.equal(run(createAtmosphere(), 600, () => ({ ...how(1), bodies: [] })).length, 0);
  assert.equal(run(createAtmosphere(), 600, () => ({ ...how(1), bodies: [body('c', 8, 53, 40, 'cumulus'), body('d', 8, 53, 40, 'storm', { high: true })] })).length, 0, 'Quell- und Schleierwolken blitzen nicht');
  const some = run(createAtmosphere(), 600, () => ({ bodies: cells, activity: { level: 1, areas: [{ cloudId: 'b', level: 1 }] } }));
  assert.ok(some.length > 50 && some.every((s) => s.cloudId === 'b'), 'nur die gelieferte Zelle');
  assert.equal(levelOfBody(cells[0], { level: 1, areas: [{ center: [7.6, 53.5], radiusKm: 10, level: 0.5 }] }), 0.5);
});

test('ATM9-03: Häufigkeit und Art folgen der Stufe, unregelmäßig und nie als Stroboskop', () => {
  const rates = [0.25, 0.5, 0.75, 1].map((l) => run(createAtmosphere({ seed: 5 }), 1800, () => how(l)));
  for (let i = 1; i < 4; i++) assert.ok(rates[i].length > rates[i - 1].length * 1.3, `${rates.map((r) => r.length)}`);
  assert.ok(rates[0].every((s) => s.type === 'unknown'), 'gering: nur Aufleuchten');
  assert.ok(rates[3].some((s) => s.type === 'cc') && rates[3].some((s) => s.type === 'ic') && !rates[1].some((s) => s.type === 'cc'));
  assert.ok(Math.max(...rates[0].map((s) => s.power)) < Math.max(...rates[3].map((s) => s.power)));
  for (const list of rates) for (let i = 1; i < list.length; i++) assert.ok(list[i].t - list[i - 1].t >= airLength(list[i - 1].shape) + AIR_PAUSE - 0.01);
  const gaps = rates[3].slice(1).map((s, i) => s.t - rates[3][i].t), mean = gaps.reduce((a, b) => a + b) / gaps.length, dev = Math.sqrt(gaps.reduce((a, g) => a + (g - mean) ** 2, 0) / gaps.length);
  assert.ok(dev / mean > 0.35, 'keine gleichförmige Schleife');
  for (let t = 0; t < 1000; t += 0.25) assert.ok([...rates[3]].filter((s) => s.t >= t && s.t < t + 1).length <= 2, 'höchstens zwei Impulse je Sekunde');
  assert.ok(meanGap(1) < 2 && meanGap(0.25) > 10); assert.ok(shares(0.6).every((v) => v >= 0));
});

test('ATM9-04: Impulse schwellen an und ab, höchstens mit sanftem Nachleuchten', () => {
  for (const shape of [{ stretch: 1 }, { stretch: 1.6, echo: 0.6, soft: true }]) {
    let peaks = 0; for (let s = 0.02, a = 0, b = 0; s < 2; s += 0.01) { const v = airIntensity(s, shape); assert.ok(v >= 0 && v <= 1); if (b > a && b > v && b > 0.05) peaks++; a = b; b = v; }
    assert.ok(peaks <= 2); assert.equal(airIntensity(airLength(shape) + 0.05, shape), 0);
  }
});

test('ATM9-05: Ereignisse haben Vorrang, Stufenwechsel wirken weich, gleiche Folge bei gleichem Zeitpunkt', () => {
  const sky = createAtmosphere(); let r = { next: 0 }, t = 0; while (!r.strike && t < 30) { t += 0.1; r = sky.at(t, how(1, { free: 0.5 })); }
  assert.equal(r.strike, null, 'steht ein Ereignis an, wartet die Atmosphäre');
  const soft = createAtmosphere(); run(soft, 60, () => how(0.25)); soft.at(61, how(1)); assert.ok(soft.level < 0.9 && soft.level > 0.25);
  const a = createAtmosphere().frozen(17.3, how(1)), b = createAtmosphere().frozen(17.3, how(1)); assert.deepEqual(a, b);
  const times = (facing) => run(createAtmosphere(), 200, () => how(1, { facing })).map((s) => [s.t, s.type]); assert.deepEqual(times([0, 1]), times([1, 0]), 'Drehen der Karte ändert die Folge nicht');
  assert.equal(run(createAtmosphere({ seed: 9 }), 600, () => how(1, { dynamic: false })).length, run(createAtmosphere({ seed: 9 }), 600, () => how(0.25, { dynamic: false })).length, 'ohne Dynamik gleichbleibend mäßig');
  assert.ok(run(createAtmosphere({ seed: 9 }), 900, () => how(1, { rate: 0.45 })).length < run(createAtmosphere({ seed: 9 }), 900, () => how(1)).length * 0.75, 'schwache Geräte: seltener');
});

const strike = (id, o = {}, at = [7.7, 53.4]) => ({ type: 'Feature', geometry: at && { type: 'Point', coordinates: at }, properties: { id, time: NOW - MIN, ...o } });
const effects = (features, o) => effectStrikes(prepareStrikes({ features }, { now: NOW }), o);

test('EVT9-01: atmosphärische Impulse berühren Zählung, Cluster und Ereignisliste nicht', () => {
  const features = Array.from({ length: 40 }, (_, i) => strike(`s${i}`, {}, [7.5 + i * 0.01, 53.4])), group = (data) => groupStrikes({ strikes: readStrikes(data).strikes, now: NOW, zoom: 7, radii: {} });
  const plain = { type: 'FeatureCollection', features }, lively = { ...plain, activity: { time: NOW, level: 'extreme' } };
  assert.deepEqual(group(lively), group(plain)); assert.deepEqual(effects(lively.features), effects(plain.features));
  assert.ok(run(createAtmosphere(), 60, () => how(1)).every((s) => s.air === true && s.id.startsWith('luft:')));
});

test('EVT9-02: ohne Ort kein Effekt, unvollständige Angaben stören nicht', () => {
  assert.deepEqual(effects([strike('x', {}, null), strike('y', {}, [NaN, 53]), { type: 'Feature', geometry: { type: 'Polygon', coordinates: [] }, properties: { id: 'z', time: NOW } }, strike('ohneZeit', { time: undefined })], { sketch: true }), []);
  const [e] = effects([strike('ok', {}, [7.71, 53.41])], { sketch: true }); assert.deepEqual(e.lngLat, [7.71, 53.41]);
});

test('EVT9-03: unbekannter Typ – Erdblitz nur auf Wunsch, als Illustration, am gelieferten Ort', () => {
  const [plain] = effects([strike('a')]), [sketch] = effects([strike('a')], { sketch: true });
  assert.equal(chooseEffect(plain, cells).kind, 'diffuse'); assert.equal(chooseEffect(plain, []).kind, 'none');
  const p = planEffect(sketch, cells); assert.equal(p.kind, 'cg'); assert.equal(p.illustrative, true); assert.equal(sketch.type, 'unknown', 'der Typ bleibt unbekannt');
  const m = mercator([7.7, 53.4]); assert.ok(Math.hypot(p.foot.x - m.x, p.foot.y - m.y) < 1e-12);
  const last = p.segments.reduce((q, s) => (s[5] < q[5] ? s : q)); assert.ok(Math.abs(last[5]) < 1e-9 && Math.hypot(last[3], last[4]) < 1e-9, 'Kanal endet genau am Fußpunkt');
  assert.ok(p.lights.length > 0, 'beteiligte Wolke wird beleuchtet');
  assert.equal(planEffect({ ...sketch, type: 'cg' }, cells).illustrative, false);
  for (const type of ['ic', 'cc']) assert.notEqual(chooseEffect(effects([strike('b', { strikeType: type })], { sketch: true })[0], cells).kind, 'cg', 'gelieferter Typ geht vor');
  assert.equal(chooseEffect(effects([strike('c', { ground: false })], { sketch: true })[0], cells).kind, 'diffuse', '„nicht am Boden“ zeichnet nie einen Erdblitz');
  assert.equal(planEffect(sketch, [], { topHeight: 1 }).foot !== null, true, 'ohne Wolke nur der Kanal');
});

test('EVT9-04: dasselbe Ereignis leuchtet nur einmal, auch mit anderer Kennung oder ohne ID', () => {
  const q = createFlashQueue(), shown = (list) => { q.sync(effects(list)); let n = 0; for (let t = shown.t; t < shown.t + 60; t += 0.2) { const h = q.at(t); if (h.strike && h.age === 0) n += 1 + h.also.length; } shown.t += 60; return n; }; shown.t = 0;
  assert.equal(shown([strike('a')]), 1); assert.equal(shown([strike('a')]), 0);
  assert.equal(shown([strike('zweite-quelle')]), 0, 'gleicher Ort, gleiche Zeit');
  assert.equal(shown([strike('a'), strike('neu', { time: NOW - 2000 })]), 1);
  assert.equal(shown([strike(undefined, { time: NOW - 5000 }, [8, 53])]), 1); assert.equal(shown([strike(undefined, { time: NOW - 5000 }, [8, 53])]), 0);
  assert.equal(shown([strike(undefined, { time: NOW - 4000 }, [8, 53])]), 1, 'neuer Zeitpunkt am selben Ort');
  assert.ok(FLASH_LENGTH < 1);
});

test('EVT9-05: Historie leuchtet nur in der Wiedergabe', () => {
  assert.equal(effectsAllowed({ phase: 'live', now: NOW - 3600000 }, NOW), false);
  assert.equal(effectsAllowed({ phase: 'replay', now: NOW - 3600000 }, NOW), true);
});

test('SET9-01: alle Schalter überstehen Ansicht, Stilwechsel und neue Daten', () => {
  let seen; const map = { getLayer: () => null, addLayer() {}, removeLayer() {}, hasImage: () => false, removeImage() {}, style: { imageManager: null } };
  const m = new LayerManager(map, { lightning: { slot: 'cluster', keep: lightningLayer.keep, mount: ({ options }) => { seen = options; return { layerIds: [], update: (d, o) => { seen = o; }, setVisible() {}, setOpacity() {}, detach() {}, remove() {} }; } } });
  const mine = lightningOptions({ ...EFFECT_DEFAULTS, atmosphere: false, events: true, groundUnknown: true, atmosphereStrength: 0.55, eventStrength: 1.35, dynamicActivity: false });
  const deliver = (t) => fromGewitterRadar({ home: [9, 53], radii: {}, now: t, strikes: [], activity: { time: t, level: 'low' } }).layers[0];
  const keep = () => Object.fromEntries(Object.keys(mine).map((k) => [k, seen[k]]));
  m.add('l', { ...deliver(1), options: { ...deliver(1).options, ...mine } }); assert.deepEqual(keep(), mine);
  for (const v of ['storm3d', 'hazard', 'classic']) { m.setViewOptions('l', VIEW_PROFILES[v].options.lightning); assert.deepEqual(keep(), mine, v); }
  m.update('l', deliver(2)); m.remountAll(); assert.deepEqual(keep(), mine);
  assert.equal(m.list()[0].activity, true);
  assert.deepEqual([EFFECT_DEFAULTS.atmosphere, EFFECT_DEFAULTS.events, EFFECT_DEFAULTS.groundUnknown], [true, true, true], 'Erdblitz zum gemeldeten Ort ist seit 27.12.2026 Vorgabe (D-45), bleibt abschaltbar');
  assert.deepEqual([strengthOf(undefined), strengthOf(9), strengthOf(-1), strengthOf(NaN)], [1, 1.4, 0, 1]);
});

test('ADP9-01: Aktivität wird durchgereicht, Home Assistant und Router ohne erfundene Angaben', () => {
  assert.equal(fromGewitterRadar({ strikes: [] }).layers[0].data.activity, undefined);
  const { strikes, rejected } = strikesFromHomeAssistant({
    'geo_location.lightning_strike_1': { state: '12', last_changed: '2026-12-27T11:59:00Z', attributes: { latitude: 53.4, longitude: 7.7, distance: 12 } },
    'geo_location.lightning_strike_2': { state: '3', last_changed: '2026-12-27T11:59:00Z', attributes: {} },
    'sensor.blitz_lightning_distance': { state: '4', attributes: {} } });
  assert.deepEqual(strikes, [{ id: 'geo_location.lightning_strike_1', lat: 53.4, lon: 7.7, firstSeen: Date.UTC(2026, 11, 27, 11, 59) }]); assert.equal(rejected.length, 1);
  const event = (lightning_type, id) => ({ id, event_type: 'lightning_strike', lightning_type, latitude: 53.4, longitude: 7.7, observed_at: '2026-12-27T11:59:00Z' });
  const f = lightningFromRouter({ events: [event('cloud', 'a'), event('ground_or_unspecified', 'b'), event(null, 'c')] }).layers[0].data.features.map((x) => x.properties);
  assert.deepEqual(f.map((p) => [p.ground, p.strikeType]), [[false, undefined], [undefined, undefined], [undefined, undefined]]);
});

test('EVT9-10: Der Erdblitz reicht auch am Wolkenrand bis in die Wolke, der Fußpunkt bleibt am gelieferten Ort', () => {
  const b = cells[0], toBody = (x, y) => { const u = (x - b.c.x) / b.radius, v = (y - b.c.y) / b.radius; return [u * b.axis[0] + v * b.axis[1], -u * b.axis[1] + v * b.axis[0]]; };
  let near = 0;
  for (const [dx, dy] of [[0, 0], [0.5, 0], [-0.6, 0.2], [0.1, -0.75], [0.8, 0.3], [-0.5, -0.7], [0, 0.9]]) {
    const m = bodyPoint(b, [dx, dy, 0]), n = Math.PI - 2 * Math.PI * m.y, lngLat = [m.x * 360 - 180, (180 / Math.PI) * Math.atan(Math.sinh(n))];
    const p = planEffect({ id: 'rand', seed: 7, lngLat, type: 'cg', color: [1, 1, 1] }, [b]), [x, y, z] = p.segments[0];
    assert.ok(Math.hypot(p.foot.x - m.x, p.foot.y - m.y) < b.radius * 1e-6, 'Fußpunkt unverändert');
    const at = [...toBody(p.origin.x + x * p.scale, p.origin.y + y * p.scale), z + (p.origin.z - b.ground) / p.scale];
    let deep = -1; for (const e of [0, 0.02, -0.02]) deep = Math.max(deep, depthAt(b, [at[0], at[1], at[2] + e]));
    assert.ok(deep > 0, `Kanalende in der Wolke bei ${dx}/${dy}: ${deep}`); near++;
  }
  assert.equal(near, 7);
});

test('SKY9-01: Mondstand trifft bekannte Finsternisse, Sonnenstand unverändert', () => {
  const apart = (a, b) => { const v = (p) => [Math.cos(p.altitudeDeg * Math.PI / 180) * Math.sin(p.azimuthDeg * Math.PI / 180), Math.cos(p.altitudeDeg * Math.PI / 180) * Math.cos(p.azimuthDeg * Math.PI / 180), Math.sin(p.altitudeDeg * Math.PI / 180)], x = v(a), y = v(b); return Math.acos(Math.min(1, x[0] * y[0] + x[1] * y[1] + x[2] * y[2])) * 180 / Math.PI; };
  const burgos = [-3.7, 42.34], total = '2026-08-12T18:29:00Z'; assert.ok(apart(sunAt(total, burgos), moonAt(total, burgos)) < 0.7, 'Sonnenfinsternis 12.08.2026: beide am selben Ort');
  assert.ok(moonAt(total, burgos).illuminated < 0.001);
  assert.ok(moonAt('2026-03-03T11:38:00Z', [9, 53]).illuminated > 0.999, 'Mondfinsternis 03.03.2026: voll beleuchtet');
  const half = moonAt('2026-01-26T04:47:00Z', [9, 53]).illuminated; assert.ok(Math.abs(half - 0.5) < 0.02, `erstes Viertel: ${half}`);
  const noon = sunAt('2026-06-21T11:24:00Z', [9, 53]); assert.ok(Math.abs(noon.altitudeDeg - 60.4) < 0.3 && Math.abs(noon.azimuthDeg - 180) < 2);
});

test('SKY9-02: Am Himmel steht nur, was über dem Horizont ist; Richtung echt, Höhe gestaucht', () => {
  const at = [8.2, 53.45], sky = (t) => skyBodies('auto', sunAt(t, at), moonAt(t, at)), noon = sky('2026-01-28T11:30:00Z'), evening = sky('2026-01-28T19:00:00Z'), dark = sky('2026-01-15T22:00:00Z');
  assert.ok(noon.sun && !evening.sun && evening.moon && !dark.moon && !dark.sun, 'kein erfundener Mond in mondloser Nacht');
  assert.ok(evening.moon.lit[2] > 0 && evening.moon.lit[0] > 0, 'zunehmender Mond: rechts beleuchtet');
  assert.ok(shownAltitude(60) < 10 && shownAltitude(20) > shownAltitude(10) && Math.abs(shownAltitude(0)) < 1e-9);
  assert.deepEqual([skyBodies('storm'), skyBodies('overcast')], [{ sun: null, moon: null }, { sun: null, moon: null }]);
  assert.equal(skyBodies('day').sun.source, 'style'); assert.equal(skyBodies('night').moon.source, 'style'); assert.equal(skyBodies('night').sun, null);
});

test('SKY9-09: Sterne stehen richtig: Polarstern im Norden, Orion im Winter abends im Süden, Leier im Sommer hoch', () => {
  const at = [9, 53.5], named = (t, id) => starField(t, at).names.find((n) => n.id === id);
  const bear = named('2026-01-28T21:00:00Z', 'UMi'); assert.ok(Math.min(bear.azimuthDeg, 360 - bear.azimuthDeg) < 20 && Math.abs(bear.altitudeDeg - 53.5) < 16);
  const orion = named('2026-01-28T20:30:00Z', 'Ori'); assert.ok(Math.abs(orion.azimuthDeg - 180) < 15 && Math.abs(orion.altitudeDeg - 43.5) < 3, `${orion.azimuthDeg}/${orion.altitudeDeg}`);
  assert.equal(named('2026-07-15T23:00:00Z', 'Ori'), undefined, 'Orion fehlt in der Sommernacht'); assert.ok(named('2026-07-15T23:00:00Z', 'Lyr').altitudeDeg > 60);
  const f = starField('2026-01-28T20:30:00Z', at); assert.ok(f.count > 1500 && f.stars.every(Number.isFinite) && f.lines.every(Number.isFinite) && FIGURE_SCALE < 1);
});

test('SKY9-10: Tageslicht, Dämmerung, Mondlicht und geschlossene Decke nehmen Sterne weg', () => {
  const m = (h, moon) => limitingMagnitude('auto', { altitudeDeg: h, azimuthDeg: 0 }, moon);
  assert.equal(m(10), null); assert.equal(m(-1), null); assert.ok(m(-6) < m(-12) && m(-12) < m(-20)); assert.ok(m(-20, { altitudeDeg: 50, illuminated: 1 }) < m(-20) - 1);
  assert.equal(m(-20, { altitudeDeg: -5, illuminated: 1 }), m(-20)); for (const p of ['storm', 'overcast', 'day', 'golden']) assert.equal(limitingMagnitude(p), null);
});

test('SKY9-11: Planeten an bekannten Tagen', () => {
  const vec = (p) => [Math.cos(p.dec * Math.PI / 180) * Math.cos(p.ra * Math.PI / 180), Math.cos(p.dec * Math.PI / 180) * Math.sin(p.ra * Math.PI / 180), Math.sin(p.dec * Math.PI / 180)];
  const sun = (t) => { const d = Date.parse(t) / 864e5 - 10957.5, g = (357.529 + 0.98560028 * d) * Math.PI / 180, L = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * Math.PI / 180; return [Math.cos(L), Math.sin(L) * 0.91748, Math.sin(L) * 0.39778]; };
  const away = (name, t) => Math.acos(vec(planetsAt(t).find((p) => p.name === name)).reduce((q, v, i) => q + v * sun(t)[i], 0)) * 180 / Math.PI;
  assert.ok(away('Jupiter', '2026-01-10T09:00:00Z') > 179, 'Opposition Jupiter 10.01.2026'); assert.ok(away('Saturn', '2026-10-04T12:00:00Z') > 176, 'Opposition Saturn 04.10.2026');
  assert.ok(Math.abs(away('Venus', '2026-08-15T06:00:00Z') - 45.9) < 0.6, `größte Elongation Venus: ${away('Venus', '2026-08-15T06:00:00Z')}`); assert.ok(away('Mars', '2026-01-09T12:00:00Z') < 1.5, 'Konjunktion Mars 09.01.2026');
});

test('SKY9-12: Sternschnuppen: Ströme an echten Tagen, sonst selten, jede endet', () => {
  assert.equal(showerAt('2026-08-12T23:00:00Z').name, 'Perseiden'); assert.equal(showerAt('2026-12-14T02:00:00Z').name, 'Geminiden'); assert.equal(showerAt('2027-01-03T12:00:00Z').name, 'Quadrantiden'); assert.equal(showerAt('2026-03-10T00:00:00Z'), null);
  assert.ok(meteorGap(0) > 40 && meteorGap(100) < 8 && meteorGap(1e6) >= 5);
  let k = 0; const m = createMeteors(() => ((k = (k * 16807 + 11) % 2147483647) / 2147483647)); let longest = 0, run = 0; const kinds = {}, spans = [];
  const span = (s) => Math.acos(Math.min(1, s.head.reduce((q, v, i) => q + v * s.start[i], 0))) * 180 / Math.PI; let top = 0, was = null;
  for (let t = 0; t < 3000; t += 0.03) {
    const s = m.step(t, { rate: 80, speed: 59, radiant: [5, 40], bearing: 45 });
    if (s) { if (!run) kinds[s.kind] = (kinds[s.kind] ?? 0) + 1; run += 0.03; top = Math.max(top, span(s)); was = s.kind; assert.ok([...s.head, ...s.tail, ...s.start, s.power, s.train].every(Number.isFinite) && s.power >= 0 && s.train >= 0 && s.head[2] > 0); }
    else { if (was) spans.push(top); longest = Math.max(longest, run); run = top = 0; was = null; }
  }
  assert.ok(m.shown > 200 && m.shown < 700 && longest < 4.8, `${m.shown} in 50 min, längste ${longest}`);
  assert.deepEqual(Object.keys(kinds).sort(), ['Feuerkugel', 'hell', 'normal', 'schwach']); assert.ok(kinds.schwach > kinds.normal && kinds.normal > kinds.hell && kinds.hell > kinds.Feuerkugel, JSON.stringify(kinds));
  spans.sort((a, b) => a - b); assert.ok(spans[spans.length >> 1] > 4.5 && spans.at(-1) > 9, `Bahnlängen ${spans[spans.length >> 1]} / ${spans.at(-1)}`);
});

test('SKY9-16: Mondfinsternisse: Größe, Zeitpunkt und Lage, sonst keine', () => {
  for (const [t, size] of [['2026-03-03T11:34:00Z', 1.151], ['2025-09-07T18:12:00Z', 1.362], ['2026-08-28T04:13:00Z', 0.93], ['2028-12-31T16:52:00Z', 1.246]]) {
    let best = 0, at = 0; for (let k = -60; k <= 60; k++) { const m = moonAt(Date.parse(t) + k * 6e4, [8.2, 53.45]).eclipse?.magnitude ?? 0; if (m > best) { best = m; at = k; } }
    assert.ok(Math.abs(best - size) < 0.03 && Math.abs(at) <= 4, `${t}: ${best.toFixed(3)} statt ${size}, ${at} min versetzt`);
  }
  assert.equal(moonAt('2026-02-01T22:09:00Z', [8.2, 53.45]).eclipse, null, 'gewöhnlicher Vollmond bleibt silbern');
  assert.ok(moonAt('2028-12-31T16:52:00Z', [8.2, 53.45]).tilt > 0.4, 'im Osten liegt die Nordseite des Mondes links');
  assert.throws(() => moonAt('x', [0, 0]), TypeError);
});

test('SKY9-20: Dämmerung: Sonnenlicht verlischt, bevor Mondlicht aus anderer Richtung kommt', () => {
  const moon = { altitudeDeg: 12, azimuthDeg: 60, illuminated: 1 }, light = (h) => resolveLight('auto', { altitudeDeg: h, azimuthDeg: 235 }, moon), power = (l) => Math.max(...l.sun);
  let old = light(3); const peak = power(old);
  for (let h = 2.9; h > -14; h -= 0.1) { const l = light(h), turn = l.dir.reduce((q, v, i) => q + v * old.dir[i], 0); assert.ok(Math.abs(power(l) - power(old)) < 0.13, `Helligkeitssprung bei ${h.toFixed(1)}`); if (turn < 0.99) assert.ok(power(l) < 0.01 && power(old) < 0.01, `Richtungswechsel mit Licht bei ${h.toFixed(1)}`); old = l; }
  assert.ok(power(light(-4)) < peak * 0.1 && Math.abs(power(light(-12)) - 0.33) < 0.01);
});
