// Synoptische Karte: Isobaren, Druckzentren, Fronten, Wind und Temperatur aus einem gelieferten Analyse- oder Prognosefeld.
import { featureCollection, feature } from '../core/geo.js';
import { anchorId } from '../core/layer-manager.js';
import { bind, geojson, setData } from './base.js';
import { ensureImage, textImage, barbIcon, pressureIcon } from './icons.js';
import { normalizeFrame, FRONT_TYPES } from '../synoptic/frame.js';
import { isolines, smoothLine, deriveCenters } from '../synoptic/isobars.js';
import { layoutIsobars, layoutFront, layoutWind, barb } from '../synoptic/symbols.js';
import { toMercatorValues } from './raster-field.js';

export const SYNOPTIC_DEFAULTS = Object.freeze({ step: 4, isobars: true, centers: true, fronts: true, wind: 'barbs', temperature: false, letters: 'de' });
const INK = { light: { line: '#3f4957', major: '#1c2531', text: '#26303d', halo: '#f4f6f8', high: '#15308f', low: '#b01818', wind: '#5b6472', neutral: '#5d6470' }, dark: { line: '#c9d9ea', major: '#ffffff', text: '#f2f7fc', halo: '#0b1622', high: '#8fc1ff', low: '#ff8f86', wind: '#b9cde0', neutral: '#b5bdc6' } };

