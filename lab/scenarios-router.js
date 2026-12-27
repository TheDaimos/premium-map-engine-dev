// Prüfszenarien Y01–Y12 der Ausbaustufe 0.9: Antworten im Format des WeatherRouter 1.0.7 laufen durch die Adapter.
// ALLE WERTE SIND ERFUNDEN. Kein Abruf ins Netz: Auch die Radarkacheln malt diese Datei selbst, in den Farben der gelieferten Legende.
import { adapters, createTimeMachine, featureCollection, feature, POINT_KINDS } from '../src/index.js';
import { NOW, sim, smooth, cloudLayer } from './scenarios.js';

const text = await (await fetch(new URL('../fixtures/router/antworten.json', import.meta.url))).text(), ISO = /^\d{4}-\d\d-\d\dT[\d:.]+(Z|\+00:00)$/;
const shift = NOW - Date.parse(JSON.parse(text).jetzt), iso = (t) => new Date(t).toISOString();
/** Aufgezeichnete Antworten, auf die Laborzeit verschoben. */
export const answers = () => JSON.parse(text, (_, v) => (typeof v === 'string' && ISO.test(v) ? iso(Date.parse(v) + shift) : v));
const A = answers(), HOME = { lat: 53.33, lon: 8.48 }, WIDE = { center: [11.6, 53.2], zoom: 5.1 };

// --- Erfundenes Regenfeld, für beide Quellen dasselbe; jede tastet es in ihrer eigenen Auflösung ab
const CELLS = [{ lon: 7.6, lat: 53.1, rx: 1.3, ry: 0.55, peak: 20 }, { lon: 9.4, lat: 53.9, rx: 0.8, ry: 0.45, peak: 9 }, { lon: 14.9, lat: 53.3, rx: 2.0, ry: 0.7, peak: 26 }, { lon: 18.6, lat: 54.6, rx: 1.8, ry: 1.0, peak: 12 }, { lon: 1.8, lat: 52.6, rx: 1.4, ry: 0.8, peak: 15 }, { lon: 12.2, lat: 50.8, rx: 1.6, ry: 0.4, peak: 5 }];
function rate(lon, lat, minutes) {
  const x = lon - 0.75 * (minutes / 60), y = lat - 0.12 * (minutes / 60); let v = 0;
  for (const c of CELLS) { const dx = (x - c.lon) / c.rx + (smooth(x * 2.3, y * 2.9) - 0.5) * 0.9, dy = (y - c.lat) / c.ry + (smooth(x * 2.7 + 9, y * 2.1) - 0.5) * 0.9, d = dx * dx + dy * dy; if (d < 4) v += c.peak * Math.exp(-d * 2.2) * (0.5 + 0.65 * smooth(x * 5.5, y * 7) + 0.35 * smooth(x * 13, y * 17)); }
  return v;
}
// Erfundene Radarreichweiten: außerhalb der Kreise hat die vordere Quelle nicht gemessen.
const SITES = [[7.2, 53.4], [9.7, 53.6], [12.1, 54.1], [8.8, 51.4], [6.6, 51.3], [11.2, 51.9], [13.4, 52.4], [9.8, 49.8], [12.2, 49.6], [7.6, 48.2], [11.4, 48.2]], REACH = 1.45;
const measured = (lon, lat) => SITES.some(([a, b]) => Math.hypot((lon - a) * 0.61, lat - b) < REACH * 0.92);
const MASK = (() => { const [w, s, e, n] = [3, 46, 17, 56], width = 280, height = 320, bits = new Uint8Array(Math.ceil((width * height) / 8)); for (let i = 0; i < width * height; i++) { const x = i % width, y = (i - x) / width; if (!measured(w + ((x + 0.5) / width) * (e - w), n - ((y + 0.5) / height) * (n - s))) bits[i >> 3] |= 1 << (i & 7); } let b = ''; for (const v of bits) b += String.fromCharCode(v); return { width, height, bounds: [w, s, e, n], bits: btoa(b) }; })();

