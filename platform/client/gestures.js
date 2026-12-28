// Gestenmessung: zeichnet auf, was der Browser an Fingern meldet und was die Karte daraus macht. Verändert die Bedienung nicht.
// Läuft nur zwischen start() und stop(); danach sind alle Horcher und Zeitgeber weg. Alle Horcher sind passiv, keiner hält ein Ereignis auf.
// Positionen sind Promille der Kartenfläche. Kartenmitte und Koordinaten werden weder gelesen noch gespeichert.
import { HANDLERS } from './diagnostics.js';
import { rawTouches } from './touch-guard.js';

export const GESTURE_SCHEMA = 'pme.gestures.v1';
export const LIMITS = Object.freeze({ moves: 1500, events: 2500, moveEveryMs: 50, pointerLeadMs: 120, stuckAfterMs: 600, silentMs: 3000, singleMs: 1500, maxMinutes: 20 });
export const PHASES = [['normal', 'Alles normal'], ['screenshot', 'Screenshot gemacht'], ['faulty', 'Fehler ist da'], ['recovered', 'Wieder normal']];
const MOVES = new Set(['pointermove', 'touchmove']), CAMERA = ['dragstart', 'dragend', 'zoomstart', 'zoomend', 'rotatestart', 'rotateend', 'pitchstart', 'pitchend', 'movestart', 'moveend'];
const POINTER = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'], TOUCH = ['touchstart', 'touchmove', 'touchend', 'touchcancel'];

/**
 * Buchführung über Finger. Trennt drei Zahlen, die nach einer Systemgeste auseinanderlaufen können:
 * gemeldet (touches), wirklich beobachtet (Beginn gesehen, Ende noch nicht) und geändert (changedTouches).
 * Rein rechnend, ohne DOM. Jeder Aufruf liefert die dabei gefundenen Widersprüche.
 */
export function createContactLedger() {
  const pointers = new Map(), touches = new Map(), moved = new Map(); let lastPointerDown = -Infinity;
  const ledger = {
    pointer(type, { id, primary, kind }, at) {
      const found = [];
      if (type === 'pointerdown') {
        if (kind === 'touch') {
          const others = [...pointers].filter(([k, p]) => k !== id && p.kind === 'touch');
          if (primary === false && !others.length) found.push('pointer.first_not_primary');
          if (primary === true && others.length) found.push('pointer.stale_contact');
          lastPointerDown = at;
        }
        pointers.set(id, { kind, at });
      } else if (type === 'pointerup' || type === 'pointercancel') { if (kind === 'touch' && !pointers.has(id)) found.push('pointer.end_without_start'); pointers.delete(id); }
      return found;
    },
    /** reported: Kennungen in touches, changed: Kennungen in changedTouches */
    touch(type, { reported, changed }, at) {
      const found = [];
      if (type === 'touchstart') {
        for (const id of changed) { if (touches.has(id)) found.push('touch.restarted_without_end'); touches.set(id, at); moved.set(id, at); }
        if (at - lastPointerDown > LIMITS.pointerLeadMs) found.push('touch.without_pointer');
        else if (reported.length > ledger.livePointers) found.push('touch.more_than_pointers'); // Pointer kommen zuerst, die Zahlen müssen hier gleich sein
        if ([...moved].some(([id, t]) => !changed.includes(id) && at - t > LIMITS.silentMs)) found.push('touch.silent_contact'); // nur ein Verdacht: Ein ruhender Finger sieht genauso aus
      } else if (type === 'touchmove') { for (const id of changed) { if (!touches.has(id)) { found.push('touch.move_without_start'); touches.set(id, at); } moved.set(id, at); } } else for (const id of changed) { if (!touches.has(id)) found.push('touch.end_without_start'); touches.delete(id); moved.delete(id); }
      const list = new Set(reported);
      if (reported.some((id) => !touches.has(id))) found.push('touch.ghost_reported');
      if ([...touches.keys()].some((id) => !list.has(id))) { found.push('touch.lost_end'); for (const id of [...touches.keys()]) if (!list.has(id)) { touches.delete(id); moved.delete(id); } }
      return found;
    },
    /** Finger, die nachweislich aufliegen, und solche, die sich zuletzt bewegt haben. */
    get live() { return touches.size; }, get livePointers() { return [...pointers.values()].filter((p) => p.kind === 'touch').length; },
    movingSince(at) { return [...moved.values()].filter((t) => t >= at).length; },
    ghosts(reported) { return reported.filter((id) => !touches.has(id)).length; },
  };
  return ledger;
}

