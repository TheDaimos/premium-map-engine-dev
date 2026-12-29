// Wolkenkörper: aus Profil und Kennung ein Verbund von Quellkörpern, daraus ein Volumen. Bitgleich wiederholbar, ohne WebGL.
import { noiseVolume, NOISE_SIZE } from './noise3d.js';
export const SDF_RANGE = 0.20; // im Volumen darstellbarer Abstand zur Oberfläche: je größer, desto weiter dürfen Strahlen durch leeren Raum springen

export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function seedOf(id) { let h = 2166136261; for (const c of String(id)) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; }

const TAU = Math.PI * 2;
const puff = (x, y, z, r, sx = 1, sy = 1, sz = 1, soft = 0) => ({ x, y, z, r, sx, sy, sz, soft });

function sprout(out, m, rand, { n = 8, size = 0.5, depth = 1, up = 0.35 } = {}) {
  const lead = rand() * TAU; // Quellseite: eine Seite entwickelt sich stärker, die andere bleibt glatter
  for (let i = 0; i < n; i++) {
    const big = rand(), a = lead + (rand() + rand() - 1) * Math.PI * 1.25, e = Math.min(0.98, -0.25 + 1.2 * rand() + up * 0.35), c = Math.sqrt(Math.max(0, 1 - e * e));
    const r = m.r * size * (0.40 + 0.95 * big * big), k = m.r * (1.02 - 0.40 * size * (0.4 + big * big));
    const p = puff(m.x + Math.cos(a) * c * k * m.sx, m.y + Math.sin(a) * c * k * m.sy, m.z + e * k * m.sz, r, 1, 1, 0.95);
    out.push(p);
    if (depth > 1 && big > 0.3) sprout(out, p, rand, { n: Math.max(3, Math.round(n * 0.55)), size, depth: depth - 1, up });
  }
}
function tower(out, x, y, height, width, rand, { lean = 0, n = 9, depth = 2, base = 0 } = {}) {
  const steps = Math.max(2, Math.round((height - base) / (width * 0.50))), sway = rand() * TAU, twist = 2.6 + 1.6 * rand();
  for (let i = 0; i <= steps; i++) {
    const h = i / steps, r = width * (1.10 - 0.44 * h ** 1.3) * (0.76 + 0.36 * rand()), off = width * (0.20 + 0.14 * (i % 2));
    const m = puff(x + lean * h * h + Math.cos(sway + h * twist + i * 2.1) * off, y + Math.sin(sway + h * twist + i * 2.1) * off, base + r * 0.6 + Math.max(0, height - base - r * 1.45) * h, r, 1, 1, 0.98);
    out.push(m);
    sprout(out, m, rand, { n: Math.round(n * (0.6 + 0.7 * h)), depth, up: 0.2 + 0.5 * h });
  }
}
function deck(out, radius, thick, n, rand, { x = 0, y = 0, sx = 1, sy = 1 } = {}) {
  for (let i = 0; i < n; i++) {
    const a = rand() * TAU, d = Math.sqrt(rand()) * radius, r = thick * (1.0 + 0.9 * rand());
    out.push(puff(x + Math.cos(a) * d * sx, y + Math.sin(a) * d * sy, r * 0.30, r, 1.9, 1.7, 0.42));
  }
}

