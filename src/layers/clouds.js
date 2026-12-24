// Volumenwolken: Raymarching durch 3D-Rauschen mit Sonnenlicht, Selbstschatten, Bodenschatten, optionalen
// Niederschlagsvorhängen und örtlichem Aufleuchten bei Blitzen. Gerechnet wird in ein eigenes, begrenztes Bild.
// GRAFIK, KEINE MESSUNG: Form, Höhe und Dicke sind Gestaltungsparameter, keine Wetterdaten.
// Daten: { areas: [{ center:[lon,lat], radiusKm, density 0..1, style?, bearingDeg? }], precipitation?: Raster (mm/h) }
import { validateCloudAreas, cloudViewFactor, cloudZoomFactor, lowerTier, bufferSize, stepBudget, resolveLight, curtainImage, CLOUD_STYLES, CLOUD_TIERS } from './cloud-model.js';
import { createPool, flatState, guard, isWebGL2, reducedMotion, mercator, localMatrix, invert } from '../fx/gl.js';
import { activityOf } from '../fx/activity.js';
import { createGovernor, createGpuTimer } from '../fx/quality.js';
import { loadNoise, NOISE_SIZE } from '../fx/noise3d.js';
import { getFlash, setCover } from '../fx/storm-bus.js';

const BOX = 1.4;
const VS = `#version 300 es
uniform vec4 u_rect; out vec2 v_ndc;
void main(){ vec2 c=vec2(float(gl_VertexID&1), float(gl_VertexID>>1)); v_ndc=mix(u_rect.xy,u_rect.zw,c); gl_Position=vec4(v_ndc,0.0,1.0); }`;

