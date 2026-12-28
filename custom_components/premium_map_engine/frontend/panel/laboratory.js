// Premium Map Laboratory in der Verwaltung: echte PME-Karte zum Ausprobieren und Vergleich mit der Karte der Wetterstation.
// Läuft nur auf Knopfdruck und nur in diesem Bereich. PME holt selbst keine Wetterdaten: Hier ist alles erfunden – oder der Vergleich
// bekommt echte Daten von Weather Station Premium, das sie wie immer über den WeatherRouter holt.
import { LAYERS, PLACES, labScene, stationState } from './lab-scene.js';

const DARK = new Set(['graphit', 'mitternacht', 'meteo-dark', 'aurora-dark', 'horizont']), STATION = '/weather_station_premium/runtime/map-engine.js';
const BORDERS = [['country', 'Staaten'], ['state', 'Bundesländer'], ['district', 'Landkreise'], ['labels', 'Ortsnamen']];
const sizeFor = (zoom) => Math.min(260, Math.max(12, 30 * 2 ** (8.3 - zoom)));

export class Laboratory {
  constructor(panel, h, themes) {
    Object.assign(this, { panel, h, themes, t: panel.t, status: 'idle', code: null, link: null, card: null, mode: 'single', turn: 0, marks: [], placing: false, pair: [], sync: true, show: 'both', live: false });
    this.view = { place: 'kaltenkirchen', center: PLACES.kaltenkirchen[1], zoom: PLACES.kaltenkirchen[2], theme: 'mitternacht', style: 'graphit', base: 'openfreemap', profile: 'LAB-DEV' };
    this.layers = Object.fromEntries(LAYERS.map(([id, , on]) => [id, { on, opacity: 1 }])); this.base = { country: true, state: true, district: true, labels: true };
    this.stage = h('div', { className: 'stage' }); this.controls = h('div', { className: 'labside' }); this.top = h('div', { className: 'card labtop' }); this.note = h('p', { className: 'mute labnote', role: 'status' });
    this.node = h('div', { className: 'lab' }, this.top, h('div', { className: 'labgrid' }, h('div', {}, this.stage, this.note), this.controls)); this.paint();
  }
  get station() { return this.panel.hass?.config?.components?.includes?.('weather_station_premium'); }
  get running() { return this.status === 'running' || this.status === 'starting'; }

  // ---------- Bedienung ----------
  select(label, value, options, onchange, props = {}) {
    const { h } = this, group = (list) => list.map(([v, l]) => h('option', { value: v, textContent: l, selected: v === value }));
    const box = h('select', { onchange: (e) => onchange(e.target.value), ...props }, Array.isArray(options) ? group(options) : Object.entries(options).map(([name, list]) => { const g = h('optgroup', {}); g.label = name; g.append(...group(list)); return g; }));
    return h('label', { className: 'field' }, h('span', { textContent: label }), box);
  }
  toggle(label, on, change, props = {}) { const { h } = this; return h('label', { className: 'labtoggle' }, h('input', { type: 'checkbox', checked: on, onchange: (e) => change(e.target.checked), ...props }), h('span', { textContent: label })); }
  segment(label, value, options, change) { const { h } = this; return h('div', { className: 'segment', role: 'group', ariaLabel: label }, options.map(([v, l]) => h('button', { type: 'button', textContent: l, ariaPressed: String(v === value), onclick: () => change(v) }))); }

