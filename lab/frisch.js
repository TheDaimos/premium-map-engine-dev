// Neue Fassung sofort zeigen: GitHub Pages lässt Browser Dateien bis zu zehn Minuten behalten. Beim Öffnen wird der Stand geprüft,
// geänderte Dateien werden frisch geholt und die Seite einmal neu geladen. Lokal gibt es keine stand.json, dann passiert nichts.
(async () => {
  if (location.protocol !== 'https:') return;
  const KEY = 'pme-lab-stand', root = new URL('../', location.href);
  const read = async () => { const r = await fetch(new URL('stand.json', root), { cache: 'no-store' }); return r.ok ? r.json() : null; };
  const show = (s) => { const n = document.getElementById('stand'); if (n) n.textContent = ` · ${new Date(s.time).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`; };
  const renew = async (s) => {
    try { if (localStorage.getItem(KEY) === s.id) return false; localStorage.setItem(KEY, s.id); if (localStorage.getItem(KEY) !== s.id) return false; } catch { return false; }
    await Promise.all(s.files.map((f) => fetch(new URL(f, root), { cache: 'reload' }).catch(() => null)));
    await fetch(location.href, { cache: 'reload' }).catch(() => null);
    return true;
  };
  try {
    const now = await read(); if (!now) return;
    if (await renew(now)) { location.reload(); return; }
    show(now);
    document.addEventListener('visibilitychange', async () => {
      if (document.hidden || document.getElementById('neu')) return;
      const s = await read().catch(() => null); if (!s || s.id === now.id) return;
      const b = Object.assign(document.createElement('button'), { id: 'neu', textContent: 'Neue Version laden' });
      b.onclick = async () => { b.disabled = true; await renew(s); location.reload(); };
      document.body.append(b);
    });
  } catch { /* offline: vorhandene Fassung weiter nutzen */ }
})();
