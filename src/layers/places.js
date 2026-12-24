// Ortsnamen für die Offline-Grundkarte, als gezeichnete Bilder (keine Schriftdateien nötig).
// Als Kartensymbole weichen sie Warn-, Pegel- und Blitzsymbolen aus.
import { theme } from '../styles/themes.js';
import { anchorId } from '../core/layer-manager.js';
import { ensureImage, textImage } from './icons.js';

const ID = 'pme-places';
const MAX_RANK = 8;

export function createPlaces(maplibre, map, state) {
  let places = null, gone = false;
  function draw() {
    if (gone || !places || state.base !== 'offline' || map.getSource(ID) || !map.getLayer(anchorId('boundary'))) return;
    const t = theme(state.themeId);
    const features = places.map((f) => {
      const image = ensureImage(map, `pme-place|${state.themeId}|${f.properties.name}`, () => textImage(f.properties.name, t.text, t.halo));
      return { type: 'Feature', geometry: f.geometry, properties: { rank: f.properties.rank, image } };
    });
    map.addSource(ID, { type: 'geojson', data: { type: 'FeatureCollection', features } });
    map.addLayer({
      id: ID, type: 'symbol', source: ID,
      filter: ['<=', ['get', 'rank'], ['step', ['zoom'], 2, 3.5, 3, 5.5, 5, 6.5, 6, 7.5, MAX_RANK]],
      layout: { 'icon-image': ['get', 'image'], 'symbol-sort-key': ['get', 'rank'], 'icon-padding': 8 },
    }, anchorId('boundary'));
  }
  const load = (name) => fetch(`${state.geoBase ?? './fixtures/geo/'}${name}.geojson`).then((r) => (r.ok ? r.json() : null)).then((d) => d?.features ?? []).catch(() => []);
  let loading = false;
  const start = () => {
    if (loading || state.base !== 'offline') return;
    loading = true;
    Promise.all(['places', 'world-places'].map(load)).then((lists) => { places = lists.flat().filter((f) => f.properties.rank <= MAX_RANK); draw(); });
  };
  start();
  return { remount: () => (places ? draw() : start()), destroy() { gone = true; } };
}
