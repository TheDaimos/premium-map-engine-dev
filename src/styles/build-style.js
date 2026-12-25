// Erzeugt vollständige MapLibre-Stile aus einem Thema. Zwei Grundkarten:
//  'openfreemap' – Vektorkacheln (OpenMapTiles-Schema) im Browser, mit Straßen und Landkreisen
//  'offline'     – mitgelieferte Natural-Earth-Daten, ohne Straßen und ohne Landkreise
import { theme } from './themes.js';
import { hexOf, resolveLight, skyColors } from '../core/lighting.js';
import { anchorId } from '../core/layer-manager.js';

export const ATTRIBUTION = Object.freeze({
  openfreemap: '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> Daten von <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  offline: 'Geografie: Natural Earth (gemeinfrei)',
});

/** Gradnetz: rechnerisch erzeugt, keine Kartendaten. */
export function graticule() {
  const lines = [], add = (coordinates, step) => lines.push({ type: 'Feature', geometry: { type: 'LineString', coordinates }, properties: { step } });
  for (let lon = -180; lon < 180; lon++) if (lon % 10 === 0 || (lon >= -30 && lon <= 50)) add([[lon, -84], [lon, -40], [lon, 0], [lon, 40], [lon, 84]], lon % 10 === 0 ? 10 : lon % 5 === 0 ? 5 : 1);
  for (let lat = -80; lat <= 80; lat++) if (lat % 10 === 0 || (lat >= 25 && lat <= 75)) add([[-180, lat], [0, lat], [180, lat]], lat % 10 === 0 ? 10 : lat % 5 === 0 ? 5 : 1);
  return { type: 'FeatureCollection', features: lines };
}

const zoom = (...stops) => ['interpolate', ['linear'], ['zoom'], ...stops];

