// BERECHNUNG: Stand von Sonne und Mond samt Phase und Finsternis. Eingaben sind nur Zeit und Ort der Anwendung.
const RAD = Math.PI / 180;
const days = (time) => { const d = new Date(time).getTime() / 864e5 - 10957.5; if (!Number.isFinite(d)) throw new TypeError('Zeit ungültig'); return d; };
/** Ekliptik (Bogenmaß) → Höhe und Richtung am Ort. */
function horizontal(d, L, B, [lon, lat]) {
  const e = (23.439 - 3.6e-7 * d) * RAD, dec = Math.asin(Math.sin(B) * Math.cos(e) + Math.cos(B) * Math.sin(e) * Math.sin(L)), ra = Math.atan2(Math.sin(L) * Math.cos(e) - Math.tan(B) * Math.sin(e), Math.cos(L));
  const hour = ((18.697374558 + 24.06570982441908 * d) * 15 + lon) * RAD - ra, f = lat * RAD;
  const alt = Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(hour)), az = Math.atan2(-Math.sin(hour), Math.tan(dec) * Math.cos(f) - Math.sin(f) * Math.cos(hour));
  return { altitudeDeg: alt / RAD, azimuthDeg: ((az / RAD) % 360 + 360) % 360 };
}
const sunLongitude = (d) => { const g = (357.529 + 0.98560028 * d) * RAD; return (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD; };

/** Sonnenstand (Näherung, rund 0,1°). */
export function sunAt(time, at) { const d = days(time); return horizontal(d, sunLongitude(d), 0, at); }

// Mond nach Meeus, Kapitel 47, die größten Glieder: [D, M, M', F, Millionstel Grad]; Fehler rund 0,02°.
const MOON_LON = [[0, 0, 1, 0, 6288774], [2, 0, -1, 0, 1274027], [2, 0, 0, 0, 658314], [0, 0, 2, 0, 213618], [0, 1, 0, 0, -185116], [0, 0, 0, 2, -114332], [2, 0, -2, 0, 58793], [2, -1, -1, 0, 57066], [2, 0, 1, 0, 53322], [2, -1, 0, 0, 45758], [0, 1, -1, 0, -40923], [1, 0, 0, 0, -34720], [0, 1, 1, 0, -30383], [2, 0, 0, -2, 15327], [0, 0, 1, 2, -12528], [0, 0, 1, -2, 10980], [4, 0, -1, 0, 10675], [0, 0, 3, 0, 10034], [4, 0, -2, 0, 8548], [2, 1, -1, 0, -7888], [2, 1, 0, 0, -6766], [1, 0, -1, 0, -5163], [1, 1, 0, 0, 4987], [2, -1, 1, 0, 4036]];
const MOON_LAT = [[0, 0, 0, 1, 5128122], [0, 0, 1, 1, 280602], [0, 0, 1, -1, 277693], [2, 0, 0, -1, 173237], [2, 0, -1, 1, 55413], [2, 0, -1, -1, 46271], [2, 0, 0, 1, 32573], [0, 0, 2, 1, 17198], [2, 0, 1, -1, 9266], [0, 0, 2, -1, 8822], [2, -1, 0, -1, 8216], [2, 0, -2, -1, 4324], [2, 0, 1, 1, 4200], [2, 1, 0, -1, -3359]];
const MOON_FAR = [[0, 0, 1, 0, -20905.355], [2, 0, -1, 0, -3699.111], [2, 0, 0, 0, -2955.968], [0, 0, 2, 0, -569.925]];
function moonOrbit(d) {
  const T = (d + 0.0008) / 36525, D = 297.8501921 + 445267.1114034 * T, M = 357.5291092 + 35999.0502909 * T, A = 134.9633964 + 477198.8675055 * T, F = 93.272095 + 483202.0175233 * T; // Erdzeit läuft rund 70 s vor
  const sum = (list, f) => list.reduce((q, [a, b, c, e, k]) => q + k * f((a * D + b * M + c * A + e * F) * RAD), 0);
  return { L: (218.3164477 + 481267.88123421 * T + sum(MOON_LON, Math.sin) / 1e6) * RAD, B: (sum(MOON_LAT, Math.sin) / 1e6) * RAD, km: 385000.56 + sum(MOON_FAR, Math.cos) };
}

/** Mondstand am Ort und beleuchteter Anteil 0…1. eclipse: Lage des Erdschattens in Mondhalbmessern oder null; magnitude ab 1 = total (Blutmond). */
export function moonAt(time, at) {
  const d = days(time), { L, B, km } = moonOrbit(d), S = sunLongitude(d), p = horizontal(d, L, B, at), par = Math.asin(6378.14 / km) / RAD, size = 0.2725 * par;
  const gap = Math.acos(Math.min(1, -Math.cos(B) * Math.cos(L - S))) / RAD, umbra = 1.02 * (par + 0.0024 - 0.2666), magnitude = (umbra + size - gap) / (2 * size);
  let eclipse = null;
  if (magnitude > 0) { // Schattenmitte im Himmelsbild des Orts: rechts und oben vom Mond aus
    const anti = horizontal(d, S + Math.PI, 0, at), x = ((anti.azimuthDeg - p.azimuthDeg + 540) % 360) - 180;
    eclipse = { magnitude, radius: umbra / size, x: (x * Math.cos(p.altitudeDeg * RAD)) / size, y: (anti.altitudeDeg - p.altitudeDeg) / size };
  }
  // Neigung der Mondscheibe gegen die Senkrechte
  const e = (23.439 - 3.6e-7 * d) * RAD, dec = Math.asin(Math.sin(B) * Math.cos(e) + Math.cos(B) * Math.sin(e) * Math.sin(L)), f = at[1] * RAD, z = p.azimuthDeg * RAD, turn = Math.atan2(Math.sin(z) * Math.cos(f), (Math.sin(f) - Math.sin(p.altitudeDeg * RAD) * Math.sin(dec)) / Math.max(1e-6, Math.cos(p.altitudeDeg * RAD)));
  p.altitudeDeg -= par * Math.cos(p.altitudeDeg * RAD); // der Mond ist nah: vom Erdboden aus steht er etwas tiefer
  return { ...p, illuminated: (1 - Math.cos(B) * Math.cos(L - S)) / 2, tilt: turn, eclipse };
}
