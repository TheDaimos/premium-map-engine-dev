// Gestaltungsparameter und Qualitätsstufen der stilisierten Wolken (ohne WebGL, testbar).
export const CLOUD_STYLES = Object.freeze({
  cumulus: { label: 'Haufenwolken', baseM: 7000, thicknessM: 15000, stretch: 1, cover: 0.82, anvil: 0, alpha: 0.96, low: [0.40, 0.47, 0.60], high: [1, 1, 1] },
  veil: { label: 'Schleier', baseM: 12000, thicknessM: 5000, stretch: 2.8, cover: 0.82, anvil: 0, alpha: 0.6, low: [0.70, 0.76, 0.87], high: [0.98, 0.99, 1] },
  storm: { label: 'Gewitterfront', baseM: 8000, thicknessM: 26000, stretch: 1.15, cover: 0.9, anvil: 1, alpha: 1, low: [0.09, 0.11, 0.19], high: [0.90, 0.91, 0.96] },
});

/** scale: Rechenauflösung relativ zu CSS-Pixeln; steps/light: Schritte entlang Blick und Sonne. */
export const CLOUD_TIERS = Object.freeze({
  low: { scale: 0.4, steps: 28, light: 3 },
  medium: { scale: 0.6, steps: 44, light: 4 },
  high: { scale: 0.9, steps: 72, light: 6 },
});

export function lowerTier(tier, steps = 1) {
  const order = [CLOUD_TIERS.low, CLOUD_TIERS.medium, CLOUD_TIERS.high];
  return order[Math.max(0, order.indexOf(tier) - steps)];
}

export function cloudTier(quality, { cores = 4, memory = 4, width = 1024 } = {}) {
  if (CLOUD_TIERS[quality]) return CLOUD_TIERS[quality];
  if (cores <= 4 || memory <= 3) return CLOUD_TIERS.low;
  return width < 700 ? CLOUD_TIERS.medium : CLOUD_TIERS.high;
}

export const cloudViewFactor = (pitch) => 0.16 + 0.7 * Math.min(1, Math.max(0, (pitch - 10) / 45));

/** Nah herangezoomt treten die Wolken zurück, damit Straßen, Orte und Gefahren lesbar bleiben. */
export const cloudZoomFactor = (zoom) => 1 - 0.65 * Math.min(1, Math.max(0, (zoom - 7.4) / 2.2));

export function validateCloudAreas(data) {
  const areas = data?.areas ?? [];
  for (const a of areas) {
    if (!Array.isArray(a.center) || !(a.radiusKm > 0)) throw new TypeError('Wolkengebiet braucht center und radiusKm');
    if (['heightM', 'thicknessM', 'topM', 'baseM'].some((k) => k in a)) throw new TypeError('Wolkenhöhen sind hier nicht zulässig: die Darstellung ist stilisiert');
  }
  return areas.map((a) => ({ center: a.center, radiusKm: a.radiusKm, density: Math.min(1, Math.max(0, a.density ?? 0.6)) }));
}
