// Goldene Beobachtungsringe und Premium-Standortmarker (nicht Teil der Wetterlayer).
import { circleRing, destination, featureCollection, feature } from '../core/geo.js';
import { bind, geojson, setData } from './base.js';
import { theme } from '../styles/themes.js';
import { ensureImage, textImage } from './icons.js';

export function ringData(reference, radiusKm) {
  const rings = [1, 2 / 3, 1 / 3].map((f, i) => feature({ type: 'LineString', coordinates: circleRing(reference, radiusKm * f) }, { main: i === 0, km: Math.round(radiusKm * f) }));
  return featureCollection(rings);
}

/** Ringzahlen am Nordpunkt; die äußere hat Vorrang, wenn es eng wird. */
export function ringLabelData(reference, radiusKm) {
  return featureCollection([1, 2 / 3, 1 / 3].map((f, i) => feature({ type: 'Point', coordinates: destination(reference, radiusKm * f, 0) }, { text: `${Math.round(radiusKm * f)} km`, order: i })));
}

export function createObservation(maplibre, map, state) {
  let handle, marker;
  const id = 'pme-observation';

  function drawMarker() {
    marker?.remove();
    const t = theme(state.themeId);
    const el = document.createElement('div');
    el.className = 'pme-marker';
    el.style.setProperty('--pme-marker', t.marker);
    el.style.setProperty('--pme-core', t.markerCore);
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', 'Bezugsstandort');
    marker = new maplibre.Marker({ element: el }).setLngLat(state.reference).addTo(map);
  }

  function labelData() {
    const t = theme(state.themeId);
    const out = ringLabelData(state.reference, state.radiusKm);
    for (const f of out.features) f.properties.image = ensureImage(map, `pme-ringlabel|${state.themeId}|${f.properties.text}`, () => textImage(f.properties.text, t.text, t.halo, 10));
    return out;
  }

  function mount() {
    const t = theme(state.themeId);
    handle = bind(map, {
      before: 'pme-anchor-ring',
      sources: { [id]: geojson(ringData(state.reference, state.radiusKm)), [`${id}-labels`]: geojson(labelData()) },
      layers: [
        { id: `${id}-glow`, type: 'line', source: id, filter: ['get', 'main'], paint: { 'line-color': t.ringGlow, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 6, 11, 14], 'line-blur': 6 } },
        { id: `${id}-inner`, type: 'line', source: id, filter: ['!', ['get', 'main']], paint: { 'line-color': t.ring, 'line-width': 1, 'line-opacity': 0.55, 'line-dasharray': [3, 3] } },
        { id: `${id}-main`, type: 'line', source: id, filter: ['get', 'main'], paint: { 'line-color': t.ring, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 1.4, 11, 3] } },
        { id: `${id}-label`, slot: 'boundary', type: 'symbol', source: `${id}-labels`, layout: { 'icon-image': ['get', 'image'], 'symbol-sort-key': ['get', 'order'], 'icon-padding': 4 } },
      ],
    });
    drawMarker();
  }
  mount();
  return {
    remount: mount,
    refresh() { setData(map, id, ringData(state.reference, state.radiusKm)); setData(map, `${id}-labels`, labelData()); drawMarker(); },
    destroy() { marker?.remove(); handle?.remove(); },
  };
}
