// Rechenzeit der Cluster-Engine (ohne Zeichnen). Aufruf: node tests/bench/cluster-bench.mjs
import os from 'node:os';
import { createClusterEngine, readStrikes, styleStrikes } from '../../src/lightning/cluster-engine.js';
import { distanceKm } from '../../src/core/geo.js';

const HOME = [8.48, 53.33], T0 = Date.UTC(2026, 0, 15, 12);
let seed = 1; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const make = (n) => ({ features: Array.from({ length: n }, (_, i) => { const lon = 8.48 + (r() - 0.5) * 26, lat = 50 + (r() - 0.5) * 16; return { type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] }, properties: { id: `s${i}`, time: T0 - r() * 120 * 60000, distance: distanceKm(HOME, [lon, lat]) } }; }) });
const median = (fn, runs = 9) => { const t = []; for (let i = 0; i < runs; i++) { const a = performance.now(); fn(i); t.push(performance.now() - a); } return t.sort((a, b) => a - b)[runs >> 1]; };
const radii = { observation: 120, storm: 45, danger: 15 }, rows = [];
for (const n of [100, 1000, 5000, 10000, 50000]) {
  const data = make(n), engine = createClusterEngine(), { strikes } = readStrikes(data);
  const read = median(() => readStrikes(data));
  let out; engine.compute({ strikes, now: T0, zoom: 7, radii, wallClock: 0 });
  const update = median((i) => { out = engine.compute({ strikes, now: T0 + i * 1000, zoom: 7, radii, reference: HOME, wallClock: i }); });
  const zoom = median((i) => engine.compute({ strikes, now: T0, zoom: 6 + (i % 3), radii, wallClock: i }));
  const single = median(() => styleStrikes({ strikes, now: T0, zoom: 7, radii }));
  const shown = out.clusters.reduce((s, c) => s + c.count, 0) + out.individual.length;
  rows.push({ Blitze: n, 'Einlesen ms': +read.toFixed(2), 'Aktualisierung ms': +update.toFixed(2), 'Zoomwechsel ms': +zoom.toFixed(2), 'Einzelansicht ms': +single.toFixed(2), Cluster: out.clusters.length, vollständig: shown === out.total });
}
console.log(`Node ${process.version}, ${os.cpus()[0].model}, ${os.cpus().length} Kerne, Median aus 9`);
console.table(rows);
