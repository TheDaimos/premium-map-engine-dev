// Erzeugt vollständige MapLibre-Stile aus einem Thema. Zwei Grundkarten:
//  'openfreemap' – Vektorkacheln (OpenMapTiles-Schema) im Browser, mit Straßen und Landkreisen
//  'offline'     – mitgelieferte Natural-Earth-Daten, ohne Straßen und ohne Landkreise
import { theme } from './themes.js';
import { SLOTS, anchorId } from '../core/layer-manager.js';

export const ATTRIBUTION = Object.freeze({
  openfreemap: '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> Daten von <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  offline: 'Geografie: Natural Earth (gemeinfrei)',
});

const zoom = (...stops) => ['interpolate', ['linear'], ['zoom'], ...stops];

function boundaryLayers(t, src) {
  const out = [];
  const add = (id, level, color, width, opacity, extra = {}) => {
    const common = { ...src(level), type: 'line', layout: { 'line-join': 'round', 'line-cap': 'round' }, ...extra };
    out.push({ id: `${id}-casing`, ...common, paint: { 'line-color': t.boundaryCasing, 'line-width': zoom(4, width[0] + 1, 11, width[1] + 1.8), 'line-opacity': opacity * 0.7 } });
    out.push({ id, ...common, paint: { 'line-color': color, 'line-width': zoom(4, width[0], 11, width[1]), 'line-opacity': opacity } });
  };
  add('border-district', 6, t.district, [0.25, 0.9], t.dark ? 0.6 : 0.8, { minzoom: 6.5 });
  add('border-state', 4, t.state, [0.6, 1.6], t.dark ? 0.65 : 0.95);
  add('border-country', 2, t.country, [1, 2.4], t.dark ? 0.8 : 1);
  return out;
}

/** Unsichtbare Markierungsebenen: Fachlayer werden jeweils direkt darunter eingehängt. */
const anchor = (slot) => ({ id: anchorId(slot), type: 'background', layout: { visibility: 'none' } });

