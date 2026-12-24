import * as maplibre from '../vendor/maplibre/maplibre-gl.mjs';
import { createPremiumMap, createTimeline, buildStyle, PME_VERSION, THEMES, FAMILIES, FUTURE_THEMES, VIEW_MODES, CLOUD_STYLES, PRECIP_SCALE, LEVELS, SEMANTICS, QUALITY, POINT_KINDS, LIGHTNING_COLORS, LIGHTNING_MODES, RESOLUTION_PROFILES, LIGHT_PROFILES, QUALITY_LEVELS, FRESH_MINUTES, SECTION_STATUS, conditionIcon, gaugeIcon, clusterSwatch } from '../src/index.js';
import { SCENARIOS, REFERENCE, NOW, TIMES } from './scenarios.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const lib = maplibre.default?.Map ? maplibre.default : maplibre;
lib.setWorkerUrl?.(new URL('../vendor/maplibre/maplibre-gl-worker.mjs', import.meta.url).href);
const geoBase = new URL('../fixtures/geo/', import.meta.url).href;
const params = new URLSearchParams(location.search);
$('version').textContent = PME_VERSION;

const state = {
  theme: THEMES[params.get('theme')] ? params.get('theme') : 'mitternacht',
  base: params.get('base') === 'openfreemap' ? 'openfreemap' : 'offline',
  scenario: SCENARIOS[params.get('scenario')] ? params.get('scenario') : 'rain',
  precip: 'smooth', cloudStyle: null, cloudQuality: QUALITY_LEVELS[params.get('quality')] ? params.get('quality') : 'auto', cloudAnim: !params.has('still'),
  mode: 'combined', profile: 'classic', effects: !params.has('still') || params.has('flash'), curtains: true, patterns: 'selected', // ?still: ruhiges Bild für Prüfungen; mit ?flash zusätzlich ein eingefrorener Blitz
  radii: { observation: 50, storm: null, danger: null }, aura: 40,
};
const small = matchMedia('(max-width:820px),(max-height:500px)');
const setPanel = (open) => { document.body.classList.toggle('closed', !open); $('toggle').setAttribute('aria-expanded', String(open)); };
setPanel(!small.matches && !params.has('embed'));

const geo = {};
await Promise.all(['rivers', 'coastline'].map(async (n) => { geo[n] = await (await fetch(`${geoBase}${n}.geojson`)).json(); }));

const make = (container, themeId) => createPremiumMap({ maplibre: lib, container, themeId, base: state.base, geoBase, center: REFERENCE.lngLat, zoom: 7, radiusKm: 50 });
const map = make('map', state.theme);
let mapB = null, syncing = false, specs = [];

const timeline = createTimeline({ times: TIMES, now: NOW });
const FIRST = (Date.parse(TIMES[0]) - NOW) / 60000, LAST = (Date.parse(TIMES.at(-1)) - NOW) / 60000;
const minutesAt = () => (new Date(timeline.state().time).getTime() - NOW) / 60000;

// Nur für Prüfbilder: ?flash=0.05 hält den Blitzeffekt in einem festen Moment an.
const flashPreview = params.has('flash') ? Number(params.get('flash')) : null;
function optionsFor(spec, minutes, precipMode) {
  const own = typeof spec.options === 'function' ? spec.options(minutes) : { ...spec.options };
  if (spec.type === 'precipitation') own.mode = precipMode;
  if (spec.type === 'clouds') { own.style = state.cloudStyle ?? own.style; own.quality = state.cloudQuality; own.animate = state.cloudAnim; own.curtains = state.curtains; }
  if (spec.type === 'lightning') {
    // Erfundene Daten dürfen blitzen, weil das Labor dauerhaft als Simulation gekennzeichnet ist; Wiederholung nur hier.
    Object.assign(own, { mode: state.mode, profile: state.profile, effects: state.effects, effectLoop: true, phase: timeline.state().phase === 'live' ? 'simulation' : 'replay' });
    if (flashPreview !== null) own.effectPhase = flashPreview;
  }
  if (spec.type === 'warnings') own.patterns = state.patterns;
  if (spec.type === 'gauges') own.stale = spec.meta.quality === 'stale';
  return own;
}

