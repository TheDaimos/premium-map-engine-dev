// Prüfszenarien W01–W20 der Ausbaustufe 0.7. ALLE Wetterdaten sind erfunden und reproduzierbar.
import { featureCollection, feature } from '../src/core/geo.js';
import { createTimeMachine } from '../src/core/time-machine.js';
import { NOW, sim, field, precipLayer, precipGrid, cloudLayer, lightningLayer, warnLayer, warning, gaugeLayer, windArrows, sectionsFrom, winterPoints, movers } from './scenarios.js';

const HOUR = 36e5, iso = (h) => new Date(NOW + h * HOUR).toISOString();
export const SYNOPTIC_TIMES = Array.from({ length: 25 }, (_, i) => iso((i - 8) * 3)); // −24 h bis +48 h
const LONG_TIMES = Array.from({ length: 25 }, (_, i) => iso((i - 18) / 3)); // −6 h bis +2 h in 20 Minuten

// --- Synoptik: erfundenes, in sich stimmiges Tief mit Fronten; Wind geostrophisch genähert ---
const BOX = { west: -32, east: 46, south: 33, north: 73, width: 78, height: 40 };
const bump = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2);
/** drift = Abweichung eines Modelllaufs, damit sich Läufe sichtbar unterscheiden. */
export function synopticFrame(hours, { kind = 'analysis', run = null, drift = 0, wind = true, temperature = true } = {}) {
  const x0 = 4 + hours * 0.34 + drift * hours * 0.05, y0 = 57.2 + hours * 0.06 + drift, depth = 34 - Math.abs(hours - 6) * 0.22;
  const press = (x, y) => 1014 - depth * bump(x, y, x0, y0, 10.5, 7) - 9 * bump(x, y, x0 - 13, y0 - 8, 9, 6) + 19 * bump(x, y, -22 + hours * 0.1, 41, 17, 10) + 13 * bump(x, y, 31 + hours * 0.12, 47, 12, 9) - 8 * bump(x, y, -26, 66, 12, 8);
  const cells = (f) => Array.from({ length: BOX.width * BOX.height }, (_, i) => f(BOX.west + ((i % BOX.width) + 0.5), BOX.north - (Math.floor(i / BOX.width) + 0.5)));
  const curve = (pts) => pts.map(([dx, dy]) => [x0 + dx, y0 + dy]);
  const cold = curve([[4.2, -3.4], [2.2, -6.6], [-1.6, -9.6], [-6.4, -11.8], [-12, -13]]), warm = curve([[4.2, -3.4], [8.2, -4.4], [12.6, -6.4], [16.4, -9.4]]);
  const behind = (x, y) => { const t = (y - (y0 - 3.4)) / 9.6; return x - (x0 + 4.2 - (t < 0 ? t * t * 15 : 0)); };
  const u = [], v = [];
  if (wind) cells((x, y) => { const g = 26 / Math.max(0.55, Math.sin((y * Math.PI) / 180) * 1.25), px = (press(x + 0.5, y) - press(x - 0.5, y)) / Math.cos((y * Math.PI) / 180), py = press(x, y + 0.5) - press(x, y - 0.5); u.push(-py * g * 0.2 - px * 1.1); v.push(px * g * 0.2 - py * 1.1); });
  return {
    product: 'Erfundene Bodenanalyse', source: 'Simulation', kind, validTime: iso(hours), ...(run !== null ? { runTime: iso(run) } : {}), crs: 'EPSG:4326', quality: 'ok', attribution: 'Simulation – keine Wetterdaten',
    pressure: { ...BOX, unit: 'hPa', level: 'msl', values: cells((x, y) => Math.round(press(x, y) * 10) / 10) },
    ...(temperature ? { temperature: { ...BOX, unit: '°C', values: cells((x, y) => Math.round((27 - (y - 33) * 0.95 + 5 * Math.tanh(-behind(x, y) * -0.35) * bump(x, y, x0, y0 - 9, 18, 9) - 3) * 10) / 10) } } : {}),
    ...(wind ? { wind: { ...BOX, unit: 'm/s', u, v } } : {}),
    // Bewegungsrichtung: Kaltfront von der Okklusion nach Südwesten geführt, Zug nach Südosten = links; Warmfront nach Nordosten = links.
    fronts: [{ id: 'kalt', type: 'cold', side: 'left', coordinates: cold }, { id: 'warm', type: 'warm', side: 'left', coordinates: warm }, { id: 'okklusion', type: 'occluded', side: 'left', coordinates: curve([[-1.6, 2.0], [1.6, 2.2], [4.2, 0.6], [4.9, -1.6], [4.2, -3.4]]) }, { id: 'stationaer', type: 'stationary', side: 'right', coordinates: [[13, 43.6], [18, 44.6], [23, 44.2], [28, 45.6]] }],
  };
}
let machine = null;
/** Analysen bis jetzt, zwei Prognoseläufe; der ältere Lauf weicht bewusst ab. */
export function synopticMachine() {
  if (machine) return machine;
  machine = createTimeMachine({ now: NOW, maxFrames: 90 });
  const frames = [];
  for (let h = -24; h <= 0; h += 3) if (h !== -12) frames.push({ kind: 'analysis', validTime: iso(h), data: () => synopticFrame(h) }); // −12 h fehlt absichtlich
  for (const [run, drift] of [[0, 0], [-12, 1.6]]) for (let h = Math.max(3, run + 3); h <= 48; h += 3) frames.push({ kind: 'forecast', validTime: iso(h), runTime: iso(run), receivedAt: iso(run), data: () => synopticFrame(h, { kind: 'forecast', run, drift }) });
  machine.addSource('synoptik', { frames, maxAgeMs: 3 * HOUR - 60000 });
  return machine;
}
const drawn = new Map();
const synopticAt = (minutes, run = null) => {
  const m = synopticMachine(); m.selectRun('synoptik', run);
  const hit = m.at('synoptik', NOW + minutes * 60000);
  if (!hit.frame) return null;
  const key = `${hit.kind}|${hit.validTime}|${hit.run}`;
  if (!drawn.has(key)) { if (drawn.size > 40) drawn.delete(drawn.keys().next().value); drawn.set(key, hit.frame.data()); }
  return drawn.get(key);
};
const synopticLayer = (options = {}) => ({ id: 'synoptic', type: 'synoptic', meta: sim('Synoptische Karte (erfunden)'), at: synopticAt, options });
const wide = new Map();
/** Niederschlag entlang der erfundenen Fronten, grobes Raster. */
function frontRain(minutes) {
  const key = Math.round(minutes / 60);
  if (wide.has(key)) return wide.get(key);
  const h = minutes / 60, f = synopticFrame(h, { wind: false, temperature: false }), lines = f.fronts.slice(0, 3).map((x) => x.coordinates), g = { west: -20, east: 40, south: 38, north: 68, width: 200, height: 130, unit: 'mm/h', values: [] };
  const wave = (x, y) => 0.5 + 0.5 * Math.sin(x * 1.9 + Math.sin(y * 1.7) * 1.3) * Math.cos(y * 1.6 + x * 0.6);
  for (let j = 0; j < g.height; j++) for (let i = 0; i < g.width; i++) {
    const x = g.west + ((i + 0.5) / g.width) * 60, y = g.north - ((j + 0.5) / g.height) * 30; let d = 99;
    for (const l of lines) for (let k = 1; k < l.length; k++) { const [ax, ay] = l[k - 1], [bx, by] = l[k], t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2))); d = Math.min(d, Math.hypot((x - ax - t * (bx - ax)) * 0.6, y - ay - t * (by - ay))); }
    g.values.push(Math.round(Math.max(0, 7.5 * Math.exp(-((d / 0.85) ** 2)) * (0.35 + wave(x, y)) - 0.35) * 10) / 10);
  }
  if (wide.size > 26) wide.delete(wide.keys().next().value);
  wide.set(key, g); return g;
}
const frontRainLayer = { id: 'precip', type: 'precipitation', meta: sim('Niederschlag (mm/h)', { coverage: 'Simulationsraster' }), options: {}, at: frontRain };

