// Zeitvorschau: zeichnet wenige Standbilder nacheinander mit EINER kleinen Hilfskarte und baut sie danach ab.
// Es laufen nie mehrere Vorschaukarten gleichzeitig; ein neuer Auftrag bricht den alten ab.
export function createSnapshots({ times, make, draw, width = 288, height = 162, limit = 6 }) {
  let cancelled = false, map = null, stop;
  const stopped = new Promise((resolve) => { stop = resolve; });
  const host = document.createElement('div');
  Object.assign(host.style, { position: 'fixed', left: '-4000px', top: '0', width: `${width}px`, height: `${height}px`, pointerEvents: 'none' }); host.setAttribute('aria-hidden', 'true');
  const close = () => { map?.destroy(); map = null; host.remove(); };
  const work = (async () => {
    document.body.append(host);
    try {
      map = make(host);
      await Promise.race([stopped, new Promise((resolve) => (map.ready ? resolve() : map.on('ready', resolve)))]);
      const out = [];
      for (const [i, time] of times.slice(0, limit).entries()) {
        if (cancelled) return null;
        draw(map, time, i === 0);
        const canvas = await Promise.race([stopped, map.snapshot({ width, height })]);
        if (cancelled) return null;
        out.push({ time, canvas });
      }
      return cancelled ? null : out;
    } finally { close(); }
  })();
  return { result: work, /** Bricht sofort ab und gibt die Hilfskarte frei. */ cancel() { cancelled = true; stop(null); close(); } };
}
