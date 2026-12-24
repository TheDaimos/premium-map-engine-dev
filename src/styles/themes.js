// Themen der Premium Map Engine. Premium-Instruments-Paletten: verbindliche Ausgangswerte aus WSP/Masterauftrag.
export const THEMES_VERSION = '1.1.0';

const base = (o) => Object.freeze({
  family: null, label: '', dark: false,
  land: '#e9ebee', water: '#c9d3dc', waterLine: null, green: '#dfe4e2', built: '#dde0e4', coast: null, coastWidth: 1,
  road: '#ffffff', roadCase: '#b9c0c8', roadStrength: 1,
  country: '#8a6a2f', state: '#c9a765', district: '#9c7a55', boundaryCasing: 'rgba(255,255,255,0.65)', countryBand: 0.16,
  text: '#4a5260', halo: '#f4f5f7', waterText: '#5d7186',
  ring: '#b8913f', ringGlow: 'rgba(201,167,101,0.35)', marker: '#c9a765', markerCore: '#ffffff',
  // Eigener Charakter: shelf = weicher Küstensaum, contours = gestochene Uferlinien (klassische Kartengrafik, keine Tiefen),
  // graticule = Gradnetz, coastGlow = leuchtende Küste, sky = Himmel bei geneigter Karte.
  relief: 0.5, shelf: 0.45, contours: null, graticule: null, coastGlow: 0, sky: ['#b9cbe0', '#e8edf3'], lights: '#ffc873', ...o,
});

