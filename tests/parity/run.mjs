// Paritätsvergleich GewitterRadar ↔ PME.
//   node tests/parity/run.mjs --ref <Ordner mit GewitterRadar>   vergleicht direkt und erneuert golden.json mit --write
//   node --test tests/parity/golden.test.mjs                     vergleicht PME mit den aufgezeichneten Referenzergebnissen
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { CASES } from './cases.mjs';
import { createClusterEngine, styleStrikes } from '../../src/lightning/cluster-engine.js';

const r = (v) => Math.round(v * 1e7) / 1e7;
export const canonical = ({ clusters, individual }) => ({
  clusters: clusters.map((c) => [c.id, c.order, c.count, c.state, c.active, c.extreme, r(c.size), r(c.lat), r(c.lon), c.bounds.flat().map(r)]).sort((a, b) => (a[0] < b[0] ? -1 : 1)),
  individual: individual.map((i) => [i.id, i.status]).sort((a, b) => (a[0] < b[0] ? -1 : 1)),
});
export const canonicalPoints = (points) => points.map((p) => [r(p.lat), r(p.lon), p.color, p.danger, p.extreme, r(p.radius), p.weight, p.opacity, p.glow ?? p.glowBlur]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
export const digest = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16);

export function runEngine(steps) {
  const engine = createClusterEngine();
  return steps.map((s) => {
    const strikes = [...s.strikes].sort((a, b) => a.time - b.time);
    const out = canonical(engine.compute({ ...s, strikes, wallClock: s.wall }));
    if (s.selectFirst) engine.select('cluster-1');
    return { grouped: out, points: canonicalPoints(styleStrikes({ ...s, strikes })) };
  });
}
export function runReference(create, steps) {
  const card = create();
  let selectedId = null;
  return steps.map((s) => {
    const grouped = canonical(card(s, { selectedId, wall: s.wall }));
    if (s.selectFirst) selectedId = 'cluster-1';
    return { grouped, points: canonicalPoints(card(s, { grouped: false })) };
  });
}
export const summarize = (results) => results.map((x) => ({ clusters: x.grouped.clusters.length, individual: x.grouped.individual.length, points: x.points.length, digest: digest(x) }));

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const ref = process.argv[process.argv.indexOf('--ref') + 1];
  const { loadReference } = await import('./reference.mjs');
  const create = await loadReference(ref), golden = {};
  let steps = 0, bad = 0;
  for (const [name, list] of Object.entries(CASES)) {
    const a = runReference(create, list), b = runEngine(list);
    golden[name] = summarize(a);
    a.forEach((x, i) => {
      steps++;
      if (JSON.stringify(x) === JSON.stringify(b[i])) return;
      bad++;
      const first = (p, q) => p.findIndex((v, k) => JSON.stringify(v) !== JSON.stringify(q[k]));
      const k = first(x.grouped.clusters, b[i].grouped.clusters), m = first(x.points, b[i].points);
      console.log(`ABWEICHUNG ${name} Schritt ${i}: Cluster ${x.grouped.clusters.length}/${b[i].grouped.clusters.length}`, k, JSON.stringify(x.grouped.clusters[k]), JSON.stringify(b[i].grouped.clusters[k]), 'Punkte', m, JSON.stringify(x.points[m]), JSON.stringify(b[i].points[m]));
    });
  }
  console.log(`${Object.keys(CASES).length} Fälle, ${steps} Schritte, ${bad} Abweichungen`);
  if (process.argv.includes('--write') && !bad) {
    const commit = execFileSync('git', ['-C', ref, 'rev-parse', '--short', 'HEAD']).toString().trim();
    writeFileSync(new URL('./golden.json', import.meta.url), JSON.stringify({ reference: { repository: 'TheDaimos/gewitterradar', branch: 'feature/v4.14-monitored-areas', commit, module: 'map.clusters-recent 1.0.85' }, cases: golden }, null, 1));
    console.log('golden.json geschrieben');
  }
  process.exitCode = bad ? 1 : 0;
}
