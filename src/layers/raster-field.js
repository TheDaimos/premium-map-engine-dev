import { anchorId } from '../core/layer-manager.js';
import { ensureImage, chip } from './icons.js';


export const PRECIP_SCALE = Object.freeze([
  { min: 0.1, color: [150, 210, 250], alpha: 150, label: 'Spuren bis 0,5' },
  { min: 0.5, color: [80, 165, 240], alpha: 180, label: '0,5 – 2' },
  { min: 2, color: [30, 105, 215], alpha: 200, label: '2 – 5' },
  { min: 5, color: [40, 170, 90], alpha: 215, label: '5 – 10' },
  { min: 10, color: [245, 205, 45], alpha: 225, label: '10 – 25' },
  { min: 25, color: [240, 120, 30], alpha: 235, label: '25 – 50' },
  { min: 50, color: [200, 30, 100], alpha: 245, label: 'über 50' },
]);

export function validateGrid(g) {
  if (!g || !(g.east > g.west) || !(g.north > g.south) || g.values?.length !== g.width * g.height) throw new TypeError('Ungültiges Niederschlagsraster');
  if (![g.west, g.east, g.south, g.north].every(Number.isFinite) || g.north > 90 || g.south < -90 || g.east - g.west > 360) throw new TypeError('Niederschlagsraster: Ausdehnung ungültig');
  if (g.unit !== 'mm/h') throw new TypeError(`Niederschlagsraster erwartet mm/h, erhalten: ${g.unit}. Summen (mm) nicht als Rate darstellen.`);
  for (const v of g.values) if (v !== null && v !== undefined && !Number.isFinite(v)) throw new TypeError(`Niederschlagsraster: unzulässiger Wert ${v}`);
  return g;
}

/** Zustände einer Zelle. „Nicht gemessen“ und „kein Echo“ sind keine Aussage „trocken“. */
export const CELL_STATES = Object.freeze({
  outside: 'außerhalb des Rasters', uncovered: 'keine Messung', 'no-echo': 'kein Echo', zero: '0 mm/h', 'below-threshold': 'unter der Darstellungsschwelle', precipitation: 'Niederschlag',
  class: 'Niederschlagsklasse laut Anbieter', unclassified: 'Farbe nicht in der Legende', transparent: 'kein Echo oder keine Messung (nicht unterscheidbar)', loading: 'Kachel noch nicht geladen',
});
export function cellAt(grid, [lon, lat]) {
  let x = lon; while (x < grid.west) x += 360; while (x > grid.east && x - 360 >= grid.west) x -= 360;
  const col = Math.floor(((x - grid.west) / (grid.east - grid.west)) * grid.width), row = Math.floor(((grid.north - lat) / (grid.north - grid.south)) * grid.height);
  if (col < 0 || row < 0 || col >= grid.width || row >= grid.height) return { state: 'outside', value: null, unit: grid.unit, col: null, row: null };
  const v = grid.values[row * grid.width + col];
  const state = v === null || v === undefined ? 'uncovered' : grid.noEcho !== undefined && v === grid.noEcho ? 'no-echo' : v === 0 ? 'zero' : v < PRECIP_SCALE[0].min ? 'below-threshold' : 'precipitation';
  return { state, value: state === 'uncovered' || state === 'no-echo' ? null : v, unit: grid.unit, col, row };
}