export const THEMES = Object.freeze({
  // Premium Instruments: Metall und Gravur
  platin: base({ family: 'instruments', label: 'Platin', relief: 0.62, land: '#e9ebee', water: '#c9d3dc', waterLine: '#8fa3b6', coast: '#6f8193', coastWidth: 1.1, green: '#dde3e3', built: '#d5d9df', road: '#ffffff', roadCase: '#a9b1bb', state: '#b48f4a', country: '#7d5f2a', district: '#8893a2', text: '#39414d', shelf: 0, contours: ['#8a9bac', 0.55], sky: ['#aebccb', '#e6eaef'] }),
  bronze: base({ family: 'instruments', label: 'Bronze', relief: 0.5, land: '#ecdcc3', water: '#c8d4d8', waterLine: '#7f9da6', coast: '#8a5a30', coastWidth: 1.3, road: '#fbf3e4', roadCase: '#bd9465', green: '#dcd9b8', built: '#dcc7a6', state: '#9a5f28', country: '#5f3512', district: '#ab8558', text: '#4a3017', halo: '#f7ecd9', waterText: '#476069', ring: '#9c5f24', ringGlow: 'rgba(156,95,36,0.32)', marker: '#9c5f24', shelf: 0.3, contours: ['#a5713c', 0.42], countryBand: 0.24, sky: ['#cdb491', '#f1e3cb'] }),
  graphit: base({ family: 'instruments', label: 'Graphit', relief: 0.6, dark: true, land: '#22262b', water: '#151a20', waterLine: '#465362', road: '#3d434b', roadCase: '#2a2f35', green: '#262b2a', built: '#2f343a', state: '#c9a765', country: '#f0d08c', district: '#7d7466', coast: '#8d97a3', coastWidth: 0.9, boundaryCasing: 'rgba(8,10,12,0.7)', text: '#c3c8cf', halo: '#1a1d21', waterText: '#7c8a99', ring: '#c9a765', shelf: 0, contours: ['#5d6772', 0.42], sky: ['#0f1215', '#30363d'] }),
  mitternacht: base({ family: 'instruments', label: 'Mitternachtsblau', relief: 0.62, dark: true, land: '#101c2a', water: '#0a1320', waterLine: '#2f5c8a', road: '#26394b', roadCase: '#1a2a3a', green: '#12232c', built: '#1a2b44', state: '#c9a765', country: '#ead096', district: '#5f7590', coast: '#5580a8', boundaryCasing: 'rgba(3,8,15,0.75)', text: '#b3c2d3', halo: '#0b1420', waterText: '#54718f', ring: '#d3b06a', shelf: 0.5, coastGlow: 0.25, sky: ['#050b16', '#1d3452'] }),

  // Meteo: Fachkarte mit Gradnetz, zurückhaltend und kontraststark
  'meteo-light': base({ family: 'meteo', label: 'Meteo Light', relief: 0.22, land: '#f3f4e8', water: '#a9cbe6', waterLine: '#4f86b0', coast: '#1f3b52', coastWidth: 1.5, green: '#e4ebd6', built: '#dcdccf', road: '#c4c6bf', roadCase: '#c4c6bf', roadStrength: 0.4, country: '#14181d', state: '#56616b', district: '#9aa3ab', boundaryCasing: 'rgba(255,255,255,0.85)', text: '#171c21', halo: '#ffffff', waterText: '#285375', ring: '#1f5f8b', ringGlow: 'rgba(31,95,139,0.2)', marker: '#1f5f8b', shelf: 0, graticule: ['#3f6d92', 0.42], countryBand: 0.10, sky: ['#7fb0d6', '#dfeaf2'] }),
  'meteo-dark': base({ family: 'meteo', label: 'Meteo Dark', relief: 0.4, dark: true, land: '#18201c', water: '#030608', waterLine: '#3f7392', coast: '#dfe8ee', coastWidth: 1.4, green: '#1c2822', built: '#272f2b', road: '#36403a', roadCase: '#36403a', roadStrength: 0.4, country: '#ffffff', state: '#aab4b8', district: '#5f6b68', boundaryCasing: 'rgba(0,0,0,0.85)', text: '#f3f6f8', halo: '#050708', waterText: '#7894ad', ring: '#ffffff', ringGlow: 'rgba(255,255,255,0.18)', marker: '#ffffff', markerCore: '#1f6fb2', shelf: 0, graticule: ['#6ba6c4', 0.34], countryBand: 0.10, sky: ['#000204', '#16221f'] }),

  // Aurora: Licht und Farbe
  'aurora-dark': base({ family: 'aurora', label: 'Aurora Dark', relief: 0.45, dark: true, land: '#0b1026', water: '#040616', waterLine: '#1fae9f', coast: '#2ee6c8', green: '#0c2033', built: '#241b52', road: '#2f2870', roadCase: '#171340', country: '#ff9df0', state: '#a98bff', district: '#31507a', boundaryCasing: 'rgba(3,2,14,0.8)', text: '#d9e4ff', halo: '#05061a', waterText: '#47bfae', ring: '#4ef3d0', ringGlow: 'rgba(78,243,208,0.4)', marker: '#4ef3d0', shelf: 0.32, coastGlow: 1, countryBand: 0.20, sky: ['#05051c', '#1d4a63'], lights: '#c9a2ff' }),
  'aurora-light': base({ family: 'aurora', label: 'Aurora Light', relief: 0.26, land: '#fbf9ff', water: '#c7e6f8', waterLine: '#5db4d8', coast: '#4a9fc9', green: '#dff5ec', built: '#ebe3f9', road: '#ffffff', roadCase: '#d3c6ee', roadStrength: 0.7, country: '#4f2fa6', state: '#8a63d8', district: '#bba7e4', text: '#33265e', halo: '#ffffff', waterText: '#2f7a99', ring: '#6b46c1', ringGlow: 'rgba(107,70,193,0.22)', marker: '#6b46c1', shelf: 0.6, coastGlow: 0.35, sky: ['#a9c9f5', '#efe6ff'] }),
  'aurora-color': base({ family: 'aurora', label: 'Aurora Color', relief: 0.55, land: '#e8dfbd', water: '#1f5e8e', waterLine: '#3a86b8', coast: '#a9dcee', coastWidth: 1.3, green: '#9cc186', built: '#d6b996', road: '#fff3d1', roadCase: '#b08d4e', country: '#5c1a4a', state: '#8c2f6e', district: '#8a7f55', boundaryCasing: 'rgba(255,250,235,0.75)', text: '#1f2a1c', halo: '#f4f0d4', waterText: '#d8eefc', ring: '#8c2f6e', ringGlow: 'rgba(140,47,110,0.28)', marker: '#8c2f6e', shelf: 0.75, countryBand: 0.24, sky: ['#4f90bd', '#e6dfc0'] }),

  // Atmosphäre: dunkles Gelände mit goldenen Grenzen, gedacht für Storm 3D, Gefahrenlage und Zeitreise
  horizont: base({ family: 'atmosphere', label: 'Horizont', dark: true, relief: 0.92, land: '#1f2c22', water: '#0a1a2e', waterLine: '#2c5878', road: '#46503f', roadCase: '#1b231c', roadStrength: 0.6, green: '#1a2b1f', built: '#2d332a', coast: '#8f9d84', coastWidth: 0.9, country: '#f2cd80', state: '#c79a50', district: '#6d6548', boundaryCasing: 'rgba(6,9,8,0.72)', countryBand: 0.12, text: '#efe8d6', halo: '#0a1110', waterText: '#8fb0cc', ring: '#e0b768', ringGlow: 'rgba(224,183,104,0.35)', marker: '#e6c077', shelf: 0.42, coastGlow: 0.18, sky: ['#0b1a30', '#5b6f88'], lights: '#ffc873' }),
});

export const THEME_IDS = Object.freeze(Object.keys(THEMES));
export const FAMILIES = Object.freeze({ instruments: 'Premium Instruments', meteo: 'Meteo', aurora: 'Aurora', atmosphere: 'Atmosphäre' });
/** Satellite / Hybrid: bewusst nicht wählbar, solange keine freigegebene Bildquelle festliegt. */
export const FUTURE_THEMES = Object.freeze({ satellite: { label: 'Satellite / Hybrid', status: 'PLANNED', reason: 'Keine lizenzkonforme, freigegebene Luftbildquelle festgelegt' } });
export const theme = (id) => { const t = THEMES[id]; if (!t) throw new Error(`Unbekanntes Thema: ${id}`); return t; };
