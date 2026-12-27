// Wählt die Lichterscheinung zu einem Blitz. Der Typ kommt AUSSCHLIESSLICH aus strikeType; nie werden Typ, Höhe oder Endpunkt abgeleitet.
// Verlauf und Höhe eines Kanals sind Gestaltung.
import { rng, SDF_RANGE } from '../fx/cloud-volume.js';
import { mercator } from '../fx/gl.js';

export const STRIKE_TYPES = Object.freeze({ ic: 'in der Wolke', cc: 'Wolke zu Wolke', cg: 'Wolke zum Boden', unknown: 'Typ nicht geliefert' });
export const strikeType = (props) => { const t = String(props?.strikeType ?? '').toLowerCase(); return t !== 'unknown' && Object.hasOwn(STRIKE_TYPES, t) ? t : 'unknown'; };

const within = (b, at) => Math.hypot(b.c.x - at.x, b.c.y - at.y) < b.radius * 0.96;
const above = (bodies, at) => bodies.filter((b) => !b.high && within(b, at)).sort((a, b) => a.radius - b.radius)[0] ?? null;

/** sketch: Die Anwendung wünscht auch ohne gelieferten Typ einen Erdblitz als Illustration. Meldet die Quelle „nicht am Boden“ (ground: false), entfällt er. */
export function chooseEffect(strike, bodies) {
  const by = (id) => (id === undefined || id === null ? null : bodies.find((b) => b.id === String(id) && !b.high) ?? null);
  const at = mercator(strike.lngLat), home = strike.cloudId !== undefined ? by(strike.cloudId) : by(strike.cloudIds?.[0]) ?? above(bodies, at);
  const sketch = strike.type === 'unknown' && strike.sketch === true;
  if ((strike.type === 'cg' || sketch) && strike.ground !== false) return { kind: 'cg', from: home, to: null, foot: strike.ground ?? strike.lngLat, ...(sketch ? { sketch } : {}) };
  if (!home) return { kind: 'none', from: null, to: null };
  if (strike.type === 'ic') return { kind: 'ic', from: home, to: null };
  if (strike.type === 'cc') {
    const other = strike.cloudIds ? by(strike.cloudIds[1]) : strike.to ? above(bodies.filter((b) => b !== home), mercator(strike.to)) : null;
    if (other && other !== home) return { kind: 'cc', from: home, to: other };
  }
  return { kind: 'diffuse', from: home, to: null };
}

export function depthAt(b, p) {
  const { volume: v, lo, hi } = b, i = [v.nx, v.ny, v.nz].map((n, a) => Math.floor(((p[a] - lo[a]) / (hi[a] - lo[a])) * n));
  if (i[0] < 0 || i[1] < 0 || i[2] < 0 || i[0] >= v.nx || i[1] >= v.ny || i[2] >= v.nz) return -SDF_RANGE;
  return (v.data[((i[2] * v.ny + i[1]) * v.nx + i[0]) * 4] / 255 - 0.5) * 2 * SDF_RANGE;
}
const toCloud = (b, at) => { const x = (at.x - b.c.x) / b.radius, y = (at.y - b.c.y) / b.radius; return [x * b.axis[0] + y * b.axis[1], -x * b.axis[1] + y * b.axis[0]]; };
const toMap = (b, p) => ({ x: b.c.x + (p[0] * b.axis[0] - p[1] * b.axis[1]) * b.radius, y: b.c.y + (p[0] * b.axis[1] + p[1] * b.axis[0]) * b.radius, z: b.ground + p[2] * b.radius });

export const bodyPoint = toMap;

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
function jag(points, rand, amount, levels, flat = 0.6) {
  let amp = amount;
  for (let l = 0; l < levels; l++, amp *= 0.55) {
    const next = [points[0]];
    for (let i = 1; i < points.length; i++) { const a = points[i - 1], b = points[i], d = dist(a, b); next.push([0, 1, 2].map((k) => (a[k] + b[k]) / 2 + (rand() - 0.5) * amp * d * 2 * (k === 2 ? flat : 1)), b); }
    points = next;
  }
  return points;
}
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

function crawl(b, start, heading, rand, steps, length) {
  const pts = [start], floor = b.lo[2] + 0.05, step = length / steps; let p = start, d = heading;
  for (let i = 0; i < steps; i++) {
    const e = 0.03, s = depthAt(b, p), g = [0, 1, 2].map((k) => { const q = [...p], r = [...p]; q[k] += e; r[k] -= e; return depthAt(b, q) - depthAt(b, r); }), n = Math.hypot(...g) || 1;
    const pull = s < 0.004 ? 1.4 : s > 0.05 ? -0.9 : 0;
    d = d.map((v, k) => v * 0.95 + (rand() - 0.5) * 0.62 * (k === 2 ? 0.55 : 1) + (Math.hypot(...g) > 1e-4 ? (g[k] / n) * pull : k < 2 ? heading[k] * 0.25 : 0));
    const m = Math.hypot(...d) || 1; d = d.map((v) => v / m);
    p = p.map((v, k) => v + d[k] * step); p[2] = Math.min(b.hi[2] - 0.12, Math.max(floor, p[2]));
    pts.push(p);
  }
  return pts;
}

/**
 * Wo der Kanal eines Erdblitzes die Wolke erreicht. Am Rand liegt deren Unterseite höher als in der Mitte; steht der gelieferte Ort
 * neben dem Wolkenkörper, neigt sich der Kanal zu ihm hin. Verschoben wird nur dieses gestaltete obere Ende, nie der Fußpunkt.
 */