  paint() {
    const { h, t, view, panel } = this, compare = this.mode === 'compare', profiles = (panel.state.data?.profiles ?? []).filter((p) => p.family === 'laboratory').map((p) => [p.id, p.title]);
    const themes = this.styles ? Object.entries(this.styles).map(([id, s]) => [id, s.label, s.dark]) : Object.entries(this.themes).map(([id, l]) => [id, l, DARK.has(id)]), split = { [t('Hell')]: themes.filter((x) => !x[2]), [t('Dunkel')]: themes.filter((x) => x[2]) };
    const button = (text, onclick, cls = '', props = {}) => h('button', { type: 'button', className: cls, textContent: t(text), onclick, ...props });
    this.top.replaceChildren(...[
      h('p', {}, h('span', { className: 'sim', textContent: this.live && compare ? '' : `${t('SIMULATION')} ` }), t(compare ? 'Links die interne Karte der Wetterstation, rechts dieselben Angaben mit der Premium Map Engine.' : 'Echte Karte der Premium Map Engine. Das Wetter darauf ist erfunden.')),
      this.segment(t('Darstellung'), this.mode, [['single', t('Eine Karte')], ['compare', t('Vergleich A/B')]], (m) => this.setMode(m)),
      h('div', { className: 'labfields' }, ...[
        this.select(t('Ort'), view.place, [...Object.entries(PLACES).map(([id, p]) => [id, p[0]]), ...(Number.isFinite(panel.hass?.config?.latitude) ? [['home', t('Standort von Home Assistant')]] : []), ...(view.place === 'free' ? [['free', t('Kartenmitte')]] : [])], (v) => this.goTo(v)),
        this.select(t('Kartenstil'), compare ? view.style : view.theme, split, (v) => this.setStyle(v)),
        compare ? null : this.select(t('Grundkarte'), view.base, [['openfreemap', t('Detailkarte (Internet)')], ['offline', t('Ohne Internet')]], (v) => { view.base = v; this.card?.map.setTheme(view.theme, v); }),
        compare ? null : this.select(t('Testprofil'), view.profile, profiles, (v) => { view.profile = v; if (this.running) this.start(); })].filter(Boolean)),
      h('div', { className: 'actions' }, this.running ? button(compare ? 'Vergleich beenden' : 'Testkarte beenden', () => this.stop()) : button(compare ? 'Vergleich starten' : 'Testkarte starten', () => this.start(), 'main', { disabled: compare && !this.station }), button('Zentrieren', () => this.recenter(), '', { disabled: !this.running }), compare ? null : button('Kartenmitte als Ort', () => this.useCenter(), '', { disabled: !this.card }), compare ? null : button('Gestenmessung', () => this.measure(), '', { disabled: !this.card })),
      compare ? h('div', { className: 'labfields' }, this.toggle(t('Gekoppelt bewegen'), this.sync, (v) => { this.sync = v; if (v) this.follow(this.pair[0], true); }), this.toggle(t('Echte Wetterdaten der Wetterstation'), this.live, (v) => { this.live = v; this.facts = null; if (v) { this.view.place = 'home'; this.goTo('home'); } this.paint(); if (this.running) this.start(); }, { disabled: !panel.hass?.config?.components?.includes?.('weather_router') }), this.segment(t('Sichtbar'), this.show, [['both', t('Beide')], ['a', 'A'], ['b', 'B']], (v) => { this.show = v; this.stage.dataset.show = v; this.paint(); requestAnimationFrame(() => this.pair.forEach((p) => p.map.resize())); })) : null,
      compare && !this.station ? h('p', { className: 'mute', textContent: t('Für den Vergleich muss Weather Station Premium ab 3.9.0 in diesem Home Assistant installiert sein.') }) : null].filter(Boolean));
    this.controls.replaceChildren(...(compare ? [] : [
      h('section', { className: 'card' }, h('h2', { textContent: t('Ebenen') }), LAYERS.map(([id, name]) => { const l = this.layers[id]; return h('div', { className: 'lablayer' }, this.toggle(t(name), l.on, (v) => { l.on = v; this.paint(); this.sync1(id); }), h('input', { type: 'range', min: 0, max: 100, value: Math.round(l.opacity * 100), disabled: !l.on, ariaLabel: `${t(name)}: ${t('Deckkraft')}`, oninput: (e) => { l.opacity = e.target.value / 100; this.card?.map.setLayerOpacity(id, l.opacity); } })); })),
      h('section', { className: 'card' }, h('h2', { textContent: t('Grenzen und Namen') }), BORDERS.map(([id, name]) => this.toggle(t(name), this.base[id], (v) => { this.base[id] = v; this.card?.map.setBaseMap?.(this.base); }, { disabled: !!this.card && !this.card.map.setBaseMap }))),
      h('section', { className: 'card' }, h('h2', { textContent: t('Markierungen') }), h('div', { className: 'actions' }, button(this.placing ? 'Auf die Karte tippen …' : 'Markierung setzen', () => { this.placing = !this.placing; this.paint(); }, this.placing ? 'main' : '', { disabled: !this.card }), button('Alle entfernen', () => { this.marks = []; this.drawMarks(); this.paint(); }, '', { disabled: !this.marks.length }))),
    ]));
    this.stage.dataset.mode = this.mode; this.stage.dataset.show = this.show; if (!this.running) this.idle();
  }
  idle() { const c = this.code && this.panel.state.data?.codes?.[this.code] ? this.panel.i18n.code(this.panel.state.data.codes[this.code]) : null; this.stage.replaceChildren(this.h('p', { textContent: this.status === 'failed' ? `${c?.title ?? this.code}. ${c?.help ?? ''}` : this.t('Keine laufende Karte.') })); this.note.textContent = ''; }

