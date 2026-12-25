// Innenaura der drei Radien als stufenloser Verlauf (Kennlinie wie GewitterRadar: Breite 15–60 %, Intensität 0–70 %).
// Liegt unter allen Wetterdaten, damit keine Fachfarbe verfälscht wird.
import { circleRing } from '../core/geo.js';
import { createPool, flatState, groundZ, guard, isWebGL2, localMatrix, mercator } from '../fx/gl.js';
import { rgb } from '../lightning/cluster-renderer.js';

export const AURA_DEFAULT = Object.freeze({ width: 40, intensity: 40 });
const CURVE = [[0, 0], [0.2, 0.030303], [0.42, 0.121212], [0.62, 0.272727], [0.78, 0.5], [0.91, 0.757576], [1, 1]];

/** Stützstellen [Anteil des Radius, Deckkraft]; der Gefahrenradius hat zusätzlich einen feinen Schleier. */
export function auraStops({ width = AURA_DEFAULT.width, intensity = AURA_DEFAULT.intensity } = {}, danger = false) {
  const gain = (Math.min(70, Math.max(0, intensity)) / 70) ** 1.7;
  if (!gain) return [];
  const outer = 0.4 * gain, veil = danger ? 0.11 * gain : 0, inner = 1 - Math.min(60, Math.max(15, width)) / 100;
  return [
    ...(danger ? [[0, veil * 0.55], [inner * 0.55, veil * 0.72]] : []),
    ...CURVE.map(([at, k]) => [inner + (1 - inner) * at, veil + (outer - veil) * k]),
  ];
}

const VS = `#version 300 es
uniform mat4 u_matrix; in vec4 a_v; in vec3 a_c; out vec4 v_c; void main(){ v_c=vec4(a_c*a_v.z,a_v.z); gl_Position=u_matrix*vec4(a_v.xy,0.0,1.0); }`;
const FS = `#version 300 es
precision mediump float; in vec4 v_c; out vec4 o; void main(){ o=v_c; }`;
const STEPS = 128;

export function createRadiusAura(map, id) {
  let gl, pool = null, res = null, home = [0, 0], items = [], origin = { x: 0, y: 0 }, vertices = new Float32Array(), dirty = true;
  const layer = {
    id, type: 'custom', renderingMode: '2d',
    onAdd(_m, context) { gl = context; pool = res = null; dirty = true; },
    render(_gl, args) {
      if (!vertices.length || !isWebGL2(gl)) return;
      guard(gl, () => {
        if (!res) {
          const next = createPool(gl);
          try { res = { ...next.program(VS, FS), vao: next.vertexArray(), buffer: next.buffer() }; pool = next; } catch (error) { next.dispose(); vertices = new Float32Array(); map.fire?.('error', { error }); return; }
          gl.bindVertexArray(res.vao); gl.bindBuffer(gl.ARRAY_BUFFER, res.buffer);
          for (const [name, size, offset] of [['a_v', 4, 0], ['a_c', 3, 16]]) { const loc = gl.getAttribLocation(res.p, name); if (loc < 0) continue; gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 28, offset); }
        }
        gl.bindVertexArray(res.vao);
        if (dirty) { gl.bindBuffer(gl.ARRAY_BUFFER, res.buffer); gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW); dirty = false; }
        flatState(gl); gl.useProgram(res.p);
        gl.uniformMatrix4fv(res.u.u_matrix, false, Float32Array.from(localMatrix(args.defaultProjectionData.mainMatrix, origin.x, origin.y, 1, groundZ(map, home))));
        gl.drawArrays(gl.TRIANGLES, 0, vertices.length / 7);
        gl.bindVertexArray(null);
      });
    },
    onRemove() { pool?.dispose(); pool = res = null; },
  };
  return {
    layer,
    /** items: [{ km, color, danger }] */
    setData(reference, next, options) {
      home = reference; items = next; origin = mercator(reference); dirty = true;
      const out = [];
      for (const { km, color, danger } of items) {
        const c = rgb(color), stops = auraStops(options, danger);
        const rings = stops.map(([f, a]) => ({ a, p: circleRing(reference, Math.max(0.001, km * f), STEPS).map((q) => { const m = mercator(q); return [m.x - origin.x, m.y - origin.y]; }) }));
        for (let i = 1; i < rings.length; i++) for (let s = 0; s < STEPS; s++) {
          const A = rings[i - 1], B = rings[i];
          for (const [r, k] of [[A, s], [B, s], [B, s + 1], [A, s], [B, s + 1], [A, s + 1]]) out.push(r.p[k][0], r.p[k][1], r.a, 0, ...c);
        }
      }
      vertices = new Float32Array(out);
      map.triggerRepaint();
    },
  };
}
