// Prüfszenarien Z01–Z10 der Ausbaustufe 0.9.1. ALLE Wetterdaten, Aktivitätsstufen, Blitze und Zuordnungen sind erfunden.
import { featureCollection, feature } from '../src/core/geo.js';
import { NOW, precipLayer, cloudLayer, lightningLayer, field } from './scenarios.js';
import { events } from './scenarios-cinema.js';

const MIN = 60000, radii = { observation: 120, storm: 45, danger: 15 };
const z = (o) => ({ profile: 'late', mode: 'combined', radii, view3d: 'storm3d', fit: true, lighting: 'night', scene: { terrain: true }, ...o });
const RAIN = [{ lon: 8.02, lat: 53.36, rx: 0.40, ry: 0.22, peak: 46 }];
const STORM = { lon: 7.7, lat: 53.5, r: 62, d: 1, turn: 78, style: 'storm' }, EAST = { lon: 9.55, lat: 53.45, r: 44, d: 1, style: 'showers' }, FAIR = { lon: 6.3, lat: 54.5, r: 46, d: 0.85, style: 'broken' };
const near = { center: [8.3, 53.62], zoom: 7.35, pitch: 71, bearing: 0 }, wide = { center: [8.1, 53.72], zoom: 7.1, pitch: 72, bearing: 0 };
/** Aktivität liefert hier das Labor; im Betrieb wertet die Anwendung aus. */
const withActivity = (layer, activity) => ({ ...layer, at: (m) => ({ ...layer.at(m), activity: { time: NOW + m * MIN, source: 'Simulation', ...(typeof activity === 'function' ? activity(m) : activity) } }) });
const none = () => featureCollection([]);
const typed = [{ at: [7.62, 53.28], strikeType: 'ic', cloudId: '#0' }, { at: [8.35, 53.4], strikeType: 'cc', cloudIds: ['#0', '#1'] }, { at: [7.45, 53.12], strikeType: 'cg' }, { at: [7.8, 53.42] }];
const spots = [[7.42, 53.10], [7.95, 53.16], [7.15, 53.22], [9.35, 53.2], [8.2, 53.68], [7.68, 53.02]], cells = [STORM, EAST];
/** Alle paar Sekunden ein neues, erfundenes Ereignis: Jedes leuchtet genau einmal. */
const stream = { every: 3600, make: (i) => { const [lon, lat] = spots[i % spots.length]; return feature({ type: 'Point', coordinates: [lon + 0.11 * Math.sin(i * 2.7), lat + 0.05 * Math.cos(i * 1.9)] }, { id: `strom-${i}`, time: NOW - 1000, source: 'Simulation' }); } };
const strikes = field([{ lon: 7.85, lat: 53.22, rx: 0.55, ry: 0.16, n: 130, from: -100, to: 60 }]);

