// Plastische Wolkenkörper: Aus einem Profil und einer festen Kennung entsteht ein Verbund aus Quellkörpern („Puffs“),
// daraus ein Abstandsfeld samt vorgerechneter Besonnung und Himmelsverdeckung. Reine Rechenfunktionen, läuft im Worker.
// GRAFIK, KEINE MESSUNG: Profil und Dichte gibt die Anwendung vor; Höhe und Aufbau sind Gestaltung.
// Einheiten: 1 = Radius des Wolkengebiets; x = Abströmrichtung (Amboss), y quer, z ab Wolkenbasis nach oben.
export const SDF_RANGE = 0.13; // im Volumen darstellbarer Abstand zur Oberfläche
export const VOLUME_VERSION = 1;

/** Kleiner, plattformgleicher Zufallsgenerator (nur 32-Bit-Ganzzahlen). */
export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Stabile Zahl aus einer Kennung: dieselbe ID ergibt immer dieselbe Wolke. */
export function seedOf(id) { let h = 2166136261; for (const c of String(id)) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; }

const TAU = Math.PI * 2;
/** Ein Puff: Mitte, Radius, Streckung je Achse, soft = faserig (0..1). */
const puff = (x, y, z, r, sx = 1, sy = 1, sz = 1, soft = 0) => ({ x, y, z, r, sx, sy, sz, soft });

/** Quellt eine Mutterform auf: Tochterkörper sitzen auf der Oberfläche, oben mehr als unten. */
function sprout(out, m, rand, { n = 8, size = 0.54, depth = 1, up = 0.3 } = {}) {
  for (let i = 0; i < n; i++) {
    const a = rand() * TAU, e = Math.min(1, Math.max(-0.35, (rand() * 1.35 - 0.35) + up * (rand() - 0.3))), c = Math.sqrt(Math.max(0, 1 - e * e));
    const r = m.r * size * (0.65 + 0.7 * rand()), k = m.r * 0.80;
    const p = puff(m.x + Math.cos(a) * c * k * m.sx, m.y + Math.sin(a) * c * k * m.sy, m.z + e * k * m.sz, r, 1, 1, 0.92);
    out.push(p);
    if (depth > 1) sprout(out, p, rand, { n: Math.max(3, Math.round(n * 0.5)), size: size * 0.96, depth: depth - 1, up });
  }
}
/** Ein Quellturm: gestapelte Körper, die nach oben erst schlanker, dann wieder bauchig werden. */
function tower(out, x, y, height, width, rand, { lean = 0, n = 9, depth = 2, base = 0 } = {}) {
  const steps = Math.max(2, Math.round((height - base) / (width * 0.62)));
  for (let i = 0; i <= steps; i++) {
    const h = i / steps, r = width * (1.02 - 0.42 * h + 0.18 * Math.sin(h * 5 + rand() * 2)) * (0.9 + 0.2 * rand());
    const m = puff(x + lean * h * h + (rand() - 0.5) * width * 0.55, y + (rand() - 0.5) * width * 0.55, base + r * 0.72 + (height - base - r * 1.5) * h, r, 1, 1, 0.94);
    out.push(m);
    sprout(out, m, rand, { n: Math.round(n * (0.7 + 0.6 * h)), depth });
  }
}
/** Dunkle, zerklüftete Wolkenbasis. */
function deck(out, radius, thick, n, rand, { x = 0, y = 0, sx = 1, sy = 1 } = {}) {
  for (let i = 0; i < n; i++) {
    const a = rand() * TAU, d = Math.sqrt(rand()) * radius, r = thick * (0.8 + 0.9 * rand());
    out.push(puff(x + Math.cos(a) * d * sx, y + Math.sin(a) * d * sy, r * 0.42, r, 1.7, 1.5, 0.55));
  }
}

