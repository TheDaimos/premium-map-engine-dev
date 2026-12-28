import * as maplibre from '../vendor/maplibre/maplibre-gl.mjs';
import { createPremiumMap, createTimeline, buildStyle, PME_VERSION, THEMES, FAMILIES, FUTURE_THEMES, VIEW_MODES, CLOUD_STYLES, PRECIP_SCALE, LEVELS, SEMANTICS, QUALITY, POINT_KINDS, LIGHTNING_COLORS, LIGHTNING_MODES, lightningOptions, RESOLUTION_PROFILES, LIGHT_PROFILES, QUALITY_LEVELS, FRESH_MINUTES, SECTION_STATUS, conditionIcon, gaugeIcon, clusterSwatch, createViewBar, createTimeBar, createSnapshots, createFallbackMap, hasWebGL2, formatTime, createEffectsPanel, createSeriesChart, EFFECT_DEFAULTS, STRIKE_TYPES, motionTimeAt, sunAt, moonAt, VIEW_PROFILES, FRONT_TYPES, TEMPERATURE_SCALE, CELL_STATES } from '../src/index.js';
import { SCENARIOS as BASE_SCENARIOS, REFERENCE, NOW, TIMES } from './scenarios.js';
import { NEXT_SCENARIOS, synopticMachine } from './scenarios-next.js';
import { CINEMA_SCENARIOS } from './scenarios-cinema.js';
import { REFINE_SCENARIOS } from './scenarios-refine.js';
import { createStormControl, makeStrike, trim } from './storm-control.js';
import { createDiagnosis } from './diagnosis.js';
import { guardTouches } from '../platform/client/touch-guard.js';
import { ROUTER_SCENARIOS, seriesFor } from './scenarios-router.js';
const SCENARIOS = { ...BASE_SCENARIOS, ...NEXT_SCENARIOS, ...CINEMA_SCENARIOS, ...ROUTER_SCENARIOS, ...REFINE_SCENARIOS };

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const lib = maplibre.default?.Map ? maplibre.default : maplibre;
lib.setWorkerUrl?.(new URL('../vendor/maplibre/maplibre-gl-worker.mjs', import.meta.url).href);
const moonImages = Object.fromEntries([['silver', 'silber'], ['blood', 'blut']].map(([k, n]) => [k, new URL(`../fixtures/sky/mond-${n}.webp`, import.meta.url).href]));
const geoBase = new URL('../fixtures/geo/', import.meta.url).href;
const params = new URLSearchParams(location.search);
$('version').textContent = PME_VERSION;

const state = {
  theme: THEMES[params.get('theme')] ? params.get('theme') : 'mitternacht',
  base: params.get('base') === 'openfreemap' ? 'openfreemap' : 'offline',
  scenario: SCENARIOS[params.get('scenario')] ? params.get('scenario') : 'rain',
  precip: 'smooth', cloudStyle: null, fx: { ...EFFECT_DEFAULTS, quality: QUALITY_LEVELS[params.get('quality')] ? params.get('quality') : 'auto', motion: params.has('still') ? 'static' : 'calm', flashes: !params.has('still') || params.has('flash') },
  mode: 'combined', grouped: true, profile: 'classic', patterns: 'selected', // ?still: ruhiges Bild für Prüfungen; mit ?flash zusätzlich ein eingefrorener Blitz
  radii: { observation: 50, storm: null, danger: null }, aura: 40, view: null, viewOptions: {}, run: null, step: 0, wind: '', temperature: false, zone: 'UTC',
};
const small = matchMedia('(max-width:820px),(max-height:500px)');
const setPanel = (open) => { document.body.classList.toggle('closed', !open); $('toggle').setAttribute('aria-expanded', String(open)); };
setPanel(!small.matches && !params.has('embed'));

const geo = {};
await Promise.all(['rivers', 'coastline'].map(async (n) => { geo[n] = await (await fetch(`${geoBase}${n}.geojson`)).json(); }));

const noGl = params.has('nogl') || !hasWebGL2(); // ?nogl: Ersatzkarte prüfen
const dem = params.has("nodem") ? null : await (await fetch(new URL("../fixtures/dem/dem.json", import.meta.url))).json(); if (dem) dem.tiles = dem.tiles.map((t) => new URL("../fixtures/dem/", import.meta.url).href + t);
const make = (container, themeId) => (noGl ? createFallbackMap : createPremiumMap)({ maplibre: lib, container, themeId, base: state.base, geoBase, center: REFERENCE.lngLat, zoom: 7, radiusKm: 50, dem, moonImages });
const map = make('map', state.theme), touchGuard = map.map?.getCanvasContainer ? guardTouches(map.map) : null; // wie bei angebundenen Anwendungen
let mapB = null, syncing = false, specs = [];

let timeline = null, bar = null, times = TIMES, shots = null;
const zoneName = () => (state.zone === 'local' ? undefined : state.zone);
/** Zeitachse des Szenarios; die Leiste liegt außerhalb der Kartenfläche. */
function useTimes(next) {
  const open = bar?.isOpen ?? false;
  timeline?.destroy(); bar?.destroy(); times = next;
  timeline = createTimeline({ times, now: NOW });
  bar = createTimeBar({ root: $('timeline'), timeline, times, now: NOW, timeZone: zoneName(), onOpen: (v) => { viewBars.forEach((b) => b.set(state.view, { timeOpen: v })); if (v) thumbnails(); else shots?.cancel(); } });
  for (const [id, node] of Object.entries({ prev: bar.back, play: bar.play, next: bar.forward, time: bar.input, timeLabel: bar.label, live: bar.live, speed: bar.speed })) node.id = id;
  bar.setOpen(open);
  timeline.onChange(applyTime);
}
const minutesAt = () => (new Date(timeline.state().time).getTime() - NOW) / 60000;