const BUILD = {
  storm(out, rand, rise) {
    deck(out, 0.74, 0.15, 40, rand, { x: 0.02 });
    tower(out, 0.02, 0.02, rise * 0.96, 0.36, rand, { lean: 0.10, n: 12 });
    tower(out, -0.27, -0.20, rise * 0.74, 0.25, rand, { lean: 0.05, n: 11 });
    tower(out, 0.22, 0.29, rise * 0.60, 0.24, rand, { lean: 0.05, n: 10 });
    tower(out, 0.30, -0.27, rise * 0.50, 0.23, rand, { n: 10 });
    tower(out, -0.34, 0.24, rise * 0.47, 0.22, rand, { n: 9 });
    for (let i = 0; i < 4; i++) tower(out, -0.52 - i * 0.13, -0.16 + (rand() - 0.5) * 0.34, rise * (0.40 - i * 0.075), 0.185 - i * 0.026, rand, { n: 8 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + rand() * 0.9, big = rand() ** 2.2; tower(out, 0.05 + Math.cos(a) * (0.52 + 0.14 * rand()), Math.sin(a) * (0.50 + 0.14 * rand()), rise * (0.10 + 0.24 * big), 0.10 + 0.10 * big, rand, { n: 6 }); }
    const h = rise * 0.92;
    for (let i = 0; i < 16; i++) { const a = rand() * TAU, d = 0.10 + 0.30 * rand(), m = puff(0.10 + Math.cos(a) * d, Math.sin(a) * d, h - rise * 0.10 + rise * 0.10 * d + 0.02 * rand(), 0.19, 1.4, 1.3, 0.56, 0.05); out.push(m); if (i % 2) sprout(out, m, rand, { n: 8, size: 0.42, up: 0.5 }); }
    const crown = puff(0.07, 0.02, rise * 1.0, 0.17, 1.4, 1.25, 0.55); out.push(crown); sprout(out, crown, rand, { n: 14, depth: 2, size: 0.46 });
    for (let i = 0; i < 84; i++) {
      const t = i / 83, a = (rand() - 0.5) * (4.4 - 3.1 * t), d = 0.24 + 1.16 * t ** 0.85, back = Math.cos(a) < 0;
      out.push(puff(0.10 + Math.cos(a) * d * (back ? 0.62 : 1), Math.sin(a) * d * 0.86, h + rise * 0.05 * t + (rand() - 0.5) * 0.015, (0.235 - 0.155 * t) * (0.8 + 0.4 * rand()), 1.8 + 0.9 * t, 1.5, 0.46 - 0.20 * t, Math.min(1, 0.26 + 1.05 * t)));
    }
    for (let i = 0; i < 30; i++) { const a = (rand() - 0.5) * 2.6, d = 0.98 + 0.44 * rand(); out.push(puff(0.10 + Math.cos(a) * d, Math.sin(a) * d * 0.86, h + rise * 0.05, 0.07 + 0.05 * rand(), 2.8, 1.3, 0.36, 1)); }
  },
  cumulus(out, rand, rise) {
    deck(out, 0.44, 0.13, 12, rand);
    tower(out, -0.05, 0.02, rise, 0.29, rand, { n: 12, lean: 0.10 });
    tower(out, 0.32, -0.12, rise * 0.62, 0.23, rand, { n: 10 });
    tower(out, -0.36, 0.06, rise * 0.52, 0.21, rand, { n: 10 });
    tower(out, 0.06, 0.33, rise * 0.40, 0.18, rand, { n: 9 });
    tower(out, 0.03, -0.36, rise * 0.34, 0.17, rand, { n: 8 });
    for (let i = 0; i < 6; i++) { const a = rand() * TAU, d = 0.58 + 0.22 * rand(), big = rand() ** 2; tower(out, Math.cos(a) * d, Math.sin(a) * d, rise * (0.12 + 0.2 * big), 0.07 + 0.07 * big, rand, { n: 6 }); }
  },
  broken(out, rand, rise) { // aufgelockerte Quellwolken mit freien Lücken und deutlich verschiedenen Größen
    const seats = [[0, 0.05, 1.25], [0.62, 0.30, 0.8], [-0.58, 0.38, 1.0], [-0.52, -0.42, 0.62], [0.42, -0.55, 1.05], [0.05, 0.78, 0.5], [0.92, -0.18, 0.5], [-0.98, -0.04, 0.42], [0.2, -0.9, 0.35], [-0.2, -0.75, 0.4]];
    for (const [x, y, k] of seats) {
      const w = 0.135 * k + 0.02, px = x + (rand() - 0.5) * 0.16, py = y + (rand() - 0.5) * 0.16;
      deck(out, w * 1.5, w * 0.62, 5, rand, { x: px, y: py });
      tower(out, px, py, rise * k * 0.86, w, rand, { n: 10 });
      tower(out, px + w * 1.25, py - w * 0.6, rise * k * 0.46, w * 0.72, rand, { n: 7 });
      if (k > 0.7) tower(out, px - w * 1.3, py + w * 0.4, rise * k * 0.36, w * 0.66, rand, { n: 7 });
    }
  },
  showers(out, rand, rise) { // Schauerkomplex: mehrere Kerne auf gemeinsamer dunkler Basis, kein Amboss
    deck(out, 0.78, 0.16, 30, rand);
    for (const [x, y, h, w] of [[0.20, -0.12, 1, 0.29], [-0.36, 0.10, 0.78, 0.25], [0.54, 0.28, 0.55, 0.20], [-0.08, 0.46, 0.50, 0.19], [-0.54, -0.36, 0.42, 0.17], [0.08, -0.56, 0.34, 0.16], [0.70, -0.20, 0.28, 0.13], [-0.74, 0.12, 0.25, 0.12]]) tower(out, x, y, rise * h, w, rand, { n: 11 });
  },
  stratus(out, rand, rise) { // geschlossene, in Bahnen gewellte Schicht
    for (let i = 0; i < 170; i++) {
      const a = rand() * TAU, d = Math.sqrt(rand()) * 1.14, y = Math.sin(a) * d, lane = 0.5 + 0.5 * Math.sin(y * 8.5 + 1.4 * Math.sin(Math.cos(a) * d * 1.6)), r = (0.10 + 0.09 * rand()) * (0.72 + 0.4 * lane);
      out.push(puff(Math.cos(a) * d, y, rise * (0.34 + 0.18 * lane), r, 2.7, 1.25, Math.min(0.9, (rise * 0.40) / r), 0.6 + 0.3 * (1 - lane)));
    }
  },
  stratocumulus(out, rand, rise) {
    const step = 0.25;
    for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) {
      const x = (i + (j & 1) * 0.5) * step + (rand() - 0.5) * 0.13, y = j * step * 0.9 + (rand() - 0.5) * 0.12, d = Math.hypot(x, y);
      if (d > 1.12 || rand() < 0.08 + d * 0.16) continue;
      const m = puff(x, y, rise * 0.40, 0.12 + 0.07 * rand(), 1.3, 1.1, Math.min(0.8, (rise * 0.52) / 0.14)); out.push(m); sprout(out, m, rand, { n: 7, depth: 1, size: 0.42 });
    }
  },
  nimbostratus(out, rand, rise) {
    for (let i = 0; i < 90; i++) { const a = rand() * TAU, d = Math.sqrt(rand()) * 1.02, r = 0.17 + 0.10 * rand(); out.push(puff(Math.cos(a) * d, Math.sin(a) * d, rise * (0.34 + 0.20 * rand()), r, 2.1, 1.45, Math.min(1, (rise * 0.44) / r), 0.55)); }
    for (let i = 0; i < 16; i++) { const a = rand() * TAU, d = Math.sqrt(rand()) * 0.8, m = puff(Math.cos(a) * d, Math.sin(a) * d, rise * 0.62, 0.16 + 0.08 * rand(), 1.5, 1.3, 0.5, 0.2); out.push(m); sprout(out, m, rand, { n: 5, size: 0.4 }); }
  },
  altocumulus(out, rand, rise) {
    const step = 0.142;
    for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) {
      const wave = 0.06 * Math.sin(j * 0.9 + i * 0.25), x = (i + (j & 1) * 0.5) * step + wave + (rand() - 0.5) * 0.06, y = j * step * 0.92 + (rand() - 0.5) * 0.06, d = Math.hypot(x, y), patch = 0.5 + 0.5 * Math.sin(x * 4.1 + 1.3) * Math.cos(y * 3.3 - 0.4);
      if (d > 1.14 || rand() < 0.04 + d * d * 0.30 + 0.35 * (1 - patch)) continue;
      out.push(puff(x, y, rise * 0.5, (0.044 + 0.024 * rand()) * (0.75 + 0.4 * patch), 1.15, 1.3, 0.66, 0.16));
      if (rand() < 0.7) out.push(puff(x + 0.04 * (rand() - 0.5), y + 0.035, rise * 0.60, 0.030 + 0.012 * rand(), 1, 1, 0.8, 0.12));
    }
  },
  veil(out, rand, rise) { // Cirrus: Hakenlinien mit auslaufender Fahne
    for (let s = 0; s < 17; s++) {
      const x0 = -1.0 + rand() * 1.3, y0 = -1.02 + (s / 16) * 2.04 + (rand() - 0.5) * 0.1, len = 0.55 + 0.75 * rand(), bend = 0.10 + 0.22 * rand(), z0 = rise * (0.32 + 0.4 * rand());
      for (let i = 0; i < 16; i++) { const t = i / 15; out.push(puff(x0 + len * t, y0 + bend * t * t * 0.9 + (rand() - 0.5) * 0.02, z0 + rise * 0.24 * (1 - t) * (1 - t), (0.068 - 0.036 * t) * (0.7 + 0.6 * rand()), 2.1, 0.62, 0.72, 1)); }
    }
  },
  front(out, rand, rise) { // Wolkenband quer zur Zugrichtung mit vorgelagerter Walze
    deck(out, 0.5, 0.17, 44, rand, { sx: 0.66, sy: 2.3 });
    for (let i = 0; i < 8; i++) { const y = -1.06 + i * 0.30, k = 0.5 + 0.5 * rand(); tower(out, (rand() - 0.5) * 0.20, y + (rand() - 0.5) * 0.12, rise * (0.42 + 0.54 * k) * (1 - Math.abs(y) * 0.16), 0.17 + 0.09 * k, rand, { lean: 0.08, n: 10 }); }
    for (let i = 0; i < 34; i++) { const y = -1.12 + (i / 33) * 2.24; out.push(puff(-0.38 + 0.05 * Math.sin(y * 5) + (rand() - 0.5) * 0.03, y, rise * 0.13, 0.11 + 0.03 * rand(), 1.1, 1.7, 0.72)); }
    for (let i = 0; i < 44; i++) { const y = -1.0 + rand() * 2.0, t = rand(); out.push(puff(0.20 + t * 0.75, y, rise * (0.62 + 0.06 * t), 0.16 - 0.06 * t, 1.9, 1.5, 0.34, 0.45 + 0.55 * t)); }
  },
};
export const BODY_STYLES = Object.freeze(Object.keys(BUILD));

