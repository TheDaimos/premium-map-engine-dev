// Ersatzkarte ohne WebGL: einfache 2D-Zeichnung derselben Fachdaten in der Draufsicht. Kein Premium-Bild, aber keine Warnung geht verloren.
// Gezeichnet werden Grundkarte, Niederschlag (Rohraster), Warnflächen, Gewässerabschnitte, Blitz-Cluster, Punkte, Pegel, Radien und Wolken als Scheiben.
// Alles andere meldet unsupported() ausdrücklich, statt still zu fehlen.
import { CONTRACT_VERSION } from '../core/contract.js';
import { LayerManager } from '../core/layer-manager.js';
import { assertLngLat, boundsOfRing, circleRing, distanceKm } from '../core/geo.js';
import { theme } from '../styles/themes.js';
import { projector } from '../synoptic/symbols.js';
import { planView, capabilities } from '../views/profiles.js';
import { cellAt, mergeGrids, renderPrecise, renderNoData, toMercator, validateGrid } from '../layers/raster-field.js';
import { prepareWarnings } from '../layers/warnings.js';
import { prepareSections } from '../layers/hydrology.js';
import { createClusterEngine, readStrikes } from '../lightning/cluster-engine.js';
import { CLUSTER_COLORS, clusterZoom } from '../lightning/cluster-profiles.js';
import { drawCloudSprites } from '../fx/cloud-sprites.js';
import { validateCloudAreas } from '../layers/cloud-model.js';

export const FALLBACK_TYPES = Object.freeze(['precipitation', 'warnings', 'water-sections', 'lightning', 'clouds', 'points', 'gauges']);
const ORDER = ['precipitation', 'clouds', 'warnings', 'water-sections', 'points', 'gauges', 'lightning'];

