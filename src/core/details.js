// Einheitliche Detaildaten zu angetippten Objekten. Nur gelieferte Angaben, fehlende bleiben null.
import { LEVELS, PHENOMENA } from '../layers/warnings.js';
import { SECTION_BASES, SECTION_STATUS } from '../layers/hydrology.js';

const text = (v) => (v === undefined || v === null || v === '' ? null : String(v));
const number = (v) => (Number.isFinite(v) ? v : null);
const common = (p) => ({ id: text(p.id), title: text(p.headline ?? p.name), source: text(p.source), url: text(p.url) });

const DESCRIBE = {
  warning: (p) => ({ ...common(p), phenomenon: p.phenomenon, phenomenonLabel: PHENOMENA[p.phenomenon] ?? null, level: number(p.level), levelLabel: LEVELS[p.level]?.label ?? null, status: p.status, onset: text(p.onset), expires: text(p.expires), issued: text(p.issued), area: text(p.area), description: text(p.description), instruction: text(p.instruction) }),
  section: (p) => ({ ...common(p), water: p.water ?? null, status: p.status, statusLabel: SECTION_STATUS[p.status]?.label ?? null, basis: p.basis, basisLabel: SECTION_BASES[p.basis] ?? null, onset: text(p.onset), expires: text(p.expires) }),
  gauge: (p) => ({
    ...common(p), water: text(p.water), level: p.known ? number(p.level) : null, unit: text(p.unit), datum: text(p.datum), measuredAt: text(p.time),
    trend: text(p.trend), forecast: number(p.forecast), forecastAt: text(p.forecastAt), classification: text(p.classification), sourceHealth: text(p.sourceHealth), stale: p.stale === true || p.stale === 1,
  }),
  point: (p) => ({ ...common(p), condition: p.condition ?? null, conditionLabel: p.label ?? null, forecast: p.forecast === 1, measuredAt: text(p.time) }),
  wind: (p) => ({ ...common(p), fromDeg: number(p.fromDeg), speedKmh: number(p.speedKmh), gustKmh: number(p.gustKmh) }),
  front: (p) => ({ ...common(p), title: text(p.label), frontType: text(p.type), side: text(p.side), note: text(p.note) }),
  'pressure-center': (p) => ({ ...common(p), title: text(p.label), hPa: number(p.hPa), derived: p.derived === true || p.derived === 1, note: text(p.note) }),
  'track-point': (p) => ({ ...common(p), title: text(p.label), time: text(p.time), forecast: p.forecast === true || p.forecast === 1 }),
  strike: (p) => ({ id: text(p.id), title: null, source: text(p.source), ageMinutes: number(p.age), danger: p.danger === 1 }),
  cluster: (p) => ({ id: text(p.id), title: null, source: null, count: number(p.count), fresh: number(p.fresh), state: p.state, distanceKm: number(p.distance) }),
};
const kindOf = (p) => (p.kind === 'river' || p.kind === 'coast' ? 'section' : p.kind);

export function describe(properties = {}) {
  const kind = kindOf(properties);
  return DESCRIBE[kind] ? { kind, ...DESCRIBE[kind](properties) } : { kind: kind ?? 'unknown', ...common(properties) };
}