/* Gewitterformen: eigener Aufbau je Form, Lage, Höhe und Breite der Türme sowie der Amboss aus der Kennung. Der Schirm beginnt immer bei (0,10 | 0), dort laufen seine Fasern zusammen. */
const between = (rand, a, b) => a + (b - a) * rand();
function anvil(out, rand, h, rise, { reach = 1.1, wide = 4.4, back = 0.6, flat = 0.86, n = 80, thick = 1, soft = 0.26 } = {}) {
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), a = (rand() - 0.5) * (wide - wide * 0.68 * t), d = 0.12 + reach * t ** 0.85, r = (0.235 - 0.155 * t) * thick * (0.8 + 0.4 * rand());
    out.push(puff(0.10 + Math.cos(a) * d * (Math.cos(a) < 0 ? back : 1), Math.sin(a) * d * flat, h + rise * 0.05 * t + (rand() - 0.5) * 0.02, r, 1.8 + 0.9 * t, 1.5, 0.46 - 0.20 * t, Math.min(1, soft + 1.05 * t)));
  }
  for (let i = 0; i < 24; i++) { const a = (rand() - 0.5) * wide * 0.6, d = reach * between(rand, 0.86, 1.18); out.push(puff(0.10 + Math.cos(a) * d, Math.sin(a) * d * flat, h + rise * 0.05, 0.07 + 0.05 * rand(), 2.6, 1.3, 0.36, 1)); }
}
function crown(out, rand, h, rise, size = 1) { // Quellung über dem Turm, durchstößt den Schirm
  for (let i = 0; i < 12; i++) { const a = rand() * TAU, d = 0.30 * rand() * size, m = puff(0.08 + Math.cos(a) * d, Math.sin(a) * d, h - rise * 0.07 + 0.02 * rand(), 0.18 * size, 1.4, 1.3, 0.56, 0.05); out.push(m); if (i % 2) sprout(out, m, rand, { n: 7, size: 0.42, up: 0.5 }); }
  const top = puff(0.08, 0, h + rise * 0.05 * size, 0.16 * size, 1.35, 1.25, 0.6); out.push(top); sprout(out, top, rand, { n: 12, depth: 2, size: 0.46 });
}
function fringe(out, rand, rise, n, from = 0.45, to = 0.8) { // niedrige Quellungen am Rand
  for (let i = 0; i < n; i++) { const a = rand() * TAU, d = between(rand, from, to), big = rand() ** 2; tower(out, Math.cos(a) * d, Math.sin(a) * d, rise * (0.08 + 0.24 * big), 0.08 + 0.10 * big, rand, { n: 6 }); }
}
const FORMS = {
  single(out, rand, rise) { // einzelne reife Zelle: schlanker Turm, kleiner Schirm
    const h = rise * between(rand, 0.80, 0.98), side = rand() * TAU;
    deck(out, between(rand, 0.46, 0.60), 0.13, 24, rand);
    tower(out, 0.03, 0, h * 1.02, between(rand, 0.28, 0.36), rand, { lean: between(rand, 0, 0.12), n: 12 });
    for (let i = 0; i < 3; i++) { const a = side + i * between(rand, 0.7, 1.5), d = between(rand, 0.28, 0.44); tower(out, Math.cos(a) * d, Math.sin(a) * d, rise * between(rand, 0.24, 0.62), between(rand, 0.15, 0.23), rand, { n: 9 }); }
    fringe(out, rand, rise, 4, 0.40, 0.66); crown(out, rand, h, rise, 0.9);
    anvil(out, rand, h, rise, { reach: between(rand, 0.55, 0.95), wide: between(rand, 4.2, 5.8), back: between(rand, 0.55, 0.95), n: 60 });
  },
  growing(out, rand, rise) { // wachsende Zelle: Blumenkohl ohne Schirm
    const n = 3 + Math.floor(rand() * 3), turn = rand() * TAU;
    deck(out, 0.55, 0.13, 20, rand);
    for (let i = 0; i < n; i++) { const a = turn + (i / n) * TAU + rand() * 0.7, d = i ? between(rand, 0.24, 0.50) : 0.06; tower(out, Math.cos(a) * d, Math.sin(a) * d, rise * (i ? between(rand, 0.30, 0.74) : between(rand, 0.74, 0.95)), i ? between(rand, 0.17, 0.27) : 0.31, rand, { lean: between(rand, 0, 0.10), n: 12 }); }
    fringe(out, rand, rise, 7);
  },
  multi(out, rand, rise) { // Mehrfachzelle: Türme in verschiedenem Alter, der älteste trägt den Schirm
    const h = rise * between(rand, 0.84, 0.96), way = (rand() < 0.5 ? -1 : 1) * between(rand, 0.55, 1.1), count = 3 + Math.floor(rand() * 2);
    deck(out, 0.70, 0.15, 36, rand, { sx: 1.05, sy: 0.9 });
    tower(out, 0.06, 0, h * 1.02, 0.32, rand, { lean: 0.08, n: 12 });
    for (let i = 1; i <= count; i++) { const d = i * 0.27, a = Math.PI + way * (0.4 + i * 0.22), k = 1 - i * between(rand, 0.17, 0.21), x = Math.cos(a) * d, y = Math.sin(a) * d; tower(out, x, y, rise * Math.max(0.2, k * 0.92), Math.max(0.13, 0.28 - i * 0.03), rand, { n: 11 }); if (i === 1) { const cap = puff(x + 0.05, y, rise * k * 0.90, 0.17, 1.9, 1.6, 0.42, 0.22); out.push(cap); sprout(out, cap, rand, { n: 8, size: 0.4 }); } }
    fringe(out, rand, rise, 6, 0.5, 0.86); crown(out, rand, h, rise);
    anvil(out, rand, h, rise, { reach: between(rand, 0.80, 1.10), wide: 4.0, back: 0.45, flat: between(rand, 0.65, 0.95), n: 72 });
  },
  super(out, rand, rise) { // Superzelle: ein mächtiger Aufwind, weiter runder Schirm, treppenförmige Flanke
    const h = rise * between(rand, 0.90, 1.0), flank = between(rand, 1.9, 4.4);
    deck(out, 0.62, 0.17, 34, rand);
    tower(out, 0.05, 0, h, 0.45, rand, { lean: between(rand, 0.04, 0.14), n: 13 });
    tower(out, -0.10, 0.16 * (rand() < 0.5 ? -1 : 1), rise * 0.72, 0.32, rand, { n: 12 });
    for (let i = 0; i < 5; i++) { const d = 0.50 + i * 0.16; tower(out, Math.cos(flank) * d, Math.sin(flank) * d, rise * Math.max(0.10, 0.56 - i * 0.105), 0.22 - i * 0.028, rand, { n: 9 }); }
    fringe(out, rand, rise, 4, 0.5, 0.7); crown(out, rand, h, rise, 1.35);
    anvil(out, rand, h, rise, { reach: between(rand, 1.10, 1.32), wide: 6.2, back: between(rand, 0.75, 0.95), flat: 0.95, n: 104, thick: 1.12 });
  },
  line(out, rand, rise) { // Gewitterlinie: Türme nebeneinander, Schirm zieht nach hinten
    const n = 6 + Math.floor(rand() * 2), bow = between(rand, 0.10, 0.34), lead = Math.floor(n / 2) + (rand() < 0.5 ? 0 : -1);
    deck(out, 0.50, 0.15, 44, rand, { sx: 0.72, sy: 2.2 });
    for (let i = 0; i < n; i++) { const y = -1.06 + (i / (n - 1)) * 2.12, x = -bow * y * y + 0.08 + (rand() - 0.5) * 0.12, k = i === lead ? 1 : between(rand, 0.52, 0.88) * (1 - Math.abs(y) * 0.22); tower(out, x, y, rise * 0.92 * k, 0.20 + 0.10 * k, rand, { lean: 0.07, n: 10 }); if (k > 0.66) for (let j = 0; j < 12; j++) { const t = j / 11; out.push(puff(x + 0.06 + t * between(rand, 0.55, 0.95), y + (rand() - 0.5) * (0.22 + 0.4 * t), rise * (0.86 * k + 0.05 * t), (0.17 - 0.08 * t) * (0.85 + 0.3 * rand()), 1.9, 1.6, 0.42 - 0.12 * t, Math.min(1, 0.25 + 0.95 * t))); } }
    for (let i = 0; i < 26; i++) { const y = -1.1 + (i / 25) * 2.2; out.push(puff(-bow * y * y - 0.26 + (rand() - 0.5) * 0.05, y, rise * 0.11, 0.10 + 0.04 * rand(), 1.1, 1.6, 0.74)); }
  },
  decaying(out, rand, rise) { // zerfallende Zelle: Fuß löst sich auf, Schirm bleibt
    const h = rise * between(rand, 0.70, 0.84);
    deck(out, 0.42, 0.10, 12, rand, { x: between(rand, -0.2, 0.1) });
    tower(out, 0.06, 0, h, 0.21, rand, { lean: 0.10, n: 9, base: rise * 0.10 });
    tower(out, between(rand, -0.34, -0.18), between(rand, -0.3, 0.3), rise * 0.34, 0.17, rand, { n: 8 }); fringe(out, rand, rise, 6, 0.36, 0.9);
    for (let i = 0; i < 26; i++) { const a = rand() * TAU, d = 0.42 * Math.sqrt(rand()); out.push(puff(0.12 + Math.cos(a) * d, Math.sin(a) * d, h - rise * 0.05 * rand(), 0.17 + 0.05 * rand(), 1.7, 1.5, 0.46, 0.35)); }
    anvil(out, rand, h, rise, { reach: between(rand, 1.05, 1.30), wide: between(rand, 3.4, 4.6), back: 0.7, flat: between(rand, 0.7, 0.9), n: 92, thick: 1.05, soft: 0.42 });
  },
};


