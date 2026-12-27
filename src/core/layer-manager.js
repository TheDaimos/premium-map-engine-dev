// Verwaltet Fachlayer. Ein Layertyp beschreibt nur, welche Quellen und Ebenen er braucht.
import { normalizeMeta } from './contract.js';
import { trackImages } from '../layers/icons.js';

/** Zeichenreihenfolge von unten nach oben (docs/ARCHITEKTUR.md). */
export const SLOTS = Object.freeze([
  'field',      // Niederschlag und weitere Rasterfelder
  'tint',       // Füllungen der Warnflächen: unter den Wolken, damit eine Wolke nie eine Warnfarbe annimmt
  'boundary',   // Grenzen liegen am Boden, also unter den Wolken
  'atmosphere', // Wolken, Niederschlagsvorhänge (Darstellung)
  'flash',      // räumliche Blitze (Darstellung)
  'area',       // Konturen der Warnflächen
  'hydro', 'ring',
  'hazard',     // bestätigte Gewässer- und Küstenabschnitte
  'point',      // Messpunkte, Pegel, Wind
  'cluster',    // Blitz-Cluster, darüber relevante Einzelblitze
  'selected',   // Hervorhebung ausgewählter Warnungen und Abschnitte
  'label',      // Fachbeschriftungen
]);
export const anchorId = (slot) => `pme-anchor-${slot}`;

/** Veraltete Rasterfelder treten sichtbar zurück; Warnungen und Messwerte behalten ihre volle Zeichnung. */
const strength = (r) => r.opacity * (r.meta.quality === 'stale' && r.def.slot === 'field' ? 0.55 : 1);

/** Was gezeichnet wird: Anwendung, darüber die Ansicht, darüber eine Wahl, die jede Ansicht überdauert. */
const effective = (rec) => ({ ...rec.options, ...rec.view, ...rec.def.keep?.(rec.options) });

export class LayerManager {
  #map; #types; #layers = new Map(); #order = 0; #listeners = new Set(); #context = { dark: true }; #highlight = []; #notify;