export function buildStyle(themeId, { base = 'offline', geoBase = './fixtures/geo/' } = {}) {
  const t = theme(themeId);
  const online = base === 'openfreemap';
  if (!online && base !== 'offline') throw new Error(`Unbekannte Grundkarte: ${base}`);

  const background = { id: 'land', type: 'background', paint: { 'background-color': online ? t.land : t.water } };
  let sources, ground, lines, boundaries, labels;

  if (online) {
    sources = { omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet', attribution: ATTRIBUTION.openfreemap } };
    const vl = (layer) => ({ source: 'omt', 'source-layer': layer });
    ground = [
      { id: 'green', ...vl('landcover'), type: 'fill', filter: ['match', ['get', 'class'], ['wood', 'grass', 'wetland'], true, false], paint: { 'fill-color': t.green, 'fill-opacity': 0.8 } },
      { id: 'built', ...vl('landuse'), type: 'fill', filter: ['match', ['get', 'class'], ['residential', 'suburb', 'commercial', 'industrial'], true, false], paint: { 'fill-color': t.built } },
      { id: 'water', ...vl('water'), type: 'fill', paint: { 'fill-color': t.water } },
    ];
    const road = (id, classes, w, minzoom) => [
      { id: `${id}-case`, ...vl('transportation'), type: 'line', minzoom, filter: ['match', ['get', 'class'], classes, true, false], paint: { 'line-color': t.roadCase, 'line-width': zoom(6, w * 0.6, 14, w * 4 + 2), 'line-opacity': t.roadStrength } },
      { id, ...vl('transportation'), type: 'line', minzoom, filter: ['match', ['get', 'class'], classes, true, false], paint: { 'line-color': t.road, 'line-width': zoom(6, w * 0.3, 14, w * 4), 'line-opacity': t.roadStrength } },
    ];
    // Straßen liegen unter den Wetterflächen und scheinen durch; Gewässer und Küste bleiben darüber.
    ground.push(...road('road-minor', ['secondary', 'tertiary', 'minor'], 0.6, 10), ...road('road-major', ['motorway', 'trunk', 'primary'], 1.3, 6));
    lines = [
      { id: 'waterway', ...vl('waterway'), type: 'line', minzoom: 8, paint: { 'line-color': t.waterLine ?? t.water, 'line-width': zoom(8, 0.5, 14, 3) } },
    ];
    if (t.coast) lines.push({ id: 'coast', ...vl('water'), type: 'line', filter: ['==', ['get', 'class'], 'ocean'], paint: { 'line-color': t.coast, 'line-width': zoom(5, 0.5, 11, 1.4) } });
    boundaries = boundaryLayers(t, (level) => ({ source: 'omt', 'source-layer': 'boundary', filter: ['all', ['==', ['get', 'admin_level'], level], ['!=', ['get', 'maritime'], 1]] }));
    const text = (id, layer, filter, size, color, extra = {}) => ({ id, ...vl(layer), type: 'symbol', filter, layout: { 'text-field': ['coalesce', ['get', 'name:de'], ['get', 'name']], 'text-font': ['Noto Sans Regular'], 'text-size': size, ...extra }, paint: { 'text-color': color, 'text-halo-color': t.halo, 'text-halo-width': 1.4 } });
    labels = [
      text('label-water', 'water_name', ['has', 'name'], 11, t.waterText),
      text('label-town', 'place', ['match', ['get', 'class'], ['town', 'village'], true, false], zoom(8, 10, 14, 14), t.text, { 'text-padding': 4 }),
      text('label-city', 'place', ['==', ['get', 'class'], 'city'], zoom(4, 11, 10, 17), t.text),
    ];
  } else {
    const gj = (name, extra = {}) => ({ type: 'geojson', data: `${geoBase}${name}.geojson`, ...extra });
    sources = {
      land: gj('land', { attribution: ATTRIBUTION.offline }), urban: gj('urban'), lakes: gj('lakes'), rivers: gj('rivers'),
      coastline: gj('coastline'), 'boundary-country': gj('boundary-country'), 'boundary-state': gj('boundary-state'),
    };
    background.id = 'sea';
    ground = [
      // Flachwassersaum: liegt unter dem Land und ist daher nur wasserseitig sichtbar.
      { id: 'shelf', source: 'coastline', type: 'line', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': t.coast ?? t.land, 'line-width': zoom(4, 8, 11, 34), 'line-blur': zoom(4, 6, 11, 26), 'line-opacity': 0.45 } },
      { id: 'land-fill', source: 'land', type: 'fill', paint: { 'fill-color': t.land } },
      { id: 'built', source: 'urban', type: 'fill', paint: { 'fill-color': t.built, 'fill-opacity': 0.9 } },
      { id: 'water', source: 'lakes', type: 'fill', paint: { 'fill-color': t.water } },
    ];
    lines = [
      { id: 'waterway', source: 'rivers', type: 'line', paint: { 'line-color': t.waterLine ?? t.water, 'line-width': zoom(4, 0.6, 11, 3.5) } },
      { id: 'coast', source: 'coastline', type: 'line', layout: { 'line-join': 'round' }, paint: { 'line-color': t.coast ?? t.roadCase, 'line-width': zoom(4, 0.5, 11, 1.6) } },
    ];
    boundaries = boundaryLayers(t, (level) => ({ source: level === 2 ? 'boundary-country' : 'boundary-state' }))
      .filter((l) => !l.id.startsWith('border-district'));
    labels = []; // Ortsnamen zeichnet die Engine als HTML-Marker (keine Schriftdateien im Offline-Modus)
  }

  return {
    version: 8,
    name: `PME ${t.label}`,
    metadata: { 'pme:theme': themeId, 'pme:base': base },
    ...(online ? { glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf' } : {}),
    sources,
    layers: [
      background, ...ground,
      ...SLOTS.slice(0, 1).map(anchor), // field
      ...lines,
      anchor('area'), anchor('hydro'),
      ...boundaries,
      anchor('boundary'),
      // Ortsnamen liegen unter allen Fachsymbolen: bei Platzmangel weicht der Name, nicht die Information.
      ...labels,
      anchor('ring'), anchor('hazard'), anchor('point'),
      anchor('label'),
    ],
  };
}
