// Gewitteraktivität für atmosphärische Blitze. Die ANWENDUNG wertet aus und liefert; hier wird nur gelesen und in Darstellung übersetzt.
// Keine Gefahrenbewertung: Die Stufe steuert Häufigkeit und Helligkeit einer Illustration, sonst nichts.
import { mercator } from '../fx/gl.js';

export const ACTIVITY_LEVELS = Object.freeze({
  none: { label: 'Keine', value: 0 }, low: { label: 'Gering', value: 0.25 }, moderate: { label: 'Mäßig', value: 0.5 },
  high: { label: 'Hoch', value: 0.75 }, extreme: { label: 'Sehr hoch', value: 1 },
});
const VALID_MINUTES = 15, STORMY = new Set(['storm', 'showers', 'front']);
const clamp = (v) => Math.min(1, Math.max(0, v));

/** Stufe (Name oder 0…1); sonst Blitze je Minute oder je km² und Minute, logarithmisch auf die Darstellung verteilt. */
export function activityValue(o) {
  if (o === null || o === undefined) return null;
  if (typeof o === 'string') return Object.hasOwn(ACTIVITY_LEVELS, o) ? ACTIVITY_LEVELS[o].value : null;
  if (typeof o === 'number') return Number.isFinite(o) ? clamp(o) : null;
  if (o.level !== undefined) return activityValue(o.level);
  const spread = (v, full) => (Number.isFinite(v) && v >= 0 ? clamp(Math.log2(1 + (v / full) * 63) / 6) : null);
  const parts = [spread(o.strikesPerMinute, 60), spread(o.strikesPerKm2Minute, 0.05)].filter((v) => v !== null);
  return parts.length ? Math.max(...parts) : null;
}

/**
 * activity: { time, level | strikesPerMinute | strikesPerKm2Minute, validMinutes?, areas?: [{ cloudId | center + radiusKm, level | … }] }
 * Ohne Zeit, ohne Wert oder abgelaufen gibt es keine Aktivität – und damit keine Animation.
 */
export function readActivity(activity, { now = Date.now() } = {}) {
  const none = (reason) => ({ level: 0, areas: null, reason });
  if (!activity) return none('keine Aktivität geliefert');
  const time = new Date(activity.time ?? NaN).getTime(), age = (new Date(now).getTime() - time) / 60000;
  if (!Number.isFinite(age)) return none('Zeitpunkt der Aktivität fehlt');
  if (age < -2) return none('Aktivität liegt in der Zukunft');
  if (age > Math.min(60, activity.validMinutes ?? VALID_MINUTES)) return none('Aktivität ist abgelaufen');
  const areas = Array.isArray(activity.areas) ? activity.areas.map((a) => ({ ...(a.cloudId !== undefined ? { cloudId: String(a.cloudId) } : {}), ...(Array.isArray(a.center) && a.center.every(Number.isFinite) && a.radiusKm > 0 ? { center: a.center, radiusKm: a.radiusKm } : {}), level: activityValue(a) ?? 0 })).filter((a) => a.level > 0 && (a.cloudId !== undefined || a.center)) : null;
  const level = areas ? Math.max(0, ...areas.map((a) => a.level)) : activityValue(activity);
  if (level === null) return none('Aktivität ohne Wert');
  return level > 0 ? { level, areas, reason: null } : none('keine Gewitteraktivität');
}

/** Aktivität eines Wolkenkörpers. Mit Teilgebieten zählen nur diese; ein Gesamtwert gilt nur für Gewitter-, Schauer- und Frontwolken. */
export function levelOfBody(body, activity) {
  if (body.high || !activity.level) return 0;
  if (!activity.areas) return STORMY.has(body.style?.body) ? activity.level : 0;
  return Math.max(0, ...activity.areas.map((a) => {
    if (a.cloudId !== undefined) return a.cloudId === body.id ? a.level : 0;
    const c = mercator(a.center);
    return Math.hypot(c.x - body.c.x, c.y - body.c.y) < Math.max(a.radiusKm * 1000 * c.unit, body.radius) ? a.level : 0;
  }));
}