  constructor(map, types = {}, notify = null) { this.#map = map; this.#types = types; this.#notify = notify; }

  register(name, type) { this.#types[name] = type; }
  onChange(fn) { this.#listeners.add(fn); return () => this.#listeners.delete(fn); }
  #emit() { this.#publish(); for (const fn of this.#listeners) fn(this.list()); }
  setContext(patch) { this.#context = { ...this.#context, ...patch }; this.#publish(); }
  highlight(ids) { this.#highlight = [...ids]; for (const r of this.#layers.values()) r.handle?.highlight?.(this.#highlight); }
  #publish() {
    const warnings = [...this.#layers.values()].some((r) => r.type === 'warnings' && r.visible);
    for (const r of this.#layers.values()) r.handle?.context?.({ ...this.#context, warnings });
  }

  add(id, { type, data, meta, visible = true, opacity = 1, options = {} }) {
    if (this.#layers.has(id)) throw new Error(`Layer bereits vorhanden: ${id}`);
    const def = this.#types[type];
    if (!def) throw new Error(`Unbekannter Layertyp: ${type}`);
    const rec = { id, type, def, data, meta: normalizeMeta(meta), visible, opacity, options, order: ++this.#order, handle: null, view: {} };
    this.#layers.set(id, rec);
    this.#mount(rec);
    this.#emit();
    return rec.id;
  }

  update(id, { data, meta, options } = {}) {
    const rec = this.#get(id);
    if (data !== undefined) rec.data = data;
    if (meta !== undefined) rec.meta = normalizeMeta({ ...rec.meta, ...meta });
    if (options !== undefined) {
      // Nur eine geänderte Angabe ist eine neue Wahl. Dieselbe Angabe mit frischen Daten lässt die Vorgabe der Ansicht stehen.
      for (const k of Object.keys(options)) if (k in rec.view && !Object.is(options[k], rec.options[k])) delete rec.view[k];
      rec.options = { ...rec.options, ...options };
    }
    this.#refresh(rec);
  }

  /** Vorgaben einer Ansicht liegen über den Angaben der Anwendung, ohne sie zu überschreiben. */
  setViewOptions(id, options) { const rec = this.#get(id); rec.view = { ...rec.view, ...options }; this.#refresh(rec); }

  #refresh(rec) {
    if (rec.handle) trackImages(this.#map, rec, () => { rec.handle.update(rec.data, effective(rec)); rec.handle.setOpacity(strength(rec)); });
    this.#emit();
  }

  setVisible(id, visible) { const r = this.#get(id); r.visible = !!visible; r.handle?.setVisible(r.visible); this.#emit(); }

  setOpacity(id, opacity) {
    const r = this.#get(id);
    r.opacity = Math.min(1, Math.max(0, Number(opacity)));
    r.handle?.setOpacity(strength(r));
    this.#emit();
  }

  move(id, delta) {
    const rec = this.#get(id);
    const peers = this.#sorted().filter((r) => r.def.slot === rec.def.slot);
    const i = peers.indexOf(rec), j = Math.min(peers.length - 1, Math.max(0, i + delta));
    if (i === j) return;
    [peers[i].order, peers[j].order] = [peers[j].order, peers[i].order];
    this.#restack();
    this.#emit();
  }

  remove(id) {
    const rec = this.#get(id);
    rec.handle?.remove(); trackImages(this.#map, rec, () => {});
    this.#layers.delete(id);
    this.#emit();
  }

  /** Vor einem Stilwechsel abbauen: MapLibre ruft onRemove eigener Ebenen dabei nicht auf. */
  detachAll({ contextLost = false } = {}) {
    for (const rec of this.#layers.values()) {
      if (contextLost && rec.handle?.detach) rec.handle.detach(); else if (!contextLost) rec.handle?.remove();
      rec.handle = null;
    }
  }

  remountAll() {
    if ([...this.#layers.values()].some((r) => r.handle)) this.detachAll();
    for (const rec of this.#sorted()) this.#mount(rec);
    this.#publish();
  }

  destroy() {
    for (const rec of this.#layers.values()) rec.handle?.remove();
    this.#layers.clear();
    this.#listeners.clear();
  }

  list() {
    return this.#sorted().map(({ id, type, meta, visible, opacity, def, data }) => ({ id, type, slot: def.slot, meta, visible, opacity, ...(data?.activity ? { activity: true } : {}) }));
  }
  handle(id) { return this.#layers.get(id)?.handle ?? null; }
  stats() { return Object.fromEntries([...this.#layers.values()].map((r) => [r.id, r.handle?.stats?.() ?? r.handle?.lightning?.stats() ?? null]).filter(([, v]) => v)); }
  ownerOf(layerId) { for (const r of this.#layers.values()) if (r.handle?.selectable?.includes(layerId)) return r.id; return null; }
  pick(point) { return [...this.#layers.values()].filter((r) => r.visible && r.handle?.pick).flatMap((r) => r.handle.pick(point).map((properties) => ({ layer: r.id, properties }))); }
  inspect(lngLat) { return [...this.#layers.values()].filter((r) => r.visible && r.handle?.inspect).map((r) => ({ layer: r.id, ...r.handle.inspect(lngLat) })); }
  busy() { return [...this.#layers.values()].some((r) => { const s = r.visible && r.handle?.stats?.(); return s && (s.pending > 0 || (s.refineTarget && s.areas && s.refined < s.refineTarget && !s.animating)); }); }
  has(id) { return this.#layers.has(id); }
  selectableIds() { return [...this.#layers.values()].filter((r) => r.visible).flatMap((r) => r.handle?.selectable ?? []); }

  #get(id) { const r = this.#layers.get(id); if (!r) throw new Error(`Unbekannter Layer: ${id}`); return r; }
  #sorted() { return [...this.#layers.values()].sort((a, b) => SLOTS.indexOf(a.def.slot) - SLOTS.indexOf(b.def.slot) || a.order - b.order); }

  #mount(rec) {
    if (!this.#map) return;
    rec.handle = trackImages(this.#map, rec, () => rec.def.mount({ map: this.#map, id: `pme-${rec.id}`, before: anchorId(rec.def.slot), data: rec.data, options: effective(rec), context: this.#context, emit: (name, detail) => this.#notify?.(name, { layer: rec.id, detail }) }));
    rec.handle.setOpacity(strength(rec));
    rec.handle.setVisible(rec.visible);
    rec.handle.highlight?.(this.#highlight);
  }

  #restack() {
    for (const rec of this.#sorted()) for (const lid of rec.handle?.layerIds ?? []) {
      if (this.#map.getLayer(lid)) this.#map.moveLayer(lid, anchorId(rec.handle.slotOf?.[lid] ?? rec.def.slot));
    }
  }
}
