// „Nebel des Krieges“ (NDK, 0.10.5): Grenze, ab der Details bei geneigter Karte nicht mehr gerechnet werden.
// Maß ist die Entfernung zur Kamera in Vielfachen der Entfernung zur Kartenmitte. Zwei Darstellungen:
//  'fog'   – Bodennebel deckt die Ferne zu, die Karte verschwindet im Dunst (Variante B, wählbar).
//  'clear' – Vorgabe (Variante D): Die Karte bleibt bis zum Horizont klar; Wetterdetails enden an der NDK-Grenze.
// Blitze, Warnflächen, Ortsnamen und die Karte selbst bleiben immer: Sie sind Sicherheits- oder Ortsinformation.
export const FAR = 2.4, FADE_FROM = 1.8, FAR_PITCH = 55; // Entscheidung Christian 30.12.2026: Variante D
const modes = new WeakMap();
export const farMode = (map) => modes.get(map) ?? 'clear';
export function setFarMode(map, mode) {
  if (!['fog', 'clear'].includes(mode)) throw new TypeError('far: „fog“ oder „clear“');
  if (modes.get(map) === mode) return;
  modes.set(map, mode); map.fire?.('pme:far');
}
/** 1 = voll sichtbar, 0 = jenseits der Grenze; weicher Übergang zwischen FADE_FROM und FAR. */
export const farFade = (ratio) => (ratio <= FADE_FROM ? 1 : ratio >= FAR ? 0 : (FAR - ratio) / (FAR - FADE_FROM));
const RAD = Math.PI / 180, km = (a, b) => { const x = (b[0] - a[0]) * RAD * Math.cos(((a[1] + b[1]) / 2) * RAD), y = (b[1] - a[1]) * RAD; return Math.hypot(x, y) * 6371; };
/** Messfunktion für einen Bildaufbau: Entfernungsverhältnis eines Orts (lon, lat) zur Kamera; ohne Neigung immer 1.
 *  Kameraort nur aus öffentlichen Werten (Zoom, Neigung, Richtung, Sichtwinkel, Höhe der Karte): MapLibre 6 gibt ihn nicht heraus. */
export function farMeter(map) {
  const pitch = map.getPitch?.() ?? 0, fov = map.getVerticalFieldOfView?.(), h = map.getCanvas?.()?.clientHeight;
  if (pitch <= FAR_PITCH || !Number.isFinite(fov) || !(h > 0)) return () => 1;
  const c = map.getCenter(), mpp = (40075016.686 * Math.cos(c.lat * RAD)) / (512 * 2 ** map.getZoom());
  const d0 = ((h / 2) / Math.tan((fov * RAD) / 2)) * mpp / 1000, up = d0 * Math.cos(pitch * RAD), back = d0 * Math.sin(pitch * RAD), b = (map.getBearing?.() ?? 0) * RAD;
  const deg = 6371 * RAD, cam = [c.lng - (back * Math.sin(b)) / (deg * Math.cos(c.lat * RAD)), c.lat - (back * Math.cos(b)) / deg];
  return (lon, lat) => Math.hypot(km(cam, [lon, lat]), up) / d0;
}
/** Bildkachel jenseits der Grenze? MapLibre lädt ferne Kacheln mit kleinerer Zoomstufe (LOD); zwei Stufen unter der Mitte = Ferne. */
export const tileIsFar = (map, z, tileSize = 256) => (map.getPitch?.() ?? 0) > FAR_PITCH && z <= Math.floor(map.getZoom() + Math.log2(512 / tileSize)) - 2;
