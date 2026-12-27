// Pegel-Ganglinie oder Niederschlagsverlauf. Lücken bleiben Lücken, Prognosen brauchen ihre Ausgabezeit, Richtwerte Namen und Quelle.
import { formatTime } from '../core/time-machine.js';

const KIND = { observation: ['Messung', ''], forecast: ['Prognose', '6 4'], tide: ['Gezeitenvorausberechnung', '1.5 4'] }, NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs, parent, text) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); if (text !== undefined) n.textContent = text; parent?.append(n); return n; };
const el = (tag, cls, parent, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; parent?.append(n); return n; };
const de = (v) => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('de-DE');

export function prepareSeries({ points = [], unit = null, maxGapMinutes } = {}) {
  const rejected = [], groups = new Map();
  for (const p of points) {
    const t = Date.parse(p.time), kind = KIND[p.kind] ? p.kind : 'observation', reason = !Number.isFinite(t) ? 'Zeit fehlt' : kind !== 'observation' && !p.issuedAt ? 'Prognose ohne Ausgabezeit' : null;
    if (reason) { rejected.push({ what: p.time ?? 'Wert', reason }); continue; }
    if (!groups.has(kind)) groups.set(kind, []);
    groups.get(kind).push({ t, v: Number.isFinite(p.value) ? p.value : null, issuedAt: p.issuedAt });
  }
  const lines = [...groups].map(([kind, list]) => {
    list.sort((a, b) => a.t - b.t);
    const steps = list.slice(1).map((p, i) => p.t - list[i].t).sort((a, b) => a - b), gap = maxGapMinutes ? maxGapMinutes * 60000 : (steps[steps.length >> 1] ?? 0) * 2.5, parts = [];
    list.forEach((p, i) => { if (p.v === null) return; const before = list[i - 1]; if (!before || before.v === null || (gap && p.t - before.t > gap)) parts.push([]); parts.at(-1).push(p); });
    return { kind, list, parts, issuedAt: kind === 'observation' ? null : list.map((p) => p.issuedAt).filter(Boolean).sort().at(-1) ?? null };
  });
  return { unit, lines, rejected };
}
const nice = (lo, hi) => { const raw = (hi - lo || Math.abs(hi) || 1) / 4, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].find((k) => k * p >= raw) * p, out = []; for (let v = Math.floor(lo / step) * step; v < hi + step; v += step) out.push(Math.round(v * 1e6) / 1e6); return out; };

