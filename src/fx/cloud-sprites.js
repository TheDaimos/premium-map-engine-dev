// Wolkenkörper als sortierte, beleuchtete Scheiben auf einer 2D-Zeichenfläche. Dient ohne WebGL als Ersatzdarstellung
// und als technische Vergleichsvariante zu den Volumenwolken. Gleiche Körper, gleiche Kennung, deutlich einfacheres Licht.
import { buildBody, seedOf } from './cloud-volume.js';
import { CLOUD_STYLES, heightScale, resolveLight } from '../layers/cloud-model.js';

const css = (c, a) => `rgba(${c.map((v) => Math.round(255 * Math.min(1, v))).join()},${a})`;
/** project([ost, süd, hoch] in Gebietsradien) -> { x, y, scale (Pixel je Radius), depth } oder null. */
export function drawCloudSprites(g, { id, style = 'cumulus', density = 1, radiusKm, bearingDeg, project, lighting = 'day', opacity = 1, detail = 0.05 }) {
  const st = CLOUD_STYLES[style] ?? CLOUD_STYLES.cumulus, tall = heightScale(radiusKm), light = resolveLight(lighting), { puffs } = buildBody(st.body, seedOf(id) % 100000, st.rise * tall);
  const turn = ((bearingDeg ?? st.turn) * Math.PI) / 180, ax = Math.sin(turn), ay = -Math.cos(turn), top = st.rise * tall;
  const list = puffs.filter((p) => p.r > detail).map((p) => { const q = project([p.x * ax - p.y * ay, p.x * ay + p.y * ax, st.base * tall + p.z]); return q && { ...q, p }; }).filter(Boolean).sort((a, b) => b.depth - a.depth);
  const a = project([0, 0, 0.3]), b = project([light.dir[0] * 0.2, light.dir[1] * 0.2, 0.3 + light.dir[2] * 0.2]);
  if (!a || !b) return 0;
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1, lx = (b.x - a.x) / len, ly = (b.y - a.y) / len, tone = (v) => v.map((c) => 1 - Math.exp(-c * 1.05));
  g.save(); g.globalAlpha = opacity * st.alpha;
  for (const { x, y, scale, p } of list) {
    const r = p.r * scale * 1.12, h = Math.min(1, Math.max(0, p.z / top)), k = 0.25 + 0.75 * h, solid = (0.35 + 0.6 * density) * (1 - 0.62 * p.soft);
    const lit = tone(light.sun.map((s, i) => (s * 0.42 * k + light.sky[i] * 0.9) * st.tint[i])), dark = tone(light.sky.map((s, i) => (s * (0.55 + 0.5 * h) * (1 - 0.45 * st.shade * (1 - h)) + light.bounce[i] * 0.3) * st.tint[i]));
    const fill = g.createRadialGradient(x + lx * r * 0.45, y + ly * r * 0.45, r * 0.05, x, y, r);
    fill.addColorStop(0, css(lit, solid)); fill.addColorStop(0.55, css(lit.map((v, i) => v * 0.55 + dark[i] * 0.45), solid)); fill.addColorStop(0.86, css(dark, solid * 0.75)); fill.addColorStop(1, css(dark, 0));
    g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, r * Math.min(1.6, p.sx), r * Math.max(0.5, p.sz), 0, 0, Math.PI * 2); g.fill();
  }
  g.restore();
  return list.length;
}