/** Zwei begrenzte Ringe: Bewegungen verdrängen nie Beginn, Ende, Marken und Widersprüche. */
export function createRing({ moves = LIMITS.moves, events = LIMITS.events } = {}) {
  const store = { moves: { list: [], max: moves, dropped: 0, until: null }, events: { list: [], max: events, dropped: 0, until: null } }; let serial = 0;
  return {
    push(t, type, data) { const r = MOVES.has(type) ? store.moves : store.events; r.list.push([t, serial++, type, data]); if (r.list.length > r.max) { const [gone] = r.list.splice(0, 1); r.dropped++; r.until = gone[0]; } },
    clear() { for (const r of Object.values(store)) Object.assign(r, { list: [], dropped: 0, until: null }); serial = 0; },
    get size() { return store.moves.list.length + store.events.list.length; }, get dropped() { return store.moves.dropped + store.events.dropped; },
    /** Zusammengeführt in der Reihenfolge des Eintreffens. */
    list() { return [...store.moves.list, ...store.events.list].sort((a, b) => a[1] - b[1]).map(([t, , type, data]) => (data && Object.keys(data).length ? [t, type, data] : [t, type])); },
    facts() { return { capacityMoves: moves, capacityEvents: events, droppedMoves: store.moves.dropped, droppedEvents: store.events.dropped, gapMovesUntilMs: store.moves.until, gapEventsUntilMs: store.events.until }; },
  };
}

/**
 * Messung an einer MapLibre-Karte.
 * versions: { client, engine, maplibre }, device: { browser, platform, embed }, simulated: Karte zeigt erfundenes Wetter
 */
