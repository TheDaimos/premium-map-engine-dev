// Himmel und Luft bei stark geneigter Karte. Himmel, Dunst und Horizont kommen aus einer Formel und treffen sich ohne Kante.
// Der Dunst mischt nur die Grundkarte in die Himmelsfarbe und liegt unter allen Wetterdaten: Fachfarben bleiben unverändert.
// Keine Aussage über die Sichtweite; in der Draufsicht aus.
import { createPool, flatState, guard, invert, isWebGL2, mercator } from '../fx/gl.js';

const VS = `#version 300 es
out vec2 v; void main(){ v=vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2))*2.0-1.0; gl_Position=vec4(v,0.0,1.0); }`;
const FS = `#version 300 es
precision highp float; uniform mat4 u_inv; uniform vec3 u_top, u_low, u_glow, u_sun; uniform float u_strength; in vec2 v; out vec4 o;
vec3 sky(vec3 d){
  float e=max(0.0,d.z), near_=max(0.0,dot(normalize(vec3(d.xy,0.0)+vec3(1e-6,0.0,0.0)),normalize(vec3(u_sun.xy,0.0)+vec3(1e-6,0.0,0.0))));
  vec3 c=mix(u_low,u_top,1.0-exp(-e*12.0));
  c+=u_glow*(pow(near_,3.0)*exp(-e*9.0)*0.75+pow(max(0.0,dot(d,normalize(vec3(u_sun.xy,min(u_sun.z,0.22))))),60.0)*0.55);
  return c+(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))))-0.5)/170.0;    // gegen Farbstufen
}
void main(){
  vec4 a=u_inv*vec4(v,-1.0,1.0), b=u_inv*vec4(v,1.0,1.0); vec3 p=a.xyz/a.w, d=normalize(b.xyz/b.w-p);
  if(d.z>=0.0){ o=vec4(sky(d),1.0); return; }
  vec2 g=(p-d*(p.z/d.z)).xy; float far=length(g), k=1.0-exp(-pow(max(0.0,far-0.9)*0.40,1.45));
  // Unmittelbar unter dem Horizont geht der Boden vollständig in den Himmel über.
  k=mix(k*u_strength,1.0,smoothstep(-0.030,-0.002,d.z)); o=vec4(sky(vec3(d.xy,0.0))*k,k);
}`;

/** look(): { top, low, glow, dir } – Farben und Lichtrichtung der gemeinsamen Szene. */
export function createHorizon(map, look) {
  const id = 'pme-horizon';
  let gl, pool = null, prog = null, failed = false;
  const layer = {
    id, type: 'custom', renderingMode: '2d',
    onAdd(_m, context) { gl = context; pool = null; failed = false; },
    render(_gl, args) {
      const ramp = Math.min(1, Math.max(0, (map.getPitch() - 48) / 20)), strength = ramp * ramp * (3 - 2 * ramp);
      if (!strength || failed || !isWebGL2(gl)) return;
      guard(gl, () => {
        if (!pool) { const next = createPool(gl); try { prog = next.program(VS, FS); pool = next; } catch (error) { next.dispose(); failed = true; map.fire?.('error', { error }); return; } }
        const c = map.getCenter(), at = mercator([c.lng, c.lat]), size = 900 / (512 * 2 ** map.getZoom()), m = args.defaultProjectionData.mainMatrix, local = new Float64Array(16);
        for (let r = 0; r < 4; r++) { local[r] = m[r] * size; local[4 + r] = m[4 + r] * size; local[8 + r] = m[8 + r] * size; local[12 + r] = m[r] * at.x + m[4 + r] * at.y + m[12 + r]; }
        const inverse = invert(local), { top, low, glow, dir } = look();
        if (!inverse) return;
        flatState(gl); gl.useProgram(prog.p); gl.bindVertexArray(null);
        gl.uniformMatrix4fv(prog.u.u_inv, false, Float32Array.from(inverse));
        for (const [k, value] of [['u_top', top], ['u_low', low], ['u_glow', glow], ['u_sun', dir]]) gl.uniform3fv(prog.u[k], value);
        gl.uniform1f(prog.u.u_strength, strength);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      });
    },
    onRemove() { pool?.dispose(); pool = null; },
  };
  const mount = () => { if (!map.getLayer(id)) map.addLayer(layer, 'pme-anchor-field'); };
  mount();
  return { mount, detach() { if (map.getLayer(id)) map.removeLayer(id); }, get objects() { return pool?.count ?? 0; } };
}
