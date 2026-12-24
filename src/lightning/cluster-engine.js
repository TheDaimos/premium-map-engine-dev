// Gruppiert gelieferte Blitze zu Clustern. Reine Rechenlogik ohne Karte, DOM und Home Assistant.
// Regeln wie GewitterRadar 4.14.46 (siehe cluster-profiles.js). Kein Blitz geht verloren:
// Summe der Clustermitglieder + Einzelblitze = Blitze im Zeitfenster.
import { ACTIVE_MINUTES, HISTORY_MINUTES, RECENT_MINUTES, bubbleSize, cellPixels, densityCell, extremeThreshold, isExtreme, profileOf, strikeStyle, worldPixel, CLUSTER_COLORS } from './cluster-profiles.js';
import { createIdentity } from './cluster-identity.js';
import { distanceKm } from '../core/geo.js';

const MIN = 60000;
const within = (distance, radius) => distance !== null && radius !== null && distance <= radius;
const num = (v) => (Number.isFinite(v) ? v : null);

/** GeoJSON -> schlanke Blitzliste. Ungültige Orte/Zeiten entfallen und werden gezählt. */
export function readStrikes(fc) {
  const strikes = [], seen = new Set();
  let invalid = 0, duplicates = 0;
  for (const f of fc?.features ?? []) {
    const p = f.properties ?? {}, [lon, lat] = f.geometry?.type === 'Point' ? f.geometry.coordinates : [];
    const time = typeof p.time === 'number' ? p.time : Date.parse(p.time);
    if (!Number.isFinite(lon) || !Number.isFinite(lat) || !Number.isFinite(time)) { invalid++; continue; }
    const id = String(p.id ?? `${lat}:${lon}:${time}`);
    if (seen.has(id)) { duplicates++; continue; } // gleiche ID = derselbe Blitz, nie doppelt zählen
    seen.add(id);
    strikes.push({ id, lon, lat, time, distance: num(p.distance), danger: typeof p.danger === 'boolean' ? p.danger : null });
  }
  return { strikes, invalid, duplicates };
}

/**
 * Ein Rechenschritt. zoom = ganzzahlige Stufe nach clusterZoom().
 * radii: { observation, storm, danger } in km – Vorgaben der Anwendung; null = nicht gesetzt.
 * danger am Blitz (Anwendung) hat Vorrang vor dem Gefahrenradius.
 */
export function groupStrikes({ strikes, now, zoom, radii = {}, profile = 'classic' }) {
  const observation = num(radii.observation), storm = num(radii.storm), dangerKm = num(radii.danger);
  const rule = profileOf(profile), threshold = extremeThreshold(zoom);
  const individual = [], cells = new Map();
  let total = 0;
  for (const s of strikes) {
    const age = now - s.time;
    if (age < 0 || age > HISTORY_MINUTES * MIN) continue;
    total++;
    const inDanger = s.danger ?? within(s.distance, dangerKm);
    const inObservation = inDanger || within(s.distance, observation);
    const single = inDanger
      || (rule.storm !== undefined && within(s.distance, storm) && zoom >= rule.storm)
      || (inObservation && zoom >= rule.observation)
      || (!inObservation && zoom >= rule.outside);
    const item = { s, age, inDanger };
    if (single) { individual.push(item); continue; }
    const [x, y] = worldPixel(s.lon, s.lat, zoom), grid = cellPixels(zoom, !inObservation);
    const key = `${inObservation ? 'i' : 'o'}:${Math.floor(x / grid)}:${Math.floor(y / grid)}`;
    let c = cells.get(key);
    if (!c) cells.set(key, c = { key, items: [], inObservation, lat: 0, lon: 0, south: 90, north: -90, west: 180, east: -180, fresh: 0, recent: 0 });
    c.items.push(item);
    c.lat += s.lat; c.lon += s.lon;
    c.south = Math.min(c.south, s.lat); c.north = Math.max(c.north, s.lat);
    c.west = Math.min(c.west, s.lon); c.east = Math.max(c.east, s.lon);
    if (age <= ACTIVE_MINUTES * MIN) c.fresh++;
    if (age <= RECENT_MINUTES * MIN) c.recent++;
  }
  const drafts = [];
  for (const c of cells.values()) {
    if (c.items.length === 1 && zoom >= 10) { individual.push(c.items[0]); continue; }
    const count = c.items.length, extreme = isExtreme(c.fresh, c.recent, threshold), active = c.fresh > 0;
    let first = c.items[0].s;
    for (const { s } of c.items) if (s.time < first.time || (s.time === first.time && s.id < first.id)) first = s;
    drafts.push({
      cell: `${zoom}:${c.key}`, inObservation: c.inObservation, memberIds: c.items.map((i) => i.s.id), firstMember: first.id,
      lat: c.lat / count, lon: c.lon / count, count, bounds: [[c.west, c.south], [c.east, c.north]],
      fresh: c.fresh, recent: c.recent, active, extreme,
      state: extreme ? 'extreme' : active ? 'active' : 'older', color: extreme ? CLUSTER_COLORS.extreme : active ? CLUSTER_COLORS.active : CLUSTER_COLORS.older,
      size: bubbleSize(count),
    });
  }
  return { total, drafts, individual: individual.map(({ s, age, inDanger }) => {
    const status = inDanger && age <= ACTIVE_MINUTES * MIN ? 'danger' : age <= ACTIVE_MINUTES * MIN ? 'active' : 'older';
    return { id: s.id, lon: s.lon, lat: s.lat, age: age / MIN, status, color: CLUSTER_COLORS[status], inDanger };
  }) };
}

