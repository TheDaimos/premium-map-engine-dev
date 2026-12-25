// Gestaltungsparameter, Licht und Qualitätsstufen der stilisierten Wolken (ohne WebGL, testbar).
// Die Wolkenarten sind GRAFISCHE PROFILE. Sie werden gewählt, nie aus Wetterdaten abgeleitet; Höhen sind Gestaltung.
// base/rise in Gebietsradien (Gestaltung), k = Dichte, relief = Stärke der Blumenkohl-Struktur, puff = Fülle faseriger Teile, high = hohe Bewölkung ohne Niederschlagsvorhang.
const style = (o) => Object.freeze({ body: 'cumulus', base: 0.15, rise: 0.55, k: 78, relief: 1, fine: 1, puff: 0, high: false, alpha: 1, turn: 75, shade: 0.5, tint: [1, 1, 1], ...o });
export const CLOUD_STYLES = Object.freeze({
  cumulus: style({ label: 'Cumulus (Haufenwolken)', body: 'cumulus', base: 0.17, rise: 0.60 }),
  broken: style({ label: 'Aufgelockerte Quellwolken', body: 'broken', base: 0.14, rise: 0.34 }),
  storm: style({ label: 'Cumulonimbus (Gewitter)', body: 'storm', base: 0.23, rise: 0.86, k: 92, shade: 1 }),
  showers: style({ label: 'Schauerkomplex', body: 'showers', base: 0.20, rise: 0.60, k: 84, shade: 0.85 }),
  front: style({ label: 'Frontbewölkung', body: 'front', base: 0.18, rise: 0.52, k: 84, shade: 0.8, turn: 90 }),
  nimbostratus: style({ label: 'Nimbostratus (Regenschicht)', body: 'nimbostratus', base: 0.11, rise: 0.28, k: 46, relief: 0.7, fine: 0.6, shade: 0.9, tint: [0.62, 0.66, 0.73] }),
  stratus: style({ label: 'Stratus (Schichtwolken)', body: 'stratus', base: 0.09, rise: 0.13, k: 44, puff: 0.01, relief: 0.55, fine: 0.45, shade: 0.3, alpha: 0.94, tint: [0.92, 0.95, 0.98] }),
  stratocumulus: style({ label: 'Stratocumulus', body: 'stratocumulus', base: 0.12, rise: 0.16, k: 70, relief: 0.8, shade: 0.4 }),
  altocumulus: style({ label: 'Altocumulus (Schäfchen)', body: 'altocumulus', base: 0.40, rise: 0.10, k: 95, puff: 0.03, high: true, relief: 0.42, fine: 0.6, shade: 0.12, alpha: 0.94 }),
  veil: style({ label: 'Cirrus (Schleier)', body: 'veil', base: 0.50, rise: 0.16, k: 40, puff: 0.032, high: true, relief: 0.4, fine: 0.8, shade: 0, alpha: 0.85, turn: 65 }),
});

/** Sehr große Gebiete wachsen in der Darstellung nicht unbegrenzt in die Höhe. */
export const heightScale = (radiusKm) => Math.round(Math.min(1, 80 / radiusKm) * 20) / 20 || 0.05;

/** scale: Rechenauflösung relativ zu CSS-Pixeln; steps: Schritte je Sehstrahl; light: Nahschatten-Proben; pixels: Obergrenze des Bildpuffers; areas: höchstens gerechnete Gebiete; size: Zellen des Wolkenkörpers; refine: Bilder, die eine ruhende Ansicht verfeinern. */
export const CLOUD_TIERS = Object.freeze({
  eco: { scale: 0.4, steps: 30, light: 0, pixels: 200000, areas: 10, size: 80, refine: 4 },
  low: { scale: 0.55, steps: 42, light: 1, pixels: 400000, areas: 10, size: 96, refine: 6 },
  medium: { scale: 0.8, steps: 64, light: 1, pixels: 850000, areas: 12, size: 112, refine: 8 },
  high: { scale: 1.1, steps: 92, light: 2, pixels: 1800000, areas: 14, size: 128, refine: 10 },
  ultra: { scale: 1.75, steps: 132, light: 2, pixels: 4200000, areas: 16, size: 144, refine: 14 },
});
export const QUALITY_LEVELS = Object.freeze({ auto: 'Automatisch (gemessen)', eco: 'Eco', low: 'Sparsam', medium: 'Mittel', high: 'Hoch', ultra: 'Ultra' });

/** Eine oder mehrere Stufen sparsamer, z. B. während der Kamerabewegung. */
export function lowerTier(tier, steps = 1) {
  const order = [CLOUD_TIERS.low, CLOUD_TIERS.medium, CLOUD_TIERS.high, CLOUD_TIERS.ultra], at = order.indexOf(tier);
  return at < 0 ? tier : order[Math.max(0, at - steps)];
}

/** Puffergröße: gewünschte Auflösung, begrenzt durch das Pixelbudget der Stufe. */
export function bufferSize(cssWidth, cssHeight, tier, dpr = 1) {
  const k = Math.min(tier.scale, Math.max(1, dpr), Math.sqrt(tier.pixels / Math.max(1, cssWidth * cssHeight)));
  return [Math.max(2, Math.round(cssWidth * k)), Math.max(2, Math.round(cssHeight * k))];
}

