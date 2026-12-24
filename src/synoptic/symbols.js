// Darstellungsgeometrie der Synoptik für einen Kartenmaßstab: Beschriftungslücken, Frontsymbole und Windfiedern.
// Alle Abstände in Bildschirmpunkten; die Formen liegen in der Kartenebene und bleiben bei Drehung und Neigung richtig.
import { sampleField } from '../layers/wind.js';

const RAD = Math.PI / 180;
/** Lon/Lat ↔ Weltpunkte (Pixel bei diesem Zoom). */
export const projector = (zoom) => {
  const size = 512 * 2 ** zoom;
  return {
    to: ([lon, lat]) => [((lon + 180) / 360) * size, ((1 - Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2)) / Math.PI) / 2) * size],
    from: ([x, y]) => [(x / size) * 360 - 180, (2 * Math.atan(Math.exp(Math.PI * (1 - (2 * y) / size))) - Math.PI / 2) / RAD],
  };
};
/** Linie mit Bogenlängen; at(s) liefert Punkt und Richtung. */
export function measured(points) {
  const at = [0];
  for (let i = 1; i < points.length; i++) at.push(at[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const length = at.at(-1);
  const locate = (s) => {
    let lo = 0, hi = at.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (at[m] <= s) lo = m; else hi = m; }
    const seg = at[hi] - at[lo] || 1, t = (s - at[lo]) / seg, a = points[lo], b = points[hi];
    return { i: lo, p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], d: [(b[0] - a[0]) / seg, (b[1] - a[1]) / seg] };
  };
  const slice = (s0, s1) => { const a = locate(s0), b = locate(s1); return [a.p, ...points.slice(a.i + 1, b.i + 1), b.p]; };
  return { length, at: locate, slice };
}

/** Isobaren mit freien Stellen für ihre Zahl. Beschriftungen halten Abstand zueinander; bearing sorgt für aufrechte Zahlen. */
export function layoutIsobars(lines, { zoom, bearing = 0, spacing = 460, gap = 46, avoid = 78, blocked = [] }) {
  const pr = projector(zoom), taken = blocked.map((c) => pr.to(c)), segments = [], labels = [];
  for (const line of [...lines].sort((a, b) => b.points.length - a.points.length)) {
    const m = measured(line.points.map(pr.to));
    if (m.length < 14) continue;
    const cuts = [];
    if (m.length > 130) {
      const n = Math.max(1, Math.round(m.length / spacing));
      for (let i = 0; i < n; i++) {
        const want = ((i + 0.5) / n) * m.length;
        for (const shift of [0, 40, -40, 80, -80, 120, -120]) {
          const s = want + shift;
          if (s < gap || s > m.length - gap) continue;
          const hit = m.at(s), a = m.at(s - gap / 2).p, b = m.at(s + gap / 2).p;
          // Nur auf ruhigen Abschnitten beschriften und Abstand zu anderen Zahlen halten.
          if (Math.hypot(b[0] - a[0], b[1] - a[1]) < gap * 0.9 || taken.some((q) => Math.hypot(q[0] - hit.p[0], q[1] - hit.p[1]) < avoid)) continue;
          let turn = Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD, seen = ((turn - bearing + 540) % 360) - 180;
          if (seen > 90 || seen < -90) turn += 180;
          taken.push(hit.p); cuts.push(s); labels.push({ level: line.level, lngLat: pr.from(hit.p), rotate: turn });
          break;
        }
      }
    }
    cuts.sort((a, b) => a - b);
    let from = 0;
    for (const s of cuts) { segments.push({ level: line.level, points: m.slice(from, s - gap / 2).map(pr.from) }); from = s + gap / 2; }
    segments.push({ level: line.level, points: m.slice(from, m.length).map(pr.from) });
  }
  return { segments, labels };
}

/**
 * Frontsymbole. side = Seite, zu der die Front zieht (bei stationären Fronten: Seite der Kaltluft-Dreiecke).
 * Ohne gelieferte Seite entsteht nur eine neutrale Linie – die Richtung wird nicht geraten.
 */
export function layoutFront(front, { zoom, size = 9, spacing = 44 }) {
  const pr = projector(zoom), m = measured(front.coordinates.map(pr.to)), lines = [], shapes = [];
  const add = (kind, s, sign) => {
    const { p, d } = m.at(s), n = [-d[1] * sign, d[0] * sign]; // Weltpunkte: y nach unten, daher zeigt +n nach rechts
    const pts = [];
    if (kind === 'triangle') pts.push([p[0] - d[0] * size, p[1] - d[1] * size], [p[0] + n[0] * size * 1.55, p[1] + n[1] * size * 1.55], [p[0] + d[0] * size, p[1] + d[1] * size]);
    else for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI; pts.push([p[0] - Math.cos(a) * d[0] * size + Math.sin(a) * n[0] * size, p[1] - Math.cos(a) * d[1] * size + Math.sin(a) * n[1] * size]); }
    pts.push(pts[0]);
    return pts.map(pr.from);
  };
  const type = front.side ? front.type : 'neutral', sign = front.side === 'left' ? -1 : 1, count = Math.max(1, Math.floor(m.length / spacing)), pace = m.length / count;
  if (type === 'stationary') {
    for (let i = 0; i < count; i++) {
      const cold = i % 2 === 0, part = cold ? 'cold' : 'warm';
      lines.push({ part, points: m.slice(i * pace, (i + 1) * pace).map(pr.from) });
      if (m.length > spacing * 0.6) shapes.push({ part, points: add(cold ? 'triangle' : 'semicircle', (i + 0.5) * pace, cold ? sign : -sign) });
    }
  } else {
    lines.push({ part: type, points: front.coordinates });
    if (type !== 'neutral' && m.length > spacing * 0.6) for (let i = 0; i < count; i++) shapes.push({ part: type, points: add(type === 'cold' || (type === 'occluded' && i % 2 === 0) ? 'triangle' : 'semicircle', (i + 0.5) * pace, sign) });
  }
  return { lines, shapes };
}

/** Windfieder in Knoten: 50 = Wimpel, 10 = ganzer, 5 = halber Strich; auf 5 kn gerundet. */
export function barb(knots) {
  let rest = Math.round(knots / 5) * 5;
  const flags = Math.floor(rest / 50); rest -= flags * 50;
  const full = Math.floor(rest / 10); rest -= full * 10;
  return { calm: knots < 2.5, flags, full, half: rest / 5 };
}
export const KNOTS = 1.943844;
/** Stützstellen des Windfelds in festem Bildschirmabstand; Orte ohne Daten entfallen. */
export function layoutWind(wind, { zoom, spacing = 74, limit = 900 }) {
  const pr = projector(zoom), a = pr.to([wind.west, wind.north]), b = pr.to([wind.east, wind.south]), out = [];
  const step = Math.max(spacing, Math.sqrt(((b[0] - a[0]) * (b[1] - a[1])) / limit));
  // An festen Weltpunkten ausgerichtet, damit sich das Muster beim Verschieben nicht bewegt.
  for (let y = Math.ceil(a[1] / step) * step; y <= b[1]; y += step) for (let x = Math.ceil(a[0] / step) * step; x <= b[0]; x += step) {
    const lngLat = pr.from([x, y]), uv = sampleField(wind, lngLat[0], lngLat[1]);
    if (!uv) continue;
    const speed = Math.hypot(...uv);
    out.push({ lngLat, knots: speed * KNOTS, speed, fromDeg: (Math.atan2(-uv[0], -uv[1]) / RAD + 360) % 360, south: lngLat[1] < 0 });
  }
  return out;
}
