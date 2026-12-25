// Ansichten der GewitterRadar-Familie. Ein Profil legt nur fest, welche vorhandenen Ebenen wie gezeigt werden.
// Es lädt nichts, erfindet nichts und ändert weder Clusterregeln noch Gefahrenbewertung. Eine Karteninstanz für alle.
const profile = (o) => Object.freeze({ needs: [], camera: null, options: {}, hide: [], ...o });
export const VIEW_PROFILES = Object.freeze({
  // Classic: bisherige Darstellung unverändert – keine neuen Effekte, keine angehobenen Cluster.
  classic: profile({ label: 'Classic', camera: { pitch: 0, bearing: 0 }, hide: ['clouds', 'synoptic', 'track'], options: { lightning: { mode: 'cluster', pins: false } } }),
  storm3d: profile({ label: 'Storm 3D', needs: ['clouds'], camera: { pitch: 68 }, hide: ['synoptic', 'wind-flow'], options: { clouds: { presence: 1, curtains: true }, lightning: { mode: 'combined', pins: true, damped: false } } }),
  radar: profile({ label: 'Radar', needs: ['precipitation'], camera: { pitch: 0, bearing: 0 }, hide: ['clouds', 'synoptic', 'lightning', 'track', 'gauges', 'points', 'water-sections'] }),
  synoptic: profile({ label: 'Synoptik', needs: ['synoptic'], camera: { pitch: 0, bearing: 0 }, hide: ['clouds', 'lightning', 'warnings', 'gauges', 'points', 'water-sections', 'motion', 'wind-arrows', 'wind-flow', 'track'] }),
  // Gefahrenlage: Effekte gedämpft, damit Warnungen und amtliche Abschnitte führen.
  hazard: profile({ label: 'Gefahrenlage', needs: ['warnings'], camera: { pitch: 48 }, hide: ['synoptic', 'wind-flow'], options: { clouds: { presence: 0.55 }, lightning: { mode: 'combined', pins: true, damped: true } } }),
  // Zeitreise ist kein eigener Kartentyp: Sie öffnet die Zeitleiste über der gerade gewählten Ansicht.
  time: profile({ label: 'Zeitreise', overlay: 'timeline' }),
});
export const VIEW_IDS = Object.freeze(Object.keys(VIEW_PROFILES));

/**
 * Vorschläge für Anwendungen: welche Ansichten, Bedienteile und Vorgaben zu einer Einbettung passen.
 * Reine Empfehlung – die Anwendung entscheidet. Classic bleibt in GewitterRadar der Startzustand.
 */
export const CONSUMER_PROFILES = Object.freeze({
  gewitterradar: { label: 'GewitterRadar', start: 'classic', views: ['classic', 'storm3d', 'radar', 'synoptic', 'hazard', 'time'], timeline: 'compact', interactive: true, clouds: { quality: 'auto', motion: 'calm' }, scene: { terrain: false, water: 0.85 } },
  'wsp-compact': { label: 'Weather Station Premium, kompakt', start: 'radar', views: [], timeline: 'none', interactive: false, clouds: { quality: 'eco', motion: 'static' }, scene: { terrain: false, water: 0 } },
  'wsp-expanded': { label: 'Weather Station Premium, aufgeklappt', start: 'hazard', views: ['radar', 'hazard', 'synoptic', 'time'], timeline: 'compact', interactive: true, clouds: { quality: 'auto', motion: 'calm' }, scene: { terrain: false, water: 0.85 } },
  'wsp-pro': { label: 'WSP PRO, Vollansicht', start: 'storm3d', views: ['storm3d', 'radar', 'synoptic', 'hazard', 'time'], timeline: 'expanded', interactive: true, clouds: { quality: 'auto', motion: 'calm' }, scene: { terrain: true, water: 0.85 } },
});

/** Berechnet Sichtbarkeit und Optionen je Ebene. Fehlende Daten werden benannt, nicht ersetzt. */
export function planView(id, layers, overrides = new Map()) {
  const p = VIEW_PROFILES[id];
  if (!p) throw new Error(`Unbekannte Ansicht: ${id}`);
  const types = new Set(layers.map((l) => l.type));
  return {
    id, camera: p.camera, overlay: p.overlay ?? null, missing: p.needs.filter((t) => !types.has(t)),
    layers: p.overlay ? [] : layers.map((l) => ({ id: l.id, visible: overrides.has(l.id) ? overrides.get(l.id) : !p.hide.includes(l.type), options: p.options[l.type] ?? null })),
  };
}

/** Fähigkeiten des Browsers und der vorhandenen Daten, damit Anwendungen Schalter ehrlich anbieten können. */
export function capabilities(layers = [], { webgl2 = true, reducedMotion = false, terrain = false } = {}) {
  const has = (t) => layers.some((l) => l.type === t);
  return {
    webgl2, reducedMotion, terrain: webgl2 && terrain, motion: webgl2 && has('clouds') && !reducedMotion, clouds: webgl2 && has('clouds'), lightning: has('lightning'), precipitation: has('precipitation'), synoptic: has('synoptic'), warnings: has('warnings'), water: has('water-sections') || has('gauges'),
    views: Object.fromEntries(VIEW_IDS.map((v) => [v, VIEW_PROFILES[v].needs.every(has) && (v !== 'storm3d' || webgl2)])),
  };
}