// Nur für Prüfbilder: ?flash=0.05 hält den Blitzeffekt in einem festen Moment an.
const flashPreview = params.has('flash') ? Number(params.get('flash')) : null;
function optionsFor(spec, minutes, precipMode) {
  const own = typeof spec.options === 'function' ? spec.options(minutes) : { ...spec.options };
  if (spec.type === 'precipitation') own.mode = precipMode;
  if (spec.type === 'radar-tiles') own.mode = precipMode === 'precise' ? 'precise' : 'soft'; // Klassen eines Anbieters werden nicht interpoliert
  if (spec.type === 'clouds') { own.style = state.cloudStyle ?? own.style; own.quality = state.fx.quality; own.motion = state.fx.motion; own.motionTime = state.motionTime ?? (timeline.state().phase === 'live' ? undefined : motionTimeAt(timeline.state().time)); }
  if (spec.type === 'lightning') {
    // Erfundene Daten dürfen blitzen, weil das Labor dauerhaft als Simulation gekennzeichnet ist; Wiederholung nur hier.
    Object.assign(own, { mode: state.mode, grouped: state.grouped, profile: state.profile, ...lightningOptions(state.fx), effectLoop: !state.stream, phase: timeline.state().phase === 'live' ? 'simulation' : 'replay' });
    if (flashPreview !== null) own.effectPhase = flashPreview;
  }
  if (spec.type === 'synoptic') Object.assign(own, state.step ? { step: state.step } : {}, state.wind ? { wind: state.wind === 'off' ? false : state.wind } : {}, { temperature: state.temperature || !!own.temperature });
  if (spec.type === 'track') own.timeZone = zoneName();
  Object.assign(own, state.viewOptions[spec.type]); // Vorgaben der gewählten Ansicht
  if (spec.type === 'clouds') own.curtains = state.fx.curtains;
  if (spec.type === 'warnings') own.patterns = state.patterns;
  if (spec.type === 'gauges') own.stale = spec.meta.quality === 'stale';
  return own;
}

function fill(target, precipMode) {
  const m = minutesAt();
  for (const s of specs) target.addLayer(s.id, { type: s.type, data: s.at(m, state.run), meta: { ...s.meta, validAt: s.meta.validAt ?? timeline.state().time }, options: optionsFor(s, m, precipMode) });
}
/** Darstellungsmodus steuert auch, ob Wolken gezeigt werden; der einzelne Ebenenschalter hat Vorrang. */
const viewHides = (type) => !!state.view && VIEW_PROFILES[state.view].hide.includes(type);
const modeHides = (type) => type === 'clouds' && specs.some((s) => s.type === 'lightning') && !LIGHTNING_MODES[state.grouped ? state.mode : state.viewOptions.lightning?.mode ?? state.mode].effects;
const shown = (s) => (userShown.has(s.id) ? userShown.get(s.id) : !viewHides(s.type) && !(modeHides(s.type) && state.view !== 'storm3d'));
function clear(target) { for (const l of target.listLayers()) target.removeLayer(l.id); }

/** Vorgaben eines Szenarios gelten nur dort; danach kehren die eigenen Einstellungen zurück. */
let borrowed = {}, streaming = 0, flying = 0;
function borrow(sc) {
  Object.assign(state.fx, borrowed); borrowed = {};
  for (const [k, v] of Object.entries(sc.fx ?? {})) { borrowed[k] = state.fx[k]; state.fx[k] = v; }
}
/** Nach und nach eintreffende, erfundene Ereignisse. */
function startStream(sc) {
  clearInterval(streaming); state.stream = null;
  if (!sc.stream || params.has('still')) return;
  const list = []; let i = 0;
  state.stream = list;
  streaming = setInterval(() => { if (document.hidden) return; list.push(sc.stream.make(i++)); if (list.length > 60) list.shift(); applyTime(); }, sc.stream.every);
}
/** Gewitterregler: überschreibt nur die erfundenen Labordaten der Blitzebene, nie die Bibliothek. */
const stormAreas = () => {
  const s = specs.find((x) => x.type === 'clouds'); if (!s || !shown(s)) return [];
  return s.at(minutesAt(), state.run).areas.filter((a) => ['storm', 'showers', 'front'].includes(a.style ?? s.options.style));
};
function setStorm(patch) {
  const next = { ...state.storm, ...patch };
  if ((next.level || next.rate) && !(stormAreas().length && specs.some((s) => s.type === 'lightning' && shown(s)))) loadScenario('z11'); // hier gibt es keine Gewitterwolke
  state.storm = { ...state.storm, ...patch };
  const wants = { flashes: true, ...(patch.level && patch.level !== 'none' ? { atmosphere: true } : {}), ...(Number(patch.rate) ? { events: true } : {}) };
  if (Object.keys(wants).length > 1) Object.assign(state.fx, wants);
  runStorm(); applyTime(); syncViews();
  fxPanel.set(state.fx); fxQuick.set(state.fx);
}
function runStorm() {
  const { level, rate } = state.storm, spec = specs.find((s) => s.type === 'lightning'), sc = SCENARIOS[state.scenario];
  stormPanel.set(state.storm); stormQuick.set(state.storm);
  if (!spec) return;
  spec.plain ??= spec.at;
  if (rate === '') startStream(sc);
  else {
    clearInterval(streaming); state.stream = [];
    if (Number(rate) && !params.has('still')) {
      const list = state.stream; let i = 0;
      const drop = () => { const areas = stormAreas(); if (!areas.length) return; list.push(makeStrike(areas, i++, NOW + minutesAt() * 60000 - 1000)); trim(list); };
      drop(); streaming = setInterval(() => { if (!document.hidden) { drop(); applyTime(); } }, 60000 / Number(rate));
    }
  }
  const { plain } = spec, { stream } = state;
  spec.at = (m) => {
    const own = plain(m), features = rate !== '' ? stream : stream ? [...own.features, ...stream] : own.features;
    return { ...own, features: [...features], ...(level ? { activity: { time: NOW + m * 60000, source: 'Simulation', level } } : {}) };
  };
}

