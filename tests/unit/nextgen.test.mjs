import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeFrame } from '../../src/synoptic/frame.js';
import { isolines, smoothLine, deriveCenters } from '../../src/synoptic/isobars.js';
import { layoutIsobars, layoutFront, layoutWind, barb, projector } from '../../src/synoptic/symbols.js';
import { createTimeMachine, createFrameLoader, formatTime } from '../../src/core/time-machine.js';
import { trackData } from '../../src/layers/track.js';
import { cellAt, mergeGrids, toMercator, toMercatorValues, renderPrecise, renderSoft, validateGrid } from '../../src/layers/raster-field.js';
import { VIEW_PROFILES, planView, capabilities } from '../../src/views/profiles.js';
import { createFlashQueue } from '../../src/fx/flash-queue.js';
import { flashMemory, setBodies, getBodies } from '../../src/fx/storm-bus.js';
import { pinLift } from '../../src/lightning/cluster-renderer.js';

const grid = (w, h, fn, box = {}) => ({ west: 0, east: w, south: 40, north: 40 + h, width: w, height: h, unit: 'hPa', level: 'msl', values: Array.from({ length: w * h }, (_, i) => fn(i % w, Math.floor(i / w))), ...box });
const base = { product: 'Sim', source: 'Simulation', kind: 'analysis', validTime: '2026-01-15T12:00:00Z' };

test('SYN-01: Vertrag verlangt Quelle, Gültigkeit, Modelllauf und Meereshöhe', () => {
  const p = grid(6, 6, (x) => 1000 + x);
  assert.equal(normalizeFrame({ ...base, pressure: p }).pressure, p);
  assert.throws(() => normalizeFrame({ ...base, pressure: { ...p, level: 'station' } }), /Stationsdruck/);
  assert.throws(() => normalizeFrame({ ...base, pressure: { ...p, unit: 'Pa' } }), /hPa/);
  assert.throws(() => normalizeFrame({ ...base, pressure: { ...p, values: p.values.map(() => Infinity) } }));
  assert.throws(() => normalizeFrame({ ...base, kind: 'forecast' }), /Modelllauf/);
  assert.throws(() => normalizeFrame({ ...base, source: '' }), /Quelle/);
  assert.throws(() => normalizeFrame({ ...base, crs: 'EPSG:25832' }), /Koordinatensystem/);
  assert.throws(() => normalizeFrame({ ...base, fronts: [{ id: 'a', type: 'cold', coordinates: [[0, 50], [1, 51]] }, { id: 'a', type: 'warm', coordinates: [[0, 50], [1, 51]] }] }), /eindeutige/);
});

test('SYN-01: Isobaren liegen exakt auf dem Feld, schließen sich und enden an Datenlücken', () => {
  const ramp = isolines(grid(9, 5, (x) => 1000 + x), { step: 4 });
  assert.deepEqual(ramp.map((l) => l.level), [1000, 1004, 1008].filter((v) => ramp.some((l) => l.level === v)));
  const mid = ramp.find((l) => l.level === 1004);
  assert.ok(mid.points.every((p) => Math.abs(p[0] - 4.5) < 1e-9), 'Linie liegt in der Zellmitte mit genau diesem Wert');
  const bowl = isolines(grid(21, 21, (x, y) => 1000 + Math.hypot(x - 10, y - 10)), { step: 4 });
  assert.ok(bowl.filter((l) => l.level === 1004).every((l) => l.closed));
  assert.equal(bowl.filter((l) => l.level === 1004).length, 1);
  const hole = isolines(grid(9, 9, (x, y) => (x === 4 && y === 4 ? null : 1000 + x)), { step: 4 }).filter((l) => l.level === 1004);
  assert.equal(hole.length, 2, 'fehlende Zelle unterbricht die Linie');
  assert.equal(isolines(grid(5, 5, () => 1013), { step: 4 }).length, 0, 'Plateau ergibt keine Linie');
  assert.equal(isolines(grid(5, 5, () => 1012), { step: 4 }).length, 0);
});