// --- Gewitterszene Deutsche Bucht ---
const HERO = [{ lon: 8.28, lat: 53.52, rx: 0.44, ry: 0.26, peak: 58, dLon: 0.42, dLat: 0.1 }, { lon: 6.35, lat: 53.05, rx: 0.24, ry: 0.15, peak: 9, dLon: 0.42, dLat: 0.1 }];
const move = { dLon: 0.42, dLat: 0.1 };
const heroClouds = [
  { lon: 8.22, lat: 53.52, r: 72, d: 1, turn: 78, style: 'storm', ...move }, { lon: 6.3, lat: 53.06, r: 33, d: 1, style: 'cumulus', ...move }, { lon: 10.75, lat: 53.2, r: 34, d: 0.95, style: 'cumulus', ...move },
  { lon: 6.7, lat: 54.35, r: 58, d: 0.85, style: 'broken', ...move }, { lon: 10.6, lat: 54.5, r: 58, d: 0.85, style: 'broken', ...move }, { lon: 7.2, lat: 52.45, r: 36, d: 0.7, style: 'broken', ...move }];
const HISTORY = { from: -480, to: 130 };
const heroStrikes = field([{ lon: 8.25, lat: 53.5, rx: 0.30, ry: 0.16, n: 1500, ...HISTORY, ...move }, { lon: 9.85, lat: 53.25, rx: 0.07, ry: 0.045, n: 190, ...HISTORY, dLon: 0.1, dLat: 0.02 }, { lon: 7.25, lat: 52.85, rx: 0.07, ry: 0.045, n: 150, ...HISTORY, dLon: 0.1, dLat: 0.02 }, { lon: 9.2, lat: 52.65, rx: 0.06, ry: 0.04, n: 90, ...HISTORY, dLon: 0.1, dLat: 0.02 }]);
const nightStrikes = field([{ lon: 8.2, lat: 53.36, rx: 0.16, ry: 0.05, n: 160, from: -90, to: 60 }]);
const heroView = { center: [8.45, 53.4], zoom: 7.45, pitch: 72, bearing: 0 };
const radii = { observation: 120, storm: 45, danger: 15 };
const MULTI = [{ lon: 7.0, lat: 53.0, rx: 0.36, ry: 0.24, peak: 34, ...move }, { lon: 8.6, lat: 53.75, rx: 0.42, ry: 0.28, peak: 52, ...move }, { lon: 9.9, lat: 52.9, rx: 0.34, ry: 0.22, peak: 28, ...move }, { lon: 8.2, lat: 52.45, rx: 0.3, ry: 0.2, peak: 18, ...move }];
const multiStrikes = field(MULTI.map((c, i) => ({ ...c, rx: c.rx * 0.7, ry: c.ry * 0.7, from: -90, n: [180, 420, 140, 60][i] })));
const PROFILE_ORDER = ['cumulus', 'broken', 'storm', 'showers', 'front', 'nimbostratus', 'stratus', 'stratocumulus', 'altocumulus', 'veil'];
const profileAreas = PROFILE_ORDER.map((style, i) => ({ lon: 0.6 + (i % 5) * 4.3, lat: i < 5 ? 54.2 : 50.6, r: 92, d: 1, style, turn: style === 'storm' ? 80 : undefined }));
const track = (at) => ({ id: 'track', type: 'track', meta: sim('Zugbahn (gelieferte Punkte)'), at, options: (m) => ({ now: NOW + m * 60000 }) });
const path = (h) => [8.22 + 0.42 * h, 53.52 + 0.1 * h];
const observedTrack = { id: 'zelle-a', name: 'Zelle A', observed: [-6, -4.5, -3, -1.5, 0].map((h, i) => ({ time: iso(h), lngLat: [path(h)[0], path(h)[1] + 0.05 * Math.sin(h * 2)], label: 'ABCDE'[i] })), runTime: iso(0), forecast: [2 / 3, 4 / 3, 2].map((h) => ({ time: iso(h), lngLat: path(h) })), uncertainty: { type: 'Polygon', coordinates: [[path(0), [8.62, 53.78], [9.15, 53.96], [9.45, 53.72], [9.3, 53.42], [8.75, 53.36], path(0)]] } };
/** Zweigeteiltes Raster (zwei Kacheln), rechts oben ohne Abdeckung. */
const tiled = (m) => {
  const whole = precipGrid(m, { cells: MULTI }), cut = (a, b) => ({ ...whole, west: whole.west + (a / whole.width) * 10, east: whole.west + (b / whole.width) * 10, width: b - a, values: whole.values.flatMap((v, i) => { const x = i % whole.width, y = Math.floor(i / whole.width); return x < a || x >= b ? [] : [x > 128 && y < 60 + (x - 128) * 0.4 ? null : v]; }) });
  return { tiles: [cut(0, 104), cut(104, 200)] };
};
const pressureStations = featureCollection([[8.2, 53.1, 1004.2], [9.9, 53.6, 1003.1], [7.1, 53.4, 1005.0], [8.8, 53.9, 1001.8], [9.7, 52.4, 1006.6]].map(([x, y, p], i) => feature({ type: 'Point', coordinates: [x, y] }, { id: `druck${i}`, condition: 'unknown', semantics: 'observation', name: `Sim-Station ${i + 1}: ${p} hPa (Stationsdruck)`, source: 'Simulation' })));
const coastal = (geo) => [
  warnLayer([warning('k1', 'storm_surge', 3, [8.45, 53.78], 34, -60, 360, 'Sturmflut Jade und Weser'), warning('k2', 'thunderstorm', 3, [7.6, 53.3], 40, -20, 90, 'Schweres Gewitter'), warning('k3', 'wind', 2, [9.5, 53.45], 36, -40, 240, 'Orkanböen')]),
  { id: 'sections', type: 'water-sections', meta: sim('Betroffene Abschnitte (amtliche Grundlage simuliert)'), at: () => featureCollection([...sectionsFrom(geo.coastline, { box: [7.9, 53.4, 8.95, 54.0], water: 'coast', headline: 'Sturmflutwarnung Küstenabschnitt' }), ...sectionsFrom(geo.rivers, { box: [8.3, 53.0, 8.85, 53.4], name: 'Weser', water: 'river', headline: 'Hochwasserwarnung Unterweser' })]) }];
