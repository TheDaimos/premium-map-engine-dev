// Verwaltung der Premium Map Engine in der Seitenleiste. Zeigt an und stößt an; jede Regel prüft die Integration selbst.
// Keine dauerhaft laufende 3D-Karte: Nur der Bereich „Laboratory“ startet auf Knopfdruck eine.
import { CSS } from './style.js';
import { translator } from './i18n.js';
import { SECTIONS, THEMES, render } from './views.js';
import { Laboratory } from './laboratory.js';

const h = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) if (v !== undefined && v !== null) { if (k in n && k !== 'list') n[k] = v; else n.setAttribute(k, v); }
  n.append(...kids.flat(3).filter((c) => c !== null && c !== undefined && c !== false)); return n;
};

export class PmeAdminPanel extends HTMLElement {
  #hass = null; #off = null; #timer = 0; #busy = false; #started = false;
  constructor() {
    super(); this.attachShadow({ mode: 'open' });
    this.state = { section: 'overview', data: null, storage: null, detail: null, openGroups: new Set(), issuesOnly: false, error: null, lab: null };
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
    this.#draw(); this.refresh(); import('../client/gesture-panel.js').then((m) => { this.findings = m.FINDINGS; }).catch(() => {});
    if (this.i18n.language !== 'de') fetch(new URL('../client/contracts.json', import.meta.url)).then((r) => r.json()).then((c) => { this.contract = c.diagnosis; if (this.state.section === 'diagnosis') this.#draw(); }).catch(() => {});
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
      const form = h('form', { method: 'dialog' }, h('h2', { textContent: title }), text && h('p', { textContent: text }), body, fields.map((f) => { const input = f.options ? h('select', {}, f.options.map(([v, l]) => h('option', { value: v, textContent: l, selected: v === f.value }))) : h('input', { type: f.type ?? 'text', value: f.value ?? '', autocomplete: f.type === 'password' ? 'new-password' : 'off', spellcheck: false }); input.addEventListener('input', () => { values[f.key] = input.value; check(); }); return h('label', { className: 'field' }, h('span', { textContent: f.label }), input); }), h('div', { className: 'actions' }, ok, h('button', { type: 'button', textContent: this.t('Abbrechen'), onclick: () => box.close('') })));
      const box = h('dialog', {}, form); let done = false; form.onsubmit = (e) => { e.preventDefault(); if (ok.disabled) return; done = true; box.close('ok'); }; box.onclose = () => { box.remove(); resolve(done ? values : null); };
      this.shadowRoot.append(box); check(); box.showModal();
    });
  }
/** Bericht vom Server holen: Nur so behält er in der Home-Assistant-App seinen Namen. */
  async save(payload) { const f = await this.call('admin/download', payload).catch((e) => { this.toast(e, true); return null; }); if (!f) return; const a = h('a', { href: f.url, download: f.name }); this.shadowRoot.append(a); a.click(); a.remove(); this.toast(`${this.t('Liegt im Ordner „Downloads“')}: ${f.name}`); }

  /** Laboratory: lebt nur in diesem Bereich; beim Verlassen enden Karten und Anmeldungen. */
  lab() { return (this.state.lab ??= new Laboratory(this, h, THEMES)); }
  stopLab() { const { lab } = this.state; this.state.lab = null; lab?.stop(false); }

  draw() { this.#draw(); }
  #draw() {
    if (!this.root) return; const { state, t } = this, at = this.shadowRoot.activeElement?.dataset?.key;
    const issues = state.data?.diagnosis.groups.filter((g) => ['fail', 'warn'].includes(g.status)).length ?? 0, updates = state.data?.profiles.filter((p) => p.updateAvailable && p.policy !== 'manual').length ?? 0;
    const nav = h('nav', { ariaLabel: t('Menü') }, h('div', { className: 'brand' }, h('b', { textContent: 'Premium Map Engine' }), h('small', { textContent: `by Christian Köhler · ${state.data?.diagnosis.integration ?? this.config?.version ?? ''}` })), h('button', { type: 'button', className: 'host', onclick: () => { this.root.classList.remove('open'); this.root.querySelector('.veil')?.remove(); this.dispatchEvent(new CustomEvent('hass-toggle-menu', { bubbles: true, composed: true })); } }, h('span', { textContent: t('Home-Assistant-Menü') })), SECTIONS.map((s) => { const b = h('button', { type: 'button', onclick: () => this.go(s.id) }, h('span', { textContent: t(s.title) }), s.id === 'diagnosis' && issues ? h('span', { className: 'badge alert', textContent: issues }) : null, s.id === 'updates' && updates ? h('span', { className: 'badge gold', textContent: updates }) : null); b.dataset.key = `nav-${s.id}`; if (s.id === state.section) b.setAttribute('aria-current', 'page'); return b; }));
    const title = h('h1', { tabIndex: -1, textContent: t(SECTIONS.find((s) => s.id === state.section).title) }), body = state.error && !state.data ? h('div', { className: 'card' }, h('p', { textContent: state.error.message ?? String(state.error.code) }), h('button', { onclick: () => this.refresh(), textContent: t('Aktualisieren') })) : state.data ? render(this, h) : h('p', { className: 'mute', textContent: t('Wird geladen …') });
    // Laboratory bleibt beim Neuzeichnen stehen: laufende Karten, Regler und Tastaturposition.
    if (state.section === 'laboratory' && state.lab?.node.isConnected && state.data) { this.root.querySelector('nav').replaceWith(nav); state.lab.update(); return; }
    const main = h('main', {}, h('div', { className: 'head' }, h('button', { id: 'menu', type: 'button', textContent: t('Menü'), onclick: () => { this.root.classList.add('open'); this.root.prepend(h('div', { className: 'veil', onclick: (e) => { e.target.remove(); this.root.classList.remove('open'); } })); } }), title), body);
    this.root.replaceChildren(nav, main); if (at) this.shadowRoot.querySelector(`[data-key="${CSS_escape(at)}"]`)?.focus({ preventScroll: true });
  }
}
const CSS_escape = (s) => globalThis.CSS?.escape?.(s) ?? s;
if (!customElements.get('pme-admin-panel')) customElements.define('pme-admin-panel', PmeAdminPanel);
