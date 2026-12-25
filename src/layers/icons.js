// Gezeichnete Symbole und Beschriftungen als 4×-Bilder. Keine Schrift- oder Bilddateien nötig,
// dadurch identisch auf Offline- und Netzgrundkarte.
const RATIO = 4;

function canvas(w, h, ratio = RATIO) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * ratio); c.height = Math.ceil(h * ratio);
  const g = c.getContext('2d');
  g.scale(ratio, ratio);
  return [c, g];
}
const pixels = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height);

/** Legt ein Bild einmalig an (nach Stilwechseln erneut) und gibt seine ID zurück. */
export function ensureImage(map, id, make, ratio = RATIO) {
  if (!map.hasImage(id)) map.addImage(id, pixels(make()), { pixelRatio: ratio });
  return id;
}

/** Gefahrenzeichen, 16×16, Strichzeichnung. */
const HAZARDS = {
  thunderstorm(g) { g.moveTo(9.5, 1.5); g.lineTo(4.5, 9); g.lineTo(8, 9); g.lineTo(6.5, 14.5); g.lineTo(11.8, 6.6); g.lineTo(8.3, 6.6); g.closePath(); },
  rain(g) { cloud(g); for (const x of [5, 8, 11]) { g.moveTo(x + 0.6, 10.8); g.lineTo(x - 0.6, 14); } },
  wind(g) { g.moveTo(1.5, 6); g.lineTo(9.5, 6); g.arc(9.5, 4, 2, Math.PI / 2, -Math.PI, true); g.moveTo(1.5, 9); g.lineTo(12.5, 9); g.arc(12.5, 11, 2, -Math.PI / 2, Math.PI, false); g.moveTo(1.5, 12); g.lineTo(7, 12); },
  snow(g) { for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3 + Math.PI / 2; g.moveTo(8 - 6 * Math.cos(a), 8 - 6 * Math.sin(a)); g.lineTo(8 + 6 * Math.cos(a), 8 + 6 * Math.sin(a)); } g.moveTo(6, 3.6); g.lineTo(8, 5); g.lineTo(10, 3.6); g.moveTo(6, 12.4); g.lineTo(8, 11); g.lineTo(10, 12.4); },
  ice(g) { for (const y of [6, 11]) { g.moveTo(2, y); g.quadraticCurveTo(5, y - 3.6, 8, y); g.quadraticCurveTo(11, y + 3.6, 14, y); } },
  black_ice(g) { g.moveTo(8, 1.8); g.lineTo(14.4, 13.5); g.lineTo(1.6, 13.5); g.closePath(); g.moveTo(8, 6); g.lineTo(8, 9.4); g.moveTo(8, 11.4); g.lineTo(8, 11.5); },
  freezing_rain(g) { cloud(g); g.moveTo(5.4, 10.8); g.lineTo(4.4, 14); g.moveTo(10.5, 10.6); g.lineTo(10.5, 14.4); g.moveTo(8.9, 11.6); g.lineTo(12.1, 13.4); g.moveTo(12.1, 11.6); g.lineTo(8.9, 13.4); },
  fog(g) { for (const [y, a, b] of [[4, 4, 13], [7, 2, 12], [10, 4, 14], [13, 3, 11]]) { g.moveTo(a, y); g.lineTo(b, y); } },
  frost(g) { g.moveTo(6, 9.4); g.lineTo(6, 3.4); g.arc(7.6, 3.4, 1.6, Math.PI, 0); g.lineTo(9.2, 9.4); g.arc(7.6, 11.6, 2.7, -0.9, Math.PI + 0.9); g.moveTo(11.5, 4); g.lineTo(14, 4); g.moveTo(12.7, 2.7); g.lineTo(12.7, 5.3); },
  heat(g) { g.arc(8, 8, 3, 0, Math.PI * 2); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; g.moveTo(8 + 4.7 * Math.cos(a), 8 + 4.7 * Math.sin(a)); g.lineTo(8 + 6.5 * Math.cos(a), 8 + 6.5 * Math.sin(a)); } },
  flood(g) { g.moveTo(3, 7); g.lineTo(8, 2.4); g.lineTo(13, 7); g.moveTo(4.6, 5.8); g.lineTo(4.6, 8.6); g.moveTo(11.4, 5.8); g.lineTo(11.4, 8.6); waves(g, 11); waves(g, 14); },
  storm_surge(g) { g.moveTo(1.5, 12); g.bezierCurveTo(5, 12, 5, 3, 10.5, 3); g.bezierCurveTo(14, 3, 14.5, 7, 11.5, 7.4); g.bezierCurveTo(9.6, 7.6, 9.4, 5.8, 10.6, 5.6); g.moveTo(10, 7.2); g.bezierCurveTo(10, 11, 13, 12, 14.8, 12); waves(g, 14.6); },
  other(g) { g.arc(8, 8, 6, 0, Math.PI * 2); g.moveTo(8, 4.8); g.lineTo(8, 8.8); g.moveTo(8, 11); g.lineTo(8, 11.1); },
};
function cloud(g) { g.moveTo(4.6, 8.6); g.arc(4.6, 6.4, 2.2, Math.PI / 2, -Math.PI / 2); g.arc(8, 4.7, 2.9, -2.6, -0.4); g.arc(11.4, 6.5, 2.1, -1.4, Math.PI / 2); g.closePath(); }
function waves(g, y) { g.moveTo(1.5, y); for (const x of [1.5, 5.8, 10.1]) { g.quadraticCurveTo(x + 1.1, y - 1.7, x + 2.15, y); g.quadraticCurveTo(x + 3.2, y + 1.7, x + 4.3, y); } }