const w = (o) => ({ profile: 'late', mode: 'combined', radii, ...o });

export const NEXT_SCENARIOS = {
  w01: w({ label: 'W01 · Atmosphären-Hauptszene', text: 'Ausgeprägte Gewitterwolke über der Küste mit Nebenzellen. Wolkenart und Lage gibt das Szenario vor.', view3d: 'storm3d', lighting: 'golden', view: heroView, layers: () => [precipLayer(HERO), cloudLayer(heroClouds, 'storm', HERO), lightningLayer(heroStrikes)] }),
  w02: w({ label: 'W02 · Alle Wolkenprofile', text: `Von links oben: ${['Cumulus', 'aufgelockert', 'Cumulonimbus', 'Schauerkomplex', 'Front', 'Nimbostratus', 'Stratus', 'Stratocumulus', 'Altocumulus', 'Cirrus'].join(', ')}.`, view3d: 'storm3d', view: { center: [9.2, 51.7], zoom: 5.35, pitch: 52 }, layers: () => [cloudLayer(profileAreas, 'cumulus')] }),
  w03: w({ label: 'W03 · Lichtstimmungen', text: 'Dieselbe Zelle, Licht über „Lichtstimmung“ wechseln.', view3d: 'storm3d', lighting: 'day', view: heroView, layers: () => [precipLayer(HERO), cloudLayer(heroClouds.slice(0, 3), 'storm', HERO)] }),
  w04: w({ label: 'W04 · Nachtblitz', text: 'Örtliches Aufleuchten an einem gelieferten Ereignis.', view3d: 'storm3d', lighting: 'night', view: heroView, mode: 'atmosphere', layers: () => [precipLayer(HERO), cloudLayer(heroClouds.slice(0, 5), 'storm', HERO), lightningLayer(nightStrikes)] }),
  w05: w({ label: 'W05 · Mehrzelliger Komplex', text: 'Vier Zellen mit gemeinsamer Verlagerung.', view3d: 'storm3d', lighting: 'storm', view: { center: [8.5, 52.95], zoom: 6.75, pitch: 64, bearing: -14 }, layers: () => [precipLayer(MULTI), cloudLayer(MULTI.map((c, i) => ({ ...c, r: [46, 60, 44, 36][i], d: 1, style: i === 3 ? 'showers' : 'storm', turn: 78 })), 'storm', MULTI), lightningLayer(multiStrikes)] }),
  w06: w({ label: 'W06 · Radar: Kacheln und Lücke', text: 'Zwei Kacheln ohne Naht, rechts oben keine Messung.', view3d: 'radar', view: { center: [8.7, 53.2], zoom: 6.7 }, layers: () => [{ ...precipLayer(MULTI), at: tiled, meta: sim('Niederschlag (mm/h)', { quality: 'partial', coverage: 'zwei Kacheln' }) }] }),
  w07: w({ label: 'W07 · Niederschlag dreifach', text: 'Präzise, Weich und Interpoliert aus demselben Raster.', view3d: 'radar', view: { center: [8.6, 53.7], zoom: 8.1 }, layers: () => [precipLayer(MULTI)] }),
  w08: w({ label: 'W08 · Synoptik: Tiefdrucksystem', text: 'Isobaren aus einem Druckfeld auf Meereshöhe, Fronten, Wind. Bei −12 h fehlt die Analyse.', view3d: 'synoptic', times: SYNOPTIC_TIMES, runs: true, view: { center: [7, 54], zoom: 3.5 }, layers: () => [frontRainLayer, synopticLayer()] }),
  w09: w({ label: 'W09 · Fronttypen', text: 'Kalt-, Warmfront, Okklusion, stationär – und eine Front ohne gelieferte Zugseite.', view3d: 'synoptic', view: { center: [9, 53.4], zoom: 5.1 }, layers: () => [{ ...synopticLayer(), at: () => ({ product: 'Fronttypen', source: 'Simulation', kind: 'analysis', validTime: iso(0), fronts: [['cold', 56.4, 'right'], ['warm', 55, 'left'], ['occluded', 53.6, 'left'], ['stationary', 52.1, 'right'], ['cold', 50.6, null]].map(([type, y, side], i) => ({ id: `f${i}`, type, side, ...(side ? {} : { name: 'Front ohne Zugseite' }), coordinates: [[3, y], [6.5, y + 0.5], [10, y + 0.1], [15, y + 0.6]] })) }) }] }),
  w10: w({ label: 'W10 · Nur Stationsdruck', text: 'Einzelne Druckmesswerte: keine Isobaren, kein Druckzentrum.', view3d: 'classic', view: { center: [8.7, 53.2], zoom: 6.9 }, layers: () => [{ id: 'points', type: 'points', meta: sim('Stationsdruck (Einzelwerte, kein Feld)'), at: () => pressureStations }] }),
  w11: w({ label: 'W11 · Zeitreise mit Lücke', text: 'Sechs Stunden Rückblick, Radarlücke zwischen −3 h und −2 h.', view3d: 'storm3d', timeOpen: true, times: LONG_TIMES, gap: [-180, -120], lighting: 'golden', view: { center: [7.9, 53.25], zoom: 6.95, pitch: 62 }, layers: () => [precipLayer(HERO), cloudLayer(heroClouds, 'storm', HERO), lightningLayer(heroStrikes), track(() => [observedTrack])] }),
  w12: w({ label: 'W12 · Wechsel des Modelllaufs', text: 'Zwei Prognoseläufe; Auswahl unter „Modelllauf“.', view3d: 'synoptic', timeOpen: true, times: SYNOPTIC_TIMES, runs: true, start: 1440, view: { center: [13, 55], zoom: 3.6 }, layers: () => [synopticLayer({ wind: 'arrows' })] }),
  w13: w({ label: 'W13 · Zugbahnen', text: 'Beobachtet durchgezogen, Prognose gestrichelt mit gelieferter Unsicherheit; zweite Bahn mit Messlücke und ohne Prognose.', view3d: 'hazard', times: LONG_TIMES, view: { center: [7.8, 53.3], zoom: 6.9, pitch: 0 }, layers: () => [precipLayer(HERO), track(() => [observedTrack, { id: 'zelle-b', name: 'Zelle B', observed: [[-6, 6.2, 52.4], [-5.3, 6.6, 52.45], [-4.6, 7.0, 52.5], [-1.4, 8.8, 52.6], [-0.7, 9.2, 52.62], [0, 9.6, 52.7]].map(([h, x, y]) => ({ time: iso(h), lngLat: [x, y] })) }]), warnLayer([warning('t1', 'thunderstorm', 2, [8.5, 53.6], 46, -30, 90, 'Gewitter')])] }),
  w14: w({ label: 'W14 · Küste und Sturmflut', text: 'Betroffene Abschnitte nur mit amtlicher Grundlage; Nacht, Gewitter, Warnungen.', needs: ['coastline', 'rivers'], view3d: 'hazard', lighting: 'night', view: { center: [8.35, 53.45], zoom: 7.7, pitch: 50 }, layers: (geo) => [precipLayer([{ ...HERO[0], lat: 53.95, lon: 7.9 }]), cloudLayer([{ lon: 7.8, lat: 54.02, r: 56, d: 1, turn: 80, style: 'storm', ...move }], 'storm', [{ ...HERO[0], lat: 53.95, lon: 7.9 }]), lightningLayer(field([{ lon: 7.9, lat: 53.9, rx: 0.36, ry: 0.2, from: -70, n: 320, ...move }, { lon: 9.2, lat: 53.35, rx: 0.06, ry: 0.04, n: 60 }])), ...coastal(geo), gaugeLayer(0.6)] }),
  w15: w({ label: 'W15 · Alle Ebenen zugleich', text: 'Gewitter, Winterglätte, Warnungen, Wasser, Wind, Pegel, Zugbahn.', needs: ['coastline', 'rivers'], view3d: 'hazard', lighting: 'storm', view: { center: [8.5, 53.3], zoom: 7.3, pitch: 45 }, layers: (geo) => [precipLayer(HERO), cloudLayer(heroClouds.slice(0, 3), 'storm', HERO), lightningLayer(heroStrikes), warnLayer([warning('a1', 'thunderstorm', 3, [8.3, 53.5], 40, -20, 90, 'Schweres Gewitter'), warning('a2', 'black_ice', 3, [9.7, 52.8], 34, -60, 180, 'Blitzeis'), warning('a3', 'ice', 1, [7.2, 52.75], 34, -60, 180, 'Glätte')]), coastal(geo)[1], { id: 'points', type: 'points', meta: sim('Messstellen'), at: winterPoints }, gaugeLayer(0.4), windArrows(60, 260), track(() => [observedTrack])] }),
  w16: w({ label: 'W16 · Keine Daten', text: 'Radar ohne jede Messung und keine Warnquelle: Daraus folgt weder „trocken“ noch „keine Gefahr“.', view3d: 'radar', view: { center: [8.6, 53.3], zoom: 6.8 }, layers: () => [{ ...precipLayer(HERO), meta: sim('Niederschlag (mm/h)', { quality: 'missing' }), at: () => { const g = precipGrid(0, { cells: HERO }); return { ...g, values: g.values.map(() => null) }; } }] }),
  w17: w({ label: 'W17 · Grafikkontext verloren', text: 'Unter „Leistung“ den Verlust auslösen: Karte und Ebenen bauen sich aus dem Speicher neu auf.', view3d: 'storm3d', lighting: 'storm', view: heroView, layers: () => [precipLayer(HERO), cloudLayer(heroClouds.slice(0, 3), 'storm', HERO), lightningLayer(heroStrikes)] }),
  w18: w({ label: 'W18 · Ansichtsfamilie', text: 'Ein Datensatz, sechs Ansichten. Auswahl und Ausschnitt bleiben beim Wechsel erhalten.', needs: ['coastline', 'rivers'], view3d: 'classic', lighting: 'golden', view: { center: [8.4, 53.35], zoom: 6.9 }, layers: (geo) => [precipLayer(HERO), cloudLayer(heroClouds, 'storm', HERO), lightningLayer(heroStrikes), warnLayer([warning('v1', 'thunderstorm', 3, [8.3, 53.5], 44, -20, 90, 'Schweres Gewitter'), warning('v2', 'wind', 2, [9.6, 53.1], 40, -20, 120, 'Sturmböen')]), coastal(geo)[1], synopticLayer({ step: 2 }), track(() => [observedTrack])] }),
  w19: w({ label: 'W19 · Dauerbetrieb', text: 'Bewegte Wolken und Blitze für lange Läufe; Speicher und Schleifen unter „Leistung“.', view3d: 'storm3d', lighting: 'dusk', view: heroView, layers: () => [precipLayer(HERO), cloudLayer(heroClouds.slice(0, 2), 'storm', HERO), lightningLayer(heroStrikes)] }),
  w20: w({ label: 'W20 · Zwei Karten', text: 'Zwei unabhängige Karten mit denselben Daten.', compare: true, view3d: 'storm3d', lighting: 'golden', view: { ...heroView, zoom: 6.9 }, layers: () => [precipLayer(HERO), cloudLayer(heroClouds.slice(0, 3), 'storm', HERO), lightningLayer(heroStrikes), movers([{ from: [8.28, 53.52], bearingDeg: 68, speedKmh: 30, minutes: 60, spreadDeg: 12 }])] }),
};
