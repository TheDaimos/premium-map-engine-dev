// Niederschlagsfeld: reine Rechenfunktionen (ohne DOM) plus Bildlayer.
import { anchorId } from '../core/layer-manager.js';
import { ensureImage, chip } from './icons.js';

// Grid: { west, south, east, north, width, height, values: number[] (mm/h, Zeile 0 = Norden, null = keine Abdeckung), unit }

export const PRECIP_SCALE = Object.freeze([
  { min: 0.1, color: [150, 210, 250], alpha: 150, label: 'Spuren bis 0,5' },
  { min: 0.5, color: [80, 165, 240], alpha: 180, label: '0,5 – 2' },
  { min: 2, color: [30, 105, 215], alpha: 200, label: '2 – 5' },
  { min: 5, color: [40, 170, 90], alpha: 215, label: '5 – 10' },
  { min: 10, color: [245, 205, 45], alpha: 225, label: '10 – 25' },
  { min: 25, color: [240, 120, 30], alpha: 235, label: '25 – 50' },
  { min: 50, color: [200, 30, 100], alpha: 245, label: 'über 50' },
]);

export function colorFor(v) {
  if (v === null || v === undefined || !(v >= PRECIP_SCALE[0].min)) return null;
  let hit = PRECIP_SCALE[0];
  for (const s of PRECIP_SCALE) if (v >= s.min) hit = s;
  return hit;
}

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
});
/** Originalwert an einem Ort – unabhängig von der gewählten Darstellung. noEcho = im Raster vereinbarter Wert für „kein Echo“. */
export function cellAt(grid, [lon, lat]) {
  let x = lon; while (x < grid.west) x += 360; while (x > grid.east && x - 360 >= grid.west) x -= 360;
  const col = Math.floor(((x - grid.west) / (grid.east - grid.west)) * grid.width), row = Math.floor(((grid.north - lat) / (grid.north - grid.south)) * grid.height);
  if (col < 0 || row < 0 || col >= grid.width || row >= grid.height) return { state: 'outside', value: null, unit: grid.unit, col: null, row: null };
  const v = grid.values[row * grid.width + col];
  const state = v === null || v === undefined ? 'uncovered' : grid.noEcho !== undefined && v === grid.noEcho ? 'no-echo' : v === 0 ? 'zero' : v < PRECIP_SCALE[0].min ? 'below-threshold' : 'precipitation';
  return { state, value: state === 'uncovered' || state === 'no-echo' ? null : v, unit: grid.unit, col, row };
}

/** Fügt aneinandergrenzende Kacheln gleicher Auflösung zusammen, damit Saum und Übergänge keine Nahtkante bilden. Zuerst genannte Kacheln haben Vorrang. */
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

/** Tastet das Lat/Lon-Raster auf Mercator-Zeilen ab (nächster Nachbar, keine neuen Werte). */
export function toMercator(grid, scale = 8) {
  const w = grid.width * scale, h = grid.height * scale;
  const values = new Float32Array(w * h), mask = new Uint8Array(w * h);
  const y0 = mercY(grid.north), y1 = mercY(grid.south);
  for (let y = 0; y < h; y++) {
    const lat = latFromMercY(y0 + ((y1 - y0) * (y + 0.5)) / h);
    const row = Math.min(grid.height - 1, Math.max(0, Math.floor(((grid.north - lat) / (grid.north - grid.south)) * grid.height)));
    for (let x = 0; x < w; x++) {
      const v = grid.values[row * grid.width + Math.floor(x / scale)];
      if (v !== null && v !== undefined) { values[y * w + x] = v; mask[y * w + x] = 1; }
    }
  }
  return { width: w, height: h, values, mask };
}

/**
 * Geglättet (nur Darstellung): interpoliert zwischen den Zellmitten. Zellmitten behalten ihren Wert,
 * nasse Bildpunkte bleiben nass, die Abdeckung ist identisch mit dem Quellraster.
 */
export function toMercatorSmooth(grid, scale = 8) {
  const out = toMercatorValues(grid, scale), raw = toMercator(grid, scale), min = PRECIP_SCALE[0].min;
  for (let i = 0; i < out.values.length; i++) if (raw.values[i] >= min && out.values[i] < min) out.values[i] = min;
  return out;
}

