// Gemeinsames Licht der Szene. GESTALTUNG ohne Einfluss auf Fachfarben; die Sonne gilt für die BETRACHTETE Zeit und kommt von der Anwendung.
const RAD = Math.PI / 180;
const LIGHT = (label, altitude, azimuth, sun, sky, ground, bounce, haze, top, low, glow, veil) => Object.freeze({ label, altitude, azimuth, sun, sky, ground, bounce, haze, top, low, glow, veil });
export const LIGHT_PROFILES = Object.freeze({
  day: LIGHT('Tag', 40, 248, [1.95, 1.82, 1.62], [0.23, 0.32, 0.48], 1, [0.16, 0.17, 0.17], [0.62, 0.72, 0.84], [0.17, 0.39, 0.66], [0.66, 0.78, 0.88], [0.10, 0.09, 0.06], 0),
  golden: LIGHT('Goldenes Licht', 23, 268, [3.05, 1.88, 0.90], [0.20, 0.28, 0.46], 0.95, [0.13, 0.11, 0.10], [0.40, 0.42, 0.50], [0.045, 0.125, 0.30], [0.50, 0.49, 0.54], [0.86, 0.44, 0.10], 0.04),
  dusk: LIGHT('Dämmerung', 12, 284, [2.65, 1.35, 0.70], [0.19, 0.20, 0.36], 0.75, [0.10, 0.07, 0.09], [0.30, 0.25, 0.36], [0.04, 0.07, 0.20], [0.27, 0.25, 0.37], [0.92, 0.34, 0.08], 0.20),
  night: LIGHT('Nacht', 40, 150, [0.17, 0.215, 0.33], [0.046, 0.062, 0.108], 0.5, [0.018, 0.022, 0.036], [0.04, 0.06, 0.11], [0.010, 0.017, 0.045], [0.050, 0.085, 0.155], [0.02, 0.03, 0.05], 0.42),
  storm: LIGHT('Gewitter', 33, 250, [1.42, 1.32, 1.20], [0.19, 0.24, 0.33], 0.95, [0.07, 0.08, 0.10], [0.34, 0.40, 0.48], [0.10, 0.14, 0.19], [0.38, 0.43, 0.49], [0.08, 0.07, 0.04], 0.12),
  overcast: LIGHT('Bedeckt', 64, 200, [0.85, 0.88, 0.92], [0.56, 0.61, 0.68], 0.7, [0.17, 0.18, 0.19], [0.62, 0.67, 0.72], [0.48, 0.54, 0.60], [0.70, 0.74, 0.78], [0.03, 0.03, 0.03], 0),
});
const vector = (altitude, azimuth) => [Math.sin(azimuth * RAD) * Math.cos(altitude * RAD), -Math.cos(azimuth * RAD) * Math.cos(altitude * RAD), Math.sin(altitude * RAD)];
const blend = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : typeof a === 'number' ? a + (b - a) * t : t < 0.5 ? a : b);
const STOPS = [[-9, 'night'], [0, 'dusk'], [15, 'golden'], [34, 'day']];