/** Ruhige Kamerafahrt; jede eigene Bedienung beendet sie. */
function startFlight(sc) {
  clearTimeout(flying);
  if (!sc.flight || params.has('still') || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const gl = map.map, c = gl.getCenter(), from = { center: [c.lng, c.lat], zoom: gl.getZoom(), pitch: gl.getPitch(), bearing: gl.getBearing() };
  const legs = [{ bearing: from.bearing + 34 }, { center: [c.lng + 0.5, c.lat + 0.1], bearing: from.bearing + 34 }, { zoom: from.zoom + 0.55 }, { pitch: 54, bearing: from.bearing - 16 }, from]; let n = 0;
  const next = () => { gl.easeTo({ ...legs[n++ % legs.length], duration: 6000, easing: (t) => t * t * (3 - 2 * t), essential: true }); flying = setTimeout(next, 6400); };
  flying = setTimeout(next, 1500);
  for (const e of ['pointerdown', 'wheel', 'keydown']) gl.getContainer().addEventListener(e, () => clearTimeout(flying), { once: true, passive: true });
}

function loadScenario(id) {
  const sc = SCENARIOS[id];
  borrow(sc);
  state.scenario = id; skyFrom = null;
  $('scenario').value = id;
  state.cloudStyle = null;
  state.mode = sc.mode ?? 'combined'; state.grouped = sc.grouped ?? state.mode !== 'single'; state.profile = sc.profile ?? 'classic'; $('profile').value = state.profile;
  state.radii = { observation: 50, storm: null, danger: null, ...sc.radii };
  userShown.clear();
  state.view = sc.view3d ?? null; state.viewOptions = state.view ? { ...VIEW_PROFILES[state.view].options } : {}; if (sc.mode && state.view !== 'classic' && state.viewOptions.lightning) state.viewOptions.lightning = { ...state.viewOptions.lightning, mode: sc.mode };
  state.run = null; $('run').replaceChildren(el('option', { value: '', textContent: 'Neuester bekannter' }), ...(sc.runs ? synopticMachine().runs('synoptik').map((r) => el('option', { value: r, textContent: `Lauf ${formatTime(r, { timeZone: zoneName(), date: true })}` })) : [])); $('run').disabled = !sc.runs;
  useTimes(sc.times ?? TIMES);
  bar.setGaps(sc.gap ? [{ from: NOW + sc.gap[0] * 60000, to: NOW + sc.gap[1] * 60000 }] : sc.runs ? synopticMachine().gaps('synoptik') : []);
  timeline.live();
  if (sc.start !== undefined) timeline.seekTime(NOW + sc.start * 60000);
  shots?.cancel(); clear(map); if (mapB) clear(mapB);
  specs = sc.layers(geo); state.storm = { level: '', rate: '', ...sc.storm }; runStorm();
  fill(map, state.precip); if (mapB) fill(mapB, $('compareMode').value);
  $('scenarioText').textContent = sc.text; showSeries(sc.series ?? null);
  const cloud = specs.find((s) => s.type === 'clouds');
  if (cloud) $('cloudStyle').value = cloud.options.style;
  map.setCamera({ center: sc.view?.center ?? REFERENCE.lngLat, zoom: (sc.view?.zoom ?? 7) + (sc.fit ? Math.min(0.85, Math.max(-0.7, Math.log2($('map').clientWidth / 1100))) : 0), pitch: sc.view?.pitch ?? 0, bearing: sc.view?.bearing ?? 0 }, { animate: false });
  Object.assign(state.fx, { lighting: sc.lighting ?? 'day', terrain: !!sc.scene?.terrain, exaggeration: sc.scene?.exaggeration ?? 1 }, sc.motion && !params.has('still') ? { motion: sc.motion } : {}); fxPanel.set(state.fx); fxQuick.set(state.fx);
  applyLook();
  syncRadii(); applyRadii();
  $('info').hidden = true;
  if (sc.compare !== undefined && sc.compare !== $('compare').checked) { $('compare').checked = sc.compare; $('compare').onchange(); }
  if (sc.timeOpen !== undefined && !small.matches) bar.setOpen(sc.timeOpen); else if (bar.isOpen) bar.setOpen(!!sc.timeOpen);
  syncViews(); applyTime(); startFlight(sc);
}

/** Licht, Gelände und Wasser. „Automatisch“ rechnet mit dem Sonnenstand zur BETRACHTETEN Zeit, nicht mit der Uhr des Geräts. */
function applyLook() {
  const { lighting, terrain, exaggeration, water, stars, celestial, moon: moonLook } = state.fx, at = [timeline.state().time, map.getCamera().center], sun = lighting === 'auto' ? sunAt(...at) : null, moon = sun && moonAt(...at),
    place = { time: sun ? at[0] : `${new Date(at[0]).toISOString().slice(0, 10)}T21:00:00Z`, lngLat: at[1] }; // fester Lichtstil: Sternenhimmel des Abends
  for (const t of [map, mapB]) { t?.setLighting(lighting, sun, moon, place); t?.setScene?.({ terrain, exaggeration, water: water ? 0.85 : 0, celestial, stars, moon: moonLook, twinkle: !params.has('still') }); }
  syncSky();
  $('exaggerated').hidden = !(terrain && exaggeration > 1); $('exaggerated').textContent = `Gelände ${exaggeration}-fach überhöht (Darstellung)`;
}

/** Sonne und Mond stehen selten in Blickrichtung: Ein Knopf dreht die Karte hin und wieder zurück. */
let skyFrom = null;
const skyTarget = () => { const { sun, moon, stars } = map.getSky(), figure = stars && ['Ori', 'UMa', 'Cyg', 'Leo'].map((id) => stars.figures.find((f) => f.id === id && f.altitudeDeg > 12)).find(Boolean); return moon && (!sun || sun.altitudeDeg < 0) ? { ...moon, name: 'Mond', sign: '☾' } : sun ? { ...sun, name: 'Sonne', sign: '☀' } : figure ? { ...figure, sign: '✧' } : null; };
function syncSky() {
  const t = skyTarget(), b = $('skyLook'), text = !t ? { view: 'In der Gefahrenlage ausgeblendet (✦ → Himmel)', off: 'Himmel ist ausgeschaltet (✦ → Himmel)' }[map.getSky().reason] ?? 'Der Himmel ist bedeckt' : skyFrom ? 'Zurück zur vorigen Ansicht' : `${{ Mond: 'Zum Mond', Sonne: 'Zur Sonne' }[t.name] ?? `Zum Sternbild ${t.name}`} blicken`;
  b.disabled = !t && !skyFrom; b.textContent = t?.sign ?? '☀'; b.title = text; b.setAttribute('aria-label', text); b.setAttribute('aria-pressed', String(!!skyFrom));
}
$('skyLook').onclick = () => {
  const t = skyTarget(); clearTimeout(flying);
  if (skyFrom) { map.setCamera(skyFrom, { duration: 1800 }); skyFrom = null; } else if (t) { const { pitch, bearing } = map.getCamera(); skyFrom = { pitch, bearing }; map.setCamera({ bearing: ((t.azimuthDeg + 540) % 360) - 180, pitch: 83 }, { duration: 2200 }); }
  syncSky();
};

/** Inkrementell: nur Daten tauschen, Layer bleiben bestehen. */
function applyTime() {
  const st = timeline.state(), m = minutesAt();
  const gap = SCENARIOS[state.scenario].gap;
  const inGap = !!gap && !SCENARIOS[state.scenario].note && m >= gap[0] && m <= gap[1];
  const noFrame = SCENARIOS[state.scenario].runs && specs.some((s) => s.type === 'synoptic' && shown(s) && !s.at(m, state.run));
  for (const [target, mode] of [[map, state.precip], [mapB, $('compareMode').value]]) {
    if (!target?.ready) continue;
    for (const s of specs) {
      if (!target.hasLayer(s.id)) continue;
      const hidden = inGap && s.type === 'precipitation';
      target.updateLayer(s.id, { data: s.at(m, state.run), options: optionsFor(s, m, mode), meta: { quality: hidden ? 'missing' : s.meta.quality ?? 'ok', validAt: s.meta.validAt ?? st.time } });
      target.setLayerVisible(s.id, shown(s) && !hidden);
    }
  }
  const own = SCENARIOS[state.scenario].note?.(m) ?? null;
  $('note').hidden = !inGap && !noFrame && !own;
  $('note').textContent = own ?? (noFrame ? 'Für diesen Zeitpunkt liegt keine Analyse oder Prognose vor.' : 'Zeitlücke: für diesen Zeitpunkt liegen keine Niederschlagsdaten vor.');
  renderStatus(inGap);
  $('replay').hidden = st.phase !== 'history';
  if (state.fx.lighting === 'auto') applyLook();
  syncDock();
}

/** Sichtbarer Hinweis, wenn eine Quelle veraltet, unvollständig oder ohne Daten ist. */
function renderStatus(inGap) {
  const items = specs.flatMap((s) => {
    const quality = inGap && s.type === 'precipitation' ? 'missing' : s.meta.quality;
    if (!quality || quality === 'ok') return [];
    const stand = s.meta.validAt ? ` · Stand ${s.meta.validAt.slice(11, 16)} UTC` : '';
    const li = el('li', { textContent: `${s.meta.title.replace(/ \(.*\)$/, '')}: ${QUALITY[quality]}${stand}` });
    li.dataset.quality = quality;
    return [li];
  });
  // Bei Modelldaten stehen Produkt, Lauf und Gültigkeit immer sichtbar im Bild.
  const syn = specs.find((s) => s.type === 'synoptic'), frame = syn && shown(syn) ? syn.at(minutesAt(), state.run) : null;
  if (frame) items.unshift(el('li', { textContent: `${frame.kind === 'forecast' ? 'Prognose' : 'Analyse'} · ${frame.runTime ? `Lauf ${formatTime(frame.runTime, { timeZone: zoneName(), date: true })} · ` : ''}gültig ${formatTime(frame.validTime, { timeZone: zoneName(), date: true })} · ${frame.source}` }));
  const act = map.getDiagnostics().layers?.lightning?.activity?.level; // Kennzeichnung bleibt im Bild, solange Aktivität geliefert wird
  if (act > 0 && state.fx.flashes && state.fx.atmosphere) items.unshift(el('li', { textContent: 'Atmosphärische Blitze: Illustration, keine Messung' }));
  const missing = new Map(); for (const x of specs.rejected ?? []) missing.set(x.reason, [...(missing.get(x.reason) ?? []), x.what]);
  for (const [reason, what] of missing) { const li = el('li', { textContent: `${what.length > 2 ? `${what.length} Angaben` : what.join(', ')}: ${reason}` }); li.dataset.quality = 'missing'; items.push(li); }
  $('status').replaceChildren(...items);
  $('status').hidden = !items.length;
}

const userShown = new Map(); // ausdrückliche Wahl je Ebene
function renderLayers(list) {
  $('layers').replaceChildren(...[...list].reverse().map((l) => {
    const box = el('input', { type: 'checkbox', checked: l.visible, ariaLabel: `${l.meta.title} sichtbar` });
    box.onchange = () => { userShown.set(l.id, box.checked); map.setLayerVisible(l.id, box.checked); mapB?.setLayerVisible(l.id, box.checked); };
    const up = el('button', { textContent: '↑', ariaLabel: 'nach oben' }), down = el('button', { textContent: '↓', ariaLabel: 'nach unten' });
    up.onclick = () => map.moveLayer(l.id, 1); down.onclick = () => map.moveLayer(l.id, -1);
    const opacity = el('input', { type: 'range', min: 0, max: 1, step: 0.05, value: l.opacity, ariaLabel: `Deckkraft ${l.meta.title}` });
    opacity.onchange = () => { map.setLayerOpacity(l.id, +opacity.value); mapB?.setLayerOpacity(l.id, +opacity.value); };
    return el('li', {}, el('div', { className: 'head' }, box, el('span', { textContent: l.meta.title }), up, down), opacity);
  }));
  renderLegend(list);
}

function renderLegend(list) {
  const rows = [];
  const swatch = (color, text) => { const i = el('i'); i.style.background = color; return el('div', {}, i, text); };
  if (list.some((l) => l.type === 'precipitation')) rows.push(el('b', { textContent: 'Niederschlag mm/h' }), ...PRECIP_SCALE.map((s) => swatch(`rgb(${s.color})`, s.label)), swatch('repeating-linear-gradient(45deg,#888 0 2px,#333 2px 5px)', 'keine Abdeckung'));
  const tiles = specs.find((s) => s.type === 'radar-tiles');
  if (tiles) { for (const src of tiles.at(0).sources) rows.push(el('b', { textContent: `${src.id.startsWith('dwd') ? 'DWD' : 'OPERA'} ${src.legend.unit}` }), ...src.legend.entries.map((e) => swatch(e.color, e.label))); rows.push(swatch('repeating-linear-gradient(45deg,#888 0 2px,#333 2px 5px)', 'keine Messung oder nicht geladen')); }
  if (list.some((l) => l.type === 'synoptic')) {
    rows.push(el('b', { textContent: 'Synoptik' }), swatch('linear-gradient(#0000 40%,#c9d9ea 40% 60%,#0000 60%)', 'Isobare (hPa, Meereshöhe)'), ...Object.values(FRONT_TYPES).map((f) => swatch(f.night, f.label)), el('div', { className: 'hint', textContent: 'H/T gestrichelt unterstrichen = aus dem Druckfeld abgeleitet. Windfieder: 5 / 10 / 50 Knoten, Schaft zeigt zur Herkunft.' }));
    if (state.temperature) rows.push(el('div', { style: `height:8px;border-radius:4px;background:linear-gradient(90deg,${TEMPERATURE_SCALE.map(([, c]) => `rgb(${c})`)})` }), el('div', { textContent: '−30 °C … +40 °C' }));
  }
  if (list.some((l) => l.type === 'clouds')) rows.push(el('div', { className: 'hint', textContent: 'Wolken, ihre Binnenbewegung und Regenvorhänge: stilisiert, keine Messung von Art, Höhe, Dichte oder Entwicklung. Vorhänge nur, wo das Raster Niederschlag belegt.' }));
  if (list.some((l) => l.type === 'track')) rows.push(el('b', { textContent: 'Zugbahn' }), swatch('#fff', 'beobachtet'), swatch('#b79cff', 'Prognose, Fläche = gelieferte Unsicherheit'));
  if (list.some((l) => l.type === 'warnings')) rows.push(el('b', { textContent: 'Warnstufen' }), ...Object.values(LEVELS).map((v) => swatch(v.color, v.label)));
  const icon = (canvas, text) => { const img = el('img', { src: canvas.toDataURL(), alt: '', width: 16, height: 16 }); return el('div', {}, img, text); };
  if (list.some((l) => l.type === 'lightning')) rows.push(el('b', { textContent: 'Blitze' }), icon(clusterSwatch(LIGHTNING_COLORS.fresh), `aktiv, bis ${FRESH_MINUTES} min`), icon(clusterSwatch(LIGHTNING_COLORS.older), '10–120 min'), icon(clusterSwatch(LIGHTNING_COLORS.extreme), 'extreme Aktivität'), icon(clusterSwatch(LIGHTNING_COLORS.danger), 'aktuell im Gefahrenradius (Vorgabe der App)'), el('div', { className: 'hint', textContent: `Wolkeneffekte illustrativ: Ort, Zeit und Typ aus den Daten (${Object.values(STRIKE_TYPES).join(', ')}); Kanal, Höhe und Licht sind Gestaltung.` }));
  if (list.some((l) => l.type === 'points')) rows.push(el('b', { textContent: 'Messpunkte' }), ...Object.entries(POINT_KINDS).map(([k, v]) => icon(conditionIcon(k, v.color, false), v.label)), icon(conditionIcon('ice', POINT_KINDS.ice.color, true), 'gestrichelt = Prognose'));
  if (list.some((l) => l.type === 'gauges')) rows.push(el('b', { textContent: 'Pegel' }), icon(gaugeIcon(true), 'mit Wert'), icon(gaugeIcon(false), 'ohne Wert'));
  if (list.some((l) => l.type === 'water-sections')) rows.push(el('b', { textContent: 'Gewässerabschnitte' }), ...Object.values(SECTION_STATUS).map((v) => swatch(v.color, v.label)));
  if (list.some((l) => l.type === 'warnings')) rows.push(el('div', { className: 'hint', textContent: 'Warnfläche antippen: Muster der Gefahrenart einblenden.' }));
  for (const l of list) {
    const time = l.meta.validAt ? `${l.meta.validAt.slice(11, 16)} UTC (Laborzeit)` : 'ohne Zeit';
    rows.push(el('div', { textContent: `${l.meta.title}: ${SEMANTICS[l.meta.semantics]} · ${QUALITY[l.meta.quality]} · ${time}` }));
  }
  $('legendBody').replaceChildren(...rows);
}
map.on('layers', renderLayers);

const LABELS = { levelLabel: 'Stufe', statusLabel: 'Status', basisLabel: 'Grundlage', onset: 'Beginn', expires: 'Ende', level: 'Wasserstand', datum: 'Bezug', trend: 'Trend', measuredAt: 'Messzeit', forecast: 'Prognose', ageMinutes: 'Alter (min)', count: 'Blitze', fresh: 'davon aktuell', distanceKm: 'Entfernung (km)', speedKmh: 'Wind (km/h)', fromDeg: 'aus Grad', conditionLabel: 'Zustand', source: 'Quelle', hPa: 'Luftdruck (hPa)', note: 'Hinweis', time: 'Zeit' };
const STATUS = { active: 'Aktiv', announced: 'Angekündigt', expired: 'Abgelaufen' }, TRENDS = { rising: 'steigend', falling: 'fallend', steady: 'gleichbleibend' }, CLUSTER_STATE = { active: 'Aktiver Cluster', older: 'Älterer Cluster', extreme: 'Cluster mit extremer Aktivität' };
map.on('select', ({ hits, lngLat }) => {
  // Rasterabfrage: immer der gelieferte Originalwert, unabhängig von Weich oder Interpoliert.
  const cell = ['radar', null].includes(state.view) || !hits.length ? map.inspect(lngLat).find((c) => c.state !== 'outside') : null;
  const gauge = hits.find((h) => h.detail.kind === 'gauge' && seriesFor(h.detail.water)); if (gauge) showSeries(gauge.detail.water);
  if (!hits.length && !cell) { $('info').hidden = true; return; }
  const extra = cell ? [el('article', {}, el('strong', { textContent: 'Niederschlag an dieser Stelle' }), el('dl', {}, el('dt', { textContent: 'Zustand' }), el('dd', { textContent: CELL_STATES[cell.state] }), ...(cell.source ? [el('dt', { textContent: 'Quelle' }), el('dd', { textContent: cell.source })] : []), ...(cell.class ? [el('dt', { textContent: 'Klasse' }), el('dd', { textContent: `${cell.class.label} ${cell.unit}` })] : []), ...(cell.value === null ? [] : [el('dt', { textContent: 'Rasterwert' }), el('dd', { textContent: `${String(cell.value).replace('.', ',')} ${cell.unit}` })])))] : [];
  $('infoBody').replaceChildren(...(hits.length ? [el('b', { textContent: `${hits.length} Objekt${hits.length > 1 ? 'e' : ''}` })] : []), ...hits.slice(0, 12).map(({ detail: d }) => {
    const title = d.title ?? (d.kind === 'cluster' ? CLUSTER_STATE[d.state] : d.kind === 'strike' ? (d.danger ? 'Blitz im Gefahrenradius' : 'Einzelblitz') : d.kind === 'wind' ? 'Wind' : d.phenomenonLabel ?? 'Objekt');
    const dl = el('dl');
    for (const [key, name] of Object.entries(LABELS)) {
      let v = d[key];
      if (v === null || v === undefined || v === false || (key === 'level' && d.kind !== 'gauge')) continue;
      if (key === 'level') v = `${v} ${d.unit ?? ''}`; else if (key === 'trend') v = TRENDS[v] ?? v; else if (key === 'distanceKm') v = Math.round(v); else if (v === true) v = 'ja'; else if (/^(onset|expires|measuredAt)$/.test(key)) v = `${String(v).slice(11, 16)} UTC`;
      dl.append(el('dt', { textContent: name }), el('dd', { textContent: String(v) }));
    }
    if (d.kind === 'warning') dl.append(el('dt', { textContent: 'Status' }), el('dd', { textContent: STATUS[d.status] ?? '–' }));
    return el('article', {}, el('strong', { textContent: title }), dl);
  }), ...extra);
  $('info').hidden = false;
  syncDock();
});
/** Ganglinie über der Karte. */
let chart = null;
function showSeries(id) {
  chart?.destroy(); chart = null; const data = id && seriesFor(id); $('series').hidden = !data;
  if (data) chart = createSeriesChart({ root: $('seriesBody'), now: NOW, timeZone: zoneName(), ...data });
}
$('seriesClose').onclick = () => showSeries(null);
$('infoClose').onclick = () => { $('info').hidden = true; };

// --- Stilauswahl ---
for (const [fam, label] of Object.entries(FAMILIES)) {
  const grid = el('div', { className: 'grid' });
  for (const [id, t] of Object.entries(THEMES).filter(([, t]) => t.family === fam)) {
    const sw = el('span', { className: 'sw' });
    sw.style.backgroundImage = `linear-gradient(115deg,${t.water} 0 33%,${t.coast ?? t.waterLine} 33% 36%,${t.land} 36% 62%,${t.state} 62% 65%,${t.land} 65% 74%,${t.green} 74% 87%,${t.built} 87%)`;
    const b = el('button', { type: 'button' }, sw, t.label);
    b.dataset.theme = id;
    b.setAttribute('aria-pressed', String(id === state.theme));
    b.onclick = () => setTheme(id);
    grid.append(b);
  }
  $('themes').append(el('h4', { textContent: label }), grid);
}
$('themes').append(el('p', { className: 'hint', textContent: `${FUTURE_THEMES.satellite.label}: geplant, nicht verfügbar.` }));
function setTheme(id) {
  state.theme = id;
  map.setTheme(id, state.base);
  document.querySelectorAll('#themes button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.theme === id)));
}
$('base').value = state.base;
$('base').onchange = () => { state.base = $('base').value; map.setTheme(state.theme, state.base); mapB?.setTheme($('compareTheme').value, state.base); };

/** Echte Vorschaubilder: eine unsichtbare Karte rendert jeden Stil mit dem aktuellen Ausschnitt. */
$('gallery').onclick = async () => {
  $('gallery').disabled = true;
  const host = el('div'); Object.assign(host.style, { position: 'fixed', left: '-2000px', top: 0, width: '260px', height: '100px' });
  document.body.append(host);
  const cam = map.getCamera();
  const thumb = new lib.Map({ container: host, style: buildStyle(state.theme, { base: state.base, geoBase }), center: cam.center, zoom: cam.zoom - 1.2, interactive: false, attributionControl: false, canvasContextAttributes: { preserveDrawingBuffer: true } });
  const idle = () => new Promise((res) => { const t = setTimeout(res, 6000); thumb.once('idle', () => { clearTimeout(t); res(); }); });
  await idle();
  for (const id of Object.keys(THEMES)) {
    const done = idle();
    thumb.setStyle(buildStyle(id, { base: state.base, geoBase }), { diff: false });
    await done;
    const sw = document.querySelector(`#themes button[data-theme="${id}"] .sw`);
    sw.style.backgroundImage = `url(${thumb.getCanvas().toDataURL('image/jpeg', 0.85)})`;
  }
  thumb.remove(); host.remove();
  $('gallery').disabled = false;
};

// --- Perspektive ---
for (const [id, m] of Object.entries(VIEW_MODES)) {
  const b = el('button', { type: 'button', textContent: m.label }); b.dataset.mode = id;
  b.onclick = () => map.setViewMode(id);
  $('modes').append(b);
}
const output = (input) => input.parentElement.querySelector('output');
function syncCamera(cam) {
  for (const k of ['pitch', 'bearing', 'zoom']) { $(k).value = cam[k]; output($(k)).textContent = k === 'zoom' ? cam.zoom.toFixed(1) : `${Math.round(cam[k])}°`; }
  document.querySelectorAll('#modes button').forEach((b) => b.setAttribute('aria-pressed', String(Math.abs(VIEW_MODES[b.dataset.mode].pitch - cam.pitch) < 1)));
}
for (const k of ['pitch', 'bearing', 'zoom']) $(k).oninput = () => map.setCamera({ [k]: +$(k).value }, { animate: false });
map.on('camera', syncCamera);

function syncRadii() {
  const { observation, storm, danger } = state.radii;
  for (const [id, v] of [['radius', observation], ['stormRadius', storm ?? 0], ['dangerRadius', danger ?? 0]]) { $(id).value = v; output($(id)).textContent = v ? `${v} km` : 'aus'; }
  $('aura').value = state.aura; output($('aura')).textContent = `${state.aura} %`;
}
const applyRadii = () => { for (const t of [map, mapB]) t?.setRadii({ ...state.radii, aura: state.aura ? { width: 40, intensity: state.aura } : false }); };
for (const [id, key] of [['radius', 'observation'], ['stormRadius', 'storm'], ['dangerRadius', 'danger']]) $(id).oninput = () => { state.radii[key] = +$(id).value || null; syncRadii(); applyRadii(); };
$('aura').oninput = () => { state.aura = +$('aura').value; syncRadii(); applyRadii(); };
$('recenter').onclick = $('home').onclick = () => map.recenter();
$('fit').onclick = () => map.fitRadius();
$('tilt').onclick = () => map.setViewMode(map.getCamera().pitch > 10 ? 'flat' : 'atmosphere');
$('full').onclick = () => {
  const on = document.body.classList.toggle('full');
  $('full').setAttribute('aria-pressed', String(on));
  // Echtes Vollbild, wo der Browser es erlaubt; sonst füllt die Karte die Seite.
  if (on) document.documentElement.requestFullscreen?.().catch(() => {}); else if (document.fullscreenElement) document.exitFullscreen();
};
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) { document.body.classList.remove('full'); $('full').setAttribute('aria-pressed', 'false'); } });

