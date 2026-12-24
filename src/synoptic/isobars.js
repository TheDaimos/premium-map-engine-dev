// Isolinien aus einem Rasterfeld (Marching Squares) und Druckzentren. Reine Rechnung, keine Karte.
const ok = (v) => v !== null && v !== undefined;

/** Isolinien aller Stufen. Zellen mit fehlender Ecke bleiben leer, Sattelpunkte entscheidet der Zellmittelwert. */
export function isolines(field, { step = 4, base = 0, closed360 = field.east - field.west >= 359.99 } = {}) {
  if (!(step > 0)) throw new RangeError('Schrittweite muss positiv sein');
  const { width: w, height: h, values } = field, dx = (field.east - field.west) / w, dy = (field.north - field.south) / h;
  let lo = Infinity, hi = -Infinity;
  for (const v of values) if (ok(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const out = [], columns = closed360 ? w : w - 1;
  if (!(hi > lo)) return out; // Plateau: keine Linie
  for (let n = Math.ceil((lo - base) / step); base + n * step <= hi; n++) {
    const level = base + n * step, links = new Map(), segments = [];
    const point = new Map();
    const edge = (key, x0, y0, a, x1, y1, b) => { if (!point.has(key)) { const t = (level - a) / (b - a); point.set(key, [field.west + (x0 + (x1 - x0) * t + 0.5) * dx, field.north - (y0 + (y1 - y0) * t + 0.5) * dy]); } return key; };
    for (let y = 0; y < h - 1; y++) for (let x = 0; x < columns; x++) {
      const xr = (x + 1) % w, a = values[y * w + x], b = values[y * w + xr], c = values[(y + 1) * w + xr], d = values[(y + 1) * w + x];
      if (!ok(a) || !ok(b) || !ok(c) || !ok(d)) continue;
      const code = (a >= level ? 8 : 0) | (b >= level ? 4 : 0) | (c >= level ? 2 : 0) | (d >= level ? 1 : 0);
      if (code === 0 || code === 15) continue;
      const T = () => edge(`h${x},${y}`, x, y, a, x + 1, y, b), B = () => edge(`h${x},${y + 1}`, x, y + 1, d, x + 1, y + 1, c), L = () => edge(`v${x},${y}`, x, y, a, x, y + 1, d), Rr = () => edge(`v${closed360 && x + 1 === w ? w : x + 1},${y}`, x + 1, y, b, x + 1, y + 1, c);
      const add = (p, q) => segments.push([p, q]), mid = (a + b + c + d) / 4 >= level;
      if (code === 5) mid ? (add(L(), T()), add(B(), Rr())) : (add(L(), B()), add(T(), Rr()));
      else if (code === 10) mid ? (add(T(), Rr()), add(L(), B())) : (add(L(), T()), add(B(), Rr()));
      else if (code === 1 || code === 14) add(L(), B()); else if (code === 2 || code === 13) add(B(), Rr()); else if (code === 4 || code === 11) add(T(), Rr());
      else if (code === 7 || code === 8) add(L(), T()); else if (code === 3 || code === 12) add(L(), Rr()); else add(T(), B());
    }
    for (const s of segments) for (const k of s) { if (!links.has(k)) links.set(k, []); links.get(k).push(s); }
    const used = new Set();
    const walk = (start) => {
      const line = [start]; let at = start;
      for (;;) {
        const s = links.get(at).find((q) => !used.has(q));
        if (!s) return line;
        used.add(s); at = s[0] === at ? s[1] : s[0]; line.push(at);
      }
    };
    const emit = (keys) => { const pts = keys.map((k) => point.get(k)).filter((p, i, all) => !i || Math.abs(p[0] - all[i - 1][0]) + Math.abs(p[1] - all[i - 1][1]) > 1e-9); if (pts.length > 1) out.push({ level, closed: keys.length > 3 && keys[0] === keys.at(-1), points: pts }); };
    for (const [k, s] of links) if (s.length === 1 && !used.has(s[0])) emit(walk(k)); // offene Linien zuerst
    for (const s of segments) if (!used.has(s)) emit(walk(s[0]));
  }
  return out;
}

/** Eckenschneiden (Chaikin): optische Glättung, Abweichung höchstens ein Viertel einer Gitterzelle. */
export function smoothLine(points, closed, rounds = 2) {
  let p = points;
  for (let r = 0; r < rounds && p.length > 2; r++) {
    const out = closed ? [] : [p[0]];
    for (let i = 0; i < p.length - 1; i++) { const [a, b] = [p[i], p[i + 1]]; out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); }
    if (closed) out.push(out[0]); else out.push(p.at(-1));
    p = out;
  }
  return p;
}

/**
 * Hoch- und Tiefzentren aus dem Feld: Extremwert im Umkreis, gegenüber dem Rand des Umkreises um mindestens
 * `prominence` abgesetzt, nicht am Feldrand und nicht neben fehlenden Werten. Ergebnis ist als abgeleitet gekennzeichnet.
 */
export function deriveCenters(field, { radiusDeg = 4, prominence = 2 } = {}) {
  const { width: w, height: h, values } = field, dx = (field.east - field.west) / w, dy = (field.north - field.south) / h, out = [];
  for (let y = 1; y < h - 1; y++) {
    const lat = field.north - (y + 0.5) * dy, ry = Math.ceil(radiusDeg / dy), rx = Math.ceil(radiusDeg / dx / Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
    if (y < ry || y >= h - ry) continue;
    for (let x = rx; x < w - rx; x++) {
      const v = values[y * w + x];
      if (!ok(v)) continue;
      let top = true, low = true, sum = 0, n = 0;
      for (let j = -ry; j <= ry && (top || low); j++) for (let i = -rx; i <= rx; i++) {
        const d = Math.hypot(i / rx, j / ry); if (d > 1 || (!i && !j)) continue;
        const q = values[(y + j) * w + x + i];
        if (!ok(q)) { top = low = false; break; }
        const earlier = j < 0 || (j === 0 && i < 0); // gleiche Werte: nur der erste zählt
        if (q > v || (q === v && earlier)) top = false;
        if (q < v || (q === v && earlier)) low = false;
        if (d > 0.82) { sum += q; n++; }
      }
      const ring = n ? sum / n : v;
      if ((top && v - ring >= prominence) || (low && ring - v >= prominence)) out.push({ id: `abgeleitet-${top ? 'H' : 'L'}-${x}-${y}`, type: top ? 'H' : 'L', lngLat: [field.west + (x + 0.5) * dx, lat], hPa: Math.round(v * 10) / 10, derived: true });
    }
  }
  return out;
}
