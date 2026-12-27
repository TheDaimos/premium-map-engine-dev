// Celestial Engine: Sonne, Mond, Finsternisse, Planeten, Sterne, Milchstraße, Sternschnuppen. Eigenständiger Teil der PME ohne Zugriff auf Wetterdaten.
// Eingaben: Zeit, Ort, Lichtstil, Ansicht, Schalter und auf Wunsch Mondbilder der Anwendung. Kein Abruf, kein eigener Zeitgeber für den Himmelsstand.
import { skyBodies } from './bodies.js';
import { limitingMagnitude, starField } from './star-field.js';

export { moonAt, sunAt } from './ephemeris.js';
export { planetsAt } from './planets.js';
export { showerAt } from './meteors.js';

/** Herkunft jeder Angabe. Verbindlich: Berechnung und Illustration nie als Messung ausgeben. */
export const CELESTIAL_BASIS = Object.freeze({
  sun: 'berechnet', moon: 'berechnet', eclipse: 'berechnet', planets: 'berechnet', stars: 'berechnet', milkyWay: 'berechnet', showerDates: 'berechnet',
  heightInView: 'illustrativ', sizeInView: 'illustrativ', twinkle: 'illustrativ', haze: 'illustrativ', meteors: 'illustrativ', moonStyleBlood: 'illustrativ', styleWithoutTime: 'illustrativ',
});
export const CELESTIAL_MODES = Object.freeze({ auto: 'automatisch (aus in Gefahrenlage)', on: 'in jeder Ansicht', off: 'aus' });
/** In diesen Ansichten bleibt der Himmel bei „automatisch“ leer, damit nichts von Warnungen ablenkt. */
export const QUIET_VIEWS = Object.freeze(['hazard']);
export const CELESTIAL_DEFAULTS = Object.freeze({ celestial: 'auto', stars: 'figures', twinkle: true, moon: 'real' });

/** Prüft die Schalter einer Szene und gibt sie bereinigt zurück. */
export function celestialOptions(o) {
  const one = (key, list) => { if (!list.includes(o[key])) throw new RangeError(`${key}: ${list.join(', ')}`); return o[key]; };
  return { celestial: one('celestial', Object.keys(CELESTIAL_MODES)), stars: one('stars', ['off', 'stars', 'figures']), moon: one('moon', ['real', 'blood']), twinkle: !!o.twinkle };
}

/** read(): { profile, view, sun, moon, place, options } */
export function createCelestialEngine(read, { moonImages = null } = {}) {
  const none = (reason) => ({ active: false, reason, sun: null, moon: null, stars: null, moonImages, moonStyle: 'real' });
  /** Alles für ein Bild. reason: warum der Himmel leer ist ('off', 'view', 'covered') oder null. */
  function frame() {
    const { profile, view, sun, moon, place, options } = read();
    if (options.celestial === 'off') return none('off');
    if (options.celestial === 'auto' && QUIET_VIEWS.includes(view)) return none('view');
    if (profile === 'storm' || profile === 'overcast') return none('covered');
    const bodies = skyBodies(profile, sun, moon), limit = options.stars === 'off' || !place ? null : limitingMagnitude(profile, sun, bodies.moon);
    return { active: true, reason: null, ...bodies, stars: limit === null || limit <= -1 ? null : { ...place, limit, figures: options.stars === 'figures', twinkle: options.twinkle }, moonImages, moonStyle: options.moon };
  }
  return {
    frame,
    /** Auskunft für Anwendungen und Prüfungen */
    describe(meteors = 0) {
      const f = frame(), sky = f.stars ? starField(f.stars.time, f.stars.lngLat) : null, eclipse = (e) => (e ? { magnitude: e.magnitude, total: e.magnitude >= 1 } : null);
      const pick = (b) => b && { altitudeDeg: b.altitudeDeg, azimuthDeg: b.azimuthDeg, source: b.source, ...('illuminated' in b ? { illuminated: b.illuminated, eclipse: eclipse(b.eclipse) } : {}) };
      return {
        active: f.active, reason: f.reason, sun: pick(f.sun), moon: pick(f.moon), basis: CELESTIAL_BASIS,
        stars: sky && {
          limitingMagnitude: f.stars.limit, shower: sky.shower?.name ?? null, meteors,
          figures: sky.names.filter((n) => !n.planet).map(({ id, name, azimuthDeg, altitudeDeg }) => ({ id, name, azimuthDeg, altitudeDeg })),
          planets: sky.planets.map(({ name, altitudeDeg, azimuthDeg, mag }) => ({ name, altitudeDeg, azimuthDeg, magnitude: mag })),
        },
      };
    },
  };
}
