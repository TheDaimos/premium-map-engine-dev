// Himmel, Sonne, Mond, Sterne und Dunst bei geneigter Karte. Liegt unter allen Wetterdaten.
import { customLayer, flatState, reducedMotion, SCREEN_VS, viewRay } from '../fx/gl.js';
import { activityOf } from '../fx/activity.js';
import { governorOf } from '../fx/quality.js';
import { starField } from '../sky/star-field.js';
import { createMeteors } from '../sky/meteors.js';
import { buildStars, drawMeteor, drawStars } from '../sky/star-layer.js';

const FS = `#version 300 es
precision highp float; uniform mat4 u_inv; uniform vec3 u_top, u_low, u_glow, u_sun; uniform float u_strength; in vec2 v; out vec4 o;
uniform vec4 u_sunAt, u_moonAt; uniform vec3 u_moonLit, u_tint; uniform sampler2D u_silver, u_blood; uniform vec4 u_shade; uniform vec3 u_face; uniform float u_dark, u_px, u_milk; uniform vec3 u_gal[3];
const float SUN=0.0150, MOON=0.0200;    // Halbmesser der Scheiben, vergrößert gegenüber der Natur
float hash(vec2 p){ p=fract(p*vec2(0.1031,0.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float sea(vec2 q, vec2 c, vec2 r){ q=(q-c)/r; return exp(-dot(q,q)*1.6); }
vec3 bodies(vec3 c, vec3 d, float above){    // unter dem Horizont nur der Schein, keine Scheibe
  if(u_sunAt.w>0.0){
    float a=acos(clamp(dot(d,u_sunAt.xyz),-1.0,1.0)), disc=1.0-smoothstep(SUN-u_px,SUN+u_px,a), rim=sqrt(max(0.0,1.0-a*a/(SUN*SUN)));
    vec3 glow=u_tint*(exp(-a*a/0.0014)*0.62+exp(-a/0.060)*0.40+exp(-a/0.22)*0.16);
    c=c+glow*u_sunAt.w*(1.0-c*0.85);
    c=mix(c,mix(u_tint,vec3(1.0,0.995,0.96),0.45+0.55*rim),disc*u_sunAt.w*above);
  }
  if(u_moonAt.w>0.0){
    vec3 m=u_moonAt.xyz, r=normalize(vec3(-m.y,m.x,0.0)), t=vec3(-m.z*m.x,-m.z*m.y,1.0-m.z*m.z)/length(m.xy);
    float f=dot(d,m), a=acos(clamp(f,-1.0,1.0)); vec2 q=vec2(dot(d,r),dot(d,t))/MOON; float l=length(q);
    if(f>0.0){
      float part=0.5+0.5*u_moonLit.z;
      part*=1.0-0.9*u_shade.w*step(1.0,u_shade.z-length(u_shade.xy)); c+=mix(vec3(0.50,0.60,0.82),vec3(0.62,0.22,0.10),u_shade.w)*(exp(-a/0.030)*0.30+exp(-a/0.11)*0.12)*part*u_moonAt.w*u_dark*(1.0-c);
      if(l<1.0+u_px/MOON){
        vec3 n=vec3(q,sqrt(max(0.0,1.0-l*l)));
        if(u_face.z>0.5){    // Bilder der Anwendung: Silbermond, im Erdschatten Blutmond
          vec2 w=vec2(q.x*u_face.x+q.y*u_face.y,q.y*u_face.x-q.x*u_face.y)*0.495, uv=vec2(0.5+w.x,0.5-w.y);
          vec3 silver=texture(u_silver,uv).rgb, blood=texture(u_blood,uv).rgb;
          float day=smoothstep(-0.04,0.34,dot(n,normalize(u_moonLit))), away=distance(q,u_shade.xy)/max(0.01,u_shade.z);
          float in_=u_shade.w*(1.0-smoothstep(0.955,1.02,away));    // Rand des Kernschattens
          vec3 shone=pow(silver,vec3(1.12))*1.04*day+silver*vec3(0.035,0.045,0.07)*u_dark; shone*=1.0-0.24*u_shade.w*(1.0-smoothstep(1.0,1.55,away));
          vec3 face=mix(shone,blood*mix(1.02,1.42,smoothstep(0.35,1.0,away))+vec3(0.02,0.004,0.0),in_);
          float rim=1.0-smoothstep(1.0-u_px/MOON,1.0+u_px/MOON,l);
          c=mix(c,mix(c+face*(1.0-c)*0.75,max(face,c*0.86),u_dark),rim*u_moonAt.w*above);
          return c;
        }
        float dark=sea(q,vec2(-0.30,0.42),vec2(0.34,0.30))+sea(q,vec2(0.18,0.38),vec2(0.20,0.19))+sea(q,vec2(0.38,0.12),vec2(0.24,0.20))+sea(q,vec2(0.68,0.26),vec2(0.12,0.15))*0.9+sea(q,vec2(-0.60,0.05),vec2(0.24,0.46))*0.85+sea(q,vec2(-0.18,-0.30),vec2(0.25,0.19))*0.75+sea(q,vec2(-0.50,-0.42),vec2(0.14,0.13))*0.8+sea(q,vec2(0.56,-0.10),vec2(0.17,0.20))*0.7;
        float grain=noise(q*7.0+3.0)*0.5+noise(q*17.0+9.0)*0.3+noise(q*41.0)*0.2, ray=exp(-dot(q-vec2(-0.10,-0.72),q-vec2(-0.10,-0.72))*26.0);
        float shade=mix(0.96,0.56,smoothstep(0.25,1.05,dark*(0.75+0.5*grain)))*(0.86+0.22*grain)+ray*0.16;
        float lit=smoothstep(-0.03,0.30,dot(n,normalize(u_moonLit)))*0.94;
        vec3 face=vec3(1.0,0.97,0.90)*shade*lit+vec3(0.05,0.065,0.10)*shade*u_dark, edge=vec3(1.0-smoothstep(1.0-u_px/MOON,1.0+u_px/MOON,l));
        c=mix(c,mix(c+face*(1.0-c)*0.75,max(face,c*0.86),u_dark),edge.x*u_moonAt.w*above);
      }
    }
  }
  return c;
}
// Milchstraße am echten Platz: Höhe aus der gestauchten Darstellung zurückgerechnet.
vec3 milky(vec3 d){
  float a=asin(clamp(d.z,0.0,1.0))*57.29578, h=min(1.5708,1.5708*pow(a/10.5,1.8182)); vec2 z=normalize(d.xy+1e-6); vec3 t=vec3(z.x*cos(h),-z.y*cos(h),sin(h));
  float x=dot(t,u_gal[0]), y=dot(t,u_gal[1]), b=asin(clamp(dot(t,u_gal[2]),-1.0,1.0)); vec2 q=vec2(atan(z.x,-z.y)*57.29578+200.0,a)*0.42;    // Wolkigkeit im Bildmaß, sonst zöge die Stauchung sie zu Streifen
  float n=noise(q*0.7)*0.5+noise(q*1.7+5.0)*0.3+noise(q*3.9+9.0)*0.2, heart=0.5+0.5*x, wide=mix(0.13,0.21,heart*heart), core=exp(-b*b/(wide*wide*0.2));
  vec2 g=floor(q*46.0); float dust=step(0.965,hash(g))*exp(-dot(fract(q*46.0)-0.5,fract(q*46.0)-0.5)*14.0);    // unaufgelöste Sterne; bewusst zart, darf nie wie Bewölkung aussehen
  return mix(vec3(0.60,0.70,1.0),vec3(1.0,0.87,0.72),heart*heart*0.6)*exp(-b*b/(wide*wide))*(0.72+0.42*n+0.35*core+dust*2.6)*(0.45+0.75*heart)*smoothstep(0.004,0.05,d.z);
}
vec3 sky(vec3 d){
  float e=max(0.0,d.z), near_=max(0.0,dot(normalize(vec3(d.xy,0.0)+vec3(1e-6,0.0,0.0)),normalize(vec3(u_sun.xy,0.0)+vec3(1e-6,0.0,0.0))));
  vec3 c=mix(u_low,u_top,1.0-exp(-e*12.0));
  c+=u_glow*(pow(near_,3.0)*exp(-e*9.0)*0.75+pow(max(0.0,dot(d,normalize(vec3(u_sun.xy,min(u_sun.z,0.22))))),60.0)*0.55);
  if(u_milk>0.0&&d.z>0.0) c+=milky(d)*u_milk;
  c=bodies(c,d,step(1e-6,d.z));
  return c+(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))))-0.5)/170.0;    // gegen Farbstufen
}
void main(){
  vec4 a=u_inv*vec4(v,-1.0,1.0), b=u_inv*vec4(v,1.0,1.0); vec3 p=a.xyz/a.w, d=normalize(b.xyz/b.w-p);
  if(d.z>=0.0){ o=vec4(sky(d),1.0); return; }
  vec2 g=(p-d*(p.z/d.z)).xy; float far=length(g), k=1.0-exp(-pow(max(0.0,far-0.9)*0.40,1.45));
  k=mix(k*u_strength,1.0,smoothstep(-0.030,-0.002,d.z)); o=vec4(sky(vec3(d.xy,0.0))*k,k);
}`;

