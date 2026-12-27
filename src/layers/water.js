// Himmelsspiegelung und Sonnenglanz nur dort, wo die Grundkarte Wasser gezeichnet hat.
// GRAFIK: kein Seegang, kein Wind, kein Pegel.
import { customLayer, flatState, SCREEN_VS, viewRay } from '../fx/gl.js';
import { getFlash } from '../fx/storm-bus.js';

const FS = `#version 300 es
precision highp float; uniform mat4 u_inv; uniform vec3 u_top, u_low, u_glow, u_west, u_sun, u_light, u_water; uniform vec4 u_at; uniform vec2 u_mix; uniform float u_strength; uniform sampler2D u_screen; in vec2 v; out vec4 o;
float h(vec2 p){ p=fract(p*vec2(0.1031,0.1030)+vec2(0.11,0.37)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); vec2 w=vec2(4096.0); return mix(mix(h(mod(i,w)),h(mod(i+vec2(1,0),w)),f.x),mix(h(mod(i+vec2(0,1),w)),h(mod(i+vec2(1,1),w)),f.x),f.y); }
vec2 slope(vec2 p){ float e=0.35; vec2 a=vec2(n(p+vec2(e,0.0))-n(p-vec2(e,0.0)),n(p+vec2(0.0,e))-n(p-vec2(0.0,e))); vec2 q=p*2.3+17.0; return a+0.7*vec2(n(q+vec2(e,0.0))-n(q-vec2(e,0.0)),n(q+vec2(0.0,e))-n(q-vec2(0.0,e))); }
void main(){
  vec4 a=u_inv*vec4(v,-1.0,1.0), b=u_inv*vec4(v,1.0,1.0); vec3 p=a.xyz/a.w, d=normalize(b.xyz/b.w-p);
  if(d.z>=-0.002) discard;
  float mask=1.0-smoothstep(0.015,0.100,length(texelFetch(u_screen,ivec2(gl_FragCoord.xy),0).rgb-u_water)); if(mask<=0.0) discard;
  vec2 g=(p-d*(p.z/d.z)).xy; float far=length(g);
  vec2 s=mix(slope(u_at.xy+g*u_mix.y*26.0),slope(u_at.zw+g*u_mix.y*52.0),u_mix.x)*0.085/(1.0+far*0.55);
  vec3 m=normalize(vec3(s,1.0)), r=reflect(d,m); float c=clamp(-d.z,0.0,1.0), f=(0.02+0.98*pow(1.0-c,5.0))*0.62;
  vec3 sky=mix(u_low,u_top,1.0-exp(-max(0.0,r.z)*5.5));
  float az=max(0.0,dot(normalize(d.xy+1e-6),normalize(u_west.xy+1e-6))); sky+=u_glow*pow(az,3.0)*0.7;
  vec3 sun=normalize(vec3(u_sun.xy,max(0.05,u_sun.z))), half_=normalize(sun-d); float t=max(0.0,1.0-dot(half_,m)*dot(half_,m))/max(1e-3,dot(half_,m)*dot(half_,m));
  float spec=exp(-t/0.045)*0.20+exp(-t/0.010)*0.42; spec*=0.25+0.75*pow(1.0-c,2.0);
  float k=u_strength*mask; o=vec4((sky*f+u_light*spec)*k,f*k);
}`;

// Blitz auf dem Wasser: Lichtbahn zur Lichtquelle und schwacher Schein. Nur während eines Impulses gerechnet.
const BOLT = `#version 300 es
precision highp float; uniform mat4 u_inv; uniform vec4 u_lamp, u_at; uniform vec3 u_water, u_tint; uniform vec2 u_mix; uniform float u_i; uniform sampler2D u_screen; in vec2 v; out vec4 o;
${FS.slice(FS.indexOf('float h(vec2 p)'), FS.indexOf('void main()'))}
void main(){
  vec4 a=u_inv*vec4(v,-1.0,1.0), b=u_inv*vec4(v,1.0,1.0); vec3 p=a.xyz/a.w, d=normalize(b.xyz/b.w-p); if(d.z>=-0.002) discard;
  float mask=1.0-smoothstep(0.015,0.100,length(texelFetch(u_screen,ivec2(gl_FragCoord.xy),0).rgb-u_water)); if(mask<=0.0) discard;
  vec2 g=(p-d*(p.z/d.z)).xy, s=mix(slope(u_at.xy+g*u_mix.y*26.0),slope(u_at.zw+g*u_mix.y*52.0),u_mix.x)*0.11/(1.0+length(g)*0.55);
  vec3 m=normalize(vec3(s,1.0)), l=u_lamp.xyz-vec3(g,0.0); float q=length(l), t=max(0.0,dot(reflect(d,m),l/q)), h=max(u_lamp.z,1e-3), near_=1.0/(1.0+dot(l.xy,l.xy)/(h*h*5.0));
  float k=(pow(t,26.0)*0.55+pow(t,5.0)*0.10+0.05)*near_*u_lamp.w*u_i*mask; o=vec4(mix(u_tint,vec3(1.0),0.25)*k,0.0);
}`;