function entry(b, foot, top) {
  const H = b.hi[2] - b.lo[2], [cx, cy] = toCloud(b, foot), n = Math.hypot(cx, cy) || 1, low = b.zb + H * 0.07, inside = (x, y, z) => depthAt(b, [x, y, z]) > 0.012;
  const [ox, oy] = toCloud(b, { x: foot.x + top[0] * b.radius, y: foot.y + top[1] * b.radius });
  if (inside(ox, oy, low)) return null;
  let best = null;
  for (let s = 0; s <= Math.min(0.6, n); s += 0.04) for (let z = low; z < b.zb + H * 0.6; z += H * 0.03) {
    const cost = z - low + s * 0.8; if (best && cost >= best.cost) break;
    const x = ox - (cx / n) * s, y = oy - (cy / n) * s;
    if (inside(x, y, z)) { const m = toMap(b, [x, y, 0]); best = { cost, u: (m.x - foot.x) / b.radius, v: (m.y - foot.y) / b.radius, z: z + H * 0.03 }; break; }
  }
  return best;
}

export function planEffect(strike, bodies, { groundAt = () => 0, topHeight = 0 } = {}) {
  const choice = chooseEffect(strike, bodies), rand = rng(strike.seed), { kind, from: b } = choice;
  if (kind === 'none') return null;
  const base = { kind, illustrative: choice.sketch === true, soft: kind === 'diffuse', segments: [], lights: [], foot: null, bodies: [b, choice.to].filter(Boolean) };
  const light = (body, p, power) => ({ ...toMap(body, p), power });
  if (kind === 'cg') {
    const foot = mercator(choice.foot), z0 = groundAt(choice.foot), scale = b ? b.radius : topHeight, H = b ? b.hi[2] - b.lo[2] : 0;
    const top = [(rand() - 0.5) * 0.10, (rand() - 0.5) * 0.10, b ? (b.ground - z0) / scale + b.zb + H * 0.07 : 1];
    const up = b ? entry(b, foot, top) : null; if (up) { top[0] = up.u; top[1] = up.v; top[2] = (b.ground - z0) / scale + up.z; }
    const path = jag([top, [top[0] * 0.6 + (rand() - 0.5) * 0.06, top[1] * 0.6 + (rand() - 0.5) * 0.06, top[2] * 0.58], [0, 0, 0]], rand, 0.19, 5, 0.25);
    const segments = channel(path, rand, { forks: 8, forkLength: 0.42, drop: 1, floor: top[2] * 0.12, taper: 0.62 });
    const [cx, cy] = up ? toCloud(b, { x: foot.x + up.u * scale, y: foot.y + up.v * scale }) : b ? toCloud(b, foot) : [0, 0], lift = up ? up.z - b.zb - H * 0.07 : 0, [jx, jy] = up ? [0, 0] : top;
    return { ...base, segments, origin: { x: foot.x, y: foot.y, z: z0 }, scale, foot: { x: foot.x, y: foot.y, z: z0 }, reach: top[2],
      lights: b ? [light(b, [cx + jx, cy + jy, b.zb + H * 0.05 + lift], 0.55), light(b, [cx + 0.12 * (rand() - 0.5), cy + 0.10 * (rand() - 0.5), b.zb * 0.62 + lift], 0.40), light(b, [cx - 0.13, cy + 0.10, b.zb + H * 0.17 + lift], 0.45), light(b, [cx + 0.16, cy + 0.06, b.zb + H * 0.12 + lift], 0.35)] : [] };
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
  let z = b.lo[2] + H * (0.30 + 0.16 * rand());
  for (let i = 0; i < 24 && depthAt(b, [px, py, z]) < 0.01; i++) z = b.lo[2] + H * (0.5 - i * 0.02);
  const start = [px, py, z], turn = Math.atan2(py, px) + (rand() - 0.5) * 0.8;
  if (kind === 'diffuse') return { ...base, lights: [light(b, start, 1.7), light(b, [px + (rand() - 0.5) * 0.34, py + (rand() - 0.5) * 0.34, z + H * 0.16 * rand()], 1.2), light(b, [px + (rand() - 0.5) * 0.5, py + (rand() - 0.5) * 0.5, z - H * 0.08], 0.9)] };
  const arms = [crawl(b, start, [Math.cos(turn), Math.sin(turn), 0.1], rand, 12, 0.46 + 0.16 * rand()), crawl(b, start, [Math.cos(turn + 1.9), Math.sin(turn + 1.9), 0.25 * rand()], rand, 9, 0.30 + 0.12 * rand())];
  const O = toMap(b, start), rel = (p) => { const m = toMap(b, p); return [(m.x - O.x) / b.radius, (m.y - O.y) / b.radius, (m.z - O.z) / b.radius]; };
  const segments = arms.flatMap((arm, i) => channel(jag(arm.map(rel), rand, 0.22, 3), rand, { width: i ? 0.75 : 1, forks: i ? 4 : 6, forkLength: 0.34, taper: 0.3, floor: rel([px, py, b.lo[2] + 0.02])[2] }));
  return { ...base, segments, origin: O, scale: b.radius, lights: [light(b, start, 0.9), light(b, arms[0][5], 0.75), light(b, arms[0][10], 0.5), light(b, arms[1][7], 0.45)] };
}