export function mergeGrids(tiles) {
  if (!tiles?.length) throw new TypeError('Keine Kacheln');
  for (const t of tiles) validateGrid(t);
  const dx = (tiles[0].east - tiles[0].west) / tiles[0].width, dy = (tiles[0].north - tiles[0].south) / tiles[0].height;
  const west = Math.min(...tiles.map((t) => t.west)), east = Math.max(...tiles.map((t) => t.east)), south = Math.min(...tiles.map((t) => t.south)), north = Math.max(...tiles.map((t) => t.north));
  const width = Math.round((east - west) / dx), height = Math.round((north - south) / dy), values = new Array(width * height).fill(null);
  for (const t of [...tiles].reverse()) {
    const c = (t.west - west) / dx, r = (north - t.north) / dy;
    if (Math.abs((t.east - t.west) / t.width - dx) > dx * 1e-6 || Math.abs((t.north - t.south) / t.height - dy) > dy * 1e-6 || Math.abs(c - Math.round(c)) > 1e-3 || Math.abs(r - Math.round(r)) > 1e-3) throw new TypeError('Kacheln passen nicht auf ein gemeinsames Raster');
    for (let y = 0; y < t.height; y++) for (let x = 0; x < t.width; x++) { const v = t.values[y * t.width + x]; if (v !== null && v !== undefined) values[(Math.round(r) + y) * width + Math.round(c) + x] = v; }
  }
  return { west, east, south, north, width, height, values, unit: tiles[0].unit, ...(tiles[0].noEcho !== undefined ? { noEcho: tiles[0].noEcho } : {}) };
}

const mercY = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const latFromMercY = (y) => (Math.atan(Math.exp(y)) * 360) / Math.PI - 90;

export function toMercator(grid, scale = 8) {
  const w = grid.width * scale, h = grid.height * scale, values = new Float32Array(w * h), mask = new Uint8Array(w * h), rows = rowsOf(grid, h);
  for (let y = 0, i = 0; y < h; y++) {
    const row = Math.min(grid.height - 1, Math.max(0, Math.floor(rows[y]))) * grid.width;
    for (let x = 0; x < grid.width; x++) {
      const v = grid.values[row + x], known = v !== null && v !== undefined;
      for (let n = 0; n < scale; n++, i++) if (known) { values[i] = v; mask[i] = 1; }
    }
  }
  return { width: w, height: h, values, mask };
}
function rowsOf(grid, h) {
  const y0 = mercY(grid.north), y1 = mercY(grid.south);
  return Float64Array.from({ length: h }, (_, y) => ((grid.north - latFromMercY(y0 + ((y1 - y0) * (y + 0.5)) / h)) / (grid.north - grid.south)) * grid.height);
}

/** Bilinear zwischen Zellmitten, nur innerhalb der Abdeckung; ohne neue Extremwerte (gewichtetes Mittel vorhandener Werte). */
export function toMercatorValues(grid, scale = 8) {
  const base = toMercator(grid, scale), { width: w, height: h, values, mask } = base, rows = rowsOf(grid, h), W = grid.width, H = grid.height;
  const P = W + 2, raw = new Float32Array(P * (H + 2)), known = new Float32Array(P * (H + 2));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = grid.values[y * W + x]; if (v !== null && v !== undefined) { const j = (y + 1) * P + x + 1; raw[j] = v; known[j] = 1; } }
  for (let y = 0, i = 0; y < h; y++) {
    const gy = rows[y] - 0.5, iy = Math.min(H, Math.max(-1, Math.floor(gy))), ty = Math.min(1, Math.max(0, gy - iy));
    for (let x = 0; x < w; x++, i++) {
      if (!mask[i]) continue;
      const gx = (x + 0.5) / scale - 0.5, ix = Math.floor(gx), tx = gx - ix, j = (iy + 1) * P + ix + 1;
      const a = (1 - tx) * (1 - ty) * known[j], b = tx * (1 - ty) * known[j + 1], c = (1 - tx) * ty * known[j + P], d = tx * ty * known[j + P + 1], sum = a + b + c + d;
      if (sum) values[i] = (raw[j] * a + raw[j + 1] * b + raw[j + P] * c + raw[j + P + 1] * d) / sum;
    }
  }
  return base;
}
export function toMercatorSmooth(grid, scale = 8) {
  const out = toMercatorValues(grid, scale), raw = toMercator(grid, scale).values, min = PRECIP_SCALE[0].min;
  for (let i = 0; i < raw.length; i++) if (raw[i] >= min && out.values[i] < min) out.values[i] = min;
  return out;
}

