// Vorlage zum Kopieren in eine Anwendung (GewitterRadar, Weather Station Premium, künftige). Kein Import aus der PME nötig:
// Fehlt die Integration, entscheidet allein diese Datei, dass die eigene Karte weiterläuft.

const CLIENT = '/premium_map_engine/client.js';
export const REASONS = {
  'pme.not_installed': 'Premium Map Engine ist nicht installiert', 'pme.unavailable': 'Premium Map Engine antwortet nicht', 'pme.api_incompatible': 'Premium Map Engine und Anwendung passen nicht zusammen',
  'module.missing': 'Kartenmodule fehlen', 'module.damaged': 'Kartenmodule sind beschädigt', 'module.load_failed': 'Kartenmodule konnten nicht geladen werden', 'core.init_failed': 'Die Premiumkarte konnte nicht starten',
  'browser.webgl_unavailable': 'Dieses Gerät bietet kein WebGL 2', 'browser.worker_blocked': 'Der Browser blockiert Hintergrundrechner', 'consumer.version_incompatible': 'Für diese Version der Anwendung gibt es kein Profil', 'feature.required_missing': 'Eine benötigte Funktion fehlt im Profil',
};
const limit = (p, ms) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(Object.assign(new Error('pme.unavailable'), { code: 'pme.unavailable' })), ms); })]).finally(() => clearTimeout(t)); };

/**
 * createRenderer({ hass, target, choice, consumer, own, start }) hält immer genau eine Karte am Leben.
 * choice  'pme' | 'own'  Einstellung der Person; sie wird hier nie verändert
 * own     () => ({ destroy })            eigener Renderer der Anwendung
 * start   (karte, verbindung) => void    Daten an die PME-Karte geben
 * notice  (text | null, code) => void    sichtbarer Hinweis
 * load    nur für Prüfungen: () => Promise<Modul>
 */
export function createRenderer({ hass, target, choice = 'own', consumer, own, start, notice = () => {}, load = () => import(CLIENT), host = null, options = {} }) {
  let active = null, link = null, turn = 0, wanted = choice;
  const state = { renderer: null, choice: wanted, code: null };
  const drop = async () => { const a = active, l = link; active = link = null; a?.destroy(); await l?.dispose(); };
  const useOwn = (code, detail = '') => {
    active?.destroy(); active = own(target); state.renderer = 'own'; state.code = code;
    notice(code ? `${REASONS[code] ?? 'Premiumkarte nicht verfügbar'} – eigene Karte aktiv` : null, code); link?.reportFallback(code, detail);
  };
  async function run() {
    const mine = ++turn; await drop(); if (mine !== turn) return state;
    state.choice = wanted; if (wanted !== 'pme') { useOwn(null); return state; }
    if (!host && hass?.config?.components && !hass.config.components.includes('premium_map_engine')) { useOwn('pme.not_installed'); return state; }
    try {
      const pme = await limit(load(), 10000), next = await pme.connectPme(host ?? pme.hassHost(hass), consumer, options); if (mine !== turn) { next.dispose(); return state; }
      link = next; if (link.status === 'fallback') { useOwn(link.fallback.reason, link.fallback.detail); return state; }
      const card = await link.mount(target, options.map); if (mine !== turn) { card.destroy(); return state; }
      active = card; state.renderer = 'pme'; state.code = null; notice(null, null); start(card, link);
    } catch (e) { if (mine === turn) useOwn(e?.code && String(e.code).includes('.') ? e.code : 'pme.unavailable'); }
    return state;
  }
  return {
    state, ready: run(),
    /** Nach Reparatur, Neustart oder Netzwechsel erneut versuchen – ohne neue Einrichtung. */
    retry: run,
    choose(next) { wanted = next; return run(); },
    get link() { return link; }, get card() { return active; },
    async destroy() { turn++; await drop(); },
  };
}
