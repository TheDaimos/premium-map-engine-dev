import { circleRing } from '../core/geo.js';
import { attributes, customLayer, flatState, groundZ, localMatrix, mercator } from '../fx/gl.js';
import { rgb } from '../lightning/cluster-renderer.js';

export const AURA_DEFAULT = Object.freeze({ width: 40, intensity: 40 });
const CURVE = [[0, 0], [0.2, 0.030303], [0.42, 0.121212], [0.62, 0.272727], [0.78, 0.5], [0.91, 0.757576], [1, 1]];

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
  let home = [0, 0], origin = { x: 0, y: 0 }, vertices = new Float32Array(), dirty = true;
  const layer = customLayer(map, id, {
    active: () => vertices.length > 0, reset() { dirty = true; },
    build(gl, pool) {
      const res = { ...pool.program(VS, FS), vao: pool.vertexArray(), buffer: pool.buffer() };
      attributes(gl, res.p, res.vao, res.buffer, [['a_v', 4], ['a_c', 3]]);
      return res;
    },
    draw(gl, res, args) {
      gl.bindVertexArray(res.vao);
      if (dirty) { gl.bindBuffer(gl.ARRAY_BUFFER, res.buffer); gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW); dirty = false; }
      flatState(gl); gl.useProgram(res.p);
      gl.uniformMatrix4fv(res.u.u_matrix, false, Float32Array.from(localMatrix(args.defaultProjectionData.mainMatrix, origin.x, origin.y, 1, groundZ(map, home))));
      gl.drawArrays(gl.TRIANGLES, 0, vertices.length / 7);
      gl.bindVertexArray(null);
    },
  });
  return {
    layer,
    setData(reference, items, options) {
      home = reference; origin = mercator(reference); dirty = true;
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
