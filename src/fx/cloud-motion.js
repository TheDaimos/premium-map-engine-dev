// Ruhige Binnenbewegung der Wolken: ein grobes Verformungsfeld aus festen „Loben“, deren Größe langsam atmet.
// ILLUSTRATIV: Ort, Fläche und Werte der gelieferten Daten bleiben unverändert; es wandert keine Wolke und es entsteht kein Wetter.
// Alles folgt allein aus Kennung und Bewegungszeit – gleiche Zeit ergibt dasselbe Bild, auch rückwärts oder nach einem Neuaufbau.
import { rng } from './cloud-volume.js';

/** amount = Weite, speed = Tempo, rate = angestrebte Bilder je Sekunde. Gestaltungswerte, keine meteorologischen Größen. */
export const MOTION_PROFILES = Object.freeze({
  static: Object.freeze({ label: 'Aus', amount: 0, speed: 0, rate: 0 }),
  calm: Object.freeze({ label: 'Sanft', amount: 1, speed: 1, rate: 8 }),
  lively: Object.freeze({ label: 'Lebendig', amount: 1.6, speed: 1.7, rate: 12 }),
});
export const WARP = Object.freeze([28, 28, 16]);
export const WARP_LIMIT = 0.075; // größte Verschiebung in Gebietsradien
const TAU = Math.PI * 2, [NX, NY, NZ] = WARP;
// Große Loben 34–118 s, kleine 12–44 s; je zwei nicht teilbare Perioden, damit nie ein gemeinsamer Takt entsteht.
const GROUPS = [{ n: 11, r: [0.26, 0.46], t: [34, 118], push: 0.135, grow: 0.038 }, { n: 26, r: [0.12, 0.22], t: [12, 44], push: 0.080, grow: 0.026 }];

/** Vorbereitete Loben einer Wolke: Wirkung je Zelle steht fest, zeitlich ändern sich nur wenige Zahlen. */
export function createMotion(seed, box) {
  const rand = rng(seed ^ 0x5bd1e995), lobes = [], size = [box.x1 - box.x0, box.y1 - box.y0, box.z1];
  for (const g of GROUPS) for (let i = 0; i < g.n; i++) {
    const r = g.r[0] + (g.r[1] - g.r[0]) * rand(), c = [box.x0 + size[0] * (0.12 + 0.76 * rand()), box.y0 + size[1] * (0.12 + 0.76 * rand()), size[2] * (0.25 + 0.7 * rand())];
    const at = [], w = [], lo = [0, 0, 0], hi = [NX, NY, NZ].map((n, a) => { const o = a === 0 ? box.x0 : a === 1 ? box.y0 : 0; lo[a] = Math.max(0, Math.floor(((c[a] - r - o) / size[a]) * n)); return Math.min(n - 1, Math.ceil(((c[a] + r - o) / size[a]) * n)); });
    for (let z = lo[2]; z <= hi[2]; z++) for (let y = lo[1]; y <= hi[1]; y++) for (let x = lo[0]; x <= hi[0]; x++) {
      const d = [box.x0 + ((x + 0.5) / NX) * size[0] - c[0], box.y0 + ((y + 0.5) / NY) * size[1] - c[1], ((z + 0.5) / NZ) * size[2] - c[2]], q = 1 - (d[0] ** 2 + d[1] ** 2 + d[2] ** 2) / (r * r);
      if (q <= 0) continue;
      // Basis und Rand des Kastens bleiben in Ruhe: Die Stützgeometrie der Wolke wandert nicht.
      const rest = Math.min(1, (z + 0.5) / (NZ * 0.3)), k = q * q * rest;
      at.push(((z * NY + y) * NX + x) * 4); w.push((d[0] / r) * k * g.push * r * 2.2, (d[1] / r) * k * g.push * r * 2.2, (d[2] / r + 0.35) * k * g.push * r * 2.2, k * g.grow);
    }
    const span = g.t[1] - g.t[0];
    lobes.push({ at: Uint32Array.from(at), w: Float32Array.from(w), f1: TAU / (g.t[0] + span * rand()), f2: TAU / (g.t[0] + span * rand() * 0.618), p1: rand() * TAU, p2: rand() * TAU });
  }
  const field = new Float32Array(NX * NY * NZ * 4);
  return {
    /** Verformung zur Bewegungszeit t (Sekunden): xyz = Verschiebung, w = Zu- oder Abnahme der Oberfläche. */
    at(t, amount = 1) {
      field.fill(0);
      if (!(amount > 0)) return field;
      for (const l of lobes) {
        const g = (0.62 * Math.sin(l.f1 * t + l.p1) + 0.38 * Math.sin(l.f2 * t + l.p2)) * amount;
        for (let i = 0; i < l.at.length; i++) { const a = l.at[i], j = i * 4; field[a] += l.w[j] * g; field[a + 1] += l.w[j + 1] * g; field[a + 2] += l.w[j + 2] * g; field[a + 3] += l.w[j + 3] * g; }
      }
      for (let i = 0; i < field.length; i++) field[i] = Math.min(WARP_LIMIT, Math.max(-WARP_LIMIT, field[i]));
      return field;
    },
  };
}

/** Versatz des Feinrauschens (Kachelkoordinaten, 0..1): Details steigen langsam auf, jede Stufe in eigenem Tempo. */
export function driftAt(t, amount = 1) {
  const wrap = (v) => v - Math.floor(v), k = amount > 0 ? 1 : 0;
  return [wrap(t * 0.0009 * k), wrap(t * 0.0042 * k), wrap(t * 0.0125 * k), wrap(t * 0.0022 * k)]; // mittel quer, mittel hoch, fein hoch, Schirm auswärts
}

/** Bewegungszeit für Wiedergabe: folgt allein der betrachteten Zeit (0,4 s je Minute), damit jeder Zeitpunkt sein festes Bild hat. */
export const motionTimeAt = (time) => (new Date(time).getTime() / 60000 % 1e7) * 0.4;

/** Kurze Prüfzahl des Bewegungszustands für Vergleiche nach Suchlauf, Stilwechsel und Wiederherstellung. */
export function motionHash(field) { let h = 2166136261; for (let i = 0; i < field.length; i++) h = Math.imul(h ^ Math.round(field[i] * 1e6), 16777619); return (h >>> 0).toString(16); }
