// Goldene Beobachtungsringe und Premium-Standortmarker (nicht Teil der Wetterlayer).
import { circleRing, destination, featureCollection, feature } from '../core/geo.js';
import { bind, geojson, setData } from './base.js';
import { theme } from '../styles/themes.js';
import { ensureImage, textImage } from './icons.js';
import { CLUSTER_COLORS } from '../lightning/cluster-profiles.js';
import { AURA_DEFAULT, createRadiusAura } from './radius-aura.js';

/** Mit Gewitter- und Gefahrenradius entfallen die Drittelringe, damit jede Linie eine Bedeutung hat. */
export function ringData(reference, radiusKm, radii = {}) {
  const zones = [['storm', radii.storm], ['danger', radii.danger]].filter(([, km]) => km > 0);
  const fractions = zones.length ? [1] : [1, 2 / 3, 1 / 3];
  const rings = fractions.map((f, i) => feature({ type: 'LineString', coordinates: circleRing(reference, radiusKm * f) }, { main: i === 0, zone: 'observation', km: Math.round(radiusKm * f) }));
  for (const [zone, km] of zones) rings.push(feature({ type: 'LineString', coordinates: circleRing(reference, km) }, { main: false, zone, km: Math.round(km) }));
  return featureCollection(rings);
}

/** Ringzahlen am Nordpunkt; die äußere hat Vorrang, wenn es eng wird. */
export function ringLabelData(reference, radiusKm, radii = {}) {
  const zones = [radii.storm, radii.danger].filter((km) => km > 0);
  const labels = zones.length ? [1, ...zones.map((km) => km / radiusKm)] : [1, 2 / 3, 1 / 3];
  return featureCollection(labels.map((f, i) => feature({ type: 'Point', coordinates: destination(reference, radiusKm * f, 0) }, { text: `${Math.round(radiusKm * f)} km`, order: i })));
}

export function createObservation(maplibre, map, state) {
  let handle, marker, aura;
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
    const out = ringLabelData(state.reference, state.radiusKm, state.radii);
    for (const f of out.features) f.properties.image = ensureImage(map, `pme-ringlabel|${state.themeId}|${f.properties.text}`, () => textImage(f.properties.text, t.text, t.halo, 10));
    return out;
  }

  function mount() {
    const t = theme(state.themeId);
    handle = bind(map, {
      before: 'pme-anchor-ring',
      sources: { [id]: geojson(ringData(state.reference, state.radiusKm, state.radii)), [`${id}-labels`]: geojson(labelData()) },
      layers: [
        { id: `${id}-glow`, type: 'line', source: id, filter: ['get', 'main'], paint: { 'line-color': t.ringGlow, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 6, 11, 14], 'line-blur': 6 } },
        { id: `${id}-inner`, type: 'line', source: id, filter: ['all', ['!', ['get', 'main']], ['==', ['get', 'zone'], 'observation']], paint: { 'line-color': t.ring, 'line-width': 1, 'line-opacity': 0.55, 'line-dasharray': [3, 3] } },
        { id: `${id}-main`, type: 'line', source: id, filter: ['get', 'main'], paint: { 'line-color': t.ring, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 1.4, 11, 3] } },
        ...[['storm', CLUSTER_COLORS.older, [1.6, 2.6]], ['danger', CLUSTER_COLORS.danger, [2.6, 2]]].flatMap(([zone, color, dash]) => {
          const filter = ['==', ['get', 'zone'], zone], width = ['interpolate', ['linear'], ['zoom'], 5, 1.4, 11, 2.4];
          return [
            { id: `${id}-${zone}-case`, type: 'line', source: id, filter, paint: { 'line-color': t.dark ? '#04080f' : '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 3, 11, 5], 'line-opacity': 0.45 } },
            { id: `${id}-${zone}`, type: 'line', source: id, filter, paint: { 'line-color': t.dark ? color : zone === 'danger' ? '#c81f33' : '#1769c2', 'line-width': width, 'line-dasharray': dash } },
          ];
        }),
        { id: `${id}-label`, slot: 'boundary', type: 'symbol', source: `${id}-labels`, layout: { 'icon-image': ['get', 'image'], 'icon-anchor': 'bottom', 'icon-offset': [0, -1], 'symbol-sort-key': ['get', 'order'], 'icon-padding': 4 } },
      ],
    });
    aura = createRadiusAura(map, `${id}-aura`);
    map.addLayer(aura.layer, map.getLayer('pme-horizon') ? 'pme-horizon' : 'pme-anchor-field');
    updateAura();
    drawMarker();
  }
  function updateAura() {
    const { storm, danger } = state.radii ?? {}, t = theme(state.themeId);
    const items = storm || danger ? [{ km: state.radiusKm, color: t.dark ? CLUSTER_COLORS.active : '#b98a1c' }, ...(storm ? [{ km: storm, color: t.dark ? CLUSTER_COLORS.older : '#1769c2' }] : []), ...(danger ? [{ km: danger, color: t.dark ? CLUSTER_COLORS.danger : '#d32238', danger: true }] : [])] : [];
    aura.setData(state.reference, state.aura === false ? [] : items, state.aura || AURA_DEFAULT);
  }
  mount();
  return {
    remount: mount,
    detach() { if (map.getLayer(`${id}-aura`)) map.removeLayer(`${id}-aura`); handle?.remove(); handle = null; },
    refresh() { setData(map, id, ringData(state.reference, state.radiusKm, state.radii)); setData(map, `${id}-labels`, labelData()); updateAura(); drawMarker(); },
    destroy() { marker?.remove(); if (map.getLayer(`${id}-aura`)) map.removeLayer(`${id}-aura`); handle?.remove(); },
  };
}