test('SYN-01: Sattelpunkt ergibt zwei getrennte Linien ohne Kreuzung; Datumsgrenze bleibt zusammenhängend', () => {
  const saddle = isolines(grid(2, 2, (x, y) => (x === y ? 1006 : 1002)), { step: 4 });
  assert.equal(saddle.length, 2);
  const ring = isolines({ west: 160, east: 200, south: 40, north: 60, width: 40, height: 20, values: Array.from({ length: 800 }, (_, i) => 990 + Math.hypot((i % 40) - 20, Math.floor(i / 40) - 10)) }, { step: 4 });
  for (const l of ring) for (let i = 1; i < l.points.length; i++) assert.ok(Math.abs(l.points[i][0] - l.points[i - 1][0]) < 2);
  assert.ok(ring.some((l) => l.closed && l.points.some((p) => p[0] > 180) && l.points.some((p) => p[0] < 180)));
  const globe = isolines({ west: -180, east: 180, south: 30, north: 60, width: 36, height: 6, values: Array.from({ length: 216 }, (_, i) => 1000 + Math.floor(i / 36) * 3) }, { step: 4 });
  assert.ok(globe.every((l) => l.points.length >= 36), 'umlaufende Linie ohne Naht');
});

test('SYN-01: Glättung weicht höchstens eine Viertelzelle ab; Zahlen stehen in Lücken und halten Abstand', () => {
  const line = [[0, 0], [1, 1], [2, 0], [3, 1]], s = smoothLine(line, false);
  assert.deepEqual([s[0], s.at(-1)], [line[0], line.at(-1)]);
  assert.ok(s.every(([x, y]) => { const i = Math.min(2, Math.floor(x)), y0 = line[i][1] + (line[i + 1][1] - line[i][1]) * (x - i); return Math.abs(y - y0) <= 0.51; }));
  const lines = isolines(grid(60, 30, (x, y) => 980 + Math.hypot(x - 30, (y - 15) * 1.6), { south: 35, north: 65 }), { step: 4 });
  const out = layoutIsobars(lines, { zoom: 4.5 }), pr = projector(4.5), at = out.labels.map((l) => pr.to(l.lngLat));
  assert.ok(out.labels.length >= 3);
  for (let i = 0; i < at.length; i++) {
    for (let j = 0; j < i; j++) assert.ok(Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1]) >= 78);
    for (const g of out.segments) for (const p of g.points) if (g.level === out.labels[i].level) { const q = pr.to(p); assert.ok(Math.hypot(q[0] - at[i][0], q[1] - at[i][1]) > 14, 'Linie ist unter der Zahl unterbrochen'); }
  }
});

test('SYN-02: Druckzentren nur bei deutlicher Ausprägung, als abgeleitet gekennzeichnet', () => {
  const f = grid(40, 30, (x, y) => 1013 - 18 * Math.exp(-((x - 14) ** 2 + (y - 15) ** 2) / 30) + 14 * Math.exp(-((x - 30) ** 2 + (y - 14) ** 2) / 30), { south: 40, north: 70 });
  const c = deriveCenters(f);
  assert.deepEqual(c.map((x) => x.type).sort(), ['H', 'L']);
  assert.ok(c.every((x) => x.derived));
  assert.equal(deriveCenters(grid(40, 30, (x) => 1000 + x, { south: 40, north: 70 })).length, 0);
  assert.equal(deriveCenters(grid(40, 30, () => 1013, { south: 40, north: 70 })).length, 0);
});

