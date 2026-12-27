// Himmel und Dunst bei geneigter Karte. Liegt unter allen Wetterdaten; keine Aussage über die Sichtweite.
import { customLayer, flatState, SCREEN_VS, viewRay } from '../fx/gl.js';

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
  k=mix(k*u_strength,1.0,smoothstep(-0.030,-0.002,d.z)); o=vec4(sky(vec3(d.xy,0.0))*k,k);
}`;

export function createHorizon(map, look) {
  const id = 'pme-horizon', strength = () => { const ramp = Math.min(1, Math.max(0, (map.getPitch() - 48) / 20)); return ramp * ramp * (3 - 2 * ramp); };
  const layer = customLayer(map, id, {
    active: () => strength() > 0,
    build: (gl, pool) => pool.program(SCREEN_VS, FS),
    draw(gl, { p, u }, args) {
      const ray = viewRay(map, args), { top, low, glow, dir } = look();
      if (!ray) return;
      flatState(gl); gl.useProgram(p); gl.bindVertexArray(null);
      gl.uniformMatrix4fv(u.u_inv, false, ray.inverse);
      for (const [k, value] of [['u_top', top], ['u_low', low], ['u_glow', glow], ['u_sun', dir]]) gl.uniform3fv(u[k], value);
      gl.uniform1f(u.u_strength, strength());
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  });
  const mount = () => { if (!map.getLayer(id)) map.addLayer(layer, 'pme-anchor-field'); };
  mount();
  return { mount, detach() { if (map.getLayer(id)) map.removeLayer(id); } };
}
