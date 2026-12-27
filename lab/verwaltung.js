// Vorschau der Verwaltung ohne Home Assistant: aufgezeichnete Antworten eines Wegwerf-Testsystems, Änderungen sind ausgeschaltet.
// Nur die Testkarte im Bereich „Laboratory“ ist echt; sie läuft über den Zugang ohne Home Assistant.
import '../pme/frontend/panel/pme-panel.js';
import { createLocalHost } from '../pme/frontend/client/local-host.js';

const read = async (url) => (await fetch(new URL(url, import.meta.url))).json(), record = await read('verwaltung.json'), base = new URL('../pme/', import.meta.url).href, panel = document.createElement('pme-admin-panel');
const off = () => Promise.reject(Object.assign(new Error('In der Vorschau sind Änderungen ausgeschaltet.'), { code: 'preview' }));
panel.host = await createLocalHost(await read('../pme/platform.json'), base);
panel.hass = {
  language: new URLSearchParams(location.search).get('sprache') ?? 'de',
  callWS({ type, ...m }) {
    const name = type.replace('premium_map_engine/', '');
    if (name === 'admin/profile') return Promise.resolve(record.profiles[m.profile]);
    if (name === 'admin/compare') return Promise.resolve(record.compare);
    if (name === 'admin/cleanup' && m.dry_run) return Promise.resolve({ suites: [], modules: [], objects: 0, bytes: 0 });
    return record[name] ? Promise.resolve(record[name]) : off();
  },
};
document.body.prepend(panel);
