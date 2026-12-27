const flashes = new WeakMap(), bodies = new WeakMap();
export const setFlash = (map, flash) => flashes.set(map, flash);
export const getFlash = (map) => flashes.get(map) ?? null;
export const setBodies = (map, provide) => (provide ? bodies.set(map, provide) : bodies.delete(map));
const watchers = new WeakMap();
export const notifyBodies = (map) => { for (const fn of watchers.get(map) ?? []) fn(); };
export function onBodies(map, fn) { if (!watchers.has(map)) watchers.set(map, new Set()); watchers.get(map).add(fn); return () => watchers.get(map)?.delete(fn); }
export const getBodies = (map) => bodies.get(map)?.() ?? [];

// Bereits gezeigte Blitze je Ebene. Überdauert Stilwechsel und Neuaufbau, damit kein Ereignis ein zweites Mal leuchtet.
const memories = new WeakMap();
export function flashMemory(map, id) {
  if (!memories.has(map)) memories.set(map, new Map());
  const m = memories.get(map);
  if (!m.has(id)) m.set(id, new Set());
  return m.get(id);
}
