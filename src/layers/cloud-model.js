// Gestaltungsparameter, Licht und Qualitätsstufen der stilisierten Wolken (ohne WebGL, testbar).
// Die Wolkenarten sind GRAFISCHE PROFILE. Sie werden gewählt, nie aus Wetterdaten abgeleitet; Höhen sind Gestaltung.
const style = (o) => Object.freeze({ baseM: 7000, thicknessM: 12000, freq: 1.12, stretch: [1, 1], cover: 0.84, tower: 0.6, anvil: 0, cells: 0, soft: 0, detail: 0.72, dark: 0.25, k: 34, alpha: 0.96, low: [0.42, 0.49, 0.62], high: [1, 1, 1], ...o });
export const CLOUD_STYLES = Object.freeze({
  cumulus: style({ label: 'Cumulus (Haufenwolken)', baseM: 7000, thicknessM: 15000, tower: 0.75, detail: 0.85 }),
  storm: style({ label: 'Cumulonimbus (Gewitter)', baseM: 6500, thicknessM: 29000, freq: 1.0, cover: 0.95, tower: 0.85, anvil: 1, detail: 0.78, dark: 0.82, k: 44, alpha: 1, low: [0.21, 0.25, 0.34], high: [0.98, 0.98, 1] }),
  stratus: style({ label: 'Stratus (Schichtwolken)', baseM: 5000, thicknessM: 3600, freq: 0.7, cover: 0.98, tower: 0.08, soft: 0.8, detail: 0.3, dark: 0.35, k: 46, alpha: 0.9, low: [0.50, 0.55, 0.63], high: [0.90, 0.92, 0.95] }),
  stratocumulus: style({ label: 'Stratocumulus', baseM: 6000, thicknessM: 5200, freq: 1.7, cover: 0.93, tower: 0.25, cells: 0.35, detail: 0.6, dark: 0.35, k: 48, low: [0.45, 0.51, 0.62], high: [0.98, 0.98, 1] }),
  nimbostratus: style({ label: 'Nimbostratus (Regenschicht)', baseM: 4800, thicknessM: 11000, freq: 0.75, cover: 1, tower: 0.2, soft: 0.6, detail: 0.35, dark: 0.75, k: 42, alpha: 0.98, low: [0.27, 0.31, 0.40], high: [0.78, 0.81, 0.87] }),
  altocumulus: style({ label: 'Altocumulus (Schäfchen)', baseM: 13000, thicknessM: 3000, freq: 2.1, cover: 0.88, tower: 0, cells: 1, detail: 0.28, dark: 0.12, k: 60, alpha: 0.9, low: [0.60, 0.66, 0.78], high: [1, 1, 1] }),
  veil: style({ label: 'Cirrus (Schleier)', baseM: 17000, thicknessM: 3200, freq: 1.6, stretch: [0.32, 2.3], cover: 0.80, tower: 0, soft: 0.5, detail: 0.95, dark: 0, k: 26, alpha: 0.62, low: [0.74, 0.80, 0.90], high: [1, 1, 1] }),
  front: style({ label: 'Frontbewölkung', baseM: 5500, thicknessM: 17000, freq: 1.05, cover: 0.98, tower: 0.55, anvil: 0.25, soft: 0.25, detail: 0.7, dark: 0.6, k: 40, alpha: 1, low: [0.29, 0.34, 0.45], high: [0.96, 0.97, 1] }),
});

/** scale: Rechenauflösung relativ zu CSS-Pixeln; steps/light: Schritte entlang Blick und Sonne; pixels: Obergrenze des Bildpuffers; areas: höchstens gerechnete Gebiete. */
export const CLOUD_TIERS = Object.freeze({
  eco: { scale: 0.3, steps: 20, light: 2, pixels: 180000, areas: 3 },
  low: { scale: 0.42, steps: 30, light: 3, pixels: 340000, areas: 4 },
  medium: { scale: 0.6, steps: 46, light: 4, pixels: 700000, areas: 6 },
  high: { scale: 0.85, steps: 70, light: 5, pixels: 1400000, areas: 8 },
  ultra: { scale: 1, steps: 104, light: 7, pixels: 2600000, areas: 10 },
});
export const QUALITY_LEVELS = Object.freeze({ auto: 'Automatisch (gemessen)', eco: 'Eco', low: 'Sparsam', medium: 'Mittel', high: 'Hoch', ultra: 'Ultra' });

/** Eine oder mehrere Stufen sparsamer, z. B. während der Kamerabewegung. */
export function lowerTier(tier, steps = 1) {
  const order = [CLOUD_TIERS.low, CLOUD_TIERS.medium, CLOUD_TIERS.high, CLOUD_TIERS.ultra], at = order.indexOf(tier);
  return at < 0 ? tier : order[Math.max(0, at - steps)];
}

/** Puffergröße: gewünschte Auflösung, begrenzt durch das Pixelbudget der Stufe. */
export function bufferSize(cssWidth, cssHeight, tier) {
  const k = Math.min(tier.scale, Math.sqrt(tier.pixels / Math.max(1, cssWidth * cssHeight)));
  return [Math.max(2, Math.round(cssWidth * k)), Math.max(2, Math.round(cssHeight * k))];
}

