// Amtliche Warngebiete. Geometrie wird unverändert durchgereicht: kein Puffern, Glätten oder Weichzeichnen.
// Farbe = amtliche Stufe, Muster = Gefahrenart (getrennte Kanäle).
import { featureCollection } from '../core/geo.js';
import { bind, geojson, setData } from './base.js';
import { chipImage } from './icons.js';

export const LEVELS = Object.freeze({
  1: { color: '#ffd733', label: 'Wetterwarnung (Stufe 1)' },
  2: { color: '#fb8c00', label: 'Markante Warnung (Stufe 2)' },
  3: { color: '#e53935', label: 'Unwetterwarnung (Stufe 3)' },
  4: { color: '#880e4f', label: 'Extreme Unwetterwarnung (Stufe 4)' },
});
export const PHENOMENA = Object.freeze({
  wind: 'Sturm', thunderstorm: 'Gewitter', rain: 'Starkregen', snow: 'Schneefall', frost: 'Frost', fog: 'Nebel',
  ice: 'Glätte', black_ice: 'Glatteis / Blitzeis', freezing_rain: 'Gefrierender Regen', heat: 'Hitze',
  flood: 'Hochwasser', storm_surge: 'Sturmflut', other: 'Sonstiges',
});

export function warningStatus(props, now) {
  const t = new Date(now).getTime();
  const from = props.onset ? new Date(props.onset).getTime() : -Infinity;
  const to = props.expires ? new Date(props.expires).getTime() : Infinity;
  if (t < from) return 'announced';
  if (t >= to) return 'expired';
  return 'active';
}

/** Nimmt nur Warnungen mit amtlicher Stufe und Flächengeometrie an. Nichts wird abgeleitet. */
export function prepareWarnings(fc, { now = Date.now(), showExpired = false } = {}) {
  const out = [];
  for (const f of fc?.features ?? []) {
    const p = f.properties ?? {};
    if (!LEVELS[p.level] || !['Polygon', 'MultiPolygon'].includes(f.geometry?.type)) continue;
    const status = warningStatus(p, now);
    if (status === 'expired' && !showExpired) continue;
    const phenomenon = PHENOMENA[p.phenomenon] ? p.phenomenon : 'other';
    out.push({ type: 'Feature', geometry: f.geometry, properties: { ...p, phenomenon, status, kind: 'warning', color: LEVELS[p.level].color, label: PHENOMENA[phenomenon], levelLabel: LEVELS[p.level].label } });
  }
  out.sort((a, b) => a.properties.level - b.properties.level);
  return featureCollection(out);
}

/** Zeichnet die Schraffuren als RGBA-Kacheln (ohne DOM, daher testbar). */
export function patternPixels(kind, size = 128, rgba = [20, 24, 34, 120]) {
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

/** Beschriftungspunkt je Warnung: nördlichster Eckpunkt. Die Geometrie selbst bleibt unberührt. */
export function warningAnchors(fc) {
  return featureCollection(fc.features.map((f) => {
    const rings = f.geometry.type === 'Polygon' ? [f.geometry.coordinates[0]] : f.geometry.coordinates.map((p) => p[0]);
    const top = rings.flat().reduce((a, b) => (b[1] > a[1] ? b : a));
    return { type: 'Feature', geometry: { type: 'Point', coordinates: top }, properties: { ...f.properties } };
  }));
}

export const warningsLayer = {
  slot: 'area',
  mount({ map, id, before, data, options, context }) {
    for (const kind of Object.keys(PHENOMENA)) if (!map.hasImage(`pme-pattern-${kind}`)) map.addImage(`pme-pattern-${kind}`, patternPixels(kind, 128, context?.dark ? [235, 240, 248, 130] : [20, 24, 34, 120]), { pixelRatio: 4 });
    const layout = { 'line-join': 'miter' };
    const announced = ['==', ['get', 'status'], 'announced'];
    const always = options.patterns === 'always';
    const labels = (m, fc) => {
      const out = warningAnchors(fc);
      for (const f of out.features) {
        const p = f.properties;
        p.chip = chipImage(m, [p.label, `Stufe ${p.level}${p.status === 'announced' ? ' · angekündigt' : ''}`], p.color);
      }
      return out;
    };
    const first = prepareWarnings(data, options);
    const handle = bind(map, {
      before, selectable: [`${id}-fill`],
      sources: { [id]: geojson(first), [`${id}-anchors`]: geojson(labels(map, first)) },
      layers: [
        { id: `${id}-fill`, type: 'fill', source: id, paint: { 'fill-color': ['get', 'color'], 'fill-opacity': ['case', announced, 0.05, 0.11] } },
        { id: `${id}-pattern`, type: 'fill', source: id, ...(always ? {} : { filter: ['in', ['get', 'id'], ['literal', []]] }), paint: { 'fill-pattern': ['concat', 'pme-pattern-', ['get', 'phenomenon']], 'fill-opacity': 0.5 } },
        { id: `${id}-glow`, type: 'line', source: id, layout, filter: ['!', announced], paint: { 'line-color': ['get', 'color'], 'line-width': 7, 'line-blur': 5, 'line-opacity': 0.45 } },
        { id: `${id}-line`, type: 'line', source: id, layout, filter: ['!', announced], paint: { 'line-color': ['get', 'color'], 'line-width': 2.2 } },
        { id: `${id}-line-back`, type: 'line', source: id, layout, filter: announced, paint: { 'line-color': '#1b2733', 'line-width': 4, 'line-opacity': 0.55 } },
        { id: `${id}-line-announced`, type: 'line', source: id, layout, filter: announced, paint: { 'line-color': ['get', 'color'], 'line-width': 2, 'line-dasharray': [2.5, 2] } },
        { id: `${id}-label`, slot: 'label', type: 'symbol', source: `${id}-anchors`, layout: { 'icon-image': ['get', 'chip'], 'icon-anchor': 'top', 'icon-offset': [0, 5], 'symbol-sort-key': ['-', 5, ['get', 'level']] } },
      ],
      apply: (m, d, o) => { const next = prepareWarnings(d, o); setData(m, id, next); setData(m, `${id}-anchors`, labels(m, next)); },
    });
    handle.highlight = (ids) => { if (!always && map.getLayer(`${id}-pattern`)) map.setFilter(`${id}-pattern`, ['in', ['get', 'id'], ['literal', ids]]); };
    return handle;
  },
};