  // ---------- Orte und Darstellung ----------
  goTo(id) {
    const { view, panel } = this; view.place = id;
    if (id === 'home') { view.center = [panel.hass.config.longitude, panel.hass.config.latitude]; view.zoom = 8.3; } else if (PLACES[id]) [, view.center, view.zoom] = PLACES[id];
    this.paint(); this.recenter(true);
  }
  useCenter() { const { center, zoom } = this.card.map.getCamera(); Object.assign(this.view, { place: 'free', center, zoom }); this.paint(); this.place(); }
  recenter(moved = false) {
    const { center, zoom } = this.view; if (this.card) { this.card.map.setCamera({ center, zoom }); if (moved) this.place(); }
    if (this.pair.length) { if (moved && !this.live) { const s = this.weather(); this.pair.forEach((p) => p.update(s)); } this.pair.forEach((p, i) => (i === 0 || !this.sync) && p.map.jumpTo({ center, zoom })); }
  }
  setStyle(id) { if (this.mode === 'compare') { this.view.style = id; this.pair.forEach((p) => p.setStyle(id)); } else { this.view.theme = id; this.card?.map.setTheme(id); } }
  setMode(m) { if (m === this.mode) return; this.stop(); this.mode = m; this.code = null; this.status = 'idle'; this.styles = null; if (m === 'compare' && this.station) this.loadStation().then(() => this.paint(), () => {}); this.paint(); }