const FS = `#version 300 es
precision highp float; precision highp sampler3D;
uniform sampler3D u_noise; uniform sampler2D u_rain; uniform mat4 u_inv;
uniform float u_zb, u_zt, u_time, u_density, u_opacity, u_cover, u_seed, u_flash, u_shade, u_k, u_freq, u_near;
uniform vec4 u_shape, u_look, u_rainUv; // Form: Türme, Amboss, Zellen, Weichheit · Wirkung: Detail, dunkle Basis, Band, Vorhang
uniform vec2 u_stretch, u_axis, u_rainY;
uniform vec3 u_low, u_high, u_sun, u_sunColor, u_sky, u_flashPos; uniform int u_steps, u_light;
in vec2 v_ndc; out vec4 o;

float density(vec3 p, bool fine){
  float h=(p.z-u_zb)/(u_zt-u_zb);
  if(h<0.0||h>1.0) return 0.0;
  vec2 xy=vec2(dot(p.xy,u_axis),dot(p.xy,vec2(-u_axis.y,u_axis.x)));
  vec2 seed=vec2(u_seed,u_seed*1.7);
  // Großräumige Verzerrung bricht die Kachelwiederholung des Rauschens.
  vec2 warp=texture(u_noise,vec3(p.xy*0.23+seed*0.7,u_seed+u_time*0.002)).rg-0.5;
  vec3 q=vec3((xy+warp*0.34)*u_stretch,p.z*2.4)+vec3(seed,0.0)+vec3(u_time*0.012,0.0,u_time*0.004);
  vec2 ring=xy*vec2(1.0+u_look.z*1.15,1.0-u_look.z*0.12);
  vec2 n=texture(u_noise,q*u_freq).rg, m=texture(u_noise,q*u_freq*2.3+0.4).rg;
  // Quellende Oberfläche: Zellrauschen in zwei Größen verschiebt Rand und Oberkante, nicht nur die Dichte.
  float billow=(n.g*0.62+m.g*0.38-0.42)*(1.0-u_shape.w*0.8);
  float reach=length(ring), r=reach-billow*0.30+(0.5-texture(u_noise,q*0.31+0.37).r)*0.62;
  float column=texture(u_noise,vec3(q.xy*0.55,0.21+u_seed)).r;
  float core=1.0-smoothstep(0.05,0.85,reach);
  float top=mix(1.0, mix(0.26,1.0,smoothstep(0.20,0.70,column+core*0.24)), u_shape.x);
  float spread=u_shape.y*smoothstep(0.70,0.90,h);
  // Amboss: glatter, mit der Höhenströmung ausgezogener Schirm
  float shield=length((xy-vec2(0.20,0.0)*spread)*vec2(0.86,1.05));
  top=clamp(top+billow*0.62*(0.35+u_shape.x),0.12,1.0);
  float foot=mix(1.0,0.66,smoothstep(0.05,0.62,h)*u_shape.x);
  float rim=mix(r,shield+(r-reach)*0.42,spread);
  foot+=spread*0.34;
  float roof=mix(top,1.0,spread*smoothstep(0.42,0.62,column+core*0.5));
  float cov=(1.0-smoothstep(foot*mix(0.46,0.62,u_shape.w),foot,rim))*smoothstep(0.0,mix(0.05,0.22,u_shape.w),h)*(1.0-smoothstep(roof-mix(0.11,0.45,u_shape.w),roof,h));
  if(cov<=0.0) return 0.0;
  float base=mix(n.r*0.72+m.r*0.28,n.g*1.15,u_shape.z);
  float lo=1.0-cov*u_cover*mix(0.86,1.0,u_shape.w), d=clamp((base-lo)/max(1.0-lo,0.001)*mix(2.1,1.35,u_shape.w),0.0,1.0);
  if(d<=0.0) return 0.0;
  if(fine){
    float e=texture(u_noise,q*u_freq*3.3+vec3(0.0,0.0,u_time*0.02)).g;
    e=mix(e,texture(u_noise,q*u_freq*8.1).g,0.30+0.16*u_near);
    e=mix(1.0-e,e,smoothstep(0.04,0.30,h));              // unten faserig, oben blumenkohlartig
    d=clamp(d-(1.0-d)*e*u_look.x*mix(1.0,0.55,spread),0.0,1.0);
  }
  return d*u_density;
}
float hg(float c,float g){ float k=1.0+g*g-2.0*g*c; return (1.0-g*g)/(k*sqrt(k)); }

float rainAt(vec2 xy){
  vec2 uv=u_rainUv.xy+xy*u_rainUv.zw;
  // Zeile des Lat/Lon-Rasters aus der Mercator-Lage
  float lat=2.0*atan(exp((0.5-uv.y)*6.2831853))-1.5707963, v=(u_rainY.x-lat)/(u_rainY.x-u_rainY.y);
  if(uv.x<=0.0||uv.x>=1.0||v<=0.0||v>=1.0) return 0.0;
  return texture(u_rain,vec2(uv.x,v)).r;
}

void main(){
  vec4 a=u_inv*vec4(v_ndc,-1.0,1.0), b=u_inv*vec4(v_ndc,1.0,1.0);
  vec3 ro=a.xyz/a.w, rd=normalize(b.xyz/b.w-ro), inv=1.0/rd;
  vec3 lo=(vec3(-${BOX},-${BOX},u_zb)-ro)*inv, hi=(vec3(${BOX},${BOX},u_zt)-ro)*inv;
  vec3 n=min(lo,hi), f=max(lo,hi);
  float t0=max(max(n.x,n.y),max(n.z,0.0)), t1=min(min(f.x,f.y),f.z), high=u_zt-u_zb;
  float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));
  vec3 col=vec3(0.0); float alpha=0.0;
  if(t1>t0){
    float ds=max((t1-t0)/float(u_steps), high/float(u_steps)*1.5), t=t0+ds*jitter, cosA=dot(rd,u_sun);
    // Zwei Streukeulen je Streuordnung: Silberrand gegen das Licht, weiche Rückseite
    vec3 phase=vec3(min(1.7,mix(hg(cosA,0.55),hg(cosA,-0.18),0.55)), mix(hg(cosA,0.28),hg(cosA,-0.10),0.5), 1.0);
    for(int i=0;i<144;i++){
      if(t>t1||alpha>0.985) break;
      vec3 p=ro+rd*t;
      float d=density(p,true);
      if(d<=0.002){ t+=ds*1.6; continue; }                // leerer Raum: größere Schritte
      float od=0.0, ls=high*0.040; vec3 q=p;
      for(int j=0;j<8;j++){ if(j>=u_light) break; q+=u_sun*ls; od+=density(q,false)*ls; ls*=2.1; }
      od*=u_k;
      vec3 order=vec3(exp(-od*1.05),exp(-od*0.42)*0.50,exp(-od*0.15)*0.24);
      float light=dot(order,phase)*mix(1.0-exp(-(od+d*0.8)*2.4),1.0,0.45);
      float h=clamp((p.z-u_zb)/high,0.0,1.0), base_=mix(1.0-u_look.y,1.0,smoothstep(0.0,0.55,h+(1.0-d)*0.12));
      vec3 ambient=mix(u_low,mix(u_low,u_high,0.66),smoothstep(0.0,0.95,h))*u_sky;
      float crease=mix(0.42,1.0,exp(-od*0.55));               // Mulden bekommen weniger Himmelslicht
      vec3 c=ambient*(0.38+0.26*h)*base_*crease + u_high*u_sunColor*light*0.66*mix(1.0,base_,0.7);
      if(u_flash>0.0){
        // Örtliches Licht im Wolkeninneren: fällt mit Abstand und dichter Wolke ab
        vec3 fd=p-u_flashPos; fd.z*=0.75; float m=dot(fd,fd);
        c+=vec3(0.70,0.77,1.0)*u_flash*(exp(-m*26.0)*2.6+exp(-m*5.0)*0.55)*(1.15-0.75*d/max(u_density,0.01));
      }
      c=c*1.18/(1.0+0.34*max(c.r,max(c.g,c.b)));              // sanfte Schulter: Oberseiten behalten Zeichnung
      float sa=1.0-exp(-d*u_k*ds);
      col+=(1.0-alpha)*sa*c; alpha+=(1.0-alpha)*sa;
      t+=ds;
    }
  }
  float tg=-ro.z*inv.z;                                      // Schnitt mit dem Boden
  // Niederschlagsvorhang: nur wo das gelieferte Raster Niederschlag belegt
  if(u_look.w>0.0&&alpha<0.97&&rd.z<0.0){
    float ta=max(max(n.x,n.y),max((u_zb*1.15-ro.z)*inv.z,0.0)), tb=min(min(f.x,f.y),tg);
    if(tb>ta){
      float dt=(tb-ta)/12.0, sum=0.0;
      for(int i=0;i<12;i++){
        vec3 p=ro+rd*(ta+dt*(float(i)+jitter)); float z=p.z/u_zb;
        if(length(p.xy)>1.12) continue;
        float amount=rainAt(p.xy+vec2(-0.05,0.02)*z); if(amount<=0.0) continue;
        float streak=texture(u_noise,vec3(p.xy*7.5+vec2(0.10,0.0)*z,p.z*0.7+u_time*0.35)).g*texture(u_noise,vec3(p.xy*2.6,0.3)).g*1.7;
        sum+=amount*amount*(0.12+1.7*streak)*smoothstep(0.0,0.12,z)*(1.0-smoothstep(0.78,1.12,length(p.xy)))*dt;
      }
      float ra=0.50*(1.0-exp(-sum*u_look.w*1.05/max(u_zb,0.02)))*(1.0-alpha);
      vec3 rc=mix(u_low,u_high,0.30)*u_sky*vec3(0.74,0.82,0.94);
      if(u_flash>0.0){ vec3 g=ro+rd*tb-u_flashPos; rc+=vec3(0.6,0.68,1.0)*u_flash*exp(-dot(g.xy,g.xy)*20.0)*0.6; }
      col+=rc*ra; alpha+=ra;
    }
  }
  float shadow=0.0;                                          // Bodenschatten in Lichtrichtung
  if(tg>0.0&&alpha<0.95){
    vec3 g=ro+rd*tg; float od=0.0, dz=high/6.0;
    for(int i=0;i<6;i++){ float z=u_zb+dz*(float(i)+0.35+0.3*jitter); od+=density(g+u_sun*(z/u_sun.z),false)*dz/u_sun.z; }
    shadow=(1.0-exp(-od*u_k*0.30))*u_shade;
  }
  o=vec4(col,alpha+(1.0-alpha)*shadow)*u_opacity;
}`;

