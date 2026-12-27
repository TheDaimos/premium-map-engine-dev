// Atmosphärische Blitze: organische Folge von Lichtimpulsen in gelieferten Gewitterwolken.
// REINE ILLUSTRATION. Hier entstehen keine Ereignisse: nichts verlässt diese Datei in Richtung Zählung, Cluster, Gefahr oder Historie.
import { rng } from './cloud-volume.js';
import { flashIntensity, FLASH_LENGTH } from './flash-queue.js';
import { lngLatOf } from './gl.js';
import { bodyPoint, depthAt } from '../lightning/strike-effects.js';
import { levelOfBody } from '../lightning/storm-activity.js';

export const AIR_PAUSE = 0.45;                  // Mindestruhe zwischen zwei Impulsen: weit unter drei Blitzen je Sekunde
const EASE_S = 12;                              // Aktivitätswechsel wirken über Sekunden, nicht schlagartig
const TABLE = [[0.25, 1, 0, 0], [0.5, 0.55, 0.45, 0], [0.75, 0.32, 0.42, 0.26], [1, 0.22, 0.42, 0.36]]; // Stufe, diffus, in der Wolke, Wolke zu Wolke
const TINT = [0.66, 0.66, 1];

/** Mittlerer Abstand der Impulse in Sekunden. */
export const meanGap = (level) => 1.5 + 17 * (1 - level) ** 1.7;
export function shares(level) {
  if (level <= TABLE[0][0]) return TABLE[0].slice(1);
  const i = Math.min(TABLE.length - 1, TABLE.findIndex((r) => r[0] >= level)), a = TABLE[i - 1], b = TABLE[i], t = (level - a[0]) / (b[0] - a[0]);
  return [1, 2, 3].map((k) => a[k] + (b[k] - a[k]) * t);
}

/** Helligkeit eines Impulses: verschieden lang, manchmal mit sanftem Nachleuchten; nie ein Flackern. */
export function airIntensity(age, { stretch = 1, echo = 0, soft = false } = {}) {
  const one = flashIntensity(age / stretch, soft);
  return Math.max(one, echo > 0 ? echo * flashIntensity((age - 0.26) / (stretch * 1.15), true) : 0);
}
export const airLength = ({ stretch = 1, echo = 0 }) => FLASH_LENGTH * stretch * (echo > 0 ? 1.15 : 1) + (echo > 0 ? 0.26 : 0);

