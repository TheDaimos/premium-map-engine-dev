// Diagnoseanbieter im Browser (Vertrag pme.diagnosis_contract.v1, contracts/diagnosis.json).
// Gelesen wird nur, wenn der Client ohnehin meldet. Kein eigener Zeitgeber, keine Ereignisaufzeichnung, keine Adressen, keine Koordinaten.
// null heißt „nicht verfügbar“ und wird nie geschätzt.

export const STATUSES = ['pass', 'warn', 'fail', 'not_checkable', 'not_required', 'inactive'];
const IDENT = /^[a-z][a-z0-9_-]{0,31}(\.[a-z][a-z0-9_-]{0,31}){0,2}$/;
const num = (v) => (Number.isFinite(v) ? v : null), flag = (v) => (v === undefined || v === null ? null : !!v), word = (v) => (typeof v === 'string' && v ? v.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || null : null);

/**
 * Verzeichnis der Anbieter. Ein Modul meldet sich mit { id, category, module?, read(context) } an; read liefert { status, code?, values }.
 * Fehler eines Anbieters betreffen nur ihn selbst: Er erscheint als „nicht prüfbar“.
 */
export function createRegistry() {
  const providers = new Map();
  return {
    register(provider) {
      if (!IDENT.test(provider?.id ?? '') || typeof provider.read !== 'function') throw new TypeError('Diagnoseanbieter braucht id und read()');
      if (providers.has(provider.id)) throw new Error(`Diagnoseanbieter doppelt: ${provider.id}`);
      providers.set(provider.id, provider); let gone = false;
      return () => { if (!gone) { gone = true; providers.delete(provider.id); } };
    },
    get ids() { return [...providers.keys()]; },
    /** Momentaufnahme; only: Kennungen oder Bereiche. */
    snapshot(context, only = null) {
      const out = [];
      for (const p of providers.values()) {
        if (only && !only.includes(p.id) && !only.includes(p.category)) continue;
        let r; try { r = p.read(context); } catch { r = { status: 'not_checkable', values: {} }; }
        if (r) out.push({ id: p.id, category: p.category, ...(p.module ? { module: p.module } : {}), status: STATUSES.includes(r.status) ? r.status : 'not_checkable', ...(r.code ? { code: r.code } : {}), values: r.values ?? {} });
      }
      return out;
    },
    clear() { providers.clear(); },
  };
}

/** Wo läuft die Seite? App von Home Assistant, installierte Web-App, fremder WebView oder Browser. */
export function embedding(w = globalThis) {
  if (w.externalApp || w.externalAppV2 || w.webkit?.messageHandlers?.externalBus) return 'home-assistant-app';
  if (w.matchMedia?.('(display-mode: standalone)').matches || w.navigator?.standalone) return 'installed-web-app';
  return /; wv\)/.test(w.navigator?.userAgent ?? '') ? 'webview' : 'browser';
}
const media = (q) => { try { return matchMedia(q).matches; } catch { return null; } };
const maplibreOf = (c) => c.live?.map ?? null, on = (m, name) => (m?.[name]?.isEnabled ? m[name].isEnabled() : null);
export const HANDLERS = ['dragPan', 'touchZoomRotate', 'touchPitch', 'dragRotate', 'doubleClickZoom', 'scrollZoom'];

/**
 * Anbieter der vorhandenen Module. Alle lesen denselben Schnappschuss:
 * { client, metrics, codes, phase, answer, tree, maps, live, diag, layers, measure, counters, probe }
 */