const LEGEND = Object.fromEntries(A.mosaic.layers.map((l) => [l.source_id, l.legend.entries.map((e) => ({ min: e.value || 0.05, rgb: [1, 3, 5].map((i) => parseInt(e.color.slice(i, i + 2), 16)) }))])), lonOf = (v) => v * 360 - 180, latOf = (v) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * v))) * 180) / Math.PI;
/** Ladefunktion wie in einer Anwendung – hier malt sie die Kachel, statt sie abzurufen. fail(source, z, x, y) = Störung. */
export const loader = (fail = () => false) => async (url, { source, z, x, y }) => {
  if (fail(source, z, x, y)) throw new Error('Anbieter antwortet nicht (simuliert)');
  const time = Date.parse(/\d{4}-\d\d-\d\dT[\d:.]+Z/.exec(decodeURIComponent(url))[0]), dwd = source.startsWith('dwd'), cell = dwd ? 0.01 : 0.02, n = 256, img = new ImageData(n, n), entries = LEGEND[source], k = 2 ** z;
  for (let j = 0; j < n; j++) { const lat = (Math.floor(latOf((y + (j + 0.5) / n) / k) / cell) + 0.5) * cell; for (let i = 0; i < n; i++) {
    const lon = (Math.floor(lonOf((x + (i + 0.5) / n) / k) / (cell * 1.6)) + 0.5) * cell * 1.6; if (dwd && !measured(lon, lat)) continue;
    const v = rate(lon, lat, (time - NOW) / 60000), hit = entries.findLast((e) => v >= e.min); if (hit) img.data.set([...hit.rgb, 255], (j * n + i) * 4);
  } }
  return createImageBitmap(img);
};
function mosaicAt(t) {
  const m = structuredClone(A.mosaic), [opera, dwd] = m.layers, mask = { ...dwd.dwd_nodata_mask, ...MASK }, set = (l, at) => { l.times = { ...l.times, valid_at: iso(at), valid_until: iso(at + 36e5) }; };
  set(opera, t - 25 * 60000); set(dwd, t); opera.tile_url = `/api/weather_router/opera_tile/RATE/${iso(t)}/{z}/{x}/{y}.png`; dwd.tile_url += `&time=${iso(t)}`; dwd.dwd_nodata_mask = { ...mask, valid_at: iso(t), reference_at: iso(t) }; m.reference_time = iso(t); // Bildinhalt beider Quellen aus demselben erfundenen Feld
  return m;
}
const from = (r) => { const s = adapters.asSimulation(r), list = s.layers.map((l) => ({ id: l.id, type: l.type, meta: { ...l.meta, title: `${l.meta.title} (simuliert)` }, options: l.options ?? {}, at: () => l.data })); list.rejected = r.rejected ?? []; return list; };
const join = (...lists) => Object.assign(lists.flat(), { rejected: lists.flatMap((l) => l.rejected ?? []) });
const now = NOW, radar = (o = {}) => from(adapters.radarFromRouter(mosaicAt(NOW), { load: loader(), now, ...o }));

/** Verlauf: ein Radarbild je 10 Minuten, dazwischen eine echte Lücke. Prognosen gibt es im Radar nicht. */
const GAP = [-70, -40], history = createTimeMachine({ now: NOW });
history.addSource('radar', { maxAgeMs: 12 * 60000, frames: Array.from({ length: 13 }, (_, i) => -120 + i * 10).filter((m) => m <= GAP[0] || m >= GAP[1]).map((m) => ({ kind: 'observation', validTime: iso(NOW + m * 60000), receivedAt: iso(NOW + m * 60000 + 90000), data: adapters.radarFromRouter(mosaicAt(NOW + m * 60000), { now: NOW + m * 60000 }).layers[0].data })) });
const historyLayers = () => { const [l] = radar(); return [{ ...l, at: (m) => history.at('radar', NOW + m * 60000).frame?.data ?? { sources: [] } }]; };
const historyNote = (m) => ({ gap: 'Zeitlücke: für diesen Zeitpunkt liegt kein Radarbild vor.', missing: 'Keine Radarprognose geliefert: Radar zeigt nur Gemessenes.', ended: 'Das jüngste Radarbild ist für diesen Zeitpunkt zu alt.' })[history.at('radar', NOW + m * 60000).status] ?? null;

