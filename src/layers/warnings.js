// Amtliche Warngebiete, Geometrie unverändert. Farbe = Stufe, Muster = Gefahrenart.
import { featureCollection, geometryProblem } from '../core/geo.js';
import { bind, geojson, setData } from './base.js';
import { chipImage } from './icons.js';

export const LEVELS = Object.freeze({
  1: { color: '#ffd733', label: 'Wetterwarnung (Stufe 1)' },
  2: { color: '#fb8c00', label: 'Markante Warnung (Stufe 2)' },
  3: { color: '#e53935', label: 'Unwetterwarnung (Stufe 3)' },
  4: { color: '#880e4f', label: 'Extreme Unwetterwarnung (Stufe 4)' },
});
/** Amtliche Warnung, deren Quelle keine Stufe nennt. Nur mit options.unrated; die Stufe wird nie geschätzt. */
export const UNRATED = Object.freeze({ color: '#8c9aaa', label: 'Warnung ohne Stufenangabe' });
export const PHENOMENA = Object.freeze({
  wind: 'Sturm', thunderstorm: 'Gewitter', rain: 'Starkregen', snow: 'Schneefall', frost: 'Frost', fog: 'Nebel',
  ice: 'Glätte', black_ice: 'Glatteis / Blitzeis', freezing_rain: 'Gefrierender Regen', heat: 'Hitze',
  flood: 'Hochwasser', storm_surge: 'Sturmflut', other: 'Sonstiges',
});

function warningStatus(props, now) {
  const t = new Date(now).getTime();
  const from = props.onset ? new Date(props.onset).getTime() : -Infinity;
  const to = props.expires ? new Date(props.expires).getTime() : Infinity;
  if (t < from) return 'announced';
  if (t >= to) return 'expired';
  return 'active';
}

/** Nimmt nur Warnungen mit amtlicher Stufe und Flächengeometrie an. Nichts wird abgeleitet. */
export function prepareWarnings(fc, { now = Date.now(), showExpired = false, unrated = false } = {}) {
  const out = [];
  for (const f of fc?.features ?? []) {
    const p = f.properties ?? {};
    const rated = !!LEVELS[p.level], look = LEVELS[p.level] ?? UNRATED;
    if ((!rated && !(unrated && (p.level === null || p.level === undefined))) || !['Polygon', 'MultiPolygon'].includes(f.geometry?.type) || geometryProblem(f.geometry)) continue;
    const status = warningStatus(p, now);
    if (status === 'expired' && !showExpired) continue;
    const phenomenon = PHENOMENA[p.phenomenon] ? p.phenomenon : 'other';
    out.push({ type: 'Feature', geometry: f.geometry, properties: { ...p, level: rated ? p.level : 0, phenomenon, status, kind: 'warning', color: look.color, label: PHENOMENA[phenomenon], levelLabel: look.label } });
  }
  out.sort((a, b) => a.properties.level - b.properties.level);
  return featureCollection(out);
}

export function rejectedWarnings(fc, { unrated = false } = {}) {
  return (fc?.features ?? []).flatMap((f) => {
    const p = f.properties ?? {}, reason = !LEVELS[p.level] && !(unrated && (p.level === null || p.level === undefined)) ? `Stufe ${p.level ?? 'fehlt'} unbekannt` : geometryProblem(f.geometry) ?? (['Polygon', 'MultiPolygon'].includes(f.geometry.type) ? null : 'keine Fläche');
    return reason ? [{ id: p.id ?? null, headline: p.headline ?? null, reason }] : [];
  });
}

function patternPixels(kind, size = 128, rgba = [20, 24, 34, 120]) {
  const base = size / 2; // Motiv auf 64 entworfen, mit 4× für 32 CSS-Pixel ausgegeben
  const data = new Uint8ClampedArray(size * size * 4);
  const test = {
    ice: (x, y) => (x + y) % 16 < 3,
    black_ice: (x, y) => (x + y) % 16 < 3 || (x - y + base) % 16 < 3,
    freezing_rain: (x, y) => x % 16 < 3 && (y + (x >> 4) * 5) % 16 < 9,
    snow: (x, y) => ((x % 16) - 8) ** 2 + ((y % 16) - 8) ** 2 < 10,
    fog: (x, y) => y % 16 < 4,
    rain: (x, y) => (x * 2 + y) % 32 < 4 && y % 16 < 11,
    wind: (x, y) => (y + Math.round(3 * Math.sin((x / base) * Math.PI * 4))) % 16 < 2,
    thunderstorm: (x, y) => (Math.abs((x % 16) - 8) + y) % 16 < 3,
    flood: (x, y) => (y + Math.round(3 * Math.sin((x / base) * Math.PI * 8))) % 11 < 2,
    storm_surge: (x, y) => (y + Math.round(4 * Math.sin((x / base) * Math.PI * 4))) % 11 < 3,
  }[kind];
  if (!test) return { width: size, height: size, data };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (test(x >> 1, y >> 1)) data.set(rgba, (y * size + x) * 4);
  return { width: size, height: size, data };
}