/** Große Bildanteile bekommen weniger Schritte, damit mehrere große Wolkengebiete das Budget nicht sprengen. */
export function stepBudget(rois, tier) {
  const total = rois.reduce((n, r) => n + r, 0), k = Math.min(1, (tier.pixels * 1.3) / Math.max(1, total));
  return Math.max(12, Math.round(tier.steps * k));
}

const LIGHT = (label, altitude, azimuth, sun, sky, ground) => Object.freeze({ label, altitude, azimuth, sun, sky, ground });
/** Lichtstimmungen: reine Gestaltung, ohne Einfluss auf Wetterdaten und Fachfarben. */
export const LIGHT_PROFILES = Object.freeze({
  day: LIGHT('Tag', 44, 241, [1, 0.965, 0.90], [1, 1, 1], 1),
  dusk: LIGHT('Dämmerung', 14, 292, [1.08, 0.72, 0.50], [0.62, 0.58, 0.74], 0.75),
  night: LIGHT('Nacht', 38, 150, [0.33, 0.39, 0.55], [0.26, 0.31, 0.45], 0.45),
  storm: LIGHT('Gewitter', 36, 241, [0.93, 0.94, 0.97], [0.71, 0.75, 0.82], 0.85),
  overcast: LIGHT('Bedeckt', 68, 200, [0.50, 0.53, 0.58], [0.92, 0.95, 1], 0.8),
});
const RAD = Math.PI / 180;
/** Lichtquelle in Kartenachsen (x Ost, y Süd, z oben). sun = optional gelieferte Sonnenposition der Anwendung. */
export function resolveLight(profile = 'day', sun = null) {
  let p = LIGHT_PROFILES[profile] ?? LIGHT_PROFILES.day;
  if (sun && Number.isFinite(sun.altitudeDeg) && Number.isFinite(sun.azimuthDeg)) {
    const base = profile === 'storm' || profile === 'overcast' ? p : sun.altitudeDeg > 14 ? LIGHT_PROFILES.day : sun.altitudeDeg > -4 ? LIGHT_PROFILES.dusk : LIGHT_PROFILES.night;
    p = sun.altitudeDeg > -4 ? { ...base, altitude: sun.altitudeDeg, azimuth: sun.azimuthDeg } : base; // nachts bleibt das gestaltete Mondlicht
  }
  const alt = Math.max(12, p.altitude) * RAD, az = p.azimuth * RAD; // sehr flaches Licht gäbe endlose Schatten
  return { ...p, dir: [Math.sin(az) * Math.cos(alt), -Math.cos(az) * Math.cos(alt), Math.sin(alt)] };
}

export const cloudViewFactor = (pitch) => 0.16 + 0.76 * Math.min(1, Math.max(0, (pitch - 10) / 40));

/** Nah herangezoomt treten die Wolken zurück, damit Straßen, Orte und Gefahren lesbar bleiben. */
export const cloudZoomFactor = (zoom) => 1 - 0.65 * Math.min(1, Math.max(0, (zoom - 7.9) / 2.2));

export function validateCloudAreas(data) {
  const areas = data?.areas ?? [];
  for (const a of areas) {
    if (!Array.isArray(a.center) || !(a.radiusKm > 0)) throw new TypeError('Wolkengebiet braucht center und radiusKm');
    if (['heightM', 'thicknessM', 'topM', 'baseM'].some((k) => k in a)) throw new TypeError('Wolkenhöhen sind hier nicht zulässig: die Darstellung ist stilisiert');
    if (a.style !== undefined && !CLOUD_STYLES[a.style]) throw new TypeError(`Unbekannte Wolkenart: ${a.style}`);
  }
  return areas.map((a) => ({ center: a.center, radiusKm: a.radiusKm, density: Math.min(1, Math.max(0, a.density ?? 0.6)), ...(a.style ? { style: a.style } : {}), ...(Number.isFinite(a.bearingDeg) ? { bearingDeg: a.bearingDeg } : {}) }));
}

/**
 * Niederschlagsvorhänge: 8-Bit-Bild der gelieferten Rate. Ohne Raster, ohne Abdeckung oder unter der Messschwelle
 * bleibt es leer – ein Vorhang ohne belegten Niederschlag ist nicht möglich.
 */
export function curtainImage(grid) {
  if (!grid || grid.unit !== 'mm/h' || grid.values?.length !== grid.width * grid.height) return null;
  const data = new Uint8Array(grid.width * grid.height);
  let wet = 0;
  for (let i = 0; i < data.length; i++) {
    const v = grid.values[i];
    if (v === null || v === undefined || !(v >= 0.5)) continue;
    data[i] = Math.round(Math.min(1, Math.log2(1 + v) / Math.log2(51)) * 255); wet++;
  }
  return wet ? { width: grid.width, height: grid.height, data, west: grid.west, east: grid.east, south: grid.south, north: grid.north } : null;
}
