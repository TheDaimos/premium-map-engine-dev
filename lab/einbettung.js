// Vorlage für den Einbau in eine Anwendung (Web Component, Shadow DOM, strenge CSP). Nur Labor; ALLE Daten sind erfunden.
// Ablauf wie in einer Anwendung: Die Anwendung fragt den WeatherRouter, die Adapter übersetzen, PME zeichnet.
import * as maplibre from '../vendor/maplibre/maplibre-gl.mjs';
import { adapters, createFallbackMap, createPremiumMap, createSeriesChart, createStatusList, ensureStyles, hasWebGL2 } from '../src/index.js';

const at = (path) => new URL(path, import.meta.url).href, STYLES = ['../vendor/maplibre/maplibre-gl.css', '../src/pme.css', 'einbettung-karte.css'].map(at);
maplibre.setWorkerUrl(at('../vendor/maplibre/maplibre-gl-worker.mjs'));

export class PmeProbeCard extends HTMLElement {
  #map = null; #parts = null; #input = null; #starting = null; #leaving = 0;
  constructor() { super(); this.attachShadow({ mode: 'open' }); }
  /** Anbieter hängen Karten beim Umsortieren kurz aus. Erst wer wegbleibt, wird abgebaut. */
  connectedCallback() { clearTimeout(this.#leaving); this.#starting ??= this.#start(); }
  disconnectedCallback() { this.#leaving = setTimeout(() => { if (!this.isConnected) this.destroy(); }, 400); }
  get engine() { return this.#map; }
  /** { station, answers, lightning, series, ... } wie adapters.fromWeatherStation. load holt Kacheln mit Anmeldung. */
  set data(input) { this.#input = input; this.#apply(); }

  async #start() {
    const root = this.shadowRoot; await ensureStyles(root, STYLES); // Regeln der Seite gelten im Shadow DOM nicht
    if (!this.isConnected) { this.#starting = null; return; }
    const div = (cls, text = '') => { const n = document.createElement('div'); n.className = cls; n.textContent = text; return n; }, head = div('head', this.getAttribute('heading') ?? 'Wetterkarte'), note = document.createElement('span'), map = div('map'), foot = div('foot');
    note.className = 'sim'; note.textContent = 'SIMULATION'; head.append(note); root.append(head, map, foot);
    this.#parts = { head, map, foot, status: createStatusList({ root: foot }) };
    const options = { container: map, geoBase: at('../fixtures/geo/'), center: [8.48, 53.33], zoom: 6.6, themeId: this.getAttribute('theme') ?? 'mitternacht' };
    const simple = () => { this.#map?.destroy(); map.replaceChildren(); this.#map = createFallbackMap(options); this.#ready(); };
    if (!hasWebGL2()) return simple();
    this.#map = createPremiumMap({ maplibre, ...options });
    // Ohne Worker (verboten oder nicht ladbar) wird MapLibre nie fertig und meldet nichts: Nach der Frist folgt die vereinfachte Karte.
    const late = setTimeout(() => { if (!this.#map?.ready) simple(); }, Number(this.getAttribute('patience') ?? 15000));
    this.#map.on('ready', () => { clearTimeout(late); this.#ready(); });
  }
  #ready() { this.#map.on('select', (e) => this.dispatchEvent(new CustomEvent('pme-select', { detail: e, bubbles: true, composed: true }))); this.toggleAttribute('ready', true); this.#apply(); }
  #apply() {
    if (!this.#input || !this.hasAttribute('ready')) return;
    const r = adapters.fromWeatherStation(this.#input); adapters.applyAdapted(this.#map, r);
    this.#parts.status.set(r.layers, r.rejected);
    if (this.#input.series) { this.#parts.chart ??= createSeriesChart({ root: this.#parts.foot }); this.#parts.chart.set(this.#input.series); }
  }
  destroy() { clearTimeout(this.#leaving); this.#parts?.chart?.destroy(); this.#map?.destroy(); this.#map = this.#parts = this.#starting = null; this.removeAttribute('ready'); this.shadowRoot.replaceChildren(); }
}
customElements.define('pme-probe-card', PmeProbeCard);

/** Kachelabruf der ANWENDUNG: eigener Server, Anmeldung im Kopf statt in der Adresse, Abbruch wird durchgereicht. */
export const authorizedLoad = (token) => async (url, { signal }) => {
  const r = await fetch(url, { signal, headers: { authorization: `Bearer ${token()}` } });
  if (!r.ok) throw new Error(`Kachel ${r.status}`);
  return r.blob();
};
const params = new URLSearchParams(location.search), count = Number(params.get('karten') ?? 2), answers = JSON.parse(await (await fetch(at('../fixtures/router/antworten.json'))).text());
answers.mosaic.layers = answers.mosaic.layers.filter((l) => l.tile_url.startsWith('/')); // die Probe darf keinen fremden Server ansprechen
for (const l of answers.mosaic.layers) l.draw_exclusions = [];
export const sample = { simulated: true, station: { lat: 53.33, lon: 8.48 }, radiusKm: 50, now: Date.parse(answers.jetzt), load: authorizedLoad(() => 'probe-ohne-bedeutung'), answers: { warnings: answers.warnings, stations: answers.stations, gauges: answers.gauges, ...(params.has('radar') ? { mosaic: answers.mosaic } : {}) }, series: { title: 'Erfundener Pegel', now: Date.parse(answers.jetzt), series: adapters.seriesFromRouter(answers.hydrology) } };
export function add(theme, heading, patience) {
  const outer = document.createElement('div'), card = document.createElement('pme-probe-card'); outer.attachShadow({ mode: 'open' }).append(card); // zweite Schattenebene wie in Dashboards
  card.setAttribute('theme', theme); card.setAttribute('heading', heading); if (patience) card.setAttribute('patience', patience);
  document.getElementById('cards').append(outer); card.data = sample; return card;
}
for (let i = 0; i < count; i++) add(['mitternacht', 'platin', 'graphit', 'bronze'][i % 4], `Wetterkarte ${i + 1}`, params.get('frist'));
window.pmeEmbed = { add, sample, cards: () => [...document.getElementById('cards').children].map((o) => o.shadowRoot.querySelector('pme-probe-card')).filter(Boolean) };
