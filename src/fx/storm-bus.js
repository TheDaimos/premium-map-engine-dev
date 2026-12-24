// Verbindet Blitzeffekt und Wolken derselben Karte: Der Blitz meldet, wo er gerade leuchtet,
// die Wolken geben ihr Bild frei, damit der Blitzkanal hinter ihnen zurücktritt.
const flashes = new WeakMap(), covers = new WeakMap();
export const setFlash = (map, flash) => flashes.set(map, flash);
export const getFlash = (map) => flashes.get(map) ?? null;
export const setCover = (map, texture) => covers.set(map, texture);
export const getCover = (map) => covers.get(map) ?? null;
