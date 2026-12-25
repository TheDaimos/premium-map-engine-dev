// Wasseroptik: Himmelsspiegelung und Sonnenglanz auf den echten Wasserflächen der Grundkarte, im gemeinsamen Licht der Szene.
// GRAFIK: kein Seegang, kein Wind, kein Pegel und kein Wasserstand. Das feine Relief steht still und sagt nichts über Wellen aus.
// Begrenzung: offline liegt die Ebene unter dem Land; bei Vektorkacheln zählt nur, was die Wasserebene gerade gezeichnet hat.
import { createPool, flatState, guard, invert, isWebGL2, mercator } from '../fx/gl.js';

const VS = `#version 300 es
out vec2 v; void main(){ v=vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2))*2.0-1.0; gl_Position=vec4(v,0.0,1.0); }`;
const FS = `#version 300 es
precision highp float; uniform mat4 u_inv; uniform vec3 u_top, u_low, u_glow, u_sun, u_light, u_water; uniform vec4 u_at; uniform vec2 u_mix; uniform float u_strength, u_key; uniform sampler2D u_screen; in vec2 v; out vec4 o;
float h(vec2 p){ p=fract(p*vec2(0.1031,0.1030)+vec2(0.11,0.37)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); vec2 w=vec2(4096.0); return mix(mix(h(mod(i,w)),h(mod(i+vec2(1,0),w)),f.x),mix(h(mod(i+vec2(0,1),w)),h(mod(i+vec2(1,1),w)),f.x),f.y); }
vec2 slope(vec2 p){ float e=0.35; vec2 a=vec2(n(p+vec2(e,0.0))-n(p-vec2(e,0.0)),n(p+vec2(0.0,e))-n(p-vec2(0.0,e))); vec2 q=p*2.3+17.0; return a+0.7*vec2(n(q+vec2(e,0.0))-n(q-vec2(e,0.0)),n(q+vec2(0.0,e))-n(q-vec2(0.0,e))); }
void main(){
  vec4 a=u_inv*vec4(v,-1.0,1.0), b=u_inv*vec4(v,1.0,1.0); vec3 p=a.xyz/a.w, d=normalize(b.xyz/b.w-p);
  if(d.z>=-0.002) discard;
  float mask=1.0; if(u_key>0.0){ vec3 c=texelFetch(u_screen,ivec2(gl_FragCoord.xy),0).rgb-u_water; mask=1.0-smoothstep(0.010,0.045,length(c)); if(mask<=0.0) discard; }
  vec2 g=(p-d*(p.z/d.z)).xy; float far=length(g);
  // Zwei Rasterweiten blenden ineinander: Das Korn bleibt beim Zoomen gleich fein und haftet an der Karte.
  vec2 s=mix(slope(u_at.xy+g*u_mix.y*26.0),slope(u_at.zw+g*u_mix.y*52.0),u_mix.x)*0.085/(1.0+far*0.55);
  vec3 m=normalize(vec3(s,1.0)), r=reflect(d,m); float c=clamp(-d.z,0.0,1.0), f=(0.02+0.98*pow(1.0-c,5.0))*0.62;
  vec3 sky=mix(u_low,u_top,1.0-exp(-max(0.0,r.z)*5.5));
  float az=max(0.0,dot(normalize(d.xy+1e-6),normalize(u_sun.xy+1e-6))); sky+=u_glow*pow(az,3.0)*0.7;
  // Glanzbahn zur Sonne: breit gestreute Spiegelung am fein gerauten Wasser
  vec3 sun=normalize(vec3(u_sun.xy,max(0.05,u_sun.z))), half_=normalize(sun-d); float t=max(0.0,1.0-dot(half_,m)*dot(half_,m))/max(1e-3,dot(half_,m)*dot(half_,m));
  float spec=exp(-t/0.045)*0.20+exp(-t/0.010)*0.42; spec*=0.25+0.75*pow(1.0-c,2.0);
  float k=u_strength*mask; o=vec4((sky*f+u_light*spec)*k,f*k);
}`;

/** look(): { top, low, glow, dir, sun, strength 0..1, water:[r,g,b] }; key = Maske aus der gezeichneten Wasserfarbe statt aus der Ebenenfolge. */
export function createWater(map, look, { before, key = false }) {
  const id = 'pme-water';
  let gl, pool = null, res = null, failed = false;
  const layer = {
    id, type: 'custom', renderingMode: '2d',
    onAdd(_m, context) { gl = context; pool = null; failed = false; },
    render(_gl, args) {
      const l = look(), ramp = Math.min(1, Math.max(0, (map.getPitch() - 14) / 30)), strength = l.strength * ramp;
      if (!(strength > 0) || failed || !isWebGL2(gl)) return;
      guard(gl, () => {
        if (!pool) { const next = createPool(gl); try { res = { ...next.program(VS, FS), screen: key ? next.texture() : null }; pool = next; } catch (error) { next.dispose(); failed = true; map.fire?.('error', { error }); return; } }
        const c = map.getCenter(), at = mercator([c.lng, c.lat]), z = map.getZoom(), size = 900 / (512 * 2 ** z), m = args.defaultProjectionData.mainMatrix, local = new Float64Array(16);
        for (let r = 0; r < 4; r++) { local[r] = m[r] * size; local[4 + r] = m[4 + r] * size; local[8 + r] = m[8 + r] * size; local[12 + r] = m[r] * at.x + m[4 + r] * at.y + m[12 + r]; }
        const inverse = invert(local);
        if (!inverse) return;
        flatState(gl); gl.useProgram(res.p); gl.bindVertexArray(null);
        if (key) {
          const { width, height } = map.getCanvas();
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, res.screen);
          for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
          for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
          gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 0, 0, width, height, 0); gl.uniform1i(res.u.u_screen, 0);
        }
        // Rasterursprung in doppelter Genauigkeit, damit nichts zittert
        const level = Math.floor(z), cell = (n) => { const k = (26 * 512 * 2 ** n) / 900; return [(at.x * k) % 4096, (at.y * k) % 4096]; };
        gl.uniform4f(res.u.u_at, ...cell(level), ...cell(level + 1)); gl.uniform2f(res.u.u_mix, z - level, 2 ** (level - z));
        gl.uniformMatrix4fv(res.u.u_inv, false, Float32Array.from(inverse));
        for (const [k, v] of [['u_top', l.top], ['u_low', l.low], ['u_glow', l.glow], ['u_sun', l.dir], ['u_light', l.sun], ['u_water', l.water]]) gl.uniform3fv(res.u[k], v);
        gl.uniform1f(res.u.u_strength, strength); gl.uniform1f(res.u.u_key, key ? 1 : 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      });
    },
    onRemove() { pool?.dispose(); pool = res = null; },
  };
  map.addLayer(layer, before);
  return { detach() { if (map.getLayer(id)) map.removeLayer(id); }, get objects() { return pool?.count ?? 0; } };
}
