// Entscheidet, welche Lichterscheinung zu einem gelieferten Blitz gehört, und legt ihren Verlauf fest (ohne WebGL, testbar).
// Der Typ kommt AUSSCHLIESSLICH aus dem Feld strikeType der Quelle. Aus Ort, Radar oder Wolke wird nie ein Typ, eine Höhe oder ein
// zweiter Endpunkt abgeleitet: Ohne Typ gibt es nur diffuses Wetterleuchten in der gelieferten Wolke, ohne Wolke nur das Kartenzeichen.
// Verlauf und Höhe eines Kanals sind Gestaltung, keine Messung.
import { rng, SDF_RANGE } from '../fx/cloud-volume.js';
import { mercator } from '../fx/gl.js';

export const STRIKE_TYPES = Object.freeze({ ic: 'in der Wolke', cc: 'Wolke zu Wolke', cg: 'Wolke zum Boden', unknown: 'Typ nicht geliefert' });
export const strikeType = (props) => { const t = String(props?.strikeType ?? '').toLowerCase(); return t !== 'unknown' && Object.hasOwn(STRIKE_TYPES, t) ? t : 'unknown'; };

const within = (b, at) => Math.hypot(b.c.x - at.x, b.c.y - at.y) < b.radius * 0.96;
/** Kleinste gelieferte Wolke über einem Ort. */
const above = (bodies, at) => bodies.filter((b) => !b.high && within(b, at)).sort((a, b) => a.radius - b.radius)[0] ?? null;

/**
 * strike: { lngLat, type, cloudId?, cloudIds?: [von, nach], to?: [lon,lat], ground?: [lon,lat] | false }
 * Rückgabe kind: 'ic' | 'cc' | 'cg' | 'diffuse' | 'none' samt beteiligten Wolken.
 */
export function chooseEffect(strike, bodies) {
  const by = (id) => (id === undefined || id === null ? null : bodies.find((b) => b.id === String(id) && !b.high) ?? null);
  const at = mercator(strike.lngLat), home = strike.cloudId !== undefined ? by(strike.cloudId) : by(strike.cloudIds?.[0]) ?? above(bodies, at);
  if (strike.type === 'cg' && strike.ground !== false) return { kind: 'cg', from: home, to: null, foot: strike.ground ?? strike.lngLat };
  if (!home) return { kind: 'none', from: null, to: null };
  if (strike.type === 'ic') return { kind: 'ic', from: home, to: null };
  if (strike.type === 'cc') {
    const other = strike.cloudIds ? by(strike.cloudIds[1]) : strike.to ? above(bodies.filter((b) => b !== home), mercator(strike.to)) : null;
    if (other && other !== home) return { kind: 'cc', from: home, to: other };
  }
  return { kind: 'diffuse', from: home, to: null };
}

