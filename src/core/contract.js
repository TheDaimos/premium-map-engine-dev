// Renderervertrag der Premium Map Engine. Engine-unabhängig: keine MapLibre-Typen.
export const CONTRACT_VERSION = '1.0.0';

/** Woher eine Aussage stammt. Wird nie aus der Grafik abgeleitet. */
export const SEMANTICS = Object.freeze({
  official_warning: 'Amtliche Warnung',
  observation: 'Messung / Beobachtung',
  forecast: 'Prognose',
  stylized: 'Stilisierte Darstellung',
  simulation: 'Simulation',
});

export const QUALITY = Object.freeze({ ok: 'Aktuell', stale: 'Veraltet', partial: 'Teilabdeckung', missing: 'Keine Daten' });

export const RENDERER_METHODS = Object.freeze([
  'setCamera', 'getCamera', 'getBounds', 'fitBounds', 'recenter',
  'setReference', 'setObservationRadius',
  'addLayer', 'updateLayer', 'setLayerVisible', 'setLayerOpacity', 'moveLayer', 'removeLayer', 'listLayers',
  'setTheme', 'on', 'destroy',
]);

/** Prüft und normalisiert die Herkunftsangaben eines Layers. */
export function normalizeMeta(meta = {}) {
  const semantics = meta.semantics ?? 'simulation';
  if (!(semantics in SEMANTICS)) throw new TypeError(`Unbekannte Semantik: ${semantics}`);
  const quality = meta.quality ?? 'ok';
  if (!(quality in QUALITY)) throw new TypeError(`Unbekannter Qualitätsstatus: ${quality}`);
  return Object.freeze({
    title: String(meta.title ?? ''),
    source: meta.source ? String(meta.source) : null,
    semantics,
    quality,
    simulated: semantics === 'simulation' || meta.simulated === true,
    validAt: isoOrNull(meta.validAt),
    issuedAt: isoOrNull(meta.issuedAt),
    coverage: meta.coverage ?? null,
    legend: meta.legend ?? null,
  });
}

export function isoOrNull(v) {
  if (v === undefined || v === null || v === '') return null;
  const t = new Date(v);
  if (Number.isNaN(t.getTime())) throw new TypeError(`Ungültiger Zeitstempel: ${v}`);
  return t.toISOString();
}

export function implementsContract(obj) {
  return RENDERER_METHODS.filter((m) => typeof obj?.[m] !== 'function');
}