function warningAnchors(fc) {
  return featureCollection(fc.features.map((f) => {
    const rings = f.geometry.type === 'Polygon' ? [f.geometry.coordinates[0]] : f.geometry.coordinates.map((p) => p[0]);
    const top = rings.flat().reduce((a, b) => (b[1] > a[1] ? b : a));
    return { type: 'Feature', geometry: { type: 'Point', coordinates: top }, properties: { ...f.properties } };
  }));
}

export const warningsLayer = {
  slot: 'area',
  mount({ map, id, before, data, options, context, emit }) {
    const report = (d, o) => { const list = rejectedWarnings(d, o); if (list.length) emit?.('rejected', list); };
    report(data, options);
    for (const kind of Object.keys(PHENOMENA)) if (!map.hasImage(`pme-pattern-${kind}`)) map.addImage(`pme-pattern-${kind}`, patternPixels(kind, 128, context?.dark ? [235, 240, 248, 130] : [20, 24, 34, 120]), { pixelRatio: 4 });
    const layout = { 'line-join': 'miter' };
    const announced = ['==', ['get', 'status'], 'announced'], expired = ['==', ['get', 'status'], 'expired'], active = ['==', ['get', 'status'], 'active'];
    const byLevel = (a, b) => ['interpolate', ['linear'], ['get', 'level'], 1, a, 4, b]; // höhere Stufe = kräftigere Kontur
    const always = options.patterns === 'always';
    const labels = (m, fc) => {
      const out = warningAnchors(fc);
      for (const f of out.features) {
        const p = f.properties;
        p.chip = chipImage(m, [p.label, `${p.level ? `Stufe ${p.level}` : 'ohne Stufenangabe'}${p.status === 'announced' ? ' · angekündigt' : p.status === 'expired' ? ' · abgelaufen' : ''}`], p.status === 'expired' ? '#8d98a5' : p.color, p.phenomenon);
      }
      return out;
    };
    const first = prepareWarnings(data, options);
    const handle = bind(map, {
      before, selectable: [`${id}-fill`],
      sources: { [id]: geojson(first), [`${id}-anchors`]: geojson(labels(map, first)) },
      layers: [
        { id: `${id}-fill`, slot: 'tint', type: 'fill', source: id, filter: ['!', expired], paint: { 'fill-color': ['get', 'color'], 'fill-opacity': ['case', announced, 0.06, ['interpolate', ['linear'], ['get', 'level'], 1, 0.11, 4, 0.20]] } },
        { id: `${id}-pattern`, slot: 'tint', type: 'fill', source: id, ...(always ? {} : { filter: ['in', ['get', 'id'], ['literal', []]] }), paint: { 'fill-pattern': ['concat', 'pme-pattern-', ['get', 'phenomenon']], 'fill-opacity': 0.5 } },
        { id: `${id}-glow`, type: 'line', source: id, layout, filter: active, paint: { 'line-color': ['get', 'color'], 'line-width': byLevel(6, 11), 'line-blur': byLevel(5, 8), 'line-opacity': 0.42 } },
        { id: `${id}-case`, type: 'line', source: id, layout, filter: active, paint: { 'line-color': context?.dark === false ? '#ffffff' : '#0a1119', 'line-width': byLevel(3.8, 5.6), 'line-opacity': 0.55 } },
        { id: `${id}-line`, type: 'line', source: id, layout, filter: active, paint: { 'line-color': ['get', 'color'], 'line-width': byLevel(1.8, 3.2) } },
        { id: `${id}-line-expired`, type: 'line', source: id, layout, filter: expired, paint: { 'line-color': '#8d98a5', 'line-width': 1.4, 'line-dasharray': [1, 2.2] } },
        { id: `${id}-line-back`, type: 'line', source: id, layout, filter: announced, paint: { 'line-color': '#1b2733', 'line-width': 4, 'line-opacity': 0.55 } },
        { id: `${id}-line-announced`, type: 'line', source: id, layout, filter: announced, paint: { 'line-color': ['get', 'color'], 'line-width': 2, 'line-dasharray': [2.5, 2] } },
        { id: `${id}-selected`, slot: 'selected', type: 'line', source: id, layout, filter: ['in', ['get', 'id'], ['literal', []]], paint: { 'line-color': '#ffffff', 'line-width': 5.5, 'line-blur': 2.5, 'line-opacity': 0.8 } },
        { id: `${id}-selected-line`, slot: 'selected', type: 'line', source: id, layout, filter: ['in', ['get', 'id'], ['literal', []]], paint: { 'line-color': ['get', 'color'], 'line-width': 3.2 } },
        { id: `${id}-label`, slot: 'label', type: 'symbol', source: `${id}-anchors`, layout: { 'icon-image': ['get', 'chip'], 'icon-anchor': 'top', 'icon-offset': [0, 5], 'symbol-sort-key': ['-', 5, ['get', 'level']] } },
      ],
      apply: (m, d, o) => { report(d, o); const next = prepareWarnings(d, o); setData(m, id, next); setData(m, `${id}-anchors`, labels(m, next)); },
    });
    handle.highlight = (ids) => {
      const chosen = ['in', ['get', 'id'], ['literal', ids]];
      for (const l of [...(always ? [] : [`${id}-pattern`]), `${id}-selected`, `${id}-selected-line`]) if (map.getLayer(l)) map.setFilter(l, chosen);
    };
    return handle;
  },
};
