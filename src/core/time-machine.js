// Zeitmodell der Zeitreise. Intern UTC; getrennt nach Ereignis-/Gültigkeitszeit, Modelllauf und Empfang.
// Frame: { validTime, kind: 'observation'|'analysis'|'forecast', runTime?, receivedAt?, data }
// Beobachtungen, Analysen und Prognosen werden nie stillschweigend gemischt; Lücken bleiben Lücken.
const ms = (t) => { const v = new Date(t).getTime(); if (!Number.isFinite(v)) throw new TypeError(`Ungültige Zeit: ${t}`); return v; };
const KINDS = ['observation', 'analysis', 'forecast'];

export function createTimeMachine({ now = Date.now(), maxFrames = 240 } = {}) {
  const sources = new Map();
  let nowMs = ms(now), generation = 0;
  const get = (id) => { const s = sources.get(id); if (!s) throw new Error(`Unbekannte Zeitquelle: ${id}`); return s; };
  const known = (f, asOf) => f.received === null || f.received <= asOf;

  function add(id, frames) {
    const s = get(id);
    for (const raw of frames) {
      if (!KINDS.includes(raw.kind)) throw new TypeError(`Unbekannte Zeitart: ${raw.kind}`);
      if (raw.kind === 'forecast' && !raw.runTime) throw new TypeError('Prognose ohne Modelllauf');
      const f = { ...raw, valid: ms(raw.validTime), run: raw.runTime ? ms(raw.runTime) : null, received: raw.receivedAt ? ms(raw.receivedAt) : null };
      if (f.kind === 'forecast' && f.run > f.valid) throw new TypeError('Modelllauf liegt nach der Gültigkeit');
      const key = `${f.kind}|${f.valid}|${f.run}`, old = s.frames.get(key);
      if (!old || (f.received ?? 0) >= (old.received ?? 0)) s.frames.set(key, f); // spätere Lieferung derselben Zeit ersetzt die frühere
    }
    // Speichergrenze: das von „jetzt“ am weitesten entfernte Bild weicht zuerst.
    if (s.frames.size > maxFrames) for (const [key] of [...s.frames].sort((a, b) => Math.abs(b[1].valid - nowMs) - Math.abs(a[1].valid - nowMs)).slice(0, s.frames.size - maxFrames)) s.frames.delete(key);
    generation++;
  }
  const ordered = (s) => [...s.frames.values()].sort((a, b) => a.valid - b.valid);

  const api = {
    /** maxAgeMs: wie lange ein Bild für einen späteren Zeitpunkt noch gelten darf. */
    addSource(id, { frames = [], maxAgeMs = 10 * 60000 } = {}) { if (sources.has(id)) throw new Error(`Zeitquelle doppelt: ${id}`); sources.set(id, { frames: new Map(), maxAgeMs, run: null }); add(id, frames); },
    addFrames: add,
    removeSource(id) { sources.delete(id); generation++; },
    setNow(t) { nowMs = ms(t); generation++; },
    get now() { return new Date(nowMs).toISOString(); },
    get generation() { return generation; },
    runs(id) { return [...new Set(ordered(get(id)).filter((f) => f.run !== null).map((f) => f.run))].sort((a, b) => b - a).map((r) => new Date(r).toISOString()); },
    /** Ausdrückliche Wahl eines Modelllaufs; null = jüngster bekannter Lauf, der vor dem gezeigten Zeitpunkt beginnt. */
    selectRun(id, run) { const r = run === null ? null : ms(run); if (r !== null && !api.runs(id).includes(new Date(r).toISOString())) throw new Error(`Lauf nicht vorhanden: ${run}`); get(id).run = r; generation++; },
    selectedRun(id) { const r = get(id).run; return r === null ? null : new Date(r).toISOString(); },

    /**
     * Bild einer Quelle zu einem Zeitpunkt.
     * Vergangenheit: nur Beobachtung/Analyse, außer mode 'forecast' verlangt ausdrücklich die damalige Prognose.
     * Zukunft: nur Prognose. asOf = Kenntnisstand: später empfangene oder später gerechnete Daten bleiben verborgen.
     */
    at(id, time, { mode = 'auto', asOf = nowMs } = {}) {
      const s = get(id), t = ms(time), limit = ms(asOf), future = t > nowMs, wanted = mode === 'forecast' || (mode === 'auto' && future) ? ['forecast'] : ['observation', 'analysis'];
      let pool = ordered(s).filter((f) => wanted.includes(f.kind) && known(f, limit) && (f.run === null || f.run <= limit));
      let run = null;
      if (wanted[0] === 'forecast' && pool.length) { run = s.run ?? Math.max(...pool.filter((f) => f.run <= t).map((f) => f.run), -Infinity); pool = pool.filter((f) => f.run === run); }
      const hit = pool.filter((f) => f.valid <= t).at(-1);
      if (!hit) return { frame: null, status: pool.length ? 'before-start' : 'missing', ageMs: null, run: Number.isFinite(run) && run !== null ? new Date(run).toISOString() : null };
      const ageMs = t - hit.valid;
      if (ageMs > s.maxAgeMs) return { frame: null, status: pool.some((f) => f.valid > t) ? 'gap' : 'ended', ageMs, lastValid: new Date(hit.valid).toISOString(), run: Number.isFinite(run) && run !== null ? new Date(run).toISOString() : null };
      return { frame: hit, status: 'ok', ageMs, kind: hit.kind, validTime: new Date(hit.valid).toISOString(), run: hit.run === null ? null : new Date(hit.run).toISOString() };
    },
    /** Lücken der Beobachtungsreihe zwischen erstem und letztem Bild. */
    gaps(id) {
      const s = get(id), f = ordered(s).filter((x) => x.kind !== 'forecast'), out = [];
      for (let i = 1; i < f.length; i++) if (f[i].valid - f[i - 1].valid > s.maxAgeMs + 60000) out.push({ from: new Date(f[i - 1].valid + s.maxAgeMs).toISOString(), to: new Date(f[i].valid).toISOString() });
      return out;
    },
    extent() { const all = [...sources.values()].flatMap((s) => ordered(s).map((f) => f.valid)); return all.length ? [new Date(Math.min(...all)).toISOString(), new Date(Math.max(...all)).toISOString()] : null; },
    stats: () => ({ sources: sources.size, frames: [...sources.values()].reduce((n, s) => n + s.frames.size, 0), generation }),
    clear() { sources.clear(); generation++; },
  };
  return api;
}