test('SYN-03: Frontsymbole stehen auf der gelieferten Seite; ohne Seite nur neutrale Linie', () => {
  const line = [[0, 50], [6, 50]], up = (g) => g.shapes.map((s) => Math.sign(s.points.reduce((a, p) => (Math.abs(p[1] - 50) > Math.abs(a) ? p[1] - 50 : a), 0)));
  const cold = (side) => layoutFront({ type: 'cold', side, coordinates: line }, { zoom: 6 });
  assert.ok(up(cold('left')).every((v) => v === 1), 'links von West nach Ost = Norden');
  assert.ok(up(cold('right')).every((v) => v === -1));
  assert.ok(cold('left').shapes.every((s) => s.points.length === 4), 'Dreiecke');
  const occ = layoutFront({ type: 'occluded', side: 'left', coordinates: line }, { zoom: 6 });
  assert.ok(up(occ).every((v) => v === 1) && new Set(occ.shapes.map((s) => s.points.length)).size === 2, 'Okklusion: abwechselnd, gleiche Seite');
  const st = layoutFront({ type: 'stationary', side: 'left', coordinates: line }, { zoom: 6 }), sides = up(st);
  assert.ok(st.shapes.every((s, i) => (s.part === 'cold') === (sides[i] === 1)), 'stationär: gegenüberliegende Seiten');
  const none = layoutFront({ type: 'cold', side: null, coordinates: line }, { zoom: 6 });
  assert.equal(none.shapes.length, 0); assert.equal(none.lines[0].part, 'neutral');
  assert.ok(Math.abs(layoutFront({ type: 'cold', side: 'left', coordinates: line }, { zoom: 8 }).shapes.length / cold('left').shapes.length - 4) < 0.6, 'Abstand bleibt in Bildpunkten gleich');
});

test('SYN-04: Windfieder in Knoten, Herkunftsrichtung und Datenlücken', () => {
  assert.deepEqual(barb(0), { calm: true, flags: 0, full: 0, half: 0 });
  assert.deepEqual(barb(67), { calm: false, flags: 1, full: 1, half: 1 });
  assert.deepEqual(barb(49), { calm: false, flags: 1, full: 0, half: 0 });
  const wind = { west: 0, east: 10, south: 45, north: 55, width: 3, height: 3, unit: 'm/s', u: Array(9).fill(10), v: Array(9).fill(0) };
  const w = layoutWind(wind, { zoom: 5 });
  assert.ok(w.length > 4 && w.every((x) => Math.abs(x.fromDeg - 270) < 1e-6 && Math.abs(x.knots - 19.4) < 0.1), 'Westwind kommt aus 270°');
  assert.equal(layoutWind({ ...wind, u: Array(9).fill(null) }, { zoom: 5 }).length, 0);
});

const T = (m) => new Date(Date.parse('2026-03-29T00:00:00Z') + m * 60000).toISOString();
const obs = (m, x = {}) => ({ validTime: T(m), kind: 'observation', data: m, ...x }), fc = (m, run, x = {}) => ({ validTime: T(m), kind: 'forecast', runTime: T(run), data: `${run}+${m - run}`, ...x });

test('TIME-01/02: Vergangenheit zeigt Messung, Zukunft Prognose, Lücken bleiben Lücken', () => {
  const tm = createTimeMachine({ now: T(60) });
  tm.addSource('radar', { frames: [obs(0), obs(10), obs(40), obs(50), obs(60), fc(70, 60), fc(80, 60), fc(50, 30)], maxAgeMs: 10 * 60000 });
  assert.equal(tm.at('radar', T(15)).frame.data, 10);
  assert.deepEqual([tm.at('radar', T(30)).frame, tm.at('radar', T(30)).status], [null, 'gap']);
  assert.equal(tm.at('radar', T(50)).kind, 'observation', 'Prognose überdeckt nie eine Messung');
  assert.equal(tm.at('radar', T(50), { mode: 'forecast' }).run, T(30), 'damalige Prognose nur auf ausdrücklichen Wunsch');
  assert.equal(tm.at('radar', T(75)).frame.data, '60+10');
  assert.equal(tm.at('radar', T(200)).status, 'ended');
  assert.deepEqual(tm.gaps('radar'), [{ from: T(20), to: T(40) }]);
});

test('TIME-02: ausdrücklicher Modelllauf und kein Zukunftswissen in der Wiedergabe', () => {
  const tm = createTimeMachine({ now: T(120) });
  tm.addSource('m', { frames: [fc(180, 60, { receivedAt: T(70) }), fc(180, 120, { receivedAt: T(125) }), fc(180, 0)], maxAgeMs: 36e5 });
  assert.equal(tm.at('m', T(180)).run, T(60), 'noch nicht empfangener Lauf bleibt verborgen');
  assert.equal(tm.at('m', T(180), { asOf: T(130) }).run, T(120));
  assert.equal(tm.at('m', T(180), { asOf: T(10), mode: 'forecast' }).run, T(0));
  tm.selectRun('m', T(0)); assert.equal(tm.at('m', T(180)).run, T(0));
  assert.throws(() => tm.selectRun('m', T(33)), /nicht vorhanden/);
  assert.throws(() => tm.addFrames('m', [{ validTime: T(0), kind: 'forecast' }]), /Modelllauf/);
});