export function createFallbackMap({ container: target, themeId = 'mitternacht', geoBase = './fixtures/geo/', center = [8.48, 53.33], zoom = 7, radiusKm = 50 }) {
  assertLngLat(center, 'center');
  const container = typeof target === 'string' ? document.getElementById(target) : target;
  const state = { center: [...center], zoom, themeId, reference: [...center], radii: { observation: radiusKm, storm: null, danger: null }, gone: false, geo: {}, lighting: 'day' };
  const canvas = document.createElement('canvas'), note = document.createElement('div'), listeners = new Map(), records = new Map(), clusters = createClusterEngine();
  Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', touchAction: 'none' }); canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', 'Wetterkarte (vereinfachte Darstellung)');
  Object.assign(note.style, { position: 'absolute', left: '8px', bottom: '8px', padding: '4px 9px', borderRadius: '7px', background: '#07121fd9', color: '#dfe6ee', font: '12px system-ui,sans-serif' });
  if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
  container.append(canvas, note);
  const g = canvas.getContext('2d'), emit = (n, d) => { for (const fn of listeners.get(n) ?? []) fn(d); };
  let frame = 0;
  const draw = () => { if (!frame && !state.gone) frame = requestAnimationFrame(paint); };
  // LayerManager ohne Karte: gleiche Prüfung von Herkunft und Reihenfolge, aber keine MapLibre-Ebenen.
  const known = Object.fromEntries(['field', 'tint', 'atmosphere', 'area', 'hazard', 'cluster', 'point'].map((slot) => [slot, { slot, mount: () => null }]));
  const slotFor = { precipitation: 'field', clouds: 'atmosphere', warnings: 'area', 'water-sections': 'hazard', lightning: 'cluster' };
  const manager = new LayerManager(null, new Proxy({}, { get: (_, type) => (typeof type === 'string' ? known[slotFor[type] ?? 'point'] : undefined) }));
  const view = () => { const w = container.clientWidth || 1, h = container.clientHeight || 1, pr = projector(state.zoom), c = pr.to(state.center); return { w, h, pr, to: (p) => { const q = pr.to(p); return [q[0] - c[0] + w / 2, q[1] - c[1] + h / 2]; }, from: (x, y) => pr.from([x + c[0] - w / 2, y + c[1] - h / 2]) }; };
  const trace = (v, geometry) => { const lines = { LineString: [geometry.coordinates], MultiLineString: geometry.coordinates, Polygon: geometry.coordinates, MultiPolygon: geometry.coordinates.flat() }[geometry.type] ?? []; for (const l of lines) l.forEach((p, i) => { const q = v.to(p); if (i) g.lineTo(...q); else g.moveTo(...q); }); };
  const shape = (v, list, style) => { g.beginPath(); for (const f of list) if (f.geometry) trace(v, f.geometry); if (style.fill) { g.fillStyle = style.fill; g.fill('evenodd'); } if (style.stroke) { g.strokeStyle = style.stroke; g.lineWidth = style.width ?? 1; g.setLineDash(style.dash ?? []); g.stroke(); g.setLineDash([]); } };
  const images = new WeakMap();
  const PAINT = {
    precipitation(v, { data }) {
      const grid = data?.tiles ? mergeGrids(data.tiles) : data; validateGrid(grid);
      if (!images.has(data)) { const m = toMercator(grid, 3), rgba = renderPrecise(m), gaps = renderNoData(m); for (let i = 0; i < m.mask.length; i++) if (!m.mask[i]) rgba.set(gaps.subarray(i * 4, i * 4 + 4), i * 4); const c = document.createElement('canvas'); c.width = m.width; c.height = m.height; c.getContext('2d').putImageData(new ImageData(rgba, m.width, m.height), 0, 0); images.set(data, c); }
      const a = v.to([grid.west, grid.north]), b = v.to([grid.east, grid.south]); g.imageSmoothingEnabled = false; g.drawImage(images.get(data), a[0], a[1], b[0] - a[0], b[1] - a[1]);
    },
    clouds(v, { data, options }) {
      for (const area of validateCloudAreas(data)) { const c = v.to(area.center), edge = v.to([area.center[0], Math.min(84, area.center[1] + area.radiusKm / 111.2)]), scale = Math.abs(c[1] - edge[1]); drawCloudSprites(g, { ...area, style: area.style ?? options?.style, lighting: state.lighting, opacity: 0.28, detail: 0.08, project: ([x, y, z]) => ({ x: c[0] + x * scale, y: c[1] + y * scale, scale, depth: -z }) }); }
    },
    warnings(v, { data, options }) { for (const f of prepareWarnings(data, options).features) { const p = f.properties; shape(v, [f], { fill: p.status === 'expired' ? null : `${p.color}2e`, stroke: p.status === 'expired' ? '#8d98a5' : p.color, width: 1.5 + p.level * 0.5, dash: p.status === 'active' ? [] : [6, 4] }); } },
    'water-sections'(v, { data }) { for (const f of prepareSections(data).features) shape(v, [f], { stroke: f.properties.color, width: 3.5, dash: f.properties.status === 'forecast' ? [7, 4] : [] }); },
    points(v, { data }) { for (const f of data?.features ?? []) if (f.geometry) { const q = v.to(f.geometry.coordinates); g.beginPath(); g.arc(q[0], q[1], 5, 0, 7); g.fillStyle = '#dfe6ee'; g.fill(); g.strokeStyle = '#07121f'; g.stroke(); } },
    gauges(v, { data }) { for (const f of data?.features ?? []) if (f.geometry) { const q = v.to(f.geometry.coordinates); g.beginPath(); g.moveTo(q[0], q[1] - 7); g.lineTo(q[0] + 7, q[1]); g.lineTo(q[0], q[1] + 7); g.lineTo(q[0] - 7, q[1]); g.closePath(); g.fillStyle = '#0b1c30'; g.fill(); g.strokeStyle = '#e8d39a'; g.lineWidth = 1.6; g.stroke(); } },
    lightning(v, { data, options }) {
      const strikes = readStrikes(data).strikes.map((s) => (s.distance === null ? { ...s, distance: distanceKm(state.reference, [s.lon, s.lat]) } : s));
      const r = clusters.compute({ strikes, now: new Date(options?.now ?? Date.now()).getTime(), zoom: clusterZoom(state.zoom), radii: state.radii, profile: options?.profile, reference: state.reference, replay: options?.phase === 'replay' });
      g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const c of r.clusters) { const q = v.to([c.lon, c.lat]), color = c.state === 'extreme' ? CLUSTER_COLORS.extreme : c.state === 'active' ? CLUSTER_COLORS.active : CLUSTER_COLORS.older; g.beginPath(); g.arc(q[0], q[1], c.size / 2, 0, 7); g.fillStyle = '#0a0e15e6'; g.fill(); g.strokeStyle = color; g.lineWidth = 1.6; g.stroke(); g.fillStyle = '#fff'; g.font = '800 12px system-ui,sans-serif'; g.fillText(String(c.count), q[0], q[1]); }
      for (const i of r.individual) { const q = v.to([i.lon, i.lat]), d = i.status === 'danger' ? 7 : 4; g.strokeStyle = i.status === 'danger' ? CLUSTER_COLORS.danger : i.color; g.lineWidth = 2; g.beginPath(); g.moveTo(q[0] - d, q[1]); g.lineTo(q[0] + d, q[1]); g.moveTo(q[0], q[1] - d); g.lineTo(q[0], q[1] + d); g.stroke(); }
      state.counts = { delivered: data?.features?.length ?? 0, clustered: r.clusters.reduce((n, c) => n + c.count, 0), individual: r.individual.length };
    },
  };
  function paint() {
    frame = 0; if (state.gone) return;
    const v = view(), t = theme(state.themeId), dpr = Math.min(3, globalThis.devicePixelRatio || 1);
    canvas.width = v.w * dpr; canvas.height = v.h * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = t.water; g.fillRect(0, 0, v.w, v.h);
    shape(v, state.geo['world-land'] ?? [], { fill: t.land }); shape(v, state.geo.land ?? [], { fill: t.land }); shape(v, state.geo.rivers ?? [], { stroke: t.waterLine ?? t.water, width: 1 });
    shape(v, state.geo['boundary-state'] ?? [], { stroke: t.state, width: 0.8 }); shape(v, state.geo['boundary-country'] ?? [], { stroke: t.country, width: 1.3 });
    const problems = [];
    for (const r of [...records.values()].filter((x) => x.visible && PAINT[x.type]).sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type))) { g.save(); g.globalAlpha = r.opacity; try { PAINT[r.type](v, r); } catch (error) { problems.push(r.id); emit('error', error); } g.restore(); }
    for (const [km, color, dash] of [[state.radii.observation, t.ring, []], [state.radii.storm, CLUSTER_COLORS.older, [4, 5]], [state.radii.danger, CLUSTER_COLORS.danger, [6, 4]]]) if (km) shape(v, [{ geometry: { type: 'LineString', coordinates: circleRing(state.reference, km) } }], { stroke: color, width: 1.6, dash });
    const home = v.to(state.reference); g.beginPath(); g.arc(home[0], home[1], 5, 0, 7); g.fillStyle = t.marker; g.fill();
    const missing = api.unsupported();
    note.textContent = `Vereinfachte Karte ohne WebGL${missing.length ? ` · nicht dargestellt: ${missing.join(', ')}` : ''}${problems.length ? ` · fehlerhafte Daten: ${problems.join(', ')}` : ''}`;
  }
  Promise.all(['world-land', 'land', 'rivers', 'boundary-state', 'boundary-country'].map((n) => fetch(`${geoBase}${n}.geojson`).then((r) => r.json()).then((d) => { state.geo[n] = d.features; draw(); }).catch(() => emit('error', new Error(`Grundkarte ${n} nicht geladen`)))));
  const size = new ResizeObserver(draw); size.observe(container);
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (!drag) return; const v = view(); state.center = v.from(v.w / 2 - e.clientX + drag[0], v.h / 2 - e.clientY + drag[1]); drag = [e.clientX, e.clientY]; draw(); });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { drag = null; emit('camera', api.getCamera()); });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); api.setCamera({ zoom: state.zoom - e.deltaY / 400 }); }, { passive: false });

  const api = {
    contractVersion: CONTRACT_VERSION, fallback: true, map: null, ready: true,
    get themeId() { return state.themeId; }, get reference() { return [...state.reference]; }, get radiusKm() { return state.radii.observation; }, get radii() { return { ...state.radii }; },
    on(name, fn) { if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name).add(fn); if (name === 'ready') queueMicrotask(() => !state.gone && fn()); return () => listeners.get(name).delete(fn); },
    getCamera: () => ({ center: [...state.center], zoom: state.zoom, pitch: 0, bearing: 0 }),
    setCamera({ center: c, zoom: z } = {}) { if (c) state.center = [...assertLngLat(c)]; if (Number.isFinite(z)) state.zoom = Math.min(13, Math.max(1, z)); draw(); emit('camera', api.getCamera()); },
    getBounds() { const v = view(), a = v.from(0, v.h), b = v.from(v.w, 0); return [a, b]; },
    fitBounds([a, b]) { const v = view(), p = v.pr.to(a), q = v.pr.to(b), k = Math.min((v.w - 60) / Math.max(1, Math.abs(q[0] - p[0])), (v.h - 60) / Math.max(1, Math.abs(q[1] - p[1]))); api.setCamera({ center: v.pr.from([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]), zoom: state.zoom + Math.log2(k) }); },
    recenter() { api.setCamera({ center: state.reference }); }, fitRadius() { api.fitBounds(boundsOfRing(circleRing(state.reference, state.radii.observation))); },
    setReference(p) { state.reference = [...assertLngLat(p)]; draw(); },
    setObservationRadius(km) { if (!(km > 0 && km <= 2000)) throw new RangeError(`Radius außerhalb 0–2000 km: ${km}`); state.radii.observation = km; draw(); },
    setRadii(r = {}) { Object.assign(state.radii, Object.fromEntries(Object.entries(r).filter(([k]) => k in state.radii))); draw(); },
    setLighting(l) { state.lighting = l; draw(); }, setTheme(id) { theme(id); state.themeId = id; draw(); emit('theme', id); },
    addLayer(id, spec) { manager.add(id, spec); records.set(id, { id, type: spec.type, data: spec.data, options: { ...spec.options }, visible: spec.visible !== false, opacity: spec.opacity ?? 1 }); draw(); emit('layers', api.listLayers()); },
    updateLayer(id, { data, options, meta } = {}) { manager.update(id, { meta }); const r = records.get(id); if (data !== undefined) r.data = data; if (options) r.options = { ...r.options, ...options }; draw(); },
    setLayerVisible(id, v) { manager.setVisible(id, v); records.get(id).visible = !!v; draw(); }, setLayerOpacity(id, k) { manager.setOpacity(id, k); records.get(id).opacity = k; draw(); }, moveLayer(id, d) { manager.move(id, d); }, removeLayer(id) { manager.remove(id); records.delete(id); draw(); },
    hasLayer: (id) => records.has(id), listLayers: () => manager.list(), getLightningCounts: () => state.counts ?? null, getClusters: () => [], getSelectedCluster: () => null, selectCluster: () => null, stepCluster: () => null, endClusterBrowse() {}, focusCluster: () => false,
    getDiagnostics: () => ({ canvas: [canvas.width, canvas.height], fallback: true, layers: {} }), setViewMode() {},
    getCapabilities: () => capabilities(api.listLayers(), { webgl2: false }),
    applyView(id, { overrides } = {}) { const plan = planView(id, api.listLayers(), overrides); for (const l of plan.layers) api.setLayerVisible(l.id, l.visible); emit('view', plan); return plan; },
    inspect: (p) => [...records.values()].filter((r) => r.visible && r.type === 'precipitation').map((r) => ({ layer: r.id, kind: 'precipitation', ...cellAt(r.data?.tiles ? mergeGrids(r.data.tiles) : r.data, p) })),
    unsupported: () => [...new Set([...records.values()].filter((r) => r.visible && !PAINT[r.type]).map((r) => r.type))],
    resize: draw,
    destroy() { if (state.gone) return; state.gone = true; cancelAnimationFrame(frame); size.disconnect(); listeners.clear(); records.clear(); canvas.remove(); note.remove(); },
  };
  draw();
  return api;
}
/** Prüft WebGL2 ohne einen Kontext liegen zu lassen. */
export function hasWebGL2() {
  try { const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return false; gl.getExtension('WEBGL_lose_context')?.loseContext(); return true; } catch { return false; }
}
