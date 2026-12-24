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
function smooth(x, y) {
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
  const u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  const at = (p, q) => hash(p * 17.13 + q * 113.57);
  return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
}

function precipGrid(minutes, { cells, gapWest = false }) {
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
const warning = (id, phenomenon, level, center, km, onsetMin, expiresMin, headline) =>
  feature(blob(center, km, level * 31 + km), { id, phenomenon, level, headline: `SIMULATION · ${headline}`, onset: iso(onsetMin), expires: iso(expiresMin), source: 'Simulation' });

function strikes(minutes) {
  const out = [];
  for (let i = 0; i < 420; i++) {
    const at = -180 + hash(i) * 240;
    if (at > minutes || at < minutes - 60) continue;
    const c = stormCells[i % 7 === 0 ? 2 : 0];
    const lon = c.lon + c.dLon * (at / 60) + (hash(i + 500) - 0.5) * c.rx * 1.5;
    const lat = c.lat + c.dLat * (at / 60) + (hash(i + 900) - 0.5) * c.ry * 1.5;
    // „danger“ setzt hier das Szenario, nicht die Engine.
    const danger = Math.hypot((lon - REFERENCE.lngLat[0]) * 66, (lat - REFERENCE.lngLat[1]) * 111) < 30;
    out.push(feature({ type: 'Point', coordinates: [lon, lat] }, { id: `s${i}`, time: iso(at), danger }));
  }
  return featureCollection(out);
}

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

const winterPoints = () => featureCollection([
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

const sim = (title, extra = {}) => ({ title, source: 'Simulation', semantics: 'simulation', ...extra });
const precipLayer = (cells, extra = {}) => ({ id: 'precip', type: 'precipitation', meta: sim('Niederschlag (mm/h)', { coverage: 'Simulationsraster', ...extra.meta }), options: {}, at: (m) => precipGrid(m, { cells, gapWest: extra.gapWest }) });
const warnLayer = (features) => ({ id: 'warnings', type: 'warnings', meta: sim('Warngebiete (simuliert)'), at: () => featureCollection(features), options: (m) => ({ now: NOW + m * 60000 }) });
const cloudLayer = (list, style) => ({ id: 'clouds', type: 'clouds', meta: sim('Wolken (stilisiert, keine Messung)'), options: { style, quality: 'auto', animate: false }, at: (m) => ({ areas: list.map((c) => ({ center: [c.lon + c.dLon * (m / 60), c.lat + c.dLat * (m / 60)], radiusKm: c.r, density: c.d })) }) });
const motion = { id: 'motion', type: 'motion', meta: sim('Zugrichtung (simulierte Vorgabe)'), at: () => [{ from: [6.6, 53.3], bearingDeg: 70, speedKmh: 38, minutes: 110, spreadDeg: 14 }] };
const windFlow = (speed, from) => ({ id: 'windflow', type: 'wind-flow', meta: sim('Windströmung (simuliertes Vektorfeld)'), at: (m) => windField(m, speed, from) });
const windArrows = (speed, from) => ({ id: 'windarrows', type: 'wind-arrows', meta: sim('Wind an Stationen'), at: () => windStations(speed, from) });
const gaugeLayer = (rise) => ({ id: 'gauges', type: 'gauges', meta: sim('Pegel (simuliert)'), at: (m) => gauges(m, rise) });
const lightning = { id: 'lightning', type: 'lightning', meta: sim('Blitze (simuliert)'), at: strikes, options: (m) => ({ now: NOW + m * 60000 }) };

const coastBox = [8.0, 53.4, 8.75, 53.95];
const clouds = [{ lon: 7.5, lat: 53.05, r: 70, d: 0.9, dLon: 0.6, dLat: 0.2 }, { lon: 6.8, lat: 52.7, r: 90, d: 0.6, dLon: 0.6, dLat: 0.2 }, { lon: 9.6, lat: 53.9, r: 55, d: 0.75, dLon: 0.45, dLat: 0.1 }];

export const SCENARIOS = {
  calm: { label: 'A · Ruhige Wetterlage', text: 'Keine aktiven Gefahren.', layers: () => [windArrows(8, 230)] },
  rain: { label: 'B · Niederschlag nähert sich', text: 'Mehrere Intensitäten, Zugrichtung.', layers: () => [precipLayer(rainCells), motion] },
  winter: { label: 'C · Winterwetter', text: 'Schnee, Glätte, Blitzeis; Flächen nur aus Warnungen.', layers: () => [
    warnLayer([warning('c1', 'black_ice', 3, [8.0, 53.1], 55, -60, 180, 'Unwetterwarnung Glatteis'), warning('c2', 'snow', 2, [9.6, 53.5], 70, -30, 240, 'Markante Warnung Schneefall'), warning('c3', 'frost', 1, [8.6, 52.6], 60, 30, 600, 'Frost angekündigt')]),
    { id: 'points', type: 'points', meta: sim('Messstellen (voll = Messung, Ring = Prognose)'), at: winterPoints }] },
  storm: { label: 'D · Gewitter', text: 'Stilisierte Wolken, Niederschlag, Blitze.', view: { pitch: 55, bearing: -18, zoom: 7.4 }, layers: () => [precipLayer(stormCells), cloudLayer(clouds, 'storm'), lightning, warnLayer([warning('d1', 'thunderstorm', 3, [8.1, 53.2], 65, -20, 90, 'Schweres Gewitter')])] },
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
  history: { label: 'I · Historie', text: 'Zeitachse abspielen: Bewegung mehrerer Layer.', layers: () => [precipLayer(stormCells), lightning, cloudLayer(clouds, 'cumulus'), warnLayer([warning('i1', 'thunderstorm', 2, [8.0, 53.2], 60, -80, 20, 'Gewitter (abgelaufen nach +20 min)')])] },
  gaps: { label: 'J · Datenlücken', text: 'Teilabdeckung, veraltete Quelle, Zeitlücke −60 bis −40 min.', gap: [-60, -40], layers: () => [
    precipLayer(rainCells, { gapWest: true, meta: { quality: 'partial' } }),
    { id: 'gauges', type: 'gauges', meta: sim('Pegel (veraltet, teils ohne Wert)', { quality: 'stale', validAt: iso(-190) }), at: () => featureCollection([feature({ type: 'Point', coordinates: [8.14, 53.51] }, { name: 'Sim-Pegel ohne Wert', source: 'Simulation' })]) }] },
};