const pack = (r, g, b, a) => ((a << 24) | (b << 16) | (g << 8) | r) >>> 0, INKS = PRECIP_SCALE.map((s) => pack(...s.color, s.alpha));
export function renderPrecise({ width, height, values, mask }) {
  const out = new Uint32Array(width * height), n = INKS.length;
  for (let i = 0; i < out.length; i++) {
    const v = values[i];
    if (!mask[i] || !(v >= PRECIP_SCALE[0].min)) continue;
    let k = n - 1; while (v < PRECIP_SCALE[k].min) k--;
    out[i] = INKS[k];
  }
  return new Uint8ClampedArray(out.buffer);
}

function blur(src, w, h, r) {
  let a = src, b = new Float32Array(src.length); const k = 1 / (2 * r + 1), sum = new Float32Array(w);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) {
      const o = y * w; let s = 0;
      for (let x = 0; x < Math.min(r, w); x++) s += a[o + x];
      for (let x = 0; x < w; x++) { if (x + r < w) s += a[o + x + r]; if (x - r - 1 >= 0) s -= a[o + x - r - 1]; b[o + x] = s * k; }
    }
    if (a === src) a = new Float32Array(src.length);
    sum.fill(0);
    for (let y = 0; y < Math.min(r, h); y++) for (let x = 0, o = y * w; x < w; x++) sum[x] += b[o + x];
    for (let y = 0; y < h; y++) {
      const add = (y + r) * w, sub = (y - r - 1) * w, o = y * w;
      if (y + r < h) for (let x = 0; x < w; x++) sum[x] += b[add + x];
      if (sub >= 0) for (let x = 0; x < w; x++) sum[x] -= b[sub + x];
      for (let x = 0; x < w; x++) a[o + x] = sum[x] * k;
    }
  }
  return a;
}

/** Weicher Saum: Der Kern bleibt Bildpunkt für Bildpunkt gleich, Gebiete ohne Abdeckung bleiben frei. */
export function addHalo(core, mask, w, h, radius) {
  const k = radius >= 20 ? 4 : radius >= 6 ? 2 : 1, W = Math.ceil(w / k), H = Math.ceil(h / k), planes = [0, 1, 2, 3].map(() => new Float32Array(W * H)), area = 1 / (255 * k * k);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0, o = Math.floor(y / k) * W; x < w; x++, i += 4) {
    const a = core[i + 3] * area;
    if (a) { const j = o + Math.floor(x / k); planes[0][j] += core[i] * a; planes[1][j] += core[i + 1] * a; planes[2][j] += core[i + 2] * a; planes[3][j] += a; }
  }
  const [r, g, b, a] = planes.map((p) => blur(p, W, H, Math.max(1, Math.round(radius / k)))), out = new Uint8ClampedArray(core), curve = Uint8ClampedArray.from({ length: 1025 }, (_, i) => Math.min(165, 255 * (1 - (1 - i / 1024) ** 1.9) * 0.92));
  for (let y = 0, i = 0; y < h; y++) {
    const gy = Math.max(0, Math.min(H - 1.001, (y + 0.5) / k - 0.5)), iy = Math.floor(gy), ty = gy - iy, dy = iy + 1 < H ? W : 0;
    for (let x = 0; x < w; x++, i++) {
      if (!mask[i] || core[i * 4 + 3]) continue;
      const gx = Math.max(0, Math.min(W - 1.001, (x + 0.5) / k - 0.5)), ix = Math.floor(gx), tx = gx - ix, j = iy * W + ix, dx = ix + 1 < W ? 1 : 0;
      const p = (1 - tx) * (1 - ty), q = tx * (1 - ty), s = (1 - tx) * ty, t = tx * ty, at = (f) => f[j] * p + f[j + dx] * q + f[j + dy] * s + f[j + dy + dx] * t, cover = at(a);
      if (cover <= 0.004) continue;
      const m = i * 4; out[m] = at(r) / cover; out[m + 1] = at(g) / cover; out[m + 2] = at(b) / cover; out[m + 3] = curve[Math.min(1024, Math.round(cover * 1024))];
    }
  }
  return out;
}
export const renderSoft = (field, { radius = 14 } = {}) => addHalo(renderPrecise(field), field.mask, field.width, field.height, radius);