const COPY = `#version 300 es
precision highp float; uniform sampler2D u_image; out vec4 o; void main(){ o=texelFetch(u_image,ivec2(gl_FragCoord.xy),0); }`;

/** Bei stehender Kamera wird der Glanz einmal gerechnet und danach kopiert. */
export function createWater(map, look, { before }) {
  const id = 'pme-water', power = () => look().strength * Math.min(1, Math.max(0, (map.getPitch() - 14) / 30));
  let key = '', stored = false, stamp = 0, changed = 0;
  const onData = () => { stamp++; changed = performance.now(); };
  map.on('data', onData);
  const waves = (z, at) => { const level = Math.floor(z), cell = (n) => { const k = (26 * 512 * 2 ** n) / 900; return [(at.x * k) % 4096, (at.y * k) % 4096]; }; return [[...cell(level), ...cell(level + 1)], [z - level, 2 ** (level - z)]]; };
  function shine(gl, res, args, { lamp, intensity, color }) {
    const ray = viewRay(map, args), l = look();
    if (!ray) return;
    res.bolt ??= res.pool.program(SCREEN_VS, BOLT);
    const { p, u } = res.bolt, k = 900 / (512 * 2 ** ray.zoom), [at, mix] = waves(ray.zoom, ray.at);
    gl.useProgram(p); gl.bindTexture(gl.TEXTURE_2D, res.screen); gl.uniform1i(u.u_screen, 0);
    gl.uniform4fv(u.u_at, at); gl.uniform2fv(u.u_mix, mix); gl.uniformMatrix4fv(u.u_inv, false, ray.inverse);
    gl.uniform4f(u.u_lamp, (lamp.x - ray.at.x) / k, (lamp.y - ray.at.y) / k, lamp.z / k, lamp.power);
    gl.uniform3fv(u.u_water, l.water); gl.uniform3fv(u.u_tint, color ?? [0.7, 0.72, 1]); gl.uniform1f(u.u_i, intensity * power());
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  function paint(gl, res, args) {
    const { width, height } = map.getCanvas(), l = look(), strength = power(), u = res.main.u;
    const now = [...args.defaultProjectionData.mainMatrix, width, height, strength, stamp, l.top, l.low, l.glow, l.west, l.dir, l.sun, l.water].join();
    const still = now === key && performance.now() - changed > 400 && map.areTilesLoaded();
    flatState(gl); gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE0);
    if (res.size !== `${width}|${height}`) {
      for (const t of [res.screen, res.result]) {
        gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
        for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      }
      res.size = `${width}|${height}`; stored = false;
    }
    if (!still) { key = now; stored = false; }
    if (!stored) {
      const ray = viewRay(map, args), out = still ? gl.getParameter(gl.FRAMEBUFFER_BINDING) : null;
      if (!ray) return;
      gl.bindTexture(gl.TEXTURE_2D, res.screen); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, width, height);
      if (still) { gl.bindFramebuffer(gl.FRAMEBUFFER, res.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, res.result, 0); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
      gl.useProgram(res.main.p); gl.uniform1i(u.u_screen, 0);
      const [cells, mix] = waves(ray.zoom, ray.at);
      gl.uniform4fv(u.u_at, cells); gl.uniform2fv(u.u_mix, mix);
      gl.uniformMatrix4fv(u.u_inv, false, ray.inverse);
      for (const [k, v] of [['u_top', l.top], ['u_low', l.low], ['u_glow', l.glow], ['u_west', l.west], ['u_sun', l.dir], ['u_light', l.sun], ['u_water', l.water]]) gl.uniform3fv(u[k], v);
      gl.uniform1f(u.u_strength, strength);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!still) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, out); stored = true;
    }
    gl.useProgram(res.copy.p); gl.bindTexture(gl.TEXTURE_2D, res.result); gl.uniform1i(res.copy.u.u_image, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  const layer = customLayer(map, id, {
    active: () => power() > 0,
    reset() { key = ''; stored = false; },
    build: (gl, pool) => ({ pool, main: pool.program(SCREEN_VS, FS), copy: pool.program(SCREEN_VS, COPY), screen: pool.texture(), result: pool.texture(), fbo: pool.framebuffer(), size: '' }),
    draw(gl, res, args) {
      paint(gl, res, args);
      const flash = getFlash(map); if (flash?.lamp && flash.intensity > 0) shine(gl, res, args, flash);
    },
  });
  map.addLayer(layer, before);
  return { detach() { map.off('data', onData); if (map.getLayer(id)) map.removeLayer(id); } };
}