// --- Blitze: Darstellung und Cluster-Navigation ---
for (const [id, m] of Object.entries(LIGHTNING_MODES)) {
  const b = el('button', { type: 'button', textContent: { single: 'Einzeln', atmosphere: 'Atmo' }[id] && small.matches ? { single: 'Einzeln', atmosphere: 'Atmo' }[id] : m.label }); b.dataset.mode = id;
  b.onclick = () => {
    if (id !== 'atmosphere') state.grouped = id !== 'single'; // gilt über Ansichtswechsel hinweg
    state.mode = id;
    // „Einzeln“ lässt Wolken und Blitzlicht der gewählten Ansicht stehen
    if (state.viewOptions.lightning) state.viewOptions = { ...state.viewOptions, lightning: { ...state.viewOptions.lightning, mode: id === 'single' ? VIEW_PROFILES[state.view].options.lightning.mode : id } };
    userShown.delete('clouds'); applyTime();
  };
  $('lightningModes').append(b);
}
for (const [id, text] of [['precise', 'Präzise'], ['soft', 'Weich'], ['smooth', 'Interpoliert']]) { const b = el('button', { type: 'button', textContent: text }); b.dataset.mode = id; b.onclick = () => { state.precip = id; $('precipMode').value = id; applyTime(); }; $('precipModes').append(b); }