function boundaryLayers(t, src) {
  const out = [];
  const add = (id, level, color, width, opacity, extra = {}) => {
    const common = { ...src(level), type: 'line', layout: { 'line-join': 'round', 'line-cap': 'round' }, ...extra };
    out.push({ id: `${id}-casing`, ...common, paint: { 'line-color': t.boundaryCasing, 'line-width': zoom(4, width[0] + 1, 11, width[1] + 1.8), 'line-opacity': opacity * 0.7 } });
    out.push({ id, ...common, paint: { 'line-color': color, 'line-width': zoom(4, width[0], 11, width[1]), 'line-opacity': opacity } });
  };
  add('border-district', 6, t.district, [0.25, 1], t.dark ? 0.7 : 0.9, { minzoom: 6.5 });
  add('border-state', 4, t.state, [0.7, 1.9], t.dark ? 0.8 : 1, { minzoom: 4.2 });
  // Staatsgrenze mit breitem, zartem Farbband wie in Atlanten: auch unter Wetterflächen auffindbar.
  out.push({ id: 'border-country-band', ...src(2), type: 'line', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': t.country, 'line-width': zoom(3, 2, 6, 6, 11, 13), 'line-blur': zoom(3, 1.5, 11, 5), 'line-opacity': t.countryBand } });
  add('border-country', 2, t.country, [1, 2.6], t.dark ? 0.9 : 1);
  return out;
}

/** Unsichtbare Markierungsebenen: Fachlayer werden jeweils direkt darunter eingehängt. */
const anchor = (slot) => ({ id: anchorId(slot), type: 'background', layout: { visibility: 'none' } });

/** Himmel der Karte als Rückfall; bei geneigter Karte zeichnet die Engine Himmel und Dunst selbst (horizon.js). */
export function skyOf(themeId, light = resolveLight('day')) {
  const { top, low } = skyColors(theme(themeId), light), h = hexOf(low);
  return { 'sky-color': hexOf(top), 'horizon-color': h, 'fog-color': h, 'sky-horizon-blend': 0.38, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 1, 'atmosphere-blend': 0 };
}

/** Prüft eine gelieferte Höhenquelle. PME bringt keine mit und ruft keinen Dienst von sich aus ab. */
export function validateDem(dem) {
  if (!dem) return null;
  if (!Array.isArray(dem.tiles) || !dem.tiles.length || !dem.tiles.every((t) => typeof t === 'string')) throw new TypeError('Höhenquelle braucht tiles');
  if (!['terrarium', 'mapbox'].includes(dem.encoding)) throw new TypeError(`Höhenquelle: Kodierung unbekannt: ${dem.encoding}`);
  if (typeof dem.attribution !== 'string' || !dem.attribution) throw new TypeError('Höhenquelle braucht eine Quellenangabe (attribution)');
  const { tiles, encoding, attribution, tileSize = 512, minzoom = 0, maxzoom = 12, bounds } = dem;
  return { type: 'raster-dem', tiles, encoding, attribution, tileSize, minzoom, maxzoom, ...(bounds ? { bounds } : {}) };
}

export function buildStyle(themeId, { base = 'offline', geoBase = './fixtures/geo/', dem = null } = {}) {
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
      { id: 'built-lights', ...vl('landuse'), type: 'fill', filter: ['match', ['get', 'class'], ['residential', 'suburb', 'commercial', 'industrial'], true, false], paint: { 'fill-color': t.lights, 'fill-opacity': 0 } },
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
    if (t.coast) lines.push({ id: 'coast', ...vl('water'), type: 'line', filter: ['==', ['get', 'class'], 'ocean'], paint: { 'line-color': t.coast, 'line-width': zoom(5, 0.5 * t.coastWidth, 11, 1.4 * t.coastWidth) } });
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
      // Übersicht außerhalb des Detailgebiets (vereinfacht, Natural Earth 1:50 Mio.)
      'world-land': gj('world-land'), 'world-coast': gj('world-coast'), 'world-country': gj('world-country'),
    };
    background.id = 'sea';
    // Küstensaum und Uferlinien liegen unter dem Land und sind daher nur wasserseitig sichtbar. Reine Kartengrafik, keine Wassertiefen.
    const round = { 'line-join': 'round', 'line-cap': 'round' }, both = (id, spec) => [{ id, source: 'coastline', ...spec }, { id: `${id}-world`, source: 'world-coast', maxzoom: 7, ...spec }];
    ground = [
      ...(t.shelf ? both('shelf', { type: 'line', layout: round, paint: { 'line-color': t.coast ?? t.land, 'line-width': zoom(4, 8, 11, 34), 'line-blur': zoom(4, 6, 11, 26), 'line-opacity': t.shelf } }) : []),
      ...(t.contours ? [[26, 0.25], [15, 0.5], [6.5, 0.85]].flatMap(([gap, k], i) => both(`contour-${i}`, { type: 'line', minzoom: 5, layout: round, paint: { 'line-color': t.contours[0], 'line-gap-width': zoom(5, gap * 0.45, 11, gap * 1.7), 'line-width': zoom(5, 0.6, 11, 1), 'line-opacity': t.contours[1] * k } })) : []),
      { id: 'world-land', source: 'world-land', type: 'fill', paint: { 'fill-color': t.land } },
      { id: 'land-fill', source: 'land', type: 'fill', paint: { 'fill-color': t.land } },
      { id: 'built', source: 'urban', type: 'fill', paint: { 'fill-color': t.built, 'fill-opacity': 0.9 } },
      { id: 'built-lights', source: 'urban', type: 'fill', paint: { 'fill-color': t.lights, 'fill-opacity': 0 } },
      { id: 'water', source: 'lakes', type: 'fill', paint: { 'fill-color': t.water } },
    ];
    const coast = (extra) => ({ type: 'line', layout: { 'line-join': 'round' }, paint: { 'line-color': t.coast ?? t.roadCase, 'line-width': zoom(4, 0.5 * t.coastWidth, 11, 1.6 * t.coastWidth), ...extra } });
    lines = [
      { id: 'waterway', source: 'rivers', type: 'line', paint: { 'line-color': t.waterLine ?? t.water, 'line-width': zoom(4, 0.5, 11, 3.5), 'line-opacity': zoom(4, 0, 5.8, 1) } },
      ...(t.coastGlow ? both('coast-glow', { type: 'line', minzoom: 3.5, layout: { 'line-join': 'round' }, paint: { 'line-color': t.coast, 'line-width': zoom(4, 3, 11, 9), 'line-blur': zoom(4, 2.5, 11, 8), 'line-opacity': 0.5 * t.coastGlow } }) : []),
      { id: 'coast', source: 'coastline', ...coast({ 'line-opacity': zoom(1.5, 0.3, 5, 1) }) },
      { id: 'coast-world', source: 'world-coast', maxzoom: 7, ...coast({ 'line-opacity': zoom(1.5, 0.6, 4, 1) }) },
    ];
    boundaries = boundaryLayers(t, (level) => ({ source: level === 2 ? 'boundary-country' : 'boundary-state' }))
      .filter((l) => !l.id.startsWith('border-district'));
    boundaries.push({ id: 'border-country-world', source: 'world-country', type: 'line', layout: round, paint: { 'line-color': t.country, 'line-width': zoom(2, 0.5, 7, 1.4), 'line-opacity': t.dark ? 0.7 : 0.85 } });
    labels = []; // Ortsnamen zeichnet die Engine als Kartensymbole (keine Schriftdateien im Offline-Modus)
  }

  // Geländeschummerung (Natural Earth, gemeinfrei, Europa): reine Kartengrafik unter Gewässern und Straßen; nah herangezoomt blendet sie aus.
  if (t.relief && geoBase) {
    sources.relief = { type: 'image', url: `${geoBase}relief-europe.webp`, coordinates: [[-28, 72], [46, 72], [46, 33], [-28, 33]] };
    const at = ground.findIndex((l) => l.id === 'built');
    ground.splice(at < 0 ? ground.length : at, 0, { id: 'relief', source: 'relief', type: 'raster', paint: { 'raster-opacity': dem ? zoom(2.5, 0, 4, t.relief, 5.2, t.relief * 0.7, 6.4, 0) : zoom(2.5, 0, 4, t.relief, 6.6, t.relief, 8.4, t.relief * 0.45, 10, 0), 'raster-fade-duration': 0 } });
  }

  // Gelieferte Höhen: Schummerung im Licht der Szene und zurückhaltende Höhenfarben. Getrennte Quellen für Schummerung und 3D, wie MapLibre es empfiehlt.
  const relief = validateDem(dem);
  if (relief) {
    sources['pme-dem'] = relief; sources['pme-dem-shade'] = { ...relief };
    const at = ground.findIndex((l) => l.id === 'built'), k = t.dark ? 1 : 0.55;
    ground.splice(at < 0 ? ground.length : at, 0,
      { id: 'terrain-tint', source: 'pme-dem-shade', type: 'color-relief', paint: { 'color-relief-opacity': 0.55 * k, 'color-relief-color': ['interpolate', ['linear'], ['elevation'], 0, 'rgba(120,150,96,0)', 120, 'rgba(104,128,78,0.10)', 500, 'rgba(98,112,66,0.42)', 1100, 'rgba(124,112,78,0.62)', 1900, 'rgba(142,130,112,0.78)', 2600, 'rgba(196,196,196,0.88)', 3400, 'rgba(238,243,248,0.95)'] } },
      { id: 'terrain-shade', source: 'pme-dem-shade', type: 'hillshade', paint: { 'hillshade-method': 'combined', 'hillshade-exaggeration': 0.62, 'hillshade-illumination-anchor': 'map', 'hillshade-illumination-direction': 315, 'hillshade-shadow-color': 'rgba(4,8,20,0.80)', 'hillshade-highlight-color': 'rgba(255,240,215,0.34)', 'hillshade-accent-color': 'rgba(10,14,20,0.35)' } });
  }

  if (t.graticule) {
    sources.graticule = { type: 'geojson', data: graticule() };
    const grid = (step, minzoom, width) => ({ id: `graticule-${step}`, source: 'graticule', type: 'line', minzoom, filter: ['==', ['get', 'step'], step], paint: { 'line-color': t.graticule[0], 'line-width': width, 'line-opacity': t.graticule[1], 'line-dasharray': step === 1 ? [2, 4] : [6, 3] } });
    ground.push(grid(10, 0, 0.8), grid(5, 4, 0.7), grid(1, 6, 0.6));
  }

  return {
    version: 8,
    name: `PME ${t.label}`,
    metadata: { 'pme:theme': themeId, 'pme:base': base },
    ...(online ? { glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf' } : {}),
    sky: skyOf(themeId),
    sources,
    layers: [
      background, ...ground,
      { id: 'pme-night', type: 'background', paint: { 'background-color': '#030817', 'background-opacity': 0 } },
      anchor('field'), anchor('tint'),
      ...lines, ...boundaries,
      // Grenzen und Ufer gehören auf den Boden: Eine Wolke verdeckt sie, sie werden nie über den Wolkenkörper gezeichnet.
      anchor('boundary'), anchor('atmosphere'), anchor('flash'), anchor('area'), anchor('hydro'),
      // Ortsnamen liegen unter allen Fachsymbolen: bei Platzmangel weicht der Name, nicht die Information.
      ...labels,
      anchor('ring'), anchor('hazard'), anchor('point'), anchor('cluster'), anchor('selected'),
      anchor('label'),
    ],
  };
}
