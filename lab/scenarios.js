// Prüfszenarien. ALLE Werte, Warnungen, Pegel und Abschnitte sind frei erfunden (Simulation).
// Geografie (Flüsse, Küste) stammt aus Natural Earth.
import { destination, featureCollection, feature } from '../src/core/geo.js';

export const REFERENCE = Object.freeze({ name: 'Prüfstandort Brake', lngLat: [8.48, 53.33] });
export const NOW = Date.parse('2026-01-15T12:00:00Z'); // feste Laborzeit, offensichtlich nicht „jetzt“
export const FRAME_MIN = 10;
export const TIMES = Array.from({ length: 19 }, (_, i) => new Date(NOW + (i - 12) * FRAME_MIN * 60000).toISOString());
const iso = (min) => new Date(NOW + min * 60000).toISOString();

const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

/** Zusammenhängendes 2D-Rauschen 0..1. */
export function smooth(x, y) {
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
  const u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  const at = (p, q) => hash(p * 17.13 + q * 113.57);
  return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
}

const grids = new Map(); // zuletzt gerechnete Raster (Niederschlag und Vorhang teilen sich eines)
export function precipGrid(minutes, { cells, gapWest = false }) {
  const key = `${minutes}|${gapWest}|${JSON.stringify(cells)}`;
  if (!grids.has(key)) { if (grids.size > 24) grids.delete(grids.keys().next().value); grids.set(key, computeGrid(minutes, { cells, gapWest })); }
  return grids.get(key);
}
function computeGrid(minutes, { cells, gapWest = false }) {
  const west = 3.5, east = 13.5, south = 50.5, north = 56, width = 200, height = 176;
  const values = new Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const lon = west + ((x + 0.5) / width) * (east - west), lat = north - ((y + 0.5) / height) * (north - south);
    let v = 0;
    for (const c of cells) {
      const cx = c.lon + (c.dLon ?? 0) * (minutes / 60), cy = c.lat + (c.dLat ?? 0) * (minutes / 60);
      // Verzerrte Koordinaten und zusammenhängende Struktur ergeben ausgefranste, wandernde Zellen.
      const wx = lon - (c.dLon ?? 0) * (minutes / 60), wy = lat - (c.dLat ?? 0) * (minutes / 60);
      const dx = (lon - cx) / c.rx + (smooth(wx * 2.3, wy * 2.9) - 0.5) * 0.9, dy = (lat - cy) / c.ry + (smooth(wx * 2.7 + 9, wy * 2.1) - 0.5) * 0.9;
      const d = dx * dx + dy * dy;
      if (d < 4) v += c.peak * Math.exp(-d * 2.2) * (0.55 + 0.6 * smooth(wx * 5.5, wy * 7) + 0.3 * smooth(wx * 13, wy * 17));
    }
    const uncovered = gapWest ? lon < 7.4 + (lat - 53) * 0.35 : lon < 4.2 && lat < 51.6;
    values[y * width + x] = uncovered ? null : Math.round(v * 10) / 10;
  }
  return { west, south, east, north, width, height, values, unit: 'mm/h' };
}

const rainCells = [
  { lon: 6.9, lat: 52.95, rx: 1.15, ry: 0.55, peak: 9, dLon: 0.55, dLat: 0.12 },
  { lon: 6.3, lat: 53.45, rx: 0.6, ry: 0.4, peak: 16, dLon: 0.55, dLat: 0.12 },
  { lon: 10.9, lat: 54.3, rx: 0.9, ry: 0.5, peak: 2.5, dLon: 0.3, dLat: 0 },
];
const stormCells = [
  { lon: 7.55, lat: 53.05, rx: 0.55, ry: 0.42, peak: 48, dLon: 0.6, dLat: 0.2 },
  { lon: 7.1, lat: 52.6, rx: 0.85, ry: 0.5, peak: 14, dLon: 0.6, dLat: 0.2 },
  { lon: 9.6, lat: 53.9, rx: 0.4, ry: 0.3, peak: 22, dLon: 0.45, dLat: 0.1 },
];

