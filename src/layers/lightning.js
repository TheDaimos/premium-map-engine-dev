// Blitze: Farbe nach Alter, Gefahrenblitze rot. Klassifikation kommt aus der Anwendung (properties.danger).
// Ohne Angabe wird nur nach Alter gefärbt – die Engine bewertet keine Gefahr.
import { featureCollection } from '../core/geo.js';
import { bind, geojson, setData } from './base.js';

export const LIGHTNING_COLORS = Object.freeze({ fresh: '#ffcf4a', older: '#4aa3ff', danger: '#ff3b4e' });
export const FRESH_MINUTES = 10;

export function prepareStrikes(fc, { now = Date.now() } = {}) {
  const t = new Date(now).getTime();
  const out = [];
  for (const f of fc?.features ?? []) {
    const age = (t - new Date(f.properties?.time).getTime()) / 60000;
    if (!(age >= 0)) continue; // Zukunft oder ohne Zeit: nicht darstellen
    const danger = f.properties.danger === true;
    out.push({ type: 'Feature', geometry: f.geometry, properties: { ...f.properties, kind: 'strike', age: Math.round(age), danger: danger ? 1 : 0, fresh: age <= FRESH_MINUTES ? 1 : 0, color: danger ? LIGHTNING_COLORS.danger : age <= FRESH_MINUTES ? LIGHTNING_COLORS.fresh : LIGHTNING_COLORS.older } });
  }
  return featureCollection(out);
}

export const lightningLayer = {
  slot: 'point',
  mount({ map, id, before, data, options }) {
    const grouped = options.grouped !== false;
    const clusterColor = ['case', ['>', ['get', 'danger'], 0], LIGHTNING_COLORS.danger, ['>', ['get', 'fresh'], 0], LIGHTNING_COLORS.fresh, LIGHTNING_COLORS.older];
    const single = ['!', ['has', 'point_count']];
    return bind(map, {
      before, selectable: [`${id}-dot`, `${id}-cluster`],
      sources: { [id]: geojson(prepareStrikes(data, options), grouped ? { cluster: true, clusterRadius: 38, clusterMaxZoom: 9, clusterProperties: { danger: ['+', ['get', 'danger']], fresh: ['+', ['get', 'fresh']] } } : {}) },
      layers: [
        { id: `${id}-halo`, type: 'circle', source: id, filter: single, paint: { 'circle-radius': 12, 'circle-color': ['get', 'color'], 'circle-blur': 1, 'circle-opacity': 0.75 } },
        { id: `${id}-dot`, type: 'circle', source: id, filter: single, paint: { 'circle-radius': 3.6, 'circle-color': ['get', 'color'], 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1 } },
        { id: `${id}-cluster-aura`, type: 'circle', source: id, filter: ['has', 'point_count'], paint: { 'circle-radius': ['step', ['get', 'point_count'], 24, 10, 32, 40, 42], 'circle-color': clusterColor, 'circle-blur': 0.9, 'circle-opacity': 0.6 } },
        { id: `${id}-cluster`, type: 'circle', source: id, filter: ['has', 'point_count'], paint: { 'circle-radius': ['step', ['get', 'point_count'], 9, 10, 13, 40, 18], 'circle-color': clusterColor, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1.5 } },
      ],
      apply: (m, d, o) => setData(m, id, prepareStrikes(d, o)),
    });
  },
};
