// Sternenhimmel für Zeit und Ort: echte Sterne, echte Himmelsrichtung. GESTALTUNG: Höhen gestaucht wie bei Sonne und Mond (shownAltitude),
// Sternbilder als Ganzes verkleinert, damit ihre Form erhalten bleibt. Ohne Präzession, Fehler unter 0,5°.
import { shownAltitude } from '../core/lighting.js';
import { FIGURES, STARS } from './star-data.js';
import { planetsAt } from './planets.js';
import { showerAt } from './meteors.js';

const RAD = Math.PI / 180;
export const FIGURE_SCALE = 0.3; // Verkleinerung der Sternbilder
let table = null;
function catalogue() {
  if (table) return table;
  const s = atob(STARS), bytes = Uint8Array.from(s, (c) => c.charCodeAt(0)), v = new DataView(bytes.buffer), out = [];
  for (let i = 0; i < bytes.length; i += 10) { const at = (k) => v.getInt16(i + k * 2, true); out.push({ ra: at(0) / 180, dec: at(1) / 180, mag: at(2) / 100, bv: at(3) / 100, figure: at(4) }); }
  return (table = out);
}
const direction = (alt, az) => [Math.sin(az * RAD) * Math.cos(alt * RAD), -Math.cos(az * RAD) * Math.cos(alt * RAD), Math.sin(alt * RAD)];
/** Farbe aus dem Farbindex B−V: blau über weiß nach orange, kräftiger als mit bloßem Auge. */
export const starColor = (bv) => { const t = Math.min(1, Math.max(0, (bv + 0.3) / 2)); return t < 0.35 ? [0.66 + t * 0.97, 0.78 + t * 0.6, 1] : [1, 0.99 - (t - 0.35) * 0.62, 1 - (t - 0.35) * 1.1]; };

/** Schwächste sichtbare Größenklasse; null = keine Sterne. Dämmerung und Mondlicht überstrahlen schwache Sterne. */
export function limitingMagnitude(profile, sun = null, moon = null) {
  if (profile === 'storm' || profile === 'overcast') return null;
  const known = Number.isFinite(sun?.altitudeDeg), h = known ? sun.altitudeDeg : { night: -20, dusk: -4 }[profile];
  if (h === undefined || h > -2) return null;
  const steps = [[-18, 6.2], [-12, 5.2], [-6, 2.6], [-2, -0.6]]; let i = 0; while (i < 2 && h > steps[i + 1][0]) i++;
  const [a, m] = steps[i], [b, n] = steps[i + 1], dark = h <= -18 ? 6.2 : m + ((h - a) / (b - a)) * (n - m);
  return dark - (moon?.altitudeDeg > 0 ? 1.5 * (moon.illuminated ?? 0.75) * (1 - 0.85 * Math.min(1, moon.eclipse?.magnitude ?? 0)) * Math.min(1, moon.altitudeDeg / 25) : 0);
}

