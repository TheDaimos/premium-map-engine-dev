// Volumenwolken als eigener WebGL2-Layer: Raymarching durch 3D-Rauschen mit Sonnenlicht,
// Selbstschatten, Bodenschatten und Aufleuchten bei Blitzen. Gerechnet wird in verringerter
// Auflösung in ein eigenes Bild, das dann weich über die Karte gelegt wird.
// GRAFIK, KEINE MESSUNG: Form, Höhe und Dicke sind Gestaltungsparameter, keine Wetterdaten.
// Daten: { areas: [{ center:[lon,lat], radiusKm, density 0..1 }] } – im Labor simuliert.
import { validateCloudAreas, cloudTier, cloudViewFactor, cloudZoomFactor, lowerTier, CLOUD_STYLES } from './cloud-model.js';
import { compile, isWebGL2, reducedMotion, mercator, localMatrix, invert } from '../fx/gl.js';
import { noiseVolume, NOISE_SIZE } from '../fx/noise3d.js';
import { getFlash } from '../fx/storm-bus.js';

const BOX = 1.25;
const VS = `#version 300 es
uniform vec4 u_rect; out vec2 v_ndc;
void main(){ vec2 c=vec2(float(gl_VertexID&1), float(gl_VertexID>>1)); v_ndc=mix(u_rect.xy,u_rect.zw,c); gl_Position=vec4(v_ndc,0.0,1.0); }`;

const FS = `#version 300 es
precision highp float; precision highp sampler3D;
uniform sampler3D u_noise; uniform mat4 u_inv;
uniform float u_zb, u_zt, u_time, u_density, u_opacity, u_anvil, u_stretch, u_cover, u_seed, u_flash;
uniform vec3 u_low, u_high, u_sun, u_flashPos; uniform int u_steps, u_light;
in vec2 v_ndc; out vec4 o;
const float K=34.0;

float density(vec3 p, bool fine){
  float h=(p.z-u_zb)/(u_zt-u_zb);
  if(h<0.0||h>1.0) return 0.0;
  vec3 q=vec3(p.x, p.y*u_stretch, p.z*2.4)+vec3(u_seed, u_seed*1.7, 0.0)+vec3(u_time*0.012, 0.0, u_time*0.004);
  float r=length(p.xy)+(0.5-texture(u_noise, q*0.31+0.37).r)*0.62;
  float foot=mix(0.98, 0.58, smoothstep(0.08,0.66,h)) + u_anvil*0.46*smoothstep(0.66,0.90,h);
  // Jede Säule hat ihre eigene Höhe: so entstehen Türme statt einer gleichmäßigen Decke.
  float column=texture(u_noise, vec3(q.xy*0.62, 0.21+u_seed)).r;
  float top=mix(0.34, 1.0, smoothstep(0.22,0.72,column)*(1.0-smoothstep(0.25,1.0,length(p.xy))*0.45));
  float cov=(1.0-smoothstep(foot*0.42, foot, r))*smoothstep(0.0,0.06,h)*(1.0-smoothstep(top-0.22, top, h));
  if(cov<=0.0) return 0.0;
  float base=texture(u_noise, q*1.12).r;
  float lo=1.0-cov*u_cover;
  float d=clamp((base-lo)/max(1.0-lo,0.001)*2.1,0.0,1.0);
  if(d<=0.0) return 0.0;
  if(fine) d=clamp(d-(1.0-d)*texture(u_noise, q*3.7+vec3(0.0,0.0,u_time*0.02)).g*0.75,0.0,1.0);
  return d*u_density;
}

void main(){
  vec4 a=u_inv*vec4(v_ndc,-1.0,1.0), b=u_inv*vec4(v_ndc,1.0,1.0);
  vec3 ro=a.xyz/a.w, rd=normalize(b.xyz/b.w-ro);
  vec3 inv=1.0/rd;
  vec3 lo=(vec3(-${BOX},-${BOX},u_zb)-ro)*inv, hi=(vec3(${BOX},${BOX},u_zt)-ro)*inv;
  vec3 n=min(lo,hi), f=max(lo,hi);
  float t0=max(max(n.x,n.y),max(n.z,0.0)), t1=min(min(f.x,f.y),f.z);
  float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));
  vec3 col=vec3(0.0); float alpha=0.0;
  if(t1>t0){
    float ds=max((t1-t0)/float(u_steps), (u_zt-u_zb)/float(u_steps)*1.6);
    float t=t0+ds*jitter;
    float cosA=dot(rd,u_sun);
    float phase=0.75+0.9*pow(max(cosA,0.0),6.0);
    for(int i=0;i<128;i++){
      if(t>t1||alpha>0.97) break;
      vec3 p=ro+rd*t;
      float d=density(p,true);
      if(d>0.002){
        float od=0.0, ls=(u_zt-u_zb)*0.16;
        vec3 q=p;
        for(int j=0;j<8;j++){ if(j>=u_light) break; q+=u_sun*ls; od+=density(q,false)*ls; ls*=1.35; }
        float sunlit=max(exp(-od*K*1.1), exp(-od*K*0.28)*0.55);
        float h=clamp((p.z-u_zb)/(u_zt-u_zb),0.0,1.0);
        vec3 ambient=mix(u_low, mix(u_low,u_high,0.62), smoothstep(0.0,0.9,h));
        vec3 c=ambient*(0.62+0.25*h) + u_high*vec3(1.0,0.96,0.90)*sunlit*phase*0.62;
        vec3 fd=p-u_flashPos; fd.z*=0.6;
        c+=vec3(0.72,0.76,1.0)*u_flash*exp(-dot(fd,fd)*22.0)*1.9;
        float sa=1.0-exp(-d*K*ds);
        col+=(1.0-alpha)*sa*c; alpha+=(1.0-alpha)*sa;
      }
      t+=ds;
    }
  }
  // Bodenschatten in Sonnenrichtung
  float shadow=0.0, tg=-ro.z*inv.z;
  if(tg>0.0){
    vec3 g=ro+rd*tg; float od=0.0, dz=(u_zt-u_zb)/5.0;
    for(int i=0;i<5;i++){ float z=u_zb+dz*(float(i)+jitter); od+=density(g+u_sun*(z/u_sun.z),false)*dz/u_sun.z; }
    shadow=(1.0-exp(-od*K*0.35))*0.46;
  }
  float outA=alpha+(1.0-alpha)*shadow;
  o=vec4(col,outA)*u_opacity;
}`;

