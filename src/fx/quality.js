// Automatische Qualität nach gemessener Renderzeit – nicht nach Kernzahl, Bildschirmgröße oder Gerätename.
export const AUTO_LEVELS = Object.freeze(['eco', 'low', 'medium', 'high']);

/**
 * Regler mit Hysterese: schnell herunter, langsam hinauf. Eine Stufe, die zu langsam war,
 * wird erst nach wachsender Sperrzeit erneut versucht (kein Hin- und Herspringen).
 */
export function createGovernor({ start = 'medium', budgetMs = 10, levels = AUTO_LEVELS } = {}) {
  let index = levels.indexOf(start), samples = [], blockedUntil = 0, block = 20000, changes = 0;
  return {
    get level() { return levels[index]; },
    get changes() { return changes; },
    get average() { return samples.length ? samples.reduce((a, b) => a + b, 0) / samples.length : null; },
    /** Eine Messung in Millisekunden; liefert true, wenn sich die Stufe ändert. */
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

/** Misst die GPU-Zeit eines Abschnitts: per Zeitabfrage, sonst über einen Fence (Zeit bis zur Fertigstellung). */
export function createGpuTimer(gl) {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  let open = null, timer = 0, closed = false;
  const wait = (ready, value, done) => {
    const check = () => { timer = 0; if (closed || gl.isContextLost()) { open = null; return; } if (ready()) { const v = value(); open = null; if (v !== null) done(v); } else timer = setTimeout(check, 4); };
    timer = setTimeout(check, 1);
  };
  return {
    source: ext ? 'GPU-Zeitabfrage' : 'Fence (inkl. Wartezeit)',
    measure(draw, done) {
      if (open || closed) return draw();
      open = true;
      if (ext) {
        const q = gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT, q); draw(); gl.endQuery(ext.TIME_ELAPSED_EXT);
        wait(() => gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE), () => { const ns = gl.getQueryParameter(q, gl.QUERY_RESULT), bad = gl.getParameter(ext.GPU_DISJOINT_EXT); gl.deleteQuery(q); return bad ? null : ns / 1e6; }, done);
      } else {
        const t = performance.now(); draw();
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
        wait(() => gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.SIGNALED, () => { gl.deleteSync(sync); return performance.now() - t; }, done);
      }
    },
    close() { closed = true; clearTimeout(timer); },
  };
}