// --- Pegel an Weser, Hunte und Elbe: Reihen im Format weather_router.hydrology.v1
const river = (water, id, k, base, forecast) => A.hydrology.filter((r) => forecast || r.product_kind !== 'official_water_level_forecast').map((r) => ({ ...r, station_id: id, water_body: water, value: Math.round((base + (r.value - 430) * k) * 10) / 10 }));
const RIVERS = { WESER: river('WESER', 'erfunden-weser', 1, 430, true), HUNTE: river('HUNTE', 'erfunden-hunte', 0.55, 310, true), ELBE: river('ELBE', 'erfunden-elbe', 0.8, 505, false) };
export const gaugeSeries = (water) => RIVERS[water] && { title: `${water[0]}${water.slice(1).toLowerCase()} · erfundener Pegel (Simulation)`, series: adapters.seriesFromRouter(RIVERS[water]), marks: [{ value: water === 'HUNTE' ? 385 : 600, label: 'Erfundener Richtwert', source: 'Simulation, kein amtlicher Wert' }] };
const emblems = () => featureCollection(Object.keys(POINT_KINDS).flatMap((condition, i) => ['observation', 'forecast'].map((semantics, j) => feature({ type: 'Point', coordinates: [7.75 + (i % 4) * 0.5, 53.62 - Math.floor(i / 4) * 0.36 - j * 0.15] }, { id: `${condition}-${j}`, name: POINT_KINDS[condition].label, condition, semantics, text: j ? 'Prognose' : POINT_KINDS[condition].label }))));
const strikes = () => ({ ...A.lightning, events: Array.from({ length: 60 }, (_, i) => ({ ...A.lightning.events[i % 3], id: `sim-${i}`, observed_at: iso(NOW - i * 110000), latitude: 53.28 + 0.16 * Math.sin(i * 2.4) * Math.sqrt(i / 60), longitude: 8.3 + 0.3 * Math.cos(i * 2.4) * Math.sqrt(i / 60), distance_km: undefined })) });
const warned = (o) => from(adapters.warningsFromRouter(A.warnings, { now, ...o }));
const y = (o) => ({ view: { center: [8.48, 53.33], zoom: 7.4 }, ...o });

