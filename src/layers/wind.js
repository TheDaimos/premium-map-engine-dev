// Wind: Pfeile für Messpunkte, Partikel nur für Vektorfelder.
import { FAR, farMeter } from '../core/far.js';
import { featureCollection } from '../core/geo.js';
import { activityOf } from '../fx/activity.js';
import { bind, geojson, setData } from './base.js';
import { ensureImage, chipImage, windIcon, WIND_RATIO, zoomSize } from './icons.js';

export function sampleField(f, lon, lat) {
  if (lon < f.west || lon > f.east || lat < f.south || lat > f.north) return null;
  const x = ((lon - f.west) / (f.east - f.west)) * (f.width - 1), y = ((f.north - lat) / (f.north - f.south)) * (f.height - 1);
  const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(f.width - 1, x0 + 1), y1 = Math.min(f.height - 1, y0 + 1);
  const lerp = (a) => {
    const q = [a[y0 * f.width + x0], a[y0 * f.width + x1], a[y1 * f.width + x0], a[y1 * f.width + x1]];
    if (q.some((v) => v === null || v === undefined)) return null;
    const top = q[0] + (q[1] - q[0]) * (x - x0), bottom = q[2] + (q[3] - q[2]) * (x - x0);
    return top + (bottom - top) * (y - y0);
  };
  const u = lerp(f.u), v = lerp(f.v);
  return u === null || v === null ? null : [u, v];
}