function blob(center, km, seed, n = 14) {
  const ring = Array.from({ length: n }, (_, i) => destination(center, km * (0.72 + 0.56 * hash(seed + i)), (i * 360) / n));
  ring.push(ring[0]);
  return { type: 'Polygon', coordinates: [ring] };
}
export const warning = (id, phenomenon, level, center, km, onsetMin, expiresMin, headline) =>
  feature(blob(center, km, level * 31 + km), { id, phenomenon, level, headline: `SIMULATION · ${headline}`, onset: iso(onsetMin), expires: iso(expiresMin), source: 'Simulation' });

/**
 * Zusammenhängende Blitzzelle: wandert, wird stärker und schwächer. Jeder Blitz hat eine feste ID und Zeit;
 * alle Szenarien liefern nur Ereignisse bis zum gewählten Zeitpunkt.
 */
/** Erfundene Typen (nur im Labor): rund die Hälfte in der Wolke, ein Drittel zum Boden, der Rest bewusst ohne Angabe. */
const kindOf = (i, seed) => { const h = hash(i * 3.7 + seed * 11); return h < 0.5 ? { strikeType: 'ic' } : h < 0.84 ? { strikeType: 'cg' } : {}; };
function cellStrikes(c, prefix) {
  const from = c.from ?? -240, to = c.to ?? 60, out = [];
  for (let i = 0; i < c.n; i++) {
    const at = from + hash(i * 1.37 + c.seed) * (to - from), angle = hash(i + c.seed * 3) * Math.PI * 2, r = Math.sqrt(-Math.log(1 - hash(i * 2.1 + c.seed * 7) * 0.96)) * 0.62;
    out.push(feature({ type: 'Point', coordinates: [((c.lon + (c.dLon ?? 0) * (at / 60) + Math.cos(angle) * r * c.rx + 540) % 360) - 180, c.lat + (c.dLat ?? 0) * (at / 60) + Math.sin(angle) * r * c.ry] }, { id: `${prefix}${i}`, time: NOW + Math.round(at * 60000), source: 'Simulation', ...kindOf(i, c.seed) }));
  }
  return out;
}
export const field = (cells) => { const all = cells.flatMap((c, i) => cellStrikes({ seed: i * 17.3 + 5, rx: 0.35, ry: 0.25, ...c }, `c${i}-`)); return (minutes) => { const now = NOW + minutes * 60000; return featureCollection(all.filter((f) => f.properties.time <= now && f.properties.time > now - 120 * 60000)); }; };
const dStrikes = field([{ lon: 7.55, lat: 53.05, rx: 0.5, ry: 0.36, dLon: 0.6, dLat: 0.2, n: 520 }, { lon: 9.6, lat: 53.9, rx: 0.32, ry: 0.22, dLon: 0.45, dLat: 0.1, n: 130 }, { lon: 6.9, lat: 52.62, rx: 0.4, ry: 0.25, dLon: 0.6, dLat: 0.2, n: 40 }]);

function windField(minutes, speed, fromDeg) {
  const f = { west: 4, south: 51, east: 13, north: 56, width: 19, height: 13, u: [], v: [] };
  for (let y = 0; y < f.height; y++) for (let x = 0; x < f.width; x++) {
    const a = ((fromDeg + 180 + 22 * Math.sin(x / 3 + minutes / 90) + 14 * Math.cos(y / 2)) * Math.PI) / 180;
    const s = speed * (0.75 + 0.5 * (1 - y / f.height));
    f.u.push(Math.sin(a) * s); f.v.push(Math.cos(a) * s);
  }
  return f;
}

const stations = [[8.21, 53.14], [8.48, 53.49], [8.81, 53.08], [7.2, 53.37], [8.58, 53.55], [9.99, 53.55], [8.7, 53.87]];
const windStations = (speed, fromDeg) => featureCollection(stations.map((c, i) => feature({ type: 'Point', coordinates: c }, { id: `w${i}`, fromDeg: fromDeg + Math.round((hash(i) - 0.5) * 30), speedKmh: Math.round(speed * (0.8 + 0.4 * hash(i + 3))), name: `Sim-Station ${i + 1}` })));