/** Beschriftungsplakette: erste Zeile fett, weitere klein; Akzentstreifen links, wahlweise mit Gefahrenzeichen. */
export function chip(lines, accent = '#d9b76a', hazard = null) {
  const font = (i) => `${i ? 500 : 700} ${i ? 10 : 11}px system-ui, sans-serif`, left = hazard ? 29 : 11;
  const probe = document.createElement('canvas').getContext('2d');
  const width = Math.max(...lines.map((t, i) => { probe.font = font(i); return probe.measureText(t).width; })) + left + 7;
  const height = lines.length * 13 + 7;
  const [c, g] = canvas(width, height);
  g.beginPath(); g.roundRect(0.5, 0.5, width - 1, height - 1, 7);
  const glass = g.createLinearGradient(0, 0, 0, height);
  glass.addColorStop(0, 'rgba(17,32,50,0.92)'); glass.addColorStop(1, 'rgba(6,14,24,0.94)');
  g.fillStyle = glass; g.fill(); g.strokeStyle = 'rgba(223,230,238,0.24)'; g.stroke();
  g.fillStyle = accent; g.beginPath(); g.roundRect(3, 4, 3, height - 8, 1.5); g.fill();
  if (hazard) {
    g.save(); g.translate(9.5, height / 2 - 8); g.beginPath(); (HAZARDS[hazard] ?? HAZARDS.other)(g);
    g.strokeStyle = accent; g.lineWidth = 1.5; g.lineCap = g.lineJoin = 'round'; g.stroke();
    if (hazard === 'thunderstorm') { g.fillStyle = accent; g.fill(); }
    g.restore();
  }
  g.textBaseline = 'middle';
  lines.forEach((t, i) => { g.font = font(i); g.fillStyle = i ? '#b7c6d8' : '#f1f5f9'; g.fillText(t, left, 10.5 + i * 13); });
  return c;
}
export const chipImage = (map, lines, accent, hazard = null) => ensureImage(map, `pme-chip|${accent}|${hazard ?? ''}|${lines.join('|')}`, () => chip(lines, accent, hazard));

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