  // ---------- Eine Karte ----------
  async start() {
    this.stop(false); const turn = ++this.turn, live = () => turn === this.turn; this.status = 'starting'; this.code = null; this.stage.replaceChildren(this.h('p', { textContent: this.t('Wird geladen …') })); this.paint();
    try { await (this.mode === 'compare' ? this.startPair(live) : this.startOne(live)); if (!live()) return; this.status = 'running'; } catch (e) { if (!live()) return; this.code = e?.code ?? 'core.init_failed'; this.link?.reportFallback(this.code); this.release(); this.status = 'failed'; }
    this.paint();
  }
  async startOne(live) {
    const { connectPme, hassHost, CLIENT_VERSION } = await import(new URL('../client/pme-client.js', import.meta.url)), { view, panel } = this;
    const link = await connectPme(panel.host ?? hassHost(panel.hass), { consumer: { id: 'pme_laboratory', version: CLIENT_VERSION }, instance: { id: 'verwaltung', kind: 'panel' }, profile: view.profile, required: ['core.map'], optional: ['lightning.clusters', 'atmosphere.clouds'] });
    if (!live()) { link.dispose(); return; } this.link = link;
    if (link.status === 'fallback') throw Object.assign(new Error(link.fallback.detail), { code: link.fallback.reason });
    this.stage.replaceChildren(); const card = await link.mount(this.stage, { center: view.center, zoom: view.zoom, view: 'classic', themeId: view.theme, base: view.base }); if (!live()) { card.destroy(); return; }
    this.card = card; let lost = 0; card.map.on('error', () => { lost++; }); card.map.setBaseMap?.(this.base); this.place(); this.drawMarks(); link.setWeatherState('weather.source_disabled', '');
    card.map.on('select', ({ lngLat }) => { if (!this.placing) return; this.marks.push(lngLat); this.placing = false; this.drawMarks(); this.paint(); });
    const say = () => { if (!live()) return; const d = card.map.getDiagnostics(), c = card.map.getCamera(); this.note.textContent = `Premium Map Engine ${card.engine.PME_VERSION} · ${link.profile.id} · ${this.t('Zoom')} ${c.zoom.toLocaleString(this.panel.lang, { maximumFractionDigits: 1 })} · ${d.frame?.fps ? `${Math.round(d.frame.fps)} ${this.t('Bilder/s')}` : this.t('Bild steht')} · ${card.map.listLayers().filter((l) => l.visible).length} ${this.t('Ebenen')}${lost > 3 && this.view.base === 'openfreemap' ? ` · ${this.t('Teile der Detailkarte sind nicht erreichbar')}` : ''}`; };
    say(); this.timer = setInterval(say, 1500);
  }
  /** Wetterlage um den gewählten Ort neu aufbauen. */
  place() {
    const { card, view } = this; if (!card) return; for (const [id] of LAYERS) if (card.map.hasLayer(id)) card.map.removeLayer(id);
    this.scene = labScene(view.center, { size: sizeFor(view.zoom) }); card.map.setReference(view.center); card.map.setObservationRadius(sizeFor(view.zoom)); for (const [id] of LAYERS) this.sync1(id);
  }
  sync1(id) { const { map } = this.card ?? {}, l = this.layers[id]; if (!map) return; if (!map.hasLayer(id)) { if (!l.on) return; map.addLayer(id, this.scene[id]); if (l.opacity < 1) map.setLayerOpacity(id, l.opacity); } else map.setLayerVisible(id, l.on); }
  drawMarks() {
    const { map } = this.card ?? {}; if (!map) return; if (map.hasLayer('marks')) map.removeLayer('marks'); if (!this.marks.length) return;
    map.addLayer('marks', { type: 'points', data: { type: 'FeatureCollection', features: this.marks.map((c, i) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: c }, properties: { id: `mark-${i}`, condition: 'marker', text: `${this.t('Markierung')} ${i + 1}` } })) }, meta: { title: this.t('Markierungen'), semantics: 'simulation', source: 'Laboratory' } });
  }

  /** Gestenmessung über der Testkarte. Übertragen nach Git nur, wenn Export2Git eingerichtet ist. */
  async measure() {
    const { panel, link } = this, git = panel.state.data?.export2git, ready = git?.configured && !git.pending;
    this.stage.scrollIntoView({ block: 'center' });
    await link?.measureGestures({ lang: panel.lang, simulated: true, explain: (code) => { const c = panel.state.data?.codes?.[code]; return c ? panel.i18n.code(c).title : code; }, gitHint: git?.pending ? this.t('Ein früherer Export wartet noch: Diagnose → Export2Git.') : this.t('Für „Nach Git übertragen“ erst unter Diagnose → Export2Git den GitHub-Schlüssel eintragen.'), archive: ready ? (measurement) => panel.call('admin/export2git/send', { measurement }) : null });
  }

  // ---------- Vergleich A/B ----------
  async loadStation() {
    const version = this.panel.state.data?.diagnosis.groups.find((g) => g.id === 'weather_station_premium')?.version ?? '', m = await import(`${STATION}?v=${encodeURIComponent(version)}`).catch(() => null);
    if (!m?.openEngine) throw Object.assign(new Error('3.9.0'), { code: 'consumer.version_incompatible' }); this.styles = m.MAP_STYLES; return m;
  }
  /** Erfunden um den gewählten Ort – oder echt, dann immer für den Standort von Home Assistant. */
  weather() { return this.live ? this.facts : stationState(this.view.center); }
  async startPair(live) {
    const { h, t, view, panel } = this, m = await this.loadStation(); if (!live()) return; this.paint();
    if (this.live) { this.facts = await m.liveState(panel.hass, panel.shadowRoot); if (!live()) return; }
    const panes = ['A', 'B'].map((n) => { const slot = h('div', { className: 'dwd-map-slot' }), title = h('b', { textContent: n }), info = h('small', { textContent: t('Wird geladen …') }); return { slot, title, info, node: h('figure', { className: 'pane' }, h('figcaption', {}, title, info), slot) }; });
    this.stage.replaceChildren(h('style', { textContent: m.engineCSS }), ...panes.map((p) => p.node)); this.pair = [];
    for (const [i, engine] of ['own', 'pme'].entries()) {
      const p = panes[i];
      try {
        const e = await m.openEngine({ engine, hass: panel.hass, root: panel.shadowRoot, slot: p.slot, state: this.weather(), style: view.style, live: this.live, instance: 'labor-vergleich' }); if (!live()) { e.destroy(); return; }
        p.title.textContent = `${i ? 'B' : 'A'} · ${e.label}`; const frames = []; e.map.on('render', () => { frames.push(performance.now()); if (frames.length > 240) frames.shift(); });
        e.say = () => { const now = performance.now(), n = frames.filter((x) => now - x < 1000).length, c = e.map.getCenter(); p.info.textContent = `${t('bereit nach')} ${(e.readyMs / 1000).toLocaleString(panel.lang, { maximumFractionDigits: 1 })} s · ${n ? `${n} ${t('Bilder/s')}` : t('Bild steht')} · ${t('Zoom')} ${e.map.getZoom().toLocaleString(panel.lang, { maximumFractionDigits: 2 })} · ${c.lat.toFixed(3)}° / ${c.lng.toFixed(3)}°`; };
        this.pair.push(e);
      } catch (error) { const c = panel.state.data?.codes?.[error.code]; p.title.textContent = `${i ? 'B' : 'A'} · ${t('nicht verfügbar')}`; p.info.textContent = c ? panel.i18n.code(c).title : String(error.code ?? error.message); if (!i) throw error; }
    }
    this.pair.forEach((e) => { e.map.jumpTo({ center: view.center, zoom: view.zoom }); e.map.on('move', () => this.sync && this.follow(e)); });
    const say = () => this.pair.forEach((e) => e.say()); say(); this.timer = setInterval(say, 1000); this.note.textContent = this.live ? t('Echte Daten für den Standort von Home Assistant, von Weather Station Premium über den WeatherRouter geholt. Das Radarbild fragt jede Karte für ihren Ausschnitt an.') : t('Beide Karten bekommen dieselben erfundenen Angaben. Radar zeigt der Vergleich nur mit echten Wetterdaten.');
  }
  /** Bewegung übertragen, ohne dass sich beide Karten gegenseitig antreiben. */
  follow(from, force = false) { if (!from || (this.following && !force)) return; this.following = true; try { for (const e of this.pair) if (e !== from) e.map.jumpTo({ center: from.map.getCenter(), zoom: from.map.getZoom(), bearing: from.map.getBearing(), pitch: from.map.getPitch() }); } finally { this.following = false; } }

  // ---------- Ende ----------
  release() { clearInterval(this.timer); this.card?.destroy(); this.card = null; this.link?.dispose(); this.link = null; for (const e of this.pair.splice(0)) e.destroy(); this.placing = false; }
  stop(paint = true) { this.turn++; this.release(); this.status = 'idle'; if (paint) { this.stage.replaceChildren(); this.paint(); } }
  update() { if (!this.running) this.paint(); }
}
