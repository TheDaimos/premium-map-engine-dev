// Zustand der Daten je Ebene. Fehlende Daten sind keine Entwarnung.
import { QUALITY, SEMANTICS } from '../core/contract.js';
import { formatTime } from '../core/time-machine.js';

export function createStatusList({ root, timeZone = 'UTC', all = false }) {
  const list = document.createElement('ul'); list.className = 'pme-status'; list.setAttribute('role', 'status'); root.append(list);
  return {
    element: list,
    set(layers = [], rejected = []) {
      const row = (quality, text, title = '') => { const li = document.createElement('li'); li.dataset.quality = quality; li.textContent = text; li.title = title; return li; };
      const rows = layers.filter((l) => all || l.meta.quality !== 'ok').map(({ meta: m, type }) => row(m.quality, `${m.title || type}: ${QUALITY[m.quality]}${m.validAt ? ` · Stand ${formatTime(m.validAt, { timeZone })}` : ''}`, [SEMANTICS[m.semantics], m.source].filter(Boolean).join(' · ')));
      const byReason = new Map(); for (const r of rejected) byReason.set(r.reason, [...(byReason.get(r.reason) ?? []), r.what]);
      rows.push(...[...byReason].map(([reason, what]) => row('missing', `${what.length > 2 ? `${what.length} Angaben` : what.join(', ')}: ${reason}`, what.join(', '))));
      list.replaceChildren(...rows); list.hidden = !rows.length;
    },
    destroy() { list.remove(); },
  };
}
