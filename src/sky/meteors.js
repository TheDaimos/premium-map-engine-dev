// Sternschnuppen. GESTALTUNG: Zeitpunkt und Bahn sind erfunden, nichts wird gezählt. Echt sind Tage und Ausstrahlungspunkte der großen Ströme.
const RAD = Math.PI / 180;
// Höhepunkt (Monat, Tag), Halbwertsbreite in Tagen, Ausstrahlungspunkt, Meteore je Stunde
export const SHOWERS = Object.freeze([['Quadrantiden', 1, 3.5, 0.7, 230, 49, 110], ['Lyriden', 4, 22.5, 1.5, 271, 34, 18], ['Eta-Aquariiden', 5, 6, 4, 338, -1, 50], ['Perseiden', 8, 12.9, 3, 48, 58, 100], ['Orioniden', 10, 21.5, 3, 95, 16, 20], ['Leoniden', 11, 17.5, 1.5, 152, 22, 15], ['Geminiden', 12, 14.3, 1.7, 112, 33, 150], ['Ursiden', 12, 22.5, 1, 217, 76, 10]].map(([name, month, day, width, ra, dec, rate]) => Object.freeze({ name, month, day, width, ra, dec, rate })));

/** Stärkster Strom der Nacht mit { name, ra, dec, rate } oder null */
export function showerAt(time) {
  const t = new Date(time), y = t.getUTCFullYear(); let best = null;
  for (const s of SHOWERS) for (const year of [y - 1, y, y + 1]) {
    const d = (t.getTime() - Date.UTC(year, s.month - 1, 1) - (s.day - 1) * 864e5) / 864e5, rate = s.rate * Math.exp(-((d / s.width) ** 2));
    if (rate > 4 && rate > (best?.rate ?? 0)) best = { ...s, rate };
  }
  return best;
}
/** Mittlerer Abstand im Bild in Sekunden: ohne Strom eine knappe Minute, am Höhepunkt der großen Ströme wenige Sekunden. */
export const meteorGap = (rate) => Math.max(5, 50 / (1 + Math.max(0, rate) / 14));

/** step(now, { rate, radiant: [Höhe, Richtung] im Bild | null, bearing, half }) → null oder { head, tail, power, glow } als Richtungen */
export function createMeteors(random = Math.random) {
  let next = null, own = null, shown = 0;
  const dir = (alt, az) => [Math.sin(az * RAD) * Math.cos(alt * RAD), -Math.cos(az * RAD) * Math.cos(alt * RAD), Math.sin(alt * RAD)];
  return {
    get shown() { return shown; }, get running() { return !!own; },
    /** Sekunden bis zur nächsten */
    wait: (now) => (next === null ? Infinity : Math.max(0, next - now)),
    reset() { next = own = null; },
    step(now, { rate = 0, radiant = null, bearing = 0, half = 11 }) {
      const plan = (first) => { next = now + meteorGap(rate) * (first ? 0.15 + 0.5 * random() : 0.25 + 1.5 * random()); };
      if (next === null || now - next > 5) plan(true);
      if (!own && now >= next) {
        const alt = 5 + 5.5 * random(), az = bearing + (random() * 2 - 1) * half * 0.85, stream = radiant && random() < rate / (rate + 8); let x = random() * 2 - 1, y = -0.35 - 0.8 * random();
        if (stream) { x = ((az - radiant[1] + 540) % 360) - 180; y = alt - radiant[0]; }
        const n = Math.hypot(x, y) || 1, big = random() < 0.12;
        own = { from: now, last: 0.45 + 0.55 * random() + (big ? 0.5 : 0), alt, az, x: x / n, y: y / n, long: 3.2 + 3.4 * random() + (big ? 2 : 0), power: big ? 1.7 : 0.8 + 0.5 * random(), glow: big }; shown++;
      }
      if (!own) return null;
      const t = (now - own.from) / own.last; if (t >= 1) { own = null; plan(false); return null; }
      const at = (s) => dir(Math.max(0.05, own.alt + own.y * own.long * s), own.az + (own.x * own.long * s) / Math.cos(own.alt * RAD));
      return { head: at(t), tail: at(Math.max(0, t - 0.6)), power: own.power * Math.sin(Math.PI * Math.min(1, t * 1.08 + 0.02)) ** 0.7 || 0, glow: own.glow };
    },
  };
}
