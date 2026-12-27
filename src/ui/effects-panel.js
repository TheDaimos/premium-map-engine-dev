// Schalterblock der Darstellung. Ändert nie Fachinformationen; den Zustand speichert die Anwendung.
import { LIGHT_PROFILES } from '../core/lighting.js';
import { MOTION_PROFILES } from '../fx/cloud-motion.js';
import { QUALITY_LEVELS } from '../layers/cloud-model.js';
import { CELESTIAL_MODES } from '../celestial/index.js';

/** Blitzschalter als Optionen der Ebene `lightning`; `flashes` schaltet beide Mechanismen gemeinsam. */
export const lightningOptions = (v) => ({ effects: v.flashes, atmosphere: v.atmosphere, atmosphereStrength: v.atmosphereStrength, dynamicActivity: v.dynamicActivity, events: v.events, eventStrength: v.eventStrength, groundUnknown: v.groundUnknown });

export const EFFECT_DEFAULTS = Object.freeze({ motion: 'calm', flashes: true, atmosphere: true, atmosphereStrength: 1, dynamicActivity: true, events: true, eventStrength: 1, groundUnknown: true, curtains: true, terrain: false, exaggeration: 1, water: true, celestial: 'auto', stars: 'figures', moon: 'real', lighting: 'day', quality: 'auto' });
const labels = (o) => Object.entries(o).map(([k, v]) => [k, v.label ?? v]);
const STRENGTH = [[0.55, 'dezent'], [1, 'normal'], [1.35, 'kräftig']], NUMBERS = new Set(['exaggeration', 'atmosphereStrength', 'eventStrength']);
const CONTROLS = [
  ['motion', 'Wolkenbewegung', labels(MOTION_PROFILES), 'motion', 'im Gerät „Bewegung reduzieren“ aktiv oder keine Wolken geliefert'],
  ['flashes', 'Blitzeffekte (illustrativ)', null, 'lightning', 'keine Blitze geliefert'],
  ['atmosphere', 'Atmosphärische Blitze (Illustration)', null, 'activity', 'keine Gewitteraktivität oder keine Wolken geliefert'],
  ['atmosphereStrength', 'Stärke atmosphärisch', STRENGTH, 'activity', 'keine Gewitteraktivität oder keine Wolken geliefert'],
  ['dynamicActivity', 'Folgt der Gewitteraktivität', null, 'activity', 'keine Gewitteraktivität oder keine Wolken geliefert'],
  ['events', 'Blitze zu gemeldeten Ereignissen', null, 'lightning', 'keine Blitze geliefert'],
  ['eventStrength', 'Stärke Ereignisse', STRENGTH, 'lightning', 'keine Blitze geliefert'],
  ['groundUnknown', 'Erdblitz auch bei unbekanntem Typ (Illustration)', null, 'lightning', 'keine Blitze geliefert'],
  ['curtains', 'Regenvorhänge', null, 'precipitation', 'kein Niederschlagsraster geliefert'],
  ['lighting', 'Beleuchtung', [['auto', 'Automatisch (Sonnenstand)'], ...labels(LIGHT_PROFILES)]],
  ['celestial', 'Himmel (Sonne, Mond, Sterne)', labels(CELESTIAL_MODES)],
  ['stars', 'Sternenhimmel', [['off', 'aus'], ['stars', 'Sterne'], ['figures', 'Sterne und Sternbilder']]],
  ['moon', 'Mond', [['real', 'wie am Himmel'], ['blood', 'Blutmond (Gestaltung)']]],
  ['terrain', 'Gelände in 3D', null, 'terrain', 'keine Höhenquelle geliefert'],
  ['exaggeration', 'Überhöhung', [[1, 'keine (echte Höhen)'], [2, '2-fach'], [4, '4-fach']], 'terrain', 'keine Höhenquelle geliefert'],
  ['water', 'Wasserglanz', null],
  ['quality', 'Qualität', labels(QUALITY_LEVELS)],
];

const PARENT = { atmosphere: 'flashes', events: 'flashes', atmosphereStrength: 'atmosphere', dynamicActivity: 'atmosphere', eventStrength: 'events', groundUnknown: 'events', stars: 'celestial', moon: 'celestial' };

export function createEffectsPanel({ root, value = {}, onChange = () => {}, only = null }) {
  const box = document.createElement('div'), inputs = new Map(); let state = { ...EFFECT_DEFAULTS, ...value };
  box.className = 'pme-effects'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Darstellung');
  for (const [key, text, choices, needs, why] of CONTROLS.filter(([k]) => !only || only.includes(k))) {
    const row = document.createElement('label'), name = document.createElement('span'), input = document.createElement(choices ? 'select' : 'input');
    name.textContent = text; input.dataset.effect = key;
    if (choices) for (const [v, t] of choices) { const o = document.createElement('option'); o.value = v; o.textContent = t; input.append(o); } else input.type = 'checkbox';
    input.addEventListener('change', () => { state = { ...state, [key]: choices ? (NUMBERS.has(key) ? Number(input.value) : input.value) : input.checked }; enable(); onChange({ ...state }, key); });
    row.append(name, input); box.append(row); inputs.set(key, { row, input, choices, needs, why });
  }
  let able = null;
  const on = (key) => !PARENT[key] || (!!state[PARENT[key]] && state[PARENT[key]] !== 'off' && on(PARENT[key]));
  const enable = () => { for (const [key, { row, input, needs, why }] of inputs) { const ok = !needs || !able || !!able[needs]; input.disabled = !ok || !on(key); row.title = ok ? '' : why; } };
  const show = () => { enable(); for (const [key, { input, choices }] of inputs) if (choices) input.value = state[key]; else input.checked = !!state[key]; };
  show(); root.append(box);
  return {
    element: box, get value() { return { ...state }; },
    set(patch) { state = { ...state, ...patch }; show(); },
    setCapabilities(c) { able = c; enable(); },
    destroy() { box.remove(); },
  };
}
