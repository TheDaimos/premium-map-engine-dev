// Kachelbares 3D-Rauschen für die Wolken. Eine einzige Fassung (512 kB) je Seite, möglichst im Worker berechnet.
// R: Perlin-Worley (Grundform), G: feines Worley-Rauschen (Randauflösung).
export const NOISE_SIZE = 64;
let pending = null;

const hash = (x, y, z, s) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683) + Math.imul(s, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const fade = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

function lattice(n, period, seed) {
  const out = new Float32Array(period * period * period * n);
  for (let z = 0; z < period; z++) for (let y = 0; y < period; y++) for (let x = 0; x < period; x++) {
    const i = (z * period + y) * period + x;
    for (let c = 0; c < n; c++) out[i * n + c] = hash(x, y, z, seed + c);
  }
  return out;
}

function valueNoise(period, seed) {
  const g = lattice(1, period, seed);
  const at = (x, y, z) => g[((z % period) * period + (y % period)) * period + (x % period)];
  return (u, v, w) => {
    const x = u * period, y = v * period, z = w * period, i = x | 0, j = y | 0, k = z | 0;
    const a = fade(x - i), b = fade(y - j), c = fade(z - k);
    return lerp(lerp(lerp(at(i, j, k), at(i + 1, j, k), a), lerp(at(i, j + 1, k), at(i + 1, j + 1, k), a), b),
      lerp(lerp(at(i, j, k + 1), at(i + 1, j, k + 1), a), lerp(at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1), a), b), c);
  };
}

function worley(period, seed) {
  const g = lattice(3, period, seed);
  return (u, v, w) => {
    const x = u * period, y = v * period, z = w * period, i = x | 0, j = y | 0, k = z | 0;
    let best = 9;
    for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const a = i + dx, b = j + dy, c = k + dz;
      const n = ((((c + period) % period) * period + ((b + period) % period)) * period + ((a + period) % period)) * 3;
      const ex = a + g[n] - x, ey = b + g[n + 1] - y, ez = c + g[n + 2] - z;
      const d = ex * ex + ey * ey + ez * ez;
      if (d < best) best = d;
    }
    return 1 - Math.min(1, Math.sqrt(best)); // hell in der Zellmitte: „Blumenkohl“-Form
  };
}

export function noiseVolume(size = NOISE_SIZE) {
  const p = [valueNoise(4, 11), valueNoise(8, 23), valueNoise(16, 37)];
  const w = [worley(4, 41), worley(8, 53), worley(16, 67)];
  const data = new Uint8Array(size * size * size * 2);
  let n = 0;
  for (let z = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, s = z / size;
    const perlin = p[0](u, v, s) * 0.57 + p[1](u, v, s) * 0.29 + p[2](u, v, s) * 0.14;
    const a = w[0](u, v, s), b = w[1](u, v, s), c = w[2](u, v, s);
    const billow = a * 0.625 + b * 0.25 + c * 0.125;
    const base = Math.min(1, Math.max(0, (perlin - (billow - 1)) / (2 - billow)));
    data[n++] = Math.round(Math.min(1, Math.max(0, (base - 0.28) * 1.75)) * 255);
    data[n++] = Math.round((b * 0.6 + c * 0.4) * 255);
  }
  return data;
}

/** Liefert das Volumen; der Hauptthread rechnet nur, wenn kein Worker erlaubt ist (z. B. strenge CSP). */
export function loadNoise() {
  pending ??= new Promise((resolve) => {
    const local = () => setTimeout(() => resolve(noiseVolume()), 0);
    try {
      const worker = new Worker(new URL('./noise-worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = (e) => { worker.terminate(); resolve(e.data); };
      worker.onerror = (e) => { e.preventDefault?.(); worker.terminate(); local(); };
    } catch { local(); }
  });
  return pending;
}
