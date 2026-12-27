// Ansichten legen nur fest, welche vorhandenen Ebenen wie gezeigt werden.
const profile = (o) => Object.freeze({ needs: [], camera: null, options: {}, hide: [], ...o });
export const VIEW_PROFILES = Object.freeze({
  // Classic: bisherige Darstellung unverändert – keine neuen Effekte, keine angehobenen Cluster.
  classic: profile({ label: 'Classic', camera: { pitch: 0, bearing: 0 }, hide: ['clouds', 'synoptic', 'track'], options: { lightning: { mode: 'cluster', pins: false } } }),
  storm3d: profile({ label: 'Storm 3D', needs: ['clouds'], camera: { pitch: 68 }, hide: ['synoptic', 'wind-flow'], options: { clouds: { presence: 1, curtains: true }, lightning: { mode: 'combined', pins: true, damped: false } } }),
  radar: profile({ label: 'Radar', needs: ['precipitation|radar-tiles'], camera: { pitch: 0, bearing: 0 }, hide: ['clouds', 'synoptic', 'lightning', 'track', 'gauges', 'points', 'water-sections'] }),
  synoptic: profile({ label: 'Synoptik', needs: ['synoptic'], camera: { pitch: 0, bearing: 0 }, hide: ['clouds', 'lightning', 'warnings', 'gauges', 'points', 'water-sections', 'motion', 'wind-arrows', 'wind-flow', 'track'] }),
  // Gefahrenlage: Effekte gedämpft, damit Warnungen und amtliche Abschnitte führen.
  hazard: profile({ label: 'Gefahrenlage', needs: ['warnings'], camera: { pitch: 48 }, hide: ['synoptic', 'wind-flow'], options: { clouds: { presence: 0.55 }, lightning: { mode: 'combined', pins: true, damped: true } } }),
  time: profile({ label: 'Zeitreise', overlay: 'timeline' }),
});
export const VIEW_IDS = Object.freeze(Object.keys(VIEW_PROFILES));

export function planView(id, layers, overrides = new Map()) {
  const p = VIEW_PROFILES[id];
  if (!p) throw new Error(`Unbekannte Ansicht: ${id}`);
  const types = new Set(layers.map((l) => l.type));
  return {
    id, camera: p.camera, overlay: p.overlay ?? null, missing: p.needs.filter((t) => !t.split('|').some((x) => types.has(x))),
    layers: p.overlay ? [] : layers.map((l) => ({ id: l.id, visible: overrides.has(l.id) ? overrides.get(l.id) : !p.hide.includes(l.type), options: p.options[l.type] ?? null })),
  };
}

export function capabilities(layers = [], { webgl2 = true, reducedMotion = false, terrain = false } = {}) {
  const has = (t) => layers.some((l) => t.split('|').includes(l.type));
  return {
    webgl2, reducedMotion, terrain: webgl2 && terrain, motion: webgl2 && has('clouds') && !reducedMotion, clouds: webgl2 && has('clouds'), lightning: has('lightning'), activity: webgl2 && has('clouds') && layers.some((l) => l.type === 'lightning' && l.activity === true), precipitation: has('precipitation|radar-tiles'), synoptic: has('synoptic'), warnings: has('warnings'), water: has('water-sections') || has('gauges'),
    views: Object.fromEntries(VIEW_IDS.map((v) => [v, VIEW_PROFILES[v].needs.every(has) && (v !== 'storm3d' || webgl2)])),
  };
}
