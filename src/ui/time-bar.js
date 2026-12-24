// Zeitleiste: links Vergangenheit, Mitte Jetzt, rechts Prognose. Kompakt eine Zeile, aufgeklappt mit Vorschaubildern.
// Steuert nur die übergebene Zeitachse; Daten, Lücken und Beschriftung liefert die Anwendung.
import { formatTime } from '../core/time-machine.js';

const el = (tag, cls, attrs = {}) => { const n = document.createElement(tag); if (cls) n.className = cls; for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
const SVG = { start: '<path d="M6 5v14M19 5 9 12l10 7Z"/>', back: '<path d="M16 5 7 12l9 7Z"/>', play: '<path d="M7 4.5v15l12-7.5Z"/>', pause: '<path d="M8 5v14M16 5v14"/>', forward: '<path d="m8 5 9 7-9 7Z"/>', end: '<path d="M18 5v14M5 5l10 7L5 19Z"/>', open: '<path d="m6 15 6-6 6 6"/>' };
const PHASE = { live: 'Jetzt', history: 'Rückblick', forecast: 'Prognose' };

/**
 * createTimeBar({ root, timeline, times, now, timeZone?, gaps?: [{from,to}], onOpen? })
 * -> { element, refresh(), setGaps(), setThumbnails([{ time, canvas }]), setOpen(), destroy() }
 */
export function createTimeBar({ root, timeline, times, now, timeZone = 'UTC', gaps = [], onOpen }) {
  const list = times.map((t) => new Date(t).getTime()).sort((a, b) => a - b), first = list[0], last = list.at(-1), nowMs = new Date(now).getTime(), share = (t) => ((t - first) / Math.max(1, last - first)) * 100;
  const nowAt = Math.min(100, Math.max(0, share(nowMs))), hours = (last - first) / 36e5;
  const bar = el('div', 'pme-time', { role: 'group', 'aria-label': 'Zeitreise' }), thumbs = el('div', 'pme-time-thumbs'), row = el('div', 'pme-time-row');
  const button = (key, name, fn) => { const b = el('button', `pme-time-${key}`, { type: 'button', 'aria-label': name, title: name }); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${SVG[key]}</svg>`; b.addEventListener('click', fn); return b; };
  const go = (fn) => () => { timeline.pause(); fn(); };
  const start = button('start', 'Zum Anfang', go(() => timeline.seek(0))), back = button('back', 'Schritt zurück', go(() => timeline.step(-1))), play = button('play', 'Wiedergabe', () => (timeline.state().playing ? timeline.pause() : timeline.play())), forward = button('forward', 'Schritt vor', go(() => timeline.step(1))), end = button('end', 'Zum Ende', go(() => timeline.seek(list.length - 1)));
  const live = el('button', 'pme-time-live', { type: 'button' }); live.textContent = 'Jetzt'; live.addEventListener('click', () => timeline.live());
  const scale = el('div', 'pme-time-scale'), input = el('input', '', { type: 'range', min: '0', max: String(list.length - 1), step: '1', 'aria-label': 'Zeitpunkt' }), ticks = el('div', 'pme-time-ticks', { 'aria-hidden': 'true' }), holes = el('div', 'pme-time-gaps'), mark = el('div', 'pme-time-now', { 'aria-hidden': 'true' });
  scale.style.setProperty('--now', `${nowAt}%`); mark.style.left = `${nowAt}%`;
  const label = el('output', 'pme-time-label'), speed = el('select', 'pme-time-speed', { 'aria-label': 'Geschwindigkeit' });
  for (const [v, t] of [[0.5, '0,5×'], [1, '1×'], [2, '2×'], [4, '4×'], [-1, 'Rückwärts']]) { const o = el('option', '', { value: String(v) }); o.textContent = t; o.selected = v === 1; speed.append(o); }
  speed.addEventListener('change', () => { const v = +speed.value; timeline.setDirection(v); timeline.setSpeed(Math.abs(v)); });
  const open = button('open', 'Zeitleiste auf- oder zuklappen', () => api.setOpen(!bar.hasAttribute('data-open')));
  input.addEventListener('input', () => { timeline.pause(); timeline.seek(+input.value); });
  input.addEventListener('keydown', (e) => { if (e.key === ' ') { e.preventDefault(); play.click(); } });

  // Teilstriche in ganzen Stunden, höchstens etwa neun Beschriftungen.
  const step = [0.5, 1, 2, 3, 6, 12, 24, 48].find((s) => hours / s <= 8) ?? 96;
  for (let k = Math.ceil((first - nowMs) / 36e5 / step); nowMs + k * step * 36e5 <= last; k++) {
    const h = k * step, s = el('span'); s.style.left = `${share(nowMs + h * 36e5)}%`; s.textContent = h === 0 ? 'Jetzt' : `${h > 0 ? '+' : '−'}${String(Math.abs(h)).replace('.', ',')} h`; if (!h) s.className = 'now'; ticks.append(s);
  }
  scale.append(holes, mark, input, ticks); row.append(start, back, play, forward, end, scale, label, speed, live, open); bar.append(thumbs, row); root.append(bar);

  function refresh() {
    const s = timeline.state();
    input.value = s.index; bar.dataset.phase = s.phase;
    const text = formatTime(s.time, { timeZone, date: hours > 20 });
    label.replaceChildren(Object.assign(el('b'), { textContent: PHASE[s.phase] }), ` ${text}`); input.setAttribute('aria-valuetext', `${PHASE[s.phase]}, ${text}`);
    play.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${s.playing ? SVG.pause : SVG.play}</svg>`; play.setAttribute('aria-pressed', String(s.playing)); play.setAttribute('aria-label', s.playing ? 'Anhalten' : 'Wiedergabe');
    for (const t of thumbs.children) t.setAttribute('aria-pressed', String(t.dataset.time === s.time));
  }
  const off = timeline.onChange(refresh);
  const api = {
    element: bar, input, label, play, start, back, forward, end, live, speed, open, refresh,
    get isOpen() { return bar.hasAttribute('data-open'); },
    setOpen(v) { bar.toggleAttribute('data-open', v); open.setAttribute('aria-expanded', String(v)); onOpen?.(v); },
    setGaps(next) { holes.replaceChildren(...next.map((g) => { const a = share(new Date(g.from).getTime()), b = share(new Date(g.to).getTime()), n = el('i', '', { title: 'Keine Daten' }); n.style.left = `${a}%`; n.style.width = `${Math.max(0.6, b - a)}%`; return n; })); },
    setThumbnails(items) {
      thumbs.replaceChildren(...items.map(({ time, canvas }) => {
        const b = el('button', '', { type: 'button', 'data-time': new Date(time).toISOString(), 'aria-label': `Zu ${formatTime(time, { timeZone })}` }), t = el('span'), d = Math.round((new Date(time).getTime() - nowMs) / 6e4);
        t.textContent = d === 0 ? 'Jetzt' : Math.abs(d) >= 120 ? `${d > 0 ? '+' : '−'}${String(Math.round(Math.abs(d) / 6) / 10).replace('.', ',')} h` : `${d > 0 ? '+' : '−'}${Math.abs(d)} min`; if (d > 0) b.dataset.forecast = '';
        if (canvas) b.append(canvas); b.append(t); b.addEventListener('click', () => { timeline.pause(); timeline.seekTime(time); }); return b;
      })); refresh();
    },
    destroy() { off(); bar.remove(); },
  };
  api.setGaps(gaps); refresh();
  return api;
}
