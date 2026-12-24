// Vertrag für synoptische Karten. PME prüft und zeichnet; Quelle, Modell und Bewertung liegen bei der Anwendung.
// Frame: { product, source, kind: 'analysis'|'forecast', runTime?, validTime, receivedAt?, crs?, quality?, attribution?, coverage?,
//   pressure?: Feld in hPa auf Meereshöhe, temperature?: Feld in °C, wind?: { …Gitter, u, v } in m/s,
//   centers?: [{ id?, type:'H'|'L', lngLat, hPa? }], fronts?: [{ id, type, coordinates, side?:'left'|'right', name? }] }
// Feld: { west, south, east, north, width, height, values (Zeile 0 = Norden, null = keine Daten), unit, level? }; Werte gelten in der Zellmitte.
import { isoOrNull } from '../core/contract.js';

export const FRONT_TYPES = Object.freeze({
  cold: { label: 'Kaltfront', symbols: ['triangle'], color: '#1546d8', night: '#4d9bff' },
  warm: { label: 'Warmfront', symbols: ['semicircle'], color: '#e01b1b', night: '#ff5a4f' },
  occluded: { label: 'Okklusion', symbols: ['triangle', 'semicircle'], color: '#7a1fc0', night: '#b77bff' },
  stationary: { label: 'Stationäre Front', symbols: ['triangle', 'semicircle'], color: '#1546d8', night: '#4d9bff' },
});
const bad = (m) => { throw new TypeError(`Synoptik: ${m}`); };

export function validateField(f, { unit, name, range }) {
  if (!f || ![f.west, f.east, f.south, f.north].every(Number.isFinite)) bad(`${name}: Ausdehnung fehlt`);
  if (!(f.east > f.west) || f.east - f.west > 360 || !(f.north > f.south) || f.north > 90 || f.south < -90) bad(`${name}: Ausdehnung ungültig`);
  if (!(f.width >= 2 && f.height >= 2) || f.values?.length !== f.width * f.height) bad(`${name}: Gitter passt nicht zur Wertezahl`);
  if (f.unit !== unit) bad(`${name} erwartet ${unit}, erhalten: ${f.unit}`);
  for (const v of f.values) if (v !== null && v !== undefined && (!Number.isFinite(v) || v < range[0] || v > range[1])) bad(`${name}: unzulässiger Wert ${v}`);
  return f;
}

export function normalizeFrame(frame) {
  if (!frame || typeof frame !== 'object') bad('Frame fehlt');
  if (frame.crs !== undefined && !/^(EPSG:4326|CRS:?84)$/i.test(frame.crs)) bad(`Koordinatensystem ${frame.crs} wird nicht unterstützt (erwartet EPSG:4326)`);
  if (!['analysis', 'forecast'].includes(frame.kind)) bad('kind muss analysis oder forecast sein');
  const validTime = isoOrNull(frame.validTime), runTime = isoOrNull(frame.runTime);
  if (!validTime) bad('validTime fehlt');
  if (!frame.source) bad('Quelle fehlt');
  if (frame.kind === 'forecast' && !runTime) bad('Prognose ohne Modelllauf (runTime)');
  const p = frame.pressure ?? null;
  if (p) {
    // Stationsdruck hängt von der Höhe ab; Isobaren daraus wären falsch. Punktwerte ergeben kein Feld.
    if (p.level !== 'msl') bad('Druckfeld muss auf Meereshöhe bezogen sein (level: "msl"); Stationsdruck ist unzulässig');
    if (p.type === 'FeatureCollection' || p.points) bad('Isobaren aus Einzelmesspunkten sind unzulässig');
    validateField(p, { unit: 'hPa', name: 'Druckfeld', range: [850, 1100] });
  }
  if (frame.temperature) validateField(frame.temperature, { unit: '°C', name: 'Temperaturfeld', range: [-95, 65] });
  const w = frame.wind ?? null;
  if (w && (w.unit !== 'm/s' || w.u?.length !== w.width * w.height || w.v?.length !== w.u.length || !(w.width >= 2 && w.height >= 2))) bad('Windfeld erwartet u und v in m/s passend zum Gitter');
  const seen = new Set();
  const fronts = (frame.fronts ?? []).map((f) => {
    if (!f.id || seen.has(f.id)) bad(`Front ohne eindeutige ID: ${f.id}`);
    seen.add(f.id);
    if (!FRONT_TYPES[f.type]) bad(`Unbekannter Fronttyp: ${f.type}`);
    if (!Array.isArray(f.coordinates) || f.coordinates.length < 2 || !f.coordinates.every((c) => c.length >= 2 && Number.isFinite(c[0]) && Number.isFinite(c[1]) && Math.abs(c[1]) <= 85)) bad(`Frontverlauf ungültig: ${f.id}`);
    if (f.side !== undefined && f.side !== null && f.side !== 'left' && f.side !== 'right') bad(`Frontseite ungültig: ${f.side}`);
    return { id: String(f.id), type: f.type, side: f.side ?? null, name: f.name ?? null, coordinates: unwrap(f.coordinates) };
  });
  const centers = frame.centers?.map((c, i) => {
    if (c.type !== 'H' && c.type !== 'L') bad(`Druckzentrum: Typ ${c.type}`);
    if (!Number.isFinite(c.lngLat?.[0]) || !Number.isFinite(c.lngLat?.[1])) bad('Druckzentrum ohne Position');
    return { id: String(c.id ?? `zentrum-${i}`), type: c.type, lngLat: c.lngLat, hPa: Number.isFinite(c.hPa) ? c.hPa : null, derived: false };
  }) ?? null;
  return Object.freeze({ product: String(frame.product ?? ''), source: String(frame.source), kind: frame.kind, runTime, validTime, receivedAt: isoOrNull(frame.receivedAt), quality: frame.quality ?? 'ok', attribution: frame.attribution ?? null, coverage: frame.coverage ?? null, pressure: p, temperature: frame.temperature ?? null, wind: w, fronts, centers });
}
/** Linien über die Datumsgrenze zusammenhängend führen (Längen dürfen dafür über ±180 hinauslaufen). */
export function unwrap(line) {
  let last = line[0][0];
  return line.map(([x, y]) => { let lon = x; while (lon - last > 180) lon -= 360; while (last - lon > 180) lon += 360; last = lon; return [lon, y]; });
}