/** → { stars: Float32Array [Richtung 3, Größe, Farbe 3, Höhe im Bild; negativ = Planet, funkelt nicht], count, lines: Float32Array, names: [{ id, name, azimuthDeg, altitudeDeg, dir }] } */
export function starField(time, [lon, lat]) {
  const d = new Date(time).getTime() / 864e5 - 10957.5; if (!Number.isFinite(d)) throw new TypeError('Zeit ungültig');
  const turn = ((18.697374558 + 24.06570982441908 * d) * 15 + lon) * RAD, sf = Math.sin(lat * RAD), cf = Math.cos(lat * RAD);
  // Ost, Nord, oben
  const real = (ra, dec) => { const H = turn - ra * RAD, cd = Math.cos(dec * RAD), sd = Math.sin(dec * RAD); return [-cd * Math.sin(H), sd * cf - cd * Math.cos(H) * sf, sd * sf + cd * Math.cos(H) * cf]; };
  const angles = (v) => [Math.asin(Math.max(-1, Math.min(1, v[2]))) / RAD, Math.atan2(v[0], v[1]) / RAD];
  const frames = FIGURES.map((f) => {
    const c = real(...f.at), [alt, az] = angles(c), n = Math.hypot(c[0], c[1]) || 1;
    return { alt, az, shown: shownAltitude(alt), c, right: [c[1] / n, -c[0] / n, 0], up: [-c[2] * c[0] / n, -c[2] * c[1] / n, n] };
  });
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  /** Höhe und Richtung im Bild */
  const place = (v, k) => {
    if (k < 0) { const [alt, az] = angles(v); return [shownAltitude(alt), az]; }
    const f = frames[k], x = dot(v, f.right), y = dot(v, f.up), n = Math.hypot(x, y) || 1, a = (Math.acos(Math.max(-1, Math.min(1, dot(v, f.c)))) / RAD) * FIGURE_SCALE, alt = f.shown + (a * y) / n;
    return [alt, f.az + (a * x) / n / Math.cos(alt * RAD)];
  };
  const stars = [], lines = [], names = [];
  for (const s of catalogue()) { const [alt, az] = place(real(s.ra, s.dec), s.figure); if (alt > 0.1) stars.push(...direction(alt, az), s.mag, ...starColor(s.bv), alt); }
  const planets = [];
  for (const p of planetsAt(time)) { // im Bild bleibt der Planet in seinem Sternbild
    const v = real(p.ra, p.dec), near = frames.reduce((q, f, i) => (dot(v, f.c) > dot(v, frames[q].c) ? i : q), 0), [alt, az] = place(v, dot(v, frames[near].c) > 0.94 ? near : -1), [altitudeDeg, azimuthDeg] = angles(v);
    if (alt <= 0.1 || altitudeDeg <= 0) continue;
    stars.push(...direction(alt, az), p.mag, ...starColor(p.bv), -alt); planets.push({ name: p.name, mag: p.mag, altitudeDeg, azimuthDeg: (azimuthDeg + 360) % 360, alt, az });
    names.push({ id: p.name, name: p.name, rank: 0, planet: true, mag: p.mag, alt: Math.max(0.45, alt - 0.35), az, azimuthDeg: (azimuthDeg + 360) % 360, altitudeDeg });
  }
  FIGURES.forEach((f, k) => {
    if (frames[k].shown < 0.6) return;
    let low = 90;
    for (const l of f.lines) { let old = null; for (let i = 0; i < l.length; i += 2) { const p = place(real(l[i], l[i + 1]), k); low = Math.min(low, p[0]); if (old && old[0] > 0.1 && p[0] > 0.1) lines.push(...direction(...old), ...direction(...p)); old = p; } }
    names.push({ id: f.id, name: f.name, rank: f.rank, alt: Math.max(0.45, low - 0.42), az: frames[k].az, azimuthDeg: (frames[k].az + 360) % 360, altitudeDeg: frames[k].alt });
  });
  // Namen, die sich im Bild überdecken würden, entfallen; bekannte Sternbilder zuerst
  const kept = [];
  for (const n of names.sort((a, b) => a.rank - b.rank)) if (kept.every((k) => Math.abs(k.alt - n.alt) > 0.5 || Math.abs(((k.az - n.az + 540) % 360) - 180) > 4.6)) kept.push({ ...n, dir: direction(n.alt, n.az) });
  // Milchstraße: Achsen zum Zentrum, quer dazu und zum Nordpol der Galaxis, als Ost, Nord, oben
  const milky = [real(266.405, -28.936), real(318.004, 48.33), real(192.859, 27.128)].flat(), s = showerAt(time), [ra, ia] = s ? angles(real(s.ra, s.dec)) : [0, 0];
  const shower = s && ra > 0 ? { name: s.name, rate: s.rate * Math.sin(ra * RAD), speed: s.speed, radiant: [shownAltitude(ra), ia] } : null;
  return { milky, shower, planets, stars: new Float32Array(stars), count: stars.length / 8, lines: new Float32Array(lines), names: kept };
}
