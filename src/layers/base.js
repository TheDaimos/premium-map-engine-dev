// Gemeinsame Mechanik: GeoJSON- oder Bildquelle plus MapLibre-Ebenen mit Deckkraft/Sichtbarkeit.
const OPACITY_PROPS = {
  fill: ['fill-opacity'], line: ['line-opacity'], circle: ['circle-opacity', 'circle-stroke-opacity'],
  symbol: ['icon-opacity', 'text-opacity'], raster: ['raster-opacity'],
};

function scale(value, k) {
  if (k === 1) return value;
  if (value === undefined) return k;
  if (typeof value === 'number') return value * k;
  // Zoom-Ausdrücke dürfen in MapLibre nicht multipliziert werden: Stützwerte einzeln skalieren.
  if (Array.isArray(value) && value[0] === 'interpolate' && value[2]?.[0] === 'zoom') {
    return value.map((v, i) => (i >= 4 && i % 2 === 0 ? ['*', v, k] : v));
  }
  return ['*', value, k];
}

import { anchorId } from '../core/layer-manager.js';

/** Bindet Quellen + Ebenen an die Karte und liefert das Handle für den LayerManager. */
export function bind(map, { sources, layers, before, selectable = [], apply }) {
  for (const [sid, src] of Object.entries(sources)) if (!map.getSource(sid)) map.addSource(sid, src);
  const baseOpacity = new Map();
  // Eine Ebene kann per `slot` höher oder tiefer liegen als ihr Layertyp (z. B. Beschriftungen).
  const slotOf = {};
  for (const layer of layers) {
    const { slot, ...spec } = layer;
    if (slot) slotOf[spec.id] = slot;
    const target = slot ? anchorId(slot) : before;
    for (const prop of OPACITY_PROPS[layer.type] ?? []) baseOpacity.set(`${layer.id}|${prop}`, layer.paint?.[prop]);
    map.addLayer(spec, map.getLayer(target) ? target : undefined);
  }
  const ids = layers.map((l) => l.id);
  return {
    layerIds: ids,
    slotOf,
    selectable,
    setVisible(v) { for (const id of ids) map.setLayoutProperty(id, 'visibility', v ? 'visible' : 'none'); },
    setOpacity(k) {
      for (const layer of layers) for (const prop of OPACITY_PROPS[layer.type] ?? []) {
        map.setPaintProperty(layer.id, prop, scale(baseOpacity.get(`${layer.id}|${prop}`), k));
      }
    },
    update(data, options) { apply?.(map, data, options); },
    remove() {
      for (const id of ids) if (map.getLayer(id)) map.removeLayer(id);
      for (const sid of Object.keys(sources)) if (map.getSource(sid)) map.removeSource(sid);
    },
  };
}

export const geojson = (data, extra = {}) => ({ type: 'geojson', data, ...extra });
export const setData = (map, sid, data) => map.getSource(sid)?.setData(data);