const BUILD = {
  storm(out, rand, rise) {
    deck(out, 0.58, 0.17, 26, rand, { x: 0.02 });
    tower(out, -0.10, 0.02, rise * 0.95, 0.29, rand, { lean: 0.10, n: 9 });
    tower(out, 0.20, -0.22, rise * 0.72, 0.24, rand, { lean: 0.07, n: 9 });
    tower(out, 0.14, 0.27, rise * 0.66, 0.24, rand, { lean: 0.05, n: 9 });
    tower(out, -0.38, -0.16, rise * 0.58, 0.21, rand, { n: 9 });
    tower(out, -0.32, 0.27, rise * 0.46, 0.20, rand, { n: 8 });
    // Flankenlinie: zur Anströmseite niedriger werdende Quellungen
    for (let i = 0; i < 5; i++) tower(out, -0.54 - i * 0.10 + (rand() - 0.5) * 0.06, (rand() - 0.5) * 0.5, rise * (0.36 - i * 0.05), 0.145 - i * 0.014, rand, { n: 7 });
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + rand() * 0.8; tower(out, 0.04 + Math.cos(a) * 0.58, Math.sin(a) * 0.56, rise * (0.17 + 0.17 * rand()), 0.12 + 0.05 * rand(), rand, { n: 7 }); }
    // Überschießender Scheitel
    const crown = puff(-0.04, 0.02, rise * 0.95, 0.17, 1.15, 1.1, 0.72); out.push(crown); sprout(out, crown, rand, { n: 9, depth: 2, size: 0.5 });
    // Übergang vom Turm in den Schirm, danach der zur Abströmseite lang ausgezogene, faserige Amboss
    for (let i = 0; i < 9; i++) { const m = puff(0.02 + i * 0.05, (rand() - 0.5) * 0.44, rise * (0.72 + 0.016 * i), 0.20 - 0.007 * i, 1.35, 1.2, 0.62, 0.05 * i); out.push(m); if (i < 6) sprout(out, m, rand, { n: 6, depth: 1, size: 0.42, up: -0.3 }); }
    const h = rise * 0.86;
    for (let i = 0; i < 44; i++) {
      const t = i / 43, spread = 0.24 + 0.30 * Math.sqrt(t), y = (rand() - 0.5) * 2 * spread, x = -0.30 + t * 1.42;
      out.push(puff(x, y, h + rise * 0.05 * t + (rand() - 0.5) * 0.03, (0.235 - 0.135 * t) * (0.8 + 0.4 * rand()), 1.7 + 0.9 * t, 1.2, 0.46 - 0.18 * t, Math.min(1, 0.18 + 1.05 * t)));
    }
    for (let i = 0; i < 18; i++) { const a = (rand() - 0.5) * 1.15, d = 0.78 + rand() * 0.48; out.push(puff(Math.cos(a) * d, Math.sin(a) * d * 0.72, h + rise * 0.05, 0.065 + 0.05 * rand(), 3.3, 0.75, 0.36, 1)); }
  },
  cumulus(out, rand, rise) {
    deck(out, 0.42, 0.13, 10, rand);
    tower(out, -0.04, 0, rise, 0.25, rand, { n: 9, lean: 0.12 });
    tower(out, 0.34, -0.10, rise * 0.78, 0.22, rand, { n: 10 });
    tower(out, -0.36, 0.08, rise * 0.66, 0.21, rand, { n: 10 });
    tower(out, 0.05, 0.34, rise * 0.48, 0.17, rand, { n: 9 });
    tower(out, 0.02, -0.36, rise * 0.42, 0.16, rand, { n: 9 });
    for (let i = 0; i < 5; i++) { const a = rand() * TAU, d = 0.56 + 0.22 * rand(); tower(out, Math.cos(a) * d, Math.sin(a) * d, rise * (0.18 + 0.16 * rand()), 0.085 + 0.05 * rand(), rand, { n: 7 }); }
  },
  broken(out, rand, rise) { // aufgelockerte Quellwolken mit freien Lücken
    const seats = [[0, 0.05], [0.62, 0.30], [-0.58, 0.38], [-0.52, -0.42], [0.42, -0.55], [0.05, 0.78], [0.92, -0.18], [-0.98, -0.04]];
    seats.forEach(([x, y], i) => {
      const k = 0.55 + 0.6 * rand(), w = 0.115 * k + 0.045, px = x + (rand() - 0.5) * 0.16, py = y + (rand() - 0.5) * 0.16;
      deck(out, w * 1.7, w * 0.8, 4, rand, { x: px, y: py });
      tower(out, px, py, rise * k * 0.92, w, rand, { n: 9 });
      if (i % 2 === 0) tower(out, px + w * 1.5, py - w * 0.6, rise * k * 0.55, w * 0.7, rand, { n: 7 });
    });
  },
  showers(out, rand, rise) { // Schauerkomplex: mehrere Kerne auf gemeinsamer dunkler Basis, kein Amboss
    deck(out, 0.70, 0.15, 24, rand);
    for (const [x, y, h, w] of [[-0.36, 0.10, 0.92, 0.22], [0.22, -0.16, 1, 0.25], [0.52, 0.30, 0.70, 0.19], [-0.10, 0.46, 0.60, 0.17], [-0.52, -0.36, 0.55, 0.16], [0.10, -0.55, 0.42, 0.14]]) tower(out, x, y, rise * h, w, rand, { n: 9 });
  },
  stratus(out, rand, rise) {
    for (let i = 0; i < 150; i++) { const a = rand() * TAU, d = Math.sqrt(rand()) * 1.12, r = 0.10 + 0.09 * rand(); out.push(puff(Math.cos(a) * d, Math.sin(a) * d, rise * (0.38 + 0.2 * rand()), r, 2.1, 1.25, Math.min(0.9, (rise * 0.40) / r), 0.75)); }
  },
  stratocumulus(out, rand, rise) {
    const step = 0.235;
    for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) {
      const x = (i + (j & 1) * 0.5) * step + (rand() - 0.5) * 0.09, y = j * step * 0.9 + (rand() - 0.5) * 0.09, d = Math.hypot(x, y);
      if (d > 1.12 || rand() < 0.10 + d * 0.16) continue;
      const m = puff(x, y, rise * 0.45, 0.115 + 0.045 * rand(), 1.15, 1.05, Math.min(1, (rise * 0.52) / 0.13)); out.push(m); sprout(out, m, rand, { n: 8, depth: 1, size: 0.42 });
    }
  },
  nimbostratus(out, rand, rise) {
    for (let i = 0; i < 90; i++) { const a = rand() * TAU, d = Math.sqrt(rand()) * 1.02, r = 0.17 + 0.10 * rand(); out.push(puff(Math.cos(a) * d, Math.sin(a) * d, rise * (0.34 + 0.24 * rand()), r, 1.6, 1.35, Math.min(1, (rise * 0.44) / r), 0.45)); }
    for (let i = 0; i < 22; i++) { const a = rand() * TAU, d = Math.sqrt(rand()) * 0.85, m = puff(Math.cos(a) * d, Math.sin(a) * d, rise * 0.70, 0.13 + 0.05 * rand(), 1.3, 1.2, 0.62, 0.15); out.push(m); sprout(out, m, rand, { n: 6, size: 0.4 }); }
  },
  altocumulus(out, rand, rise) {
    const step = 0.142;
    for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) {
      const wave = 0.06 * Math.sin(j * 0.9 + i * 0.25), x = (i + (j & 1) * 0.5) * step + wave + (rand() - 0.5) * 0.045, y = j * step * 0.92 + (rand() - 0.5) * 0.045, d = Math.hypot(x, y);
      if (d > 1.14 || rand() < 0.08 + d * d * 0.32) continue;
      out.push(puff(x, y, rise * 0.5, 0.052 + 0.02 * rand(), 1.05, 1.2, 0.72, 0.12));
      if (rand() < 0.7) out.push(puff(x + 0.035 * (rand() - 0.5), y + 0.035, rise * 0.62, 0.032 + 0.01 * rand(), 1, 1, 0.8, 0.1));
    }
  },
  veil(out, rand, rise) { // Cirrus: Hakenlinien mit auslaufender Fahne
    for (let s = 0; s < 17; s++) {
      const x0 = -1.0 + rand() * 1.3, y0 = -1.02 + (s / 16) * 2.04 + (rand() - 0.5) * 0.1, len = 0.55 + 0.75 * rand(), bend = 0.10 + 0.22 * rand(), z0 = rise * (0.32 + 0.4 * rand());
      for (let i = 0; i < 16; i++) { const t = i / 15; out.push(puff(x0 + len * t, y0 + bend * t * t * 0.9 + (rand() - 0.5) * 0.02, z0 + rise * 0.24 * (1 - t) * (1 - t), (0.068 - 0.036 * t) * (0.7 + 0.6 * rand()), 2.1, 0.62, 0.72, 1)); }
    }
  },
  front(out, rand, rise) { // Wolkenband quer zur Zugrichtung mit vorgelagerter Walze
    deck(out, 0.5, 0.16, 40, rand, { sx: 0.62, sy: 2.3 });
    for (let i = 0; i < 9; i++) { const y = -1.08 + i * 0.27; tower(out, (rand() - 0.5) * 0.16, y + (rand() - 0.5) * 0.08, rise * (0.62 + 0.34 * rand()) * (1 - Math.abs(y) * 0.16), 0.17 + 0.05 * rand(), rand, { lean: 0.08, n: 9 }); }
    for (let i = 0; i < 30; i++) { const y = -1.1 + (i / 29) * 2.2; out.push(puff(-0.36 + 0.05 * Math.sin(y * 5) + (rand() - 0.5) * 0.04, y, rise * 0.12, 0.10 + 0.03 * rand(), 1.1, 1.5, 0.75)); }
    for (let i = 0; i < 40; i++) { const y = -1.0 + rand() * 2.0, t = rand(); out.push(puff(0.20 + t * 0.75, y, rise * (0.66 + 0.06 * t), 0.15 - 0.06 * t, 1.9, 1.4, 0.34, 0.5 + 0.5 * t)); }
  },
};
export const BODY_STYLES = Object.freeze(Object.keys(BUILD));

