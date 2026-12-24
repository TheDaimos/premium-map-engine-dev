// Hydrologie: hervorgehobene Gewässer-/Küstenabschnitte und Pegel.
// Eine Linie entsteht nur mit ausdrücklicher fachlicher Grundlage – nie aus einem einzelnen Pegelwert.
import { featureCollection } from '../core/geo.js';
import { bind, geojson, setData } from './base.js';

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
  slot: 'hydro',
  mount({ map, id, before, data }) {
    const w = (a, b) => ['interpolate', ['linear'], ['zoom'], 5, a, 11, b];
    const layout = { 'line-cap': 'round', 'line-join': 'round' };
    const forecast = ['==', ['get', 'status'], 'forecast'];
    return bind(map, {
      before, selectable: [`${id}-core`, `${id}-core-forecast`],
      sources: { [id]: geojson(prepareSections(data)) },
      layers: [
        { id: `${id}-aura`, type: 'line', source: id, layout, paint: { 'line-color': ['get', 'color'], 'line-width': w(10, 26), 'line-blur': w(6, 14), 'line-opacity': 0.55 } },
        { id: `${id}-core`, type: 'line', source: id, layout, filter: ['!', forecast], paint: { 'line-color': ['get', 'color'], 'line-width': w(3, 7) } },
        { id: `${id}-core-forecast`, type: 'line', source: id, filter: forecast, paint: { 'line-color': ['get', 'color'], 'line-width': w(3, 7), 'line-dasharray': [1.6, 1.2] } },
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

export const gaugesLayer = {
  slot: 'point',
  mount({ map, id, before, data }) {
    return bind(map, {
      before, selectable: [`${id}-dot`],
      sources: { [id]: geojson(prepareGauges(data)) },
      layers: [
        { id: `${id}-halo`, type: 'circle', source: id, paint: { 'circle-radius': 11, 'circle-color': '#0b1c30', 'circle-opacity': 0.85 } },
        { id: `${id}-dot`, type: 'circle', source: id, paint: { 'circle-radius': 6, 'circle-color': ['case', ['==', ['get', 'known'], 1], '#46b4e8', '#8b949e'], 'circle-stroke-color': '#e8d39a', 'circle-stroke-width': 2 } },
      ],
      apply: (m, d) => setData(m, id, prepareGauges(d)),
    });
  },
};