// --- Ansichten: eine Karte, sechs Darstellungen ---
const viewBars = [createViewBar({ root: $('viewsTop'), onSelect: setView }), createViewBar({ root: $('viewsBottom'), onSelect: setView })];
function setView(id) {
  if (id === 'time') { bar.setOpen(!bar.isOpen); return; }
  state.view = id; state.viewOptions = { ...VIEW_PROFILES[id].options }; userShown.clear();
  for (const t of [map, mapB]) t?.applyView(id);
  const synoptic = id === 'synoptic';
  if (synoptic && map.getCamera().zoom > 5.4) { state.zoomBefore = map.getCamera(); map.setCamera({ zoom: 4.6, pitch: 0, bearing: 0 }); } else if (!synoptic && state.zoomBefore) { map.setCamera({ ...state.zoomBefore, pitch: VIEW_PROFILES[id].camera.pitch }); state.zoomBefore = null; }
  syncViews(); applyTime(); syncSky(); renderLegend(map.listLayers());
}
const activeMode = () => { const m = state.viewOptions.lightning?.mode ?? state.mode; return m !== 'atmosphere' && !state.grouped ? 'single' : m; };
function syncViews() { const c = map.getCapabilities(); for (const b of viewBars) { b.set(state.view, { timeOpen: bar?.isOpen }); b.setCapabilities(c); } fxPanel.setCapabilities(c); fxQuick.setCapabilities(c); }

