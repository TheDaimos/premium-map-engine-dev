// Orte und erfundene Wetterlage für das Laboratory. Alle Werte sind frei erfunden und als Simulation gekennzeichnet; geografisch echt ist nur die Karte.
const KM = 111.2, rad = Math.PI / 180;
/** [Name, Mittelpunkt, Zoom]. Öffentliche Ortsmitten, keine Wohnorte. */
export const PLACES = Object.freeze({
  kaltenkirchen: ['Kaltenkirchen', [9.96, 53.833], 8.3], nord: ['Norddeutschland', [9.35, 53.65], 6.4], elbe: ['Elbe · Brunsbüttel', [9.14, 53.89], 8.6], hamburg: ['Elbe · Hamburg', [9.95, 53.54], 8.9],
  weser: ['Weser · Brake', [8.48, 53.33], 8.8], bremerhaven: ['Weser · Bremerhaven', [8.57, 53.55], 8.9], hunte: ['Hunte · Oldenburg bis Elsfleth', [8.34, 53.19], 9.6], deutschland: ['Deutschland', [10.3, 51.3], 5.2],
});
/** Ebenen des Prüfbilds: [Kennung, Bezeichnung, anfangs sichtbar]. Reihenfolge von unten nach oben. */
export const LAYERS = [['rain', 'Niederschlag', true], ['clouds', 'Wolken', false], ['warnings', 'Warnflächen', true], ['synoptic', 'Isobaren', false], ['wind', 'Windpfeile', false], ['motion', 'Zugrichtung', false], ['stations', 'Messstellen', true], ['gauges', 'Pegel', true], ['lightning', 'Blitze', true]];

const random = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const offset = ([lon, lat], east, north) => [lon + east / (KM * Math.cos(lat * rad)), lat + north / KM];
const point = (at, properties) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: at }, properties }), collection = (features) => ({ type: 'FeatureCollection', features });
const area = (c, points) => ({ type: 'Polygon', coordinates: [[...points, points[0]].map(([e, n]) => offset(c, e, n))] });

