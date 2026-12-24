// Gezeichnete Symbole und Beschriftungen als 4×-Bilder. Keine Schrift- oder Bilddateien nötig,
// dadurch identisch auf Offline- und Netzgrundkarte.
const RATIO = 4;

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * RATIO); c.height = Math.ceil(h * RATIO);
  const g = c.getContext('2d');
  g.scale(RATIO, RATIO);
  return [c, g];
}
const pixels = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height);

/** Legt ein Bild einmalig an (nach Stilwechseln erneut) und gibt seine ID zurück. */
export function ensureImage(map, id, make) {
  if (!map.hasImage(id)) map.addImage(id, pixels(make()), { pixelRatio: RATIO });
  return id;
}

/** Beschriftungsplakette: erste Zeile fett, weitere klein; Akzentstreifen links. */
export function chip(lines, accent = '#d9b76a') {
  const font = (i) => `${i ? 500 : 700} ${i ? 10 : 11}px system-ui, sans-serif`;
  const probe = document.createElement('canvas').getContext('2d');
  const width = Math.max(...lines.map((t, i) => { probe.font = font(i); return probe.measureText(t).width; })) + 17;
  const height = lines.length * 13 + 7;
  const [c, g] = canvas(width, height);
  g.beginPath(); g.roundRect(0.5, 0.5, width - 1, height - 1, 6);
  g.fillStyle = 'rgba(8,19,31,0.88)'; g.fill(); g.strokeStyle = 'rgba(223,230,238,0.22)'; g.stroke();
  g.fillStyle = accent; g.beginPath(); g.roundRect(3, 4, 3, height - 8, 1.5); g.fill();
  g.textBaseline = 'middle';
  lines.forEach((t, i) => { g.font = font(i); g.fillStyle = i ? '#b7c6d8' : '#f1f5f9'; g.fillText(t, 11, 10.5 + i * 13); });
  return c;
}
export const chipImage = (map, lines, accent) => ensureImage(map, `pme-chip|${accent}|${lines.join('|')}`, () => chip(lines, accent));

/** Freistehender Name mit Saum (Ortsnamen, Ringzahlen). */
export function textImage(text, color, halo, size = 12) {
  const font = `600 ${size}px system-ui, sans-serif`;
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = font;
  const width = probe.measureText(text).width + 8, height = size + 8;
  const [c, g] = canvas(width, height);
  g.font = font; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 3.5;
  g.strokeStyle = halo; g.strokeText(text, 4, height / 2);
  g.fillStyle = color; g.fillText(text, 4, height / 2);
  return c;
}

/** Symbolgröße zoomabhängig: herausgezoomt kleiner, damit sich nichts stapelt. */
export const zoomSize = (size = 1, small = 0.6) => ['interpolate', ['linear'], ['zoom'], 5, ['*', small, size], 7.5, size];

/** Blitzsymbol in Altersfarbe mit dunkler Kontur und zartem Leuchten. */
export function boltIcon(color) {
  const [c, g] = canvas(24, 24);
  g.beginPath();
  [[13.5, 2], [6, 13.2], [11, 13.2], [9.5, 22], [18, 9.8], [12.8, 9.8], [16, 2]].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.shadowColor = color; g.shadowBlur = 14;
  g.lineJoin = 'round'; g.lineWidth = 2.4; g.strokeStyle = '#08131f'; g.stroke();
  g.shadowBlur = 0; g.fillStyle = color; g.fill();
  return c;
}

/** Pegel: Messlatte mit Wasserlinie in einer Raute – klar von Messpunkten unterscheidbar. */
export function gaugeIcon(known) {
  const [c, g] = canvas(24, 24);
  g.beginPath(); g.moveTo(12, 1.5); g.lineTo(22.5, 12); g.lineTo(12, 22.5); g.lineTo(1.5, 12); g.closePath();
  g.fillStyle = '#0b1c30'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = '#e8d39a'; g.stroke();
  g.strokeStyle = known ? '#5cc6f2' : '#8b949e'; g.lineCap = 'round'; g.lineWidth = 1.7;
  g.beginPath(); g.moveTo(9, 6.5); g.lineTo(9, 17); for (const y of [7.5, 10.5]) { g.moveTo(9, y); g.lineTo(13, y); }
  for (const y of [14, 17]) { g.moveTo(8, y); g.quadraticCurveTo(10.5, y - 2, 13, y); g.quadraticCurveTo(15, y + 1.6, 17, y); }
  g.stroke();
  return c;
}

const GLYPHS = {
  snow(g) { for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3; g.moveTo(-6 * Math.cos(a), -6 * Math.sin(a)); g.lineTo(6 * Math.cos(a), 6 * Math.sin(a)); } },
  frost(g) { for (let i = 0; i <= 6; i++) { const a = (i * Math.PI) / 3 - Math.PI / 2; g[i ? 'lineTo' : 'moveTo'](5.5 * Math.cos(a), 5.5 * Math.sin(a)); } g.moveTo(0, -2); g.lineTo(0, 2); g.moveTo(-2, 0); g.lineTo(2, 0); },
  ice(g) { for (const y of [-3, 2.5]) { g.moveTo(-6, y); g.quadraticCurveTo(-3, y - 3.5, 0, y); g.quadraticCurveTo(3, y + 3.5, 6, y); } },
  black_ice(g) { g.moveTo(0, -6.5); g.lineTo(6.5, 5); g.lineTo(-6.5, 5); g.closePath(); g.moveTo(0, -2); g.lineTo(0, 1); g.moveTo(0, 3); g.lineTo(0, 3.1); },
  fog(g) { for (const [y, a, b] of [[-4, -5, 4], [0, -6, 6], [4, -4, 5]]) { g.moveTo(a, y); g.lineTo(b, y); } },
  dry(g) { g.moveTo(-5, 0); g.lineTo(-1.5, 4); g.lineTo(5.5, -4); },
  unknown(g) { g.arc(0, 0, 1.5, 0, Math.PI * 2); },
};
/** Messpunkt: Messung = gefüllte Scheibe, Prognose = dunkle Scheibe mit gestricheltem Ring. */
export function conditionIcon(kind, color, forecast) {
  const [c, g] = canvas(24, 24);
  g.translate(12, 12);
  g.beginPath(); g.arc(0, 0, 10.5, 0, Math.PI * 2);
  g.fillStyle = forecast ? '#0b1c30' : color; g.fill();
  if (forecast) g.setLineDash([3.2, 2.4]);
  g.lineWidth = 1.8; g.strokeStyle = forecast ? color : '#08131f'; g.stroke(); g.setLineDash([]);
  g.beginPath(); (GLYPHS[kind] ?? GLYPHS.unknown)(g);
  g.lineWidth = 1.7; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = forecast ? color : '#08131f'; g.stroke();
  return c;
}

/** Schlanker Windpfeil (zeigt nach Norden, Drehung durch die Karte). */
export function windIcon() {
  const [c, g] = canvas(24, 24);
  const path = () => { g.beginPath(); g.moveTo(12, 3); g.lineTo(16.5, 11); g.lineTo(12.9, 9.6); g.lineTo(12.9, 20); g.lineTo(11.1, 20); g.lineTo(11.1, 9.6); g.lineTo(7.5, 11); g.closePath(); };
  path(); g.lineJoin = 'round'; g.lineWidth = 2.6; g.strokeStyle = 'rgba(8,19,31,0.85)'; g.stroke();
  path(); g.fillStyle = '#eef8ff'; g.fill();
  return c;
}
