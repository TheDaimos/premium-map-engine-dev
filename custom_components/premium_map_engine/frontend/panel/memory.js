// Erinnerungsschatz (0.11.8): die letzten zehn Stände eines Profils, aus dem Verlauf der Verwaltung gelesen.
// Wunsch Christian (30.12.2026): spontan zurück, hin und her schalten, um eine Änderung nachzuvollziehen,
// und bei einem Fehler sehen, seit wann welcher Stand aktiv war. Jeder Stand ist eine unveränderliche Revision.
const SWITCH = new Set(['aktiviert', 'zurückgerollt', 'automatisch aktualisiert', 'zurückgeholt']);
export const MEMORY_SIZE = 10;

/** Zeiträume, in denen eine Revision aktiv war, neueste zuerst. history: Verlauf des Profils, neueste zuerst. */
export function memoryOf(history, active, limit = MEMORY_SIZE) {
  const switches = (history ?? []).filter((e) => SWITCH.has(e.action) && Number.isInteger(e.revision)).reverse(); // älteste zuerst
  const periods = [];
  const first = switches[0];
  if (first && Number.isInteger(first.previous) && first.previous !== first.revision) periods.push({ revision: first.previous, from: null, until: first.at });
  for (const e of switches) {
    const last = periods.at(-1);
    if (last && last.until === null) {
      if (last.revision === e.revision) continue;
      last.until = e.at;
    }
    periods.push({ revision: e.revision, from: e.at, until: null, how: e.action });
  }
  if (!periods.length || periods.at(-1).revision !== active) {
    const last = periods.at(-1);
    if (last && last.until === null) last.until = last.from; // Verlauf unvollständig: offenen Zeitraum schließen
    periods.push({ revision: active, from: null, until: null });
  }
  const oldest = periods[0], born = (history ?? []).findLast?.((e) => e.action === 'mitgeliefert' && e.revision === oldest.revision);
  if (oldest.from === null && born && (!oldest.until || born.at <= oldest.until)) oldest.from = born.at; // Anfang: mitgeliefert
  return periods.reverse().slice(0, limit).map((p, i) => ({ ...p, current: i === 0 }));
}

/** Zu welchem Stand „Rückgängig“ führt: der zuletzt davor aktive, der noch vorhanden ist. */
export function undoTarget(periods, available) {
  return periods.slice(1).find((p) => p.revision !== periods[0]?.revision && available.has(p.revision))?.revision ?? null;
}
