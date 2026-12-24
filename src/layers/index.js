// Registrierung der eingebauten Layertypen. Wolken brauchen MapLibre und werden separat registriert.
import { precipitationLayer } from './raster-field.js';
import { warningsLayer } from './warnings.js';
import { sectionsLayer, gaugesLayer } from './hydrology.js';
import { lightningLayer } from './lightning.js';
import { pointsLayer, motionLayer } from './points.js';
import { synopticLayer } from './synoptic.js';
import { trackLayer } from './track.js';
import { windArrowsLayer, windFlowLayer } from './wind.js';

export const LAYER_TYPES = Object.freeze({
  precipitation: precipitationLayer, warnings: warningsLayer, 'water-sections': sectionsLayer, gauges: gaugesLayer,
  lightning: lightningLayer, points: pointsLayer, motion: motionLayer, 'wind-arrows': windArrowsLayer, 'wind-flow': windFlowLayer,
  synoptic: synopticLayer, track: trackLayer,
});