export function buildBody(style, seed, rise) {
  const make = BUILD[style] ?? (style.startsWith('storm.') ? FORMS[style.slice(6)] : null);
  if (!make) throw new Error(`Unbekannter Wolkenkörper: ${style}`);
  const puffs = [];
  make(puffs, rng(seed), rise);
  const box = { x0: 9, y0: 9, z0: 0, x1: -9, y1: -9, z1: 0 }, pad = 0.10;
  for (const p of puffs) {
    box.x0 = Math.min(box.x0, p.x - p.r * p.sx); box.x1 = Math.max(box.x1, p.x + p.r * p.sx);
    box.y0 = Math.min(box.y0, p.y - p.r * p.sy); box.y1 = Math.max(box.y1, p.y + p.r * p.sy);
    box.z1 = Math.max(box.z1, p.z + p.r * p.sz);
  }
  box.x0 -= pad; box.y0 -= pad; box.x1 += pad; box.y1 += pad; box.z1 += pad * 0.8;
  return { puffs, box };
}

let grain = null;
function billow(x, y, z) {
  grain ??= noiseVolume();
  const N = NOISE_SIZE, X = (x - Math.floor(x)) * N, Y = (y - Math.floor(y)) * N, Z = (z - Math.floor(z)) * N, i = X | 0, j = Y | 0, k = Z | 0, u = X - i, v = Y - j, w = Z - k;
  const g = (a, b, c) => grain[((((c % N) * N + (b % N)) * N + (a % N)) << 1) + 1], l = (a, b, t) => a + (b - a) * t;
  return l(l(l(g(i, j, k), g(i + 1, j, k), u), l(g(i, j + 1, k), g(i + 1, j + 1, k), u), v), l(l(g(i, j, k + 1), g(i + 1, j, k + 1), u), l(g(i, j + 1, k + 1), g(i + 1, j + 1, k + 1), u), v), w) / 255;
}

