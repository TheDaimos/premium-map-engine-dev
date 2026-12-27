// Verwaltung der Premium Map Engine in der Seitenleiste. Zeigt an und stößt an; jede Regel prüft die Integration selbst.
// Keine dauerhaft laufende 3D-Karte: Nur der Bereich „Laboratory“ startet auf Knopfdruck eine.
import { CSS } from './style.js';
import { translator } from './i18n.js';
import { SECTIONS, render } from './views.js';

const h = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) if (v !== undefined && v !== null) { if (k in n && k !== 'list') n[k] = v; else n.setAttribute(k, v); }
  n.append(...kids.flat(3).filter((c) => c !== null && c !== undefined && c !== false)); return n;
};

export class PmeAdminPanel extends HTMLElement {
  #hass = null; #off = null; #timer = 0; #busy = false; #started = false;
  constructor() {
    super(); this.attachShadow({ mode: 'open' });
    this.state = { section: 'overview', data: null, storage: null, detail: null, openGroups: new Set(), issuesOnly: false, error: null, lab: null, labProfile: 'LAB-DEV' };
  }
  set hass(hass) { this.#hass = hass; if (this.isConnected) this.#begin(); }
  get hass() { return this.#hass; }
  set panel(p) { this.config = p?.config ?? {}; }
  connectedCallback() { this.#begin(); }
  disconnectedCallback() { this.stopLab(); this.#off?.(); this.#off = null; this.#started = false; clearTimeout(this.#timer); removeEventListener('hashchange', this.#hash); }
  #hash = () => { const s = location.hash.slice(1); if (SECTIONS.some((x) => x.id === s) && s !== this.state.section) this.go(s, false); };

  #begin() {
    if (this.#started || !this.#hass) return; this.#started = true;
    const lang = this.#hass.language ?? this.#hass.locale?.language ?? 'de'; this.i18n = translator(lang); this.t = this.i18n.t; this.lang = lang;
    this.shadowRoot.replaceChildren(h('style', { textContent: CSS }), (this.root = h('div', { className: 'shell' }))); this.root.lang = this.i18n.language;
    addEventListener('hashchange', this.#hash); const s = location.hash.slice(1); if (SECTIONS.some((x) => x.id === s)) this.state.section = s;
    this.#draw(); this.refresh();
    this.#hass.connection?.subscribeMessage?.(() => { clearTimeout(this.#timer); this.#timer = setTimeout(() => this.refresh(), 250); }, { type: 'premium_map_engine/admin/subscribe' }).then((off) => { if (this.isConnected) this.#off = off; else off(); }).catch(() => {});
  }
  call(command, payload = {}) { return this.#hass.callWS({ type: `premium_map_engine/${command}`, ...payload }); }
  /** Stand holen. Offene Dialoge und Eingaben bleiben unberührt. */
  async refresh() {
    try {
      const { section, detail } = this.state, [data, storage, fresh] = await Promise.all([this.call('admin/overview'), ['storage', 'recovery'].includes(section) ? this.call('admin/storage') : null, detail ? this.call('admin/profile', { profile: detail.id }).catch(() => null) : null]);
      Object.assign(this.state, { data, error: null, ...(storage ? { storage } : {}), detail: detail ? fresh : null });
    } catch (e) { this.state.error = e; }
    this.#draw();
  }
  async go(section, push = true) { this.root.querySelector('.veil')?.remove(); if (section !== 'laboratory') this.stopLab(); Object.assign(this.state, { section, detail: null }); if (push) history.replaceState(history.state, '', `#${section}`); this.root.classList.remove('open'); this.#draw(); this.root.querySelector('h1')?.focus(); if (['storage', 'recovery'].includes(section)) { this.state.storage = null; await this.refresh(); } }
  async openProfile(id) { this.state.detail = await this.call('admin/profile', { profile: id }).catch((e) => { this.toast(e, true); return null; }); this.#draw(); scrollTo({ top: 0 }); }

  /** Befehl ausführen, Ergebnis melden, Stand neu holen. */
  async act(command, payload, { done = this.t('Gespeichert.') } = {}) {
    if (this.#busy) return null; this.#busy = true;
    try { const r = await this.call(command, payload); this.toast(typeof done === 'function' ? done(r) : done); return r ?? true; } catch (e) { this.toast(e, true); return null; } finally { this.#busy = false; await this.refresh(); }
  }
  toast(what, bad = false) {
    const code = this.state.data?.codes?.[what?.code], text = typeof what === 'string' ? what : code ? `${this.i18n.code(code).title}: ${what.message ?? ''}` : what?.message ?? String(what?.code ?? what);
    this.shadowRoot.querySelector('.toast')?.remove(); const n = h('div', { className: `toast${bad ? ' bad' : ''}`, role: bad ? 'alert' : 'status', textContent: text }); this.shadowRoot.append(n); setTimeout(() => n.remove(), bad ? 9000 : 3500);
  }
  /** Rückfrage. fields: [{ key, label, value, options? }]. Liefert die Eingaben oder null. */
  ask({ title, text, body, fields = [], confirm = this.t('Bestätigen'), risk = false, valid = () => true }) {
    return new Promise((resolve) => {
      const values = Object.fromEntries(fields.map((f) => [f.key, f.value ?? ''])), ok = h('button', { type: 'submit', className: risk ? 'risk' : 'main', textContent: confirm }), check = () => { ok.disabled = !valid(values); };
      const form = h('form', { method: 'dialog' }, h('h2', { textContent: title }), text && h('p', { textContent: text }), body, fields.map((f) => { const input = f.options ? h('select', {}, f.options.map(([v, l]) => h('option', { value: v, textContent: l, selected: v === f.value }))) : h('input', { type: 'text', value: f.value ?? '', autocomplete: 'off', spellcheck: false }); input.addEventListener('input', () => { values[f.key] = input.value; check(); }); return h('label', { className: 'field' }, h('span', { textContent: f.label }), input); }), h('div', { className: 'actions' }, ok, h('button', { type: 'button', textContent: this.t('Abbrechen'), onclick: () => box.close('') })));
      const box = h('dialog', {}, form); let done = false; form.onsubmit = (e) => { e.preventDefault(); if (ok.disabled) return; done = true; box.close('ok'); }; box.onclose = () => { box.remove(); resolve(done ? values : null); };
      this.shadowRoot.append(box); check(); box.showModal();
    });
  }
  download(name, text, type) { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); this.shadowRoot.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }

  /** Testkarte: meldet sich wie jede Anwendung an und lebt nur in diesem Bereich. */
  async startLab() {
    const { connectPme, hassHost } = await import(new URL('../client/pme-client.js', import.meta.url)), { state } = this; if (state.lab) return;
    const lab = (state.lab = { status: 'starting', link: null, card: null }); this.#draw();
    const link = (lab.link = await connectPme(this.host ?? hassHost(this.#hass), { consumer: { id: 'pme_laboratory', version: '0.10.0-dev' }, instance: { id: 'verwaltung', kind: 'panel' }, profile: state.labProfile, required: ['core.map'], optional: ['lightning.clusters', 'atmosphere.clouds'] }));
    const stage = this.root.querySelector('.stage'); if (state.lab !== lab || !stage) { link.dispose(); return; }
    try {
      if (link.status === 'fallback') throw Object.assign(new Error(link.fallback.detail), { code: link.fallback.reason });
      stage.replaceChildren(); lab.stage = stage; const card = await link.mount(stage, { center: [8.5, 53.33], zoom: 7.4, view: 'classic' }); if (state.lab !== lab) { card.destroy(); return; }
      lab.card = card; lab.status = 'running'; const now = Date.now(); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      card.map.addLayer('lightning', { type: 'lightning', data: { type: 'FeatureCollection', features: Array.from({ length: 42 }, (_, i) => ({ type: 'Feature', id: `t${i}`, geometry: { type: 'Point', coordinates: [8.2 + (i % 3) * 0.32 + rnd() * 0.16, 53.2 + (i % 2) * 0.26 + rnd() * 0.12] }, properties: { time: new Date(now - rnd() * 3e6).toISOString(), simulated: true } })) }, meta: { semantics: 'simulation', simulated: true, source: 'Simulation', observedAt: new Date(now).toISOString() }, options: { now } });
      link.setWeatherState('weather.source_disabled', '');
    } catch (e) { lab.status = 'failed'; lab.code = e.code ?? 'core.init_failed'; link.reportFallback(lab.code); }
    this.#draw();
  }
  stopLab() { const { lab } = this.state; if (!lab) return; this.state.lab = null; lab.card?.destroy(); lab.link?.dispose(); if (this.isConnected) this.#draw(); }

  draw() { this.#draw(); }
  #draw() {
    if (!this.root) return; const { state, t } = this, at = this.shadowRoot.activeElement?.dataset?.key, stage = state.section === 'laboratory' ? state.lab?.stage : null;
    const issues = state.data?.diagnosis.groups.filter((g) => ['fail', 'warn'].includes(g.status)).length ?? 0, updates = state.data?.profiles.filter((p) => p.updateAvailable && p.policy !== 'manual').length ?? 0;
    const nav = h('nav', { ariaLabel: t('Menü') }, h('div', { className: 'brand' }, h('b', { textContent: 'Premium Map Engine' }), h('small', { textContent: `by Christian Köhler · ${state.data?.diagnosis.integration ?? this.config?.version ?? ''}` })), h('button', { type: 'button', className: 'host', onclick: () => { this.root.classList.remove('open'); this.root.querySelector('.veil')?.remove(); this.dispatchEvent(new CustomEvent('hass-toggle-menu', { bubbles: true, composed: true })); } }, h('span', { textContent: t('Home-Assistant-Menü') })), SECTIONS.map((s) => { const b = h('button', { type: 'button', onclick: () => this.go(s.id) }, h('span', { textContent: t(s.title) }), s.id === 'diagnosis' && issues ? h('span', { className: 'badge alert', textContent: issues }) : null, s.id === 'updates' && updates ? h('span', { className: 'badge gold', textContent: updates }) : null); b.dataset.key = `nav-${s.id}`; if (s.id === state.section) b.setAttribute('aria-current', 'page'); return b; }));
    const title = h('h1', { tabIndex: -1, textContent: t(SECTIONS.find((s) => s.id === state.section).title) }), body = state.error && !state.data ? h('div', { className: 'card' }, h('p', { textContent: state.error.message ?? String(state.error.code) }), h('button', { onclick: () => this.refresh(), textContent: t('Aktualisieren') })) : state.data ? render(this, h) : h('p', { className: 'mute', textContent: t('Wird geladen …') });
    // Die laufende Testkarte bleibt beim Neuzeichnen dieselbe.
    const main = h('main', {}, h('div', { className: 'head' }, h('button', { id: 'menu', type: 'button', textContent: t('Menü'), onclick: () => { this.root.classList.add('open'); this.root.prepend(h('div', { className: 'veil', onclick: (e) => { e.target.remove(); this.root.classList.remove('open'); } })); } }), title), body), old = this.root.querySelector('main');
    if (stage && old?.contains(stage)) { const fresh = main.querySelector('.stage'), keep = old.querySelector('.beside'); keep?.replaceWith(main.querySelector('.beside')); if (fresh) { this.root.querySelector('nav').replaceWith(nav); return; } }
    this.root.replaceChildren(nav, main); if (at) this.shadowRoot.querySelector(`[data-key="${CSS_escape(at)}"]`)?.focus({ preventScroll: true });
  }
}
const CSS_escape = (s) => globalThis.CSS?.escape?.(s) ?? s;
if (!customElements.get('pme-admin-panel')) customElements.define('pme-admin-panel', PmeAdminPanel);
