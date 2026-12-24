// Reihenfolge der Lichteffekte. Jeder gelieferte Blitz leuchtet höchstens einmal; Wiederholung nur auf
// ausdrücklichen Wunsch (Simulation, Vorschau). Höchstens zwei Impulse je 2,4 s.
export const FLASH_PERIOD = 2.4;
export const FLASH_LENGTH = 0.6;
const LIMIT = 6, MEMORY = 20000;

/** Helligkeit 0..1 im Verlauf eines Blitzes (Sekunden seit Beginn). */
export function flashIntensity(s) {
  if (s < 0 || s > FLASH_LENGTH) return 0;
  if (s < 0.08) return 1;
  if (s < 0.17) return 0.25;
  if (s < 0.26) return 0.85;
  return 0.85 * (1 - (s - 0.26) / 0.34) ** 2;
}

export function createFlashQueue({ loop = false, memory = new Set() } = {}) {
  let list = [], queue = [], current = null, start = -Infinity, cursor = 0;
  return {
    setLoop(v) { loop = v; },
    /** strikes: frische Blitze, neueste zuerst. */
    sync(strikes) {
      list = strikes;
      const ids = new Set(strikes.map((s) => s.id));
      queue = queue.filter((s) => ids.has(s.id));
      for (const s of strikes) if (!memory.has(s.id)) { memory.add(s.id); queue.push(s); }
      queue = queue.slice(0, LIMIT);
      // Zuletzt gezeigte IDs behalten: Eine Lieferlücke darf denselben Blitz nicht erneut auslösen. Das Gedächtnis bleibt begrenzt.
      for (const id of memory) { if (memory.size <= MEMORY) break; if (!ids.has(id)) memory.delete(id); }
      if (current && !ids.has(current.id)) current = null;
    },
    /** Startet bei Bedarf den nächsten Blitz. visible(strike) entscheidet, ob er im Bild liegt. */
    at(t, visible = () => true) {
      if (current && t - start <= FLASH_LENGTH) return { strike: current, intensity: flashIntensity(t - start), next: 0 };
      current = null;
      const wait = start + FLASH_PERIOD - t;
      if (wait > 0) return { strike: null, intensity: 0, next: wait };
      if (loop) {
        const shown = list.filter(visible).slice(0, 8);
        current = shown.length ? shown[cursor++ % shown.length] : null;
      } else {
        while (queue.length && !current) { const s = queue.shift(); if (visible(s)) current = s; }
      }
      if (!current) return { strike: null, intensity: 0, next: Infinity };
      start = t;
      return { strike: current, intensity: 1, next: 0 };
    },
    get pending() { return loop ? list.length : queue.length; },
  };
}
