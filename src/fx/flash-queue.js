// Reihenfolge der Lichteffekte: jeder Blitz leuchtet höchstens einmal, höchstens ein Impuls je 2,4 s.
export const FLASH_PERIOD = 2.4;
export const FLASH_LENGTH = 0.62;
const LIMIT = 6, MEMORY = 20000;
const ease = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** Helligkeit eines Impulses: einmal an- und abschwellen, kein Flackern. soft = Wetterleuchten. */
export function flashIntensity(s, soft = false) {
  if (!(s >= 0) || s > FLASH_LENGTH) return 0;
  const up = ease((s + 0.02) / (soft ? 0.14 : 0.055)), down = Math.exp(-Math.max(0, s - (soft ? 0.16 : 0.12)) / (soft ? 0.16 : 0.11)), tail = 1 - ease((s - 0.42) / (FLASH_LENGTH - 0.42));
  return up * down * tail * (soft ? 0.72 : 1);
}

export function createFlashQueue({ loop = false, memory = new Set() } = {}) {
  let list = [], queue = [], current = null, also = [], start = -Infinity, cursor = 0;
  return {
    setLoop(v) { loop = v; },
    sync(strikes) {
      list = strikes;
      const ids = new Set(strikes.flatMap((s) => (s.key ? [s.id, s.key] : [s.id])));
      queue = queue.filter((s) => ids.has(s.id));
      for (const s of strikes) {
        const known = memory.has(s.id) || (s.key !== undefined && memory.has(s.key)); // key = Ort und Zeit: dasselbe Ereignis aus zwei Quellen
        memory.add(s.id); if (s.key !== undefined) memory.add(s.key);
        if (!known) queue.push(s);
      }
      queue = queue.slice(0, LIMIT);
      // Gezeigte IDs behalten: Eine Lieferlücke darf denselben Blitz nicht erneut auslösen.
      for (const id of memory) { if (memory.size <= MEMORY) break; if (!ids.has(id)) memory.delete(id); }
      if (current && !ids.has(current.id)) current = null;
    },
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
    /** Versäumtes leuchtet nicht nachträglich auf, bleibt aber als gezeigt gemerkt. */
    skip() { queue = []; current = null; also = []; },
    get pending() { return loop ? list.length : queue.length; },
  };
}
