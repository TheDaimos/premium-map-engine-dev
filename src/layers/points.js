// Punktbezogene Wetterdaten (Straßensensoren, Stationen, Modellpunkte) und Zugrichtungspfeile.
// Punkte bleiben Punkte: keine Interpolation, keine Flächen.
import { destination, featureCollection, feature } from '../core/geo.js';
import { bind, geojson, setData } from './base.js';

export const POINT_KINDS = Object.freeze({
  black_ice: { color: '#d42a7a', label: 'Blitzeis' }, ice: { color: '#8e5bd9', label: 'Glätte' },
  snow: { color: '#e8f4ff', label: 'Schnee' }, frost: { color: '#9fd8ff', label: 'Frost' },
  fog: { color: '#aeb6bf', label: 'Nebel' }, dry: { color: '#7bc47f', label: 'Unauffällig' },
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
    return bind(map, {
      before, selectable: [`${id}-dot`],
      sources: { [id]: geojson(preparePoints(data)) },
      layers: [
        { id: `${id}-back`, type: 'circle', source: id, paint: { 'circle-radius': 10, 'circle-color': '#08131f', 'circle-opacity': 0.8 } },
        // Messung = ausgefüllt, Prognose = hohler Ring
        { id: `${id}-dot`, type: 'circle', source: id, paint: { 'circle-radius': 6, 'circle-color': ['get', 'color'], 'circle-opacity': ['case', ['==', ['get', 'forecast'], 1], 0.05, 1], 'circle-stroke-color': ['get', 'color'], 'circle-stroke-width': 2.5 } },
      ],
      apply: (m, d) => setData(m, id, preparePoints(d)),
    });
  },
};

/** Zugrichtung aus der Anwendung: { from: [lon,lat], bearingDeg (wohin), speedKmh, minutes, spreadDeg } */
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
  }
  return featureCollection(out);
}

export const motionLayer = {
  slot: 'ring',
  mount({ map, id, before, data }) {
    return bind(map, {
      before,
      sources: { [id]: geojson(motionData(data)) },
      layers: [
        { id: `${id}-cone`, type: 'fill', source: id, filter: ['==', ['get', 'part'], 'cone'], paint: { 'fill-color': '#ffffff', 'fill-opacity': 0.14 } },
        { id: `${id}-back`, type: 'line', source: id, filter: ['!=', ['get', 'part'], 'cone'], layout: { 'line-cap': 'round' }, paint: { 'line-color': '#07121f', 'line-width': 6, 'line-opacity': 0.7 } },
        { id: `${id}-line`, type: 'line', source: id, filter: ['!=', ['get', 'part'], 'cone'], layout: { 'line-cap': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 3 } },
      ],
      apply: (m, d) => setData(m, id, motionData(d)),
    });
  },
};
