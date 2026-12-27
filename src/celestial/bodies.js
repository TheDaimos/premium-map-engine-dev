// Welche Himmelskörper stehen wo im Bild. Stand: Berechnung oder Lichtstil; Höhe und Größe im Bild: Gestaltung.
import { LIGHT_PROFILES, vector } from '../core/lighting.js';

const RAD = Math.PI / 180;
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