const LOG = PRECIP_SCALE.map((c) => Math.log(c.min));
/** Weiche Klassenübergänge nur in den äußeren 22 % jeder Klasse. */
export function blendColor(v) {
  if (!(v >= PRECIP_SCALE[0].min)) return null;
  let i = PRECIP_SCALE.length - 1;
  while (v < PRECIP_SCALE[i].min) i--;
  const c = PRECIP_SCALE[i], next = PRECIP_SCALE[i + 1], before = PRECIP_SCALE[i - 1];
  const t = next ? (Math.log(v) - LOG[i]) / (LOG[i + 1] - LOG[i]) : 0.5, edge = 0.22, ease = (x) => x * x * (3 - 2 * x);
  let other = c, k = 0;
  if (next && t > 1 - edge) { other = next; k = 0.5 * ease((t - 1 + edge) / edge); } else if (before && t < edge) { other = before; k = 0.5 * ease((edge - t) / edge); }
  const alpha = i === 0 ? 52 + (c.alpha - 52) * Math.min(1, t * 1.15) ** 0.85 : c.alpha + (other.alpha - c.alpha) * k;
  return [...c.color.map((x, n) => x + (other.color[n] - x) * k), alpha];
}
const LUT = Float32Array.from({ length: 2049 * 4 }, () => 0), LOG0 = LOG[0], SPAN = 2048 / (Math.log(100) - LOG0);
for (let i = 0; i <= 2048; i++) { const c = blendColor(Math.exp(LOG0 + i / SPAN) * (1 + 1e-9)), a = c[3] / 255; LUT.set([c[0] * a, c[1] * a, c[2] * a, a], i * 4); }

export function renderSmooth({ width: w, height: h, values, mask }, { radius = 3 } = {}) {
  const planes = [0, 1, 2, 3, 4].map(() => new Float32Array(w * h)), min = PRECIP_SCALE[0].min;
  for (let i = 0; i < w * h; i++) {
    if (!mask[i]) continue;
    planes[4][i] = 1;
    if (!(values[i] >= min)) continue;
    const j = Math.min(2048, Math.round((Math.log(values[i]) - LOG0) * SPAN)) * 4;
    planes[0][i] = LUT[j]; planes[1][i] = LUT[j + 1]; planes[2][i] = LUT[j + 2]; planes[3][i] = LUT[j + 3];
  }
  // Gewichtet mit der Abdeckung: am Rand einer Datenlücke wird nicht ins Leere gemittelt.
  const [r, g, b, a, cover] = planes.map((p) => blur(p, w, h, radius)), out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0, m = 0; i < w * h; i++, m += 4) if (mask[i] && a[i] >= 0.004) { out[m] = r[i] / a[i]; out[m + 1] = g[i] / a[i]; out[m + 2] = b[i] / a[i]; out[m + 3] = (a[i] / cover[i]) * 255; }
  return out;
}

/** Schraffur, damit „keine Daten“ nicht wie „trocken“ aussieht. */
export function renderNoData({ width, height, mask }, out = new Uint8ClampedArray(width * height * 4)) {
  const px = new Uint32Array(out.buffer), on = pack(128, 128, 140, 110), off = pack(128, 128, 140, 45);
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) if (!mask[i]) px[i] = (x + y) % 12 < 3 ? on : off;
  return out;
}

const corners = (g) => [[g.west, g.north], [g.east, g.north], [g.east, g.south], [g.west, g.south]];

