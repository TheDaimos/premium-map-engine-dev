// Ortsnamen für die Offline-Grundkarte (HTML-Marker, weil keine Schriftdateien mitgeliefert werden).
import { theme } from '../styles/themes.js';

export function createPlaces(maplibre, map, state) {
  let markers = [], places = null, gone = false;
  const rankLimit = (z) => (z < 5.5 ? 3 : z < 6.5 ? 5 : z < 7.5 ? 6 : 8);
  const clear = () => { markers.forEach((m) => m.remove()); markers = []; };
  function draw() {
    clear();
    if (gone || !places || state.base !== 'offline') return;
    const t = theme(state.themeId), b = map.getBounds(), limit = rankLimit(map.getZoom()), taken = [];
    const sorted = places.filter((f) => f.properties.rank <= limit && b.contains(f.geometry.coordinates)).sort((a, c) => a.properties.rank - c.properties.rank);
    for (const f of sorted) {
      const p = map.project(f.geometry.coordinates);
      if (taken.some((q) => Math.abs(q.x - p.x) < 90 && Math.abs(q.y - p.y) < 22)) continue;
      taken.push(p);
      const n = document.createElement('div');
      n.className = 'pme-place';
      n.textContent = f.properties.name;
      n.style.color = t.text;
      n.style.textShadow = `0 0 3px ${t.halo}, 0 0 3px ${t.halo}, 0 0 2px ${t.halo}`;
      markers.push(new maplibre.Marker({ element: n }).setLngLat(f.geometry.coordinates).addTo(map));
      if (markers.length >= 60) break;
    }
  }
  map.on('moveend', draw);
  fetch(`${state.geoBase ?? './fixtures/geo/'}places.geojson`).then((r) => (r.ok ? r.json() : null)).then((d) => { places = d?.features ?? null; draw(); }).catch(() => {});
  return { remount: draw, destroy() { gone = true; map.off('moveend', draw); clear(); } };
}
