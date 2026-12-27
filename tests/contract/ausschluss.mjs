// Vergleicht die DWD/OPERA-Regel von PME Bildpunkt für Bildpunkt mit der Umsetzung in GewitterRadar. Aufruf: node tests/contract/ausschluss.mjs ORDNER_gewitterradar
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
import { adapters, coverageOf } from '../../src/index.js';
const dir = path.join(path.resolve(process.argv[2]), 'custom_components/gewitterradar/frontend/modules/weather/p7-010'), load = (f) => import(pathToFileURL(path.join(dir, f)).href), { protectedRasterRects } = await load('radar-mask.js'), { bindDwdFrameMask } = await load('dwd-frame-mask.js');
const A = JSON.parse(fs.readFileSync(new URL('../../fixtures/router/antworten.json', import.meta.url), 'utf8')), S = 256;
let seed = 7; const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647; let tiles = 0, pixels = 0, wrong = 0, both = 0;
for (let run = 0; run < 24; run++) {
  const m = structuredClone(A.mosaic), mask = m.layers[1].dwd_nodata_mask, bits = Buffer.alloc(Math.ceil(mask.width * mask.height / 8)); for (let i = 0; i < bits.length; i++) bits[i] = rand() < 0.5 ? 255 : Math.floor(rand() * 256); mask.bits = bits.toString('base64');
  const { sources } = adapters.radarFromRouter(m, { now: A.jetzt }).layers[0].data, [opera] = sources, z = 4 + (run % 5), n = 2 ** z, span = (n * 14) / 360, x = Math.floor(((3 + 180) / 360) * n + rand() * span), y = Math.floor(n * (0.30 + rand() * 0.06));
  const lon = Array.from({ length: S + 1 }, (_, i) => ((x + i / S) / n) * 360 - 180), lat = Array.from({ length: S + 1 }, (_, i) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + i / S)) / n))) * 180) / Math.PI);
  const mine = coverageOf(opera, sources, lon, lat), ref = new Uint8Array(S * S);
  const bound = bindDwdFrameMask(m.layers), whole = [{ sx: 0, sy: 0, sw: S, sh: S }];
  for (const r of protectedRasterRects({ ...bound.find((l) => l.source_id.startsWith('opera')), _p7DwdPainted: [{ mask, crops: whole }] }, { z, x, y }, S)) for (let py = Math.max(0, r.sy); py < Math.min(S, r.sy + r.sh); py++) for (let px = Math.max(0, r.sx); px < Math.min(S, r.sx + r.sw); px++) ref[py * S + px] = 1;
  tiles++; for (let i = 0; i < ref.length; i++) { pixels++; if (ref[i]) both++; if ((mine[i] === 0) !== (ref[i] === 1)) wrong++; }
}
console.log(`${tiles} Kacheln, ${pixels} Bildpunkte, davon ${both} geschützt: ${wrong} Abweichungen`); process.exitCode = wrong ? 1 : 0;