export function noDataPoints(grid, stepLon = 1.4, stepLat = 0.85) {
  const out = [];
  for (let lat = grid.south + stepLat / 2; lat < grid.north; lat += stepLat) {
    for (let lon = grid.west + stepLon / 2; lon < grid.east; lon += stepLon) {
      const x = Math.floor(((lon - grid.west) / (grid.east - grid.west)) * grid.width);
      const y = Math.floor(((grid.north - lat) / (grid.north - grid.south)) * grid.height);
      const v = grid.values[y * grid.width + x];
      if (v === null || v === undefined) out.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] }, properties: {} });
    }
  }
  return { type: 'FeatureCollection', features: out };
}

const resampling = (mode) => (mode === 'precise' ? 'nearest' : 'linear');

export function imageSource(map, id) {
  const canvas = document.createElement('canvas');
  return {
    set(rgba, width, height, bounds) {
      canvas.width = width; canvas.height = height; canvas.getContext('2d').putImageData(new ImageData(rgba, width, height), 0, 0);
      const source = map.getSource(id), coordinates = corners(bounds);
      if (!source) return { type: 'canvas', canvas, coordinates, animate: false };
      source.setCoordinates(coordinates); source.play(); source.pause();
      return source;
    },
  };
}

export const precipitationLayer = {
  slot: 'field',
  mount({ map, id, before, data: first, options }) {
    let opacity = 1, visible = true, dim = 1;
    const whole = (d) => (d?.tiles ? mergeGrids(d.tiles) : d), image = imageSource(map, id);
    let data = whole(first);
    const render = (grid, opts) => {
      validateGrid(grid);
      const scale = opts.scale ?? Math.min(8, Math.max(2, Math.floor(1100 / Math.max(grid.width, grid.height))));
      const field = opts.mode === 'smooth' ? toMercatorSmooth(grid, scale) : toMercator(grid, scale);
      const rgba = opts.mode === 'precise' ? renderPrecise(field) : opts.mode === 'smooth' ? renderSmooth(field, { radius: Math.max(2, Math.round(scale * 0.6)) }) : renderSoft(field, { radius: opts.radius ?? Math.max(6, Math.round(scale * 2.1)) });
      return image.set(renderNoData(field, rgba), field.width, field.height, grid);
    };
    const paint = () => 0.86 * opacity * dim;
    const labelId = `${id}-nodata`;
    ensureImage(map, 'pme-chip-nodata', () => chip(['Keine Daten'], '#9aa4b0'));
    map.addSource(id, render(data, options));
    map.addLayer({ id, type: 'raster', source: id, paint: { 'raster-opacity': paint(), 'raster-fade-duration': 0, 'raster-resampling': resampling(options.mode) } }, before);
    map.addSource(labelId, { type: 'geojson', data: noDataPoints(data) });
    map.addLayer({ id: labelId, type: 'symbol', source: labelId, layout: { 'icon-image': 'pme-chip-nodata', 'icon-padding': 90 } }, map.getLayer(anchorId('label')) ? anchorId('label') : before);
    return {
      layerIds: [id, labelId], slotOf: { [labelId]: 'label' }, selectable: [],
      setVisible(v) { visible = v; for (const l of [id, labelId]) map.setLayoutProperty(l, 'visibility', v ? 'visible' : 'none'); },
      setOpacity(k) { opacity = k; map.setPaintProperty(id, 'raster-opacity', paint()); map.setPaintProperty(labelId, 'icon-opacity', k); },
      context({ warnings }) { dim = warnings ? 0.72 : 1; if (map.getLayer(id)) map.setPaintProperty(id, 'raster-opacity', paint()); },
      inspect: (lngLat) => ({ kind: 'precipitation', ...cellAt(data, lngLat) }),
      update(next, opts) {
        const grid = data = whole(next);
        render(grid, opts);
        map.getSource(labelId).setData(noDataPoints(grid));
        map.setPaintProperty(id, 'raster-resampling', resampling(opts.mode));
        this.setVisible(visible);
      },
      remove() { for (const l of [id, labelId]) { if (map.getLayer(l)) map.removeLayer(l); if (map.getSource(l)) map.removeSource(l); } },
    };
  },
};
