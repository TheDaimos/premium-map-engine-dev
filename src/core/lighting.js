// Gemeinsames Licht der Szene. GESTALTUNG ohne Einfluss auf Fachfarben; die Sonne gilt für die BETRACHTETE Zeit und kommt von der Anwendung.
const RAD = Math.PI / 180;
export { moonAt, sunAt } from '../celestial/ephemeris.js';
const LIGHT = (label, altitude, azimuth, sun, sky, ground, bounce, haze, top, low, glow, veil) => Object.freeze({ label, altitude, azimuth, sun, sky, ground, bounce, haze, top, low, glow, veil });
export const LIGHT_PROFILES = Object.freeze({
  day: LIGHT('Tag', 40, 248, [1.95, 1.82, 1.62], [0.23, 0.32, 0.48], 1, [0.16, 0.17, 0.17], [0.62, 0.72, 0.84], [0.17, 0.39, 0.66], [0.66, 0.78, 0.88], [0.10, 0.09, 0.06], 0),
  golden: LIGHT('Goldenes Licht', 23, 268, [3.05, 1.88, 0.90], [0.20, 0.28, 0.46], 0.95, [0.13, 0.11, 0.10], [0.40, 0.42, 0.50], [0.045, 0.125, 0.30], [0.50, 0.49, 0.54], [0.86, 0.44, 0.10], 0.04),
  dusk: LIGHT('Dämmerung', 12, 284, [2.65, 1.35, 0.70], [0.19, 0.20, 0.36], 0.75, [0.10, 0.07, 0.09], [0.30, 0.25, 0.36], [0.04, 0.07, 0.20], [0.27, 0.25, 0.37], [0.92, 0.34, 0.08], 0.20),
  night: LIGHT('Nacht', 40, 150, [0.17, 0.215, 0.33], [0.046, 0.062, 0.108], 0.5, [0.018, 0.022, 0.036], [0.04, 0.06, 0.11], [0.010, 0.017, 0.045], [0.050, 0.085, 0.155], [0.02, 0.03, 0.05], 0.42),
  storm: LIGHT('Gewitter', 33, 250, [1.42, 1.32, 1.20], [0.19, 0.24, 0.33], 0.95, [0.07, 0.08, 0.10], [0.34, 0.40, 0.48], [0.10, 0.14, 0.19], [0.38, 0.43, 0.49], [0.08, 0.07, 0.04], 0.12),
  overcast: LIGHT('Bedeckt', 64, 200, [0.85, 0.88, 0.92], [0.56, 0.61, 0.68], 0.7, [0.17, 0.18, 0.19], [0.62, 0.67, 0.72], [0.48, 0.54, 0.60], [0.70, 0.74, 0.78], [0.03, 0.03, 0.03], 0),
});
export const vector = (altitude, azimuth) => [Math.sin(azimuth * RAD) * Math.cos(altitude * RAD), -Math.cos(azimuth * RAD) * Math.cos(altitude * RAD), Math.sin(altitude * RAD)];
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

/** Wolken bei Nacht lesbar halten: mehr kühles Licht von oben, Richtung und Tageslicht bleiben. amount 0 ändert nichts, 1 ist die volle Aufhellung. */
export function nightReadable(light, amount = 0) {
  const k = Math.min(1, Math.max(0, Number(amount) || 0)) * Math.min(1, Math.max(0, (light.veil - 0.2) / 0.22));
  if (!k) return light;
  const lift = (c, gain, floor) => c.map((v, i) => v + (Math.max(v * gain, floor[i]) - v) * k);
  return { ...light, sun: lift(light.sun, 2.8, [0.44, 0.56, 0.84]), sky: lift(light.sky, 2.1, [0.095, 0.128, 0.215]), bounce: lift(light.bounce, 1.8, [0.030, 0.038, 0.062]) };
}

export const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
export const hexOf = (c) => `#${c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`;
export function skyColors(theme, light) {
  const own = light.label === 'Tag' && (theme.dark || light.source === 'style');
  return { top: own ? rgbOf(theme.sky[0]) : light.top, low: own ? rgbOf(theme.sky[1]) : light.low, glow: own && theme.dark ? [0, 0, 0] : light.glow };
}