export function createAtmosphere({ seed = 1 } = {}) {
  let rand = rng(seed), count = 0, current = null, start = 0, last = 0, wish = null, level = null, asked = 0;
  const draw = () => { wish = 0.25 - Math.log(1 - rand() * 0.95) * 0.75; if (rand() < 0.22 * (level ?? 0)) wish *= 0.25; }; // unregelmäßig, mal in kurzer Folge

  function strikeIn(bodies, activity, power, facing) {
    const own = bodies.map((b) => ({ b, l: levelOfBody(b, activity) })).filter((x) => x.l > 0);
    if (!own.length) return null;
    const weight = (x) => 1 / meanGap(x.l); // jede Zelle blitzt so oft, wie es ihrer eigenen Stufe entspricht
    let pick = rand() * own.reduce((n, x) => n + weight(x), 0), at = own.find((x) => (pick -= weight(x)) <= 0) ?? own.at(-1);
    const here = at.l * Math.min(1, level / Math.max(...own.map((x) => x.l)));
    const near = own.filter((x) => x !== at && x.l >= 0.5 && Math.hypot(x.b.c.x - at.b.c.x, x.b.c.y - at.b.c.y) < 1.35 * (x.b.radius + at.b.radius));
    let [soft, inside, across] = shares(here); if (!near.length) { inside += across; across = 0; }
    const r = rand() * (soft + inside + across), type = r < soft ? 'unknown' : r < soft + inside ? 'ic' : 'cc', b = at.b;
    // Den Ort wählt die Gestaltung: meist auf der zugewandten Seite und nah unter der Oberfläche, sonst schluckte die Wolke das Licht.
    let p = [0, 0, b.lo[2] + (b.hi[2] - b.lo[2]) * 0.34];
    const side = Math.atan2(-facing[0] * b.axis[1] + facing[1] * b.axis[0], facing[0] * b.axis[0] + facing[1] * b.axis[1]) + (rand() - 0.5) * 2.6;
    const deep = 0.05 + 0.05 * rand(); // genau eine Ziehung: Sonst hinge die ganze weitere Folge von der Blickrichtung ab
    for (let d = 0.95; d > 0; d -= 0.04) { const q = [Math.cos(side) * d, Math.sin(side) * d, p[2]]; if (depthAt(b, q) > deep) { p = q; break; } }
    const shape = { soft: type === 'unknown', stretch: 0.85 + 0.75 * rand(), echo: rand() < 0.3 ? 0.35 + 0.3 * rand() : 0 };
    return { id: `luft:${seed}:${count}`, air: true, type, lngLat: lngLatOf(bodyPoint(b, p)), ...(type === 'cc' ? { cloudIds: [b.id, near[Math.floor(rand() * near.length)].b.id] } : { cloudId: b.id }), color: TINT.map((v, i) => Math.min(1, v + (i < 2 ? 0.12 : 0) * (rand() - 0.5))), seed: Math.floor(rand() * 2 ** 31), shape, power: power * (0.48 + 0.42 * here + 0.2 * rand()) * (type === 'cc' ? 1.25 : 1) };
  }

  return {
    get count() { return count; }, get level() { return level ?? 0; }, get active() { return current; },
    /** Läuft gerade ein Impuls, bekommt er den Vorrang bis zu seinem Ende. */
    running(t) { if (current && t - start <= airLength(current.shape)) return { strike: current, age: t - start }; if (current) { last = start + airLength(current.shape); current = null; } return null; },
    /** free = Sekunden, bis ein geliefertes Ereignis dran ist; Ereignisse werden nie verdrängt. facing = Richtung zum Betrachter. rate < 1 dehnt die Abstände. */
    at(t, { bodies, activity, dynamic = true, rate = 1, power = 1, free = Infinity, facing = [0, 1] }) {
      const now = this.running(t);
      if (now) return { ...now, next: 0 };
      if (!activity.level || !bodies.length) { level = null; wish = null; return { strike: null, next: Infinity }; }
      const goal = dynamic ? activity.level : 0.5;
      level = level === null ? goal : level + (goal - level) * (1 - Math.exp(-Math.max(0, t - asked) / EASE_S)); asked = t;
      if (wish === null) { draw(); last = t; }
      const due = last + Math.max(AIR_PAUSE, (wish * meanGap(level)) / Math.max(0.2, rate));
      if (t < due) return { strike: null, next: Math.min(4, due - t) };
      if (free < 1.45) return { strike: null, next: free + FLASH_LENGTH };
      const made = strikeIn(bodies, dynamic ? activity : { ...activity, level: 0.5 }, power, facing);
      draw();
      if (!made) { last = t; return { strike: null, next: 4 }; }
      current = made; start = t; count++;
      return { strike: made, age: 0, next: 0 };
    },
    /** Fester Zeitpunkt für Prüfbilder und Filme: dieselbe Folge bei gleichem Startwert. busy = belegte Zeitfenster gelieferter Ereignisse. */
    frozen(t, how, busy = () => Infinity) {
      rand = rng(seed); count = 0; current = null; last = 0; wish = null; level = null; asked = 0;
      let hit = null;
      for (let s = 0, n = 0; s <= t + 1e-6 && n < 4000; n++) {
        const run = this.at(s, { ...how, free: busy(s) });
        if (run.strike) { hit = { strike: run.strike, age: t - s }; s += airLength(run.strike.shape) + 1e-3; } else s += Number.isFinite(run.next) ? Math.max(0.02, run.next) : Infinity;
      }
      return hit && hit.age <= airLength(hit.strike.shape) ? hit : null;
    },
    skip(t) { if (current) current = null; last = t; },
  };
}
