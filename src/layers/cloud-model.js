// Gestaltungsparameter und Qualitätsstufen der stilisierten Wolken (ohne WebGL, testbar).
export const CLOUD_STYLES = Object.freeze({
  cumulus: { label: 'Haufenwolken', baseM: 4000, thicknessM: 9000, stretch: 1, soft: 0.50, alpha: 0.95, low: [0.47, 0.53, 0.63], high: [1, 1, 1] },
  veil: { label: 'Schleier', baseM: 8000, thicknessM: 2500, stretch: 2.6, soft: 0.46, alpha: 0.55, low: [0.72, 0.77, 0.86], high: [0.97, 0.98, 1] },
  storm: { label: 'Gewitterfront', baseM: 3000, thicknessM: 14000, stretch: 1.3, soft: 0.47, alpha: 1, low: [0.14, 0.17, 0.26], high: [0.78, 0.80, 0.88] },
});

export const CLOUD_TIERS = Object.freeze({
  low: { slices: 3, octaves: 3, shadow: false },
  medium: { slices: 7, octaves: 4, shadow: true },
  high: { slices: 14, octaves: 5, shadow: true },
});

export function cloudTier(quality, { cores = 4, memory = 4, width = 1024 } = {}) {
  if (CLOUD_TIERS[quality]) return CLOUD_TIERS[quality];
  if (cores <= 4 || memory <= 3) return CLOUD_TIERS.low;
  return width < 700 ? CLOUD_TIERS.medium : CLOUD_TIERS.high;
}

export const cloudViewFactor = (pitch) => 0.16 + 0.56 * Math.min(1, Math.max(0, (pitch - 10) / 45));

export function validateCloudAreas(data) {
  const areas = data?.areas ?? [];
  for (const a of areas) {
    if (!Array.isArray(a.center) || !(a.radiusKm > 0)) throw new TypeError('Wolkengebiet braucht center und radiusKm');
    if (['heightM', 'thicknessM', 'topM', 'baseM'].some((k) => k in a)) throw new TypeError('Wolkenhöhen sind hier nicht zulässig: die Darstellung ist stilisiert');
  }
  return areas.map((a) => ({ center: a.center, radiusKm: a.radiusKm, density: Math.min(1, Math.max(0, a.density ?? 0.6)) }));
}
