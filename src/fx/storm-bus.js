// Verbindet Blitzeffekt und Wolken derselben Karte: Der Blitz meldet, wo er gerade leuchtet.
const flashes = new WeakMap();
export const setFlash = (map, flash) => flashes.set(map, flash);
export const getFlash = (map) => flashes.get(map) ?? null;
