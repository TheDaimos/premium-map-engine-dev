// Sternschnuppen. GESTALTUNG: Zeitpunkt und Bahn sind erfunden, nichts wird gezählt. Echt sind Tage und Ausstrahlungspunkte der großen Ströme.
const RAD = Math.PI / 180;
// Höhepunkt (Monat, Tag), Halbwertsbreite in Tagen, Ausstrahlungspunkt, Meteore je Stunde, Geschwindigkeit in km/s
export const SHOWERS = Object.freeze([['Quadrantiden', 1, 3.5, 0.7, 230, 49, 110, 41], ['Lyriden', 4, 22.5, 1.5, 271, 34, 18, 49], ['Eta-Aquariiden', 5, 6, 4, 338, -1, 50, 66], ['Perseiden', 8, 12.9, 3, 48, 58, 100, 59], ['Orioniden', 10, 21.5, 3, 95, 16, 20, 66], ['Leoniden', 11, 17.5, 1.5, 152, 22, 15, 71], ['Geminiden', 12, 14.3, 1.7, 112, 33, 150, 35], ['Ursiden', 12, 22.5, 1, 217, 76, 10, 33]].map(([name, month, day, width, ra, dec, rate, speed]) => Object.freeze({ name, month, day, width, ra, dec, rate, speed })));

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

/**
 * Ausprägungen: Anteil, Bahnlänge in Grad im Bild, Helligkeit, Breite in Bildpunkten, Anteil der Bahn als leuchtender Schweif, Nachleuchten der Spur in Sekunden.
 * Die meisten sind schwach und huschen vorbei; Feuerkugeln sind selten, flackern und lassen eine Spur stehen.
 */
export const KINDS = Object.freeze([
  { name: 'schwach', share: 0.50, long: [4, 8], power: [0.5, 0.85], width: 3.8, trail: 0.75, train: 0 },
  { name: 'normal', share: 0.31, long: [6, 11], power: [0.95, 1.3], width: 5.2, trail: 0.8, train: 0.25 },
  { name: 'hell', share: 0.15, long: [9, 15], power: [1.25, 1.6], width: 7.5, trail: 0.88, train: 1.1 },
  { name: 'Feuerkugel', share: 0.04, long: [12, 18], power: [1.9, 2.3], width: 12, trail: 0.95, train: 2.6 },
].map(Object.freeze));
const smooth = (t) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };

/** step(now, { rate, speed, radiant: [Höhe, Richtung] im Bild | null, bearing, half }) → null oder { kind, head, tail, start, power, train, width, heat } */
export function createMeteors(random = Math.random) {
  let next = null, own = null, shown = 0;
  const dir = (alt, az) => [Math.sin(az * RAD) * Math.cos(alt * RAD), -Math.cos(az * RAD) * Math.cos(alt * RAD), Math.sin(alt * RAD)], between = ([a, b]) => a + (b - a) * random();
  function launch(now, { rate, speed, radiant, bearing, half }) {
    let r = random(), kind = KINDS[0]; for (const k of KINDS) { kind = k; if ((r -= k.share) < 0) break; }
    const stream = radiant && random() < rate / (rate + 8), kms = stream ? speed : 14 + 56 * random(), long = between(kind.long);
    const az = bearing + (random() * 2 - 1) * half * 0.8, alt = 5 + 5 * random(); let x = random() * 2 - 1, y = -0.25 - 0.6 * random();
    if (stream) { x = ((az - radiant[1] + 540) % 360) - 180; y = alt - radiant[0]; }
    const n = Math.hypot(x, y) || 1; x /= n; y /= n;
    // Die Mitte der Bahn liegt im Bild; nach unten endet sie über dem Horizont.
    const back = Math.min(long * 0.45, y < 0 ? 99 : (alt - 1.2) / Math.max(1e-3, y)), on = Math.min(long - back, y < 0 ? (alt - 1.2) / -y : 99), whole = Math.max(2, back + on);
    own = { kind, from: now, last: Math.min(1.9, Math.max(0.16, (whole / 11) * (52 / kms) * (0.85 + 0.3 * random()))), alt: alt - y * back, az: az - (x * back) / Math.cos(alt * RAD), x: x / Math.cos(alt * RAD), y, whole, power: between(kind.power), heat: Math.min(1, Math.max(0, (kms - 18) / 48)), beat: random() * 6 };
    shown++;
  }
  return {
    get shown() { return shown; }, get running() { return !!own; },
    reset() { next = own = null; },
    step(now, { rate = 0, speed = 40, radiant = null, bearing = 0, half = 11 }) {
      const plan = (first) => { next = now + meteorGap(rate) * (first ? 0.15 + 0.5 * random() : 0.25 + 1.5 * random()); };
      if (next === null || now - next > 5) plan(true);
      if (!own && now >= next) launch(now, { rate, speed, radiant, bearing, half });
      if (!own) return null;
      const { kind } = own, age = now - own.from, t = age / own.last, after = (age - own.last) / Math.max(0.01, kind.train);
      if (t >= 1.12 && after >= 1) { own = null; plan(false); return null; }
      const at = (s) => dir(Math.max(0.05, own.alt + own.y * own.whole * s), own.az + own.x * own.whole * s), head = Math.min(1, t), flare = kind.train > 2 ? 1 + 0.35 * Math.sin(age * 23 + own.beat) * smooth(t * 2) : 1;
      // Kopf wird heller bis kurz vor dem Ende und verlischt dann rasch; die Spur steht noch nach.
      const power = own.power * (0.22 + 0.78 * smooth(t / 0.72)) * (1 - smooth((t - 0.9) / 0.22)) * flare;
      return { kind: kind.name, head: at(head), tail: at(Math.max(0, t - kind.trail)), start: at(0), power: Math.max(0, power), train: kind.train ? own.power * 0.30 * smooth(t * 1.5) * (1 - smooth(after)) : 0, width: kind.width, heat: own.heat, glow: kind.train > 2 ? 1 : 0 };
    },
  };
}