/** Große Bildanteile bekommen weniger Schritte, damit mehrere große Wolkengebiete das Budget nicht sprengen. */
export function stepBudget(rois, tier) {
  const total = rois.reduce((n, r) => n + r, 0), k = Math.min(1, (tier.pixels * 1.3) / Math.max(1, total));
  return Math.max(12, Math.round(tier.steps * k));
}

const LIGHT = (label, altitude, azimuth, sun, sky, ground, bounce, haze) => Object.freeze({ label, altitude, azimuth, sun, sky, ground, bounce, haze });
/** Lichtstimmungen: reine Gestaltung, ohne Einfluss auf Wetterdaten und Fachfarben. sun/sky/bounce = Leuchtdichten, ground = Bodenschatten. */
export const LIGHT_PROFILES = Object.freeze({
  day: LIGHT('Tag', 42, 236, [2.05, 1.95, 1.78], [0.30, 0.39, 0.54], 1, [0.16, 0.17, 0.17], [0.62, 0.72, 0.84]),
  golden: LIGHT('Goldenes Licht', 21, 246, [3.05, 1.98, 1.02], [0.20, 0.28, 0.46], 0.95, [0.13, 0.11, 0.10], [0.62, 0.52, 0.46]),
  dusk: LIGHT('Dämmerung', 12, 262, [2.65, 1.35, 0.70], [0.19, 0.20, 0.36], 0.75, [0.10, 0.07, 0.09], [0.36, 0.27, 0.36]),
  night: LIGHT('Nacht', 40, 150, [0.25, 0.31, 0.45], [0.042, 0.056, 0.095], 0.5, [0.018, 0.022, 0.036], [0.04, 0.06, 0.11]),
  storm: LIGHT('Gewitter', 33, 236, [1.85, 1.72, 1.55], [0.24, 0.29, 0.38], 0.95, [0.07, 0.08, 0.10], [0.34, 0.40, 0.48]),
  overcast: LIGHT('Bedeckt', 64, 200, [0.85, 0.88, 0.92], [0.56, 0.61, 0.68], 0.7, [0.17, 0.18, 0.19], [0.62, 0.67, 0.72]),
});
const RAD = Math.PI / 180;
/** Lichtquelle in Kartenachsen (x Ost, y Süd, z oben). sun = optional gelieferte Sonnenposition der Anwendung. */
export function resolveLight(profile = 'day', sun = null) {
  let p = LIGHT_PROFILES[profile] ?? LIGHT_PROFILES.day;
  if (sun && Number.isFinite(sun.altitudeDeg) && Number.isFinite(sun.azimuthDeg)) {
    const base = profile === 'storm' || profile === 'overcast' ? p : sun.altitudeDeg > 26 ? LIGHT_PROFILES.day : sun.altitudeDeg > 7 ? LIGHT_PROFILES.golden : sun.altitudeDeg > -4 ? LIGHT_PROFILES.dusk : LIGHT_PROFILES.night;
    p = sun.altitudeDeg > -4 ? { ...base, altitude: sun.altitudeDeg, azimuth: sun.azimuthDeg } : base; // nachts bleibt das gestaltete Mondlicht
  }
  const alt = Math.max(12, p.altitude) * RAD, az = p.azimuth * RAD; // sehr flaches Licht gäbe endlose Schatten
  return { ...p, dir: [Math.sin(az) * Math.cos(alt), -Math.cos(az) * Math.cos(alt), Math.sin(alt)] };
}

/** presence hebt die Mindestdeckung an, z. B. 1 in der Ansicht „Storm 3D“; sonst treten Wolken in der Draufsicht zurück. */
export const cloudViewFactor = (pitch, presence = 0) => Math.max(Math.min(1, presence), 0.16 + 0.84 * Math.min(1, Math.max(0, (pitch - 10) / 40)));

/** Nah herangezoomt treten die Wolken zurück, damit Straßen, Orte und Gefahren lesbar bleiben. */
export const cloudZoomFactor = (zoom) => 1 - 0.65 * Math.min(1, Math.max(0, (zoom - 7.9) / 2.2));

export function validateCloudAreas(data) {
  const areas = data?.areas ?? [];
  for (const a of areas) {
    if (!Array.isArray(a.center) || !a.center.every(Number.isFinite) || !(a.radiusKm > 0 && a.radiusKm < 2000)) throw new TypeError('Wolkengebiet braucht center und radiusKm');
    if (['heightM', 'thicknessM', 'topM', 'baseM'].some((k) => k in a)) throw new TypeError('Wolkenhöhen sind hier nicht zulässig: die Darstellung ist stilisiert');
    if (a.style !== undefined && !CLOUD_STYLES[a.style]) throw new TypeError(`Unbekannte Wolkenart: ${a.style}`);
  }
  const seen = new Set();
  for (const a of areas) if (a.id !== undefined) { if (seen.has(a.id)) throw new TypeError(`Wolkengebiet doppelt: ${a.id}`); seen.add(a.id); }
  return areas.map((a, i) => ({ id: String(a.id ?? `#${i}`), center: a.center, radiusKm: a.radiusKm, density: Math.min(1, Math.max(0, a.density ?? 0.6)), ...(a.style ? { style: a.style } : {}), ...(Number.isFinite(a.bearingDeg) ? { bearingDeg: a.bearingDeg } : {}) }));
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
