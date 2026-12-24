// Zugbahnen: beobachtete Orte als durchgezogene Linie mit Zeitpunkten, Prognose gestrichelt.
// Eine Unsicherheitsfläche erscheint nur, wenn die Anwendung sie liefert; nichts wird verlängert oder geschätzt.
// Daten: [{ id, name?, observed: [{ time, lngLat, label? }], forecast?: [{ time, lngLat }], runTime?, uncertainty?: Polygon | MultiPolygon }]
import { featureCollection, feature, assertLngLat } from '../core/geo.js';
import { unwrap } from '../synoptic/frame.js';
import { bind, geojson, setData } from './base.js';
import { ensureImage, chipImage } from './icons.js';

export function trackData(tracks = [], { now = Infinity, showForecast = true, maxGapMinutes = 90 } = {}) {
  const out = [], t = new Date(now).getTime(), limit = Number.isFinite(t) ? t : Infinity, at = (p) => new Date(p.time).getTime();
  for (const k of tracks) {
    const sorted = (list) => (list ?? []).filter((p) => Number.isFinite(at(p)) && assertLngLat(p.lngLat)).sort((a, b) => at(a) - at(b));
    const seen = sorted(k.observed).filter((p) => at(p) <= limit); // kein Vorgriff auf spätere Beobachtungen
    const props = { id: String(k.id), name: k.name ?? null };
    // Eine Beobachtungslücke bleibt sichtbar: Die Linie wird dort unterbrochen.
    for (let i = 0, part = []; i <= seen.length; i++) {
      if (i < seen.length && (!part.length || at(seen[i]) - at(part.at(-1)) <= maxGapMinutes * 60000)) { part.push(seen[i]); continue; }
      if (part.length > 1) out.push(feature({ type: 'LineString', coordinates: unwrap(part.map((p) => p.lngLat)) }, { ...props, part: 'observed' }));
      part = i < seen.length ? [seen[i]] : [];
    }
    seen.forEach((p, i) => out.push(feature({ type: 'Point', coordinates: p.lngLat }, { ...props, id: `${k.id}@${p.time}`, kind: 'track-point', part: 'point', label: p.label ?? null, time: new Date(p.time).toISOString(), last: i === seen.length - 1, forecast: false })));
    const known = !k.runTime || new Date(k.runTime).getTime() <= limit, last = seen.at(-1);
    if (!showForecast || !known || !last) continue;
    const ahead = sorted(k.forecast).filter((p) => at(p) > at(last));
    if (!ahead.length) continue;
    out.push(feature({ type: 'LineString', coordinates: unwrap([last, ...ahead].map((p) => p.lngLat)) }, { ...props, part: 'forecast' }));
    for (const p of ahead) out.push(feature({ type: 'Point', coordinates: p.lngLat }, { ...props, id: `${k.id}@${p.time}`, kind: 'track-point', part: 'forecast-point', label: p.label ?? null, time: new Date(p.time).toISOString(), forecast: true }));
    if (k.uncertainty) out.push(feature(k.uncertainty, { ...props, part: 'uncertainty' }));
  }
  return featureCollection(out);
}

export const trackLayer = {
  slot: 'point',
  mount({ map, id, before, data, options, context }) {
    const format = (iso, zone) => new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: zone ?? 'UTC' }).format(new Date(iso));
    const prep = (d, o) => {
      const fc = trackData(d ?? [], o);
      for (const f of fc.features) if (f.geometry.type === 'Point') f.properties.icon = f.properties.label ? ensureImage(map, `pme-way|${f.properties.label}|${f.properties.forecast}`, () => wayIcon(f.properties.label, f.properties.forecast)) : ensureImage(map, `pme-way-dot|${f.properties.forecast}`, () => wayIcon('', f.properties.forecast));
      for (const f of fc.features) if (f.geometry.type === 'Point') f.properties.chip = chipImage(map, [format(f.properties.time, o?.timeZone)], f.properties.forecast ? '#b79cff' : '#f1f5f9');
      return fc;
    };
    const is = (...p) => ['match', ['get', 'part'], p, true, false], dark = context?.dark !== false, violet = dark ? '#b79cff' : '#6a3fd0', solid = dark ? '#ffffff' : '#1a2430';
    return bind(map, {
      before, selectable: [`${id}-dot`],
      sources: { [id]: geojson(prep(data, options)) },
      layers: [
        { id: `${id}-area`, slot: 'tint', type: 'fill', source: id, filter: is('uncertainty'), paint: { 'fill-color': violet, 'fill-opacity': 0.16 } },
        { id: `${id}-area-line`, slot: 'area', type: 'line', source: id, filter: is('uncertainty'), layout: { 'line-join': 'round' }, paint: { 'line-color': violet, 'line-width': 2, 'line-dasharray': [3, 2] } },
        { id: `${id}-case`, type: 'line', source: id, filter: is('observed', 'forecast'), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': dark ? '#07121f' : '#ffffff', 'line-width': 5.5, 'line-opacity': 0.6 } },
        { id: `${id}-seen`, type: 'line', source: id, filter: is('observed'), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': solid, 'line-width': 2.6 } },
        { id: `${id}-ahead`, type: 'line', source: id, filter: is('forecast'), layout: { 'line-join': 'round' }, paint: { 'line-color': violet, 'line-width': 2.6, 'line-dasharray': [2.2, 1.6] } },
        { id: `${id}-dot`, type: 'symbol', source: id, filter: is('point', 'forecast-point'), layout: { 'icon-image': ['get', 'icon'], 'icon-allow-overlap': true, 'icon-ignore-placement': true } },
        { id: `${id}-time`, slot: 'label', type: 'symbol', source: id, minzoom: 6, filter: is('point', 'forecast-point'), layout: { 'icon-image': ['get', 'chip'], 'icon-anchor': 'top', 'icon-offset': [0, 13], 'icon-size': 0.9 } },
      ],
      apply: (m, d, o) => setData(m, id, prep(d, o)),
    });
  },
};
/** Wegpunkt: Scheibe mit Buchstabe (beobachtet) oder offener Ring (Prognose). */
function wayIcon(label, forecast) {
  const c = document.createElement('canvas'), r = label ? 10 : 4.5, s = r * 2 + 4; c.width = c.height = s * 4; const g = c.getContext('2d'); g.scale(4, 4); g.translate(s / 2, s / 2);
  g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fillStyle = label ? '#0b1622' : forecast ? '#4a3390' : '#ffffff'; g.fill(); if (forecast) g.setLineDash([2.6, 1.8]); g.lineWidth = 1.6; g.strokeStyle = forecast ? '#b79cff' : label ? '#ffffff' : '#0b1622'; g.stroke();
  if (label) { g.fillStyle = '#ffffff'; g.font = '700 11px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, 0, 0.5); }
  return c;
}
