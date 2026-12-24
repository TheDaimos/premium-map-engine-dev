// Verbindet Blitzeffekt und Wolken derselben Karte: Der Blitz meldet, wo er gerade leuchtet,
// die Wolken geben ihr Bild frei, damit der Blitzkanal hinter ihnen zurücktritt.
const flashes = new WeakMap(), covers = new WeakMap();
export const setFlash = (map, flash) => flashes.set(map, flash);
export const getFlash = (map) => flashes.get(map) ?? null;
export const setCover = (map, texture) => covers.set(map, texture);
export const getCover = (map) => covers.get(map) ?? null;

// Wolkenunterseiten derselben Karte: Ein Blitz über einem Wolkengebiet beginnt dort, sonst in fester Gestaltungshöhe.
const roofs = new WeakMap();
export const setRoofs = (map, list) => roofs.set(map, list);
/** Höhe (Kartenkoordinaten) der Wolke über einem Ort oder null. */
export function roofAt(map, x, y) {
  let best = null;
  for (const r of roofs.get(map) ?? []) if (Math.hypot(r.x - x, r.y - y) < r.radius * 0.95 && (best === null || r.top > best)) best = r.top;
  return best;
}
// Bereits gezeigte Blitze je Ebene. Überdauert Stilwechsel und Neuaufbau, damit kein Ereignis ein zweites Mal leuchtet.
const memories = new WeakMap();
export function flashMemory(map, id) {
  if (!memories.has(map)) memories.set(map, new Map());
  const m = memories.get(map);
  if (!m.has(id)) m.set(id, new Set());
  return m.get(id);
}
