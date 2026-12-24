// Meldet, ob eine Karte gerade gesehen werden kann. Alle Animationen richten sich danach:
// verborgener Tab, geschlossene oder weggescrollte Karte -> keine Schleife, keine Rechenzeit.
const known = new WeakMap();

function create(map) {
  const listeners = new Set(), element = map.getContainer();
  let intersecting = true, moving = false;
  let last = null;
  const active = () => !document.hidden && intersecting && element.clientWidth > 0 && element.clientHeight > 0;
  const notify = () => { const now = active(); if (now !== last) { last = now; for (const fn of listeners) fn(now); } };
  const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((e) => { intersecting = e.at(-1).isIntersecting; notify(); });
  const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(notify);
  const onMove = () => { moving = true; }, onStill = () => { moving = false; map.triggerRepaint(); };
  observer?.observe(element); resize?.observe(element);
  document.addEventListener('visibilitychange', notify);
  map.on('movestart', onMove); map.on('moveend', onStill);
  last = active();
  return {
    active, get moving() { return moving; },
    subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
        if (listeners.size) return;
        observer?.disconnect(); resize?.disconnect();
        document.removeEventListener('visibilitychange', notify);
        map.off('movestart', onMove); map.off('moveend', onStill);
        known.delete(map);
      };
    },
  };
}

/** Gemeinsamer Beobachter je Karte; er räumt sich mit dem letzten Abonnenten selbst ab. */
export function activityOf(map) {
  if (!known.has(map)) known.set(map, create(map));
  return known.get(map);
}
