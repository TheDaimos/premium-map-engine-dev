// Goldene Beobachtungsringe und Premium-Standortmarker (nicht Teil der Wetterlayer).
import { circleRing, destination, featureCollection, feature } from '../core/geo.js';
import { bind, geojson, setData } from './base.js';
import { theme } from '../styles/themes.js';

export function ringData(reference, radiusKm) {
  const rings = [1, 2 / 3, 1 / 3].map((f, i) => feature({ type: 'LineString', coordinates: circleRing(reference, radiusKm * f) }, { main: i === 0, km: Math.round(radiusKm * f) }));
  return featureCollection(rings);
}

export function createObservation(maplibre, map, state) {
  let handle, marker, labels = [];
  const clearDom = () => { marker?.remove(); labels.forEach((m) => m.remove()); labels = []; };

  const domNode = (cls, text) => { const n = document.createElement('div'); n.className = cls; if (text) n.textContent = text; return n; };

  function drawDom() {
    clearDom();
    const t = theme(state.themeId);
    const el = domNode('pme-marker');
    el.style.setProperty('--pme-marker', t.marker);
    el.style.setProperty('--pme-core', t.markerCore);
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', 'Bezugsstandort');
    marker = new maplibre.Marker({ element: el }).setLngLat(state.reference).addTo(map);
    for (const f of [1, 2 / 3, 1 / 3]) {
      const n = domNode('pme-ring-label', `${Math.round(state.radiusKm * f)} km`);
      n.style.color = t.text; n.style.background = t.halo;
      labels.push(new maplibre.Marker({ element: n }).setLngLat(destination(state.reference, state.radiusKm * f, 0)).addTo(map));
    }
  }

  function mount() {
    const t = theme(state.themeId);
    const id = 'pme-observation';
    handle = bind(map, {
      before: 'pme-anchor-ring',
      sources: { [id]: geojson(ringData(state.reference, state.radiusKm)) },
      layers: [
        { id: `${id}-glow`, type: 'line', source: id, filter: ['get', 'main'], paint: { 'line-color': t.ringGlow, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 6, 11, 14], 'line-blur': 6 } },
        { id: `${id}-inner`, type: 'line', source: id, filter: ['!', ['get', 'main']], paint: { 'line-color': t.ring, 'line-width': 1, 'line-opacity': 0.55, 'line-dasharray': [3, 3] } },
        { id: `${id}-main`, type: 'line', source: id, filter: ['get', 'main'], paint: { 'line-color': t.ring, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 1.4, 11, 3] } },
      ],
    });
    drawDom();
  }
  mount();
  return {
    remount: mount,
    refresh() { setData(map, 'pme-observation', ringData(state.reference, state.radiusKm)); drawDom(); },
    destroy() { clearDom(); handle?.remove(); },
  };
}