export const winterPoints = () => featureCollection([
  [[8.21, 53.14], 'black_ice', 'observation'], [[8.48, 53.49], 'ice', 'observation'], [[8.81, 53.08], 'ice', 'forecast'],
  [[7.9, 53.0], 'snow', 'observation'], [[9.3, 53.4], 'frost', 'observation'], [[8.05, 53.55], 'fog', 'observation'], [[9.0, 52.9], 'dry', 'observation'],
].map(([c, condition, semantics], i) => feature({ type: 'Point', coordinates: c }, { id: `p${i}`, condition, semantics, name: `Sim-Messstelle ${i + 1}`, source: 'Simulation' })));

const gaugeSites = [['Sim-Pegel Weser Nord', [8.497, 53.34]], ['Sim-Pegel Weser Süd', [8.72, 53.13]], ['Sim-Pegel Jade', [8.14, 53.51]], ['Sim-Pegel Elbe', [9.72, 53.57]]];
const gauges = (minutes, rise) => featureCollection(gaugeSites.map(([name, c], i) => {
  const level = Math.round(520 + i * 37 + rise * (minutes + 120) * 0.5 + 12 * Math.sin(minutes / 50 + i));
  return feature({ type: 'Point', coordinates: c }, { id: `g${i}`, name, level, unit: 'cm', datum: 'über Pegelnullpunkt (simuliert)', trend: rise > 0 ? 'rising' : 'steady', time: iso(minutes), source: 'Simulation' });
}));

/** Schneidet aus Natural-Earth-Linien die Stücke innerhalb einer Box aus. */
export function sectionsFrom(fc, { box, name, water, status = 'confirmed', headline }) {
  const lines = [];
  for (const f of fc.features) {
    if (name && f.properties.name !== name) continue;
    for (const line of f.geometry.coordinates) {
      let cur = [];
      for (const p of line) {
        if (p[0] >= box[0] && p[1] >= box[1] && p[0] <= box[2] && p[1] <= box[3]) cur.push(p);
        else { if (cur.length > 1) lines.push(cur); cur = []; }
      }
      if (cur.length > 1) lines.push(cur);
    }
  }
  return lines.map((coordinates, i) => feature({ type: 'LineString', coordinates }, { id: `${water}-${name ?? 'kueste'}-${i}`, water, status, basis: 'official_warning', headline: `SIMULATION · ${headline}`, source: 'Simulation' }));
}

export const sim = (title, extra = {}) => ({ title, source: 'Simulation', semantics: 'simulation', ...extra });
export const precipLayer = (cells, extra = {}) => ({ id: 'precip', type: 'precipitation', meta: sim('Niederschlag (mm/h)', { coverage: 'Simulationsraster', ...extra.meta }), options: {}, at: (m) => precipGrid(m, { cells, gapWest: extra.gapWest }) });
export const warnLayer = (features) => ({ id: 'warnings', type: 'warnings', meta: sim('Warngebiete (simuliert)'), at: () => featureCollection(features), options: (m) => ({ now: NOW + m * 60000, showExpired: m < 0 }) });
/** cells: Niederschlagszellen, die einen Vorhang belegen dürfen. */
export const cloudLayer = (list, style, cells = null) => ({ id: 'clouds', type: 'clouds', meta: sim('Wolken (stilisiert, keine Messung)'), options: { style }, at: (m) => ({ areas: list.map((c) => ({ center: [c.lon + (c.dLon ?? 0) * (m / 60), c.lat + (c.dLat ?? 0) * (m / 60)], radiusKm: c.r, density: c.d, ...(c.style ? { style: c.style } : {}), ...(c.turn !== undefined ? { bearingDeg: c.turn } : {}) })), ...(cells ? { precipitation: precipGrid(m, { cells }) } : {}) }) });
const motion = { id: 'motion', type: 'motion', meta: sim('Zugrichtung (simulierte Vorgabe)'), at: () => [{ from: [6.6, 53.3], bearingDeg: 70, speedKmh: 38, minutes: 110, spreadDeg: 14 }] };
const windFlow = (speed, from) => ({ id: 'windflow', type: 'wind-flow', meta: sim('Windströmung (simuliertes Vektorfeld)'), at: (m) => windField(m, speed, from) });
export const windArrows = (speed, from) => ({ id: 'windarrows', type: 'wind-arrows', meta: sim('Wind an Stationen'), at: () => windStations(speed, from) });
export const gaugeLayer = (rise) => ({ id: 'gauges', type: 'gauges', meta: sim('Pegel (simuliert)'), at: (m) => gauges(m, rise) });
export const lightningLayer = (at, meta = {}) => ({ id: 'lightning', type: 'lightning', meta: sim('Blitze (simuliert)', meta), at, options: (m) => ({ now: NOW + m * 60000 }) });
const lightning = lightningLayer(dStrikes);
export const movers = (list) => ({ id: 'motion', type: 'motion', meta: sim('Zugrichtung (simulierte Vorgabe)'), at: () => list });

