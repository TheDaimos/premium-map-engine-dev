// Dunst zum Horizont bei stark geneigter Karte: mischt nur die Grundkarte in die Himmelsfarbe.
// Liegt unter allen Wetterdaten, Fachfarben bleiben daher unverändert.
import { createPool, flatState, guard, invert, isWebGL2, mercator } from '../fx/gl.js';

const VS = `#version 300 es
out vec2 v; void main(){ v=vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2))*2.0-1.0; gl_Position=vec4(v,0.0,1.0); }`;
const FS = `#version 300 es
precision highp float; uniform mat4 u_inv; uniform vec3 u_color; uniform float u_strength; in vec2 v; out vec4 o;
void main(){
  vec4 a=u_inv*vec4(v,-1.0,1.0), b=u_inv*vec4(v,1.0,1.0); vec3 p=a.xyz/a.w, d=b.xyz/b.w-p;
  float t=-p.z/d.z; vec2 g=(p+d*t).xy; float far=d.z<0.0&&t>0.0?length(g):1e3;
  float k=(1.0-exp(-pow(max(0.0,far-0.9)*0.42,1.5)))*u_strength; o=vec4(u_color*k,k);
}`;
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);

export function createHorizon(map, colorOf) {
  const id = 'pme-horizon';
  let gl, pool = null, prog = null, failed = false;
  const layer = {
    id, type: 'custom', renderingMode: '2d',
    onAdd(_m, context) { gl = context; pool = null; failed = false; },
    render(_gl, args) {
      const strength = Math.min(1, Math.max(0, (map.getPitch() - 58) / 12));
      if (!strength || failed || !isWebGL2(gl)) return;
      guard(gl, () => {
        if (!pool) { const next = createPool(gl); try { prog = next.program(VS, FS); pool = next; } catch (error) { next.dispose(); failed = true; map.fire?.('error', { error }); return; } }
        const c = map.getCenter(), at = mercator([c.lng, c.lat]), size = 900 / (512 * 2 ** map.getZoom()), m = args.defaultProjectionData.mainMatrix, local = new Float64Array(16);
        for (let r = 0; r < 4; r++) { local[r] = m[r] * size; local[4 + r] = m[4 + r] * size; local[8 + r] = m[8 + r] * size; local[12 + r] = m[r] * at.x + m[4 + r] * at.y + m[12 + r]; }
        const inverse = invert(local);
        if (!inverse) return;
        flatState(gl); gl.useProgram(prog.p); gl.bindVertexArray(null);
        gl.uniformMatrix4fv(prog.u.u_inv, false, Float32Array.from(inverse)); gl.uniform3fv(prog.u.u_color, hex(colorOf())); gl.uniform1f(prog.u.u_strength, strength);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      });
    },
    onRemove() { pool?.dispose(); pool = null; },
  };
  const mount = () => { if (!map.getLayer(id)) map.addLayer(layer, 'pme-night'); };
  mount();
  return { mount, detach() { if (map.getLayer(id)) map.removeLayer(id); }, get objects() { return pool?.count ?? 0; } };
}
