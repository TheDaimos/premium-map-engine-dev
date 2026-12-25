// PremiumMap: Lebenszyklus, Kamera, Referenzstandort, Beobachtungsradius, Layer und Auswahl.
// MapLibre wird injiziert (keine harte Abhängigkeit, kein CDN).
import { CONTRACT_VERSION } from './contract.js';
import { LayerManager } from './layer-manager.js';
import { assertLngLat, boundsOfRing, circleRing } from './geo.js';
import { buildStyle, skyOf } from '../styles/build-style.js';
import { theme } from '../styles/themes.js';
import { LAYER_TYPES } from '../layers/index.js';
import { createPlaces } from '../layers/places.js';
import { createHorizon } from '../layers/horizon.js';
import { createObservation } from '../layers/observation.js';
import { createCloudsLayerType } from '../layers/clouds.js';
import { LIGHT_PROFILES } from '../layers/cloud-model.js';
import { planView, capabilities } from '../views/profiles.js';
import { describe } from './details.js';
import { reducedMotion } from '../fx/gl.js';

export const VIEW_MODES = Object.freeze({
  flat: { label: 'Classic 2D', pitch: 0 },
  tilt: { label: '2.5D leicht', pitch: 30 },
  perspective: { label: '2.5D mittel', pitch: 45 },
  atmosphere: { label: '2.5D atmosphärisch', pitch: 60 },
  horizon: { label: 'Horizont', pitch: 74 },
});
export const MAX_PITCH = 78;

