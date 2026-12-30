// PremiumMap: Lebenszyklus, Kamera, Ebenen, Auswahl. MapLibre wird injiziert. Vertrag: docs/API.md
import { CONTRACT_VERSION } from './contract.js';
import { LayerManager } from './layer-manager.js';
import { assertLngLat, boundsOfRing, circleRing } from './geo.js';
import { buildStyle, groundFog, reliefOpacity, shadeAt, skyOf, validateDem } from '../styles/build-style.js';
import { CELESTIAL_DEFAULTS, celestialOptions, createCelestialEngine } from '../celestial/index.js';
import { LIGHT_PROFILES, resolveLight, rgbOf, skyColors } from './lighting.js';
import { theme } from '../styles/themes.js';
import { LAYER_TYPES } from '../layers/index.js';
import { createPlaces } from '../layers/places.js';
import { createHorizon } from '../layers/horizon.js';
import { setFarMode } from './far.js';
import { createWater } from '../layers/water.js';
import { createObservation } from '../layers/observation.js';
import { createCloudsLayerType } from '../layers/clouds.js';
import { createRadarTilesType } from '../layers/radar-tiles.js';
import { planView, capabilities } from '../views/profiles.js';
import { describe } from './details.js';
import { reducedMotion } from '../fx/gl.js';
import { frameMeter } from '../fx/quality.js';

export const VIEW_MODES = Object.freeze({
  flat: { label: 'Classic 2D', pitch: 0 },
  tilt: { label: '2.5D leicht', pitch: 30 },
  perspective: { label: '2.5D mittel', pitch: 45 },
  atmosphere: { label: '2.5D atmosphärisch', pitch: 60 },
  horizon: { label: 'Horizont', pitch: 74 },
});
/** Teile der Grundkarte, die sich ohne Stilwechsel aus- und einblenden lassen. */
export const BASEMAP = Object.freeze({ country: true, state: true, district: true, labels: true, occlude: false }); // occlude: Bei geneigter Karte verdecken Wolken die Ortsnamen dahinter
const PART = [['country', /^border-country/], ['state', /^border-state/], ['district', /^border-district/], ['labels', /^label-/]];
export const MAX_PITCH = 85; // ab etwa 72 Grad ist der Himmel im Bild

/** Stylesheets in den Baum der Karte: im Shadow DOM wirken die der Seite nicht. */
export function ensureStyles(node, urls) {
  const home = node.getRootNode?.() instanceof ShadowRoot ? node.getRootNode() : document.head;
  return Promise.all(urls.map((href) => [...home.querySelectorAll('link')].some((l) => l.href === new URL(href, document.baseURI).href) || new Promise((ok, no) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.onload = ok; l.onerror = () => no(new Error(`Stylesheet nicht geladen: ${href}`)); home.append(l); })));
}

