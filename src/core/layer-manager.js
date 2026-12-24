// Verwaltet Fachlayer über einem Kartenobjekt mit MapLibre-kompatibler API.
// Ein Layertyp beschreibt nur, welche Quellen/Ebenen er braucht und wie er Daten überträgt.
import { normalizeMeta } from './contract.js';

/** Zeichenreihenfolge von unten nach oben. Grenzen liegen über den Wetterflächen, aber unter den Wolken; Fachinformation liegt über allem. */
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

export class LayerManager {
  #map; #types; #layers = new Map(); #order = 0; #listeners = new Set(); #context = { dark: true }; #highlight = []; #notify;

  constructor(map, types = {}, notify = null) { this.#map = map; this.#types = types; this.#notify = notify; }

  register(name, type) { this.#types[name] = type; }
  onChange(fn) { this.#listeners.add(fn); return () => this.#listeners.delete(fn); }
  #emit() { this.#publish(); for (const fn of this.#listeners) fn(this.list()); }
  /** Darstellungskontext (z. B. dunkles Thema). Layer erfahren zusätzlich, ob Warnflächen sichtbar sind. */
  setContext(patch) { this.#context = { ...this.#context, ...patch }; this.#publish(); }
  /** Ausgewählte Objekt-IDs hervorheben. */
  highlight(ids) { this.#highlight = [...ids]; for (const r of this.#layers.values()) r.handle?.highlight?.(this.#highlight); }
  #publish() {
    const warnings = [...this.#layers.values()].some((r) => r.type === 'warnings' && r.visible);
    for (const r of this.#layers.values()) r.handle?.context?.({ ...this.#context, warnings });
  }

  add(id, { type, data, meta, visible = true, opacity = 1, options = {} }) {
    if (this.#layers.has(id)) throw new Error(`Layer bereits vorhanden: ${id}`);
    const def = this.#types[type];
    if (!def) throw new Error(`Unbekannter Layertyp: ${type}`);
    const rec = { id, type, def, data, meta: normalizeMeta(meta), visible, opacity, options, order: ++this.#order, handle: null };
    this.#layers.set(id, rec);
    this.#mount(rec);
    this.#emit();
    return rec.id;
  }

  update(id, { data, meta, options } = {}) {
    const rec = this.#get(id);
    if (data !== undefined) rec.data = data;
    if (meta !== undefined) rec.meta = normalizeMeta({ ...rec.meta, ...meta });
    if (options !== undefined) rec.options = { ...rec.options, ...options };
    if (rec.handle) rec.handle.update(rec.data, rec.options);
    this.#emit();
  }

  setVisible(id, visible) { const r = this.#get(id); r.visible = !!visible; r.handle?.setVisible(r.visible); this.#emit(); }

  setOpacity(id, opacity) {
    const r = this.#get(id);
    r.opacity = Math.min(1, Math.max(0, Number(opacity)));
    r.handle?.setOpacity(r.opacity);
    this.#emit();
  }

  /** Verschiebt einen Layer innerhalb seines Slots; delta > 0 = weiter nach oben. */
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
    rec.handle?.remove();
    this.#layers.delete(id);
    this.#emit();
  }

  /**
   * Vor einem Stilwechsel: Ebenen abbauen, Daten und Zustand bleiben im Speicher. MapLibre ruft beim Ersetzen des Stils
   * onRemove eigener Ebenen nicht auf – ohne diesen Abbau blieben ihre GPU-Objekte bei jedem Wechsel liegen.
   * Nach einem Kontextverlust gibt es nichts mehr freizugeben, dann werden nur Zeitgeber und Beobachter gelöst.
   */
  detachAll({ contextLost = false } = {}) {
    for (const rec of this.#layers.values()) {
      if (contextLost && rec.handle?.detach) rec.handle.detach(); else if (!contextLost) rec.handle?.remove();
      rec.handle = null;
    }
  }

  /** Nach einem Stilwechsel: Ebenen neu anlegen, Daten und Zustand bleiben im Speicher. */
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
    return this.#sorted().map(({ id, type, meta, visible, opacity, def }) => ({ id, type, slot: def.slot, meta, visible, opacity }));
  }
  handle(id) { return this.#layers.get(id)?.handle ?? null; }
  /** Laufzeitwerte der Ebenen für die Leistungsdiagnose. */
  stats() { return Object.fromEntries([...this.#layers.values()].map((r) => [r.id, r.handle?.stats?.() ?? r.handle?.lightning?.stats() ?? null]).filter(([, v]) => v)); }
  /** Fachlayer zu einer MapLibre-Ebene. */
  ownerOf(layerId) { for (const r of this.#layers.values()) if (r.handle?.selectable?.includes(layerId)) return r.id; return null; }
  /** Treffer von Ebenen, die selbst zeichnen und deshalb nicht über MapLibre abfragbar sind. */
  pick(point) { return [...this.#layers.values()].filter((r) => r.visible && r.handle?.pick).flatMap((r) => r.handle.pick(point).map((properties) => ({ layer: r.id, properties }))); }
  /** Originalwerte der Rasterfelder an einem Ort. */
  inspect(lngLat) { return [...this.#layers.values()].filter((r) => r.visible && r.handle?.inspect).map((r) => ({ layer: r.id, ...r.handle.inspect(lngLat) })); }
  /** Rechnet noch eine Ebene an ihrem Bild (z. B. Wolkenkörper im Worker)? */
  busy() { return [...this.#layers.values()].some((r) => { const s = r.visible && r.handle?.stats?.(); return s && (s.pending > 0 || (s.refineTarget && s.areas && s.refined < s.refineTarget && !s.animating)); }); }
  has(id) { return this.#layers.has(id); }
  /** MapLibre-Ebenen-IDs, die der Nutzer anklicken kann. */
  selectableIds() { return [...this.#layers.values()].filter((r) => r.visible).flatMap((r) => r.handle?.selectable ?? []); }

  #get(id) { const r = this.#layers.get(id); if (!r) throw new Error(`Unbekannter Layer: ${id}`); return r; }
  #sorted() { return [...this.#layers.values()].sort((a, b) => SLOTS.indexOf(a.def.slot) - SLOTS.indexOf(b.def.slot) || a.order - b.order); }

  #mount(rec) {
    if (!this.#map) return;
    rec.handle = rec.def.mount({ map: this.#map, id: `pme-${rec.id}`, before: anchorId(rec.def.slot), data: rec.data, options: rec.options, context: this.#context, emit: (name, detail) => this.#notify?.(name, { layer: rec.id, detail }) });
    rec.handle.setOpacity(rec.opacity);
    rec.handle.setVisible(rec.visible);
    rec.handle.highlight?.(this.#highlight);
  }

  #restack() {
    for (const rec of this.#sorted()) for (const lid of rec.handle?.layerIds ?? []) {
      if (this.#map.getLayer(lid)) this.#map.moveLayer(lid, anchorId(rec.handle.slotOf?.[lid] ?? rec.def.slot));
    }
  }
}