export function resolveLight(profile = 'day', sun = null, moonBody = null) {
  const known = sun && Number.isFinite(sun.altitudeDeg) && Number.isFinite(sun.azimuthDeg), own = LIGHT_PROFILES[profile] ?? LIGHT_PROFILES.day;
  if (!known) return { ...own, exposure: 1, source: 'style', dir: vector(Math.max(12, own.altitude), own.azimuth) }; // sehr flaches Licht gäbe endlose Schatten
  const h = sun.altitudeDeg;
  if (profile === 'storm' || profile === 'overcast') return { ...own, exposure: Math.min(1, Math.max(0.25, 0.4 + h / 25)), source: 'caller', altitude: h, azimuth: sun.azimuthDeg, dir: vector(Math.max(12, h), sun.azimuthDeg) };
  let i = 0; while (i < STOPS.length - 2 && h > STOPS[i + 1][0]) i++;
  const [h0, a] = STOPS[i], [h1, b] = STOPS[i + 1], t = Math.min(1, Math.max(0, (h - h0) / (h1 - h0))), p = {};
  for (const k of Object.keys(own)) p[k] = blend(LIGHT_PROFILES[a][k], LIGHT_PROFILES[b][k], t);
  // Nach Sonnenuntergang verlischt erst das Sonnenlicht, dann kommt das Mondlicht. Beides zugleich ergäbe aus zwei Gegenrichtungen eine Lampe von oben.
  const ramp = (from, to) => { const x = Math.min(1, Math.max(0, (-h - from) / (to - from))); return x * x * (3 - 2 * x); }, direct = 1 - ramp(-3, 5), moonlit = ramp(5, 9), night = h < -5;
  if (h < 3) p.sun = night ? LIGHT_PROFILES.night.sun.map((v) => v * moonlit) : (h < 0 ? LIGHT_PROFILES.dusk.sun : p.sun).map((v) => v * direct);
  const lamp = moonBody?.altitudeDeg > 5 ? { altitude: Math.min(50, Math.max(20, moonBody.altitudeDeg)), azimuth: moonBody.azimuthDeg } : LIGHT_PROFILES.night;
  return { ...p, exposure: 1, source: 'caller', altitude: h, azimuth: sun.azimuthDeg, west: vector(Math.max(0, h), sun.azimuthDeg), dir: night ? vector(lamp.altitude, lamp.azimuth) : vector(Math.max(12, h), sun.azimuthDeg) };
}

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

/**
 * Was am Himmel zu sehen ist. Richtung echt; Höhe über dem Horizont gestaucht und Scheiben vergrößert (GESTALTUNG), sonst stünden sie über dem Bildrand.
 * Ohne gelieferten Stand gilt der Lichtstil; bei „Gewitter“ und „Bedeckt“ bleibt der Himmel zu.
 */
export const shownAltitude = (h) => (h <= 0 ? h * 1.1 : 10.5 * (Math.min(90, h) / 90) ** 0.55);
export function skyBodies(profile, sun = null, moon = null) {
  if (profile === 'storm' || profile === 'overcast') return { sun: null, moon: null };
  const ok = (b) => !!b && Number.isFinite(b.altitudeDeg) && Number.isFinite(b.azimuthDeg), own = LIGHT_PROFILES[profile] ?? LIGHT_PROFILES.day, styled = { altitudeDeg: own.altitude, azimuthDeg: own.azimuth };
  const S = ok(sun) ? sun : ok(moon) || profile === 'night' ? null : styled, M = ok(moon) ? moon : !ok(sun) && profile === 'night' ? { ...styled, illuminated: null } : null;
  const place = (b) => ({ altitudeDeg: b.altitudeDeg, azimuthDeg: b.azimuthDeg, dir: vector(shownAltitude(b.altitudeDeg), b.azimuthDeg), source: b === styled || b.illuminated === null ? 'style' : 'caller' });
  let lit = null;
  if (M) { // Sonnenrichtung in der Mondscheibe: rechts, oben, zum Betrachter
    const m = vector(M.altitudeDeg, M.azimuthDeg), n = Math.hypot(m[0], m[1]) || 1, right = [-m[1] / n, m[0] / n, 0], up = [-m[2] * m[0] / n, -m[2] * m[1] / n, n], dot = (a, b) => a.reduce((q, v, i) => q + v * b[i], 0);
    const s = ok(sun) ? vector(sun.altitudeDeg, sun.azimuthDeg) : null; lit = s ? [dot(s, right), dot(s, up), -dot(s, m)] : [0.72, 0.18, 0.67];
  }
  return { sun: S && S.altitudeDeg > -1.2 ? place(S) : null, moon: M && M.altitudeDeg > -0.8 ? { ...place(M), illuminated: M.illuminated ?? null, lit, tilt: M.tilt ?? 0, eclipse: M.eclipse ?? null } : null };
}

export const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
export const hexOf = (c) => `#${c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`;
export function skyColors(theme, light) {
  const own = light.label === 'Tag' && (theme.dark || light.source === 'style');
  return { top: own ? rgbOf(theme.sky[0]) : light.top, low: own ? rgbOf(theme.sky[1]) : light.low, glow: own && theme.dark ? [0, 0, 0] : light.glow };
}