/** R = Abstand zur Oberfläche, G = Besonnung, B = Himmelslicht, A = Faserigkeit. */
export function bakeVolume({ style, seed, rise, sun, k = 60, size = 128, relief = 1 }) {
  const { puffs, box } = buildBody(style, seed, rise);
  const lx = box.x1 - box.x0, ly = box.y1 - box.y0, lz = box.z1 - box.z0, cell = Math.max(lx, ly) / size;
  const nx = Math.max(8, Math.ceil(lx / cell)), ny = Math.max(8, Math.ceil(ly / cell)), nz = Math.min(96, Math.max(12, Math.ceil(lz / (cell * 0.8))));
  const dx = lx / nx, dy = ly / ny, dz = lz / nz, count = nx * ny * nz, R = SDF_RANGE;
  const field = new Float32Array(count).fill(-R), soft = new Float32Array(count);
  for (const p of puffs.sort((a, b) => b.r - a.r)) {
    const m = R, i0 = Math.max(0, Math.floor((p.x - p.r * p.sx - m - box.x0) / dx)), i1 = Math.min(nx - 1, Math.ceil((p.x + p.r * p.sx + m - box.x0) / dx));
    const j0 = Math.max(0, Math.floor((p.y - p.r * p.sy - m - box.y0) / dy)), j1 = Math.min(ny - 1, Math.ceil((p.y + p.r * p.sy + m - box.y0) / dy));
    const l0 = Math.max(0, Math.floor((p.z - p.r * p.sz - m) / dz)), l1 = Math.min(nz - 1, Math.ceil((p.z + p.r * p.sz + m) / dz));
    const ax = 1 / p.sx, ay = 1 / p.sy, az = 1 / p.sz, scale = Math.min(p.sx, p.sy, p.sz), w = Math.min(0.034, p.r * scale * 0.30), q = 0.25 / w;
    for (let l = l0; l <= l1; l++) { const z = ((l + 0.5) * dz - p.z) * az;
      for (let j = j0; j <= j1; j++) { const y = ((j + 0.5) * dy + box.y0 - p.y) * ay, yz = y * y + z * z, row = (l * ny + j) * nx;
        for (let i = i0; i <= i1; i++) {
          const x = ((i + 0.5) * dx + box.x0 - p.x) * ax, s = (p.r - Math.sqrt(x * x + yz)) * scale, at = row + i, f = field[at], e = w - Math.abs(s - f);
          if (s > f) soft[at] = p.soft;
          if (s > -R) field[at] = Math.max(s, f) + (e > 0 ? e * e * q : 0); // weiches Maximum
        } } }
  }
  // Relief gehört zum Körper und wirft Schatten. Oben kräftig, an der Basis glatt.
  const shift = (seed % 97) / 97;
  for (let l = 0, at = 0; l < nz; l++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, at++) {
    const f = field[at]; if (f <= -0.09 || f >= 0.11) continue;
    const x = (i + 0.5) * dx + box.x0, y = (j + 0.5) * dy + box.y0, z = (l + 0.5) * dz, up = Math.min(1, 0.14 + z / (0.40 * rise)), a = billow(x * 0.62 + shift, y * 0.62 + shift * 1.7, z * 0.62), b = billow(x * 1.55 + 0.31, y * 1.55 + shift, z * 1.55), rough = 0.6 + 1.1 * Math.max(0, Math.min(1, (billow(x * 0.17 + 0.6, y * 0.17 + shift, z * 0.2) - 0.36) * 4)); // glatte und stark quellende Partien wechseln
    field[at] = f + ((a - 0.52) * 0.13 + (b - 0.52) * 0.065 * rough) * up * relief * (1 - 0.75 * soft[at]);
  }
  const mass = new Float32Array(count);
  for (let i = 0; i < count; i++) { const e = 0.03 + 0.05 * soft[i], s = Math.min(1, Math.max(0, (field[i] + 0.012) / e)); mass[i] = s * s * (3 - 2 * s) * (1 - 0.72 * soft[i]); }
  const direct = sweep(mass, [nx, ny, nz], [dx, dy, dz], sun, k);
  const sky = new Float32Array(count), dirs = [[0, 0, 1], [0.75, 0, 0.66], [-0.75, 0, 0.66], [0, 0.75, 0.66], [0, -0.75, 0.66]];
  for (const d of dirs) { const s = sweep(mass, [nx, ny, nz], [dx, dy, dz], d, k * 0.22); for (let i = 0; i < count; i++) sky[i] += Math.exp(-s[i]) / dirs.length; }
  const data = new Uint8Array(count * 4), byte = (v) => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255));
  for (let i = 0; i < count; i++) {
    data[i * 4] = byte(0.5 + field[i] / (2 * R));
    data[i * 4 + 1] = byte(Math.exp(-direct[i] * 0.25)); // gestreckt abgelegt, damit tiefe Schatten Zeichnung behalten
    data[i * 4 + 2] = byte(sky[i]);
    data[i * 4 + 3] = byte(soft[i]);
  }
  return { data, nx, ny, nz, box };
}