const BLIT_VS = `#version 300 es
out vec2 v_uv; void main(){ vec2 c=vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2)); v_uv=c; gl_Position=vec4(c*2.0-1.0,0.0,1.0); }`;
const BLIT_FS = `#version 300 es
precision mediump float; uniform sampler2D u_image; in vec2 v_uv; out vec4 o; void main(){ o=texture(u_image,v_uv); }`;

const SUN = (() => { const v = [-0.62, 0.34, 0.70], l = Math.hypot(...v); return v.map((c) => c / l); })();

export function createCloudsLayerType() {
  return {
    slot: 'field',
    mount({ map, id, before, data, options }) {
      let areas = validateCloudAreas(data), opts = { style: 'cumulus', quality: 'auto', ...options };
      let opacity = 1, visible = true, raf = 0, last = 0, clock = 0, version = 0;
      let gl, res = null, drawn = '';
      // Kommt das Gerät beim Bewegen nicht nach, schaltet „Automatisch“ eine Stufe zurück.
      let penalty = 0, previous = 0, slow = 0;
      const tier = () => {
        const base = cloudTier(opts.quality, { cores: navigator.hardwareConcurrency, memory: navigator.deviceMemory, width: map.getCanvas().clientWidth });
        return opts.quality === 'auto' && penalty ? lowerTier(base, penalty) : base;
      };
      const watch = (t) => {
        const delta = t - previous; previous = t;
        slow = delta > 45 && delta < 1000 ? slow + 1 : Math.max(0, slow - 1);
        if (slow > 40 && penalty < 2) { penalty++; slow = 0; version++; }
      };

      const animating = () => visible && opts.animate && !reducedMotion() && !document.hidden;
      const tick = (t) => {
        raf = 0;
        if (!animating()) return;
        watch(t);
        if (t - last > 66) { clock += Math.min(0.1, (t - last) / 1000); last = t; map.triggerRepaint(); } // max. 15 Bilder/s
        raf = requestAnimationFrame(tick);
      };
      const run = () => { if (!raf && animating()) raf = requestAnimationFrame(tick); };
      const stop = () => { cancelAnimationFrame(raf); raf = 0; };
      const onVisibility = () => (document.hidden ? stop() : run());
      document.addEventListener('visibilitychange', onVisibility);

      function init() {
        const noise = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_3D, noise);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage3D(gl.TEXTURE_3D, 0, gl.RG8, NOISE_SIZE, NOISE_SIZE, NOISE_SIZE, 0, gl.RG, gl.UNSIGNED_BYTE, noiseVolume());
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
        for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.REPEAT);
        for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR);
        const target = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, target);
        for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
        for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
        res = { noise, target, fbo: gl.createFramebuffer(), march: compile(gl, VS, FS), blit: compile(gl, BLIT_VS, BLIT_FS), width: 0, height: 0 };
      }

      function march(matrix) {
        const t = tier(), style = CLOUD_STYLES[opts.style] ?? CLOUD_STYLES.cumulus, canvas = map.getCanvas();
        const view = cloudViewFactor(map.getPitch()) * cloudZoomFactor(map.getZoom()), flash = getFlash(map);
        const width = Math.max(2, Math.round(canvas.clientWidth * t.scale)), height = Math.max(2, Math.round(canvas.clientHeight * t.scale));
        const key = [...matrix, width, height, clock, version, opacity, view, flash?.intensity ?? 0, t.steps].join();
        if (key === drawn) return;
        drawn = key;
        const framebuffer = gl.getParameter(gl.FRAMEBUFFER_BINDING), viewport = gl.getParameter(gl.VIEWPORT);
        gl.activeTexture(gl.TEXTURE0);
        if (width !== res.width || height !== res.height) {
          res.width = width; res.height = height;
          gl.bindTexture(gl.TEXTURE_2D, res.target);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, res.fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, res.target, 0);
        gl.viewport(0, 0, width, height);
        for (const flag of [gl.DEPTH_TEST, gl.STENCIL_TEST, gl.SCISSOR_TEST, gl.CULL_FACE]) gl.disable(flag);
        gl.colorMask(true, true, true, true);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        const { p, u } = res.march;
        gl.useProgram(p);
        gl.bindVertexArray(null);
        gl.bindTexture(gl.TEXTURE_3D, res.noise);
        gl.uniform1i(u.u_noise, 0);
        gl.uniform1i(u.u_steps, t.steps); gl.uniform1i(u.u_light, t.light);
        gl.uniform1f(u.u_time, clock); gl.uniform1f(u.u_stretch, style.stretch); gl.uniform1f(u.u_cover, style.cover); gl.uniform1f(u.u_anvil, style.anvil);
        gl.uniform3fv(u.u_low, style.low); gl.uniform3fv(u.u_high, style.high); gl.uniform3fv(u.u_sun, SUN);

        const prepared = areas.map((area, index) => {
          const c = mercator(area.center), radius = area.radiusKm * 1000 * c.unit;
          const local = localMatrix(matrix, c.x, c.y, radius);
          const zb = style.baseM / (area.radiusKm * 1000), zt = (style.baseM + style.thicknessM) / (area.radiusKm * 1000);
          return { area, index, c, radius, local, zb, zt, depth: local[15] };
        }).sort((x, y) => y.depth - x.depth); // hinten zuerst

        for (const { area, index, c, radius, local, zb, zt } of prepared) {
          const inverse = invert(local);
          if (!inverse) continue;
          // Nur den Bildausschnitt berechnen, den das Wolkenvolumen (samt Schatten) einnimmt.
          let x0 = 1, y0 = 1, x1 = -1, y1 = -1, behind = false;
          for (const x of [-BOX, BOX]) for (const y of [-BOX, BOX]) for (const z of [0, zt]) {
            const w = local[3] * x + local[7] * y + local[11] * z + local[15];
            if (w <= 0) { behind = true; continue; }
            const px = (local[0] * x + local[4] * y + local[8] * z + local[12]) / w, py = (local[1] * x + local[5] * y + local[9] * z + local[13]) / w;
            x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
          }
          if (behind) { x0 = y0 = -1; x1 = y1 = 1; }
          x0 = Math.max(-1, x0); y0 = Math.max(-1, y0); x1 = Math.min(1, x1); y1 = Math.min(1, y1);
          if (x1 <= x0 || y1 <= y0) continue;
          gl.uniform4f(u.u_rect, x0, y0, x1, y1);
          gl.uniformMatrix4fv(u.u_inv, false, Float32Array.from(inverse));
          gl.uniform1f(u.u_zb, zb); gl.uniform1f(u.u_zt, zt);
          gl.uniform1f(u.u_density, area.density); gl.uniform1f(u.u_seed, index * 0.317);
          gl.uniform1f(u.u_opacity, view * opacity * style.alpha);
          const lit = flash && flash.intensity > 0;
          gl.uniform1f(u.u_flash, lit ? flash.intensity : 0);
          gl.uniform3f(u.u_flashPos, lit ? (flash.x - c.x) / radius : 9, lit ? (flash.y - c.y) / radius : 9, zb + (zt - zb) * 0.3);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        gl.viewport(...viewport);
      }

      const custom = {
        id, type: 'custom', renderingMode: '3d',
        onAdd(_map, context) { gl = context; res = null; drawn = ''; },
        prerender(_gl, args) {
          if (!visible || opacity <= 0 || !isWebGL2(gl)) return;
          if (!res) init();
          march(args.defaultProjectionData.mainMatrix);
        },
        render() {
          if (!visible || opacity <= 0 || !res || !drawn) return;
          gl.useProgram(res.blit.p);
          gl.bindVertexArray(null);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, res.target);
          gl.uniform1i(res.blit.u.u_image, 0);
          gl.disable(gl.DEPTH_TEST);
          gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        },
        onRemove() {
          if (!res) return;
          gl.deleteProgram(res.march.p); gl.deleteProgram(res.blit.p);
          gl.deleteTexture(res.noise); gl.deleteTexture(res.target); gl.deleteFramebuffer(res.fbo);
          res = null; drawn = '';
        },
      };
      map.addLayer(custom, before);
      run();
      return {
        layerIds: [id], selectable: [],
        setVisible(v) { visible = v; v ? run() : stop(); map.triggerRepaint(); },
        setOpacity(k) { opacity = k; map.triggerRepaint(); },
        update(next, o) { areas = validateCloudAreas(next); opts = { ...opts, ...o }; version++; stop(); run(); map.triggerRepaint(); },
        detach() { stop(); document.removeEventListener('visibilitychange', onVisibility); },
        remove() { stop(); document.removeEventListener('visibilitychange', onVisibility); if (map.getLayer(id)) map.removeLayer(id); },
      };
    },
  };
}
