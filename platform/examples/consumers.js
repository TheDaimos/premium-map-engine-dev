// Beispielanwendungen für Prüfungen und das Laboratory. ALLE Daten sind erfunden. Sie zeigen, wie GewitterRadar und
// Weather Station Premium die Engine ansprechen würden; Grafiken der Anwendungen sind bewusst nicht enthalten.

/** GewitterRadar: braucht Cluster und Einzelblitze, alles andere ist willkommen. */
export const GEWITTERRADAR = {
  consumer: { id: 'gewitterradar', version: '0.25.186' }, instance: { id: 'beispiel-gr', kind: 'card' }, required: ['core.map', 'lightning.clusters', 'data.gewitterradar'],
  optional: ['lightning.strikes', 'lightning.event_flash', 'lightning.atmospheric', 'atmosphere.clouds', 'hazard.areas', 'precipitation.radar_tiles'], dataContracts: { 'pme.layers': [1], 'weather_router.consumer': [1] },
};
/** Weather Station Premium: braucht die Karte und den Weather-Station-Adapter. */
export const WEATHER_STATION = {
  consumer: { id: 'weather_station_premium', version: '3.8.65' }, instance: { id: 'beispiel-wsp', kind: 'card' }, required: ['core.map', 'data.weather_station'],
  optional: ['precipitation.grid', 'precipitation.radar_tiles', 'synoptic.pressure', 'hydrology.gauges', 'celestial.sun_moon', 'time.travel'], dataContracts: { 'pme.layers': [1], 'weather_router.consumer': [1, 2] },
};
/** Fremde Anwendung ohne Eintrag in der Registry. */
export const UNKNOWN = { consumer: { id: 'andere_anwendung', version: '1.0.0' }, instance: { id: 'beispiel-fremd', kind: 'card' }, required: ['core.map'], optional: [], dataContracts: {} };

/** Erfundene Blitze im Aufbau von GewitterRadar (Punkte mit Zeit), rund um einen festen Übungsort. */
export function sampleStrikes(now = Date.now(), count = 42) {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return { type: 'FeatureCollection', features: Array.from({ length: count }, (_, i) => ({ type: 'Feature', id: `uebung-${i}`, geometry: { type: 'Point', coordinates: [8.2 + (i % 3) * 0.32 + rnd() * 0.16, 53.2 + (i % 2) * 0.26 + rnd() * 0.12] }, properties: { time: new Date(now - rnd() * 50 * 60000).toISOString(), simulated: true } })) };
}
/** Stellvertreter für den eigenen Renderer einer Anwendung (GewitterRadar: Leaflet, Weather Station: eigenes MapLibre). */
export function ownRenderer(title) {
  return (target) => { const box = document.createElement('div'); box.className = 'own-renderer'; box.dataset.renderer = 'own'; box.textContent = `${title}: eigene Karte`; Object.assign(box.style, { display: 'grid', placeItems: 'center', height: '100%', font: '600 14px system-ui,sans-serif', color: '#cfd9e6', background: 'repeating-linear-gradient(0deg,#12202f 0 23px,#1b2d40 23px 24px)' }); target.append(box); return { destroy: () => box.remove() }; };
}
/** Daten übergeben, wenn die PME zeichnet. */
export function feed(card, link, now = Date.now()) {
  card.map.addLayer('lightning', { type: 'lightning', data: sampleStrikes(now), meta: { semantics: 'simulation', source: 'Beispieldaten', simulated: true, observedAt: new Date(now).toISOString() }, options: { now } });
  link.setWeatherState('weather.missing', 'WeatherRouter');
}
