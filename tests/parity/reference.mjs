// Führt die Originallogik aus einem ausgecheckten GewitterRadar-Stand aus (nur lesend, nichts wird kopiert).
import { pathToFileURL } from 'node:url';
import path from 'node:path';

globalThis.window ??= { L: null };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Web-Mercator-Weltpixel wie L.CRS.EPSG3857 (Leaflet), eigenständig für die Referenzseite. */
function leafletProject([lat, lon], zoom) {
  const R = 6378137, d = Math.PI / 180, max = 85.0511287798, sin = Math.sin(clamp(lat, -max, max) * d), k = 0.5 / (Math.PI * R), scale = 256 * 2 ** zoom;
  return { x: scale * (k * (R * lon * d) + 0.5), y: scale * (-k * ((R * Math.log((1 + sin) / (1 - sin))) / 2) + 0.5) };
}

export async function loadReference(root) {
  const { installClustersRecent } = await import(pathToFileURL(path.join(root, 'custom_components/gewitterradar/frontend/modules/map/clusters-recent.js')).href);
  class Card {}
  installClustersRecent(Card, {
    C: { gold: 'active', blue: 'older', purple: 'extreme', danger: 'danger' }, ACTIVE_MINUTES: 10, HISTORY_MINUTES: 120, clamp,
    finiteNumber: (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v)),
    distanceBetweenKm: () => 0,
  });
  return function create() {
    const card = new Card();
    let clusters = [], individual = [], points = [], zoom = 7;
    Object.assign(card, {
      _mapReady: true, _markerLayer: {}, _hass: { states: { g: { state: 'on' } } }, _mapGroupingEntity: () => 'g', _home: () => ({ lat: 0, lon: 0 }),
      _map: { getZoom: () => zoom, project: (p, z = zoom) => leafletProject(p, z), latLngToLayerPoint: (p) => leafletProject(p, zoom), getBounds: () => ({ pad: () => ({ contains: () => true }) }) },
      _individualStrikeLayer: { setData: (d) => { points = d; }, clear() {} },
    });
    card._syncIndividualStrikeMarkers = (list) => { individual = list; };
    card._syncClusterBubbleMarkers = (list) => { clusters = list; };
    return (s, { grouped = true, selectedId = null, wall = 0 } = {}) => {
      zoom = s.zoom;
      card._hass.states.g.state = grouped ? 'on' : 'off';
      card._clusterResolutionProfileV40822 = s.profile;
      card._statusFocusSelectedId = selectedId;
      card._currentObservationRadius = s.radii.observation; card._currentStormRadius = s.radii.storm; card._currentDangerRadius = s.radii.danger;
      // Die Anwendung übergibt höchstens 120 Minuten Historie, nach Zeit sortiert (modules/ui/render.js).
      card._mapHistory = s.strikes.map((x) => ({ id: x.id, lat: x.lat, lon: x.lon, firstSeen: x.time, distance: x.distance })).filter((x) => s.now - x.firstSeen <= 120 * 60000).sort((a, b) => a.firstSeen - b.firstSeen);
      const real = Date.now;
      let phase = s.now;
      Date.now = () => phase;
      const stabilize = Object.getPrototypeOf(card)._stabilizeRenderedClusterIdentities;
      card._stabilizeRenderedClusterIdentities = function (...a) { phase = s.now * 0 + 1e12 + wall; try { return stabilize.apply(this, a); } finally { phase = s.now; } };
      try { card._renderMapMarkers(); } finally { Date.now = real; }
      if (!grouped) return points;
      return {
        clusters: clusters.map((c) => ({ id: c.id, order: c.order, lat: c.lat, lon: c.lon, count: c.count, active: c.active, extreme: c.extreme, state: c.color, size: c.size, bounds: [[c.bounds[0][1], c.bounds[0][0]], [c.bounds[1][1], c.bounds[1][0]]] })),
        individual: individual.map((x) => ({ id: x.id, status: card._strikeStatus(x, s.now, s.radii.danger) === 'old' ? 'older' : card._strikeStatus(x, s.now, s.radii.danger) })),
      };
    };
  };
}
