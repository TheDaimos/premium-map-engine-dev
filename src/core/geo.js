// Geodätische Grundrechnungen (Kugelmodell, ausreichend für Darstellungsradien bis ~1000 km).
export const EARTH_RADIUS_KM = 6371.0088;
const RAD = Math.PI / 180;

export function assertLngLat(p, label = 'Koordinate') {
  if (!Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1]) || Math.abs(p[0]) > 180 || Math.abs(p[1]) > 90) {
    throw new TypeError(`${label} muss [lon, lat] sein, erhalten: ${JSON.stringify(p)}`);
  }
  return p;
}

export function destination([lon, lat], km, bearingDeg) {
  const d = km / EARTH_RADIUS_KM, b = bearingDeg * RAD, f1 = lat * RAD, l1 = lon * RAD;
  const f2 = Math.asin(Math.sin(f1) * Math.cos(d) + Math.cos(f1) * Math.sin(d) * Math.cos(b));
  const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(f1), Math.cos(d) - Math.sin(f1) * Math.sin(f2));
  return [((l2 / RAD + 540) % 360) - 180, f2 / RAD];
}

export function distanceKm([lon1, lat1], [lon2, lat2]) {
  const a = Math.sin((lat2 - lat1) * RAD / 2) ** 2 + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin((lon2 - lon1) * RAD / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function circleRing(center, km, steps = 128) {
  const ring = [];
  for (let i = 0; i < steps; i++) ring.push(destination(center, km, (i * 360) / steps));
  ring.push(ring[0]);
  return ring;
}

export function boundsOfRing(ring) {
  let w = 180, s = 90, e = -180, n = -90;
  for (const [x, y] of ring) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
  return [[w, s], [e, n]];
}

export const featureCollection = (features = []) => ({ type: 'FeatureCollection', features });
export const feature = (geometry, properties = {}, id) => (id === undefined ? { type: 'Feature', geometry, properties } : { type: 'Feature', id, geometry, properties });