/** Körperliste und Ausdehnung einer Wolke; rise = Höhe in Gebietsradien. */
export function buildBody(style, seed, rise) {
  const make = BUILD[style];
  if (!make) throw new Error(`Unbekannter Wolkenkörper: ${style}`);
  const puffs = [];
  make(puffs, rng(seed), rise);
  const box = { x0: 9, y0: 9, z0: 0, x1: -9, y1: -9, z1: 0 }, pad = 0.07;
  for (const p of puffs) {
    box.x0 = Math.min(box.x0, p.x - p.r * p.sx); box.x1 = Math.max(box.x1, p.x + p.r * p.sx);
    box.y0 = Math.min(box.y0, p.y - p.r * p.sy); box.y1 = Math.max(box.y1, p.y + p.r * p.sy);
    box.z1 = Math.max(box.z1, p.z + p.r * p.sz);
  }
  box.x0 -= pad; box.y0 -= pad; box.x1 += pad; box.y1 += pad; box.z1 += pad * 0.8;
  return { puffs, box };
}

/**
 * Rechnet das Volumen: R = Abstand zur Oberfläche, G = Besonnung, B = Himmelslicht, A = Faserigkeit.
 * sun = Lichtrichtung im Wolkensystem, k = Dichte je Längeneinheit, size = Zellen entlang der längsten Seite.
 */
