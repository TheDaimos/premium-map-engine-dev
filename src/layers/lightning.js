// Blitze: Cluster, Einzelblitze und räumlicher Lichteffekt aus denselben gelieferten Ereignissen.
// Farbe folgt dem Alter; Rot nur bei aktueller Gefahr nach Vorgabe der Anwendung (danger je Blitz oder Gefahrenradius).
import { distanceKm, featureCollection } from '../core/geo.js';
import { anchorId } from '../core/layer-manager.js';
import { bind, geojson, setData } from './base.js';
import { createBoltLayer } from '../fx/bolt.js';
import { createClusterEngine, readStrikes, styleStrikes } from '../lightning/cluster-engine.js';
import { ACTIVE_MINUTES, CLUSTER_COLORS, clusterZoom, mapZoomOf, profileOf } from '../lightning/cluster-profiles.js';
import { createMarkerLayer } from '../lightning/marker-layer.js';
import { pinLift } from '../lightning/cluster-renderer.js';
import { glyphOf, SHAPES } from '../lightning/strike-renderer.js';
import { strikeType } from '../lightning/strike-effects.js';

export const LIGHTNING_COLORS = Object.freeze({ fresh: CLUSTER_COLORS.active, older: CLUSTER_COLORS.older, danger: CLUSTER_COLORS.danger, extreme: CLUSTER_COLORS.extreme });
export const FRESH_MINUTES = ACTIVE_MINUTES;
export const LIGHTNING_MODES = Object.freeze({
  cluster: { label: 'Cluster', grouped: true, markers: true, effects: false },
  single: { label: 'Einzelblitze', grouped: false, markers: true, effects: false },
  combined: { label: 'Kombiniert', grouped: true, markers: true, effects: true },
  atmosphere: { label: 'Atmosphäre', grouped: false, markers: false, effects: true },
});
/** Ältere Angabe grouped:true|false bleibt gültig. */
export const modeOf = (o = {}) => (LIGHTNING_MODES[o.mode] ? o.mode : o.grouped === false ? 'single' : 'combined');

export function prepareStrikes(fc, { now = Date.now() } = {}) {
  const t = new Date(now).getTime();
  const out = [];
  for (const f of fc?.features ?? []) {
    const age = (t - new Date(f.properties?.time).getTime()) / 60000;
    if (!(age >= 0)) continue; // Zukunft oder ohne Zeit: nicht darstellen
    const danger = f.properties.danger === true;
    out.push({ type: 'Feature', geometry: f.geometry, properties: { ...f.properties, kind: 'strike', age: Math.round(age), danger: danger ? 1 : 0, fresh: age <= FRESH_MINUTES ? 1 : 0, color: danger && age <= FRESH_MINUTES ? LIGHTNING_COLORS.danger : age <= FRESH_MINUTES ? LIGHTNING_COLORS.fresh : LIGHTNING_COLORS.older } });
  }
  return featureCollection(out);
}

const TINTS = { fresh: [0.66, 0.66, 1], danger: [1, 0.42, 0.5] };
const seedOf = (text) => [...String(text)].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) | 0, 7) >>> 0;

/** Frische Einschläge für den Blitzeffekt, neueste zuerst. */
export function effectStrikes(prepared) {
  return prepared.features.filter((f) => f.properties.fresh === 1)
    .sort((a, b) => a.properties.age - b.properties.age)
    .map((f) => { const id = String(f.properties.id ?? f.geometry.coordinates.join()); const p = f.properties; return { id, lngLat: f.geometry.coordinates, type: strikeType(p), ...(p.cloudId !== undefined ? { cloudId: p.cloudId } : {}), ...(Array.isArray(p.cloudIds) ? { cloudIds: p.cloudIds } : {}), ...(Array.isArray(p.to) ? { to: p.to } : {}), ...(p.ground === false || Array.isArray(p.ground) ? { ground: p.ground } : {}), color: f.properties.danger ? TINTS.danger : TINTS.fresh, seed: seedOf(id) }; });
}

/**
 * Lichteffekte im Live-Betrieb nur nahe an der echten Uhrzeit. Historie blitzt nur im ausdrücklichen
 * Wiedergabemodus (phase 'replay'), erfundene Daten nur als 'simulation'.
 */
export const effectsAllowed = ({ phase = 'live', now }, wallClock = Date.now()) => phase === 'replay' || phase === 'simulation' || Math.abs(wallClock - new Date(now ?? wallClock).getTime()) <= 2 * 60000;