test('TIME-01: Sommerzeitwechsel wird eindeutig beschriftet', () => {
  const z = { timeZone: 'Europe/Berlin' };
  assert.match(formatTime('2026-10-25T00:30:00Z', z), /02:30/); assert.match(formatTime('2026-10-25T01:30:00Z', z), /02:30/);
  assert.notEqual(formatTime('2026-10-25T00:30:00Z', z), formatTime('2026-10-25T01:30:00Z', z));
  assert.match(formatTime('2026-03-29T01:00:00Z', z), /03:00/);
});

test('TIME-03: gleiche Zeit ergibt vorwärts und rückwärts dasselbe Bild; Speicher bleibt begrenzt', () => {
  const tm = createTimeMachine({ now: T(600), maxFrames: 50 });
  tm.addSource('r', { frames: Array.from({ length: 200 }, (_, i) => obs(i * 5)), maxAgeMs: 5 * 60000 });
  assert.equal(tm.stats().frames, 50);
  const times = Array.from({ length: 30 }, (_, i) => T(500 + i * 3)), run = (list) => new Map(list.map((t) => [t, tm.at('r', t).frame?.data ?? null]));
  const a = run(times), b = run([...times].reverse());
  for (const t of times) assert.equal(a.get(t), b.get(t));
});

test('TIME-04: verspätete Antworten werden verworfen, ältere Anfragen abgebrochen', async () => {
  const open = {}, aborted = [];
  const loader = createFrameLoader((key, signal) => new Promise((res) => { open[key] = res; signal.addEventListener('abort', () => aborted.push(key)); }), { limit: 2 });
  const a = loader.request('a'), b = loader.request('b');
  open.b('B'); open.a('A');
  assert.deepEqual(await a, { current: false, value: null }); assert.deepEqual(await b, { current: true, value: 'B' });
  assert.deepEqual(aborted, ['a']);
  assert.deepEqual(await loader.request('b'), { current: true, value: 'B' });
});

test('TIME-05: Zugbahn – Messung bis zum Zeitpunkt, Lücke unterbricht, Prognose und Unsicherheit nur geliefert', () => {
  const k = { id: 'z', observed: [0, 30, 60, 240, 270].map((m) => ({ time: T(m), lngLat: [m / 60, 53] })), forecast: [{ time: T(330), lngLat: [6, 53.4] }], runTime: T(265) };
  const parts = (o, d = k) => trackData([d], o).features.reduce((n, f) => ({ ...n, [f.properties.part]: (n[f.properties.part] ?? 0) + 1 }), {});
  assert.deepEqual(parts({ now: T(45) }), { point: 2, observed: 1 });
  assert.deepEqual(parts({ now: T(270) }), { point: 5, observed: 2, forecast: 1, 'forecast-point': 1 });
  assert.equal(parts({ now: T(250) }).forecast, undefined, 'Lauf war noch nicht bekannt');
  assert.equal(parts({ now: T(270) }, { ...k, uncertainty: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] } }).uncertainty, 1);
});

const rain = (w, h, fn, x = {}) => ({ west: 8, east: 8 + w * 0.1, south: 53, north: 53 + h * 0.1, width: w, height: h, unit: 'mm/h', values: Array.from({ length: w * h }, (_, i) => fn(i % w, Math.floor(i / w))), ...x });
test('PREC-01/04: Abfrage liefert Originalwert und unterscheidet alle Zustände', () => {
  const g = rain(6, 1, (x) => [null, -1, 0, 0.05, 7.3, 60][x], { noEcho: -1 }), at = (x) => cellAt(g, [8.05 + x * 0.1, 53.05]);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((x) => at(x).state), ['uncovered', 'no-echo', 'zero', 'below-threshold', 'precipitation', 'precipitation']);
  assert.equal(at(4).value, 7.3); assert.equal(at(1).value, null);
  assert.equal(cellAt(g, [1, 1]).state, 'outside');
  assert.throws(() => validateGrid({ ...g, values: [0, 1, 2, 3, 4, Infinity] })); assert.throws(() => validateGrid({ ...g, east: NaN }));
});