const coastBox = [8.0, 53.4, 8.75, 53.95];
const clouds = [{ lon: 7.5, lat: 53.05, r: 70, d: 0.9, dLon: 0.6, dLat: 0.2 }, { lon: 6.8, lat: 52.7, r: 90, d: 0.6, dLon: 0.6, dLat: 0.2 }, { lon: 9.6, lat: 53.9, r: 55, d: 0.75, dLon: 0.45, dLat: 0.1 }];


const DANGER_CELLS = [{ lon: 8.40, lat: 53.35, rx: 0.36, ry: 0.27, peak: 55, dLon: 0.35, dLat: 0.1 }];
const CROSS_CELLS = [
  { lon: 6.9, lat: 53.0, rx: 0.42, ry: 0.32, peak: 34, dLon: 0.75, dLat: 0.12 }, { lon: 10.4, lat: 53.9, rx: 0.36, ry: 0.28, peak: 26, dLon: -0.35, dLat: -0.3 },
  { lon: 9.4, lat: 52.2, rx: 0.46, ry: 0.3, peak: 42, dLon: 0.1, dLat: 0.42 }, { lon: 7.6, lat: 54.3, rx: 0.34, ry: 0.25, peak: 18, dLon: 0.6, dLat: -0.35 }];
const FRONT_CELLS = Array.from({ length: 7 }, (_, i) => ({ lon: 7.75 - i * 0.16, lat: 54.05 - i * 0.29, rx: 0.36, ry: 0.27, peak: [22, 34, 46, 30, 52, 40, 24][i], dLon: 0.5, dLat: 0.08 }));
const EXTREME = field([{ lon: 8.95, lat: 53.62, rx: 0.34, ry: 0.24, n: 1700, from: -34, to: 60 }, { lon: 7.7, lat: 53.1, rx: 0.3, ry: 0.2, n: 30 }]);
const DANGER = field([{ lon: 8.40, lat: 53.35, rx: 0.4, ry: 0.26, dLon: 0.35, dLat: 0.1, n: 420 }, { lon: 9.3, lat: 53.0, rx: 0.3, ry: 0.2, n: 60 }]);
const CROSS = field(CROSS_CELLS.map((c, i) => ({ ...c, n: [300, 190, 420, 90][i] })));
const FRONT = field(FRONT_CELLS.map((c) => ({ ...c, rx: 0.3, ry: 0.2, n: 110 })));
const REPLAY = field([{ lon: 7.55, lat: 53.05, rx: 0.5, ry: 0.36, dLon: 0.6, dLat: 0.2, n: 420, from: -130, to: 60 }, { lon: 9.6, lat: 53.9, rx: 0.32, ry: 0.22, dLon: 0.45, dLat: 0.1, n: 160, from: -70, to: 20 }, { lon: 6.9, lat: 52.6, rx: 0.4, ry: 0.25, dLon: 0.6, dLat: 0.2, n: 180, from: -180, to: -60 }]);
const EUROPE = field([[12.4, 42.1, 520], [15.8, 40.4, 760], [2.1, 41.6, 260], [20.1, 44.2, 420], [26.3, 45.1, 190], [8.9, 45.9, 340], [16.2, 48.3, 130], [22.8, 38.6, 280], [-4.2, 39.1, 90], [30.4, 50.2, 150], [10.9, 50.4, 60], [6.1, 46.8, 110], [35.2, 38.7, 240], [18.4, 54.2, 25], [8.6, 53.5, 70], [-1.1, 45.4, 40]].map(([lon, lat, n]) => ({ lon, lat, n: n * 3, rx: 1.5, ry: 0.9, dLon: 0.5, dLat: 0.15 })));
let world;
const WORLD = () => (world ??= field(Array.from({ length: 34 }, (_, i) => { const tropic = i % 3 !== 0, seat = [[20, 2], [28, -8], [-62, -8], [-75, 4], [103, 1], [115, -2], [-82, 27], [-95, 34], [78, 22], [140, -14], [12, 44], [178.6, -16], [-179.3, -18], [30, -26], [-58, -30], [8, 7], [46, -18]][i % 17]; return { lon: seat[0] + (hash(i) - 0.5) * 9, lat: seat[1] + (hash(i + 40) - 0.5) * 7, n: 300 + Math.round(hash(i + 90) * (tropic ? 900 : 260)), rx: 3.2, ry: 2, from: -120, to: 60 }; })));