/** Temperaturstufen in °C: kalt violett/blau, um 0 °C hell, warm gelb/rot. */
export const TEMPERATURE_SCALE = Object.freeze([[-30, [92, 40, 148]], [-20, [66, 72, 190]], [-10, [62, 136, 220]], [-2, [140, 203, 238]], [0, [214, 236, 244]], [2, [186, 226, 190]], [10, [122, 193, 108]], [18, [236, 214, 92]], [25, [241, 154, 62]], [32, [216, 70, 50]], [40, [138, 22, 58]]]);
export function temperatureColor(v) {
  const s = TEMPERATURE_SCALE;
  if (v <= s[0][0]) return s[0][1]; if (v >= s.at(-1)[0]) return s.at(-1)[1];
  const i = s.findIndex(([t]) => t > v), [t0, a] = s[i - 1], [t1, b] = s[i], k = (v - t0) / (t1 - t0);
  return a.map((x, n) => Math.round(x + (b[n] - x) * k));
}
function temperatureImage(field) {
  const scale = Math.min(8, Math.max(1, Math.floor(900 / Math.max(field.width, field.height)))), m = toMercatorValues(field, scale), rgba = new Uint8ClampedArray(m.width * m.height * 4);
  for (let i = 0; i < m.values.length; i++) if (m.mask[i]) rgba.set([...temperatureColor(m.values[i]), 255], i * 4);
  const c = document.createElement('canvas'); c.width = m.width; c.height = m.height; c.getContext('2d').putImageData(new ImageData(rgba, m.width, m.height), 0, 0);
  return { url: c.toDataURL('image/png'), coordinates: [[field.west, field.north], [field.east, field.north], [field.east, field.south], [field.west, field.south]] };
}
const EMPTY = { url: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', coordinates: [[0, 1], [1, 1], [1, 0], [0, 0]] };

export const synopticLayer = {
  slot: 'hazard',
  mount({ map, id, before, data, options, context }) {
    let frame = data ? normalizeFrame(data) : null, opts = { ...SYNOPTIC_DEFAULTS, ...options }, dark = context?.dark !== false, lines = [], centers = [], fronts = [], shownZoom = null, shownBearing = 0, counts = {};
    const ids = { iso: `${id}-iso`, isoLabel: `${id}-iso-label`, front: `${id}-front`, shape: `${id}-front-symbol`, center: `${id}-center`, wind: `${id}-wind`, temp: `${id}-temp` };
    const ink = () => INK[dark ? 'dark' : 'light'];

    function analyse() {
      lines = frame?.pressure && opts.isobars ? isolines(frame.pressure, { step: opts.step }).map((l) => ({ ...l, points: smoothLine(l.points, l.closed) })) : [];
      centers = !opts.centers || !frame ? [] : frame.centers ?? (frame.pressure ? deriveCenters(frame.pressure, opts.derive) : []);
      fronts = frame && opts.fronts ? frame.fronts.map((f) => ({ ...f, coordinates: smoothLine(f.coordinates, false, 3) })) : [];
      shownZoom = null;
    }
    const color = (part) => (part === 'neutral' ? ink().neutral : FRONT_TYPES[part][dark ? 'night' : 'color']);

    function build(zoom, bearing) {
      const k = ink(), every = opts.step * 5;
      // Weit herausgezoomt nur jede zweite Isobare, damit das Bild lesbar bleibt.
      const shown = zoom < 2.6 ? lines.filter((l) => Math.round(l.level / opts.step) % 2 === 0) : lines;
      const iso = layoutIsobars(shown, { zoom, bearing, blocked: centers.map((c) => c.lngLat) }), major = (v) => Math.abs(v / every - Math.round(v / every)) < 1e-6;
      const front = fronts.flatMap((f) => { const g = layoutFront(f, { zoom, size: zoom < 4 ? 6.5 : 8.5, spacing: zoom < 4 ? 32 : 42 }), t = FRONT_TYPES[f.type], p = { id: f.id, kind: 'front', type: f.type, label: f.name ?? t.label, side: f.side, note: f.side ? null : 'Zugseite nicht geliefert – ohne Symbole gezeichnet' };
        return [...g.lines.map((l) => feature({ type: 'LineString', coordinates: l.points }, { ...p, color: color(l.part), neutral: l.part === 'neutral' })), ...g.shapes.map((s) => feature({ type: 'Polygon', coordinates: [s.points] }, { ...p, color: color(s.part) }))]; });
      const wind = frame?.wind && opts.wind !== false ? layoutWind(frame.wind, { zoom }) : [];
      const out = {
        [ids.iso]: featureCollection(iso.segments.map((s) => feature({ type: 'LineString', coordinates: s.points }, { level: s.level, major: major(s.level) }))),
        [ids.isoLabel]: featureCollection(iso.labels.map((l) => feature({ type: 'Point', coordinates: l.lngLat }, { rotate: l.rotate, image: ensureImage(map, `pme-iso|${dark}|${l.level}`, () => textImage(String(l.level), k.text, k.halo, 12.5)) }))),
        [ids.front]: featureCollection(front),
        [ids.center]: featureCollection(centers.map((c) => { const letter = c.type === 'H' ? 'H' : opts.letters === 'int' ? 'L' : 'T', v = c.hPa === null ? null : Math.round(c.hPa); return feature({ type: 'Point', coordinates: c.lngLat }, { id: c.id, kind: 'pressure-center', type: c.type, label: c.type === 'H' ? 'Hochdruckzentrum' : 'Tiefdruckzentrum', hPa: c.hPa, derived: c.derived, note: c.derived ? 'aus dem Druckfeld abgeleitet' : null, image: ensureImage(map, `pme-center|${dark}|${letter}|${v}|${c.derived}`, () => pressureIcon(letter, v, c.type === 'H' ? k.high : k.low, k.halo, c.derived)) }); })),
        [ids.wind]: featureCollection(wind.map((w) => { const b = barb(w.knots), key = opts.wind === 'arrows' ? 'arrow' : Object.values(b).join(); return feature({ type: 'Point', coordinates: w.lngLat }, { rotate: opts.wind === 'arrows' ? (w.fromDeg + 180) % 360 : w.fromDeg, size: opts.wind === 'arrows' ? Math.min(1.25, 0.6 + w.knots / 60) : 1, image: ensureImage(map, `pme-barb|${dark}|${key}|${w.south}`, () => (opts.wind === 'arrows' ? flowIcon(k.wind, k.halo) : barbIcon(b, k.wind, k.halo, w.south))) }); })),
      };
      counts = { isobars: shown.length, labels: iso.labels.length, centers: centers.length, fronts: fronts.length, barbs: wind.length };
      return out;
    }
    analyse();
    let built = build(map.getZoom(), map.getBearing());
    shownZoom = map.getZoom(); shownBearing = map.getBearing();
    const src = (k) => geojson(built[k]), polygon = ['==', ['geometry-type'], 'Polygon'], lineOnly = ['==', ['geometry-type'], 'LineString'], round = { 'line-cap': 'round', 'line-join': 'round' };
    const paintIso = () => ({ 'line-color': ['case', ['get', 'major'], ink().major, ink().line], 'line-width': ['interpolate', ['linear'], ['zoom'], 2, ['case', ['get', 'major'], 1.1, 0.6], 6, ['case', ['get', 'major'], 1.9, 1.05]], 'line-opacity': 0.92 });
    const handle = bind(map, {
      before, selectable: [`${ids.front}-hit`, `${ids.center}-icon`],
      sources: { [ids.temp]: { type: 'image', ...(frame?.temperature && opts.temperature ? temperatureImage(frame.temperature) : EMPTY) }, [ids.iso]: src(ids.iso), [ids.isoLabel]: src(ids.isoLabel), [ids.front]: src(ids.front), [ids.center]: src(ids.center), [ids.wind]: src(ids.wind) },
      layers: [
        { id: `${ids.temp}-raster`, slot: 'field', type: 'raster', source: ids.temp, paint: { 'raster-opacity': 0.5, 'raster-fade-duration': 0 } },
        { id: `${ids.wind}-icon`, slot: 'hydro', type: 'symbol', source: ids.wind, layout: { 'icon-image': ['get', 'image'], 'icon-rotate': ['get', 'rotate'], 'icon-size': ['get', 'size'], 'icon-rotation-alignment': 'map', 'icon-pitch-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true }, paint: { 'icon-opacity': 0.85 } },
        { id: `${ids.iso}-halo`, slot: 'hydro', type: 'line', source: ids.iso, layout: round, paint: { 'line-color': ink().halo, 'line-width': ['interpolate', ['linear'], ['zoom'], 2, 1.8, 6, 3.4], 'line-opacity': 0.30 } },
        { id: `${ids.iso}-line`, slot: 'hydro', type: 'line', source: ids.iso, layout: round, paint: paintIso() },
        { id: `${ids.isoLabel}-icon`, slot: 'hydro', type: 'symbol', source: ids.isoLabel, layout: { 'icon-image': ['get', 'image'], 'icon-rotate': ['get', 'rotate'], 'icon-rotation-alignment': 'map', 'icon-pitch-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true } },
        { id: `${ids.front}-halo`, type: 'line', source: ids.front, filter: lineOnly, layout: round, paint: { 'line-color': ink().halo, 'line-width': 5.5, 'line-opacity': 0.45 } },
        { id: `${ids.front}-line`, type: 'line', source: ids.front, filter: ['all', lineOnly, ['!', ['to-boolean', ['get', 'neutral']]]], layout: round, paint: { 'line-color': ['get', 'color'], 'line-width': ['interpolate', ['linear'], ['zoom'], 2, 1.8, 6, 3] } },
        { id: `${ids.front}-neutral`, type: 'line', source: ids.front, filter: ['all', lineOnly, ['to-boolean', ['get', 'neutral']]], layout: round, paint: { 'line-color': ['get', 'color'], 'line-width': 2.4, 'line-dasharray': [2.4, 2] } },
        { id: ids.shape, type: 'fill', source: ids.front, filter: polygon, paint: { 'fill-color': ['get', 'color'], 'fill-antialias': true } },
        { id: `${ids.front}-hit`, type: 'line', source: ids.front, filter: lineOnly, paint: { 'line-color': '#000', 'line-width': 22, 'line-opacity': 0.001 } },
        { id: `${ids.center}-icon`, slot: 'label', type: 'symbol', source: ids.center, layout: { 'icon-image': ['get', 'image'], 'icon-allow-overlap': true } },
      ],
    });
    const place = (force) => {
      const zoom = map.getZoom(), bearing = map.getBearing();
      if (!force && shownZoom !== null && Math.abs(zoom - shownZoom) < 0.2 && Math.abs(((bearing - shownBearing + 540) % 360) - 180) < 20) return;
      built = build(zoom, bearing); shownZoom = zoom; shownBearing = bearing;
      for (const [k, v] of Object.entries(built)) setData(map, k, v);
    };
    const onMove = () => place(false), onEnd = () => place(Math.abs(map.getZoom() - (shownZoom ?? 99)) > 0.03);
    map.on('zoom', onMove); map.on('moveend', onEnd);
    const release = () => { map.off('zoom', onMove); map.off('moveend', onEnd); };
    return {
      ...handle,
      stats: () => ({ ...counts, kind: frame?.kind ?? null, validTime: frame?.validTime ?? null, runTime: frame?.runTime ?? null }),
      context(next) {
        if ((next.dark !== false) === dark) return;
        dark = next.dark !== false; place(true);
        for (const [k, v] of Object.entries(paintIso())) map.setPaintProperty(`${ids.iso}-line`, k, v);
        for (const l of [`${ids.iso}-halo`, `${ids.front}-halo`]) map.setPaintProperty(l, 'line-color', ink().halo);
      },
      update(next, o) {
        const before_ = frame;
        frame = next ? normalizeFrame(next) : null; opts = { ...SYNOPTIC_DEFAULTS, ...o };
        analyse(); place(true);
        if (frame?.temperature !== before_?.temperature || o) map.getSource(ids.temp)?.updateImage(frame?.temperature && opts.temperature ? temperatureImage(frame.temperature) : EMPTY);
      },
      detach: release,
      remove() { release(); handle.remove(); },
    };
  },
};

/** Schlanker Strömungspfeil (zeigt nach Norden, Drehung durch die Karte). */
function flowIcon(color, halo) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.scale(4, 4); g.translate(16, 16);
  g.beginPath(); g.moveTo(0, 11); g.lineTo(0, -10); g.moveTo(-4, -4.5); g.lineTo(0, -11); g.lineTo(4, -4.5); g.lineCap = g.lineJoin = 'round';
  g.lineWidth = 3.8; g.strokeStyle = halo; g.stroke(); g.lineWidth = 1.5; g.strokeStyle = color; g.stroke();
  return c;
}