export const REFINE_SCENARIOS = {
  z01: z({ mode: 'atmosphere', label: 'Z01 · Referenz: bisherige Wolkenblitze', text: 'Unverändert aus 0.9.0: in der Wolke, Wolke zu Wolke, Bodenblitz und diffuses Leuchten, jeweils mit geliefertem Typ. Keine Aktivität geliefert, also keine atmosphärischen Blitze.', view: near, layers: () => [cloudLayer(cells, 'storm'), lightningLayer(events(typed))] }),
  z02: z({ label: 'Z02 · Aktivität in fünf Stufen', text: 'Von links nach rechts: keine, geringe, mäßige, hohe und sehr hohe Aktivität. Häufigkeit und Stärke folgen der gelieferten Stufe; die linke Wolke bleibt dunkel.', view: { center: [8.4, 53.5], zoom: 6.55, pitch: 67 }, scene: {}, layers: () => [cloudLayer([4.7, 6.55, 8.4, 10.25, 12.1].map((lon) => ({ lon, lat: 53.75, r: 46, d: 1, style: 'storm', turn: 80 })), 'storm'), withActivity(lightningLayer(none), { areas: ['none', 'low', 'moderate', 'high', 'extreme'].map((level, i) => ({ cloudId: `#${i}`, level })) })] }),
  z03: z({ label: 'Z03 · Wolke zu Wolke', text: 'Hohe Aktivität in zwei benachbarten Zellen: Kanäle zwischen den Wolkenkörpern, beide werden beleuchtet.', lighting: 'dusk', view: near, layers: () => [cloudLayer(cells, 'storm'), withActivity(lightningLayer(none), { level: 'high' })] }),
  z04: z({ label: 'Z04 · Blitze in der Wolke', text: 'Mäßige Aktivität in einer einzelnen Zelle: Leuchten und verzweigte Kanäle im Inneren, nie bis zum Boden.', view: { ...near, center: [7.75, 53.62] }, layers: () => [precipLayer(RAIN), cloudLayer([STORM], 'storm', RAIN), withActivity(lightningLayer(none), { level: 'moderate' })] }),
  z05: z({ label: 'Z05 · Erdblitze zu Ereignissen', text: 'Alle 3,6 Sekunden trifft ein neues erfundenes Ereignis mit Typ „Wolke zum Boden“ ein. Jedes leuchtet genau einmal, der Fußpunkt liegt am gelieferten Ort.', grouped: false, view: near, scene: { terrain: true }, stream: { ...stream, make: (i) => { const f = stream.make(i); f.properties.strikeType = 'cg'; return f; } }, layers: () => [cloudLayer(cells, 'storm'), lightningLayer(none)] }),
  z06: z({ label: 'Z06 · Unbekannter Typ, illustrativer Erdblitz', text: 'Wie bei der Blitzortung nennt die Quelle keinen Typ. Der Erdblitz ist hier eingeschaltete Illustration zu einem gemeldeten Ereignis, keine Bestätigung eines Einschlags.', grouped: false, view: near, fx: { groundUnknown: true }, stream, layers: () => [cloudLayer(cells, 'storm'), lightningLayer(none)] }),
  z07: z({ label: 'Z07 · Alles zusammen', text: 'Atmosphärische Blitze, Ereignisse, Cluster, Regenvorhang, Gelände und Wasser. Gezählt werden nur die Ereignisse.', view: wide, fx: { groundUnknown: true }, layers: () => [precipLayer(RAIN), cloudLayer([...cells, FAIR], 'storm', RAIN), withActivity(lightningLayer(strikes), { level: 'high' })] }),
  z08: z({ label: 'Z08 · Tag, Abendlicht, Nacht', text: 'Uhrzeit wählen: Dieselben Blitze wirken bei Tag zurückhaltend und bei Nacht kräftig.', grouped: false, lighting: 'auto', times: Array.from({ length: 49 }, (_, i) => new Date(Date.parse('2026-01-15T00:00:00Z') + i * 18e5).toISOString()), view: { center: [7.7, 53.6], zoom: 7.1, pitch: 73, bearing: -30 }, fx: { groundUnknown: true }, layers: () => [cloudLayer(cells, 'storm'), withActivity(lightningLayer((m) => featureCollection([0, 1, 2].map((i) => feature({ type: 'Point', coordinates: spots[i] }, { id: `tag-${i}`, time: NOW + m * MIN - 30000 * (i + 1), source: 'Simulation' })))), { level: 'high' })] }),
  z09: z({ label: 'Z09 · Kamerafahrt', text: 'Drehen, Schieben, Zoomen und Neigen in ruhiger Folge. Die Wolke bleibt dabei scharf und ohne Körnung. Ein Fingertipp beendet die Fahrt.', lighting: 'golden', view: wide, flight: true, layers: () => [precipLayer(RAIN), cloudLayer([...cells, FAIR], 'storm', RAIN)] }),
  z10: z({ label: 'Z10 · Handy und Leistung', text: 'Alle Effekte in kompakter Ansicht. Messlauf unter „Gerätediagnose“.', lighting: 'dusk', view: { center: [8.2, 53.75], zoom: 6.7, pitch: 67 }, fx: { groundUnknown: true }, layers: () => [precipLayer(RAIN), cloudLayer(cells, 'storm', RAIN), withActivity(lightningLayer(strikes), { level: 'high' })] }),
};
