// Gemeinsame Zeitachse: Zeitpunkte, Wiedergabe und ehrliche Zuordnung je Layer. Speichert keine Wetterdaten dauerhaft.
export function frameAt(series, time, maxAgeMs) {
  // series: [{ time, data, kind: 'observation'|'forecast', runTime? }] – nimmt den letzten Stand <= time.
  const t = new Date(time).getTime();
  let hit = null;
  for (const f of series) {
    const ft = new Date(f.time).getTime();
    if (ft <= t && (!hit || ft > new Date(hit.time).getTime())) hit = f;
  }
  if (!hit) return null;
  const age = t - new Date(hit.time).getTime();
  return age <= maxAgeMs ? { ...hit, ageMs: age } : null; // Lücke: nichts erfinden
}

export function createTimeline({ times, now, intervalMs = 800, schedule = (fn, ms) => setInterval(fn, ms), cancel = (h) => clearInterval(h) }) {
  if (!times?.length) throw new Error('Zeitachse ohne Zeitpunkte');
  const list = times.map((t) => new Date(t).getTime()).sort((a, b) => a - b);
  const nowMs = new Date(now ?? list[list.length - 1]).getTime();
  const liveIndex = Math.max(0, list.findLastIndex((t) => t <= nowMs));
  let index = liveIndex, handle = null, speed = 1, direction = 1;
  const listeners = new Set();
  const state = () => ({
    index, count: list.length, time: new Date(list[index]).toISOString(), playing: handle !== null, speed, direction,
    phase: index === liveIndex ? 'live' : list[index] > nowMs ? 'forecast' : 'history',
  });
  const emit = () => { for (const fn of listeners) fn(state()); };
  const api = {
    state,
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    seek(i) { index = Math.min(list.length - 1, Math.max(0, Math.round(i))); emit(); },
    step(d) { api.seek(index + d); },
    /** Springt zum letzten Zeitpunkt, der nicht nach t liegt. */
    seekTime(t) { api.seek(Math.max(0, list.findLastIndex((x) => x <= new Date(t).getTime()))); },
    live() { api.pause(); api.seek(liveIndex); },
    play() { if (handle === null) { handle = schedule(() => { index = (index + direction + list.length) % list.length; emit(); }, intervalMs / speed); emit(); } },
    pause() { if (handle !== null) { cancel(handle); handle = null; emit(); } },
    setSpeed(s) { speed = Math.min(8, Math.max(0.25, s)); if (handle !== null) { api.pause(); api.play(); } else emit(); },
    /** 1 = vorwärts, −1 = rückwärts. */
    setDirection(d) { direction = d < 0 ? -1 : 1; emit(); },
    destroy() { api.pause(); listeners.clear(); },
  };
  return api;
}
