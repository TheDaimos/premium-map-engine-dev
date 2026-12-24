// Ansichtsleiste für Anwendungen: liegt neben oder unter der Karte, nie darüber. Reines DOM, keine Globalen, Shadow-DOM-tauglich.
import { VIEW_PROFILES, VIEW_IDS } from '../views/profiles.js';

const ICONS = {
  classic: '<path d="M13 2.5 5.5 13.5H11L9.5 21.5 18.5 9.5H12.8L15.5 2.5Z"/>',
  storm3d: '<path d="M6.5 14.5a3.8 3.8 0 0 1 .4-7.6 5.3 5.3 0 0 1 10-1 4.4 4.4 0 0 1 .8 8.6"/><path d="M12.5 11 9.5 16h4l-2.5 5.5"/>',
  radar: '<path d="M12 3C8.5 8 6 11 6 14.5a6 6 0 0 0 12 0C18 11 15.5 8 12 3Z"/><path d="M9 15a3 3 0 0 0 3 3"/>',
  synoptic: '<path d="M2.5 8c4-4 7 3 11 0s6-3 8-1M2.5 13c4-4 7 3 11 0s6-3 8-1M2.5 18c4-4 7 3 11 0s6-3 8-1"/>',
  hazard: '<path d="M12 3.5 21.5 20h-19Z"/><path d="M12 9.5v5M12 17.2v.1"/>',
  time: '<circle cx="12" cy="12.5" r="8.5"/><path d="M12 7.5v5l3.4 2M4 3.5l1 4 4-1"/>',
};
/**
 * createViewBar({ root, onSelect, capabilities?, views? }) -> { element, set(view, { timeOpen }), setCapabilities(), destroy() }
 * Nicht verfügbare Ansichten bleiben sichtbar, sind gesperrt und nennen den Grund.
 */
export function createViewBar({ root, onSelect, views = VIEW_IDS, label = 'Ansicht' }) {
  const nav = document.createElement('div'); nav.className = 'pme-views'; nav.setAttribute('role', 'toolbar'); nav.setAttribute('aria-label', label);
  const buttons = new Map(views.map((id) => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.view = id; b.setAttribute('aria-pressed', 'false');
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[id] ?? ''}</svg><span></span>`; b.lastChild.textContent = VIEW_PROFILES[id].label;
    b.addEventListener('click', () => { if (b.getAttribute('aria-disabled') !== 'true') onSelect(id); });
    nav.append(b);
    return [id, b];
  }));
  nav.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key], list = [...buttons.values()], at = list.indexOf(nav.getRootNode().activeElement);
    if (!step || at < 0) return;
    e.preventDefault(); list[(at + step + list.length) % list.length].focus();
  });
  root.append(nav);
  return {
    element: nav,
    set(view, { timeOpen = false } = {}) { for (const [id, b] of buttons) b.setAttribute('aria-pressed', String(id === 'time' ? timeOpen : id === view)); },
    setCapabilities(c) { for (const [id, b] of buttons) { const ok = c.views[id] !== false; b.setAttribute('aria-disabled', String(!ok)); b.title = ok ? VIEW_PROFILES[id].label : `${VIEW_PROFILES[id].label}: keine passenden Daten geliefert`; } },
    destroy() { nav.remove(); },
  };
}
