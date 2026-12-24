// Fachliche Regeln der Blitz-Cluster. Werte und Verhalten nach GewitterRadar 4.14.46 DEV
// (map.clusters-recent 1.0.85, Originalentwicklung: Christian Köhler, Gemeinschaftslizenz Modell B).
// Belegt durch tests/parity. Änderungen hier nur zusammen mit der Referenz.

export const HISTORY_MINUTES = 120;
export const ACTIVE_MINUTES = 10;
export const RECENT_MINUTES = 30;

/** Fachfarben. Gold = aktuell, Blau = älter, Violett = extreme Aktivität, Rot = von der Anwendung gemeldete Gefahr. */
export const CLUSTER_COLORS = Object.freeze({ active: '#F6C344', older: '#4FA3F7', extreme: '#B35CFF', danger: '#FF5A67' });
/** Zeitfarben der Einzelblitz-Ansicht (filigrane Kreuze). */
export const STRIKE_COLORS = Object.freeze({
  danger: '#FF4657', active: '#F3B51B', recent: '#2E93E8', hour: '#7657EE', older: '#6A737E', extreme: '#7A4EF2', extremeHalo: '#5A35C9',
});

/** Ab welcher Zoomstufe (256-px-Zählung wie im Original) Blitze einzeln erscheinen. */
export const RESOLUTION_PROFILES = Object.freeze({
  classic: { label: 'Classic', observation: 8, outside: 12, focusMaxZoom: 9 },
  early: { label: 'Early', storm: 9, observation: 11, outside: 11, focusMaxZoom: 8 },
  balanced: { label: 'Balanced', storm: 10, observation: 12, outside: 12, focusMaxZoom: 9 },
  late: { label: 'Late', storm: 11, observation: 13, outside: 13, focusMaxZoom: 10 },
});
export const profileOf = (id) => (Object.hasOwn(RESOLUTION_PROFILES, id) ? RESOLUTION_PROFILES[id] : RESOLUTION_PROFILES.classic);

/** MapLibre zählt mit 512-px-Kacheln: Kartenzoom z entspricht Stufe z + 1 des Originals. Cluster rechnen ganzzahlig. */
export const clusterZoom = (mapZoom) => Math.round(mapZoom + 1);
export const mapZoomOf = (zoom) => zoom - 1;

export function extremeThreshold(zoom) {
  if (zoom <= 5) return 120;
  return { 6: 80, 7: 48, 8: 30, 9: 20, 10: 12 }[zoom] ?? 8;
}

export function cellPixels(zoom, outsideObservation) {
  const size = zoom <= 5 ? 135 : { 6: 115, 7: 96, 8: 78, 9: 62, 10: 48 }[zoom] ?? 36;
  return outsideObservation ? size : Math.max(26, size * 0.68);
}

export const isExtreme = (fresh, recent, threshold) => fresh >= threshold || (recent >= threshold * 2 && fresh >= Math.max(4, Math.round(threshold * 0.25)));

/** Durchmesser in CSS-Pixeln, logarithmisch 30–58. */
export const bubbleSize = (count) => Math.min(58, Math.max(30, 27 + Math.log2(Math.max(2, count)) * 4.5));

/** Zellgröße der Dichteanalyse in der Einzelblitz-Ansicht. */
export const densityCell = (zoom) => (zoom <= 6 ? 34 : zoom <= 8 ? 40 : zoom <= 10 ? 46 : 54);

/** Aussehen eines Einzelblitzes nach Alter, Gefahr und Zoom. */
export function strikeStyle(ageMinutes, danger, zoom) {
  const band = danger ? 'danger' : ageMinutes <= ACTIVE_MINUTES ? 'active' : ageMinutes <= RECENT_MINUTES ? 'recent' : ageMinutes <= 60 ? 'hour' : 'older';
  const half = zoom <= 5 ? 1.06 : zoom <= 6 ? 1.22 : zoom <= 8 ? 1.5 : zoom <= 10 ? 1.78 : zoom <= 12 ? 2.06 : 2.34;
  return {
    band, color: STRIKE_COLORS[band],
    opacity: { danger: 0.98, active: 0.96, recent: 0.88, hour: 0.76, older: 0.48 }[band],
    radius: danger ? half * 1.16 : half,
    weight: danger ? 0.82 : zoom <= 6 ? 0.42 : zoom <= 9 ? 0.5 : 0.58,
    glow: { danger: 2.7, active: 1.65, recent: 1.1, hour: 0.85, older: 0.45 }[band],
  };
}

const MAX_LAT = 85.0511287798;
/** Weltpixel (256·2^z) wie in der Referenz; hängt nicht vom Kartenausschnitt ab. */
export function worldPixel(lon, lat, zoom) {
  const scale = 256 * 2 ** zoom, sin = Math.sin((Math.max(-MAX_LAT, Math.min(MAX_LAT, lat)) * Math.PI) / 180);
  return [scale * (lon / 360 + 0.5), scale * (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI))];
}
