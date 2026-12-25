// Kompakter Schalterblock für die Darstellung. Ändert nur Effekte, nie Fachinformationen. Reines DOM, tastaturbedienbar, Shadow-DOM-tauglich.
// Der Zustand gehört der Anwendung: Sie speichert ihn und gibt ihn an Karte und Ebenen weiter.
import { LIGHT_PROFILES } from '../core/lighting.js';
import { MOTION_PROFILES } from '../fx/cloud-motion.js';
import { QUALITY_LEVELS } from '../layers/cloud-model.js';

export const EFFECT_DEFAULTS = Object.freeze({ motion: 'calm', flashes: true, curtains: true, terrain: false, exaggeration: 1, water: true, lighting: 'day', quality: 'auto' });
const labels = (o) => Object.entries(o).map(([k, v]) => [k, v.label ?? v]);
const CONTROLS = [
  ['motion', 'Wolkenbewegung', labels(MOTION_PROFILES), 'motion', 'im Gerät „Bewegung reduzieren“ aktiv oder keine Wolken geliefert'],
  ['flashes', 'Blitzeffekte (illustrativ)', null, 'lightning', 'keine Blitze geliefert'],
  ['curtains', 'Regenvorhänge', null, 'precipitation', 'kein Niederschlagsraster geliefert'],
  ['lighting', 'Beleuchtung', [['auto', 'Automatisch (Sonnenstand)'], ...labels(LIGHT_PROFILES)]],
  ['terrain', 'Gelände in 3D', null, 'terrain', 'keine Höhenquelle geliefert'],
  ['exaggeration', 'Überhöhung', [[1, 'keine (echte Höhen)'], [2, '2-fach'], [4, '4-fach']], 'terrain', 'keine Höhenquelle geliefert'],
  ['water', 'Wasserglanz', null],
  ['quality', 'Qualität', labels(QUALITY_LEVELS)],
];

/** createEffectsPanel({ root, value, onChange(value, key), only? }) -> { element, value, set(patch), setCapabilities(c), destroy() } */
export function createEffectsPanel({ root, value = {}, onChange = () => {}, only = null }) {
  const box = document.createElement('div'), inputs = new Map(); let state = { ...EFFECT_DEFAULTS, ...value };
  box.className = 'pme-effects'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Darstellung');
  for (const [key, text, choices, needs, why] of CONTROLS.filter(([k]) => !only || only.includes(k))) {
    const row = document.createElement('label'), name = document.createElement('span'), input = document.createElement(choices ? 'select' : 'input');
    name.textContent = text; input.dataset.effect = key;
    if (choices) for (const [v, t] of choices) { const o = document.createElement('option'); o.value = v; o.textContent = t; input.append(o); } else input.type = 'checkbox';
    input.addEventListener('change', () => { state = { ...state, [key]: choices ? (key === 'exaggeration' ? Number(input.value) : input.value) : input.checked }; onChange({ ...state }, key); });
    row.append(name, input); box.append(row); inputs.set(key, { row, input, choices, needs, why });
  }
  const show = () => { for (const [key, { input, choices }] of inputs) if (choices) input.value = state[key]; else input.checked = !!state[key]; };
  show(); root.append(box);
  return {
    element: box, get value() { return { ...state }; },
    set(patch) { state = { ...state, ...patch }; show(); },
    /** Nicht Verfügbares bleibt sichtbar, ist gesperrt und nennt den Grund. */
    setCapabilities(c) { for (const { row, input, needs, why } of inputs.values()) { const ok = !needs || !!c[needs]; input.disabled = !ok; row.title = ok ? '' : why; } },
    destroy() { box.remove(); },
  };
}