export const windArrowsLayer = {
  slot: 'point',
  mount({ map, id, before, data }) {
    ensureImage(map, 'pme-arrow', windIcon, WIND_RATIO);
    const prep = (m, fc) => featureCollection((fc?.features ?? []).filter((f) => Number.isFinite(f.properties?.fromDeg)).map((f) => {
      const speed = f.properties.speedKmh;
      return { ...f, properties: { ...f.properties, kind: 'wind', to: (f.properties.fromDeg + 180) % 360, ...(Number.isFinite(speed) ? { chip: chipImage(m, [`${Math.round(speed)} km/h`], '#9fd8ff') } : {}) } };
    }));
    return bind(map, {
      before, selectable: [`${id}-arrow`],
      sources: { [id]: geojson(prep(map, data)) },
      layers: [
        { id: `${id}-speed`, type: 'symbol', source: id, minzoom: 6.8, filter: ['has', 'chip'], layout: { 'icon-image': ['get', 'chip'], 'icon-anchor': 'top', 'icon-offset': [0, 13], 'icon-size': 0.9 } },
        { id: `${id}-arrow`, type: 'symbol', source: id, layout: { 'icon-image': 'pme-arrow', 'icon-rotate': ['get', 'to'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-size': zoomSize(['interpolate', ['linear'], ['coalesce', ['get', 'speedKmh'], 10], 0, 0.8, 100, 1.3], 0.65) } },
      ],
      apply: (m, d) => setData(m, id, prep(m, d)),
    });
  },
};

const MARGIN = 0.3; // Anteil der Ausschnittsbreite je Seite
export const windFlowLayer = {
  slot: 'point',
  mount({ map, data, options, context }) {
    let field = data, visible = true, raf = 0, last = 0;
    const activity = activityOf(map);
    const count = options.count ?? 140;
    const canvas = document.createElement('canvas');
    canvas.className = 'pme-wind';
    Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none' });
    map.getCanvasContainer().appendChild(canvas);
    const g = canvas.getContext('2d');
    const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
    // 0.10.5: Teilchen nur im sichtbaren Teil des Felds plus Rand. Bisher verteilten sie sich über das ganze Feld (etwa Europa);
    // bei naher Ansicht wurden fast alle unsichtbar berechnet und projiziert. Wer den Ausschnitt verlässt, entsteht neu.
    // Rand wie in GewitterRadar: sichtbarer Bereich plus 30 % ringsherum, damit beim Verschieben sofort Teilchen da sind.
    const view = () => {
      const b = map.getBounds?.();
      if (!b) return { w: field.west, e: field.east, s: field.south, n: field.north };
      const dx = (b.getEast() - b.getWest()) * MARGIN, dy = (b.getNorth() - b.getSouth()) * MARGIN;
      const w = Math.max(field.west, b.getWest() - dx), e = Math.min(field.east, b.getEast() + dx), s = Math.max(field.south, b.getSouth() - dy), n = Math.min(field.north, b.getNorth() + dy);
      return e > w && n > s ? { w, e, s, n } : null;
    };
    let area = view();
    const spawn = () => { const a = area ?? { w: field.west, e: field.east, s: field.south, n: field.north }; return { lon: a.w + Math.random() * (a.e - a.w), lat: a.s + Math.random() * (a.n - a.s), age: Math.random() * 60 }; };
    const outside = (p) => area && (p.lon < area.w || p.lon > area.e || p.lat < area.s || p.lat > area.n);
    let parts = Array.from({ length: count }, spawn);

    const size = () => {
      const r = Math.min(2, globalThis.devicePixelRatio || 1);
      canvas.width = canvas.clientWidth * r; canvas.height = canvas.clientHeight * r; g.setTransform(r, 0, 0, r, 0, 0);
    };
    const step = (p, dt) => {
      const uv = sampleField(field, p.lon, p.lat);
      if (!uv || ++p.age > 70 || outside(p)) { Object.assign(p, spawn()); return null; }
      const from = map.project([p.lon, p.lat]);
      p.lon += (uv[0] * dt) / (111320 * Math.cos((p.lat * Math.PI) / 180));
      p.lat += (uv[1] * dt) / 110540;
      return [from, map.project([p.lon, p.lat])];
    };
    const draw = (dt, fade) => {
      if (fade) { g.globalCompositeOperation = 'destination-in'; g.fillStyle = 'rgba(0,0,0,0.86)'; g.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight); g.globalCompositeOperation = 'source-over'; }
      else g.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
      g.lineWidth = 1; g.strokeStyle = options.color ?? (context?.dark === false ? 'rgba(30,70,110,0.55)' : 'rgba(190,232,255,0.55)'); g.beginPath();
      const far = farMeter(map); // 0.10.5: jenseits der NDK-Grenze kein Wind
      for (const p of parts) { const seg = step(p, dt); if (seg && far(p.lon, p.lat) < FAR) { g.moveTo(seg[0].x, seg[0].y); g.lineTo(seg[1].x, seg[1].y); } }
      g.stroke();
    };
    const loop = (t) => {
      raf = 0;
      if (!visible || !activity.active() || !area) return; // Feld ganz außerhalb des Bildes: nichts zu zeichnen
      if (t - last > 33) { last = t; draw(420, true); }
      raf = requestAnimationFrame(loop);
    };
    const run = () => { if (!visible || !activity.active()) return; if (reduced) draw(1500, false); else if (!raf) raf = requestAnimationFrame(loop); };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };
    const clear = () => g.clearRect(0, 0, canvas.width, canvas.height);
    const onResize = () => { size(); run(); };
    const unsubscribe = activity.subscribe((on) => (on ? run() : stop()));
    const onMove = () => { clear(); if (reduced) run(); };
    const onSettle = () => { area = view(); parts = Array.from({ length: count }, spawn); run(); };
    map.on('resize', onResize); map.on('move', onMove); map.on('moveend', onSettle);
    size(); run();
    const remove = () => { stop(); map.off('resize', onResize); map.off('move', onMove); map.off('moveend', onSettle); unsubscribe(); canvas.remove(); };
    return {
      layerIds: [], selectable: [],
      setVisible(v) { visible = v; canvas.style.display = v ? '' : 'none'; v ? run() : stop(); },
      setOpacity(k) { canvas.style.opacity = String(k); },
      update(next) { field = next; area = view(); parts = Array.from({ length: count }, spawn); clear(); run(); },
      detach: remove, remove,
    };
  },
};