/** Abstand zur Oberfläche im Wolkenkörper (innen positiv); p in Wolkenkoordinaten. */
export function depthAt(b, p) {
  const { volume: v, lo, hi } = b, i = [v.nx, v.ny, v.nz].map((n, a) => Math.floor(((p[a] - lo[a]) / (hi[a] - lo[a])) * n));
  if (i[0] < 0 || i[1] < 0 || i[2] < 0 || i[0] >= v.nx || i[1] >= v.ny || i[2] >= v.nz) return -SDF_RANGE;
  return (v.data[((i[2] * v.ny + i[1]) * v.nx + i[0]) * 4] / 255 - 0.5) * 2 * SDF_RANGE;
}
const toCloud = (b, at) => { const x = (at.x - b.c.x) / b.radius, y = (at.y - b.c.y) / b.radius; return [x * b.axis[0] + y * b.axis[1], -x * b.axis[1] + y * b.axis[0]]; };
const toMap = (b, p) => ({ x: b.c.x + (p[0] * b.axis[0] - p[1] * b.axis[1]) * b.radius, y: b.c.y + (p[0] * b.axis[1] + p[1] * b.axis[0]) * b.radius, z: b.ground + p[2] * b.radius });

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Fein gezackter Linienzug durch Stützpunkte; je feiner die Stufe, desto kleiner der Ausschlag. */
function jag(points, rand, amount, levels, flat = 0.6) {
  let amp = amount;
  for (let l = 0; l < levels; l++, amp *= 0.55) {
    const next = [points[0]];
    for (let i = 1; i < points.length; i++) { const a = points[i - 1], b = points[i], d = dist(a, b); next.push([0, 1, 2].map((k) => (a[k] + b[k]) / 2 + (rand() - 0.5) * amp * d * 2 * (k === 2 ? flat : 1)), b); }
    points = next;
  }
  return points;
}
/** Verzweigter Kanal aus einem Hauptpfad. out: [ax,ay,az,bx,by,bz,stärke] in Kartenkoordinaten relativ zu origin. */
function channel(path, rand, { width = 1, taper = 0.35, forks = 4, forkLength = 0.35, drop = 0, floor = -Infinity }) {
  const out = [], add = (pts, w, end) => { for (let i = 1; i < pts.length; i++) out.push([...pts[i - 1], ...pts[i], w * (1 - (1 - end) * (i / pts.length))]); };
  add(path, width, taper);
  const whole = path.reduce((n, p, i) => (i ? n + dist(p, path[i - 1]) : 0), 0);
  const fork = (from, dir, len, w, depth) => {
    const pts = [from]; let p = from, d = dir;
    for (let i = 0; i < 4; i++) { d = d.map((v, k) => v * 0.75 + (rand() - 0.5) * 0.9 - (k === 2 ? drop * 0.3 : 0)); const n = Math.hypot(...d) || 1; p = p.map((v, k) => v + (d[k] / n) * len * 0.25); p[2] = Math.max(floor, p[2]); pts.push(p); }
    const fine = jag(pts, rand, 0.28, 2);
    add(fine, w, 0.12);
    if (depth > 0) for (let i = 0; i < 2; i++) if (rand() < 0.7) fork(fine[4 + Math.floor(rand() * 9)], [rand() - 0.5, rand() - 0.5, -drop * rand()], len * 0.5, w * 0.55, depth - 1);
  };
  for (let i = 0; i < forks; i++) {
    const at = Math.floor((0.12 + 0.72 * rand()) * path.length), a = path[at], b = path[Math.min(path.length - 1, at + 6)], along = mix(a, b, 1).map((v, k) => v - a[k]), n = Math.hypot(...along) || 1;
    fork(a, along.map((v, k) => v / n + (rand() - 0.5) * 1.8 - (k === 2 ? drop * 0.6 : 0)), whole * forkLength * (0.35 + 0.65 * rand()), width * (0.30 + 0.28 * rand()), 1);
  }
  return out;
}

/** Wanderung dicht unter der Oberfläche: Der Kanal taucht abschnittsweise aus der Wolke auf und verschwindet wieder in ihr. */
function crawl(b, start, heading, rand, steps, length) {
  const pts = [start], floor = b.lo[2] + 0.05, step = length / steps; let p = start, d = heading;
  for (let i = 0; i < steps; i++) {
    const e = 0.03, s = depthAt(b, p), g = [0, 1, 2].map((k) => { const q = [...p], r = [...p]; q[k] += e; r[k] -= e; return depthAt(b, q) - depthAt(b, r); }), n = Math.hypot(...g) || 1;
    // positiv = nach innen; Ziel: knapp unter der Oberfläche
    const pull = s < 0.004 ? 1.4 : s > 0.05 ? -0.9 : 0;
    d = d.map((v, k) => v * 0.95 + (rand() - 0.5) * 0.62 * (k === 2 ? 0.55 : 1) + (Math.hypot(...g) > 1e-4 ? (g[k] / n) * pull : k < 2 ? heading[k] * 0.25 : 0));
    const m = Math.hypot(...d) || 1; d = d.map((v) => v / m);
    p = p.map((v, k) => v + d[k] * step); p[2] = Math.min(b.hi[2] - 0.12, Math.max(floor, p[2]));
    pts.push(p);
  }
  return pts;
}

/**
 * Plan einer Lichterscheinung: { kind, soft, segments, origin, scale, lights, foot, bodies }.
 * segments in Einheiten von scale, relativ zu origin (Kartenkoordinaten); lights in Kartenkoordinaten.
 */
