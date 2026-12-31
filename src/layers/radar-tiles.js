// Radarkacheln mehrerer Quellen als eine Ebene. Jede Kachel holt options.load der Anwendung.
// Anbieterfarben bleiben unverändert. Durchsichtige Bildpunkte sind KEINE Aussage „trocken“. Vertrag: docs/API.md
import { addHalo, renderNoData } from './raster-field.js';
import { farMode, tileIsFar } from '../core/far.js';

const SIZE = 256, PAD = 14, KEEP = 160, PROTOCOL = 'pme-radar', MERC = 20037508.342789244, live = new Map(), registered = new WeakSet(), sums = new WeakMap();
const wrap = (x, z) => ((x % 2 ** z) + 2 ** z) % 2 ** z;
const box = (b) => b && ['west', 'south', 'east', 'north'].every((k) => Number.isFinite(b[k])) && b.north > b.south && b.west !== b.east;
const bitmap = (data, ...crop) => createImageBitmap(data, ...crop);

/**
 * Gemeinsamer Kachelvorrat aller Radarebenen (0.10.5). Bisher hatte jede Ebene einen eigenen Vorrat, und ein neuer
 * Kachelplan brach alle laufenden Downloads ab. Anwendungen, die je Antwort eine neue Ebene anlegen oder den Plan
 * bei jeder Kartenbewegung erneuern, luden deshalb ständig von vorn, und abgebrochene Kacheln erschienen schraffiert.
 * Jetzt: ein Vorrat je Seite, Schlüssel ist Kacheladresse plus Radarzeit der Quelle (0.10.7: die DWD-Adressen enthalten keine Zeit;
 * nur nach Adresse blieben alte oder leere Kacheln über neue Radarbilder hinweg stehen). Kein Bild ist älter als MAX_AGE_MS. Ein Download läuft weiter,
 * solange noch jemand darauf wartet oder er schon begonnen hat; Abbruch löst nur den Wartenden. Höchstens PARALLEL
 * gleichzeitig, Zeitlimit TIMEOUT_MS, zwei Wiederholungen bei Netz- und Serverfehlern (nicht bei 4xx).
 */
const decodeTile = (r) => (typeof ImageBitmap !== 'undefined' && r instanceof ImageBitmap ? r : bitmap(r instanceof Blob ? r : new Blob([r])));
export const MAX_AGE_MS = 5 * 60 * 1000;
export function createTileStore({ keep = KEEP, parallel = 6, timeoutMs = 15000, delays = [1500, 4000], wait = (ms) => new Promise((r) => setTimeout(r, ms)), decode = decodeTile, maxAgeMs = MAX_AGE_MS, clock = () => Date.now() } = {}) {
  const store = new Map(), queue = [];
  let active = 0;
  const pump = () => {
    while (active < parallel && queue.length) {
      const q = queue.shift();
      if (q.e.users > 0) { active++; q.go(true); } else q.go(false);
    }
  };
  const slot = (e) => new Promise((go) => { queue.push({ e, go }); pump(); });
  const transient = (err) => err?.name === 'TypeError' || err?.name === 'AbortError' || err?.name === 'TimeoutError' || /(^|_)(5\d\d|408|429)$/.test(String(err?.message ?? ''));
  async function run(key, e, load, meta) {
    for (let n = 0; ; n++) {
      if (!(await slot(e))) throw abortError();
      const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const r = await load(meta.url ?? key, { ...meta, signal: ctrl.signal });
        return await decode(r);
      } catch (err) { if (n >= delays.length || !transient(err) || !e.users) throw err; }
      finally { clearTimeout(timer); active--; pump(); }
      await wait(delays[n]);
    }
  }
  /** Bild der Kachel key; signal löst nur diesen Wartenden. Fehler: Ausnahme, Abbruch: AbortError. */
  function get(key, load, meta = {}, signal) {
    let e = store.get(key);
    if (e?.image && clock() - e.at > maxAgeMs) { store.delete(key); e = undefined; } // zu alt: neu laden
    if (e?.image) { store.delete(key); store.set(key, e); return Promise.resolve(e.image); }
    if (!e) {
      e = { users: 1, image: null };
      e.job = run(key, e, load, meta).then((image) => { e.at = clock(); return (e.image = image); });
      e.job.catch(() => { if (store.get(key) === e) store.delete(key); });
      store.set(key, e);
      while (store.size > keep) store.delete(store.keys().next().value);
    } else { store.delete(key); store.set(key, e); e.users++; }
    return new Promise((resolve, reject) => {
      let done = false;
      const leave = () => { if (done) return; done = true; e.users = Math.max(0, e.users - 1); reject(abortError()); };
      if (signal?.aborted) return leave();
      signal?.addEventListener('abort', leave, { once: true });
      e.job.then((v) => { if (done) return; done = true; signal?.removeEventListener('abort', leave); e.users = Math.max(0, e.users - 1); resolve(v); },
        (err) => { if (done) return; done = true; signal?.removeEventListener('abort', leave); e.users = Math.max(0, e.users - 1); reject(err); });
    });
  }
  const fresh = (e) => e?.image && clock() - e.at <= maxAgeMs;
  return { get, peek: (key) => (fresh(store.get(key)) ? store.get(key).image : null), size: () => store.size, active: () => active, queued: () => queue.length };
}
function abortError() { const e = new Error('aborted'); e.name = 'AbortError'; return e; }
let shared = null;
const tiles = () => (shared ??= createTileStore());