/** Vorschaubilder: eine einzige kleine Hilfskarte, nacheinander gezeichnet und danach abgebaut. */
async function thumbnails() {
  shots?.cancel();
  const live = times.findLastIndex((t) => Date.parse(t) <= NOW), pick = [...new Set([0, Math.round(live / 3), Math.round((live * 2) / 3), live, Math.round((live + times.length - 1) / 2)])].map((i) => times[i]);
  bar.setThumbnails(pick.map((time) => ({ time })));
  const job = shots = createSnapshots({ times: pick, make: (host) => { const m = make(host, state.theme); m.setLighting(state.fx.lighting, state.fx.lighting === 'auto' ? sunAt(timeline.state().time, map.getCamera().center) : null, state.fx.lighting === 'auto' ? moonAt(timeline.state().time, map.getCamera().center) : null); return m; },
    draw: (m, time, first) => {
      const min = (Date.parse(time) - NOW) / 60000, gap = SCENARIOS[state.scenario].gap, hidden = gap && min >= gap[0] && min <= gap[1];
      for (const sp of specs) {
        if (sp.type === 'warnings' || sp.type === 'gauges' || sp.type === 'points') continue;
        const o = { data: sp.at(min, state.run), options: { ...optionsFor(sp, min, state.precip), quality: 'eco', motion: 'static', effects: false } };
        if (first) m.addLayer(sp.id, { type: sp.type, meta: sp.meta, ...o }); else m.updateLayer(sp.id, o);
        m.setLayerVisible(sp.id, shown(sp) && !(hidden && sp.type === 'precipitation'));
      }
      const c = map.getCamera(); m.setCamera({ ...c, zoom: c.zoom - 1.9 }, { animate: false });
    } });
  const done = await job.result;
  if (done && shots === job) bar.setThumbnails(done);
}