export const SCENARIOS = {
  calm: { label: 'A · Ruhige Wetterlage', text: 'Keine aktiven Gefahren.', layers: () => [windArrows(8, 230)] },
  rain: { label: 'B · Niederschlag nähert sich', text: 'Mehrere Intensitäten, Zugrichtung.', layers: () => [precipLayer(rainCells), motion] },
  winter: { label: 'C · Winterwetter', text: 'Schnee, Glätte, Blitzeis; Flächen nur aus Warnungen.', layers: () => [
    warnLayer([warning('c1', 'black_ice', 3, [8.0, 53.1], 55, -60, 180, 'Unwetterwarnung Glatteis'), warning('c2', 'snow', 2, [9.6, 53.5], 70, -30, 240, 'Markante Warnung Schneefall'), warning('c3', 'frost', 1, [8.6, 52.6], 60, 30, 600, 'Frost angekündigt')]),
    { id: 'points', type: 'points', meta: sim('Messstellen (voll = Messung, Ring = Prognose)'), at: winterPoints }] },
  storm: { label: 'D · Gewitter', text: 'Cluster, stilisierte Wolken, Niederschlag, Blitze.', radii: { observation: 120, storm: 45, danger: 15 }, profile: 'balanced', lighting: 'storm', view: { pitch: 55, bearing: -18, zoom: 7.4 }, layers: () => [precipLayer(stormCells), cloudLayer(clouds, 'storm', stormCells), lightning, warnLayer([warning('d1', 'thunderstorm', 3, [8.1, 53.2], 65, -20, 90, 'Schweres Gewitter')])] },
  wind: { label: 'E · Sturm', text: 'Windfeld und Sturmwarnung.', layers: () => [warnLayer([warning('e1', 'wind', 2, [8.1, 53.8], 110, -60, 300, 'Sturmböen')]), windFlow(22, 290), windArrows(75, 290)] },
  surge: { label: 'F · Sturmflut', text: 'Betroffener Küstenabschnitt und Pegel.', needs: ['coastline'], view: { center: [8.4, 53.6], zoom: 8.3 }, layers: (geo) => [
    warnLayer([warning('f1', 'storm_surge', 3, [8.3, 53.66], 32, -60, 360, 'Sturmflut Jade/Weser')]),
    { id: 'sections', type: 'water-sections', meta: sim('Küstenabschnitt (simuliert)'), at: () => featureCollection(sectionsFrom(geo.coastline, { box: coastBox, water: 'coast', headline: 'Sturmflutwarnung Küstenabschnitt' })) },
    gaugeLayer(0.6)] },
  flood: { label: 'G · Flusshochwasser', text: 'Abschnitte von Weser und Elbe.', needs: ['rivers'], view: { center: [8.9, 53.3], zoom: 7.8 }, layers: (geo) => [
    { id: 'sections', type: 'water-sections', meta: sim('Flussabschnitte (simuliert)'), at: () => featureCollection([
      ...sectionsFrom(geo.rivers, { box: [8.3, 53.0, 8.85, 53.4], name: 'Weser', water: 'river', headline: 'Hochwasserwarnung Unterweser' }),
      ...sectionsFrom(geo.rivers, { box: [10.0, 53.3, 10.7, 53.5], name: 'Elbe', water: 'river', status: 'forecast', headline: 'Prognose Elbe' })]) },
    gaugeLayer(0.4)] },
  multi: { label: 'H · Mehrere Lagen', text: 'Niederschlag, Warnung, Wind, Pegel.', needs: ['rivers'], layers: (geo) => [
    precipLayer(rainCells), warnLayer([warning('h1', 'rain', 2, [8.2, 53.3], 70, -30, 120, 'Starkregen'), warning('h2', 'wind', 1, [8.4, 53.7], 80, -30, 200, 'Windböen')]),
    { id: 'sections', type: 'water-sections', meta: sim('Flussabschnitte (simuliert)'), at: () => featureCollection(sectionsFrom(geo.rivers, { box: [8.3, 53.0, 8.85, 53.4], name: 'Weser', water: 'river', headline: 'Hochwasserwarnung Unterweser' })) },
    windArrows(45, 250), gaugeLayer(0.2), motion] },
  history: { label: 'I · Historie', text: 'Zeitachse abspielen: Bewegung mehrerer Layer.', profile: 'balanced', radii: { observation: 120, storm: 45, danger: 15 }, layers: () => [precipLayer(stormCells), lightning, cloudLayer(clouds, 'cumulus', stormCells), warnLayer([warning('i1', 'thunderstorm', 2, [8.0, 53.2], 60, -80, 20, 'Gewitter (abgelaufen nach +20 min)')])] },
  gaps: { label: 'J · Datenlücken', text: 'Teilabdeckung, veraltete Quelle, Zeitlücke −60 bis −40 min.', gap: [-60, -40], layers: () => [
    precipLayer(rainCells, { gapWest: true, meta: { quality: 'partial' } }),
    { id: 'gauges', type: 'gauges', meta: sim('Pegel (veraltet, teils ohne Wert)', { quality: 'stale', validAt: iso(-190) }), at: () => featureCollection([feature({ type: 'Point', coordinates: [8.14, 53.51] }, { name: 'Sim-Pegel ohne Wert', source: 'Simulation' })]) }] },

  europe: { label: 'K · Gewitterlage Europa', text: 'Viele Gewitterzellen über einem Kontinent.', radii: { observation: 300, storm: 120, danger: 30 }, mode: 'cluster', view: { center: [12, 48.5], zoom: 3.9 }, layers: () => [lightningLayer(EUROPE)] },
  extreme: { label: 'L · Extreme örtliche Aktivität', text: 'Eine stationäre Zelle mit sehr hoher Blitzrate.', radii: { observation: 120, storm: 45, danger: 15 }, profile: 'late', lighting: 'storm', view: { center: [8.95, 53.55], zoom: 7.9, pitch: 0 }, mode: 'cluster', layers: () => [precipLayer([{ lon: 8.95, lat: 53.62, rx: 0.42, ry: 0.3, peak: 70 }]), cloudLayer([{ lon: 8.95, lat: 53.62, r: 52, d: 1 }], 'storm', [{ lon: 8.95, lat: 53.62, rx: 0.42, ry: 0.3, peak: 70 }]), lightningLayer(EXTREME)] },
  danger: { label: 'M · Gewitter im Gefahrenradius', text: 'Aktuelle Treffer in der Gefahrenzone bleiben einzeln und rot.', radii: { observation: 100, storm: 45, danger: 20 }, lighting: 'storm', mode: 'cluster', view: { zoom: 8.1 }, layers: () => [precipLayer(DANGER_CELLS), cloudLayer([{ lon: 8.42, lat: 53.36, r: 46, d: 0.95 }], 'storm', DANGER_CELLS), lightningLayer(DANGER), warnLayer([warning('m1', 'thunderstorm', 3, [8.45, 53.36], 42, -20, 90, 'Schweres Gewitter')])] },
  crossing: { label: 'N · Mehrere Zellen', text: 'Vier Zellen mit unterschiedlichen Zugrichtungen.', radii: { observation: 150, storm: 60, danger: 20 }, mode: 'combined', view: { zoom: 6.6 }, layers: () => [precipLayer(CROSS_CELLS), cloudLayer(CROSS_CELLS.map((c) => ({ lon: c.lon, lat: c.lat, dLon: c.dLon, dLat: c.dLat, r: 48, d: 0.8 })), 'storm', CROSS_CELLS), lightningLayer(CROSS), movers(CROSS_CELLS.map((c) => ({ from: [c.lon, c.lat], bearingDeg: (Math.atan2(c.dLon * 66, c.dLat * 111) * 180) / Math.PI, speedKmh: Math.round(Math.hypot(c.dLon * 66, c.dLat * 111)), minutes: 60, spreadDeg: 12 })))] },
  night: { label: 'O · Nachtgewitter', text: 'Nächtliche Lichtstimmung, Blitze beleuchten die Wolke.', radii: { observation: 120, storm: 45, danger: 15 }, lighting: 'night', mode: 'atmosphere', view: { center: [8.1, 53.25], zoom: 7.5, pitch: 60, bearing: -24 }, layers: () => [precipLayer(stormCells), cloudLayer([{ lon: 7.62, lat: 53.12, r: 62, d: 1 }, { lon: 9.6, lat: 53.9, r: 50, d: 0.85, turn: 40 }, { lon: 6.6, lat: 52.7, r: 70, d: 0.55, style: 'cumulus' }], 'storm', stormCells), lightning] },
  front: { label: 'P · Gewitterfront', text: 'Frontbewölkung mit Niederschlagsvorhängen aus dem Raster.', radii: { observation: 150, storm: 60, danger: 20 }, lighting: 'overcast', mode: 'combined', profile: 'balanced', view: { center: [7.9, 53.2], zoom: 7.3, pitch: 60, bearing: 28 }, layers: () => [precipLayer(FRONT_CELLS), cloudLayer([{ lon: 7.45, lat: 53.62, r: 62, d: 0.95, turn: 20, style: 'front' }, { lon: 7.05, lat: 52.72, r: 62, d: 1, turn: 20, style: 'storm' }], 'front', FRONT_CELLS), lightningLayer(FRONT)] },
  winterMix: { label: 'Q · Schnee, Glätte, Blitzeis', text: 'Winterwarnungen und Messstellen gemeinsam.', lighting: 'overcast', view: { center: [8.7, 53.2], zoom: 7.3 }, layers: () => [
    warnLayer([warning('q1', 'black_ice', 3, [8.0, 53.1], 48, -60, 180, 'Unwetterwarnung Blitzeis'), warning('q2', 'snow', 2, [9.7, 53.6], 62, -30, 240, 'Markante Warnung Schneefall'), warning('q3', 'ice', 1, [8.9, 52.6], 52, -20, 200, 'Glätte'), warning('q4', 'freezing_rain', 2, [7.3, 53.5], 34, 20, 300, 'Gefrierender Regen angekündigt'), warning('q5', 'fog', 1, [10.3, 52.8], 36, -40, 90, 'Nebel')]),
    { id: 'points', type: 'points', meta: sim('Messstellen (voll = Messung, Ring = Prognose)'), at: winterPoints }] },
  water: { label: 'R · Sturmflut und Hochwasser', text: 'Nordsee, Ostsee, Weser und Elbe; Hunte nur als Messstelle.', needs: ['coastline', 'rivers'], view: { center: [9.6, 53.75], zoom: 7.1 }, layers: (geo) => [
    warnLayer([warning('r1', 'storm_surge', 3, [8.3, 53.75], 38, -60, 360, 'Sturmflut Nordseeküste'), warning('r2', 'storm_surge', 2, [10.7, 54.3], 36, 30, 420, 'Sturmhochwasser Ostsee angekündigt')]),
    { id: 'sections', type: 'water-sections', meta: sim('Küsten- und Flussabschnitte (simuliert)'), at: () => featureCollection([
      ...sectionsFrom(geo.coastline, { box: [7.9, 53.4, 8.95, 54.1], water: 'coast', headline: 'Sturmflutwarnung Nordsee' }),
      ...sectionsFrom(geo.coastline, { box: [10.2, 53.95, 11.3, 54.6], water: 'coast', status: 'forecast', headline: 'Prognose Ostseeküste' }),
      ...sectionsFrom(geo.rivers, { box: [8.3, 52.8, 9.3, 53.4], name: 'Weser', water: 'river', headline: 'Hochwasserwarnung Weser' }),
      ...sectionsFrom(geo.rivers, { box: [10.0, 53.0, 11.6, 53.5], name: 'Elbe', water: 'river', status: 'forecast', headline: 'Prognose Elbe' })]) },
    gaugeLayer(0.6)] },
  complex: { label: 'S · Komplexe Lage', text: 'Gewitter, Warnungen, Hochwasser, Wind und Pegel zugleich.', needs: ['rivers'], radii: { observation: 120, storm: 45, danger: 15 }, lighting: 'storm', mode: 'combined', profile: 'balanced', view: { zoom: 7.4, pitch: 40, bearing: -12 }, layers: (geo) => [
    precipLayer(stormCells), cloudLayer(clouds, 'storm', stormCells), lightning,
    warnLayer([warning('s1', 'thunderstorm', 3, [8.0, 53.15], 62, -20, 90, 'Schweres Gewitter'), warning('s2', 'wind', 2, [8.6, 53.75], 74, -30, 200, 'Sturmböen'), warning('s3', 'rain', 2, [7.4, 52.75], 50, -30, 120, 'Starkregen')]),
    { id: 'sections', type: 'water-sections', meta: sim('Flussabschnitte (simuliert)'), at: () => featureCollection(sectionsFrom(geo.rivers, { box: [8.3, 53.0, 8.85, 53.4], name: 'Weser', water: 'river', headline: 'Hochwasserwarnung Unterweser' })) },
    gaugeLayer(0.3), windArrows(55, 250)] },
  replay: { label: 'T · Gewitterentwicklung', text: 'Wiedergabe über zwei Stunden: Zellen entstehen, wandern und altern.', radii: { observation: 150, storm: 60, danger: 20 }, mode: 'combined', start: -120, view: { center: [8.0, 53.2], zoom: 6.8 }, layers: () => [precipLayer(stormCells), lightningLayer(REPLAY), cloudLayer(clouds, 'storm', stormCells), warnLayer([warning('t1', 'thunderstorm', 2, [7.6, 52.9], 60, -110, -40, 'Gewitter'), warning('t2', 'thunderstorm', 3, [8.3, 53.25], 58, -60, 30, 'Schweres Gewitter')])] },
  volume: { label: 'U · Hohe Datenmenge weltweit', text: 'Rund 13.000 Blitze weltweit im Zeitfenster.', radii: { observation: 500, storm: 200, danger: 50 }, mode: 'cluster', view: { center: [10, 22], zoom: 1.7 }, layers: () => [lightningLayer(WORLD())] },
  missing: { label: 'V · Eingeschränkte Quellen', text: 'Teilabdeckung, verspätete Blitzquelle, Pegel ohne Wert, Warnung ohne Fläche.', radii: { observation: 120, storm: 45, danger: 15 }, mode: 'cluster', layers: () => [
    precipLayer(rainCells, { gapWest: true, meta: { quality: 'partial' } }), lightningLayer((m) => dStrikes(Math.min(m, -35)), { quality: 'stale', validAt: iso(-35) }),
    { id: 'warnings', type: 'warnings', meta: sim('Warngebiete (eine Meldung ohne Fläche)', { quality: 'partial' }), at: () => featureCollection([warning('v1', 'thunderstorm', 2, [8.9, 53.5], 45, -60, 60, 'Gewitter'), feature(null, { id: 'v2', phenomenon: 'heat', level: 1, headline: 'SIMULATION · Hitze ohne Geometrie' })]), options: (m) => ({ now: NOW + m * 60000 }) },
    { id: 'gauges', type: 'gauges', meta: sim('Pegel (teils ohne Wert)', { quality: 'missing' }), at: () => featureCollection([feature({ type: 'Point', coordinates: [8.14, 53.51] }, { id: 'v3', name: 'Sim-Pegel ohne Wert', source: 'Simulation' })]) }] },
};