/** Bilinear zwischen Zellmitten, nur innerhalb der Abdeckung; ohne neue Extremwerte (gewichtetes Mittel vorhandener Werte). */
export function toMercatorValues(grid, scale = 8) {
  const base = toMercator(grid, scale);
  const { width: w, height: h, values, mask } = base;
  const y0 = mercY(grid.north), y1 = mercY(grid.south);
  const at = (x, y) => (x < 0 || y < 0 || x >= grid.width || y >= grid.height ? null : grid.values[y * grid.width + x]);
  for (let y = 0; y < h; y++) {
    const gy = ((grid.north - latFromMercY(y0 + ((y1 - y0) * (y + 0.5)) / h)) / (grid.north - grid.south)) * grid.height - 0.5;
    const iy = Math.floor(gy), ty = gy - iy;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!mask[i]) continue;
      const gx = (x + 0.5) / scale - 0.5, ix = Math.floor(gx), tx = gx - ix;
      let sum = 0, weight = 0;
      for (const [dx, dy, k] of [[0, 0, (1 - tx) * (1 - ty)], [1, 0, tx * (1 - ty)], [0, 1, (1 - tx) * ty], [1, 1, tx * ty]]) {
        const v = at(ix + dx, iy + dy);
        if (v !== null && v !== undefined && k > 0) { sum += v * k; weight += k; }
      }
      if (!weight) continue;
      values[i] = sum / weight;
    }
  }
  return base;
}

/** Präzise: Quellraster unverändert eingefärbt. */
export function renderPrecise({ width, height, values, mask }) {
  const out = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < values.length; i++) {
    const c = mask[i] ? colorFor(values[i]) : null;
    if (c) out.set([c.color[0], c.color[1], c.color[2], c.alpha], i * 4);
  }
  return out;
}

function boxBlur(src, w, h, r) {
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length), n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    let s = 0;
    for (let x = -r; x < w + r; x++) {
      if (x + r < w) s += src[y * w + x + r];
      if (x - r - 1 >= 0) s -= src[y * w + x - r - 1];
      if (x >= 0 && x < w) tmp[y * w + x] = s / n;
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -r; y < h + r; y++) {
      if (y + r < h) s += tmp[(y + r) * w + x];
      if (y - r - 1 >= 0) s -= tmp[(y - r - 1) * w + x];
      if (y >= 0 && y < h) out[y * w + x] = s / n;
    }
  }
  return out;
}

/** Weich: Kern unverändert (Farbe und Deckung), außen ein auslaufender Saum. Nie in Gebiete ohne Abdeckung. */
export function renderSoft(field, { radius = 14 } = {}) {
  const { width: w, height: h, mask } = field;
  const core = renderPrecise(field);
  const planes = [0, 1, 2, 3].map(() => new Float32Array(w * h));
  for (let i = 0; i < w * h; i++) {
    const a = core[i * 4 + 3] / 255;
    for (let k = 0; k < 3; k++) planes[k][i] = core[i * 4 + k] * a;
    planes[3][i] = a;
  }
  const blurred = planes.map((p) => boxBlur(boxBlur(p, w, h, radius), w, h, radius));
  const out = new Uint8ClampedArray(core);
  for (let i = 0; i < w * h; i++) {
    if (!mask[i] || core[i * 4 + 3] > 0) continue;
    const a = blurred[3][i];
    if (a <= 0.004) continue;
    for (let k = 0; k < 3; k++) out[i * 4 + k] = blurred[k][i] / a;
    out[i * 4 + 3] = Math.min(165, 255 * (1 - (1 - a) ** 1.9) * 0.92);
  }
  return out;
}

const LOG = PRECIP_SCALE.map((c) => Math.log(c.min));
/** Farbe und Deckung mit weichen Klassenübergängen (nur in den äußeren 22 % jeder Klasse) und auslaufender schwächster Klasse. */
export function blendColor(v) {
  if (!(v >= PRECIP_SCALE[0].min)) return null;
  let i = PRECIP_SCALE.length - 1;
  while (v < PRECIP_SCALE[i].min) i--;
  const c = PRECIP_SCALE[i], next = PRECIP_SCALE[i + 1], before = PRECIP_SCALE[i - 1];
  const t = next ? (Math.log(v) - LOG[i]) / (LOG[i + 1] - LOG[i]) : 0.5, edge = 0.22;
  const ease = (x) => x * x * (3 - 2 * x);
  let other = c, k = 0;
  if (next && t > 1 - edge) { other = next; k = 0.5 * ease((t - 1 + edge) / edge); } else if (before && t < edge) { other = before; k = 0.5 * ease((edge - t) / edge); }
  const alpha = i === 0 ? 52 + (c.alpha - 52) * Math.min(1, t * 1.15) ** 0.85 : c.alpha + (other.alpha - c.alpha) * k;
  return [...c.color.map((x, n) => x + (other.color[n] - x) * k), alpha];
}

