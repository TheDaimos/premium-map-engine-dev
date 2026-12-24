// Adapter: wandeln Anwendungsdaten in PME-Layerdaten. Keine Abrufe, keine Bewertung.
// Die WeatherRouter-Formen sind noch NICHT an echten Antworten geprüft (siehe docs/ADAPTER.md).
import { feature, featureCollection, assertLngLat } from '../core/geo.js';
import { normalizeMeta } from '../core/contract.js';

/** Stationsliste [{lat,lon,...}] -> Punkt-FeatureCollection. */
export function stationsToPoints(list = [], semantics = 'observation') {
  return featureCollection(list.filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lon))
    .map((s, i) => { const { lat, lon, ...rest } = s; return feature({ type: 'Point', coordinates: assertLngLat([lon, lat]) }, { semantics, ...rest }, i); }));
}

/** Rate aus 10-Minuten-Summe nur ausdrücklich und benannt umrechnen. */
export function mmPer10MinToRate(mm) { return Number.isFinite(mm) ? mm * 6 : null; }

export function layerSpec(type, data, meta, options) { return { type, data, meta: normalizeMeta(meta), ...(options ? { options } : {}) }; }