function syncDock() {
  const has = specs.some((s) => s.type === 'lightning');
  $('lightningModes').hidden = !has; $('lightningPanel').open ||= has;
  const tiles = specs.some((s) => s.type === 'radar-tiles'), rainOnly = tiles || (state.view === 'radar' && specs.some((s) => s.type === 'precipitation'));
  if (state.view && state.view !== 'classic' && state.view !== 'storm3d' && state.view !== 'hazard') $('lightningModes').hidden = true;
  $('precipModes').hidden = !rainOnly; document.body.classList.toggle('tiles', tiles);
  document.querySelectorAll('#precipModes button').forEach((b) => { b.hidden = tiles && b.dataset.mode === 'smooth'; b.setAttribute('aria-pressed', String(b.dataset.mode === (tiles && state.precip === 'smooth' ? 'soft' : state.precip))); });
  document.querySelectorAll('#lightningModes button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === activeMode())));
  const list = has && !viewHides('lightning') ? map.getClusters() : [], chosen = map.getSelectedCluster();
  $('clusterNav').hidden = !list.length;
  $('clusterText').textContent = chosen ? `${chosen.count} Blitze · ${Math.round(chosen.distance)} km` : `${list.length} Cluster`;
}
map.on('clusters', syncDock);
const stepCluster = (d) => { const hit = map.stepCluster(d); if (hit) $('clusterText').textContent = `${hit.index + 1}/${hit.total} · ${hit.count} Blitze`; };
$('clusterNext').onclick = () => stepCluster(1);
$('clusterPrev').onclick = () => stepCluster(-1);
$('clusterText').onclick = () => { map.selectCluster(null); map.endClusterBrowse(); syncDock(); };
$('stage').addEventListener('keydown', (e) => { if (e.key === 'n') stepCluster(1); if (e.key === 'p') stepCluster(-1); });
for (const [id, p] of Object.entries(RESOLUTION_PROFILES)) $('profile').append(el('option', { value: id, textContent: p.label }));
$('profile').onchange = () => { state.profile = $('profile').value; applyTime(); };
// Ein Schalterblock, zweimal gezeigt: in der Steuerung und als Kurzwahl über der Karte
const stormPanel = createStormControl({ root: $('stormPanel'), onChange: setStorm }), stormQuick = createStormControl({ root: $('stormQuick'), onChange: setStorm });
const onFx = (value, key) => { state.fx = value; delete borrowed[key]; // eigene Wahl gilt weiter
  fxPanel.set(value); fxQuick.set(value); applyLook(); applyTime(); };
const fxPanel = createEffectsPanel({ root: $('fxPanel'), value: state.fx, onChange: onFx }), fxQuick = createEffectsPanel({ root: $('fxQuick'), value: state.fx, onChange: onFx });
$('fxOpen').onclick = () => { const open = $('fxQuick').hidden; $('fxQuick').hidden = !open; $('fxOpen').setAttribute('aria-expanded', String(open)); if (open) $('fxQuick').querySelector('select:not(:disabled),input:not(:disabled)')?.focus(); };
$('fxQuick').addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('fxQuick').hidden = true; $('fxOpen').setAttribute('aria-expanded', 'false'); $('fxOpen').focus(); } });