/** Einzelblitz-Ansicht: Zeitfarbe je Blitz plus Kennzeichen für extreme örtliche Dichte. */
export function styleStrikes({ strikes, now, zoom, radii = {} }) {
  const cell = densityCell(zoom), threshold = extremeThreshold(zoom), cells = new Map(), list = [];
  for (const s of strikes) {
    const age = now - s.time;
    if (age < 0 || age > HISTORY_MINUTES * MIN) continue;
    const [x, y] = worldPixel(s.lon, s.lat, zoom), key = `${Math.floor(x / cell)}:${Math.floor(y / cell)}`;
    let c = cells.get(key);
    if (!c) cells.set(key, c = { fresh: 0, recent: 0 });
    if (age <= ACTIVE_MINUTES * MIN) c.fresh++;
    if (age <= RECENT_MINUTES * MIN) c.recent++;
    list.push({ s, age, c });
  }
  return list.map(({ s, age, c }) => {
    const danger = (s.danger ?? within(s.distance, num(radii.danger))) && age <= ACTIVE_MINUTES * MIN;
    return { id: s.id, lon: s.lon, lat: s.lat, age: age / MIN, danger, extreme: !danger && isExtreme(c.fresh, c.recent, threshold), ...strikeStyle(age / MIN, danger, zoom) };
  });
}

/** Clusterzustand mit stabilen Identitäten, Auswahl und Navigation. */
export function createClusterEngine() {
  const identity = createIdentity();
  let selectedId = null, selectedMembers = null, browse = null, result = { clusters: [], individual: [], total: 0 };

  function compute({ strikes, now, zoom, radii, profile, reference = null, replay = false, wallClock }) {
    const grouped = groupStrikes({ strikes, now, zoom, radii, profile });
    const stable = replay ? identity.replay(grouped.drafts) : identity.live(grouped.drafts, zoom, { selectedId, wallClock });
    const clusters = stable.map((c) => ({ ...c, distance: reference ? distanceKm(reference, [c.lon, c.lat]) : null }));
    if (selectedId && !clusters.some((c) => c.id === selectedId) && selectedMembers) {
      // Auswahl folgt ihren Blitzen, wenn der Cluster neu gebildet wurde.
      let best = null, most = 0;
      for (const c of clusters) { let n = 0; for (const id of c.memberIds) if (selectedMembers.has(id)) n++; if (n > most) { most = n; best = c; } }
      selectedId = best?.id ?? null;
    }
    const chosen = clusters.find((c) => c.id === selectedId);
    selectedMembers = chosen ? new Set(chosen.memberIds) : null;
    if (browse) {
      const byId = new Map(clusters.map((c) => [c.id, c]));
      browse = browse.map((c) => byId.get(c.id) ?? c);
    }
    result = { clusters, individual: grouped.individual, total: grouped.total };
    return result;
  }

  /** Reihenfolge der Navigation: nächster zuerst, wie im Cluster-Browser. */
  const ordered = () => [...result.clusters].sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0) || String(a.id).localeCompare(String(b.id)));
  return {
    compute,
    get clusters() { return result.clusters; },
    get result() { return result; },
    get selectedId() { return selectedId; },
    ordered,
    get(id) { return result.clusters.find((c) => c.id === id) ?? browse?.find((c) => c.id === id) ?? null; },
    select(id) {
      const c = id === null ? null : result.clusters.find((x) => x.id === id) ?? browse?.find((x) => x.id === id);
      selectedId = c?.id ?? null; selectedMembers = c ? new Set(c.memberIds) : null;
      if (!c) browse = null;
      return c ?? null;
    },
    /** Durchlauf mit fester Reihenfolge und Anzahl; neue Cluster ändern einen laufenden Durchlauf nicht. */
    step(delta) {
      browse ??= ordered();
      if (!browse.length) { browse = null; return null; }
      const at = browse.findIndex((c) => c.id === selectedId);
      const index = at < 0 ? (delta >= 0 ? 0 : browse.length - 1) : (at + delta + browse.length) % browse.length;
      const c = browse[index];
      selectedId = c.id; selectedMembers = new Set(c.memberIds);
      return { cluster: c, index, total: browse.length };
    },
    endBrowse() { browse = null; },
    reset() { identity.reset(); selectedId = null; selectedMembers = null; browse = null; },
  };
}
