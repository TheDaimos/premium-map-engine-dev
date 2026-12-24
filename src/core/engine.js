// PremiumMap: Lebenszyklus, Kamera, Referenzstandort, Beobachtungsradius, Layer und Auswahl.
// MapLibre wird injiziert (keine harte Abhängigkeit, kein CDN).
import { CONTRACT_VERSION } from './contract.js';
import { LayerManager } from './layer-manager.js';
import { assertLngLat, boundsOfRing, circleRing } from './geo.js';
import { buildStyle } from '../styles/build-style.js';
import { theme } from '../styles/themes.js';
import { LAYER_TYPES } from '../layers/index.js';
import { createPlaces } from '../layers/places.js';
import { createObservation } from '../layers/observation.js';
import { createCloudsLayerType } from '../layers/clouds.js';

export const VIEW_MODES = Object.freeze({
  flat: { label: 'Classic 2D', pitch: 0 },
  tilt: { label: '2.5D leicht', pitch: 30 },
  perspective: { label: '2.5D mittel', pitch: 45 },
  atmosphere: { label: '2.5D atmosphärisch', pitch: 60 },
});
export const MAX_PITCH = 70;

export function createPremiumMap({ maplibre, container, themeId = 'mitternacht', base = 'offline', geoBase, center = [8.48, 53.33], zoom = 7, radiusKm = 50, interactive = true }) {
  if (!maplibre?.Map) throw new Error('MapLibre GL fehlt');
  assertLngLat(center, 'center');
  const state = { themeId, base, geoBase, reference: [...center], radiusKm, ready: false, destroyed: false };
  const listeners = new Map();
  const emit = (name, detail) => { for (const fn of listeners.get(name) ?? []) fn(detail); };
  const styleOf = () => buildStyle(state.themeId, { base: state.base, ...(state.geoBase ? { geoBase: state.geoBase } : {}) });
  const reduced = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

  const map = new maplibre.Map({
    container, style: styleOf(), center, zoom, pitch: 0, bearing: 0,
    maxPitch: MAX_PITCH, interactive, attributionControl: { compact: true },
    canvasContextAttributes: { antialias: true },
  });
  map.addControl(new maplibre.ScaleControl({ unit: 'metric' }), 'bottom-left');

  let layers = null, observation = null, places = null;
  const queue = [];
  const whenReady = (fn) => (state.ready ? fn() : queue.push(fn));

  const onStyle = () => {
    if (state.destroyed || !map.getLayer('pme-anchor-label')) return;
    if (!layers) {
      layers = new LayerManager(map, { ...LAYER_TYPES, clouds: createCloudsLayerType(maplibre) });
      layers.onChange((list) => emit('layers', list));
      layers.setContext({ dark: theme(state.themeId).dark });
      observation = createObservation(maplibre, map, state);
      places = createPlaces(maplibre, map, state);
      state.ready = true;
      queue.splice(0).forEach((fn) => fn());
      emit('ready');
    } else {
      layers.setContext({ dark: theme(state.themeId).dark });
      layers.remountAll();
      observation.remount();
      places.remount();
      state.ready = true;
      emit('theme', state.themeId);
      while (state.ready && queue.length) queue.shift()();
    }
  };
  map.once('load', onStyle);

  map.on('click', (e) => {
    if (!layers) return;
    const ids = layers.selectableIds().filter((id) => map.getLayer(id));
    const box = [[e.point.x - 6, e.point.y - 6], [e.point.x + 6, e.point.y + 6]];
    const seen = new Set(), hits = [];
    for (const f of ids.length ? map.queryRenderedFeatures(box, { layers: ids }) : []) {
      const key = `${f.source}|${f.properties.id ?? JSON.stringify(f.properties)}`;
      if (!seen.has(key)) { seen.add(key); hits.push({ layer: f.source.replace(/^pme-/, ''), properties: f.properties }); }
    }
    layers.highlight(hits.map((h) => h.properties.id).filter(Boolean));
    emit('select', { lngLat: [e.lngLat.lng, e.lngLat.lat], hits });
  });
  map.on('moveend', () => emit('camera', api.getCamera()));
  map.on('error', (e) => emit('error', e.error ?? e));

  const api = {
    contractVersion: CONTRACT_VERSION,
    get map() { return map; }, // nur für Labor und Diagnose
    get themeId() { return state.themeId; },
    get base() { return state.base; },
    get radiusKm() { return state.radiusKm; },
    get reference() { return [...state.reference]; },
    get ready() { return state.ready; },
    on(name, fn) { if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name).add(fn); return () => listeners.get(name).delete(fn); },

    getCamera() { const c = map.getCenter(); return { center: [c.lng, c.lat], zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() }; },
    setCamera(cam, { animate = true } = {}) { map[animate && !reduced() ? 'easeTo' : 'jumpTo'](cam); },
    setViewMode(mode) { const m = VIEW_MODES[mode]; if (!m) throw new Error(`Unbekannter Kartenmodus: ${mode}`); api.setCamera({ pitch: m.pitch }); },
    getBounds() { const b = map.getBounds(); return [[b.getWest(), b.getSouth()], [b.getEast(), b.getNorth()]]; },
    fitBounds(bounds, opts = {}) { map.fitBounds(bounds, { padding: 40, duration: reduced() ? 0 : 700, pitch: map.getPitch(), bearing: map.getBearing(), ...opts }); },
    recenter() { api.setCamera({ center: state.reference }); },
    fitRadius() { api.fitBounds(boundsOfRing(circleRing(state.reference, state.radiusKm))); },

    /** Bezugsstandort ändern. Die Kamera bleibt, wo sie ist. */
    setReference(lngLat) { state.reference = [...assertLngLat(lngLat, 'Referenzstandort')]; whenReady(() => observation.refresh()); },
    /** Fachlicher Radius. Ändert weder Kamera noch sichtbare Wetterdaten. */
    setObservationRadius(km) {
      if (!(km > 0 && km <= 2000)) throw new RangeError(`Radius außerhalb 0–2000 km: ${km}`);
      state.radiusKm = km;
      whenReady(() => observation.refresh());
    },

    addLayer(id, spec) { whenReady(() => layers.add(id, spec)); },
    updateLayer(id, patch) { whenReady(() => layers.update(id, patch)); },
    setLayerVisible(id, v) { whenReady(() => layers.setVisible(id, v)); },
    setLayerOpacity(id, v) { whenReady(() => layers.setOpacity(id, v)); },
    moveLayer(id, delta) { whenReady(() => layers.move(id, delta)); },
    removeLayer(id) { whenReady(() => layers.remove(id)); },
    hasLayer(id) { return !!layers?.has(id); },
    listLayers() { return layers?.list() ?? []; },

    /** Stilwechsel ohne Neuinitialisierung: Kamera und Layerdaten bleiben erhalten. */
    setTheme(id, newBase = state.base) {
      theme(id);
      if (id === state.themeId && newBase === state.base) return;
      state.themeId = id; state.base = newBase;
      // Während des Wechsels werden Layer-Aufrufe eingereiht und danach ausgeführt.
      whenReady(() => {
        state.ready = false;
        layers.detachAll();
        map.once('style.load', onStyle);
        map.setStyle(styleOf(), { diff: false });
      });
    },

    resize() { map.resize(); },
    destroy() {
      if (state.destroyed) return;
      state.destroyed = true;
      queue.length = 0;
      observation?.destroy();
      places?.destroy();
      layers?.destroy();
      listeners.clear();
      map.remove();
    },
  };
  return api;
}