/** Entfernungen ergänzen. Gelieferte Werte gelten nur für den Bezugsort, zu dem sie geliefert wurden (stale = Ort seither geändert). */
export const locate = (strikes, home, stale = false) => (home ? strikes.map((s) => (s.distance === null || stale ? { ...s, distance: distanceKm(home, [s.lon, s.lat]) } : s)) : strikes);

// Bezugsort je gelieferter Datenmenge; übersteht auch den Neuaufbau nach einem Stilwechsel.
const deliveredFor = new WeakMap();
const homeOf = (data, home) => { if (!data) return String(home); if (!deliveredFor.has(data)) deliveredFor.set(data, String(home)); return deliveredFor.get(data); };

export const lightningLayer = {
  slot: 'cluster',
  mount({ map, id, before, data, options, context, emit }) {
    let opts = { ...options }, ctx = context ?? {}, source = data, read = readStrikes(data), visible = true, zoom = clusterZoom(map.getZoom()), view = { clusters: [], items: [] };
    const engine = createClusterEngine(), marker = createMarkerLayer(map, id);
    const nowOf = () => new Date(opts.now ?? Date.now()).getTime();
    const mode = () => LIGHTNING_MODES[modeOf(opts)];
    const radii = () => opts.radii ?? ctx.radii ?? {};
    const reference = () => opts.reference ?? ctx.reference ?? null;
    marker.setLight(ctx.dark === false); marker.setPins(opts.pins === true);

    const located = () => locate(read.strikes, reference(), String(reference()) !== homeOf(source, reference()));
    const effect = createBoltLayer(map, `${id}-fx`, () => {
      if (!mode().effects || opts.effects === false || !effectsAllowed({ phase: opts.phase, now: nowOf() })) return [];
      return effectStrikes(prepareStrikes({ features: source?.features ?? [] }, { now: nowOf() }));
    }, { phase: () => opts.effectPhase, loop: opts.effectLoop === true, soft: () => opts.damped === true });

    const clusterPoints = () => featureCollection(view.clusters.map((c) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [c.lon, c.lat] }, properties: { scale: c.size / 64 } })));
    /** Treffer an einer Bildschirmstelle, oberster Cluster zuerst. Rechnet direkt mit den Daten, wartet auf keine Kachel. */
    function pick(point) {
      const lift = opts.pins === true ? pinLift(map.getPitch()) : 0;
      const near = (lon, lat, reach, up = 0) => { const wrap = Math.round((map.getCenter().lng - lon) / 360) * 360, q = map.project([lon + wrap, lat]); return Math.hypot(q.x - point.x, q.y - up - point.y) <= reach; };
      const clusters = view.clusters.filter((c) => near(c.lon, c.lat, c.size / 2 + 4, lift ? lift + c.size / 2 : 0)).sort((x, y) => x.lat - y.lat);
      const strikes = view.items.filter((i) => near(i.lon, i.lat, 10)).slice(0, 12);
      return [...clusters.map((c) => ({ kind: 'cluster', id: c.id, count: c.count, state: c.state, fresh: c.fresh, distance: c.distance })), ...strikes.map((i) => ({ kind: 'strike', id: i.id, age: Math.round(i.age), danger: i.danger ? 1 : 0, color: i.color }))];
    }

    let grouped = false; // Navigation nur, solange Cluster sichtbar sind
    function recompute() {
      grouped = false;
      const now = nowOf(), m = mode();
      const strikes = m.markers ? located() : [];
      if (m.markers && m.grouped) {
        const result = engine.compute({ strikes, now, zoom, radii: radii(), profile: opts.profile, reference: reference(), replay: opts.phase === 'replay' });
        view = { clusters: result.clusters, items: result.individual.map(glyphOf) };
        grouped = true;
      } else if (m.markers) view = { clusters: [], items: styleStrikes({ strikes, now, zoom, radii: radii() }).map((s) => ({ ...s, shape: SHAPES.cross })) };
      else view = { clusters: [], items: [] };
      marker.setData({ clusters: view.clusters, strikes: view.items, selectedId: engine.selectedId });
      emit?.('clusters', api.clusters());
    }

    if (!map.hasImage('pme-hit')) map.addImage('pme-hit', { width: 64, height: 64, data: new Uint8ClampedArray(64 * 64 * 4) });
    // Unsichtbare Platzhalter: halten Ortsnamen von den Clustern fern.
    const hits = bind(map, {
      before,
      sources: { [`${id}-c`]: geojson(featureCollection()) },
      layers: [
        { id: `${id}-hit`, type: 'symbol', source: `${id}-c`, layout: { 'icon-image': 'pme-hit', 'icon-size': ['get', 'scale'], 'icon-allow-overlap': true }, paint: { 'icon-opacity': 0 } },
      ],
    });
    const publish = () => setData(map, `${id}-c`, clusterPoints());
    const refresh = () => { recompute(); publish(); };
    const redraw = () => marker.setData({ clusters: view.clusters, strikes: view.items, selectedId: engine.selectedId });
    map.addLayer(marker.layer, before);
    const flashSlot = anchorId('flash');
    map.addLayer(effect.layer, map.getLayer(flashSlot) ? flashSlot : before);

    const onZoom = () => { const z = clusterZoom(map.getZoom()); if (z !== zoom) { zoom = z; if (visible) refresh(); } };
    map.on('zoom', onZoom);
    const detail = ({ memberIds, bounds, id: cid, order, count, lon, lat, distance, active, extreme, state, fresh, recent }) => ({ id: cid, order, count, center: [lon, lat], bounds, distance, active, extreme, state, fresh, recent, memberIds: [...memberIds] });
    const api = {
      clusters: () => (grouped ? engine.ordered().map(detail) : []),
      selected: () => { const c = grouped && engine.selectedId && engine.get(engine.selectedId); return c ? detail(c) : null; },
      select(cid) { const c = engine.select(cid); redraw(); emit?.('cluster-select', c ? detail(c) : null); return c ? detail(c) : null; },
      step(delta) { const hit = grouped ? engine.step(delta) : null; if (!hit) return null; redraw(); const out = { ...detail(hit.cluster), index: hit.index, total: hit.total }; emit?.('cluster-select', out); return out; },
      endBrowse: () => engine.endBrowse(),
      /** Übersichtsebene: nie hineinzoomen, höchstens bis zur Fokusstufe des Profils. */
      focus(cid, { duration = 1220 } = {}) {
        const c = engine.get(cid ?? engine.selectedId);
        if (!c) return false;
        const maxZoom = mapZoomOf(Math.max(2, Math.min(map.getZoom() + 1, profileOf(opts.profile).focusMaxZoom)));
        map.fitBounds(c.bounds, { padding: Math.min(64, map.getContainer().clientWidth / 6), maxZoom, duration, pitch: map.getPitch(), bearing: map.getBearing() });
        return true;
      },
      counts: () => ({ delivered: source?.features?.length ?? 0, invalid: read.invalid, duplicates: read.duplicates, clustered: view.clusters.reduce((n, c) => n + c.count, 0), individual: view.items.length }),
      stats: () => ({ ...marker.stats(), effectRunning: effect.running, effect: effect.state, zoom }),
    };
    refresh(); effect.refresh();

    const release = () => map.off('zoom', onZoom);
    return {
      lightning: api,
      layerIds: [`${id}-fx`, `${id}-hit`, id], slotOf: { [`${id}-fx`]: 'flash' }, selectable: [], pick,
      setVisible(v) { visible = v; hits.setVisible(v); marker.setVisible(v); effect.setVisible(v); if (v) { zoom = clusterZoom(map.getZoom()); refresh(); } },
      setOpacity(k) { marker.setOpacity(k); effect.setOpacity(k); },
      context(next) {
        const changed = JSON.stringify([next.radii, next.reference]) !== JSON.stringify([ctx.radii, ctx.reference]);
        ctx = next; marker.setLight(ctx.dark === false);
        if (changed) refresh();
      },
      highlight(ids) { const c = ids.find((x) => engine.clusters.some((k) => k.id === x)); if (c !== engine.selectedId && (c || !engine.selectedId)) { engine.select(c ?? null); redraw(); } },
      update(d, o) { const jump = o.phase !== opts.phase; source = d; read = readStrikes(d); opts = { ...o }; marker.setPins(opts.pins === true); refresh(); effect.refresh({ skip: jump }); },
      detach() { release(); effect.detach(); },
      remove() { release(); effect.remove(); if (map.getLayer(id)) map.removeLayer(id); hits.remove(); },
    };
  },
};