export function createSeriesChart({ root, ...first }) {
  const box = el('figure', 'pme-series', root); let state = { title: '', series: {}, marks: [], now: Date.now(), timeZone: 'UTC', width: 560, ...first }, rejected = [], drawn = 0;
  function draw() {
    const { title, series, marks, timeZone } = state, now = new Date(state.now).getTime(), data = prepareSeries(series), all = data.lines.flatMap((l) => l.list.filter((p) => p.v !== null)), unit = data.unit ?? '';
    rejected = data.rejected; box.replaceChildren();
    const head = el('figcaption', '', box); el('b', '', head, title); el('span', '', head, [unit && series.datum ? `${unit} über ${series.datum}` : unit, series.source].filter(Boolean).join(' · '));
    if (!all.length || !unit) { el('p', 'pme-series-empty', box, unit || !all.length ? 'Keine Messreihe geliefert.' : 'Einheit fehlt: Werte werden nicht gezeichnet.'); return; }
    const W = Math.max(280, Math.round(box.clientWidth || state.width)), H = 210, L = 46, R = 12, T = 12, B = 26, t0 = Math.min(...all.map((p) => p.t)), t1 = Math.max(...all.map((p) => p.t), t0 + 1);
    const levels = marks.filter((m) => Number.isFinite(m.value) && m.label && m.source), ticks = nice(Math.min(...all.map((p) => p.v)), Math.max(...all.map((p) => p.v))), lo = ticks[0], hi = ticks.at(-1);
    const x = (t) => L + ((t - t0) / (t1 - t0)) * (W - L - R), y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B), last = data.lines.find((l) => l.kind === 'observation')?.list.filter((p) => p.v !== null && p.t <= now).at(-1);
    const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', tabindex: '0', 'aria-label': `${title}: ${last ? `zuletzt ${de(last.v)} ${unit} um ${formatTime(last.t, { timeZone })}` : 'keine aktuelle Messung'}; ${data.lines.some((l) => l.kind === 'forecast') ? 'mit Prognose' : 'keine Prognose geliefert'}. Pfeiltasten lesen einzelne Werte.` }, box);
    for (const v of ticks) { svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'grid' }, s); svg('text', { x: L - 6, y: y(v) + 3.5, class: 'tick', 'text-anchor': 'end' }, s, de(v)); }
    const hours = [1, 2, 3, 6, 12, 24, 48, 96, 168].find((h) => (t1 - t0) / 36e5 / h <= W / 90) ?? 336;
    for (let t = Math.ceil(t0 / 36e5 / hours) * hours * 36e5; t <= t1; t += hours * 36e5) svg('text', { x: Math.min(W - R - 14, Math.max(L + 14, x(t))), y: H - 8, class: 'tick', 'text-anchor': 'middle' }, s, hours >= 24 ? new Intl.DateTimeFormat('de-DE', { timeZone, day: '2-digit', month: '2-digit' }).format(t) : formatTime(t, { timeZone, zone: false }));
    for (const m of levels) if (m.value >= lo && m.value <= hi) { svg('line', { x1: L, x2: W - R, y1: y(m.value), y2: y(m.value), class: 'mark' }, s); svg('text', { x: W - R, y: y(m.value) - 4, class: 'tick', 'text-anchor': 'end' }, s, m.label); }
    for (const l of data.lines) for (const part of l.parts) if (part.length > 1) svg('path', { d: part.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join(''), class: `line ${l.kind}`, 'stroke-dasharray': KIND[l.kind][1] }, s); else svg('circle', { cx: x(part[0].t), cy: y(part[0].v), r: 3, class: `dot ${l.kind}` }, s);
    if (now > t0 && now < t1) { svg('line', { x1: x(now), x2: x(now), y1: T, y2: H - B, class: 'now' }, s); svg('text', { x: x(now) + 4, y: T + 8, class: 'tick' }, s, 'Jetzt'); }
    const times = [...new Set(all.map((p) => p.t))].sort((a, b) => a - b), hair = svg('line', { y1: T, y2: H - B, class: 'hair', visibility: 'hidden' }, s), out = el('output', '', box); let at = -1;
    const read = (i) => { at = Math.min(times.length - 1, Math.max(0, i)); const t = times[at]; hair.setAttribute('x1', x(t)); hair.setAttribute('x2', x(t)); hair.setAttribute('visibility', 'visible'); out.replaceChildren(); el('span', '', out, formatTime(t, { timeZone, date: true })); for (const l of data.lines) { const p = l.list.find((q) => q.t === t && q.v !== null); if (p) { const k = el('span', `key ${l.kind}`, out); el('b', '', k, `${de(p.v)} ${unit}`); k.append(` ${KIND[l.kind][0]}`); } } };
    const rest = () => { hair.setAttribute('visibility', 'hidden'); at = -1; out.replaceChildren(); if (last) el('span', '', out, `Letzte Messung ${de(last.v)} ${unit}, ${formatTime(last.t, { timeZone, date: true })}`); };
    s.addEventListener('pointermove', (e) => { const r = s.getBoundingClientRect(), t = t0 + (((e.clientX - r.left) * W / r.width - L) / (W - L - R)) * (t1 - t0); read(times.reduce((best, q, i) => (Math.abs(q - t) < Math.abs(times[best] - t) ? i : best), 0)); });
    s.addEventListener('pointerleave', rest); s.addEventListener('blur', rest);
    s.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); read(at < 0 ? (d > 0 ? 0 : times.length - 1) : at + d); } });
    rest();
    const legend = el('p', 'pme-series-legend', box);
    for (const l of data.lines) el('span', `key ${l.kind}`, legend, `${KIND[l.kind][0]}${l.issuedAt ? `, ausgegeben ${formatTime(l.issuedAt, { timeZone, date: true })}` : ''}`);
    if (!data.lines.some((l) => l.kind === 'forecast')) el('span', '', legend, 'Keine Prognose geliefert');
    for (const m of levels) if (m.value < lo || m.value > hi) el('span', '', legend, `${m.label}: ${de(m.value)} ${unit} (außerhalb des Bilds)`);
    for (const m of levels) el('span', '', legend, `${m.label}: ${m.source}`);
    const table = el('details', '', box); el('summary', '', table, 'Werte als Tabelle');
    table.addEventListener('toggle', () => { if (!table.open || table.children.length > 1) return; const t = el('table', '', table), row = (a, tag = 'td') => { const r = el('tr', '', t); for (const c of a) el(tag, '', r, c); }; row(['Zeit', `Wert (${unit})`, 'Art'], 'th'); for (const l of data.lines) for (const p of l.list) row([formatTime(p.t, { timeZone, date: true }), p.v === null ? 'kein Wert' : de(p.v), KIND[l.kind][0]]); });
  }
  const size = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => { const w = box.clientWidth; if (w && Math.abs(w - drawn) > 24) { drawn = w; draw(); } });
  drawn = box.clientWidth; draw(); size?.observe(box);
  return { element: box, get rejected() { return rejected; }, set(patch) { state = { ...state, ...patch }; draw(); }, destroy() { size?.disconnect(); box.remove(); } };
}
