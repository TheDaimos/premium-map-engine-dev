// Stabile Clusteridentitäten über Datenaktualisierungen, Zoomwechsel und Umgruppierungen hinweg.
// Live: Abgleich über gemeinsame Blitz-IDs (Jaccard), Nähe und Größe wie im Original.
// Wiedergabe: IDs folgen nur aus dem Inhalt – jeder Zeitpunkt ergibt immer dieselben IDs, auch rückwärts.
import { cellPixels, worldPixel } from './cluster-profiles.js';

export const RETAIN_MS = 15000;

export function createIdentity() {
  let nextId = 1, nextOrder = 1, known = [];

  function live(drafts, zoom, { selectedId = null, wallClock = Date.now() } = {}) {
    const previous = known.filter((c) => wallClock - c.lastSeen <= RETAIN_MS);
    const owner = new Map(); // Blitz-ID -> frühere Cluster (ein Blitz kann in mehreren aufbewahrten Ständen stehen)
    previous.forEach((c, i) => { for (const id of c.members) { const list = owner.get(id); if (list) list.push(i); else owner.set(id, [i]); } });
    const old = previous.map((c) => ({ size: Math.max(1, c.members.size), at: worldPixel(c.lon, c.lat, zoom) }));
    const prepared = drafts.map((d) => ({ ...d, members: new Set(d.memberIds) }));

    const candidates = [];
    prepared.forEach((draft, dIndex) => {
      const shared = new Map();
      for (const id of draft.members) for (const p of owner.get(id) ?? []) shared.set(p, (shared.get(p) ?? 0) + 1);
      const at = worldPixel(draft.lon, draft.lat, zoom), size = Math.max(1, draft.members.size);
      const limit = Math.max(72, cellPixels(zoom, !draft.inObservation) * 1.45);
      for (let pIndex = 0; pIndex < previous.length; pIndex++) {
        const before = old[pIndex], overlap = shared.size ? shared.get(pIndex) ?? 0 : 0, dx = at[0] - before.at[0], dy = at[1] - before.at[1];
        // Ohne gemeinsame Blitze zählt nur Nähe: weit entfernte Paare sofort verwerfen.
        if (!overlap && (dx > limit || dx < -limit || dy > limit || dy < -limit)) continue;
        const distance = Math.sqrt(dx * dx + dy * dy), sizeRatio = Math.min(before.size, size) / Math.max(before.size, size);
        if (!overlap && (distance > limit || sizeRatio < 0.32)) continue;
        const c = previous[pIndex], union = c.members.size + draft.members.size - overlap, jaccard = union > 0 ? overlap / union : 0;
        const score = (overlap ? 1000 + overlap * 20 + jaccard * 150 : 0) + (1 - Math.min(1, distance / limit)) * 50 + sizeRatio * 20 + (c.id === selectedId ? 0.001 : 0);
        candidates.push({ pIndex, dIndex, score, overlap, jaccard, distance });
      }
    });
    candidates.sort((a, b) => b.score - a.score || b.overlap - a.overlap || b.jaccard - a.jaccard || a.distance - b.distance || a.pIndex - b.pIndex || a.dIndex - b.dIndex);

    const usedOld = new Set(), usedNew = new Set();
    for (const m of candidates) {
      if (usedOld.has(m.pIndex) || usedNew.has(m.dIndex)) continue;
      const before = previous[m.pIndex], draft = prepared[m.dIndex];
      draft.id = before.id; draft.order = before.order;
      // Mittelpunkt gedämpft nachführen; der ausgewählte Cluster bleibt am ruhigsten.
      const alpha = before.id === selectedId ? 0.22 : m.overlap > 0 ? (m.jaccard >= 0.45 ? 0.28 : 0.38) : 0.52;
      draft.lat = before.lat + (draft.lat - before.lat) * alpha;
      draft.lon = before.lon + (draft.lon - before.lon) * alpha;
      usedOld.add(m.pIndex); usedNew.add(m.dIndex);
    }
    for (const d of prepared) { d.id ??= `cluster-${nextId++}`; d.order ??= nextOrder++; }
    known = [
      ...prepared.map((d) => ({ id: d.id, order: d.order, lat: d.lat, lon: d.lon, members: d.members, lastSeen: wallClock })),
      ...previous.filter((_, i) => !usedOld.has(i)),
    ];
    return prepared.map(({ members, ...d }) => d);
  }

  return {
    live,
    /** Reine Funktion des Inhalts: Kennung ist der älteste Blitz im Cluster. Keine Dämpfung, keine Vorgeschichte. */
    replay(drafts) {
      known = [];
      return drafts.map((d) => ({ ...d, id: `replay-${d.firstMember}` }))
        .sort((a, b) => (a.id < b.id ? -1 : 1)).map((d, i) => ({ ...d, order: i + 1 }));
    },
    reset() { known = []; nextId = 1; nextOrder = 1; },
    get size() { return known.length; },
  };
}