test('PREC-02/05: Kacheln ohne Naht – Weich über zwei Kacheln gleich dem ganzen Feld', () => {
  const f = (x, y) => (Math.hypot(x - 10, y - 5) < 4 ? 12 : 0), whole = rain(20, 10, f), cut = (a, b) => ({ ...rain(b - a, 10, (x, y) => f(x + a, y)), west: 8 + a * 0.1, east: 8 + b * 0.1 });
  const merged = mergeGrids([cut(0, 10), cut(10, 20)]);
  assert.deepEqual(merged.values, whole.values);
  const soft = (g) => renderSoft(toMercator(g, 4), { radius: 6 });
  assert.deepEqual(soft(merged), soft(whole));
  const core = renderPrecise(toMercator(whole, 4)), out = soft(whole);
  for (let i = 3; i < core.length; i += 4) if (core[i]) assert.deepEqual([...out.slice(i - 3, i + 1)], [...core.slice(i - 3, i + 1)], 'Kern farb- und deckungsgleich');
  assert.throws(() => mergeGrids([cut(0, 10), { ...cut(10, 20), east: 11 }]), /Raster/);
});

test('PREC-03: Interpolation ohne neue Extremwerte und ohne Werte in Lücken', () => {
  const g = rain(12, 8, (x, y) => (x === 6 ? null : ((x * 7 + y * 13) % 17))), f = toMercatorValues(g, 6), max = Math.max(...g.values.filter((v) => v !== null)), src = toMercator(g, 6);
  f.values.forEach((v, i) => { assert.ok(v <= max + 1e-4 && v >= -1e-6); assert.equal(f.mask[i], src.mask[i]); });
});

test('UX-01: Ansichten ändern nur Darstellung; Classic ohne neue Effekte; Fehlendes wird benannt', () => {
  const list = [{ id: 'l', type: 'lightning' }, { id: 'c', type: 'clouds' }, { id: 'p', type: 'precipitation' }];
  const classic = planView('classic', list);
  assert.deepEqual(classic.layers.find((x) => x.id === 'l').options, { mode: 'cluster', pins: false });
  assert.equal(classic.layers.find((x) => x.id === 'c').visible, false);
  assert.deepEqual(planView('synoptic', list).missing, ['synoptic']);
  assert.equal(planView('radar', list, new Map([['l', true]])).layers[0].visible, true, 'Wahl des Nutzers hat Vorrang');
  assert.equal(planView('time', list).layers.length, 0, 'Zeitreise ändert die gewählte Ansicht nicht');
  for (const p of Object.values(VIEW_PROFILES)) assert.ok(!('radii' in p.options) && !('danger' in (p.options.lightning ?? {})) && !('profile' in (p.options.lightning ?? {})));
  assert.equal(capabilities(list).views.hazard, false); assert.equal(capabilities(list, { webgl2: false }).views.storm3d, false);
  assert.equal(pinLift(0), 0); assert.ok(pinLift(60) > 30);
});

test('ATM-06: Blitz-Gedächtnis übersteht Neuaufbau und Lieferlücken; Wolkenbasis begrenzt den Kanal', () => {
  const map = {}, list = [{ id: 'a' }, { id: 'b' }], play = (q, from = 0) => { const out = []; for (let t = from; t < from + 20; t += 0.1) { const r = q.at(t); if (r.strike && r.age === 0 && !out.includes(r.strike.id)) out.push(r.strike.id); } return out; };
  const first = createFlashQueue({ memory: flashMemory(map, 'x') }); first.sync(list);
  assert.deepEqual(play(first), ['a', 'b']);
  first.sync([]); first.sync(list); assert.deepEqual(play(first, 40), []);
  const again = createFlashQueue({ memory: flashMemory(map, 'x') }); again.sync(list); assert.deepEqual(play(again), [], 'Stilwechsel löst nichts erneut aus');
  setBodies(map, () => [{ id: 'a' }]); assert.equal(getBodies(map).length, 1); setBodies(map, null); assert.deepEqual(getBodies(map), []);
});