export function tileUrl(template, z, x, y) {
  const s = (2 * MERC) / 2 ** z, w = x * s - MERC, n = MERC - y * s;
  return template.replace('{z}', z).replace('{x}', x).replace('{y}', y).replace('{bbox-epsg-3857}', [w, n - s, w + s, n].join());
}
/** Bildpunkte ganz in Zellen ohne Messung (mid: Bildpunktmitte ohne gültige Zelle). */
function unmeasured(mask, lon, lat, mid) {
  const w = lon.length - 1, out = new Uint8Array(w * (lat.length - 1));
  if (!mask) return out;
  const { width: mw, height: mh, bounds: [west, south, east, north] } = mask, s = mw + 1;
  if (mid) out.fill(1);
  let t = sums.get(mask);
  if (!t) { // Summentafel
    const raw = atob(mask.bits); t = new Uint32Array(s * (mh + 1)); sums.set(mask, t);
    if (raw.length !== Math.ceil((mw * mh) / 8)) throw new TypeError('Abdeckungsmaske passt nicht zum Gitter');
    for (let i = 0, row = 0; i < mw * mh; i++) { const x = i % mw, y = (i - x) / mw; row = (x ? row : 0) + ((raw.charCodeAt(i >> 3) >> (i & 7)) & 1); t[(y + 1) * s + x + 1] = row + t[y * s + x + 1]; }
  }
  const spans = (n, at, total) => Array.from({ length: n }, (_, i) => { const m = (at(i) + at(i + 1)) / 2, p = Math.floor(mid ? m : at(i) + 1e-9), q = mid ? p + 1 : Math.ceil(at(i + 1) - 1e-9); return p >= 0 && q <= total && q > p ? [p, q] : null; });
  const cols = spans(w, (i) => ((lon[i] - west) / (east - west)) * mw, mw), rows = spans(lat.length - 1, (i) => ((north - lat[i]) / (north - south)) * mh, mh);
  rows.forEach((r, y) => r && cols.forEach((c, x) => { if (c) out[y * w + x] = +(t[r[1] * s + c[1]] - t[r[0] * s + c[1]] - t[r[1] * s + c[0]] + t[r[0] * s + c[0]] === (r[1] - r[0]) * (c[1] - c[0])); }));
  return out;
}
/** 0 = nicht zeichnen, 1 = zeichnen, 2 = nicht gemessen. lon/lat = Bildpunktkanten; lost(id) = Bildpunkte, deren Vorrangquelle fehlt. */
export function coverageOf(source, sources, lon, lat, lost) {
  const w = lon.length - 1, out = new Uint8Array(w * (lat.length - 1));
  const mark = (b, touch, set) => {
    const e = b.east > b.west ? b.east : b.east + 360, tol = touch ? -1e-9 : 1e-9, hit = (a0, a1, lo, hi) => (touch ? a1 > lo - tol && a0 < hi + tol : a0 >= lo - tol && a1 <= hi + tol);
    const cols = Array.from({ length: w }, (_, i) => [-360, 0, 360].some((k) => hit(lon[i] + k, lon[i + 1] + k, b.west, e)));
    for (let y = 0; y < lat.length - 1; y++) if (hit(lat[y + 1], lat[y], b.south, b.north)) for (let x = 0; x < w; x++) if (cols[x]) set(y * w + x);
  };
  const own = unmeasured(source.noData, lon, lat);
  mark(source.bounds, false, (i) => { out[i] = own[i] ? 2 : 1; });
  for (const x of source.exclude ?? []) { const mask = sources.find((s) => s.id === x.unlessNoDataOf)?.noData, free = unmeasured(mask, lon, lat, true), gone = mask && lost?.(x.unlessNoDataOf); mark(x, true, (i) => { if (!free[i] && !gone?.[i]) out[i] = 0; }); }
  return out;
}
export function validateSources(data) {
  const list = data?.sources ?? [];
  for (const [i, s] of list.entries()) {
    const problem = !s.id || list.findIndex((o) => o.id === s.id) !== i ? 'ID fehlt oder doppelt' : !/\{(z|bbox-epsg-3857)\}/.test(s.template ?? '') ? 'Kachelvorlage fehlt'
      : /[?&]((access_?)?token|(api_?)?key|secret|password|appid|authsig)=/i.test(s.template) ? 'Zugangsdaten gehören nicht in eine Kacheladresse' : ![s.bounds, ...(s.exclude ?? [])].every(box) ? 'Abdeckung ungültig' : !s.attribution ? 'Quellenangabe fehlt' : null;
    if (problem) throw new TypeError(`Radarquelle ${s.id}: ${problem}`);
  }
  return list;
}
export function classOf(legend, r, g, b) {
  const e = legend?.entries ?? [], hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`, i = e.findIndex((x) => x.color.slice(0, 7).toLowerCase() === hex);
  return i < 0 ? null : { from: e[i].value, to: e[i + 1]?.value ?? null, label: e[i].label, unit: legend.unit ?? null };
}

let serial = 0;
export const createRadarTilesType = (maplibre) => ({ slot: 'field', mount({ map, id, before, data, options, emit }) {
  let sources = validateSources(data), opts = options ?? {}, opacity = 1, dim = 1, visible = true, version = 0, abort = new AbortController(), loaded = 0, failed = 0;
  const key = `r${++serial}`, state = () => JSON.stringify([sources, opts.mode]);
  let shown = state();
  if (!registered.has(maplibre)) {
    registered.add(maplibre);
    maplibre.addProtocol(PROTOCOL, async ({ url }) => { const [, k, , z, x, y] = url.split(/:?\/+/), compose = live.get(k); if (!compose) throw new Error('Radarebene entfernt'); return { data: await compose(+z, +x, +y) }; });
  }
  /** Kachel aus dem gemeinsamen Vorrat oder der Ladefunktion; null = fehlgeschlagen, AbortError = Plan veraltet (keine Schraffur). Außerhalb des Plans wird nichts angefragt. */
  function tile(s, z, x, y) {
    const X = wrap(x, z), url = tileUrl(s.template, z, X, y), key = `${url}#${s.validAt ?? ''}`;
    if (y < 0 || y >= 2 ** z || (s.plan && !s.plan.tiles.some((t) => t[0] === X && t[1] === y))) return null;
    if (!opts.load) { failed++; emit?.('tiles', { source: s.id, loaded, failed, error: 'Ladefunktion (options.load) fehlt' }); return Promise.resolve(null); }
    const had = tiles().peek(key);
    return tiles().get(key, opts.load, { url, source: s.id, z, x: X, y, frame: s.validAt ?? null }, abort.signal).then(
      (image) => { if (!had) loaded++; return image; },
      (error) => { if (error?.name === 'AbortError') throw error; failed++; emit?.('tiles', { source: s.id, loaded, failed, error: String(error?.message ?? error) }); return null; });
  }
  const depthOf = (s, z) => s.plan?.zoom ?? Math.min(z, s.maxzoom ?? 18);
  /** Ausgabekachel: vorderste Quelle zuerst, jede nur in ihrem erlaubten Gebiet. */
  async function compose(z, x, y) {
    if (farMode(map) === 'clear' && tileIsFar(map, z)) return bitmap(new ImageData(SIZE, SIZE)); // 0.10.5: jenseits der NDK-Grenze kein Radar, nichts geladen
    const pad = opts.mode === 'precise' ? 0 : PAD, W = SIZE + 2 * pad, n = W * W, out = new Uint8ClampedArray(n * 4), known = new Uint8Array(n), world = SIZE * 2 ** z, edge = (v, f) => Float64Array.from({ length: W + 1 }, (_, i) => f((v * SIZE - pad + i) / world));
    const lon = edge(x, (v) => v * 360 - 180), lat = edge(y, (v) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * v))) * 180) / Math.PI);
    const lost = {};
    for (const s of [...sources].reverse()) {
      const cover = coverageOf(s, sources, lon, lat, (q) => lost[q]);
      if (!cover.some(Boolean)) continue;
      const up = depthOf(s, z), size = SIZE * 2 ** (z - up), g = new OffscreenCanvas(W, W).getContext('2d', { willReadFrequently: true }), from = (v) => Math.floor((v * SIZE - pad) / size), to = (v) => Math.ceil(((v + 1) * SIZE + pad) / size), jobs = [];
      g.imageSmoothingEnabled = false;
      for (let ty = from(y); ty < to(y); ty++) for (let tx = from(x); tx < to(x); tx++) {
        const job = tile(s, up, tx, ty), at = [tx * size - x * SIZE + pad, ty * size - y * SIZE + pad];
        if (job) jobs.push(job.then((image) => {
          if (image) g.drawImage(image, ...at, size, size);
          else for (let i = 0; i < n; i++) { const px = i % W, py = (i - px) / W; if (cover[i] && px >= at[0] && px < at[0] + size && py >= at[1] && py < at[1] + size) { cover[i] = 2; (lost[s.id] ??= new Uint8Array(n))[i] = 1; } }
        }));
      }
      await Promise.all(jobs);
      const px = g.getImageData(0, 0, W, W).data;
      for (let i = 0, m = 0; i < n; i++, m += 4) { if (cover[i] && known[i] !== 1) known[i] = cover[i]; if (cover[i] === 1 && px[m + 3] && !out[m + 3]) { out.set(px.subarray(m, m + 3), m); out[m + 3] = px[m + 3] * (s.opacity ?? 1); } }
    }
    const soft = pad ? addHalo(out, known.map((k) => (k === 1 ? 1 : 0)), W, W, 10) : out;
    renderNoData({ width: W, height: W, mask: known.map((k) => (k === 2 ? 0 : 1)) }, soft); // Schraffur: nicht gemessen oder nicht geladen
    return bitmap(new ImageData(soft, W, W), pad, pad, SIZE, SIZE);
  }
  live.set(key, compose);

  const farKey = () => (farMode(map) === 'clear' && (map.getPitch?.() ?? 0) > 55 ? `c${Math.floor(map.getZoom())}` : 'f');
  let farAt = farKey();
  const spec = () => ({ type: 'raster', tiles: [`${PROTOCOL}://${key}/${version}${farAt}/{z}/{x}/{y}`], tileSize: SIZE, maxzoom: Math.max(0, ...sources.map((s) => depthOf(s, 12))), attribution: [...new Set(sources.map((s) => s.attribution))].join(' | ') }), paint = () => { if (map.getLayer(id)) map.setPaintProperty(id, 'raster-opacity', 0.86 * opacity * dim); };
  let now = spec();
  const add = () => { map.addSource(id, now); map.addLayer({ id, type: 'raster', source: id, layout: { visibility: visible ? 'visible' : 'none' }, paint: { 'raster-fade-duration': 0, 'raster-resampling': 'nearest' } }, before); paint(); };
  const drop = () => { if (map.getLayer(id)) map.removeLayer(id); if (map.getSource(id)) map.removeSource(id); };
  add();
  // NDK „clear“: Was jenseits der Grenze liegt, hängt von Zoom und Neigung ab. Ändert sich das, bekommen die Kacheln neue Adressen.
  const onFar = () => { const k = farKey(); if (k === farAt || !map.getSource(id)) return; farAt = k; now = spec(); map.getSource(id).setTiles(now.tiles); };
  for (const ev of ['pme:far', 'zoomend', 'pitchend']) map.on(ev, onFar);
  function pixel(s, X, Y) {
    for (let z = depthOf(s, 18); z >= 0; z--) {
      const x = X * 2 ** z, y = Y * 2 ** z, image = tiles().peek(`${tileUrl(s.template, z, wrap(Math.floor(x), z), Math.floor(y))}#${s.validAt ?? ''}`);
      if (!image) continue;
      const g = new OffscreenCanvas(1, 1).getContext('2d'); g.drawImage(image, -Math.floor((x % 1) * image.width), -Math.floor((y % 1) * image.height));
      return g.getImageData(0, 0, 1, 1).data;
    }
    return null;
  }
  function at([lon, lat]) {
    const e = 1e-7, X = (lon + 180) / 360, Y = (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2, lost = (q) => (pixel(sources.find((s) => s.id === q), X, Y) ? null : [1]);
    const all = sources.map((s) => [s, coverageOf(s, sources, [lon - e, lon + e], [lat + e, lat - e], lost)[0]]).filter((c) => c[1]).reverse(), seen = all.filter((c) => c[1] === 1), s = (seen.find(([q]) => pixel(q, X, Y)) ?? seen[0] ?? all[0])?.[0];
    const p = s && pixel(s, X, Y), hit = p?.[3] ? classOf(s.legend, p[0], p[1], p[2]) : null, state = !s ? 'outside' : !seen.length ? 'uncovered' : !p ? 'loading' : !p[3] ? 'transparent' : hit ? 'class' : 'unclassified';
    return { state, source: s?.id ?? null, value: null, unit: hit?.unit ?? null, class: hit };
  }
  return {
    layerIds: [id], selectable: [],
    setVisible(v) { visible = v; map.setLayoutProperty(id, 'visibility', v ? 'visible' : 'none'); },
    setOpacity(k) { opacity = k; paint(); },
    context({ warnings }) { dim = warnings ? 0.72 : 1; paint(); },
    inspect: (p) => ({ kind: 'precipitation', ...at(p) }),
    /** Raster für Regenvorhänge aus geladenen Kacheln. Es gilt die UNTERE Klassengrenze: nie mehr Regen als belegt. */
    grid({ west, south, east, north }, width = 64, height = 64) {
      const values = Array.from({ length: width * height }, (_, i) => { const c = at([west + ((i % width) + 0.5) * (east - west) / width, north - (Math.floor(i / width) + 0.5) * (north - south) / height]); return c.state === 'transparent' ? 0 : c.unit === 'mm/h' ? c.class.from : null; });
      return { west, south, east, north, width, height, values, unit: 'mm/h' };
    },
    update(next, o) {
      sources = validateSources(next); opts = o ?? {};
      if (state() === shown) return;
      shown = state(); version++; abort.abort(); abort = new AbortController();
      // Altes Bild bleibt bis zum neuen stehen; andere Quellenangabe oder Tiefe verlangt eine neue Quelle.
      const old = now; now = spec();
      if (old.maxzoom === now.maxzoom && old.attribution === now.attribution) map.getSource(id).setTiles(now.tiles); else { drop(); add(); }
    },
    stats: () => ({ loaded, failed, cached: tiles().size(), sources: sources.length }),
    remove() { abort.abort(); live.delete(key); for (const ev of ['pme:far', 'zoomend', 'pitchend']) map.off(ev, onFar); drop(); }, // der gemeinsame Vorrat bleibt für die nächste Ebene
  };
} });
