// Browser-Client der Premium Map Engine: anmelden, Profil laden, Karte einsetzen, Zustand melden.
// Grundsatz: Nichts hier darf eine Anwendung stören. connectPme() wirft nie; bei jedem Problem steht in fallback, warum die
// Anwendung ihren eigenen Renderer benutzen soll.
import { REQUEST_SCHEMA } from './evaluate.js';
import { guardTouches } from './touch-guard.js';
import { BUILT_IN, createRegistry, embedding } from './diagnostics.js';

export const CLIENT_VERSION = '0.11.10-dev';
const loaded = new Map(); // Baumadresse → Promise der Engine; jede Fassung hat eigene Module, eigenes MapLibre und eigenen Worker
let contracts = null;
export const loadContracts = () => (contracts ??= fetch(new URL('./contracts.json', import.meta.url)).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`contracts ${r.status}`)))).catch(() => { contracts = null; return { codes: {}, features: {}, consumers: {}, diagnosis: null }; }));

const withTimeout = (promise, ms, code) => { let timer; return Promise.race([promise, new Promise((_, no) => { timer = setTimeout(() => no(Object.assign(new Error(code), { code })), ms); })]).finally(() => clearTimeout(timer)); };
const uid = () => (crypto.randomUUID?.() ?? [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')).slice(0, 36);

/** Zugang über Home Assistant. Der Aufrufer reicht sein hass-Objekt durch; es wird nur für die vier Consumer-Befehle benutzt. */
export function hassHost(hass) {
  const connection = hass.connection;
  return {
    call: (type, payload = {}) => (connection?.sendMessagePromise ? connection.sendMessagePromise({ type: `premium_map_engine/${type}`, ...payload }) : hass.callWS({ type: `premium_map_engine/${type}`, ...payload })),
    onReconnect(fn) { connection?.addEventListener?.('ready', fn); return () => connection?.removeEventListener?.('ready', fn); },
  };
}

/** Fehler der Verbindung → stabiler Code. */
function codeOf(error) {
  const code = String(error?.code ?? error?.error?.code ?? '').toLowerCase(), text = String(error?.message ?? error ?? '').toLowerCase();
  if (code === 'unknown_command' || text.includes('unknown command')) return 'pme.not_installed';
  return /^(pme|profile|module|core|consumer|contract|feature|browser|budget|storage|update)\.[a-z_]+$/.test(code) ? code : 'pme.unavailable';
}

const browserName = () => {
  const list = navigator.userAgentData?.brands?.find((b) => !/not.?a.?brand|chromium/i.test(b.brand)), ua = navigator.userAgent;
  if (list) return `${list.brand.replace(/^(Google|Microsoft) /, '')} ${list.version}`;
  const hit = /(Firefox|Edg|SamsungBrowser)\/(\d+)/.exec(ua) ?? /(Chrome)\/(\d+)/.exec(ua); if (hit) return `${{ Edg: 'Edge', SamsungBrowser: 'Samsung Internet' }[hit[1]] ?? hit[1]} ${hit[2]}`;
  const safari = /Version\/(\d+).*Safari/.exec(ua); return safari ? `Safari ${safari[1]}` : /AppleWebKit/.test(ua) ? 'WebView' : 'Browser';
};
const platformName = () => navigator.userAgentData?.platform || (/Android/.exec(navigator.userAgent) ? 'Android' : /iPhone|iPad/.exec(navigator.userAgent)?.[0]) || (/Mac/.test(navigator.platform) ? (navigator.maxTouchPoints > 1 ? 'iPad' : 'macOS') : /Win/.test(navigator.platform) ? 'Windows' : 'Linux');
export function hasWebGL2() { try { const g = document.createElement('canvas').getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return !!g; } catch { return false; } }

/** Modulbaum holen: Engine, MapLibre und Worker aus EINER geprüften Zusammenstellung. */
function loadTree(delivery, timeout) {
  const at = (path) => new URL(path, new URL(delivery.root, location.href)).href, key = at(delivery.entry);
  if (!loaded.has(key)) {
    const work = withTimeout(Promise.all([import(key), import(at(delivery.library))]), timeout, 'module.load_failed').then(([engine, maplibre]) => { maplibre.setWorkerUrl(at(delivery.worker)); return { engine, maplibre, at, styles: delivery.styles.map(at), geoBase: at(delivery.geoBase) }; });
    loaded.set(key, work); work.catch(() => loaded.delete(key)); // nächster Versuch holt neu
  }
  return loaded.get(key);
}

/**
 * Anwendung anmelden.
 * host      hassHost(hass) oder ein eigener Zugang { call(type, payload), onReconnect? }
 * request   { consumer: { id, version }, instance?: { id, kind }, profile?, required?, optional?, dataContracts? }
 * options   { handshakeTimeout, loadTimeout, readyTimeout, webgl2?: () => boolean, measure?: () => ({...}) }
 */
export async function connectPme(host, request, options = {}) {
  const { handshakeTimeout = 8000, loadTimeout = 20000, readyTimeout = 45000, webgl2 = hasWebGL2, measure = () => ({}) } = options;
  const session = uid(), listeners = new Map(), codes = new Map(), maps = new Set(), cleanups = [];
  const emit = (name, detail) => { for (const fn of listeners.get(name) ?? []) { try { fn(detail); } catch (e) { console.error('PME-Client', e); } } };
  let answer = null, tree = null, phase = 'handshake', timer = 0, closed = false, simple = false, pending = 0, rejoining = null;
  const metrics = { browser: browserName(), platform: platformName(), contextLosses: 0, contextRestores: 0, errors: 0, tileErrors: 0, graphicsErrors: 0, phantomEpisodes: 0 };
  const counters = { since: performance.now(), mounted: 0, destroyed: 0, failed: 0, hidden: 0, blurred: 0, rejoined: 0 }, registry = createRegistry(); for (const p of BUILT_IN) registry.register(p);
  let refused = 0, gestures = null; // offene Gestenmessung: { panel, entry }
  let lastAction = performance.now(), online = true;

  const message = () => ({ schema: REQUEST_SCHEMA, consumer: request.consumer, instance: { id: request.instance?.id ?? 'standard', kind: request.instance?.kind ?? 'card', session }, client: { version: CLIENT_VERSION }, api: [1], profile: request.profile ?? null, required: request.required ?? [], optional: request.optional ?? [], dataContracts: request.dataContracts ?? {} });
  const refuse = (code, detail = '') => ({ status: 'fallback', reasons: [{ code, detail }], profile: null, features: { granted: [], experimental: [], missing: [] }, rendering: {}, views: {}, budgets: {}, delivery: null, fallback: { required: true, reason: code, detail } });
  const handshake = async () => { try { return await withTimeout(host.call('consumer/handshake', { request: message() }), handshakeTimeout, 'pme.unavailable'); } catch (e) { return refuse(codeOf(e), ''); } };

  /** Ein Schnappschuss je Karte genügt für Messwerte und Diagnoseanbieter. */
  const read = () => new Map([...maps].map((m) => [m, m.map.getDiagnostics?.() ?? null]));
  /** Was die Diagnoseanbieter sehen dürfen. Gelesen wird die zuletzt geöffnete Karte; weitere zählt „Karten“. */
  const context = (seen = read()) => { const entry = [...maps].at(-1) ?? null, extra = JSON.parse(JSON.stringify(measure() ?? {})); return { client: CLIENT_VERSION, metrics: { ...metrics, ...extra }, codes, phase, answer, tree, maps: maps.size, live: entry?.map ?? null, diag: entry ? seen.get(entry) : null, layers: entry?.map.listLayers() ?? [], measure: extra, counters, refused, online, probe: gestures?.panel.probe ?? null, guard: entry?.guard?.state ?? null, leftover: [...maps].filter((m) => m.frame && !m.frame.isConnected).length }; };
  const collect = (seen) => {
    const { graphicsErrors, phantomEpisodes, ...shown } = metrics, out = { ...shown, maps: maps.size, visible: undefined };
    for (const m of maps) {
      const d = seen.get(m); if (!d) continue;
      for (const [to, v] of [['fps', d.frame?.fps], ['frameMs', d.frame?.frameMs], ['frameMsP95', d.frame?.frameMsP95], ['width', d.canvas?.[0]], ['height', d.canvas?.[1]], ['pixelRatio', d.pixelRatio], ['renderer', d.renderer], ['quality', d.layers?.clouds?.level]]) if (v !== null && v !== undefined) out[to] = v;
      out.view = m.map.view ?? undefined;
      out.layers = [...new Set([...(out.layers ?? []), ...m.map.listLayers().filter((l) => l.visible).map((l) => l.type)])];
    }
    if (maps.size) out.idleSeconds = Math.round((performance.now() - lastAction) / 1000);
    return JSON.parse(JSON.stringify({ ...out, ...measure() }));
  };
  const report = () => { clearTimeout(pending); pending = setTimeout(send, 150); };
  async function send() {
    if (closed || !answer?.session) return;
    const seen = read(), modules = JSON.parse(JSON.stringify(registry.snapshot(context(seen))));
    try { await host.call('consumer/report', { session, report: { phase, modules, visible: !document.hidden, codes: [...codes].map(([code, detail]) => ({ code, detail })), metrics: collect(seen), ...(tree ? { loaded: { profile: answer.profile?.id, revision: tree.revision, tree: tree.id, engine: tree.engine.PME_VERSION } } : {}) } }); } catch (e) { rejoin(e); }
  }
  /** Verbindung zur Integration: { ok, code }. Laufende Karten bleiben stehen; ob die Anwendung wechselt, entscheidet sie selbst. */
  const connection = (ok, code = null) => { if (ok === online) return; online = ok; emit('connection', { ok, code }); };
  /** Home Assistant kennt die Sitzung nicht mehr (Neustart): neu anmelden, laufende Karten bleiben stehen. */
  function rejoin() {
    if (closed || rejoining) return rejoining;
    return (rejoining = (async () => {
      const next = await handshake(); rejoining = null; if (closed) return; if (!next.session) { connection(false, next.fallback?.reason ?? 'pme.unavailable'); return; }
      connection(true); counters.rejoined++;
      const changed = tree && next.profile?.tree !== tree.id; answer = tree ? { ...next, delivery: next.delivery ?? answer.delivery } : next;
      if (changed) emit('update', next.profile); report();
    })());
  }
  const mark = (code, detail = '') => { if (codes.get(code) === detail) return; codes.set(code, detail); emit('code', { code, detail }); report(); };
  const clear = (code) => { if (codes.delete(code)) report(); };
  const beat = async () => {
    if (closed || !answer?.session) return;
    try { const r = await host.call('consumer/heartbeat', { session, visible: !document.hidden }); connection(true); if (r.updateAvailable) emit('update', r.current); if (maps.size && !document.hidden) report(); } catch (e) { rejoin(e); }
  };
  const visibility = () => { if (document.hidden) counters.hidden++; beat(); };
  const blurred = () => { counters.blurred++; };

  const api = {
    get status() { return answer.status; }, get answer() { return answer; }, get profile() { return answer.profile; }, get reasons() { return answer.reasons; }, get fallback() { return answer.fallback; }, get session() { return session; }, get codes() { return [...codes.keys()]; }, get phase() { return phase; }, get online() { return online; },
    has: (feature) => answer.features.granted.includes(feature),
    on(name, fn) { if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name).add(fn); return () => listeners.get(name).delete(fn); },
    /** Diagnoseanbieter der Anwendung oder späterer Module: register({ id, category, module?, read(context) }) → abmelden. */
    diagnostics: { register: (provider) => registry.register(provider), snapshot: (only) => registry.snapshot(context(), only), get ids() { return registry.ids; } },
    /**
     * Gestenmessung über der offenen Karte anbieten. Ohne diesen Aufruf (oder die Freigabe in der Verwaltung) hört nichts mit.
     * options: { lang, simulated, archive?(id), explain?(code) }. Liefert das Bedienfeld oder null, wenn keine Karte offen ist.
     */
    async measureGestures(options = {}) {
      const entry = [...maps].at(-1); if (!entry?.map?.map || simple) return null; if (gestures) return gestures.panel;
      const { openGesturePanel } = await import('./gesture-panel.js'); if (!maps.has(entry) || gestures) return gestures?.panel ?? null;
      const panel = openGesturePanel(entry.root, entry.map.map, { lang: document.documentElement.lang || navigator.language, handOver: (measurement) => host.call('consumer/measurement', { session, measurement }), versions: { client: CLIENT_VERSION, engine: tree.engine.PME_VERSION, maplibre: tree.maplibre.getVersion?.() ?? null }, device: { browser: metrics.browser, platform: metrics.platform, embed: embedding().replaceAll('-', '_') }, ...options, onClose: () => { gestures = null; report(); } });
      gestures = { panel, entry }; return panel;
    },
    /** Zustand der Wetterdaten aus Sicht der Anwendung: weather.missing, weather.stale, weather.source_disabled oder null. */
    setWeatherState(code, detail = '') { for (const c of [...codes.keys()]) if (c.startsWith('weather.') && c !== code) codes.delete(c); if (code) mark(code, detail); else report(); },
    /** Die Anwendung zeichnet selbst. Der Grund wird sichtbar gemeldet, die Einstellung der Person bleibt unberührt. */
    reportFallback(reason, detail = '') { phase = 'fallback'; if (reason) mark(reason, detail); mark('renderer.fallback_active', reason ?? ''); },
    async load() {
      if (tree) return tree;
      if (answer.status === 'fallback' || !answer.delivery) throw Object.assign(new Error(answer.fallback.reason), { code: answer.fallback.reason });
      phase = 'loading'; report(); const from = performance.now();
      try { const t = await loadTree(answer.delivery, loadTimeout); tree = { ...t, id: answer.profile.tree, revision: answer.profile.revision }; clear('module.load_failed'); metrics.loadMs = Math.round(performance.now() - from); return tree; } catch (e) { phase = 'failed'; mark('module.load_failed', String(e?.message ?? '').slice(0, 80)); throw Object.assign(new Error('module.load_failed'), { code: 'module.load_failed', cause: e }); }
    },
    /**
     * Karte in ein Element der Anwendung setzen. Liefert { map, engine, maplibre, root, destroy } oder wirft einen Fehler mit code.
     * simple2d: true zeichnet ohne WebGL die Ersatzkarte der Engine, sonst übernimmt die Anwendung.
     */
    async mount(target, { simple2d = false, touchGuard = true, ...mapOptions } = {}) {
      const from = performance.now(), gl = webgl2(); metrics.webgl2 = gl;
      if (!gl && !simple2d) { phase = 'failed'; mark('browser.webgl_unavailable'); throw Object.assign(new Error('browser.webgl_unavailable'), { code: 'browser.webgl_unavailable' }); }
      const t = await api.load(), frame = document.createElement('div'), root = frame.attachShadow({ mode: 'open' }), stage = document.createElement('div');
      Object.assign(frame.style, { position: 'relative', width: '100%', height: '100%' }); Object.assign(stage.style, { position: 'absolute', inset: '0', overflow: 'hidden' });
      phase = 'starting'; report();
      let map = null; const entry = { map: null, frame, root }, off = [];
      const destroy = () => { if (gestures?.entry === entry) gestures.panel.close({ keep: true }); if (maps.has(entry)) counters.destroyed++; for (const f of off.splice(0)) f(); maps.delete(entry); map?.destroy(); map = null; frame.remove(); if (!maps.size && phase === 'running') phase = 'paused'; report(); };
      const fail = (code, detail = '') => { destroy(); counters.failed++; phase = 'failed'; mark(code, detail); return Object.assign(new Error(code), { code }); };
      try { target.append(frame); await withTimeout(t.engine.ensureStyles(root, t.styles), loadTimeout, 'module.load_failed'); } catch (e) { throw fail('module.load_failed', e?.message ?? ''); }
      root.append(stage);
      const look = answer.rendering, dem = mapOptions.dem !== undefined || !gl || !(look.terrain || ['terrain', 'shading'].some((k) => k in (mapOptions.scene ?? {}))) ? undefined : await terrainOf(api.has('terrain.relief3d') ? answer.delivery.terrain : null), common = { container: stage, geoBase: t.geoBase, ...(look.theme ? { themeId: look.theme } : {}), ...(answer.budgets.pixelRatio ? { pixelRatio: Math.min(devicePixelRatio || 1, answer.budgets.pixelRatio) } : {}), ...mapOptions };
      try {
        if (!gl) { map = t.engine.createFallbackMap(common); simple = true; } else map = t.engine.createPremiumMap({ maplibre: t.maplibre, ...common, ...(dem ? { dem } : {}), scene: allowScene({ terrain: !!look.terrain, ...mapOptions.scene }, api.has) });
      } catch (e) { throw fail('core.init_failed', e?.message ?? ''); }
      // Nur zählen: Fehlertexte können Adressen enthalten und bleiben im Browser.
      if (gl) off.push(map.on('error', (e) => { const text = e?.message ?? ''; metrics[e?.url || e?.status || /fetch|tile|AJAX|image/i.test(text) ? 'tileErrors' : /shader|webgl|framebuffer/i.test(text) ? 'graphicsErrors' : 'errors']++; }), map.on('camera', () => { lastAction = performance.now(); }), map.on('layers', () => { lastAction = performance.now(); report(); }));
      // Schutz vor Phantomfingern: vor allem anderen am Kartenfeld, damit die Karte nur echte Finger zählt. Gilt für jede Engine-Fassung.
      if (gl && touchGuard) { entry.guard = guardTouches(map.map, { onChange: (s) => { metrics.phantomEpisodes = s.episodes; if (s.active) mark('interaction.contact_mismatch', 'guarded'); else clear('interaction.contact_mismatch'); report(); } }); off.push(() => entry.guard.stop()); }
      const guarded = guard(map, api.has, answer, (feature) => { refused++; mark('feature.missing', feature); emit('feature', feature); });
      if (gl) {
        off.push(map.on('context', (state) => { if (state === 'lost') { metrics.contextLosses++; mark('browser.context_lost'); } else { metrics.contextRestores++; clear('browser.context_lost'); } }) ?? (() => {}));
        // Bereit = erster vollständiger Aufbau samt Kacheln; langsame Netze brauchen dafür Zeit. Ein blockierter Worker wird deshalb getrennt und früh erkannt.
        const worker = t.at(answer.delivery.worker); let early = 0;
        try {
          await Promise.race([withTimeout(new Promise((ok) => { if (map.ready) ok(); else map.on('ready', ok); }), readyTimeout, 'late'), new Promise((_, no) => { early = setTimeout(async () => { if (!map.ready && !(await workerRuns(worker))) no(new Error('blocked')); }, Math.min(6000, readyTimeout / 2)); })]);
        } catch { throw fail((await workerRuns(worker)) ? 'core.init_failed' : 'browser.worker_blocked', 'nicht bereit'); } finally { clearTimeout(early); }
        metrics.workers = true;
      }
      entry.map = map; maps.add(entry); counters.mounted++; metrics.readyMs = Math.round(performance.now() - from); phase = 'running'; for (const c of ['core.init_failed', 'browser.worker_blocked', 'browser.webgl_unavailable', 'renderer.fallback_active']) codes.delete(c);
      if (answer.budgets.maps && maps.size > answer.budgets.maps) mark('budget.exceeded', `${maps.size}`);
      if (look.view && answer.views.allowed?.includes(look.view) && mapOptions.view !== null) map.applyView?.(mapOptions.view ?? look.view, { camera: false });
      report(); emit('running', { simple });
      if (answer.measure === 'gestures') api.measureGestures().catch(() => {}); // in der Verwaltung für diese Anwendung freigegeben
      return { map: guarded, raw: map, engine: t.engine, maplibre: t.maplibre, root, destroy, touchGuard: entry.guard ?? null };
    },
    refresh: send,
    /** Neue Revision übernehmen: neu anmelden. Karten baut die Anwendung danach selbst neu auf. */
    async renew() { for (const m of [...maps]) m.map?.destroy(); maps.clear(); gestures?.panel.close({ keep: true }); tree = null; codes.clear(); phase = 'handshake'; answer = await handshake(); return api; },
    async dispose() {
      if (closed) return; gestures?.panel.close({ keep: true }); closed = true; clearInterval(timer); clearTimeout(pending); for (const f of cleanups) f();
      for (const m of [...maps]) m.map?.destroy(); maps.clear();
      if (answer?.session) try { await host.call('consumer/goodbye', { session }); } catch { /* Verbindung ist schon weg */ }
    },
  };
  answer = await handshake();
  if (answer.session) {
    timer = setInterval(beat, (answer.heartbeat ?? 30) * 1000); document.addEventListener('visibilitychange', visibility); cleanups.push(() => document.removeEventListener('visibilitychange', visibility)); addEventListener('blur', blurred); cleanups.push(() => removeEventListener('blur', blurred));
    const leave = () => { host.call('consumer/goodbye', { session }).catch(() => {}); }; addEventListener('pagehide', leave); cleanups.push(() => removeEventListener('pagehide', leave));
  }
  const back = host.onReconnect?.(() => rejoin()); if (back) cleanups.push(back);
  return api;
}

/** Höhenquelle des Betreibers: dem.json neben den Kacheln beschreibt sie samt Quellenangabe. Fehlt sie, bleibt die Karte flach.
    Abgefragt nur, wenn Profil oder Anwendung Gelände nennen (scene.shading oder scene.terrain); sonst ändert sich für eine Anwendung nichts. */
async function terrainOf(root) {
  if (!root) return null;
  try { const at = new URL(root, location.href).href, r = await fetch(`${at}dem.json`), d = r.ok ? await r.json() : null; return d ? { ...d, tiles: d.tiles.map((t) => (/^https?:|^\//.test(t) ? t : at + t)) } : null; } catch { return null; }
}

/** Läuft der Worker überhaupt? Nur für die Fehlersuche, wenn eine Karte nicht bereit wird. */
async function workerRuns(url) {
  try { if (!(await fetch(url, { method: 'GET' })).ok) return false; } catch { return false; }
  return new Promise((ok) => { let w; const end = (v) => { clearTimeout(t); w?.terminate(); ok(v); }, t = setTimeout(() => end(true), 1500); try { w = new Worker(url, { type: 'module' }); w.onerror = () => end(false); } catch { end(false); } });
}

/** Szene auf die Funktionen des Profils begrenzen. */
export function allowScene(scene, has) {
  const out = { ...scene };
  if (!has('celestial.sun_moon')) out.celestial = 'off';
  if (!has('celestial.stars')) out.stars = 'off';
  if (!has('terrain.relief3d')) out.terrain = false;
  if (!has('terrain.water')) out.water = 0;
  return out;
}
const LAYER_FEATURE = { lightning: 'lightning.clusters', clouds: 'atmosphere.clouds', precipitation: 'precipitation.grid', 'radar-tiles': 'precipitation.radar_tiles', synoptic: 'synoptic.pressure', 'wind-arrows': 'wind.arrows', 'wind-flow': 'wind.flow', 'water-sections': 'hydrology.sections', gauges: 'hydrology.gauges', warnings: 'hazard.areas' };

/** Karte mit Profilgrenzen: Nicht freigegebene Ebenen werden übergangen und gemeldet, nie mit einem Fehler beantwortet. */
export function guard(map, has, answer, refused) {
  const skipped = new Set(), types = new Map(), look = answer.rendering ?? {}, limit = (type, options = {}) => (type !== 'lightning' ? options : { ...options, ...(has('lightning.atmospheric') ? {} : { atmosphere: false }), ...(has('lightning.event_flash') ? {} : { events: false }) });
  const own = {
    addLayer(id, spec) { const f = LAYER_FEATURE[spec?.type]; if (f && !has(f)) { skipped.add(id); refused(f); return undefined; } skipped.delete(id); types.set(id, spec?.type); return map.addLayer(id, { ...spec, options: { ...(spec?.type === 'clouds' ? JSON.parse(JSON.stringify({ motion: look.motion, quality: look.quality })) : {}), ...limit(spec?.type, spec?.options) } }); },
    applyView(id, o) { if (answer.views.allowed && !answer.views.allowed.includes(id)) { refused('core.views'); return undefined; } return map.applyView(id, o); },
    setScene(patch) { return map.setScene(allowScene(patch, has)); },
  };
  own.updateLayer = (id, patch) => (skipped.has(id) ? undefined : map.updateLayer(id, patch?.options ? { ...patch, options: limit(types.get(id), patch.options) } : patch));
  for (const name of ['setLayerVisible', 'setLayerOpacity', 'moveLayer', 'removeLayer']) own[name] = (id, ...rest) => (skipped.has(id) ? undefined : map[name](id, ...rest));
  return new Proxy(map, { get(target, key) { if (Object.hasOwn(own, key) && typeof target[key] === 'function') return own[key]; const v = target[key]; return typeof v === 'function' ? v.bind(target) : v; } });
}
