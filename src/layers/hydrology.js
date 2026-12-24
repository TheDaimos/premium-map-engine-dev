// Hydrologie: hervorgehobene Gewässer-/Küstenabschnitte und Pegel.
// Eine Linie entsteht nur mit ausdrücklicher fachlicher Grundlage – nie aus einem einzelnen Pegelwert.
import { featureCollection } from '../core/geo.js';
import { bind, geojson, setData } from './base.js';
import { ensureImage, chipImage, gaugeIcon, zoomSize } from './icons.js';

export const SECTION_BASES = Object.freeze({ official_warning: 'Amtliche Warnung', official_section: 'Amtlich zugeordneter Abschnitt' });
export const SECTION_STATUS = Object.freeze({
  confirmed: { color: '#e32636', label: 'Bestätigte Warnung' },
  forecast: { color: '#ff8f1f', label: 'Prognose' },
});

export function prepareSections(fc) {
  const out = [];
  for (const f of fc?.features ?? []) {
    const p = f.properties ?? {};
    if (!['LineString', 'MultiLineString'].includes(f.geometry?.type)) continue;
    if (!SECTION_BASES[p.basis] || !SECTION_STATUS[p.status]) continue;
    out.push({ type: 'Feature', geometry: f.geometry, properties: { ...p, kind: p.water === 'coast' ? 'coast' : 'river', color: SECTION_STATUS[p.status].color, statusLabel: SECTION_STATUS[p.status].label, basisLabel: SECTION_BASES[p.basis] } });
  }
  return featureCollection(out);
}

export const sectionsLayer = {
  slot: 'hazard',
  mount({ map, id, before, data }) {
    const w = (a, b) => ['interpolate', ['linear'], ['zoom'], 5, a, 11, b];
    const layout = { 'line-cap': 'round', 'line-join': 'round' };
    const forecast = ['==', ['get', 'status'], 'forecast'];
    return bind(map, {
      before, selectable: [`${id}-core`, `${id}-core-forecast`],
      sources: { [id]: geojson(prepareSections(data)) },
      layers: [
        { id: `${id}-aura`, type: 'line', source: id, layout, paint: { 'line-color': ['get', 'color'], 'line-width': w(8, 18), 'line-blur': w(6, 12), 'line-opacity': 0.45 } },
        { id: `${id}-casing`, type: 'line', source: id, layout, paint: { 'line-color': '#2a070c', 'line-width': w(4.2, 7.4), 'line-opacity': 0.7 } },
        { id: `${id}-core`, type: 'line', source: id, layout, filter: ['!', forecast], paint: { 'line-color': ['get', 'color'], 'line-width': w(2.6, 5) } },
        { id: `${id}-core-forecast`, type: 'line', source: id, filter: forecast, paint: { 'line-color': ['get', 'color'], 'line-width': w(2.6, 5), 'line-dasharray': [1.8, 1.1] } },
      ],
      apply: (m, d) => setData(m, id, prepareSections(d)),
    });
  },
};

const TREND = { rising: '▲', falling: '▼', steady: '●' };

export function prepareGauges(fc) {
  return featureCollection((fc?.features ?? []).filter((f) => f.geometry?.type === 'Point').map((f) => {
    const p = f.properties ?? {};
    const hasValue = Number.isFinite(p.level);
    // Wert nie ohne Einheit und Pegelbezug ausgeben.
    const complete = hasValue && p.unit && p.datum;
    return { type: 'Feature', geometry: f.geometry, properties: { ...p, kind: 'gauge', text: complete ? `${p.level} ${p.unit} ${TREND[p.trend] ?? ''}`.trim() : 'kein Wert', known: complete ? 1 : 0 } };
  }));
}

const STALE = 'Stand veraltet';

export const gaugesLayer = {
  slot: 'point',
  mount({ map, id, before, data, options }) {
    const prep = (m, fc, o) => {
      const out = prepareGauges(fc);
      for (const kind of [true, false]) ensureImage(m, `pme-gauge-${kind ? 1 : 0}`, () => gaugeIcon(kind));
      for (const feat of out.features) {
        const p = feat.properties;
        p.icon = `pme-gauge-${p.known}`;
        p.chip = chipImage(m, [p.name ?? 'Pegel', o?.stale ? `${p.text} · ${STALE}` : p.text], p.known && !o?.stale ? '#5cc6f2' : '#8b949e');
      }
      return out;
    };
    return bind(map, {
      before, selectable: [`${id}-dot`],
      sources: { [id]: geojson(prep(map, data, options)) },
      layers: [
        // Beschriftung weicht bei Platzmangel aus oder entfällt; das Symbol bleibt immer sichtbar
        // und steht mit seiner unteren Spitze auf dem Messpunkt (der Standortmarker bleibt sichtbar).
        { id: `${id}-label`, type: 'symbol', source: id, minzoom: 6.8, layout: { 'icon-image': ['get', 'chip'], 'icon-anchor': 'bottom-left', 'icon-offset': [9, -14] } },
        { id: `${id}-dot`, type: 'symbol', source: id, layout: { 'icon-image': ['get', 'icon'], 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-size': zoomSize() } },
      ],
      apply: (m, d, o) => setData(m, id, prep(m, d, o)),
    });
  },
};