export function createPremiumMap({ maplibre, container, moonImages = null, themeId = 'mitternacht', base = 'offline', geoBase, center = [8.48, 53.33], zoom = 7, radiusKm = 50, interactive = true, lighting = 'day', dem = null, scene = {}, antialias = 'auto', pixelRatio }) {
  if (!maplibre?.Map) throw new Error('MapLibre GL fehlt');
  assertLngLat(center, 'center');
  validateDem(dem);
  const state = { basemap: { ...BASEMAP }, dem, scene: { terrain: false, exaggeration: 1, shading: true, shadingStrength: 1, water: 0.85, far: 'clear', ...CELESTIAL_DEFAULTS, ...scene }, radii: { storm: null, danger: null }, aura: null, lighting, sun: null, moon: null, place: null, themeId, base, geoBase, reference: [...center], radiusKm, ready: false, destroyed: false };
  const listeners = new Map();
  const emit = (name, detail) => { for (const fn of listeners.get(name) ?? []) fn(detail); };
  const styleOf = () => buildStyle(state.themeId, { base: state.base, ...(state.geoBase ? { geoBase: state.geoBase } : {}), dem: state.dem });
  const reduced = reducedMotion;
  const contextOf = () => ({ dark: theme(state.themeId).dark, lighting: state.lighting, sun: state.sun, moon: state.moon, reference: [...state.reference], radii: { observation: state.radiusKm, ...state.radii } });

  const map = new maplibre.Map({
    container, style: styleOf(), center, zoom, pitch: 0, bearing: 0,
    maxPitch: MAX_PITCH, interactive, trackResize: false, attributionControl: { compact: true },
    // Kantenglättung vervierfacht den Bildspeicher; ab doppelter Pixeldichte unnötig.
    canvasContextAttributes: { antialias: antialias === 'auto' ? !((pixelRatio ?? globalThis.devicePixelRatio) >= 2) : !!antialias }, ...(pixelRatio ? { pixelRatio } : {}),
  });
  // Eigene Größenbeobachtung: Bei 0×0 darf MapLibre nicht umrechnen, sonst zeichnet es endlos weiter.
  const fit = () => { const el = map.getContainer(); if (!state.destroyed && el.clientWidth > 0 && el.clientHeight > 0) map.resize(); };
  const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
  sizes?.observe(map.getContainer());
  map.addControl(new maplibre.ScaleControl({ unit: 'metric' }), 'bottom-left');

  let layers = null, observation = null, places = null, horizon = null, water = null;
  const light = () => resolveLight(state.lighting, state.sun, state.moon);
  const celestial = createCelestialEngine(() => ({ profile: state.lighting, view: state.view, sun: state.sun, moon: state.moon, place: state.place, options: state.scene }), { moonImages });
  const look = () => { const l = light(), t = theme(state.themeId); return { ...skyColors(t, l), dir: l.dir, west: l.west ?? l.dir, sun: l.sun, veil: l.veil, strength: (state.view === 'hazard' ? 0.45 : 1) * Number(state.scene.water), water: rgbOf(t.water) }; };
  const addWater = () => {
    // Bei Gelände kostet jede eigene Ebene einen Texturensatz: daher direkt über den Gewässern.
    const order = map.getStyle().layers.map((l) => l.id);
    water = createWater(map, look, { before: order[order.indexOf('water') + 1] });
  };
  const queue = [];
  const whenReady = (fn) => (state.ready ? fn() : queue.push(fn));

  let behind = null, moved = false;
  const onStyle = () => {
    if (state.destroyed || !map.getLayer('pme-anchor-label')) return;
    if (!layers) {
      layers = new LayerManager(map, { ...LAYER_TYPES, clouds: createCloudsLayerType(), 'radar-tiles': createRadarTilesType(maplibre) }, (name, info) => emit(name, info));
      layers.onChange((list) => emit('layers', list));
      layers.setContext(contextOf());
      applyLighting();
      observation = createObservation(maplibre, map, state);
      places = createPlaces(maplibre, map, state);
      horizon = createHorizon(map, look, celestial.frame);
      addWater(); applyScene(); applyBasemap();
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
      addWater(); applyScene(); applyBasemap();
      state.ready = true;
      emit('theme', state.themeId);
      while (state.ready && queue.length) queue.shift()();
    }
  };
  map.once('load', onStyle);

  function applyLighting() {
    const l = light(), veil = l.veil, dark = theme(state.themeId).dark, night = Math.min(1, Math.max(0, (veil - 0.2) / 0.22));
    const tilt = state.scene.far === 'clear' ? 0 : map.getPitch?.() ?? 0; // „clear“: Karte ohne Bodennebel bis zum Horizont
    fogAt = groundFog(tilt); map.setSky?.(skyOf(state.themeId, l, tilt));
    if (map.getLayer('pme-night')) map.setPaintProperty('pme-night', 'background-opacity', veil * (dark ? 1 : 0.8));
    if (map.getLayer('built-lights')) map.setPaintProperty('built-lights', 'fill-opacity', night * 0.17);
    if (map.getLayer('terrain-shade')) { // Schummerung aus derselben Richtung wie Wolken und Schatten
      const k = state.scene.shadingStrength, warm = l.sun, top = Math.max(...warm), c = warm.map((v) => Math.round(255 * (0.35 + 0.65 * v / top)));
      map.setPaintProperty('terrain-shade', 'hillshade-illumination-direction', ((l.azimuth % 360) + 360) % 360);
      map.setPaintProperty('terrain-shade', 'hillshade-illumination-altitude', Math.min(60, Math.max(18, l.altitude)));
      map.setPaintProperty('terrain-shade', 'hillshade-highlight-color', `rgba(${c.join()},${Math.min(0.75, (0.40 - 0.30 * night / k ** 2) * k).toFixed(2)})`);
      map.setPaintProperty('terrain-shade', 'hillshade-exaggeration', shadeAt(k, state.dem?.maxzoom ?? 12));
    }
  }

  function applyBasemap() {
    for (const l of map.getStyle().layers) { const part = PART.find(([, r]) => r.test(l.id))?.[0]; if (part) map.setLayoutProperty(l.id, 'visibility', state.basemap[part] ? 'visible' : 'none'); }
    places?.refresh(); behind = null; orderLabels();
  }

  /** In der Draufsicht stehen Ortsnamen über den Wolken, damit man sieht, welcher Ort im Gewitter liegt. Geneigt ragen Wolken auf und verdecken, was hinter ihnen liegt. */
  function orderLabels() {
    const want = state.basemap.occlude && map.getPitch() > (behind ? 34 : 40);
    if (want === behind || !map.getLayer('pme-anchor-ring') || (!state.basemap.occlude && !moved)) return; // ohne occlude bleibt die Reihenfolge des Stils unberührt
    behind = want; moved ||= want;
    const before = want ? 'pme-anchor-boundary' : 'pme-anchor-ring';
    for (const { id } of map.getStyle().layers) if (/^(label-|pme-places)/.test(id)) map.moveLayer(id, before);
  }
  map.on('pitch', () => { if (state.ready && !state.destroyed) orderLabels(); });
  // 0.10.5: Nebel des Krieges. Nebel folgt der Neigung in 0,05er-Stufen; ferne Kacheln kommen gröber (MapLibre-LOD).
  let fogAt = null;
  setFarMode(map, state.scene.far);
  map.on('pitch', () => { if (state.ready && !state.destroyed && groundFog(state.scene.far === 'clear' ? 0 : map.getPitch()) !== fogAt) applyLighting(); });
  // Jede neue Bildquelle (Radar, Satellit) bekommt die gröbere Ferne einmal; MapLibre kennt keine Vorgabe für künftige Quellen.
  // Die Marke hängt am Quellobjekt: Nach Stilwechsel oder Kontextverlust entstehen neue Quellen und bekommen sie erneut.
  // Ausgenommen: Vektorkarte (sonst fehlen bei 76° Ortsnamen im Vordergrund) und Höhendaten (sonst sitzen Orte im Gebirge bis 3 px daneben, CI TER8-02).
  const lod = (e) => {
    if (!map.setSourceTileLodParams || (e && e.sourceDataType !== 'metadata')) return;
    for (const id of Object.keys(map.style?.tileManagers ?? {})) {
      const src = map.getSource(id);
      if (!src || src.__pmeLod || src.type !== 'raster') continue;
      src.__pmeLod = true;
      try { map.setSourceTileLodParams(3, 2.5, id); } catch { /* Quelle schon wieder fort */ }
    }
  };
  map.on('sourcedata', lod); map.once('load', () => lod());

  /** Ohne Höhenquelle bleibt die flache Karte – nichts wird ersetzt. */
  function applyScene() {
    const s = state.scene, on = !!state.dem && s.terrain && !!map.getSource('pme-dem');
    for (const id of ['terrain-tint', 'terrain-shade']) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', s.shading ? 'visible' : 'none');
    if (state.dem && map.getLayer('relief')) { // ohne Schummerung zeigt die Übersicht wieder das einfache Relief, wie ohne Höhenquelle
      const r = theme(state.themeId).relief; map.setPaintProperty('relief', 'raster-opacity', reliefOpacity(r, s.shading));
    }
    const now = map.getTerrain?.() ?? null;
    if (on ? now?.exaggeration !== s.exaggeration : now) {
      map.setTerrain(on ? { source: 'pme-dem', exaggeration: s.exaggeration } : null);
      // Bodentexturen passend zur Anzeige statt immer 1024²
      const r = on ? map.painter?.renderToTexture : null, dpr = map.getPixelRatio?.() ?? 1;
      if (r?.rttSize) r.rttSize = Math.min(r.rttSize, dpr >= 1.5 ? 1024 : 768);
      if (map.terrain?.meshSize && state.dem.maxzoom < 9) map.terrain.meshSize = 64; // Höhen ab 200 m Raster: ein Viertel der Dreiecke, Einzelheiten zeigt die Schummerung
    }
    map.triggerRepaint();
  }

  // Nach Kontextverlust alles aus dem Speicher neu aufbauen.
  map.on('webglcontextlost', () => { if (!layers || state.destroyed) return; state.ready = false; layers.detachAll({ contextLost: true }); if (map.terrain) { try { map.terrain.destroy(); } catch { /* Kontext ist schon weg */ } map.terrain = null; if (map._camera) map._camera.terrain = null; } emit('context', 'lost'); });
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

    setReference(lngLat) { state.reference = [...assertLngLat(lngLat, 'Referenzstandort')]; whenReady(() => { observation.refresh(); layers.setContext(contextOf()); }); },
    setObservationRadius(km) {
      if (!(km > 0 && km <= 2000)) throw new RangeError(`Radius außerhalb 0–2000 km: ${km}`);
      state.radiusKm = km;
      whenReady(() => { observation.refresh(); layers.setContext(contextOf()); });
    },
    /** Reihenfolge Gefahr ≤ Gewitter ≤ Beobachtung wird eingehalten. */
    setRadii({ observation: km = state.radiusKm, storm = state.radii.storm, danger = state.radii.danger, aura = state.aura } = {}) {
      for (const v of [storm, danger]) if (v !== null && !(v > 0)) throw new RangeError(`Radius ungültig: ${v}`);
      const s = storm === null ? null : Math.min(storm, km);
      state.radii = { storm: s, danger: danger === null ? null : Math.min(danger, s ?? km) };
      state.aura = aura;
      api.setObservationRadius(km);
    },
    get radii() { return { observation: state.radiusKm, ...state.radii }; },

    /** sun und moon liefert die Anwendung für die betrachtete Zeit (sunAt, moonAt); place { time, lngLat } richtet die Sterne aus. */
    setLighting(profile, sun = null, moon = null, place = null) {
      if (profile !== 'auto' && !LIGHT_PROFILES[profile]) throw new Error(`Unbekannte Lichtstimmung: ${profile}`);
      state.lighting = profile; state.sun = sun; state.moon = moon;
      state.place = place && Number.isFinite(new Date(place.time).getTime()) && Array.isArray(place.lngLat) && place.lngLat.every(Number.isFinite) ? { time: place.time, lngLat: [...place.lngLat] } : null;
      whenReady(() => { applyLighting(); layers.setContext(contextOf()); });
    },
    get lighting() { return state.lighting; },
    getLight() { const { label, source, altitude, azimuth, dir, exposure } = light(); return { profile: state.lighting, label, source, altitudeDeg: altitude, azimuthDeg: azimuth, dir: [...dir], exposure }; },
    /** Sonne und Mond, soweit sie gerade über dem Horizont stehen; source 'style' = gestalteter Stand ohne gelieferte Zeit. */
    getSky() { return celestial.describe(horizon?.meteors ?? 0); },
    setScene(patch = {}) {
      const next = { ...state.scene, ...patch };
      if (!(next.exaggeration >= 1 && next.exaggeration <= 6)) throw new RangeError('Überhöhung nur von 1 bis 6');
      if (!(next.shadingStrength >= 0.3 && next.shadingStrength <= 2)) throw new RangeError('Schummerung nur von 0,3 bis 2');
      next.water = Math.min(1, Math.max(0, Number(next.water))); next.terrain = !!next.terrain; next.shading = !!next.shading; Object.assign(next, celestialOptions(next));
      if (!['fog', 'clear'].includes(next.far)) throw new RangeError('far nur „fog“ oder „clear“');
      const shade = next.shadingStrength !== state.scene.shadingStrength || next.far !== state.scene.far; state.scene = next;
      setFarMode(map, next.far);
      whenReady(() => { applyScene(); if (shade) applyLighting(); });
    },
    /** Grenzen und Ortsnamen der Grundkarte: { country, state, district, labels }. Übersteht Stilwechsel. */
    setBaseMap(patch = {}) {
      for (const k of Object.keys(patch)) if (!(k in BASEMAP)) throw new TypeError(`Grundkarte kennt „${k}“ nicht`);
      state.basemap = { ...state.basemap, ...Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, !!v])) };
      whenReady(applyBasemap);
    },
    getBaseMap() { return { ...state.basemap }; },
    getScene() { return { ...state.scene, terrainAvailable: !!state.dem, terrainActive: !!map.getTerrain?.(), relief: state.dem && state.scene.shading ? 'Höhenquelle' : 'Natural-Earth-Schummerung' }; },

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
    /** Prozessor-, Akku- und tatsächlichen Grafikspeicherbedarf verrät kein Browser. */
    getDiagnostics() {
      const c = map.getCanvas(), gl = map.painter?.context?.gl, name = gl?.getParameter(gl.RENDERER), info = /^WebKit/.test(name) ? gl.getExtension('WEBGL_debug_renderer_info') : null; // Firefox nennt den Namen gleich
      return { canvas: [c.width, c.height], pixelRatio: map.getPixelRatio?.() ?? null, antialias: gl?.getContextAttributes?.()?.antialias ?? null, renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : name ?? null, frame: frameMeter(map).stats(), scene: api.getScene(), images: state.ready ? map.listImages().length : null, layers: layers?.stats() ?? {} };
    },
    resetDiagnostics() { frameMeter(map).reset(); },

    addLayer(id, spec) { whenReady(() => layers.add(id, spec)); },
    updateLayer(id, patch) { whenReady(() => layers.update(id, patch)); },
    setLayerVisible(id, v) { whenReady(() => layers.setVisible(id, v)); },
    setLayerOpacity(id, v) { whenReady(() => layers.setOpacity(id, v)); },
    moveLayer(id, delta) { whenReady(() => layers.move(id, delta)); },
    removeLayer(id) { whenReady(() => layers.remove(id)); },
    hasLayer(id) { return !!layers?.has(id); },
    listLayers() { return layers?.list() ?? []; },

    setTheme(id, newBase = state.base) {
      theme(id);
      if (id === state.themeId && newBase === state.base) return;
      state.themeId = id; state.base = newBase;
      whenReady(() => {
        state.ready = false;
        layers.detachAll();
        observation.detach(); places.detach();
        horizon.detach(); water?.detach();
        if (map.getTerrain?.()) map.setTerrain(null); // sonst zeichnet MapLibre Gelände, bevor der neue Stil bereit ist (etwa während eines Blitzes)
        map.once('style.load', onStyle);
        map.setStyle(styleOf(), { diff: false });
      });
    },

    /** Ansicht wechseln; Ausschnitt, Auswahl und Daten bleiben. Von Hand gesetzte Sichtbarkeit (overrides) hat Vorrang. */
    applyView(id, { camera = true, overrides } = {}) {
      const plan = planView(id, api.listLayers(), overrides);
      if (!plan.overlay) state.view = id;
      whenReady(() => {
        for (const l of plan.layers) { if (!layers.has(l.id)) continue; if (l.options) layers.setViewOptions(l.id, l.options); layers.setVisible(l.id, l.visible); }
        if (camera && plan.camera) api.setCamera(plan.camera);
        map.triggerRepaint(); // der Himmel richtet sich nach der Ansicht
        emit('view', plan);
      });
      return plan;
    },
    get view() { return state.view ?? null; },
    getCapabilities() { return capabilities(api.listLayers(), { terrain: !!state.dem, webgl2: typeof WebGL2RenderingContext !== 'undefined', reducedMotion: reduced() }); },
    inspect(lngLat) { assertLngLat(lngLat); return layers?.inspect(lngLat) ?? []; },
    sampleRadar(bounds, { id = 'radar', width, height } = {}) { return layers?.handle(id)?.grid?.(bounds, width, height) ?? null; },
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
      horizon?.detach(); water?.detach();
      layers?.destroy();
      listeners.clear();
      map.remove();
    },
  };
  return api;
}