/** Mondbilder liefert die Anwendung: quadratisch, Scheibe randfüllend, Norden oben. Fehlt eines, bleibt der gezeichnete Mond. */
function moonFaces(gl, pool, urls, done) {
  const faces = { silver: null, blood: null }; let left = 2;
  for (const name of ['silver', 'blood']) {
    const image = new Image(); image.crossOrigin = 'anonymous';
    image.onload = () => {
      if (gl.isContextLost() || pool.disposed) return;
      const unit = gl.getParameter(gl.ACTIVE_TEXTURE); gl.activeTexture(gl.TEXTURE0);
      const old = gl.getParameter(gl.TEXTURE_BINDING_2D), flags = [gl.UNPACK_FLIP_Y_WEBGL, gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, gl.UNPACK_ALIGNMENT].map((k) => [k, gl.getParameter(k)]), t = pool.texture();
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image); gl.generateMipmap(gl.TEXTURE_2D);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindTexture(gl.TEXTURE_2D, old); for (const [k, v] of flags) gl.pixelStorei(k, v); gl.activeTexture(unit);
      faces[name] = t; if (!--left) done();
    };
    image.src = urls[name];
  }
  return faces;
}

export function createHorizon(map, look) {
  const id = 'pme-horizon', strength = () => { const ramp = Math.min(1, Math.max(0, (map.getPitch() - 48) / 20)); return ramp * ramp * (3 - 2 * ramp); };
  // Sterne: neu gerechnet nur bei anderer Zeit oder anderem Ort. Funkeln braucht Bilder, deshalb nur, wenn Himmel im Bild ist.
  const activity = activityOf(map), governor = governorOf(map); let timer = 0, field = null, key = ''; const meteors = createMeteors();
  const skyInView = () => map.getPitch() + map.getVerticalFieldOfView() / 2 > 89.5;
  const starsOf = ({ stars }) => {
    if (!stars || stars.limit === null || stars.limit < -1 || !skyInView()) return null;
    const at = stars.lngLat.map((v) => Math.round(v * 2) / 2), next = `${Math.round(new Date(stars.time).getTime() / 6e4)}|${at}`;
    if (next !== key) { field = starField(stars.time, at); key = next; }
    return field;
  };
  const twinkling = (l) => l.stars?.twinkle && !reducedMotion() && activity.active();
  const again = () => { if (timer) return; timer = setTimeout(() => { timer = 0; const l = look(); if (starsOf(l) && twinkling(l)) map.triggerRepaint(); }, governor.level === 'eco' ? 240 : 110); };
  const unsubscribe = activity.subscribe((on) => { if (on) map.triggerRepaint(); });
  const layer = customLayer(map, id, {
    active: () => strength() > 0,
    build: (gl, pool) => ({ ...pool.program(SCREEN_VS, FS), stars: null, pool }),
    draw(gl, res, args) {
      const { p, u } = res, ray = viewRay(map, args), l = look(), { top, low, glow, west, bodies, veil } = l;
      if (!ray) return;
      flatState(gl); gl.useProgram(p); gl.bindVertexArray(null);
      gl.uniformMatrix4fv(u.u_inv, false, ray.inverse);
      for (const [k, value] of [['u_top', top], ['u_low', low], ['u_glow', glow], ['u_sun', west]]) gl.uniform3fv(u[k], value);
      gl.uniform1f(u.u_strength, strength());
      const { sun, moon } = bodies, low_ = sun ? Math.min(1, Math.max(0, sun.altitudeDeg / 22)) : 0, rise = (b, from, to) => Math.min(1, Math.max(0, (b.altitudeDeg - from) / (to - from)));
      gl.uniform4fv(u.u_sunAt, sun ? [...sun.dir, rise(sun, -1.2, 0.2)] : [0, 0, 1, 0]); gl.uniform3f(u.u_tint, 1, 0.52 + 0.42 * low_, 0.20 + 0.62 * low_);
      gl.uniform4fv(u.u_moonAt, moon ? [...moon.dir, rise(moon, -0.8, 0.8)] : [0, 0, 1, 0]); gl.uniform3fv(u.u_moonLit, moon?.lit ?? [0, 0, 1]);
      const urls = l.moonImages; if (urls?.silver && urls?.blood && moon) res.faces ??= moonFaces(gl, res.pool, urls, () => map.triggerRepaint());
      const ready = !!(res.faces?.silver && res.faces?.blood), shade = l.moonStyle === 'blood' ? { x: 0, y: 0, radius: 2.7 } : moon?.eclipse, turn = moon?.tilt ?? 0;
      if (ready) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, res.faces.blood); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, res.faces.silver); }
      gl.uniform1i(u.u_silver, 0); gl.uniform1i(u.u_blood, 1); gl.uniform3f(u.u_face, Math.cos(turn), Math.sin(turn), ready ? 1 : 0); gl.uniform4f(u.u_shade, shade?.x ?? 0, shade?.y ?? 0, shade?.radius ?? 1, shade && moon ? 1 : 0);
      gl.uniform1f(u.u_dark, Math.min(1, veil / 0.36)); gl.uniform1f(u.u_px, 0.65 / Math.max(1, map.getCanvas().height));
      const sky = starsOf(l); gl.uniform1f(u.u_milk, sky ? 0.105 * Math.min(1, Math.max(0, (l.stars.limit - 4.3) / 1.9)) : 0); if (sky) gl.uniform3fv(u['u_gal[0]'], sky.milky);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!sky) { meteors.reset(); return; }
      res.stars ??= buildStars(gl, res.pool); const canvas = map.getCanvas(), live = twinkling(l);
      const now = performance.now() / 1000, where = { matrix: args.defaultProjectionData.mainMatrix, at: ray.at, size: 900 / (512 * 2 ** ray.zoom), canvas, dpr: canvas.width / Math.max(1, canvas.clientWidth) };
      drawStars(gl, res.stars, { ...where, field: sky, figures: l.stars.figures, limit: l.stars.limit, time: live ? now % 3600 : 0, moon: bodies.moon });
      if (!live) { meteors.reset(); return; }
      const half = (Math.atan(Math.tan((map.getVerticalFieldOfView() * Math.PI) / 360) * (canvas.width / canvas.height)) * 180) / Math.PI;
      const meteor = l.stars.limit > 2.5 && !activity.moving ? meteors.step(now, { rate: sky.shower?.rate ?? 0, speed: sky.shower?.speed, radiant: sky.shower?.radiant ?? null, bearing: map.getBearing(), half }) : null;
      if (meteor) { drawMeteor(gl, res.stars, { ...where, meteor }); map.triggerRepaint(); } else again();
    },
  });
  const mount = () => { if (!map.getLayer(id)) map.addLayer(layer, 'pme-anchor-field'); };
  mount();
  return { mount, get meteors() { return meteors.shown; }, detach() { clearTimeout(timer); unsubscribe(); if (map.getLayer(id)) map.removeLayer(id); } };
}