export function createPremiumMap({ maplibre, container, themeId = 'mitternacht', base = 'offline', geoBase, center = [8.48, 53.33], zoom = 7, radiusKm = 50, interactive = true, lighting = 'day' }) {
  if (!maplibre?.Map) throw new Error('MapLibre GL fehlt');
  assertLngLat(center, 'center');
  const state = { radii: { storm: null, danger: null }, aura: null, lighting, sun: null, themeId, base, geoBase, reference: [...center], radiusKm, ready: false, destroyed: false };
  const listeners = new Map();
  const emit = (name, detail) => { for (const fn of listeners.get(name) ?? []) fn(detail); };
  const styleOf = () => buildStyle(state.themeId, { base: state.base, ...(state.geoBase ? { geoBase: state.geoBase } : {}) });
  const reduced = reducedMotion;
  /** Von der Anwendung vorgegebene Radien; PME leitet daraus keine Gefahrenstufe ab. */
  const contextOf = () => ({ dark: theme(state.themeId).dark, lighting: state.lighting, sun: state.sun, reference: [...state.reference], radii: { observation: state.radiusKm, ...state.radii } });

  const map = new maplibre.Map({
    container, style: styleOf(), center, zoom, pitch: 0, bearing: 0,
    maxPitch: MAX_PITCH, interactive, trackResize: false, attributionControl: { compact: true },
    canvasContextAttributes: { antialias: true },
  });
  // Eigene Größenbeobachtung: Bei verborgener Karte (0×0) darf MapLibre nicht umrechnen, sonst zeichnet es gelegentlich endlos weiter.
  const fit = () => { const el = map.getContainer(); if (!state.destroyed && el.clientWidth > 0 && el.clientHeight > 0) map.resize(); };
  const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
  sizes?.observe(map.getContainer());
  map.addControl(new maplibre.ScaleControl({ unit: 'metric' }), 'bottom-left');

  let layers = null, observation = null, places = null, horizon = null;
  const queue = [];
  const whenReady = (fn) => (state.ready ? fn() : queue.push(fn));

  const onStyle = () => {
    if (state.destroyed || !map.getLayer('pme-anchor-label')) return;
    if (!layers) {
      layers = new LayerManager(map, { ...LAYER_TYPES, clouds: createCloudsLayerType() }, (name, info) => emit(name, info));
      layers.onChange((list) => emit('layers', list));
      layers.setContext(contextOf());
      applyLighting();
      observation = createObservation(maplibre, map, state);
      places = createPlaces(maplibre, map, state);
      horizon = createHorizon(map, () => skyOf(state.themeId, state.lighting)['horizon-color']);
      state.ready = true;
      queue.splice(0).forEach((fn) => fn());
      emit('ready');
    } else {
      applyLighting();
      layers.setContext(contextOf());
      layers.remountAll();
      observation.remount();
      places.remount();
      horizon.mount();
      state.ready = true;
      emit('theme', state.themeId);
      while (state.ready && queue.length) queue.shift()();
    }
  };
  map.once('load', onStyle);

  /** Nachtstimmung: Schleier über der Grundkarte, unter allen Wetterdaten. Fachfarben bleiben unverändert. */
  function applyLighting() {
    map.setSky?.(skyOf(state.themeId, state.lighting));
    const veil = { night: 0.42, dusk: 0.20, storm: 0.12 }[state.lighting] ?? 0, dark = theme(state.themeId).dark;
    if (map.getLayer('pme-night')) map.setPaintProperty('pme-night', 'background-opacity', veil * (dark ? 1 : 0.8));
    if (map.getLayer('built-lights')) map.setPaintProperty('built-lights', 'fill-opacity', state.lighting === 'night' ? 0.17 : 0);
  }

  // MapLibre kann eigene Ebenen nach einem Kontextverlust nicht selbst wiederherstellen: alles aus dem Speicher neu aufbauen.
  map.on('webglcontextlost', () => { if (!layers || state.destroyed) return; state.ready = false; layers.detachAll({ contextLost: true }); emit('context', 'lost'); });
  map.on('webglcontextrestored', () => {
    if (!layers || state.destroyed) return;
    map.once('style.load', () => { onStyle(); emit('context', 'restored'); });
    map.setStyle(styleOf(), { diff: false });
  });

  map.on('click', (e) => {
    if (!layers) return;
    const ids = layers.selectableIds().filter((id) => map.getLayer(id));
    const box = [[e.point.x - 6, e.point.y - 6], [e.point.x + 6, e.point.y + 6]];
    const seen = new Set(), hits = layers.pick(e.point).map((h) => ({ ...h, detail: describe(h.properties) }));
    for (const f of ids.length ? map.queryRenderedFeatures(box, { layers: ids }) : []) {
      const key = `${f.source}|${f.properties.id ?? JSON.stringify(f.properties)}`;
      if (!seen.has(key)) { seen.add(key); hits.push({ layer: layers.ownerOf(f.layer.id), properties: f.properties, detail: describe(f.properties) }); }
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
    setReference(lngLat) { state.reference = [...assertLngLat(lngLat, 'Referenzstandort')]; whenReady(() => { observation.refresh(); layers.setContext(contextOf()); }); },
    /** Fachlicher Radius. Ändert weder Kamera noch sichtbare Wetterdaten. */
    setObservationRadius(km) {
      if (!(km > 0 && km <= 2000)) throw new RangeError(`Radius außerhalb 0–2000 km: ${km}`);
      state.radiusKm = km;
      whenReady(() => { observation.refresh(); layers.setContext(contextOf()); });
    },
    /** Zusätzlich Gewitter- und Gefahrenradius (km oder null). Reihenfolge Gefahr ≤ Gewitter ≤ Beobachtung wird eingehalten. */
    setRadii({ observation: km = state.radiusKm, storm = state.radii.storm, danger = state.radii.danger, aura = state.aura } = {}) {
      for (const v of [storm, danger]) if (v !== null && !(v > 0)) throw new RangeError(`Radius ungültig: ${v}`);
      const s = storm === null ? null : Math.min(storm, km);
      state.radii = { storm: s, danger: danger === null ? null : Math.min(danger, s ?? km) };
      state.aura = aura;
      api.setObservationRadius(km);
    },
    get radii() { return { observation: state.radiusKm, ...state.radii }; },

    /** Lichtstimmung der Darstellung; sun = optional { altitudeDeg, azimuthDeg } der Anwendung. */
    setLighting(profile, sun = null) {
      if (!LIGHT_PROFILES[profile]) throw new Error(`Unbekannte Lichtstimmung: ${profile}`);
      state.lighting = profile; state.sun = sun;
      whenReady(() => { applyLighting(); layers.setContext(contextOf()); });
    },
    get lighting() { return state.lighting; },

    // Blitz-Cluster: Daten und Aktionen für die Navigation der Anwendung. id = Layername, Vorgabe „lightning“.
    getClusters(id = 'lightning') { return layers?.handle(id)?.lightning?.clusters() ?? []; },
    getSelectedCluster(id = 'lightning') { return layers?.handle(id)?.lightning?.selected() ?? null; },
    selectCluster(clusterId, id = 'lightning') { return layers?.handle(id)?.lightning?.select(clusterId) ?? null; },
    stepCluster(delta = 1, { focus = true, id = 'lightning' } = {}) {
      const l = layers?.handle(id)?.lightning, hit = l?.step(delta) ?? null;
      if (hit && focus) l.focus(hit.id, { duration: reduced() ? 0 : 1220 });
      return hit;
    },
    endClusterBrowse(id = 'lightning') { layers?.handle(id)?.lightning?.endBrowse(); },
    focusCluster(clusterId, id = 'lightning') { return layers?.handle(id)?.lightning?.focus(clusterId, { duration: reduced() ? 0 : 1220 }) ?? false; },
    getLightningCounts(id = 'lightning') { return layers?.handle(id)?.lightning?.counts() ?? null; },
    getDiagnostics() { const c = map.getCanvas(); return { canvas: [c.width, c.height], pixelRatio: map.getPixelRatio?.() ?? null, layers: layers?.stats() ?? {} }; },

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
        observation.detach();
        horizon.detach();
        map.once('style.load', onStyle);
        map.setStyle(styleOf(), { diff: false });
      });
    },

    /**
     * Wechselt die Ansicht auf derselben Karte. Mittelpunkt, Zoom, Auswahl, Daten und Kartenstil bleiben erhalten.
     * Rückgabe: { missing } – benötigte, aber nicht gelieferte Ebenen. Von Hand gesetzte Sichtbarkeit (overrides) hat Vorrang.
     */
    applyView(id, { camera = true, overrides } = {}) {
      const plan = planView(id, api.listLayers(), overrides);
      if (!plan.overlay) state.view = id;
      whenReady(() => {
        for (const l of plan.layers) { if (!layers.has(l.id)) continue; if (l.options) layers.update(l.id, { options: l.options }); layers.setVisible(l.id, l.visible); }
        if (camera && plan.camera) api.setCamera(plan.camera);
        emit('view', plan);
      });
      return plan;
    },
    get view() { return state.view ?? null; },
    getCapabilities() { return capabilities(api.listLayers(), { webgl2: typeof WebGL2RenderingContext !== 'undefined', reducedMotion: reduced() }); },
    /** Originalwerte der Rasterfelder an einem Ort (nicht der eingefärbte oder geglättete Bildwert). */
    inspect(lngLat) { assertLngLat(lngLat); return layers?.inspect(lngLat) ?? []; },
    /** Kleines Standbild der fertigen Karte, z. B. für Zeitvorschauen. */
    snapshot({ width = 240, height = 135, timeout = 20000 } = {}) {
      return new Promise((resolve) => {
        const done = () => { clearTimeout(timer); map.off('idle', take); };
        const take = () => {
          if (layers?.busy()) return void map.once('idle', take);
          map.once('render', () => {
            const from = map.getCanvas(), c = document.createElement('canvas'), k = Math.max(width / from.width, height / from.height);
            c.width = width; c.height = height;
            c.getContext('2d').drawImage(from, (width - from.width * k) / 2, (height - from.height * k) / 2, from.width * k, from.height * k);
            done(); resolve(c);
          });
          map.triggerRepaint();
        };
        const timer = setTimeout(() => { done(); resolve(null); }, timeout);
        if (state.destroyed) { done(); return resolve(null); }
        map.loaded() && !layers?.busy() ? take() : map.once('idle', take);
      });
    },

    resize: fit,
    destroy() {
      if (state.destroyed) return;
      state.destroyed = true;
      queue.length = 0;
      sizes?.disconnect();
      observation?.destroy();
      places?.destroy();
      horizon?.detach();
      layers?.destroy();
      listeners.clear();
      map.remove();
    },
  };
  return api;
}
