// Bedienfeld der Gestenmessung: schwebt über der Karte, lässt sich verkleinern, die Aufzeichnung läuft dabei weiter.
// Berührungen des Feldes gehören nie zur Messung: Es liegt neben dem Kartenfeld, nicht darin.
import { PHASES, createGestureProbe } from './gestures.js';

const TEXT = {
  de: { title: 'Gestenmessung', idle: 'Zeichnet auf, was der Browser an Fingern meldet. Ohne Standort und Koordinaten. Die Bedienung der Karte bleibt unverändert.', start: 'Messung starten', stop: 'Messung beenden', reset: 'Zurücksetzen', min: 'Verkleinern', max: 'Öffnen', close: 'Schließen', mark: 'Jetzt markieren', try: 'Gesten der Karte neu starten', tryHint: 'Versuch, ob die Karte danach wieder normal reagiert. Beide Antworten helfen.', save: 'Bericht speichern', hand: 'An die Diagnose übergeben', git: 'Nach Git übertragen', events: 'Ereignisse', odd: 'Widersprüche', dropped: 'verworfen', none: 'keine Widersprüche', share: 'Teilen', saved: 'Liegt im Ordner „Downloads“:', shared: 'Geteilt.', handed: 'Übergeben. Zu finden in der Verwaltung unter Diagnose → Interaktion.', sent: 'Übertragen:', failed: 'Fehlgeschlagen:', wait: 'Einen Moment …', discard: 'Die Messung ist noch nicht gesichert. Noch einmal tippen zum Verwerfen.' },
  en: { title: 'Gesture recording', idle: 'Records what the browser reports about fingers. No location, no coordinates. Map control stays unchanged.', start: 'Start recording', stop: 'Stop recording', reset: 'Reset', min: 'Minimise', max: 'Open', close: 'Close', mark: 'Mark now', try: 'Restart map gestures', tryHint: 'Tests whether the map reacts normally afterwards. Either answer helps.', save: 'Save report', hand: 'Hand over to diagnostics', git: 'Transfer to Git', events: 'events', odd: 'contradictions', dropped: 'dropped', none: 'no contradictions', share: 'Share', saved: 'Saved to “Downloads”:', shared: 'Shared.', handed: 'Handed over. Find it in the administration under Diagnostics → Interaction.', sent: 'Transferred:', failed: 'Failed:', wait: 'One moment …', discard: 'The recording has not been saved. Tap again to discard.' },
};
const PHASE_EN = { normal: 'All normal', screenshot: 'Screenshot taken', faulty: 'Fault present', recovered: 'Normal again' };
export const FINDINGS = {
  'touch.ghost_reported': ['Finger gemeldet, dessen Aufsetzen nie kam', 'Finger reported that never touched down'], 'touch.more_than_pointers': ['Mehr Finger gemeldet, als Zeiger aufliegen', 'More fingers reported than pointers are down'], 'touch.silent_contact': ['Finger liegt lange ohne Lebenszeichen auf (Verdacht)', 'Finger resting silently for long (suspicion)'], 'touch.lost_end': ['Finger verschwunden ohne Ende', 'Finger vanished without end'], 'touch.restarted_without_end': ['Finger setzt auf, obwohl er noch auflag', 'Finger touched down while still down'], 'touch.move_without_start': ['Bewegung ohne Aufsetzen', 'Movement without touch down'], 'touch.end_without_start': ['Abheben ohne Aufsetzen', 'Lift without touch down'], 'touch.without_pointer': ['Berührung ohne Zeigerereignis', 'Touch without pointer event'],
  'pointer.first_not_primary': ['Erster Finger gilt nicht als erster', 'First finger is not primary'], 'pointer.stale_contact': ['Alter Zeiger liegt noch auf', 'Old pointer still down'], 'pointer.end_without_start': ['Zeiger endet ohne Beginn', 'Pointer ends without start'], 'handler.stuck': ['Geste aktiv, obwohl kein Finger aufliegt', 'Gesture active without a finger'], 'gesture.two_finger_with_one': ['Karte dreht, zoomt oder neigt bei nur einem bewegten Finger', 'Map rotates, zooms or tilts with only one moving finger'],
};
const CSS = `
:host{all:initial;position:absolute;inset:0;pointer-events:none;z-index:30;font:14px/1.4 system-ui,sans-serif;color:#e3e9f1;color-scheme:dark}
.box{pointer-events:auto;position:absolute;right:max(8px,env(safe-area-inset-right));top:var(--top,8px);width:min(330px,calc(100% - 16px));max-height:calc(100% - var(--top,8px) - 8px);overflow:auto;box-sizing:border-box;padding:12px 14px;background:#0a182af2;border:1px solid #7c6432;border-radius:14px;box-shadow:0 10px 30px #0009;touch-action:pan-y;overscroll-behavior:contain}
.box.small{width:auto;display:flex;gap:6px;align-items:center;padding:5px 6px 5px 12px;border-radius:99px;overflow:visible}
b{color:#d9b76a;font-size:15px}p{margin:6px 0;color:#aebccd}.row{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.head{display:flex;gap:6px;align-items:center}.head b{flex:1}
button{all:unset;box-sizing:border-box;cursor:pointer;min-height:40px;padding:8px 12px;border:1px solid #2b4a6b;border-radius:10px;background:#11263f;color:#e3e9f1;font:inherit;text-align:center;touch-action:manipulation}
button:focus-visible{outline:2px solid #d9b76a;outline-offset:2px}button.main{background:linear-gradient(180deg,#e3c47c,#bf9447);color:#1b1406;font-weight:600;border-color:#e3c47c}button:disabled{opacity:.45}button[aria-pressed=true]{border-color:#d9b76a}
.phases button{flex:1 1 44%}.dot{width:10px;height:10px;border-radius:50%;background:#6d8199;flex:none}.on .dot{background:#f0705f}ul{margin:6px 0;padding:0 0 0 18px;color:#e9b44c}.num{font-variant-numeric:tabular-nums;white-space:nowrap}`;

