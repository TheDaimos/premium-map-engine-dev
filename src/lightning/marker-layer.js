// Kartenebene für Cluster und Einzelblitze. Zeichnet nur, wenn die Karte zeichnet – keine eigene Schleife.
import { createPool, groundZ, guard, isWebGL2, mercator, worldCopies } from '../fx/gl.js';
import { createClusterRenderer, pinLift } from './cluster-renderer.js';
import { createStrikeRenderer } from './strike-renderer.js';

export function createMarkerLayer(map, id) {
  let gl = null, pool = null, bubbles = null, strikes = null, data = { clusters: [], strikes: [], selectedId: null }, dirty = true, origin = null, relief = '';
  let visible = true, opacity = 1, light = false, failed = false, pins = false;
  const world = () => 512 * 2 ** map.getZoom();
  const centre = () => { const c = map.getCenter(); return mercator([c.lng, c.lat]); };
  const layer = {
    id, type: 'custom', renderingMode: '2d',
    onAdd(_m, context) { gl = context; pool = null; dirty = true; failed = false; },
    render(_gl, args) {
      if (!visible || opacity <= 0 || failed || !isWebGL2(gl) || (!data.clusters.length && !data.strikes.length)) return;
      guard(gl, () => {
        if (!pool) {
          const next = createPool(gl);
          try { bubbles = createClusterRenderer(gl, next); strikes = createStrikeRenderer(gl, next); pool = next; } catch (error) { next.dispose(); failed = true; map.fire?.('error', { error }); return; }
        }
        // 32-Bit-Koordinaten bezogen auf die Kartenmitte; bei großem Abstand neu ausrichten.
        const at = centre(), ground = (p) => groundZ(map, p), state = map.terrain ? `${map.terrain.options?.exaggeration}|${Math.floor(map.getZoom())}|${map.areTilesLoaded?.()}` : '';
        if (state !== relief) { relief = state; dirty = true; } // Gelände geladen, geändert oder abgeschaltet
        if (dirty || Math.hypot(at.x - origin.x, at.y - origin.y) * world() > 4e5) {
          origin = at; dirty = false;
          bubbles.upload(data.clusters, data.selectedId, at, ground); strikes.upload(data.strikes, at, ground);
        }
        const canvas = map.getCanvas(), view = { width: canvas.width, height: canvas.height, dpr: canvas.width / Math.max(1, canvas.clientWidth), light, opacity, lift: pins ? pinLift(map.getPitch()) : 0 };
        const copies = worldCopies(map), matrix = args.defaultProjectionData.mainMatrix;
        bubbles.draw(matrix, copies, view); strikes.draw(matrix, copies, view);
      });
    },
    onRemove() { pool?.dispose(); pool = null; },
  };
  return {
    layer,
    setData(next) { data = next; dirty = true; map.triggerRepaint(); },
    setVisible(v) { visible = v; map.triggerRepaint(); },
    setOpacity(k) { opacity = k; map.triggerRepaint(); },
    setPins(v) { pins = v; map.triggerRepaint(); },
    setLight(v) { light = v; map.triggerRepaint(); },
    stats: () => ({ clusters: data.clusters.length, strikes: data.strikes.length, objects: pool?.count ?? 0 }),
  };
}