export const ROUTER_SCENARIOS = {
  y01: y({ label: 'Y01 · Radar: DWD vor OPERA', text: 'Zwei Quellen, nie vermischt: DWD hat Vorrang. OPERA erscheint nur außerhalb und dort, wo der DWD nachweislich nicht gemessen hat. Tippen zeigt Quelle und Klasse.', view: WIDE, layers: () => radar() }),
  y02: y({ label: 'Y02 · Radarverlauf mit Lücke', text: 'Ein Bild je 10 Minuten. In der Lücke und in der Zukunft bleibt die Karte leer.', view: { center: [9.4, 53.3], zoom: 6.2 }, gap: history.gaps('radar').map((g) => [g.from, g.to].map((t) => (Date.parse(t) - NOW) / 60000))[0], note: historyNote, layers: historyLayers }),
  y03: y({ label: 'Y03 · Amtliche Warnungen', text: 'Vier Meldungen geliefert, zwei gezeichnet: Eine hat keine Fläche, eine keine amtliche Stufe. Beides wird genannt, nichts ersetzt.', view3d: 'hazard', view: { center: [8.5, 53.65], zoom: 7.4 }, layers: () => warned() }),
  y04: y({ fx: { groundUnknown: false }, label: 'Y04 · Blitze aus der Ereignisliste', text: 'Die Quelle nennt nur „Wolke“ oder „Boden oder unbestimmt“. Das ist kein Blitztyp: Es entsteht nur diffuses Leuchten, kein gezeichneter Einschlag.', view3d: 'storm3d', lighting: 'night', mode: 'combined', profile: 'late', radii: { observation: 120, storm: 45, danger: 15 }, view: { center: [8.3, 53.5], zoom: 7.5, pitch: 68 }, layers: () => join([cloudLayer([{ lon: 8.3, lat: 53.32, r: 46, d: 1, style: 'storm', turn: 78 }], 'storm')], from(adapters.lightningFromRouter(strikes(), { now, home: HOME, simulated: true })).map((l) => ({ ...l, options: { ...l.options, now: NOW } }))) }),
  y05: y({ label: 'Y05 · Wind- und Temperaturfeld', text: 'Modellfelder mit fehlendem Knoten im Südwesten: Dort bleibt die Karte leer.', view: { center: [8, 52.6], zoom: 6.3 }, temperature: true, layers: () => join(from(adapters.temperatureFromRouter(A.temperature, { now })), from(adapters.windFromRouter(A.wind, { now }))) }),
  y06: y({ label: 'Y06 · Synoptik in drei Antworten', text: 'Isobaren, Druckzentren und Fronten kommen getrennt und mit eigenem Lauf. Eine Front ohne freigegebene Zugseite bleibt neutral.', view3d: 'synoptic', view: { center: [1, 52], zoom: 3.6 }, layers: () => join(...A.synoptic.map((s) => from(adapters.synopticFromRouter(s, { now })))) }),
  y07: y({ label: 'Y07 · Pegel mit Ganglinie', text: 'Weser, Hunte und Elbe: Pegel antippen. Messung, Gezeitenvorausberechnung und amtliche Prognose sind getrennt; an der Elbe wurde keine Prognose geliefert.', view: { center: [8.95, 52.98], zoom: 7.9 }, series: 'WESER', layers: () => from(adapters.gaugesFromRouter(A.gauges, { now })) }),
  y08: y({ label: 'Y08 · Wetterembleme', text: 'Blitzeis, Glätte, gefrierender Regen, Schnee, Frost, Nebel. Voll = Messung, gestrichelt = Prognose. Punkte bleiben Punkte.', view: { center: [8.5, 53.35], zoom: 8.1 }, layers: () => [{ id: 'points', type: 'points', meta: sim('Wetterembleme (simuliert)'), at: emblems }] }),
  y09: y({ label: 'Y09 · Teilweise verfügbare Daten', text: 'Eine Radarkachel fehlt, Warnungen veraltet, Windfeld abgeschaltet: Jede Einschränkung steht im Bild. Fehlende Daten sind keine Entwarnung.', view: { center: [9.4, 53.0], zoom: 5.9 }, layers: () => { const [opera, dwd] = ['opera', 'dwd']; return join(radar({ load: loader((s, z, tx, ty) => (s.startsWith(dwd) && (tx + ty) % 3 === 0) || (s.startsWith(opera) && (tx + ty) % 6 === 0)) }), from(adapters.warningsFromRouter({ ...A.warnings, source_stale: true, last_success_at: iso(NOW - 5 * 36e5) }, { now })), from(adapters.windFromRouter({ status: 'unavailable', unavailable: { code: 'provider_disabled' } })), from(adapters.stationsFromRouter(A.stations))); } }),
  y10: y({ label: 'Y10 · Wetterstation: alles in einem Aufruf', text: 'Radar, Warnungen, Messstellen, Pegel, Zugrichtung und Blitze über adapters.fromWeatherStation.', view: { center: [8.7, 53.3], zoom: 7.5 }, radii: { observation: 80, storm: 40, danger: 10 }, layers: () => from(adapters.fromWeatherStation({ simulated: true, station: HOME, radiusKm: 80, now, load: loader(), answers: { mosaic: mosaicAt(NOW), warnings: A.warnings, stations: A.stations, gauges: A.gauges, motion: A.motion }, lightning: { now, home: HOME, strikes: strikes().events.slice(0, 25).map((e) => ({ id: e.id, lat: e.latitude, lon: e.longitude, firstSeen: Date.parse(e.observed_at) })) } })) }),
  y11: y({ label: 'Y11 · Niederschlagsverlauf am Ort', text: 'Zugrichtung aus zwei Radarbildern und Fünf-Minuten-Verlauf. Der fehlende Schritt bleibt eine Lücke.', view: { center: [7.9, 53.33], zoom: 7.4 }, series: 'NOWCAST', layers: () => join(radar(), from(adapters.motionFromRouter(A.motion, { home: HOME }))) }),
  y12: y({ label: 'Y12 · Warnungsrückblick', text: 'Abgelaufene Meldung nur auf ausdrücklichen Wunsch, blass und als abgelaufen bezeichnet (südöstlich).', view3d: 'hazard', view: { center: [8.8, 53.5], zoom: 7.4 }, layers: () => warned({ history: true }) }),
};
export const seriesFor = (id) => (id === 'NOWCAST' ? { title: 'Niederschlag am Prüfstandort (Simulation)', series: adapters.seriesFromRouter(A.nowcast) } : gaugeSeries(id));