function fill(target, precipMode) {
  const m = minutesAt();
  for (const s of specs) target.addLayer(s.id, { type: s.type, data: s.at(m), meta: { ...s.meta, validAt: s.meta.validAt ?? timeline.state().time }, options: optionsFor(s, m, precipMode) });
}
/** Darstellungsmodus steuert auch, ob Wolken gezeigt werden; der einzelne Ebenenschalter hat Vorrang. */
const modeHides = (type) => type === 'clouds' && specs.some((s) => s.type === 'lightning') && !LIGHTNING_MODES[state.mode].effects;
const shown = (s) => (userShown.has(s.id) ? userShown.get(s.id) : !modeHides(s.type));
function clear(target) { for (const l of target.listLayers()) target.removeLayer(l.id); }

function loadScenario(id) {
  const sc = SCENARIOS[id];
  state.scenario = id;
  $('scenario').value = id;
  state.cloudStyle = null;
  state.mode = sc.mode ?? 'combined'; state.profile = sc.profile ?? 'classic'; $('profile').value = state.profile;
  state.radii = { observation: 50, storm: null, danger: null, ...sc.radii };
  userShown.clear();
  timeline.live();
  if (sc.start !== undefined) timeline.seekTime(NOW + sc.start * 60000);
  clear(map); if (mapB) clear(mapB);
  specs = sc.layers(geo);
  fill(map, state.precip); if (mapB) fill(mapB, $('compareMode').value);
  $('scenarioText').textContent = sc.text;
  const cloud = specs.find((s) => s.type === 'clouds');
  if (cloud) $('cloudStyle').value = cloud.options.style;
  map.setCamera({ center: sc.view?.center ?? REFERENCE.lngLat, zoom: sc.view?.zoom ?? 7, pitch: sc.view?.pitch ?? 0, bearing: sc.view?.bearing ?? 0 }, { animate: false });
  $('lighting').value = sc.lighting ?? 'day';
  for (const t of [map, mapB]) t?.setLighting($('lighting').value);
  syncRadii(); applyRadii();
  $('info').hidden = true;
  applyTime();
}