import { geometryProblem } from '../../src/core/geo.js';
import { prepareWarnings, rejectedWarnings } from '../../src/layers/warnings.js';
import { prepareSections } from '../../src/layers/hydrology.js';
import { locate } from '../../src/layers/lightning.js';
import { synopticToLayer } from '../../src/adapters/index.js';

test('P0-04/05: ungültige Warnung wird gemeldet statt still verworfen; Löcher und Mehrfachflächen bleiben unverändert', () => {
  const ring = [[8, 53], [9, 53], [9, 54], [8, 53]], hole = [[8.4, 53.2], [8.5, 53.2], [8.5, 53.3], [8.4, 53.2]], geometry = { type: 'MultiPolygon', coordinates: [[ring, hole], [[[1, 1], [2, 1], [2, 2], [1, 1]]]] };
  const w = (id, g, level = 2) => ({ type: 'Feature', geometry: g, properties: { id, level, phenomenon: 'wind' } }), list = { features: [w('gut', geometry), w('leer', null), w('nan', { type: 'Polygon', coordinates: [[[8, NaN], [9, 53], [9, 54], [8, 53]]] }), w('stufe', geometry, 9)] };
  const out = prepareWarnings(list, { now: 0 });
  assert.deepEqual(out.features.map((f) => f.properties.id), ['gut']); assert.equal(out.features[0].geometry, geometry);
  assert.deepEqual(rejectedWarnings(list).map((r) => r.id), ['leer', 'nan', 'stufe']);
  assert.equal(geometryProblem({ type: 'Point', coordinates: [181, 53] }), null, 'Länge über die Datumsgrenze ist erlaubt');
  assert.equal(prepareSections({ features: [{ geometry: { type: 'LineString', coordinates: [[8, Infinity], [9, 53]] }, properties: { basis: 'official_warning', status: 'confirmed' } }] }).features.length, 0);
});

test('Härtung: gelieferte Entfernung gilt nicht mehr, wenn der Bezugsort wechselt', () => {
  const s = [{ id: 'a', lon: 8, lat: 53, distance: 5 }, { id: 'b', lon: 8, lat: 54, distance: null }];
  assert.equal(locate(s, [8, 53])[0].distance, 5); assert.ok(locate(s, [8, 53])[1].distance > 100);
  assert.ok(locate(s, [10, 53], true)[0].distance > 100);
});

test('Adapter: Synoptik wird geprüft übernommen, Stationsdruck abgelehnt', () => {
  const p = grid(4, 4, (x) => 1000 + x), ok = synopticToLayer({ ...base, pressure: p, fronts: [{ id: 'f', type: 'cold', coordinates: [[0, 50], [1, 51]] }] });
  assert.equal(ok.layers[0].type, 'synoptic'); assert.match(ok.rejected[0].reason, /Zugseite/);
  assert.equal(synopticToLayer({ ...base, pressure: { ...p, level: 'station' } }).layers.length, 0);
});

test('0.10.1: Warnung ohne Stufenangabe nur auf Wunsch, grau und ohne geschätzte Stufe', () => {
  const g = { type: 'Polygon', coordinates: [[[8, 53], [9, 53], [9, 54], [8, 53]]] }, w = (level) => ({ type: 'Feature', geometry: g, properties: { id: `w${level}`, level, phenomenon: 'wind' } }), list = { features: [w(null), w(7), w(2)] };
  assert.deepEqual(prepareWarnings(list, { now: 0 }).features.map((f) => f.properties.id), ['w2']);
  const out = prepareWarnings(list, { now: 0, unrated: true }).features; assert.deepEqual(out.map((f) => f.properties.id), ['wnull', 'w2']); assert.equal(out[0].properties.level, 0); assert.match(out[0].properties.levelLabel, /ohne Stufenangabe/);
  assert.equal(rejectedWarnings(list).length, 2); assert.deepEqual(rejectedWarnings(list, { unrated: true }).map((r) => r.id), ['w7'], 'eine falsche Stufe bleibt abgelehnt');
});
