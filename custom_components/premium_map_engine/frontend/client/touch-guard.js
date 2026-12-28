// Schutz vor Phantomfingern („3-Finger-Joe“). Belegt durch eine Messung auf Christians Android-Gerät am 28.12.2026.
//
// Nach dem Drei-Finger-Screenshot meldet die Android-App in TouchEvent.touches weiter Finger, die niemand auflegt. MapLibre zählt genau
// diese Liste und hält einen einzelnen Finger deshalb für eine Zweifingergeste: Die Karte dreht und zoomt, statt sich zu verschieben.
// Neue Finger kommen dagegen richtig an. Der Schutz nimmt nur nachgewiesene Phantome aus der Liste, die die Karte liest.
//
// Ohne Phantome geschieht nichts: keine Sperre, kein preventDefault, kein Zeitgeber, keine geänderten Ereignisse. Alle Gesten bleiben die von MapLibre.

const originals = new WeakMap();
/** Fingerliste, wie der Browser sie gemeldet hat – auch wenn der Schutz sie für die Karte bereinigt hat. */
export const rawTouches = (event) => originals.get(event) ?? event.touches;

/**
 * Wer liegt wirklich auf? Rein rechnend, ohne DOM.
 * Ein gemeldeter Finger gilt als Phantom, wenn sein Ende belegt ist und er sich seitdem nicht rührt:
 * - sein Beginn wurde nie gesehen,
 * - sein Zeiger ist beendet oder gehört jetzt einem neuen Finger,
 * - die Berührung wurde vom System abgebrochen. Gemessen: Beim Drei-Finger-Screenshot nennt touchcancel nur einen der drei Finger,
 *   für die anderen beiden kommt weder ein Ende noch pointercancel. Ein Abbruch gilt immer der ganzen Berührung,
 * - ein neuer Finger ist der erste (isPrimary): Dann liegt sonst keiner auf,
 * - andere Finger haben seither zweimal aufgesetzt und abgehoben, ohne dass er sich im Geringsten bewegt hat.
 * Finger ohne jedes Zeigerereignis gelten als echt, sobald ihr Beginn gesehen wurde: Es gibt Geräte, die Zeiger ganz auslassen.
 */
export function createPhantomTracker() {
  const fingers = new Map(), waiting = []; let phantoms = new Set(); // Kennung → { pointer, over, quiet }
  const fresh = (pointer = null) => ({ pointer, over: false, quiet: 0 }), endAll = () => { for (const f of fingers.values()) f.over = true; };
  return {
    pointer(type, id, primary = false) {
      for (const f of fingers.values()) if (f.pointer === id) f.over = true; // beendet, abgebrochen oder neu vergeben
      const i = waiting.indexOf(id); if (i >= 0) waiting.splice(i, 1);
      if (type === 'pointerdown') { if (primary) endAll(); waiting.push(id); if (waiting.length > 8) waiting.shift(); }
    },
    /** Liefert die Kennungen der Phantome für dieses Ereignis. */
    touch(type, reported, changed) {
      const alive = (id, f) => { fingers.set(id, f); phantoms.delete(id); };
      if (type === 'touchstart') for (const id of changed) alive(id, fresh(waiting.shift()));
      else if (type === 'touchmove') for (const id of changed) alive(id, fresh(fingers.get(id)?.pointer)); // rührt sich, also echt
      else { for (const id of changed) { fingers.delete(id); phantoms.delete(id); } if (type === 'touchcancel') endAll(); else for (const f of fingers.values()) f.quiet++; }
      const listed = new Set(reported); for (const id of fingers.keys()) if (!listed.has(id)) fingers.delete(id);
      // Neu beurteilt wird nur beim Aufsetzen eines Fingers.
      const gone = (id) => { const f = fingers.get(id); return !f || f.over || f.quiet >= 2; };
      phantoms = new Set(type === 'touchstart' ? reported.filter((id) => !changed.includes(id) && gone(id)) : [...phantoms].filter((id) => listed.has(id)));
      return phantoms;
    },
    get phantoms() { return [...phantoms]; },
  };
}

/** Schutz an einer MapLibre-Karte. onChange({ active, phantoms }) meldet Beginn und Ende des Zustands. */
export function guardTouches(map, { onChange = () => {} } = {}) {
  const box = map.getCanvasContainer(), tracker = createPhantomTracker(), options = { passive: true, capture: true }, off = [];
  const state = { active: false, episodes: 0, corrected: 0, phantoms: 0 };
  const onMap = (t) => t.target instanceof Node && box.contains(t.target);
  const pointer = (e) => { if (e.pointerType === 'touch') tracker.pointer(e.type, e.pointerId, e.isPrimary); };
  const touch = (e) => {
    // Darf der Browser selbst schieben, enden Zeiger auch bei echten Fingern. Dann ist die Buchführung kein Beweis.
    const all = [...e.touches], ids = tracker.touch(e.type, all.filter(onMap).map((t) => t.identifier), [...e.changedTouches].filter(onMap).map((t) => t.identifier)), sure = ids.size > 0 && getComputedStyle(box).touchAction === 'none';
    if (sure) {
      const real = all.filter((t) => !onMap(t) || !ids.has(t.identifier)); originals.set(e, all); Object.defineProperty(e, 'touches', { value: real, configurable: true }); state.corrected++;
    }
    if (e.type !== 'touchstart' || (sure === state.active && ids.size === state.phantoms)) return;
    if (sure && !state.active) { state.episodes++; map.stop(); } // einmal je Störung: angefangene Geste der verschwundenen Finger beenden
    state.active = sure; state.phantoms = sure ? ids.size : 0; onChange({ ...state });
  };
  for (const n of ['pointerdown', 'pointerup', 'pointercancel']) { box.addEventListener(n, pointer, options); off.push(() => box.removeEventListener(n, pointer, options)); }
  for (const n of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) { box.addEventListener(n, touch, options); off.push(() => box.removeEventListener(n, touch, options)); }
  return { get state() { return { ...state }; }, stop() { for (const f of off.splice(0)) f(); } };
}
