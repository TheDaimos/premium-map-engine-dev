// Technischer Testclient für die Plattform: zwei nachgestellte Anwendungen, dieselbe Vorlage wie in echten Karten,
// Störungen auf Knopfdruck. Läuft ohne Home Assistant.
import { createLocalHost } from '../platform/client/local-host.js';
import * as client from '../platform/client/pme-client.js';
import { createRenderer } from '../platform/examples/pme-guard.js';
import { GEWITTERRADAR, UNKNOWN, WEATHER_STATION, feed, ownRenderer } from '../platform/examples/consumers.js';

const $ = (id) => document.getElementById(id), el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const base = new URL('../pme/', import.meta.url).href, answer = await fetch(`${base}platform.json`).catch(() => null);
if (!answer?.ok) { $('consumers').append(el('p', { textContent: 'Die Plattformdaten fehlen. Lokal zuerst scripts/site_platform.py ausführen.' })); throw new Error('platform.json fehlt'); }
const platform = await answer.json(), host = await createLocalHost(platform, base), browser = { webgl: true }, wetter = { code: 'weather.missing' };

const FAULTS = [
  ['Integration', [['Nicht installiert', 'notInstalled'], ['Antwortet nicht', 'unavailable'], ['Neuere Schnittstelle', 'api', [2]]]],
  ['Module', [['Blitz-Engine fehlt', 'missing', ['lightning']], ['Synoptik beschädigt', 'damaged', ['synoptic']], ['Dateien nicht ladbar', 'assetsGone']]],
  ['Profil', [['Manifest verändert', 'profileDamaged'], ['Ungeprüft gemischt', 'mixed']]],
  ['Browser', [['Kein WebGL 2', 'webgl'], ['Worker fehlt', 'workerGone']]],
];
const panels = [];
const again = () => Promise.all(panels.map((p) => p.start()));
for (const [title, list] of FAULTS) {
  const box = el('div', { className: 'chips' });
  for (const [text, key, value = true] of list) {
    const b = el('button', { type: 'button', textContent: text }), empty = Array.isArray(value) && key !== 'api' ? [] : key === 'api' ? null : false; b.setAttribute('aria-pressed', 'false'); b.dataset.fault = key;
    b.onclick = () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); if (key === 'webgl') browser.webgl = !on; else host.faults[key] = on ? value : empty; again(); };
    box.append(b);
  }
  $('faults').append(el('fieldset', {}, el('legend', { textContent: title }), box));
}

