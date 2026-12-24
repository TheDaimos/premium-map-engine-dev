// Synthetische Blitzdatensätze für den Paritätsvergleich. Alles frei erfunden, reproduzierbar.
import { distanceKm, destination } from '../../src/core/geo.js';

export const T0 = Date.UTC(2026, 0, 15, 12);
export const HOME = [8.48, 53.33];
const MIN = 60000;
const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const strike = (id, [lon, lat], time) => ({ id, lon, lat, time, distance: distanceKm(HOME, [lon, lat]) });

/** n Blitze um Zentren; age = [jüngster, ältester] in Minuten. */
function field(seed, n, centers, spreadKm, age, prefix = 's') {
  const r = rng(seed);
  return Array.from({ length: n }, (_, i) => {
    const c = centers[Math.floor(r() * centers.length)];
    return strike(`${prefix}${i}`, destination(c, spreadKm * Math.sqrt(r()), r() * 360), T0 - Math.round((age[0] + r() * (age[1] - age[0])) * MIN));
  });
}
const RADII = { observation: 120, storm: 45, danger: 15 };
const PROFILES = ['classic', 'early', 'balanced', 'late'];
const step = (strikes, o = {}) => ({ strikes, now: T0, zoom: 7, radii: RADII, profile: 'classic', selectFirst: false, wall: 0, ...o });

const local = [[8.1, 53.2], [9.6, 53.9], [7.2, 52.7]];
const world = [[8, 53], [-80, 26], [103, 2], [28, -4], [-60, -12], [178.5, -17], [-179.2, -16.5], [14, 41]];
const hundreds = field(3, 600, local, 60, [0, 125]);
const thousands = field(4, 5000, [...local, [11, 48], [2, 46]], 180, [0, 120]);
const dense = field(5, 900, [[8.9, 53.6]], 9, [0, 30]);
const danger = [...field(6, 60, [HOME], 14, [0, 60]), ...field(7, 80, [[8.9, 53.5]], 20, [0, 40], 'o')];
const globe = field(8, 4000, world, 500, [0, 120]);

/** Jeder Fall ist eine Folge von Schritten auf derselben Instanz (Identitäten laufen mit). */
export const CASES = {
  'einzelne Blitze': [step(field(1, 3, local, 30, [0, 60]))],
  'wenige Gruppen': [step(field(2, 24, local, 15, [0, 100]))],
  'mehrere hundert': [step(hundreds)],
  'mehrere tausend': [step(thousands)],
  'hohe örtliche Dichte': [8, 9, 10, 11, 12].map((zoom) => step(dense, { zoom, radii: { observation: 20, storm: 10, danger: 5 } })),
  'extreme Aktivität je Zoomstufe': [3, 5, 6, 7, 8, 9, 10, 11].map((zoom) => step(field(9, 260, [[14, 50]], 4, [0, 12]), { zoom })),
  'Gefahrenblitze': [4, 7, 9].map((zoom) => step(danger, { zoom })),
  'Alterungsübergänge': [0, 5, 9.99, 10.01, 25, 30.01, 60, 119, 121].map((m) => step(field(10, 200, local, 40, [0, 2]), { now: T0 + m * MIN, wall: m * 1000 })),
  'verschiedene Beobachtungsradien': [[20, 10, 5], [60, 30, 10], [300, 120, 30], [1000, 200, 30]].map(([observation, storm, d]) => step(hundreds, { radii: { observation, storm, danger: d } })),
  ...Object.fromEntries(PROFILES.map((profile) => [`Profil ${profile}, alle Zoomstufen`, [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map((zoom) => step(hundreds, { zoom, profile }))])),
  'neue Treffer laufend': Array.from({ length: 12 }, (_, i) => step([...hundreds.slice(0, 200 + i * 25)], { now: T0 + i * MIN, wall: i * 3000 })),
  'Verschmelzen und Aufteilen': [7, 6, 5, 6, 7, 8, 7].map((zoom, i) => step(thousands, { zoom, wall: i * 2000 })),
  'stabile Auswahl': Array.from({ length: 8 }, (_, i) => step([...hundreds.slice(0, 300 + i * 30)], { now: T0 + i * MIN, wall: i * 4000, selectFirst: i === 0 })),
  'Aufbewahrung endet nach 15 s': [step(hundreds), step([], { wall: 5000 }), step(hundreds, { wall: 9000 }), step([], { wall: 10000 }), step(hundreds, { wall: 40000 })],
  'Weltkarte': [2, 3, 4, 5].map((zoom) => step(globe, { zoom })),
  'Datumsgrenze und Polnähe': [2, 4, 6].map((zoom) => step([...field(11, 200, [[179.8, -17], [-179.8, -17]], 120, [0, 50]), strike('n', [20, 89], T0), strike('s', [20, -89], T0)], { zoom })),
};
