// 0.9.2: Celestial Engine. Berechnete Stände gegen bekannte Tage, Sichtbarkeit, Ansichten, Herkunft.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FIGURE_SCALE, limitingMagnitude, starField } from '../../src/celestial/star-field.js';
import { planetsAt } from '../../src/celestial/planets.js';
import { createMeteors, meteorGap, showerAt } from '../../src/celestial/meteors.js';
import { moonAt, resolveLight, sunAt } from '../../src/core/lighting.js';
import { shownAltitude, skyBodies } from '../../src/celestial/bodies.js';
import { CELESTIAL_BASIS, CELESTIAL_DEFAULTS, celestialOptions, createCelestialEngine } from '../../src/celestial/index.js';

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

test('CEL-01: Gefahrenlage hält den Himmel leer, ohne ihn zu entfernen', () => {
  const at = [8.2, 53.45], t = '2026-01-28T19:00:00Z', state = { profile: 'auto', view: 'storm3d', sun: sunAt(t, at), moon: moonAt(t, at), place: { time: t, lngLat: at }, options: { ...CELESTIAL_DEFAULTS } };
  const sky = createCelestialEngine(() => state, { moonImages: { silver: 'a', blood: 'b' } }), full = sky.describe();
  assert.ok(full.active && full.moon && full.stars.figures.length > 10 && full.reason === null);
  state.view = 'hazard'; const quiet = sky.describe(); assert.deepEqual([quiet.active, quiet.reason, quiet.sun, quiet.moon, quiet.stars], [false, 'view', null, null, null]);
  state.options.celestial = 'on'; assert.deepEqual(sky.describe(), full, 'auf Wunsch auch dort vollständig');
  state.options.celestial = 'auto'; state.view = 'classic'; assert.deepEqual(sky.describe(), full, 'nach der Rückkehr unverändert');
  state.options.celestial = 'off'; assert.equal(sky.describe().reason, 'off');
  state.options.celestial = 'auto'; state.profile = 'storm'; assert.equal(sky.describe().reason, 'covered');
});

test('CEL-02: Schalter werden geprüft, einzelne Teile bleiben einzeln abschaltbar', () => {
  assert.deepEqual(celestialOptions({ ...CELESTIAL_DEFAULTS, terrain: true }), { celestial: 'auto', stars: 'figures', moon: 'real', twinkle: true });
  for (const bad of [{ celestial: true }, { stars: 'alle' }, { moon: 'blau' }]) assert.throws(() => celestialOptions({ ...CELESTIAL_DEFAULTS, ...bad }), RangeError);
  const at = [8.2, 53.45], t = '2026-01-28T19:00:00Z', read = (options, place = { time: t, lngLat: at }) => createCelestialEngine(() => ({ profile: 'auto', view: null, sun: sunAt(t, at), moon: moonAt(t, at), place, options: { ...CELESTIAL_DEFAULTS, ...options } })).describe();
  assert.ok(read({ stars: 'off' }).moon && read({ stars: 'off' }).stars === null); assert.equal(read({}, null).stars, null, 'ohne Zeit und Ort keine Sterne');
});

test('CEL-03: Herkunft jeder Angabe ist benannt, Sternschnuppen sind nie berechnet', () => {
  assert.ok(Object.isFrozen(CELESTIAL_BASIS) && Object.values(CELESTIAL_BASIS).every((v) => ['berechnet', 'illustrativ'].includes(v)));
  assert.deepEqual([CELESTIAL_BASIS.meteors, CELESTIAL_BASIS.twinkle, CELESTIAL_BASIS.moonStyleBlood, CELESTIAL_BASIS.heightInView], Array(4).fill('illustrativ')); assert.equal(CELESTIAL_BASIS.eclipse, 'berechnet');
});
