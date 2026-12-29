import { whenDone } from './gl.js';
// Automatische Qualität nach gemessener Renderzeit, nicht nach Gerätedaten.
export const AUTO_LEVELS = Object.freeze(['eco', 'low', 'medium', 'high']);

/** Schnell herunter, langsam hinauf; zu langsame Stufen bleiben für wachsende Zeit gesperrt. */
export function createGovernor({ start = 'medium', budgetMs = 10, levels = AUTO_LEVELS } = {}) {
  let index = levels.indexOf(start), samples = [], blockedUntil = 0, block = 20000, changes = 0;
  return {
    /** Zeitbudget an die Messart anpassen: Ohne GPU-Zeitabfrage steckt Wartezeit in jeder Messung. */
    budget(ms) { budgetMs = ms; },
    get level() { return levels[index]; },
    get changes() { return changes; },
    get average() { return samples.length ? samples.reduce((a, b) => a + b, 0) / samples.length : null; },
    sample(ms, now) {
      if (!Number.isFinite(ms) || ms < 0) return false;
      samples.push(Math.min(ms, 400));
      if (samples.length > 24) samples.shift();
      const recent = samples.slice(-5).sort((a, b) => a - b), median = recent[recent.length >> 1];
      if (index > 0 && ((samples.length >= 5 && median > budgetMs) || (samples.length >= 2 && Math.min(...samples.slice(-2)) > budgetMs * 4))) {
        index--; samples = []; changes++;
        blockedUntil = now + block; block = Math.min(300000, block * 2);
        return true;
      }
      if (index < levels.length - 1 && samples.length >= 24 && now >= blockedUntil && samples.every((s) => s < budgetMs * 0.35)) {
        index++; samples = []; changes++;
        return true;
      }
      return false;
    },
  };
}

const meters = new WeakMap();
/** Kosten und Abstand der letzten 60 Kartenbilder. Fordert selbst keine an. */
export function frameMeter(map) {
  if (meters.has(map)) return meters.get(map);
  const cost = [], gaps = [], put = (list, v) => { list.push(v); if (list.length > 60) list.shift(); };
  const pick = (list, q) => (list.length ? [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * q))] : null);
  let begin = 0, last = 0, waiting = false, frames = 0;
  const gl = () => map.painter?.context?.gl;
  map.on('render', () => {
    const now = performance.now(), g = gl(), from = begin || now; begin = 0; frames++;
    if (last && now - last < 250) put(gaps, now - last); last = now;
    if (waiting || !g?.fenceSync || g.isContextLost()) return;
    waiting = true; whenDone(g, (ok) => { waiting = false; if (ok) put(cost, performance.now() - from); });
  });
  const meter = {
    begin() { begin = performance.now(); },
    get cost() { return pick(cost, 0.5); },
    stats: () => { const gap = pick(gaps, 0.5); return { frames, frameMs: pick(cost, 0.5), frameMsP95: pick(cost, 0.95), intervalMs: gap, intervalMsP95: pick(gaps, 0.95), fps: gap ? 1000 / gap : null, samples: cost.length }; },
    reset() { cost.length = gaps.length = 0; last = 0; },
  };
  meters.set(map, meter);
  return meter;
}

const governors = new WeakMap();
/** Ein Regler je Karte: Die gefundene Stufe übersteht Stilwechsel und Wiederherstellung. */
export const governorOf = (map) => { if (!governors.has(map)) governors.set(map, createGovernor()); return governors.get(map); };
const still = new WeakMap();
/** Regler für das ruhende Wolkenbild: Es wird einmal verfeinert und steht dann, daher zählt Schärfe mehr als Zeit. Nach unten erst, wenn ein Durchgang wirklich zu lange dauert. */
export const stillGovernorOf = (map) => { if (!still.has(map)) still.set(map, createGovernor({ start: 'high', budgetMs: STILL_MS })); return still.get(map); };
export const STILL_MS = 60, MOVE_MS = 10, MOVE_FENCE_MS = 24;

export function createGpuTimer(gl) {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  let open = false, closed = false;
  return {
    source: ext ? 'GPU-Zeitabfrage' : 'Fence (inkl. Wartezeit)',
    measure(draw, done) {
      if (open || closed) return draw();
      open = true;
      const t = performance.now(), q = ext && gl.createQuery(), finish = (ms) => { open = false; if (ms !== null && !closed) done(ms); };
      if (q) gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
      draw();
      if (q) gl.endQuery(ext.TIME_ELAPSED_EXT);
      const read = () => {
        if (gl.isContextLost()) return finish(null);
        if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) return void setTimeout(read, 4);
        const ns = gl.getQueryParameter(q, gl.QUERY_RESULT), bad = gl.getParameter(ext.GPU_DISJOINT_EXT); gl.deleteQuery(q); finish(bad ? null : ns / 1e6);
      };
      whenDone(gl, (ok) => (ok && q ? read() : finish(ok ? performance.now() - t : null)));
    },
    close() { closed = true; },
  };
}