export const BUILT_IN = [
  { id: 'system.device', category: 'system', read: ({ metrics }) => ({ status: 'pass', values: { browser: metrics.browser, platform: metrics.platform, embed: embedding(), viewport_width: num(globalThis.innerWidth), viewport_height: num(globalThis.innerHeight), screen_width: num(globalThis.screen?.width), screen_height: num(globalThis.screen?.height), pixel_ratio: num(globalThis.devicePixelRatio), cores: num(navigator.hardwareConcurrency), memory_class: num(navigator.deviceMemory), touch_points: num(navigator.maxTouchPoints) } }) },
  { id: 'system.interfaces', category: 'system', read: ({ metrics }) => { const v = { webgl2: flag(metrics.webgl2 ?? (typeof WebGL2RenderingContext !== 'undefined' ? null : false)), worker: typeof Worker !== 'undefined', pointer_events: typeof PointerEvent !== 'undefined', touch_events: 'ontouchstart' in globalThis, resize_observer: typeof ResizeObserver !== 'undefined', offscreen_canvas: typeof OffscreenCanvas !== 'undefined', webgpu: 'gpu' in navigator, reduced_motion: media('(prefers-reduced-motion: reduce)') }; return { status: v.webgl2 === false || !v.worker ? 'fail' : 'pass', ...(v.webgl2 === false ? { code: 'browser.webgl_unavailable' } : !v.worker ? { code: 'browser.worker_blocked' } : {}), values: v }; } },
  { id: 'engine.runtime', category: 'engine', module: 'render-core', read: ({ client, tree, answer }) => { const fits = tree ? tree.id === answer.profile?.tree : null; return { status: fits === null ? 'inactive' : fits ? 'pass' : 'fail', ...(fits === false ? { code: 'profile.incompatible' } : {}), values: { engine: tree?.engine.PME_VERSION ?? null, maplibre: tree?.maplibre.getVersion?.() ?? null, client, revision: num(tree?.revision), tree_matches: fits } }; } },
  { id: 'rendering.context', category: 'rendering', module: 'render-core', read: ({ metrics, live, diag, codes }) => { const lost = codes.has('browser.context_lost'); return { status: !live ? 'inactive' : lost ? 'fail' : metrics.graphicsErrors ? 'warn' : 'pass', ...(lost ? { code: 'browser.context_lost' } : {}), values: { webgl2: flag(metrics.webgl2), lost: metrics.contextLosses, restored: metrics.contextRestores, antialias: flag(diag?.antialias), width: num(diag?.canvas?.[0]), height: num(diag?.canvas?.[1]), graphics_errors: num(metrics.graphicsErrors) } }; } },
  { id: 'rendering.frames', category: 'rendering', module: 'render-core', read: ({ diag, live }) => { const f = diag?.frame; return { status: !live ? 'inactive' : f?.frames ? 'pass' : 'not_checkable', values: { fps: num(f?.fps), frame_ms: num(f?.frameMs), frame_ms_p95: num(f?.frameMsP95), interval_ms_p95: num(f?.intervalMsP95), frames: num(f?.frames) } }; } },
  { id: 'rendering.quality', category: 'rendering', module: 'atmospheric', read: ({ diag }) => { const c = Object.values(diag?.layers ?? {}).find((l) => 'measuredBy' in l); return c ? { status: 'pass', values: { level: num(c.level), automatic: c.quality === 'auto', width: num(c.width), height: num(c.height), cloud_ms: num(c.ms) } } : { status: 'inactive', values: {} }; } },
  { id: 'resources.memory', category: 'resources', read: ({ diag, measure }) => { const heap = globalThis.performance?.memory; return { status: heap || Number.isFinite(measure.graphicsMemoryMB) ? 'pass' : 'not_checkable', values: { js_heap_mb: heap ? Math.round(heap.usedJSHeapSize / 1048576) : null, js_heap_limit_mb: heap ? Math.round(heap.jsHeapSizeLimit / 1048576) : null, graphics_mb: num(measure.graphicsMemoryMB), system_free_mb: null, images: num(diag?.images) } }; } },
  { id: 'resources.activity', category: 'resources', read: ({ maps, answer, metrics, diag, measure }) => { const all = Object.values(diag?.layers ?? {}), budget = num(answer.budgets?.maps); return { status: budget && maps > budget ? 'warn' : maps ? 'pass' : 'inactive', ...(budget && maps > budget ? { code: 'budget.exceeded' } : {}), values: { maps, map_budget: budget, workers: flag(metrics.workers), animations: diag ? all.filter((l) => l.animating || l.effectRunning).length : null, gpu_ms: num(measure.gpuMs), temperature: null, battery: null } }; } },
  { id: 'map.style', category: 'map', module: 'geo-offline', read: ({ live }) => { const m = maplibreOf({ live }); if (!m) return { status: 'inactive', values: {} }; const loaded = m.isStyleLoaded?.() ?? null; return { status: loaded === false ? 'not_checkable' : 'pass', values: { theme: word(live.themeId), base: word(live.base), loaded: flag(loaded), projection: word(m.getProjection?.()?.type ?? 'mercator'), zoom: num(m.getZoom()), view: word(live.view) } }; } },
  { id: 'map.tiles', category: 'map', module: 'maplibre', read: ({ live, metrics }) => { const m = maplibreOf({ live }); if (!m) return { status: 'inactive', values: {} }; const style = m.isStyleLoaded?.() ? m.getStyle() : null, loaded = m.areTilesLoaded?.() ?? null; return { status: metrics.tileErrors > 3 && loaded === false ? 'warn' : 'pass', values: { loaded: flag(loaded), sources: style ? Object.keys(style.sources).length : null, style_layers: style ? style.layers.length : null, failed: metrics.tileErrors, unattributed: metrics.errors } }; } },
  { id: 'map.terrain', category: 'map', module: 'terrain', read: ({ diag }) => { const s = diag?.scene; return s ? { status: 'pass', values: { source: flag(s.terrainAvailable), active: flag(s.terrainActive), relief: s.terrainAvailable ? 'elevation' : 'shaded-relief' } } : { status: 'inactive', values: {} }; } },
  { id: 'weather.layers', category: 'weather', module: 'render-core', read: ({ layers, live, refused, codes }) => { const w = [...codes.keys()].find((c) => c.startsWith('weather.')); return { status: !live ? 'inactive' : refused ? 'warn' : 'pass', ...(refused ? { code: 'feature.missing' } : w ? { code: w } : {}), values: { visible: [...new Set(layers.filter((l) => l.visible).map((l) => l.type))], hidden: [...new Set(layers.filter((l) => !l.visible).map((l) => l.type))], refused, data_state: w ? w.split('.')[1] : live ? 'no-restriction' : null } }; } },
  { id: 'weather.lightning', category: 'weather', module: 'lightning', read: ({ layers, live, diag }) => { const l = layers.find((x) => x.type === 'lightning'); if (!l) return { status: 'inactive', values: {} }; const s = diag?.layers?.[l.id] ?? {}, n = live.getLightningCounts?.(l.id); return { status: 'pass', values: { strikes: num(s.strikes), clusters: num(s.clusters), delivered: num(n?.delivered), effect_running: flag(s.effectRunning), activity: word(String(s.activity?.level ?? '')) } }; } },
  { id: 'weather.clouds', category: 'weather', module: 'atmospheric', read: ({ diag }) => { const c = Object.values(diag?.layers ?? {}).find((l) => 'measuredBy' in l); return c ? { status: c.resting ? 'warn' : 'pass', values: { areas: num(c.areas), motion: word(c.motion), animating: flag(c.animating), resting: flag(c.resting) } } : { status: 'inactive', values: {} }; } },
  { id: 'weather.precipitation', category: 'weather', module: 'precipitation', read: ({ layers, diag }) => { const r = layers.find((l) => l.type === 'radar-tiles'), g = layers.find((l) => l.type === 'precipitation'); if (!r && !g) return { status: 'inactive', values: {} }; const s = r ? diag?.layers?.[r.id] ?? {} : {}; return { status: s.failed > 3 && !s.loaded ? 'warn' : 'pass', values: { tiles_loaded: num(s.loaded), tiles_failed: num(s.failed), grid: g ? !!g.visible : null } }; } },
  { id: 'weather.time', category: 'weather', module: 'time-machine', read: ({ layers }) => { const ages = layers.map((l) => Date.parse(l.meta?.validTime ?? l.meta?.time ?? '')).filter(Number.isFinite).map((t) => Math.round((Date.now() - t) / 60000)); return ages.length ? { status: 'pass', values: { timed_layers: ages.length, oldest_minutes: Math.max(...ages), newest_minutes: Math.min(...ages) } } : { status: 'inactive', values: { timed_layers: 0 } }; } },
  { id: 'lifecycle.instance', category: 'lifecycle', read: ({ phase, counters, metrics, maps }) => ({ status: phase === 'failed' ? 'fail' : phase === 'fallback' ? 'warn' : maps || counters.mounted ? 'pass' : 'inactive', values: { phase, mounted: counters.mounted, destroyed: counters.destroyed, failed: counters.failed, ready_ms: num(metrics.readyMs), load_ms: num(metrics.loadMs), uptime_s: Math.round((performance.now() - counters.since) / 1000) } }) },
  { id: 'lifecycle.window', category: 'lifecycle', read: ({ counters, online, leftover }) => ({ status: leftover ? 'warn' : 'pass', values: { visible: !document.hidden, hidden_count: counters.hidden, focus_lost: counters.blurred, rejoined: counters.rejoined, online, leftover } }) },
  { id: 'interaction.touch_guard', category: 'interaction', read: ({ guard }) => (guard ? { status: guard.active ? 'warn' : 'pass', ...(guard.active ? { code: 'interaction.contact_mismatch' } : {}), values: { active: guard.active, phantoms: guard.phantoms, episodes: guard.episodes, corrected: guard.corrected } } : { status: 'inactive', values: {} }) },
  { id: 'interaction.input', category: 'interaction', read: ({ live }) => { const m = maplibreOf({ live }), stuck = m?.isMoving ? !m.isMoving() && HANDLERS.some((n) => m[n]?.isActive?.()) : null; return { status: !m ? 'inactive' : 'pass', values: { coarse: media('(any-pointer: coarse)'), hover: media('(any-hover: hover)'), pan: on(m, 'dragPan'), rotate: on(m, 'touchZoomRotate'), pitch: on(m, 'touchPitch'), mouse_rotate: on(m, 'dragRotate'), double_tap: on(m, 'doubleClickZoom'), wheel: on(m, 'scrollZoom'), stuck } }; } },
  { id: 'interaction.gestures', category: 'interaction', read: ({ probe }) => { const s = probe?.state(); if (!s) return { status: 'inactive', values: { recording: false } }; const n = Object.values(s.contradictions).reduce((a, b) => a + b, 0); return { status: n ? 'warn' : 'pass', ...(n ? { code: s.contradictions['handler.stuck'] ? 'interaction.gesture_stuck' : 'interaction.contact_mismatch' } : {}), values: { recording: s.recording, events: s.events, dropped: s.dropped, contradictions: n, ghost_contacts: s.ghosts, recoveries: s.recoveries } }; } },
];
