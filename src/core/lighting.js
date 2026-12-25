// Gemeinsames Licht der Szene: Wolken, Regen, Gelände, Wasser und Himmel lesen denselben Zustand.
// Lichtstimmungen sind GESTALTUNG ohne Einfluss auf Wetterdaten und Fachfarben. Eine echte Sonnenrichtung gibt es nur,
// wenn die Anwendung sie liefert – berechnet für die BETRACHTETE Zeit (Rückblick, Prognose), nicht für die Uhr des Geräts.
const RAD = Math.PI / 180;
const LIGHT = (label, altitude, azimuth, sun, sky, ground, bounce, haze, top, low, glow, veil) => Object.freeze({ label, altitude, azimuth, sun, sky, ground, bounce, haze, top, low, glow, veil });
/** sun/sky/bounce = Leuchtdichten, ground = Bodenschatten, haze = Dunst im Wolkenbild; top/low/glow = Himmel oben, am Horizont, um die Sonne; veil = Abdunklung der Grundkarte. */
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

/**
 * Licht in Kartenachsen (x Ost, y Süd, z oben). profile 'auto' folgt der gelieferten Sonne und bleibt ohne sie beim Tageslicht.
 * sun = { altitudeDeg, azimuthDeg } der Anwendung. source sagt, woher die Richtung stammt.
 */
export function resolveLight(profile = 'day', sun = null) {
  const known = sun && Number.isFinite(sun.altitudeDeg) && Number.isFinite(sun.azimuthDeg), own = LIGHT_PROFILES[profile] ?? LIGHT_PROFILES.day;
  if (!known) return { ...own, exposure: 1, source: 'style', dir: vector(Math.max(12, own.altitude), own.azimuth) }; // sehr flaches Licht gäbe endlose Schatten
  const h = sun.altitudeDeg;
  if (profile === 'storm' || profile === 'overcast') return { ...own, exposure: Math.min(1, Math.max(0.25, 0.4 + h / 25)), source: 'caller', altitude: h, azimuth: sun.azimuthDeg, dir: vector(Math.max(12, h), sun.azimuthDeg) };
  let i = 0; while (i < STOPS.length - 2 && h > STOPS[i + 1][0]) i++;
  const [h0, a] = STOPS[i], [h1, b] = STOPS[i + 1], t = Math.min(1, Math.max(0, (h - h0) / (h1 - h0))), p = {};
  for (const k of Object.keys(own)) p[k] = blend(LIGHT_PROFILES[a][k], LIGHT_PROFILES[b][k], t);
  // Unter dem Horizont geht die Richtung weich in das gestaltete Mondlicht über.
  const moon = Math.min(1, Math.max(0, (-h - 3) / 6)), day = vector(Math.max(12, h), sun.azimuthDeg), night = vector(LIGHT_PROFILES.night.altitude, LIGHT_PROFILES.night.azimuth), d = blend(day, night, moon), n = Math.hypot(...d) || 1;
  return { ...p, exposure: 1, source: 'caller', altitude: h, azimuth: sun.azimuthDeg, dir: d.map((v) => v / n) };
}

/** Sonnenstand für Zeit und Ort (Näherung nach Astronomical Almanac, rund 0,1°). Für Anwendungen, die Licht zur betrachteten Zeit liefern wollen. */
export function sunAt(time, [lon, lat]) {
  const d = new Date(time).getTime() / 864e5 - 10957.5, g = (357.529 + 0.98560028 * d) * RAD, q = 280.459 + 0.98564736 * d, L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, e = (23.439 - 3.6e-7 * d) * RAD;
  if (!Number.isFinite(d)) throw new TypeError('Zeit ungültig');
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L)), hour = ((18.697374558 + 24.06570982441908 * d) * 15 + lon) * RAD - ra, f = lat * RAD;
  const alt = Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(hour)), az = Math.atan2(-Math.sin(hour), Math.tan(dec) * Math.cos(f) - Math.sin(f) * Math.cos(hour));
  return { altitudeDeg: alt / RAD, azimuthDeg: ((az / RAD) % 360 + 360) % 360 };
}

export const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
export const hexOf = (c) => `#${c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`;
/** Himmelsfarben: Dunkle Kartenstile behalten bei Tageslicht ihren eigenen Himmel. */
export function skyColors(theme, light) {
  const own = light.label === 'Tag' && (theme.dark || light.source === 'style');
  return { top: own ? rgbOf(theme.sky[0]) : light.top, low: own ? rgbOf(theme.sky[1]) : light.low, glow: own && theme.dark ? [0, 0, 0] : light.glow };
}