/** Prüfbild um einen Ort. size: Maßstab in km, damit es zur Zoomstufe passt. */
export function labScene(c, { now = Date.now(), size = 30 } = {}) {
  const k = size / 30, at = (e, n) => offset(c, e * k, n * k), iso = (min) => new Date(now + min * 60000).toISOString(), rnd = random(7), meta = (title, extra) => ({ title, source: 'Simulation', semantics: 'simulation', simulated: true, quality: 'ok', validAt: iso(0), ...extra });
  const [west, south] = at(-75, -60), [east, north] = at(75, 60), width = 120, height = 96, cells = [[-22, 8, 17, 11, 14], [6, -20, 20, 9, 7], [30, 22, 12, 9, 24]];
  const values = Array.from({ length: width * height }, (_, i) => { const x = ((i % width) + 0.5) / width * 150 - 75, y = 60 - (Math.floor(i / width) + 0.5) / height * 120; const v = cells.reduce((s, [cx, cy, rx, ry, peak]) => s + peak * Math.exp(-(((x - cx) / rx) ** 2) - ((y - cy) / ry) ** 2) * (0.75 + 0.25 * Math.sin(x * 0.9) * Math.cos(y * 1.1)), 0); return v < 0.4 ? 0 : Math.round(v * 10) / 10; });
  const pressure = { west: c[0] - 14, east: c[0] + 14, south: c[1] - 9, north: c[1] + 9, width: 29, height: 19 }; pressure.values = Array.from({ length: 29 * 19 }, (_, i) => Math.round((1009 + 13 * Math.sin((i % 29) / 7) - 9 * Math.cos(Math.floor(i / 29) / 5)) * 10) / 10);
  return {
    rain: { type: 'precipitation', data: { west, south, east, north, width, height, values, unit: 'mm/h' }, meta: meta('Niederschlag'), options: { mode: 'smooth' } },
    clouds: { type: 'clouds', data: { areas: [{ id: 'lab-1', center: at(-22, 8), radiusKm: 15 * k, density: 0.9 }, { id: 'lab-2', center: at(30, 22), radiusKm: 13 * k, density: 1 }] }, meta: meta('Wolken'), options: { style: 'storm' } },
    warnings: { type: 'warnings', data: collection([[3, 'thunderstorm', [[-42, -6], [-10, -10], [-2, 20], [-30, 26]], 'Gewitter'], [1, 'wind', [[10, -34], [44, -30], [40, -4], [14, -8]], 'Wind']].map(([level, phenomenon, ring, name], i) => ({ type: 'Feature', geometry: area(c, ring.map(([e, n]) => [e * k, n * k])), properties: { id: `lab-w${i}`, level, phenomenon, onset: iso(-40), expires: iso(300), headline: `Erfundene Warnung · ${name}` } }))), meta: meta('Warnflächen', { semantics: 'simulation' }), options: { now } },
    synoptic: { type: 'synoptic', data: { product: 'Erfundene Druckverteilung', source: 'Simulation', kind: 'analysis', validTime: iso(0), crs: 'EPSG:4326', quality: 'ok', pressure: { ...pressure, unit: 'hPa', level: 'msl' } }, meta: meta('Isobaren'), options: { step: 2, wind: false, temperature: false, fronts: false } },
    wind: { type: 'wind-arrows', data: collection([[-30, -20], [0, 26], [28, 2], [-8, -28], [36, -26]].map(([e, n], i) => point(at(e, n), { id: `lab-a${i}`, fromDeg: 230 + i * 9, speedKmh: 22 + i * 11 }))), meta: meta('Wind') },
    motion: { type: 'motion', data: [{ from: at(-30, -14), bearingDeg: 65, speedKmh: 34 * k, minutes: 60 }], meta: meta('Zugrichtung') },
    stations: { type: 'points', data: collection([['A', 14, 11, '4,6 °C · Böe 48 km/h'], ['B', -17, -9, '3,1 °C · Böe 71 km/h'], ['C', 21, -15, '5,2 °C']].map(([n, e, s, text]) => point(at(e, s), { id: `lab-s${n}`, name: `Messstelle ${n}`, condition: 'station', text }))), meta: meta('Messstellen') },
    gauges: { type: 'gauges', data: collection([[-6, -17, 512, 'rising'], [9, 19, 288, 'steady']].map(([e, n, level, trend], i) => point(at(e, n), { id: `lab-g${i}`, name: `Pegel ${i + 1}`, level, unit: 'cm', datum: 'erfunden', trend, time: iso(-8) }))), meta: meta('Pegel') },
    lightning: { type: 'lightning', data: collection(Array.from({ length: 42 }, (_, i) => { const [e, n] = [[-22, 8], [30, 22], [-13, 1]][i % 3], a = rnd() * 6.28, r = rnd() * 9; return { ...point(at(e + Math.cos(a) * r, n + Math.sin(a) * r), { id: `lab-b${i}`, time: iso(-rnd() * 50), simulated: true }), id: `lab-b${i}` }; })), meta: meta('Blitze'), options: { now, mode: 'cluster' } },
  };
}

/** Dieselbe Lage in der Form, in der eine Wetterstation ihre Karte beschreibt: für den Vergleich beider Kartenengines. */
export function stationState(c, { now = Date.now(), radius = 30 } = {}) {
  const iso = (min) => new Date(now + min * 60000).toISOString(), at = (e, n) => { const [longitude, latitude] = offset(c, e, n); return { longitude, latitude, distance_km: Math.round(Math.hypot(e, n) * 10) / 10 }; }, s = labScene(c, { now });
  return {
    lat: c[1], lon: c[0], radius, simulated: true, lightning: { present: true, km: 17, azimuth: 295, at: iso(-3), provider: 'simulation' },
    motion: { status: 'available', motion: { status: 'ok', speed_km_h: 24, from_deg: 245 }, track: { status: 'ok', nearest_wet_km: 14 } },
    stations: [['A', 14, 11, 4.6, 48, 0.2], ['B', -17, -9, 3.1, 71, 0], ['C', 21, -15, 5.2, 39, 0]].map(([n, e, k, t, g, p]) => ({ station_id: n, name: `Messstelle ${n}`, ...at(e, k), temperature_c: t, wind_gust_kmh: g, precipitation_10min_mm: p, observed_at: iso(-8) })),
    gauges: [{ station_id: '1', name: 'Pegel 1', water: 'Pegel', ...at(-6, -17), water_level_cm: 512, reference: 'erfunden', measured_at: iso(-8), trend: 'steigend', state_mnw_mhw: 'normal' }],
    warnings: s.warnings.data.features.map((f) => ({ id: f.properties.id, level: f.properties.level, event: f.properties.headline, headline: f.properties.headline, from: f.properties.onset, until: f.properties.expires, sent: iso(-45), period: 'active', geometry: f.geometry })),
  };
}