export function createGestureProbe(map, { versions = {}, device = {}, simulated = false, onChange = () => {}, now = () => performance.now(), limits = LIMITS } = {}) {
  const ring = createRing(limits), box = map.getCanvasContainer(), canvas = map.getCanvas(); let ledger = createContactLedger();
  let id = null, startedAt = null, zero = 0, duration = 0, off = [], stuckTimer = 0, endTimer = 0, thinned = 0, skipped = {}, lastMove = {}, lastHandlers = '', from = null, quiet = 0, counted = 0;
  let count, contradictions, phases, maxReported, maxLive, ghosts, recoveries;
  const reset = () => { ring.clear(); ledger = createContactLedger(); count = { drag: 0, zoom: 0, rotate: 0, pitch: 0 }; contradictions = {}; phases = []; maxReported = maxLive = ghosts = recoveries = thinned = 0; skipped = {}; lastMove = {}; lastHandlers = ''; from = null; zero = now(); duration = 0; id = (crypto.randomUUID?.() ?? [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')); startedAt = new Date().toISOString(); };
  const at = () => Math.round(now() - zero), note = (type, data) => { ring.push(at(), type, data); }, tell = () => { if (!quiet) quiet = setTimeout(() => { quiet = 0; onChange(); }, 200); };
  const active = () => HANDLERS.filter((n) => map[n]?.isActive?.()).map((n) => n.toLowerCase()), camera = () => [+map.getZoom().toFixed(2), +map.getBearing().toFixed(1), +map.getPitch().toFixed(1)];
  const contradict = (code, data = {}) => { contradictions[code] = (contradictions[code] ?? 0) + 1; note('contradiction', { code, ...data }); tell(); };
  const handlers = () => { const h = active(), key = h.join(); if (key !== lastHandlers) { lastHandlers = key; note('handlers', { h }); } return h; };
  const place = (e) => { const r = canvas.getBoundingClientRect(); return r.width && r.height ? [Math.round((1000 * (e.clientX - r.left)) / r.width), Math.round((1000 * (e.clientY - r.top)) / r.height)] : [null, null]; };
  const ofMap = (t) => t.target instanceof Node && box.contains(t.target);
  /** Bewegungen ausdünnen: höchstens eine je Art und 50 ms, die übrigen werden gezählt. */
  const thin = (type, key) => { const k = `${type}${key}`, t = now(); if (t - (lastMove[k] ?? -Infinity) < limits.moveEveryMs) { skipped[k] = (skipped[k] ?? 0) + 1; thinned++; return null; } lastMove[k] = t; const n = skipped[k] ?? 0; skipped[k] = 0; return n; };
  /** Nach dem letzten Finger muss jede Geste enden. Einmalige Nachschau, keine Schleife. */
  const watchRest = () => { clearTimeout(stuckTimer); if (ledger.live) return; stuckTimer = setTimeout(() => { const h = active(); if (!ledger.live && h.length && !map.isMoving()) contradict('handler.stuck', { h }); }, limits.stuckAfterMs); };

  const onPointer = (e) => {
    let k = 0; if (e.type === 'pointermove') { if (e.pointerType === 'mouse' && !e.buttons) return; k = thin(e.type, e.pointerId); if (k === null) return; }
    const [x, y] = place(e), found = ledger.pointer(e.type, { id: e.pointerId, primary: e.isPrimary, kind: e.pointerType }, now());
    note(e.type, { id: e.pointerId, p: e.isPrimary, pt: e.pointerType || null, x, y, live: ledger.livePointers, ...(k ? { k } : {}) }); found.forEach((c) => contradict(c, { id: e.pointerId, live: ledger.livePointers })); tell();
  };
  const onTouch = (e) => {
    const raw = [...rawTouches(e)], all = raw.filter(ofMap), seen = [...e.touches].filter(ofMap).length, changed = [...e.changedTouches].filter(ofMap);
    counted = seen; const reported = all.map((t) => t.identifier), ids = changed.map((t) => t.identifier), before = ledger.live;
    const found = ledger.touch(e.type, { reported, changed: ids }, now()); let k = 0; if (e.type === 'touchmove') { k = thin(e.type, ids.join()); if (k === null && !found.length) return; }
    maxReported = Math.max(maxReported, reported.length); maxLive = Math.max(maxLive, ledger.live); ghosts = Math.max(ghosts, ledger.ghosts(reported));
    note(e.type, { n: reported.length, c: ids.length, ids: reported.slice(0, 12), ch: changed.slice(0, 8).map((t) => [t.identifier, ...place(t)]), live: ledger.live, ...(raw.length !== all.length ? { w: raw.length } : {}), ...(seen !== all.length ? { f: seen } : {}), ...(k ? { k } : {}) });
    found.forEach((c) => contradict(c, { n: reported.length, c: ids.length, live: ledger.live })); if (e.type === 'touchstart' || (!ledger.live && before)) handlers(); if (!ledger.live) watchRest(); tell();
  };
  const onCapture = (e) => note(e.type, { id: e.pointerId }), onMouse = (e) => { const [x, y] = place(e); note(e.type, { x, y, b: e.button }); };
  const onCamera = (e) => {
    const user = !!e.originalEvent, type = e.type, kind = type.replace(/start|end/, ''); if (type === 'movestart') from = map.getCenter(); let d = null;
    if (type === 'moveend' && from) { const p = map.project(from), c = map.project(map.getCenter()); d = [Math.round(p.x - c.x), Math.round(p.y - c.y)]; from = null; } // nur die Strecke in Bildpunkten
    if (type.endsWith('start') && kind in count) count[kind]++;
    note(type, { byhand: user, cam: camera(), h: active(), ...(d ? { d } : {}) });
    // Der gemeldete Fehler in einem Satz: Ein einziger Finger bewegt sich, und die Karte dreht, zoomt oder neigt.
    if (type.endsWith('start') && ['rotate', 'zoom', 'pitch'].includes(kind) && /^touch/.test(e.originalEvent?.type ?? '')) { const n = counted; /* was die Karte zuletzt zählte; am Ereignis selbst ist das nach der Zustellung nicht mehr ablesbar */ if (n >= 2 && ledger.movingSince(now() - LIMITS.singleMs) === 1) contradict('gesture.two_finger_with_one', { label: kind, live: ledger.livePointers, n }); }
  };
  const onLife = (e) => { note({ blur: 'blur', focus: 'focus', pagehide: 'pagehide', pageshow: 'pageshow', resize: 'resize' }[e.type] ?? (document.hidden ? 'hidden' : 'visible'), { live: ledger.live }); tell(); };
  const listen = (target, names, fn, options = { passive: true, capture: true }) => { for (const n of names) { target.addEventListener(n, fn, options); off.push(() => target.removeEventListener(n, fn, options)); } };

  const probe = {
    get recording() { return off.length > 0; },
    start() {
      if (off.length) return probe; reset();
      // Am Kartenfeld selbst: Außerhalb des Shadow DOM nennt der Browser für Finger nur noch den Wirt als Ziel.
      listen(box, POINTER, onPointer); listen(box, TOUCH, onTouch); listen(box, ['gotpointercapture', 'lostpointercapture'], onCapture); listen(box, ['mousedown', 'mouseup', 'wheel', 'dblclick'], onMouse);
      listen(globalThis, ['blur', 'focus', 'pagehide', 'pageshow', 'resize'], onLife, { passive: true }); listen(document, ['visibilitychange'], onLife, { passive: true });
      for (const n of CAMERA) { map.on(n, onCamera); off.push(() => map.off(n, onCamera)); }
      endTimer = setTimeout(() => probe.stop(), limits.maxMinutes * 60000); note('start', { cam: camera(), h: active() }); onChange(); return probe;
    },
    /** Marke setzen; label aus PHASES. */
    mark(label) { if (!off.length) return; phases.push([at(), label]); if (phases.length > 12) phases.shift(); note('mark', { label, cam: camera(), h: active(), live: ledger.live }); onChange(); },
    /**
     * Ausdrücklicher Versuch der Person: die Gestenerkennung der Karte über ihre öffentlichen Schalter neu beginnen.
     * Zeigt, ob der Zustand in der Karte hängt (danach gut) oder ob der Browser weiter falsche Finger meldet (danach wieder schlecht).
     */
    recover() {
      const before = active(), done = []; for (const n of HANDLERS) if (map[n]?.isEnabled?.()) { map[n].disable(); map[n].enable(); done.push(n); }
      recoveries++; note('recovery', { label: 'handlers', h: before, ok: active().length === 0, live: ledger.live, c: done.length }); onChange();
    },
    stop() { if (!off.length) return probe; note('stop', { cam: camera(), h: active(), live: ledger.live }); duration = at(); for (const f of off.splice(0)) f(); clearTimeout(stuckTimer); clearTimeout(endTimer); clearTimeout(quiet); quiet = 0; onChange(); return probe; },
    reset() { const run = off.length > 0; reset(); if (run) note('start', { cam: camera(), h: active() }); onChange(); },
    /** Alles freigeben, auch die Aufzeichnung. */
    dispose() { probe.stop(); ring.clear(); },
    state() { return id ? { recording: off.length > 0, events: ring.size, dropped: ring.dropped, thinned, durationMs: off.length ? at() : duration, contradictions: { ...contradictions }, ghosts, recoveries, phases: phases.map((p) => [...p]) } : null; },
    report() {
      if (!id) return null; const perPhase = {}, events = ring.list(); let phase = 'before'; for (const [, type, data] of events) { if (type === 'mark') phase = data.label; if (type === 'contradiction') { const p = (perPhase[phase] ??= {}); p[data.code] = (p[data.code] ?? 0) + 1; } }
      const r = canvas.getBoundingClientRect(); // das Feld um die Zeichenfläche hat selbst keine Höhe
      return { schema: GESTURE_SCHEMA, id, startedAt, durationMs: off.length ? at() : duration, versions, simulated, device: { ...device, touchPoints: navigator.maxTouchPoints, pixelRatio: +(globalThis.devicePixelRatio ?? 1).toFixed(2), width: Math.round(r.width), height: Math.round(r.height) }, ring: { ...ring.facts(), kept: events.length, thinnedMoves: thinned, moveEveryMs: limits.moveEveryMs }, summary: { contradictions, contradictionsByPhase: perPhase, maxReported, maxObserved: maxLive, maxGhosts: ghosts, recoveries, gestures: count, phases: phases.map(([t, l]) => [t, l]) }, events };
    },
  };
  return probe;
}