function panel(title, consumer, profiles) {
  const stage = el('div', { className: 'stage' }), pick = el('select', { ariaLabel: `Profil für ${title}` }), choice = el('button', { type: 'button' }), verdict = el('div', { className: 'verdict' }), list = el('ul', { className: 'codes' }), facts = el('dl'), reasons = el('details', {}, el('summary', { textContent: 'Befunde' }), list), more = el('details', {}, el('summary', { textContent: 'Anmeldung und Messwerte' }), facts);
  for (const p of profiles) pick.append(el('option', { value: p, textContent: platform.profiles.find((x) => x.id === p)?.title ?? 'Vorgabe' }));
  const mode = el('select', { ariaLabel: `Kartenwahl für ${title}` }, el('option', { value: 'pme', textContent: 'Premiumkarte' }), el('option', { value: 'own', textContent: 'Eigene Karte' })), weather = el('select', { ariaLabel: `Wetterdaten für ${title}` }, ...[['weather.missing', 'Wetterdaten fehlen'], ['weather.stale', 'Wetterdaten veraltet'], ['', 'Wetterdaten vollständig']].map(([value, textContent]) => el('option', { value, textContent })));
  choice.textContent = 'Erneut versuchen'; const root = el('article', { className: 'card' }, el('div', { className: 'top' }, el('h2', { textContent: title }), pick, mode, weather), stage, verdict, choice, reasons, more); $('consumers').append(root);
  let renderer = null, run = 0;
  const show = () => {
    const s = renderer?.state, link = renderer?.link; if (!s?.renderer) return;
    const found = new Map([...(link?.reasons ?? []), ...(link?.codes ?? []).map((code) => ({ code, detail: '' }))].map((r) => [`${r.code}|${r.detail}`, r])); if (s.code && ![...found.values()].some((r) => r.code === s.code)) found.set(s.code, { code: s.code, detail: '' });
    const all = [...found.values()].filter((r, i, a) => r.detail || !a.some((o) => o !== r && o.code === r.code)), worst = s.renderer === 'own' && s.code ? 'bad' : all.some((r) => platform.codes[r.code]?.severity === 'warning') ? 'warn' : 'ok';
    verdict.className = `verdict ${s.renderer === 'own' && !s.code ? '' : worst}`; root.dataset.renderer = s.renderer; root.dataset.code = s.code ?? '';
    verdict.replaceChildren(el('i', { className: 'dot' }), el('div', {}, el('b', { textContent: s.renderer === 'pme' ? 'Die Premiumkarte zeichnet' : s.code ? 'Eigene Karte übernimmt' : 'Eigene Karte gewählt' }), el('span', { textContent: s.renderer === 'pme' ? `${link.profile.title}, Revision ${link.profile.revision}, ${link.profile.suite}` : s.code ? `${platform.codes[s.code]?.title ?? s.code}. Die Einstellung „Premiumkarte“ bleibt bestehen.` : 'Einstellung der Person' })));
    list.replaceChildren(...all.map((r) => { const c = platform.codes[r.code] ?? { title: r.code, help: '' }; return el('li', {}, el('b', { textContent: r.detail ? `${c.title}: ${r.detail}` : c.title }), el('p', { textContent: c.help }), el('code', { textContent: `${r.code} · ${c.engineFault ? 'Fehler der Engine' : 'kein Fehler der Engine'}` })); }));
    reasons.querySelector('summary').textContent = all.length ? `${all.length} ${all.length === 1 ? 'Befund' : 'Befunde'}` : 'Keine Befunde'; reasons.hidden = !all.length;
    const m = host.sessions.get(link?.session)?.report?.metrics ?? {}, n = (v, unit, d = 0) => (Number.isFinite(v) ? `${v.toLocaleString('de-DE', { maximumFractionDigits: d })} ${unit}` : 'nicht verfügbar');
    facts.replaceChildren(...[['Anwendung', `${consumer.consumer.id} ${consumer.consumer.version}`], ['Handshake', { ready: 'bereit', degraded: 'eingeschränkt', fallback: 'abgelehnt' }[link?.status] ?? 'nicht möglich'], ['Freigegebene Funktionen', link?.answer?.features?.granted.length ?? 0], ['Modulbaum', link?.profile?.tree ?? 'keiner'], ['Browser', m.browser ?? 'nicht verfügbar'], ['Grafik', m.renderer ?? 'nicht verfügbar'], ['Laden', n(m.loadMs, 'ms')], ['Bereit nach', n(m.readyMs, 'ms')], ['Bildrate', n(m.fps, 'Bilder/s')], ['Bildzeit 95 %', n(m.frameMsP95, 'ms', 1)], ['GPU-Auslastung, Temperatur, Akku', 'nicht verfügbar']].flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: String(v) })]));
  };
  const self = {
    title, root, show, get renderer() { return renderer; },
    async start() {
      const mine = ++run; root.dataset.renderer = ''; await renderer?.destroy(); if (mine !== run) return;
      verdict.className = 'verdict'; verdict.replaceChildren(el('i', { className: 'dot' }), el('div', {}, el('b', { textContent: 'Meldet sich an …' })));
      renderer = createRenderer({ target: stage, choice: mode.value, consumer: { ...consumer, profile: pick.value || undefined }, host, load: async () => client, own: ownRenderer(title), start: (card, link) => { feed(card, link); link.setWeatherState(weather.value || null, weather.value ? 'WeatherRouter' : ''); }, options: { webgl2: () => browser.webgl && client.hasWebGL2(), readyTimeout: 25000, map: { center: [8.5, 53.33], zoom: 7.6 } } });
      await renderer.ready; if (mine === run) { await renderer.link?.refresh(); show(); }
    },
  };
  pick.onchange = mode.onchange = self.start; choice.onclick = self.start; weather.onchange = async () => { renderer?.link?.setWeatherState(weather.value || null, weather.value ? 'WeatherRouter' : ''); await renderer?.link?.refresh(); show(); };
  panels.push(self); return self;
}
panel('GewitterRadar', GEWITTERRADAR, ['GR-STABLE', 'GR-DEV', 'GR-EXPERIMENTAL', 'WSP-STABLE']);
panel('Weather Station Premium', WEATHER_STATION, ['WSP-STABLE', 'WSP-DEV', 'WSP-EXPERIMENTAL']);
if (new URLSearchParams(location.search).has('fremd')) panel('Unbekannte Anwendung', UNKNOWN, ['']);

const table = (head, rows) => el('div', { className: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, ...head.map((h) => el('th', { textContent: h })))), el('tbody', {}, ...rows.map((r) => el('tr', {}, ...r.map((c) => el('td', { textContent: c })))))));
$('suites').append(table(['Profil', 'Kanal', 'Verbund', 'Status', 'Funktionen'], platform.profiles.map((p) => [p.title, p.channel, p.suite, p.status, p.features.length])), table(['Verbund', 'Modulbaum', 'Module', 'Stand'], platform.suites.map((s) => [s.title, s.tree, s.modules.length, s.commit ? s.commit.slice(0, 7) : 'Arbeitsstand'])));
setInterval(() => { if (!document.hidden) for (const p of panels) p.show(); }, 3000);
window.pmePlatform = { host, panels, browser };
await again(); document.body.dataset.ready = '1';