export function bakeVolume({ style, seed, rise, sun, k = 60, size = 128 }) {
  const { puffs, box } = buildBody(style, seed, rise);
  const lx = box.x1 - box.x0, ly = box.y1 - box.y0, lz = box.z1 - box.z0, cell = Math.max(lx, ly) / size;
  const nx = Math.max(8, Math.ceil(lx / cell)), ny = Math.max(8, Math.ceil(ly / cell)), nz = Math.min(96, Math.max(12, Math.ceil(lz / (cell * 0.8))));
  const dx = lx / nx, dy = ly / ny, dz = lz / nz, count = nx * ny * nz, R = SDF_RANGE;
  const field = new Float32Array(count).fill(-R), soft = new Float32Array(count);
  for (const p of puffs) {
    const m = R, i0 = Math.max(0, Math.floor((p.x - p.r * p.sx - m - box.x0) / dx)), i1 = Math.min(nx - 1, Math.ceil((p.x + p.r * p.sx + m - box.x0) / dx));
    const j0 = Math.max(0, Math.floor((p.y - p.r * p.sy - m - box.y0) / dy)), j1 = Math.min(ny - 1, Math.ceil((p.y + p.r * p.sy + m - box.y0) / dy));
    const l0 = Math.max(0, Math.floor((p.z - p.r * p.sz - m) / dz)), l1 = Math.min(nz - 1, Math.ceil((p.z + p.r * p.sz + m) / dz));
    const ax = 1 / p.sx, ay = 1 / p.sy, az = 1 / p.sz, scale = Math.min(p.sx, p.sy, p.sz);
    for (let l = l0; l <= l1; l++) { const z = ((l + 0.5) * dz - p.z) * az;
      for (let j = j0; j <= j1; j++) { const y = ((j + 0.5) * dy + box.y0 - p.y) * ay, yz = y * y + z * z, row = (l * ny + j) * nx;
        for (let i = i0; i <= i1; i++) {
          const x = ((i + 0.5) * dx + box.x0 - p.x) * ax, s = (p.r - Math.sqrt(x * x + yz)) * scale, at = row + i;
          if (s > field[at]) { field[at] = s; soft[at] = p.soft; }
        } } }
  }
  // Undurchsichtigkeit je Zelle; faserige Bereiche sind dünner.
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

/** Summiert die Dichte zum Licht hin, Schicht für Schicht entlang der Hauptachse (ein Durchlauf, linearer Aufwand). */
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
export const volumeKey = (job) => [job.style, job.seed, job.rise.toFixed(3), job.sun.map((v) => v.toFixed(2)), job.k, job.size].join('|');
/** Volumen aus dem gemeinsamen Vorrat (höchstens 24) oder neu gerechnet. */
export function loadVolume(job) {
  const key = volumeKey(job);
  let hit = cache.get(key);
  if (hit) cache.delete(key); else hit = ask(job);
  cache.set(key, hit);
  while (cache.size > LIMIT) cache.delete(cache.keys().next().value);
  return hit;
}