/**
 * host: Element der Karte (position: relative). options: { lang, versions, device, simulated, handOver?(report) → {id}, archive?(id) → {path, commit}, explain?(code) → Text, onClose? }
 */
export function openGesturePanel(host, map, { lang = 'de', handOver = null, archive = null, gitHint = '', explain = (c) => c, onClose = () => {}, top = 8, ...probeOptions } = {}) {
  const de = String(lang).toLowerCase().startsWith('de'), t = TEXT[de ? 'de' : 'en'], el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.flat().filter(Boolean)); return n; };
  const frame = el('div'), root = frame.attachShadow({ mode: 'open' }), box = el('section', { className: 'box', ariaLabel: t.title }); frame.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:30'; frame.style.setProperty('--top', `${top}px`); root.append(el('style', { textContent: CSS }), box);
  let small = false, message = '', kept = true, clock = 0, ended = false, asked = false, stored = null, busy = false;
  const probe = createGestureProbe(map, { ...probeOptions, onChange: () => paint() }), button = (text, onclick, cls = '', props = {}) => el('button', { type: 'button', className: cls, textContent: text, onclick, ...props });
  const time = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`, finding = (c) => FINDINGS[c]?.[de ? 0 : 1] ?? c, total = (s) => Object.values(s.contradictions).reduce((a, b) => a + b, 0);
  const guard = async (work) => { if (busy) return; busy = true; message = t.wait; paint(); try { message = await work(); kept = true; } catch (e) { message = `${t.failed} ${explain(e?.code ?? e?.message ?? '')}`; } busy = false; paint(); };
  const nameOf = (r) => `pme-gesten-${r.startedAt.slice(0, 19).replace(/[:T]/g, '-')}`, hand = async () => (stored ??= await handOver(probe.report()));
  /** Mit Home Assistant kommt die Datei vom Server. Die App für Android vergibt sonst einen Namen aus Zufallszeichen. */
  const save = () => guard(async () => {
    const file = handOver ? (stored = await handOver(probe.report())).download : null, /* jedes Mal neu: die Adresse läuft ab */ r = probe.report(), name = file?.name ?? `${nameOf(r)}.json`, a = el('a', { href: file?.url ?? URL.createObjectURL(new Blob([JSON.stringify(r)], { type: 'application/json' })), download: name });
    root.append(a); a.click(); a.remove(); if (!file) setTimeout(() => URL.revokeObjectURL(a.href), 60000); return `${t.saved} ${name}`;
  });
  /** Direkt in eine andere App geben. Browser teilen nur Textdateien, deshalb .txt; der Inhalt ist derselbe. */
  const sharable = () => { const r = probe.report(), file = new File([JSON.stringify(r)], `${nameOf(r)}.txt`, { type: 'text/plain' }); return navigator.canShare?.({ files: [file] }) ? file : null; };
  const share = () => guard(async () => { try { await navigator.share({ files: [sharable()] }); return t.shared; } catch (e) { if (e?.name === 'AbortError') return ''; throw e; } });
  const close = () => { if (!kept && !asked) { asked = true; message = t.discard; paint(); return; } api.close(); };
  function paint() {
    if (ended) return; const s = probe.state(), run = probe.recording, at = root.activeElement?.dataset.k; box.className = `box${small ? ' small' : ''}${run ? ' on' : ''}`;
    if (run) kept = false; clearInterval(clock); if (run) clock = setInterval(tick, 1000);
    const numbers = el('span', { className: 'num', role: 'status', textContent: s ? line(s) : '' }); box.dataset.recording = String(run);
    if (small) box.replaceChildren(el('span', { className: 'dot' }), numbers, button(t.max, () => { small = false; paint(); }));
    else box.replaceChildren(...[
      el('div', { className: 'head' }, el('span', { className: 'dot' }), el('b', { textContent: t.title }), button(t.min, () => { small = true; paint(); }), button('✕', close, '', { ariaLabel: t.close })),
      s ? null : el('p', { textContent: t.idle }), s ? el('p', {}, numbers) : null,
      s && total(s) ? el('ul', {}, Object.entries(s.contradictions).map(([c, n]) => el('li', { textContent: `${finding(c)}: ${n}` }))) : s ? el('p', { textContent: t.none }) : null,
      run ? [el('p', { textContent: `${t.mark}:` }), el('div', { className: 'row phases' }, PHASES.map(([id, name]) => button(de ? name : PHASE_EN[id], () => probe.mark(id), '', { ariaPressed: String(s.phases.at(-1)?.[1] === id) }))), el('div', { className: 'row' }, button(t.try, () => probe.recover())), el('p', { textContent: t.tryHint })] : null,
      el('div', { className: 'row' }, run ? button(t.stop, () => { probe.stop(); paint(); }, 'main') : s ? null : button(t.start, begin, 'main'), s ? button(t.reset, () => { stored = null; asked = false; message = ''; if (!run) begin(); else probe.reset(); }) : null),
      s && !run ? el('div', { className: 'row' }, button(t.save, save, handOver ? '' : 'main', { disabled: busy }), sharable() ? button(t.share, share, '', { disabled: busy }) : null, handOver ? button(t.hand, () => guard(async () => { await hand(); return t.handed; }), '', { disabled: busy || !!stored }) : null, archive ? button(t.git, () => guard(async () => { const r = await archive((await hand()).id); return `${t.sent} ${r.path.split('/').at(-1)} (${r.commit.slice(0, 7)})`; }), 'main', { disabled: busy }) : null) : null,
      s && !run && !archive && gitHint ? el('p', { textContent: gitHint }) : null,
      message ? el('p', { role: 'status', textContent: message }) : null].flat().filter(Boolean));
    if (at) root.querySelector(`[data-k="${at}"]`)?.focus();
  }
  const line = (s) => `${time(s.durationMs)} · ${small ? `${total(s)} ${t.odd}` : `${s.events} ${t.events}${s.dropped ? ` (${s.dropped} ${t.dropped})` : ''}`}`;
  const tick = () => { const n = box.querySelector('.num'), s = probe.state(); if (n && s) n.textContent = line(s); };
  const begin = () => { stored = null; asked = false; message = ''; probe.start(); small = true; paint(); };
  const api = {
    probe, element: frame,
    get minimized() { return small; },
    /** Alles beenden und freigeben. Eine nicht gesicherte Messung geht vorher an die Diagnose, wenn es einen Weg dorthin gibt. */
    close({ keep = false } = {}) { if (ended) return; const open = !kept && !stored && probe.state(); probe.stop(); const last = open && keep && handOver ? probe.report() : null; ended = true; clearInterval(clock); probe.dispose(); frame.remove(); onClose(); if (last) Promise.resolve(handOver(last)).catch(() => {}); },
  };
  host.append(frame); paint(); return api;
}
