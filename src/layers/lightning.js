// Blitze: Farbe nach Alter, Gefahrenblitze rot. Klassifikation kommt aus der Anwendung (properties.danger).
// Ohne Angabe wird nur nach Alter gefärbt – die Engine bewertet keine Gefahr.
import { featureCollection } from '../core/geo.js';
import { bind, geojson, setData } from './base.js';
import { ensureImage, boltIcon, zoomSize } from './icons.js';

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
    for (const [key, color] of Object.entries(LIGHTNING_COLORS)) ensureImage(map, `pme-bolt-${key}`, () => boltIcon(color));
    const clusterColor = ['case', ['>', ['get', 'danger'], 0], LIGHTNING_COLORS.danger, ['>', ['get', 'fresh'], 0], LIGHTNING_COLORS.fresh, LIGHTNING_COLORS.older];
    const clusterIcon = ['case', ['>', ['get', 'danger'], 0], 'pme-bolt-danger', ['>', ['get', 'fresh'], 0], 'pme-bolt-fresh', 'pme-bolt-older'];
    const icon = ['case', ['==', ['get', 'danger'], 1], 'pme-bolt-danger', ['==', ['get', 'fresh'], 1], 'pme-bolt-fresh', 'pme-bolt-older'];
    // Ältere Blitze werden kleiner und blasser.
    const byAge = (young, old) => ['interpolate', ['linear'], ['get', 'age'], 0, young, 60, old];
    const single = ['!', ['has', 'point_count']], cluster = ['has', 'point_count'];
    const always = { 'icon-allow-overlap': true, 'icon-ignore-placement': true };
    return bind(map, {
      before, selectable: [`${id}-dot`, `${id}-cluster`],
      sources: { [id]: geojson(prepareStrikes(data, options), grouped ? { cluster: true, clusterRadius: 38, clusterMaxZoom: 9, clusterProperties: { danger: ['+', ['get', 'danger']], fresh: ['+', ['get', 'fresh']] } } : {}) },
      layers: [
        { id: `${id}-cluster-aura`, type: 'circle', source: id, filter: cluster, paint: { 'circle-radius': ['step', ['get', 'point_count'], 16, 10, 22, 40, 30], 'circle-color': clusterColor, 'circle-blur': 1, 'circle-opacity': 0.55 } },
        { id: `${id}-dot`, type: 'symbol', source: id, filter: single, layout: { ...always, 'icon-image': icon, 'icon-size': ['interpolate', ['linear'], ['zoom'], 5, ['*', 0.65, byAge(0.85, 0.45)], 7.5, byAge(0.85, 0.45)] }, paint: { 'icon-opacity': byAge(1, 0.45) } },
        { id: `${id}-cluster`, type: 'symbol', source: id, filter: cluster, layout: { ...always, 'icon-image': clusterIcon, 'icon-size': zoomSize(['step', ['get', 'point_count'], 0.8, 10, 0.95, 40, 1.1]) } },
      ],
      apply: (m, d, o) => setData(m, id, prepareStrikes(d, o)),
    });
  },
};