export function planEffect(strike, bodies, { groundAt = () => 0, topHeight = 0 } = {}) {
  const choice = chooseEffect(strike, bodies), rand = rng(strike.seed), { kind, from: b } = choice;
  if (kind === 'none') return null;
  const base = { kind, soft: kind === 'diffuse', segments: [], lights: [], foot: null, bodies: [b, choice.to].filter(Boolean) };
  const light = (body, p, power) => ({ ...toMap(body, p), power });
  if (kind === 'cg') {
    const foot = mercator(choice.foot), z0 = groundAt(choice.foot), scale = b ? b.radius : topHeight, H = b ? b.hi[2] - b.lo[2] : 0;
    const top = [(rand() - 0.5) * 0.10, (rand() - 0.5) * 0.10, b ? (b.ground - z0) / scale + b.zb + H * 0.07 : 1];
    const path = jag([top, [top[0] * 0.6 + (rand() - 0.5) * 0.06, top[1] * 0.6 + (rand() - 0.5) * 0.06, top[2] * 0.58], [0, 0, 0]], rand, 0.19, 5, 0.25);
    const segments = channel(path, rand, { forks: 8, forkLength: 0.42, drop: 1, floor: top[2] * 0.12, taper: 0.62 });
    const [cx, cy] = b ? toCloud(b, foot) : [0, 0];
    return { ...base, segments, origin: { x: foot.x, y: foot.y, z: z0 }, scale, foot: { x: foot.x, y: foot.y, z: z0 }, reach: top[2],
      lights: b ? [light(b, [cx + top[0], cy + top[1], b.zb + H * 0.05], 0.55), light(b, [cx + 0.12 * (rand() - 0.5), cy + 0.10 * (rand() - 0.5), b.zb * 0.62], 0.40), light(b, [cx - 0.13, cy + 0.10, b.zb + H * 0.17], 0.45), light(b, [cx + 0.16, cy + 0.06, b.zb + H * 0.12], 0.35)] : [] };
  }
  const at = mercator(strike.lngLat), H = b.hi[2] - b.lo[2], [px, py] = toCloud(b, at);
  if (kind === 'cc') {
    const o = choice.to, a = toCloud(b, o.c), c = toCloud(o, b.c), edge = (body, dir, z) => { const n = Math.hypot(...dir) || 1; let r = 1.2; while (r > 0.05 && depthAt(body, [(dir[0] / n) * r, (dir[1] / n) * r, z]) < 0.02) r -= 0.02; return [(dir[0] / n) * (r - 0.03), (dir[1] / n) * (r - 0.03), z]; };
    const p = edge(b, a, b.lo[2] + H * (0.30 + 0.12 * rand())), q = edge(o, c, o.lo[2] + (o.hi[2] - o.lo[2]) * (0.34 + 0.12 * rand()));
    const P = toMap(b, p), Q = toMap(o, q), scale = b.radius, rel = (m) => [(m.x - P.x) / scale, (m.y - P.y) / scale, (m.z - P.z) / scale];
    const e = rel(Q), len = Math.hypot(...e), bow = [0.32, 0.68].map((t, i) => { const m = mix([0, 0, 0], e, t); return [m[0] + (rand() - 0.5) * len * 0.10, m[1] + (rand() - 0.5) * len * 0.10, m[2] + len * (i ? -0.07 : 0.09) * (0.6 + 0.8 * rand())]; });
    const segments = channel(jag([[0, 0, 0], ...bow, e], rand, 0.19, 5, 0.8), rand, { forks: 7, forkLength: 0.24, taper: 0.8, floor: -p[2] + b.zb * 0.85 });
    return { ...base, segments, origin: P, scale, lights: [light(b, [p[0] * 0.92, p[1] * 0.92, p[2]], 1.2), light(b, [p[0] * 0.72, p[1] * 0.72, p[2] + 0.05], 0.5), light(o, [q[0] * 0.92, q[1] * 0.92, q[2]], 0.8)] };
  }
  // Im Wolkeninneren: Ausgangspunkt über dem gelieferten Ort, Höhe ist Gestaltung.
  let z = b.lo[2] + H * (0.30 + 0.16 * rand());
  for (let i = 0; i < 24 && depthAt(b, [px, py, z]) < 0.01; i++) z = b.lo[2] + H * (0.5 - i * 0.02);
  const start = [px, py, z], turn = Math.atan2(py, px) + (rand() - 0.5) * 0.8;
  if (kind === 'diffuse') return { ...base, lights: [light(b, start, 1.7), light(b, [px + (rand() - 0.5) * 0.34, py + (rand() - 0.5) * 0.34, z + H * 0.16 * rand()], 1.2), light(b, [px + (rand() - 0.5) * 0.5, py + (rand() - 0.5) * 0.5, z - H * 0.08], 0.9)] };
  const arms = [crawl(b, start, [Math.cos(turn), Math.sin(turn), 0.1], rand, 12, 0.46 + 0.16 * rand()), crawl(b, start, [Math.cos(turn + 1.9), Math.sin(turn + 1.9), 0.25 * rand()], rand, 9, 0.30 + 0.12 * rand())];
  const O = toMap(b, start), rel = (p) => { const m = toMap(b, p); return [(m.x - O.x) / b.radius, (m.y - O.y) / b.radius, (m.z - O.z) / b.radius]; };
  const segments = arms.flatMap((arm, i) => channel(jag(arm.map(rel), rand, 0.22, 3), rand, { width: i ? 0.75 : 1, forks: i ? 4 : 6, forkLength: 0.34, taper: 0.3, floor: rel([px, py, b.lo[2] + 0.02])[2] }));
  return { ...base, segments, origin: O, scale: b.radius, lights: [light(b, start, 0.9), light(b, arms[0][5], 0.75), light(b, arms[0][10], 0.5), light(b, arms[1][7], 0.45)] };
}