export function sweep(mass, n, d, dir, k) {
  const len = Math.hypot(...dir), v = dir.map((c) => c / len), out = new Float32Array(mass.length), stride = [1, n[0], n[0] * n[1]];
  const m = [0, 1, 2].reduce((a, b) => (Math.abs(v[b]) / d[b] > Math.abs(v[a]) / d[a] ? b : a)), [u, w] = [0, 1, 2].filter((a) => a !== m);
  const forward = v[m] > 0, t = d[m] / Math.abs(v[m]), su = (v[u] * t) / d[u], sw = (v[w] * t) / d[w], c = k * t * 0.5;
  const iu = Math.floor(su), iw = Math.floor(sw), fu = su - iu, fw = sw - iw;
  for (let q = 1; q < n[m]; q++) {
    const at = forward ? n[m] - 1 - q : q, from = forward ? at + 1 : at - 1;
    for (let b = 0; b < n[w]; b++) for (let a = 0; a < n[u]; a++) {
      const self = at * stride[m] + a * stride[u] + b * stride[w];
      let sum = 0;
      for (let e = 0; e < 4; e++) {
        const x = a + iu + (e & 1), y = b + iw + (e >> 1), g = (e & 1 ? fu : 1 - fu) * (e >> 1 ? fw : 1 - fw);
        if (g > 0 && x >= 0 && y >= 0 && x < n[u] && y < n[w]) { const i = from * stride[m] + x * stride[u] + y * stride[w]; sum += g * (out[i] + mass[i] * c); }
      }
      out[self] = sum + mass[self] * c;
    }
  }
  return out;
}