// --- Ebenenoptionen ---
for (const [id, s] of Object.entries(CLOUD_STYLES)) $('cloudStyle').append(el('option', { value: id, textContent: s.label }));
$('precipMode').onchange = () => { state.precip = $('precipMode').value; applyTime(); };
$('cloudStyle').onchange = () => { state.cloudStyle = $('cloudStyle').value; applyTime(); };
$('patterns').onchange = () => { state.patterns = $('patterns').value; loadScenario(state.scenario); };

// --- Vergleich ---
for (const [id, t] of Object.entries(THEMES)) $('compareTheme').append(el('option', { value: id, textContent: t.label }));
$('compareTheme').value = 'platin';
function follow(from, to) {
  from.map.on('move', () => { if (syncing) return; syncing = true; to.map.jumpTo(from.getCamera()); syncing = false; });
}
$('compare').onchange = () => {
  if ($('compare').checked) {
    $('mapB').hidden = false; map.resize();
    mapB = make('mapB', $('compareTheme').value);
    fill(mapB, $('compareMode').value);
    applyLook(); applyRadii();
    const b = mapB;
    b.on('ready', () => { b.setCamera(map.getCamera(), { animate: false }); if (noGl) return applyTime(); follow(b, map); follow({ map: map.map, getCamera: () => map.getCamera() }, { map: { jumpTo: (c) => mapB === b && b.map.jumpTo(c) } }); applyTime(); });
  } else { mapB?.destroy(); mapB = null; $('mapB').hidden = true; map.resize(); }
};
$('compareTheme').onchange = () => mapB?.setTheme($('compareTheme').value);
$('compareMode').onchange = () => applyTime();

// --- Zeit ---
$('run').onchange = () => { state.run = $('run').value || null; applyTime(); };
$('zone').onchange = () => { state.zone = $('zone').value; const at = timeline.state().index, open = bar.isOpen; useTimes(times); timeline.seek(at); bar.setOpen(open); };
$('isoStep').onchange = () => { state.step = +$('isoStep').value; applyTime(); };
$('windMode').onchange = () => { state.wind = $('windMode').value; applyTime(); };
$('temperature').onchange = () => { state.temperature = $('temperature').checked; applyTime(); renderLegend(map.listLayers()); };
$('loseContext').onclick = () => { const x = map.map?.painter.context.gl.getExtension('WEBGL_lose_context'); x?.loseContext(); setTimeout(() => x?.restoreContext(), 700); };

$('toggle').onclick = () => setPanel(document.body.classList.contains('closed'));
$('panelClose').onclick = () => { setPanel(false); $('toggle').focus(); };

// --- Handyvorschau: dieselbe Seite in Handygröße ---
const phone = (w, h) => {
  const q = new URLSearchParams({ embed: 1, scenario: state.scenario, theme: state.theme, base: state.base });
  const k = Math.min(1, (innerWidth - 120) / w, (innerHeight - 40) / h), frame = el('iframe', { src: `?${q}`, width: w, height: h, title: 'Handyvorschau' });
  frame.style.transform = `scale(${k})`;
  Object.assign($('phoneFrame').style, { width: `${w * k}px`, height: `${h * k}px` });
  $('phoneFrame').replaceChildren(frame); $('phone').showModal();
};
$('phonePortrait').onclick = () => phone(390, 844);
$('phoneLandscape').onclick = () => phone(844, 390);
$('phoneClose').onclick = () => $('phone').close();
$('phone').onclose = () => $('phoneFrame').replaceChildren();

// --- Gerätediagnose: nur, solange der Abschnitt offen ist ---
const diagnosis = createDiagnosis({ root: $('perfBody'), map, touchGuard, scenario: () => state.scenario, onGestures: () => { if (matchMedia('(max-width: 860px)').matches && !document.body.classList.contains('closed')) $('toggle').click(); } });
$('perf').ontoggle = () => { if ($('perf').open) diagnosis.show(); };
setInterval(() => { if ($('perf').open && !document.body.classList.contains('closed') && !document.hidden) diagnosis.show(); }, 1000);
const creditSize = new ResizeObserver(() => {
  const credit = document.querySelector('#map .maplibregl-ctrl-attrib')?.getBoundingClientRect(), scale = document.querySelector('#map .maplibregl-ctrl-scale')?.getBoundingClientRect();
  const h = Math.round(credit?.height ?? 0), wide = !!scale?.width && credit.left < scale.right + 6;
  $('stage').style.setProperty('--scale', `${wide ? h + 4 : 0}px`);
  $('stage').style.setProperty('--lift', `${Math.max(0, h - 26) + (wide ? 26 : 0)}px`);
});
{ const credit = document.querySelector('#map .maplibregl-ctrl-attrib'); if (credit) creditSize.observe(credit); }
new ResizeObserver(() => { map.resize(); mapB?.resize(); }).observe($('stage'));

for (const [id, s] of Object.entries(SCENARIOS)) $('scenario').append(el('option', { value: id, textContent: s.label }));
$('scenario').value = state.scenario;
$('scenario').onchange = () => loadScenario($('scenario').value);
useTimes(TIMES);
map.on('ready', () => { loadScenario(state.scenario); syncCamera(map.getCamera()); document.body.dataset.ready = '1'; });
map.on('error', (e) => console.warn('Karte:', e?.message ?? e));
window.pmeLab = { map, astro: { sunAt, moonAt }, stopStream: () => clearInterval(streaming), diagnosis, showSeries, get timeline() { return timeline; }, get bar() { return bar; }, setView, loadScenario, setTheme, state, applyTime, applyLook, specs: () => specs };
