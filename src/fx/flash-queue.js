// Reihenfolge der Lichteffekte. Jeder gelieferte Blitz leuchtet höchstens einmal; Wiederholung nur auf
// ausdrücklichen Wunsch (Simulation, Vorschau). Höchstens ein Impuls je 2,4 s – kein Stroboskop.
export const FLASH_PERIOD = 2.4;
export const FLASH_LENGTH = 0.62;
const LIMIT = 6, MEMORY = 20000;
const ease = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/**
 * Helligkeit 0..1 im Verlauf eines Impulses (Sekunden seit Beginn): ein einziges An- und Abschwellen ohne Flackern,
 * hell für rund 0,2 s, danach weiches Nachleuchten. soft = Wetterleuchten ohne Kanal, sanfter und dunkler.
 */
export function flashIntensity(s, soft = false) {
  if (!(s >= 0) || s > FLASH_LENGTH) return 0;
  const up = ease((s + 0.02) / (soft ? 0.14 : 0.055)), down = Math.exp(-Math.max(0, s - (soft ? 0.16 : 0.12)) / (soft ? 0.16 : 0.11)), tail = 1 - ease((s - 0.42) / (FLASH_LENGTH - 0.42));
  return up * down * tail * (soft ? 0.72 : 1);
}

export function createFlashQueue({ loop = false, memory = new Set() } = {}) {
  let list = [], queue = [], current = null, also = [], start = -Infinity, cursor = 0;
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
    /**
     * Startet bei Bedarf den nächsten Blitz. visible(strike) entscheidet, ob er eine Lichterscheinung im Bild hat.
     * also = bis zu zwei weitere wartende Blitze, die im selben Impuls schwach mitleuchten (nur optisch zusammengefasst).
     */
    at(t, visible = () => true) {
      if (current && t - start <= FLASH_LENGTH) return { strike: current, also, age: t - start, next: 0 };
      current = null; also = [];
      const wait = start + FLASH_PERIOD - t;
      if (wait > 0) return { strike: null, also, age: 0, next: wait };
      if (loop) {
        const shown = list.filter(visible).slice(0, 8);
        current = shown.length ? shown[cursor++ % shown.length] : null;
      } else {
        while (queue.length && !current) { const s = queue.shift(); if (visible(s)) current = s; }
        while (current && queue.length > 2 && also.length < 2) { const s = queue.shift(); if (visible(s)) also.push(s); }
      }
      if (!current) return { strike: null, also, age: 0, next: Infinity };
      start = t;
      return { strike: current, also, age: 0, next: 0 };
    },
    /** Verwirft Wartendes, z. B. nach einer Pause: Versäumte Blitze leuchten nicht nachträglich auf, bleiben aber als gezeigt gemerkt. */
    skip() { queue = []; current = null; also = []; },
    get pending() { return loop ? list.length : queue.length; },
  };
}