const cache = new Map(), LIMIT = 24;
let worker = null, serial = 0;
const waiting = new Map();
function ask(job) {
  if (worker === null) {
    try {
      worker = new Worker(new URL('./volume-worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = (e) => { const w = waiting.get(e.data.n); waiting.delete(e.data.n); w?.resolve(e.data.volume); };
      worker.onerror = (e) => { e.preventDefault?.(); worker.terminate(); worker = false; for (const w of waiting.values()) w.fallback(); waiting.clear(); };
    } catch { worker = false; }
  }
  return new Promise((resolve) => {
    const fallback = () => setTimeout(() => resolve(bakeVolume(job)), 0); // ohne Worker, z. B. strenge CSP
    if (!worker) return fallback();
    const n = ++serial; waiting.set(n, { resolve, fallback }); worker.postMessage({ n, job });
  });
}
export const volumeKey = (job) => [job.style, job.seed, job.rise.toFixed(3), job.sun.map((v) => v.toFixed(2)), job.k, job.size, job.relief ?? 1].join('|');
export function loadVolume(job) {
  const key = volumeKey(job);
  let hit = cache.get(key);
  if (hit) cache.delete(key); else hit = ask(job);
  cache.set(key, hit);
  while (cache.size > LIMIT) cache.delete(cache.keys().next().value);
  return hit;
}
