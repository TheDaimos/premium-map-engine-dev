// Themen der Premium Map Engine. Premium-Instruments-Paletten: verbindliche Ausgangswerte aus WSP/Masterauftrag.
export const THEMES_VERSION = '1.0.0';

const base = (o) => Object.freeze({
  family: null, label: '', dark: false,
  land: '#e9ebee', water: '#c9d3dc', waterLine: null, green: '#dfe4e2', built: '#dde0e4', coast: null,
  road: '#ffffff', roadCase: '#b9c0c8', roadStrength: 1,
  country: '#8a6a2f', state: '#c9a765', district: '#9c7a55', boundaryCasing: 'rgba(255,255,255,0.65)',
  text: '#4a5260', halo: '#f4f5f7', waterText: '#5d7186',
  ring: '#b8913f', ringGlow: 'rgba(201,167,101,0.35)', marker: '#c9a765', markerCore: '#ffffff',
  glow: 0, ...o,
});

export const THEMES = Object.freeze({
  platin: base({ family: 'instruments', label: 'Platin', land: '#e9ebee', water: '#c9d3dc', waterLine: '#9fb3c6', coast: '#8497a9', road: '#ffffff', roadCase: '#b9c0c8', state: '#c9a765', country: '#94743a', district: '#8f9bab', text: '#4a5260' }),
  bronze: base({ family: 'instruments', label: 'Bronze', land: '#efe6d8', water: '#c8d4d8', waterLine: '#9ab4bd', coast: '#9a8266', road: '#f8f1e6', roadCase: '#c8a882', green: '#e3e1cd', built: '#e5dac9', state: '#9c6b3a', country: '#704620', district: '#b09374', text: '#5a4632', halo: '#f6efe4', waterText: '#536a73', ring: '#9c6b3a', ringGlow: 'rgba(156,107,58,0.3)', marker: '#9c6b3a' }),
  graphit: base({ family: 'instruments', label: 'Graphit', dark: true, land: '#22262b', water: '#151a20', waterLine: '#3f5368', road: '#3a4048', roadCase: '#2b3036', green: '#232a27', built: '#2a2e34', state: '#c9a765', country: '#e6c886', district: '#7d7466', coast: '#566575', boundaryCasing: 'rgba(8,10,12,0.7)', text: '#b8bec6', halo: '#1a1d21', waterText: '#6f8297', ring: '#c9a765' }),
  mitternacht: base({ family: 'instruments', label: 'Mitternachtsblau', dark: true, land: '#101c2a', water: '#0a1320', waterLine: '#2b527a', road: '#26394b', roadCase: '#1a2a3a', green: '#12222a', built: '#16243a', state: '#c9a765', country: '#ead096', district: '#5f7590', coast: '#47688a', boundaryCasing: 'rgba(3,8,15,0.75)', text: '#a9b8c8', halo: '#0b1420', waterText: '#54718f', ring: '#d3b06a' }),

  'meteo-light': base({ family: 'meteo', label: 'Meteo Light', land: '#f6f6f2', water: '#b4cde0', waterLine: '#7ea3c0', coast: '#56758f', green: '#eef1e8', built: '#e6e6e1', road: '#d9dad5', roadCase: '#d9dad5', roadStrength: 0.35, country: '#20252b', state: '#4f5963', district: '#a3abb3', boundaryCasing: 'rgba(255,255,255,0.85)', text: '#23292f', halo: '#ffffff', waterText: '#3f617d', ring: '#1f5f8b', ringGlow: 'rgba(31,95,139,0.2)', marker: '#1f5f8b' }),
  'meteo-dark': base({ family: 'meteo', label: 'Meteo Dark', dark: true, land: '#2b2d2f', water: '#0d1117', waterLine: '#4a6880', coast: '#8ba0b3', green: '#2d312e', built: '#35373a', road: '#414447', roadCase: '#414447', roadStrength: 0.35, country: '#ffffff', state: '#c3c9cf', district: '#6b7178', boundaryCasing: 'rgba(0,0,0,0.8)', text: '#eef1f4', halo: '#101214', waterText: '#7894ad', ring: '#ffffff', ringGlow: 'rgba(255,255,255,0.18)', marker: '#ffffff', markerCore: '#1f6fb2' }),

  'aurora-dark': base({ family: 'aurora', label: 'Aurora Dark', dark: true, land: '#0b1026', water: '#040616', waterLine: '#2ee6c8', coast: '#2ee6c8', green: '#0c1d30', built: '#1a1640', road: '#2a2560', roadCase: '#171340', country: '#ff9df0', state: '#a98bff', district: '#31507a', boundaryCasing: 'rgba(3,2,14,0.8)', text: '#d9e4ff', halo: '#05061a', waterText: '#47bfae', ring: '#4ef3d0', ringGlow: 'rgba(78,243,208,0.4)', marker: '#4ef3d0', glow: 1 }),
  'aurora-light': base({ family: 'aurora', label: 'Aurora Light', land: '#fbf9ff', water: '#cfe9f7', waterLine: '#7cc3e0', coast: '#56a9cc', green: '#e5f6ee', built: '#efeaf8', road: '#ffffff', roadCase: '#ddd4f0', roadStrength: 0.6, country: '#5b3fa8', state: '#8f6fd6', district: '#c3b3e6', text: '#3a2f63', halo: '#ffffff', waterText: '#2f7a99', ring: '#6b46c1', ringGlow: 'rgba(107,70,193,0.22)', marker: '#6b46c1' }),
  'aurora-color': base({ family: 'aurora', label: 'Aurora Color', land: '#e6e0c6', water: '#245f8c', waterLine: '#3f86b4', coast: '#8cc3dd', green: '#a9c493', built: '#d6c6ad', road: '#fff3d1', roadCase: '#b69a63', country: '#5c1a4a', state: '#8c2f6e', district: '#8a7f55', boundaryCasing: 'rgba(255,250,235,0.75)', text: '#1f2a1c', halo: '#f4f0d4', waterText: '#d8eefc', ring: '#8c2f6e', ringGlow: 'rgba(140,47,110,0.28)', marker: '#8c2f6e' }),
});

export const THEME_IDS = Object.freeze(Object.keys(THEMES));
export const FAMILIES = Object.freeze({ instruments: 'Premium Instruments', meteo: 'Meteo', aurora: 'Aurora' });
/** Satellite / Hybrid: bewusst nicht wählbar, solange keine freigegebene Bildquelle festliegt. */
export const FUTURE_THEMES = Object.freeze({ satellite: { label: 'Satellite / Hybrid', status: 'PLANNED', reason: 'Keine lizenzkonforme, freigegebene Luftbildquelle festgelegt' } });
export const theme = (id) => { const t = THEMES[id]; if (!t) throw new Error(`Unbekanntes Thema: ${id}`); return t; };