/** Inkrementell: nur Daten tauschen, Layer bleiben bestehen. */
function applyTime() {
  const st = timeline.state(), m = minutesAt();
  const gap = SCENARIOS[state.scenario].gap;
  const inGap = !!gap && m >= gap[0] && m <= gap[1];
  for (const [target, mode] of [[map, state.precip], [mapB, $('compareMode').value]]) {
    if (!target?.ready) continue;
    for (const s of specs) {
      if (!target.hasLayer(s.id)) continue;
      const hidden = inGap && s.type === 'precipitation';
      target.updateLayer(s.id, { data: s.at(m), options: optionsFor(s, m, mode), meta: { quality: hidden ? 'missing' : s.meta.quality ?? 'ok', validAt: s.meta.validAt ?? st.time } });
      target.setLayerVisible(s.id, shown(s) && !hidden);
    }
  }
  $('note').hidden = !inGap;
  $('note').textContent = 'Zeitlücke: für diesen Zeitpunkt liegen keine Niederschlagsdaten vor.';
  renderStatus(inGap);
  const gapBar = $('gap');
  gapBar.hidden = !gap;
  if (gap) {
    const pos = (min) => ((min - FIRST) / (LAST - FIRST)) * 100;
    gapBar.style.left = `${pos(gap[0])}%`; gapBar.style.width = `${pos(gap[1]) - pos(gap[0])}%`;
  }
  $('time').value = st.index;
  const label = { live: 'Live', history: 'Historie', forecast: 'Prognose' }[st.phase];
  $('timeLabel').textContent = `${label} ${m > 0 ? '+' : ''}${m} min · ${st.time.slice(11, 16)} UTC`;
  $('timeLabel').dataset.phase = st.phase;
  $('replay').hidden = st.phase !== 'history';
  $('timeLabel').title = $('timeLabel').textContent;
  if (small.matches) $('timeLabel').textContent = `${st.time.slice(11, 16)} ${st.phase === 'live' ? 'Live' : `${m > 0 ? '+' : ''}${m} min`}`;
  syncDock();
  $('play').textContent = st.playing ? '⏸' : '▶';
  $('play').setAttribute('aria-pressed', String(st.playing));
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
  if (list.some((l) => l.type === 'warnings')) rows.push(el('b', { textContent: 'Warnstufen' }), ...Object.values(LEVELS).map((v) => swatch(v.color, v.label)));
  const icon = (canvas, text) => { const img = el('img', { src: canvas.toDataURL(), alt: '', width: 16, height: 16 }); return el('div', {}, img, text); };
  if (list.some((l) => l.type === 'lightning')) rows.push(el('b', { textContent: 'Blitze' }), icon(clusterSwatch(LIGHTNING_COLORS.fresh), `aktiv, bis ${FRESH_MINUTES} min`), icon(clusterSwatch(LIGHTNING_COLORS.older), '10–120 min'), icon(clusterSwatch(LIGHTNING_COLORS.extreme), 'extreme Aktivität'), icon(clusterSwatch(LIGHTNING_COLORS.danger), 'aktuell im Gefahrenradius (Vorgabe der App)'), el('div', { className: 'hint', textContent: 'Räumliche Blitze: Ort und Zeit aus den Daten, Form und Höhe illustrativ.' }));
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

const LABELS = { levelLabel: 'Stufe', statusLabel: 'Status', basisLabel: 'Grundlage', onset: 'Beginn', expires: 'Ende', level: 'Wasserstand', datum: 'Bezug', trend: 'Trend', measuredAt: 'Messzeit', forecast: 'Prognose', ageMinutes: 'Alter (min)', count: 'Blitze', fresh: 'davon aktuell', distanceKm: 'Entfernung (km)', speedKmh: 'Wind (km/h)', fromDeg: 'aus Grad', conditionLabel: 'Zustand', source: 'Quelle' };
const STATUS = { active: 'Aktiv', announced: 'Angekündigt', expired: 'Abgelaufen' }, TRENDS = { rising: 'steigend', falling: 'fallend', steady: 'gleichbleibend' }, CLUSTER_STATE = { active: 'Aktiver Cluster', older: 'Älterer Cluster', extreme: 'Cluster mit extremer Aktivität' };
map.on('select', ({ hits }) => {
  if (!hits.length) { $('info').hidden = true; return; }
  $('infoBody').replaceChildren(el('b', { textContent: `${hits.length} Objekt${hits.length > 1 ? 'e' : ''}` }), ...hits.slice(0, 12).map(({ detail: d }) => {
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
  }));
  $('info').hidden = false;
  syncDock();
});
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
  b.onclick = () => { state.mode = id; userShown.delete('clouds'); applyTime(); };
  $('lightningModes').append(b);
}
function syncDock() {
  const has = specs.some((s) => s.type === 'lightning');
  $('lightningModes').hidden = !has; $('lightningPanel').open ||= has;
  document.querySelectorAll('#lightningModes button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode)));
  const list = has ? map.getClusters() : [], chosen = map.getSelectedCluster();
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
$('effects').onchange = () => { state.effects = $('effects').checked; applyTime(); };

// --- Ebenenoptionen ---
for (const [id, s] of Object.entries(CLOUD_STYLES)) $('cloudStyle').append(el('option', { value: id, textContent: s.label }));
$('precipMode').onchange = () => { state.precip = $('precipMode').value; applyTime(); };
$('cloudStyle').onchange = () => { state.cloudStyle = $('cloudStyle').value; applyTime(); };
for (const [id, label] of Object.entries(QUALITY_LEVELS)) $('cloudQuality').append(el('option', { value: id, textContent: label }));
$('cloudQuality').value = state.cloudQuality;
$('cloudQuality').onchange = () => { state.cloudQuality = $('cloudQuality').value; applyTime(); };
$('cloudAnim').checked = state.cloudAnim;
$('cloudAnim').onchange = () => { state.cloudAnim = $('cloudAnim').checked; applyTime(); };
$('curtains').onchange = () => { state.curtains = $('curtains').checked; applyTime(); };
$('patterns').onchange = () => { state.patterns = $('patterns').value; loadScenario(state.scenario); };
for (const [id, l] of Object.entries(LIGHT_PROFILES)) $('lighting').append(el('option', { value: id, textContent: l.label }));
$('lighting').onchange = () => { for (const t of [map, mapB]) t?.setLighting($('lighting').value); };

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
    mapB.setLighting($('lighting').value); applyRadii();
    const b = mapB;
    b.on('ready', () => { b.setCamera(map.getCamera(), { animate: false }); follow(b, map); follow({ map: map.map, getCamera: () => map.getCamera() }, { map: { jumpTo: (c) => mapB === b && b.map.jumpTo(c) } }); applyTime(); });
  } else { mapB?.destroy(); mapB = null; $('mapB').hidden = true; map.resize(); }
};
$('compareTheme').onchange = () => mapB?.setTheme($('compareTheme').value);
$('compareMode').onchange = () => applyTime();