/**
 * Lädt Bilder über eine Funktion der Anwendung. Nur die jüngste Anfrage darf liefern: ältere werden abgebrochen,
 * verspätete Antworten verworfen. Begrenzter Vorrat, zuletzt benutzte bleiben.
 */
export function createFrameLoader(load, { limit = 24 } = {}) {
  const cache = new Map(); let serial = 0, active = null;
  return {
    async request(key) {
      const n = ++serial; active?.abort(); active = null;
      if (cache.has(key)) { const v = cache.get(key); cache.delete(key); cache.set(key, v); return { current: true, value: v }; }
      const control = active = new AbortController();
      try {
        const value = await load(key, control.signal);
        if (n !== serial || control.signal.aborted) return { current: false, value: null };
        cache.set(key, value); while (cache.size > limit) cache.delete(cache.keys().next().value);
        return { current: true, value };
      } catch (error) {
        if (n !== serial || error?.name === 'AbortError') return { current: false, value: null };
        throw error;
      }
    },
    cancel() { serial++; active?.abort(); active = null; },
    get size() { return cache.size; },
    clear() { this.cancel(); cache.clear(); },
  };
}

/** Anzeige in der Zeitzone des Nutzers; die Kurzbezeichnung macht die doppelte Stunde der Zeitumstellung eindeutig. */
export function formatTime(time, { timeZone = 'UTC', locale = 'de-DE', date = false, zone = true } = {}) {
  return new Intl.DateTimeFormat(locale, { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23', ...(date ? { weekday: 'short', day: '2-digit', month: '2-digit' } : {}), ...(zone ? { timeZoneName: 'short' } : {}) }).format(new Date(time));
}
