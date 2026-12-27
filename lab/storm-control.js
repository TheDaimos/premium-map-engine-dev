// Gewitterregler des Labors. Alles, was er erzeugt, ist erfunden und dient nur der Vorführung.
import { ACTIVITY_LEVELS } from '../src/lightning/storm-activity.js';
import { feature } from '../src/core/geo.js';

const RATES = [0, 3, 6, 12, 30, 60];
const KEEP = 120; // so viele erfundene Ereignisse bleiben höchstens stehen

/** Zwei Auswahlfelder: Stärke (nur Darstellung) und gemeldete Blitze je Minute. '' = wie im Szenario. */
export function createStormControl({ root, onChange }) {
  const box = document.createElement('div'), inputs = {};
  box.className = 'pme-effects storm-control'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Gewitter (Simulation)');
  const title = document.createElement('p'); title.className = 'storm-title'; title.textContent = 'Gewitter (Simulation)'; box.append(title);
  for (const [key, text, choices] of [
    ['level', 'Gewitterstärke', Object.entries(ACTIVITY_LEVELS).map(([k, v]) => [k, v.label])],
    ['rate', 'Gemeldete Blitze', RATES.map((n) => [String(n), n ? `${n} je Minute` : 'keine'])],
  ]) {
    const row = document.createElement('label'), name = document.createElement('span'), input = document.createElement('select');
    name.textContent = text; input.dataset.storm = key;
    for (const [v, t] of [['', 'wie im Szenario'], ...choices]) input.append(Object.assign(document.createElement('option'), { value: v, textContent: t }));
    input.addEventListener('change', () => onChange({ [key]: input.value }));
    row.append(name, input); box.append(row); inputs[key] = input;
  }
  root.prepend(box);
  return { set(v) { for (const [k, input] of Object.entries(inputs)) input.value = v[k] ?? ''; } };
}

/** Erfundenes Ereignis irgendwo unter einer der Gewitterwolken; die Folge ist wiederholbar. */
export function makeStrike(areas, i, time) {
  const dice = (n) => { const x = Math.sin((i + 1) * n) * 43758.5453; return x - Math.floor(x); };
  const a = areas[Math.floor(dice(12.9898) * areas.length)], r = a.radiusKm * 0.62 * Math.sqrt(dice(78.233)), t = dice(37.719) * Math.PI * 2;
  const lat = a.center[1] + (r * Math.sin(t)) / 111.2, lon = a.center[0] + (r * Math.cos(t)) / (111.2 * Math.cos((a.center[1] * Math.PI) / 180));
  return feature({ type: 'Point', coordinates: [lon, lat] }, { id: `regler-${i}`, time, source: 'Simulation' });
}
export const trim = (list) => { while (list.length > KEEP) list.shift(); };
