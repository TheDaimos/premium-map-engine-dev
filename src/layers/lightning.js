// Blitze: Farbe nach Alter, Gefahrenblitze rot. Klassifikation kommt aus der Anwendung (properties.danger).
// Ohne Angabe wird nur nach Alter gefärbt – die Engine bewertet keine Gefahr.
import { featureCollection } from '../core/geo.js';
import { bind, geojson, setData } from './base.js';
import { ensureImage, boltIcon, zoomSize } from './icons.js';
import { createBoltLayer } from '../fx/bolt.js';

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

const TINTS = { fresh: [0.55, 0.62, 1], danger: [1, 0.35, 0.45] };
const seedOf = (text) => [...String(text)].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) | 0, 7) >>> 0;

/** Frische Einschläge für den Blitzeffekt, neueste zuerst. */
export function effectStrikes(prepared) {
  return prepared.features.filter((f) => f.properties.fresh === 1)
    .sort((a, b) => a.properties.age - b.properties.age)
    .map((f) => ({ lngLat: f.geometry.coordinates, color: f.properties.danger ? TINTS.danger : TINTS.fresh, seed: seedOf(f.properties.id ?? f.geometry.coordinates.join()) }));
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
    let prepared = prepareStrikes(data, options), strikes = effectStrikes(prepared), effect = null;
    const handle = bind(map, {
      before, selectable: [`${id}-dot`, `${id}-cluster`],
      sources: { [id]: geojson(prepared, grouped ? { cluster: true, clusterRadius: 38, clusterMaxZoom: 9, clusterProperties: { danger: ['+', ['get', 'danger']], fresh: ['+', ['get', 'fresh']] } } : {}) },
      layers: [
        { id: `${id}-cluster-aura`, type: 'circle', source: id, filter: cluster, paint: { 'circle-radius': ['step', ['get', 'point_count'], 16, 10, 22, 40, 30], 'circle-color': clusterColor, 'circle-blur': 1, 'circle-opacity': 0.55 } },
        { id: `${id}-dot`, type: 'symbol', source: id, filter: single, layout: { ...always, 'icon-image': icon, 'icon-size': ['interpolate', ['linear'], ['zoom'], 5, ['*', 0.65, byAge(0.85, 0.45)], 7.5, byAge(0.85, 0.45)] }, paint: { 'icon-opacity': byAge(1, 0.45) } },
        { id: `${id}-cluster`, type: 'symbol', source: id, filter: cluster, layout: { ...always, 'icon-image': clusterIcon, 'icon-size': zoomSize(['step', ['get', 'point_count'], 0.8, 10, 0.95, 40, 1.1]) } },
      ],
      apply: (m, d, o) => { prepared = prepareStrikes(d, o); strikes = effectStrikes(prepared); setData(m, id, prepared); },
    });
    // Effektebene nur auf echten Karten (WebGL); Symbole bleiben die verlässliche Information.
    if (options.effects === false || typeof map.triggerRepaint !== 'function' || typeof document === 'undefined') return handle;
    effect = createBoltLayer(map, `${id}-fx`, () => strikes, { phase: options.effectPhase });
    map.addLayer(effect.layer, `${id}-cluster-aura`);
    effect.refresh();
    return {
      ...handle,
      layerIds: [`${id}-fx`, ...handle.layerIds],
      setVisible(v) { handle.setVisible(v); effect.setVisible(v); },
      setOpacity(k) { handle.setOpacity(k); effect.setOpacity(k); },
      update(d, o) { handle.update(d, o); effect.refresh(); },
      detach() { effect.detach(); },
      remove() { effect.remove(); handle.remove(); },
    };
  },
};