const BLIT_VS = `#version 300 es
out vec2 v_uv; void main(){ vec2 c=vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2)); v_uv=c; gl_Position=vec4(c*2.0-1.0,0.0,1.0); }`;
// Hochrechnen mit kleinem Zeltfilter: entfernt das Korn der Schrittstreuung.
const BLIT_FS = `#version 300 es
precision mediump float; uniform sampler2D u_image; uniform vec2 u_texel; uniform float u_blur; in vec2 v_uv; out vec4 o;
vec4 ring(float r){ vec2 d=u_texel*r; return texture(u_image,v_uv+d)+texture(u_image,v_uv-d)+texture(u_image,v_uv+vec2(d.x,-d.y))+texture(u_image,v_uv+vec2(-d.x,d.y)); }
void main(){ vec4 near=texture(u_image,v_uv)*2.0+ring(0.75); o=u_blur<0.5?near/6.0:(near+ring(1.5)*0.8+texture(u_image,v_uv+vec2(u_texel.x*2.0,0.0))+texture(u_image,v_uv-vec2(u_texel.x*2.0,0.0))+texture(u_image,v_uv+vec2(0.0,u_texel.y*2.0))+texture(u_image,v_uv-vec2(0.0,u_texel.y*2.0)))/13.2; }`;

export function createCloudsLayerType() {
  return {
    slot: 'atmosphere',
    mount({ map, id, before, data, options, context }) {
      let areas = validateCloudAreas(data), rain = curtainImage(data?.precipitation), rainDirty = true;
      let opts = { style: 'cumulus', quality: 'auto', ...options }, ctx = context ?? {};
      let opacity = 1, visible = true, raf = 0, last = 0, clock = 0, version = 0, failed = false, noise = null, gone = false;
      let gl, pool = null, res = null, timer = null, drawn = '', info = { ms: null, marches: 0 };
      const governor = createGovernor(), activity = activityOf(map);
      const level = () => (opts.quality === 'auto' ? governor.level : CLOUD_TIERS[opts.quality] ? opts.quality : 'medium');
      // Während der Kamerabewegung eine Stufe sparsamer, danach wieder in voller Güte.
      const tier = () => (activity.moving ? lowerTier(CLOUD_TIERS[level()]) : CLOUD_TIERS[level()]);
      loadNoise().then((v) => { noise = v; if (!gone) map.triggerRepaint(); });

      const animating = () => visible && opacity > 0 && opts.animate === true && areas.length > 0 && !reducedMotion() && activity.active();
      const tick = (t) => {
        raf = 0;
        if (!animating()) return;
        if (t - last > 66) { clock += Math.min(0.1, (t - last) / 1000); last = t; map.triggerRepaint(); } // höchstens 15 Bilder/s
        raf = requestAnimationFrame(tick);
      };
      const run = () => { if (!raf && animating()) raf = requestAnimationFrame(tick); };
      const stop = () => { cancelAnimationFrame(raf); raf = 0; };
      const unsubscribe = activity.subscribe((on) => (on ? run() : stop()));

      function init() {
        const next = createPool(gl);
        try {
          const noise3 = next.texture(), rainMap = next.texture(), target = next.texture();
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, noise3);
          gl.texImage3D(gl.TEXTURE_3D, 0, gl.RG8, NOISE_SIZE, NOISE_SIZE, NOISE_SIZE, 0, gl.RG, gl.UNSIGNED_BYTE, noise);
          for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.REPEAT);
          for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR);
          for (const t of [rainMap, target]) {
            gl.bindTexture(gl.TEXTURE_2D, t);
            for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
            for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
          }
          res = { noise: noise3, rain: rainMap, target, fbo: next.framebuffer(), march: next.program(VS, FS), blit: next.program(BLIT_VS, BLIT_FS), width: 0, height: 0 };
          pool = next; timer = createGpuTimer(gl); rainDirty = true;
        } catch (error) { next.dispose(); res = null; failed = true; map.fire?.('error', { error }); }
      }

      function uploadRain() {
        rainDirty = false;
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.bindTexture(gl.TEXTURE_2D, res.rain);
        const image = rain ?? { width: 1, height: 1, data: new Uint8Array(1) };
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, image.width, image.height, 0, gl.RED, gl.UNSIGNED_BYTE, image.data);
      }

      /** Liefert den Zeichenauftrag oder null, wenn das vorhandene Bild noch gilt. */
      function march(matrix) {
        const t = tier(), canvas = map.getCanvas(), flash = getFlash(map);
        const view = cloudViewFactor(map.getPitch()) * cloudZoomFactor(map.getZoom());
        const [width, height] = bufferSize(canvas.clientWidth, canvas.clientHeight, t);
        const curtain = opts.curtains && rain ? Math.min(1, Math.max(0, (map.getPitch() - 15) / 25)) : 0;
        const light = resolveLight(opts.lighting ?? ctx.lighting, opts.sun ?? ctx.sun);
        // Position des Blitzes gehört in den Schlüssel: zwei gleich helle Blitze an verschiedenen Orten sind zwei Bilder.
        const key = [...matrix, width, height, clock, version, opacity, view, curtain, light.dir, light.label, flash ? [flash.intensity, flash.x, flash.y] : 0, t.steps].join();
        if (key === drawn) return null;
        drawn = key;
        return () => draw({ matrix, t, view, width, height, curtain, light, flash });
      }

      function draw({ matrix, t, view, width, height, curtain, light, flash }) {
        const list = areas.map((area, index) => {
          const style = CLOUD_STYLES[area.style ?? opts.style] ?? CLOUD_STYLES.cumulus, c = mercator(area.center), radius = area.radiusKm * 1000 * c.unit;
          const local = localMatrix(matrix, c.x, c.y, radius), zb = style.baseM / (area.radiusKm * 1000), zt = (style.baseM + style.thicknessM) / (area.radiusKm * 1000);
          // Nur den Bildausschnitt berechnen, den das Wolkenvolumen (samt Schatten) einnimmt.
          let x0 = 1, y0 = 1, x1 = -1, y1 = -1, behind = false;
          for (const x of [-BOX, BOX]) for (const y of [-BOX, BOX]) for (const z of [0, zt]) {
            const w = local[3] * x + local[7] * y + local[11] * z + local[15];
            if (w <= 0) { behind = true; continue; }
            const px = (local[0] * x + local[4] * y + local[8] * z + local[12]) / w, py = (local[1] * x + local[5] * y + local[9] * z + local[13]) / w;
            x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
          }
          if (behind) { x0 = y0 = -1; x1 = y1 = 1; }
          const rect = [Math.max(-1, x0), Math.max(-1, y0), Math.min(1, x1), Math.min(1, y1)];
          return { area, index, style, c, radius, local, zb, zt, depth: local[15], rect, pixels: Math.max(0, rect[2] - rect[0]) * Math.max(0, rect[3] - rect[1]) * width * height / 4 };
        }).filter((e) => e.rect[2] > e.rect[0] && e.rect[3] > e.rect[1] && e.pixels > 4)
          .sort((x, y) => y.pixels - x.pixels).slice(0, t.areas).sort((x, y) => y.depth - x.depth); // größte behalten, hinten zuerst
        const steps = stepBudget(list.map((e) => e.pixels), t);

        if (rainDirty) uploadRain();
        if (width !== res.width || height !== res.height) {
          res.width = width; res.height = height;
          gl.bindTexture(gl.TEXTURE_2D, res.target);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, res.fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, res.target, 0);
        gl.viewport(0, 0, width, height);
        flatState(gl);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        const { p, u } = res.march;
        gl.useProgram(p); gl.bindVertexArray(null);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, res.rain); gl.uniform1i(u.u_rain, 1);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindTexture(gl.TEXTURE_3D, res.noise); gl.uniform1i(u.u_noise, 0);
        gl.uniform1i(u.u_steps, steps); gl.uniform1i(u.u_light, t.light); gl.uniform1f(u.u_shade, (ctx.dark === false ? 0.30 : 0.44) * light.ground); gl.uniform1f(u.u_time, clock);
        gl.uniform3fv(u.u_sun, light.dir); gl.uniform3fv(u.u_sunColor, light.sun); gl.uniform3fv(u.u_sky, light.sky);
        const near = Math.min(1, Math.max(0, (map.getZoom() - 7.2) / 1.6));
        for (const { area, index, style, c, radius, local, zb, zt, rect } of list) {
          const inverse = invert(local);
          if (!inverse) continue;
          const turn = ((area.bearingDeg ?? (style === CLOUD_STYLES.front ? 60 : 75)) * Math.PI) / 180;
          gl.uniform4fv(u.u_rect, rect); gl.uniformMatrix4fv(u.u_inv, false, Float32Array.from(inverse));
          gl.uniform1f(u.u_zb, zb); gl.uniform1f(u.u_zt, zt); gl.uniform1f(u.u_k, style.k); gl.uniform1f(u.u_freq, style.freq); gl.uniform1f(u.u_near, near);
          gl.uniform2f(u.u_axis, Math.sin(turn), -Math.cos(turn)); gl.uniform2fv(u.u_stretch, style.stretch); gl.uniform1f(u.u_cover, style.cover);
          gl.uniform4f(u.u_shape, style.tower, style.anvil, style.cells, style.soft);
          gl.uniform4f(u.u_look, style.detail, style.dark, style === CLOUD_STYLES.front ? 1 : 0, curtain);
          if (rain) {
            const w = (rain.west + 180) / 360, e = (rain.east + 180) / 360;
            gl.uniform4f(u.u_rainUv, (c.x - w) / (e - w), c.y, radius / (e - w), radius);
            gl.uniform2f(u.u_rainY, (rain.north * Math.PI) / 180, (rain.south * Math.PI) / 180);
          }
          gl.uniform3fv(u.u_low, style.low); gl.uniform3fv(u.u_high, style.high);
          gl.uniform1f(u.u_density, area.density); gl.uniform1f(u.u_seed, index * 0.317);
          gl.uniform1f(u.u_opacity, view * opacity * style.alpha);
          const lit = flash && flash.intensity > 0;
          gl.uniform1f(u.u_flash, lit ? flash.intensity : 0);
          gl.uniform3f(u.u_flashPos, lit ? (flash.x - c.x) / radius : 9, lit ? (flash.y - c.y) / radius : 9, zb + (zt - zb) * 0.30);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
        info = { ...info, marches: info.marches + 1, width, height, steps, areas: list.length };
      }

      const custom = {
        id, type: 'custom', renderingMode: '3d',
        onAdd(_map, context2) { gl = context2; pool = res = null; drawn = ''; failed = false; },
        prerender(_gl, args) {
          if (!visible || opacity <= 0 || failed || !noise || !areas.length || !isWebGL2(gl)) return;
          guard(gl, () => {
            if (!res) init();
            if (!res) return;
            const job = march(args.defaultProjectionData.mainMatrix);
            if (job) timer.measure(job, (ms) => {
              if (gone) return;
              info.ms = ms;
              if (opts.quality === 'auto' && governor.sample(ms, performance.now())) map.triggerRepaint();
            });
          });
        },
        render() {
          if (!visible || opacity <= 0 || !res || !drawn || !areas.length) { setCover(map, null); return; }
          guard(gl, () => {
            flatState(gl);
            gl.useProgram(res.blit.p); gl.bindVertexArray(null);
            gl.bindTexture(gl.TEXTURE_2D, res.target);
            gl.uniform1i(res.blit.u.u_image, 0); gl.uniform2f(res.blit.u.u_texel, 1 / res.width, 1 / res.height);
            gl.uniform1f(res.blit.u.u_blur, info.steps < 40 ? 1 : 0); // wenige Schritte streuen gröber
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            setCover(map, res.target);
          });
        },
        onRemove() { setCover(map, null); timer?.close(); pool?.dispose(); pool = res = timer = null; drawn = ''; },
      };
      map.addLayer(custom, before);
      run();
      const release = () => { gone = true; stop(); unsubscribe(); };
      return {
        layerIds: [id], selectable: [],
        stats: () => ({ ...info, quality: opts.quality, level: level(), changes: governor.changes, measuredBy: timer?.source ?? null, animating: raf !== 0, objects: pool?.count ?? 0 }),
        setVisible(v) { visible = v; v ? run() : stop(); map.triggerRepaint(); },
        setOpacity(k) { opacity = k; k > 0 ? run() : stop(); map.triggerRepaint(); },
        context(next) { if (next.dark !== ctx.dark || next.lighting !== ctx.lighting || next.sun !== ctx.sun) { version++; map.triggerRepaint(); } ctx = next; },
        update(next, o) { areas = validateCloudAreas(next); rain = curtainImage(next?.precipitation); rainDirty = true; opts = { style: 'cumulus', quality: 'auto', ...o }; version++; stop(); run(); map.triggerRepaint(); },
        detach: release,
        remove() { release(); if (map.getLayer(id)) map.removeLayer(id); },
      };
    },
  };
}
