// Punktdaten und Zugrichtung. Punkte bleiben Punkte: keine Flächen.
import { destination, featureCollection, feature } from '../core/geo.js';
import { bind, geojson, setData } from './base.js';
import { ensureImage, chipImage, conditionIcon, zoomSize } from './icons.js';

export const POINT_KINDS = Object.freeze({
  black_ice: { color: '#d42a7a', label: 'Blitzeis' }, ice: { color: '#8e5bd9', label: 'Glätte' },
  freezing_rain: { color: '#c86bd0', label: 'Gefrierender Regen' }, snow: { color: '#e8f4ff', label: 'Schnee' }, frost: { color: '#9fd8ff', label: 'Frost' },
  fog: { color: '#aeb6bf', label: 'Nebel' }, dry: { color: '#7bc47f', label: 'Unauffällig' },
  station: { color: '#e9cf96', label: 'Messstelle' }, rain: { color: '#4aa8ff', label: 'Niederschlag' }, thunderstorm: { color: '#f0c66c', label: 'Blitz' }, marker: { color: '#d9b46a', label: 'Markierung' },
});

export function preparePoints(fc) {
  return featureCollection((fc?.features ?? []).filter((f) => f.geometry?.type === 'Point').map((f) => {
    const p = f.properties ?? {};
    const k = POINT_KINDS[p.condition];
    const forecast = p.semantics === 'forecast';
    return { type: 'Feature', geometry: f.geometry, properties: { ...p, kind: 'point', color: k?.color ?? '#8b949e', label: k?.label ?? 'Unbekannt', forecast: forecast ? 1 : 0 } };
  }));
}

export const pointsLayer = {
  slot: 'point',
  mount({ map, id, before, data }) {
    const prep = (m, fc) => {
      const out = preparePoints(fc);
      for (const feat of out.features) {
        const p = feat.properties;
        const kind = POINT_KINDS[p.condition] ? p.condition : 'unknown';
        if (p.text) p.chip = chipImage(m, [p.text], p.color);
        p.icon = ensureImage(m, `pme-cond-${kind}-${p.forecast}`, () => conditionIcon(kind, p.color, p.forecast === 1));
      }
      return out;
    };
    return bind(map, {
      before, selectable: [`${id}-dot`],
      sources: { [id]: geojson(prep(map, data)) },
      layers: [{ id: `${id}-text`, type: 'symbol', source: id, minzoom: 6.8, filter: ['has', 'chip'], layout: { 'icon-image': ['get', 'chip'], 'icon-anchor': 'top', 'icon-offset': [0, 21], 'icon-size': 0.9 } }, { id: `${id}-dot`, type: 'symbol', source: id, layout: { 'icon-image': ['get', 'icon'], 'icon-allow-overlap': true, 'icon-size': zoomSize() } }],
      apply: (m, d) => setData(m, id, prep(m, d)),
    });
  },
};

const COMPASS = ['N', 'NNO', 'NO', 'ONO', 'O', 'OSO', 'SO', 'SSO', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export const compass = (deg) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];

export function motionData(motions = []) {
  const out = [];
  for (const m of motions) {
    if (!(m?.speedKmh > 0) || !Number.isFinite(m.bearingDeg)) continue;
    const km = (m.speedKmh * (m.minutes ?? 60)) / 60, spread = m.spreadDeg ?? 15;
    const tip = destination(m.from, km, m.bearingDeg);
    const cone = [m.from];
    for (let a = -spread; a <= spread + 1e-9; a += spread / 6) cone.push(destination(m.from, km, m.bearingDeg + a));
    cone.push(m.from);
    out.push(feature({ type: 'Polygon', coordinates: [cone] }, { part: 'cone' }));
    out.push(feature({ type: 'LineString', coordinates: [m.from, tip] }, { part: 'axis' }));
    out.push(feature({ type: 'LineString', coordinates: [destination(tip, km * 0.16, m.bearingDeg + 155), tip, destination(tip, km * 0.16, m.bearingDeg - 155)] }, { part: 'head' }));
    out.push(feature({ type: 'Point', coordinates: m.from }, { part: 'origin' }));
    out.push(feature({ type: 'Point', coordinates: tip }, { part: 'label', text: `${compass(m.bearingDeg)} · ${Math.round(m.speedKmh)} km/h` }));
  }
  return featureCollection(out);
}

export const motionLayer = {
  slot: 'ring',
  mount({ map, id, before, data }) {
    const prep = (m, d) => {
      const out = motionData(d);
      for (const f of out.features) if (f.properties.part === 'label') f.properties.chip = chipImage(m, [f.properties.text], '#ffffff');
      return out;
    };
    const is = (part) => ['==', ['get', 'part'], part];
    const lines = ['match', ['get', 'part'], ['axis', 'head'], true, false];
    return bind(map, {
      before,
      sources: { [id]: geojson(prep(map, data)) },
      layers: [
        { id: `${id}-cone`, type: 'fill', source: id, filter: is('cone'), paint: { 'fill-color': '#ffffff', 'fill-opacity': 0.14 } },
        { id: `${id}-back`, type: 'line', source: id, filter: lines, layout: { 'line-cap': 'round' }, paint: { 'line-color': '#07121f', 'line-width': 5, 'line-opacity': 0.65 } },
        { id: `${id}-line`, type: 'line', source: id, filter: lines, layout: { 'line-cap': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 2.4 } },
        { id: `${id}-origin`, type: 'circle', source: id, filter: is('origin'), paint: { 'circle-radius': 4.5, 'circle-color': '#ffffff', 'circle-stroke-color': '#07121f', 'circle-stroke-width': 2 } },
        { id: `${id}-label`, type: 'symbol', source: id, filter: is('label'), layout: { 'icon-image': ['get', 'chip'], 'icon-anchor': 'bottom', 'icon-offset': [0, -9] } },
      ],
      apply: (m, d) => setData(m, id, prep(m, d)),
    });
  },
};