// --- Zeitachse ---
$('time').max = TIMES.length - 1;
for (const [min, text] of [[-120, '−2 h'], [-60, '−1 h'], [0, 'Jetzt'], [60, '+1 h']]) {
  const tick = el('span', { textContent: text });
  tick.style.left = `${((min - FIRST) / (LAST - FIRST)) * 100}%`;
  $('ticks').append(tick);
}
$('time').oninput = () => { timeline.pause(); timeline.seek(+$('time').value); };
$('prev').onclick = () => { timeline.pause(); timeline.step(-1); };
$('next').onclick = () => { timeline.pause(); timeline.step(1); };
$('play').onclick = () => (timeline.state().playing ? timeline.pause() : timeline.play());
$('speed').onchange = () => { const v = +$('speed').value; timeline.setDirection(v); timeline.setSpeed(Math.abs(v)); };
$('live').onclick = () => timeline.live();
timeline.onChange(applyTime);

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

// --- Leistung: gemessene Werte, nur solange der Abschnitt offen ist ---
let frames = 0; map.map.on('render', () => { frames++; });
setInterval(() => {
  if (!$('perf').open || document.body.classList.contains('closed') || document.hidden) { frames = 0; return; }
  const d = map.getDiagnostics(), c = d.layers.clouds, l = d.layers.lightning, n = map.getLightningCounts();
  const rows = [['Kartenbilder je Sekunde', frames], ['Zeichenfläche', d.canvas.join(' × ')]];
  if (c) rows.push(['Wolkenstufe', `${QUALITY_LEVELS[c.level]}${c.quality === 'auto' ? ' (auto)' : ''}`], ['Wolkenbild', c.width ? `${c.width} × ${c.height}` : '–'], ['Schritte / Gebiete', `${c.steps ?? '–'} / ${c.areas ?? '–'}`], ['Rechenzeit', c.ms === null ? '–' : `${c.ms.toFixed(1)} ms`], ['Messung', c.measuredBy ?? '–'], ['GPU-Objekte Wolken', c.objects]);
  if (l) rows.push(['Cluster / Einzelblitze', `${l.clusters} / ${l.strikes}`], ['Blitze gezählt', n ? `${n.clustered + n.individual} von ${n.delivered}` : '–'], ['GPU-Objekte Blitze', l.objects]);
  $('perfBody').replaceChildren(...rows.flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: String(v) })]));
  frames = 0;
}, 1000);
new ResizeObserver(() => { map.resize(); mapB?.resize(); }).observe($('stage'));

for (const [id, s] of Object.entries(SCENARIOS)) $('scenario').append(el('option', { value: id, textContent: s.label }));
$('scenario').value = state.scenario;
$('scenario').onchange = () => loadScenario($('scenario').value);
map.on('ready', () => { loadScenario(state.scenario); syncCamera(map.getCamera()); document.body.dataset.ready = '1'; });
map.on('error', (e) => console.warn('Karte:', e?.message ?? e));
window.pmeLab = { map, timeline, loadScenario, setTheme, state, applyTime, specs: () => specs };