/** Geglättete Darstellung: weiche Klassenkanten, schwache Ränder laufen aus. Nie in Gebiete ohne Abdeckung. */
export function renderSmooth({ width: w, height: h, values, mask }, { radius = 3 } = {}) {
  const planes = [0, 1, 2, 3, 4].map(() => new Float32Array(w * h));
  for (let i = 0; i < w * h; i++) {
    if (!mask[i]) continue;
    planes[4][i] = 1;
    const c = blendColor(values[i]);
    if (!c) continue;
    const a = c[3] / 255;
    for (let k = 0; k < 3; k++) planes[k][i] = c[k] * a;
    planes[3][i] = a;
  }
  // Gewichtet mit der Abdeckung: am Rand einer Datenlücke wird nicht ins Leere gemittelt.
  const b = planes.map((p) => boxBlur(boxBlur(p, w, h, radius), w, h, radius)), out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    if (!mask[i] || b[3][i] < 0.004) continue;
    for (let k = 0; k < 3; k++) out[i * 4 + k] = b[k][i] / b[3][i];
    out[i * 4 + 3] = (b[3][i] / b[4][i]) * 255;
  }
  return out;
}

/** Schraffur über Bereichen ohne Abdeckung, damit „keine Daten“ nicht wie „trocken“ aussieht. */
export function renderNoData({ width, height, mask }) {
  const out = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!mask[y * width + x]) out.set([128, 128, 140, (x + y) % 12 < 3 ? 110 : 45], (y * width + x) * 4);
  }
  return out;
}

function toDataUrl(rgba, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').putImageData(new ImageData(rgba, w, h), 0, 0);
  return c.toDataURL('image/png');
}

const corners = (g) => [[g.west, g.north], [g.east, g.north], [g.east, g.south], [g.west, g.south]];

/** Beschriftungspunkte in Bereichen ohne Abdeckung (Gitter über dem Raster). */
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

export const precipitationLayer = {
  slot: 'field',
  mount({ map, id, before, data: first, options }) {
    let opacity = 1, visible = true, dim = 1;
    const whole = (d) => (d?.tiles ? mergeGrids(d.tiles) : d);
    let data = whole(first);
    const render = (grid, opts) => {
      validateGrid(grid);
      const scale = opts.scale ?? Math.min(8, Math.max(2, Math.floor(1100 / Math.max(grid.width, grid.height))));
      const field = opts.mode === 'smooth' ? toMercatorSmooth(grid, scale) : toMercator(grid, scale);
      const rgba = opts.mode === 'precise' ? renderPrecise(field) : opts.mode === 'smooth' ? renderSmooth(field, { radius: Math.max(2, Math.round(scale * 0.6)) }) : renderSoft(field, { radius: opts.radius ?? Math.max(6, Math.round(scale * 2.1)) });
      const gaps = renderNoData(field);
      for (let i = 3; i < rgba.length; i += 4) if (!field.mask[(i - 3) / 4]) rgba.set(gaps.subarray(i - 3, i + 1), i - 3);
      return { url: toDataUrl(rgba, field.width, field.height), coordinates: corners(grid) };
    };
    const paint = () => 0.86 * opacity * dim;
    const labelId = `${id}-nodata`;
    ensureImage(map, 'pme-chip-nodata', () => chip(['Keine Daten'], '#9aa4b0'));
    map.addSource(id, { type: 'image', ...render(data, options) });
    map.addLayer({ id, type: 'raster', source: id, paint: { 'raster-opacity': paint(), 'raster-fade-duration': 0, 'raster-resampling': resampling(options.mode) } }, before);
    map.addSource(labelId, { type: 'geojson', data: noDataPoints(data) });
    map.addLayer({ id: labelId, type: 'symbol', source: labelId, layout: { 'icon-image': 'pme-chip-nodata', 'icon-padding': 90 } }, map.getLayer(anchorId('label')) ? anchorId('label') : before);
    return {
      layerIds: [id, labelId], slotOf: { [labelId]: 'label' }, selectable: [],
      setVisible(v) { visible = v; for (const l of [id, labelId]) map.setLayoutProperty(l, 'visibility', v ? 'visible' : 'none'); },
      setOpacity(k) { opacity = k; map.setPaintProperty(id, 'raster-opacity', paint()); map.setPaintProperty(labelId, 'icon-opacity', k); },
      // Unter Warnflächen tritt der Niederschlag zurück.
      context({ warnings }) { dim = warnings ? 0.72 : 1; if (map.getLayer(id)) map.setPaintProperty(id, 'raster-opacity', paint()); },
      /** Originalwert der Zelle, nie der interpolierte Bildwert. */
      inspect: (lngLat) => ({ kind: 'precipitation', ...cellAt(data, lngLat) }),
      update(next, opts) {
        const grid = data = whole(next);
        map.getSource(id).updateImage(render(grid, opts));
        map.getSource(labelId).setData(noDataPoints(grid));
        map.setPaintProperty(id, 'raster-resampling', resampling(opts.mode));
        this.setVisible(visible);
      },
      remove() { for (const l of [id, labelId]) { if (map.getLayer(l)) map.removeLayer(l); if (map.getSource(l)) map.removeSource(l); } },
    };
  },
};