export const WIND_RATIO = 6; // bis 1,3-fach (Sturm) gezeigt: auch dann noch über 4 Bildpunkte je CSS-Pixel
/** Schlanker Windpfeil (zeigt nach Norden, Drehung durch die Karte). */
export function windIcon() {
  const [c, g] = canvas(24, 24, WIND_RATIO);
  const path = () => { g.beginPath(); g.moveTo(12, 3); g.lineTo(16.5, 11); g.lineTo(12.9, 9.6); g.lineTo(12.9, 20); g.lineTo(11.1, 20); g.lineTo(11.1, 9.6); g.lineTo(7.5, 11); g.closePath(); };
  path(); g.lineJoin = 'round'; g.lineWidth = 2.6; g.strokeStyle = 'rgba(8,19,31,0.85)'; g.stroke();
  path(); g.fillStyle = '#eef8ff'; g.fill();
  return c;
}

/** Legendenbild eines Clusters (gleicher Aufbau wie auf der Karte, vereinfacht). */
export function clusterSwatch(color) {
  const [c, g] = canvas(24, 24);
  g.beginPath(); g.arc(12, 12, 7.5, 0, Math.PI * 2);
  const fill = g.createRadialGradient(10, 9, 1, 12, 12, 9);
  fill.addColorStop(0, `${color}88`); fill.addColorStop(0.7, '#0a0d12'); fill.addColorStop(1, '#06080c');
  g.shadowColor = color; g.shadowBlur = 16; g.fillStyle = fill; g.fill(); g.shadowBlur = 0;
  g.lineWidth = 1.2; g.strokeStyle = color; g.stroke();
  return c;
}

/** Windfieder: Schaft zeigt zur Herkunft (nach oben), Striche auf der Seite tieferen Drucks. south = Südhalbkugel, gespiegelt. */
export function barbIcon({ calm, flags, full, half }, color, halo, south = false) {
  const [c, g] = canvas(44, 44);
  g.translate(22, 22); if (south) g.scale(-1, 1);
  g.beginPath();
  if (calm) g.arc(0, 0, 3.6, 0, Math.PI * 2);
  else {
    // Wind aus Norden: Schaft nach oben, auf der Nordhalbkugel liegen die Striche in Windrichtung gesehen links, also östlich.
    g.moveTo(0, 0); g.lineTo(0, -19);
    let y = -19;
    for (let i = 0; i < flags; i++) { g.moveTo(0, y); g.lineTo(8.5, y + 1.6); g.lineTo(0, y + 4.4); g.closePath(); y += 5.2; }
    if (flags) y += 0.6;
    for (let i = 0; i < full; i++) { g.moveTo(0, y); g.lineTo(8.5, y - 3); y += 3.4; }
    if (half) { if (!flags && !full) y += 3.4; g.moveTo(0, y); g.lineTo(4.4, y - 1.6); }
  }
  g.lineJoin = g.lineCap = 'round';
  g.lineWidth = 3.6; g.strokeStyle = halo; g.stroke();
  g.lineWidth = 1.35; g.strokeStyle = color; g.stroke();
  if (flags) { g.fillStyle = color; g.fill(); }
  if (!calm) { g.beginPath(); g.arc(0, 0, 1.7, 0, Math.PI * 2); g.fillStyle = color; g.fill(); }
  return c;
}

/** Hoch-/Tiefzentrum: Buchstabe mit Serifen, darunter der Druckwert; abgeleitete Zentren tragen einen dünnen Unterstrich. */
export function pressureIcon(letter, value, color, halo, derived) {
  const [c, g] = canvas(58, 54), line = (text, font, y, w) => { g.font = font; g.lineWidth = w; g.strokeStyle = halo; g.strokeText(text, 29, y); g.fillStyle = color; g.fillText(text, 29, y); };
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  line(letter, '700 33px Georgia, "Noto Serif", "DejaVu Serif", serif', 19, 5);
  if (value !== null) line(String(Math.round(value)), '600 12px system-ui, sans-serif', 43, 4);
  if (derived) { g.strokeStyle = color; g.lineWidth = 1; g.setLineDash([2.5, 2]); g.beginPath(); g.moveTo(17, 51.5); g.lineTo(41, 51.5); g.stroke(); }
  return c;
}
