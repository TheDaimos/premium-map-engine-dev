// Blitzkanäle und Wolkenlicht. ILLUSTRATIV: Ort, Zeit und Typ kommen aus den Daten, Form und Höhe sind Gestaltung.
import { attributes, customLayer, flatState, groundZ, reducedMotion, mercator, localMatrix, invert } from './gl.js';
import { activityOf } from './activity.js';
import { getBodies, getFlash, setFlash, flashMemory, onBodies } from './storm-bus.js';
import { SDF_RANGE } from './cloud-volume.js';
import { createFlashQueue, flashIntensity, FLASH_LENGTH, FLASH_PERIOD } from './flash-queue.js';
import { planEffect } from '../lightning/strike-effects.js';
import { AIR_PAUSE, airIntensity, createAtmosphere } from './atmosphere.js';
import { drawGroundLight, groundProgram, GROUND_VS as GLOW_VS } from './ground-light.js';
import { frameMeter, governorOf } from './quality.js';

export { flashIntensity, FLASH_PERIOD };
const BOLT_TOP_M = 17000; // gestaltete Kanallänge eines Bodenblitzes ohne gelieferte Wolke

const VS = `#version 300 es
precision highp float; precision highp sampler3D;
uniform mat4 u_matrix, u_toVol[3]; uniform vec2 u_viewport; uniform vec3 u_eye, u_has; uniform float u_px, u_size, u_fade; uniform sampler3D u_volA, u_volB, u_volC;
in vec3 a_a; in vec3 a_b; in vec3 a_corner; out float v_d; out float v_w; out float v_t;
float density(vec3 p){
  float d=0.0; vec3 a=(u_toVol[0]*vec4(p,1.0)).xyz, b=(u_toVol[1]*vec4(p,1.0)).xyz;
  if(u_has.x>0.0&&all(greaterThan(a,vec3(0.0)))&&all(lessThan(a,vec3(1.0)))) d+=smoothstep(-0.005,0.05,(textureLod(u_volA,a,0.0).r-0.5)*2.0*${SDF_RANGE});
  if(u_has.y>0.0&&all(greaterThan(b,vec3(0.0)))&&all(lessThan(b,vec3(1.0)))) d+=smoothstep(-0.005,0.05,(textureLod(u_volB,b,0.0).r-0.5)*2.0*${SDF_RANGE});
  return d;
}
// Fremde Wolke davor: den Sehstrahl durch ihren Kasten verfolgen.
float before(vec3 p, vec3 e){
  vec3 a=(u_toVol[2]*vec4(p,1.0)).xyz, b=(u_toVol[2]*vec4(p+e,1.0)).xyz-a, i=1.0/(b+vec3(1e-7)), l=-a*i, h=(1.0-a)*i, n=min(l,h), f=max(l,h);
  float t0=max(max(n.x,n.y),max(n.z,0.0)), t1=min(min(f.x,f.y),f.z), sum=0.0; if(t1<=t0) return 0.0;
  for(int k=0;k<12;k++) sum+=smoothstep(-0.005,0.05,(textureLod(u_volC,a+b*mix(t0,t1,(float(k)+0.5)/12.0),0.0).r-0.5)*2.0*${SDF_RANGE});
  return sum*(t1-t0)/12.0;
}
void main(){
  vec4 A=u_matrix*vec4(a_a,1.0), B=u_matrix*vec4(a_b,1.0); vec3 p=mix(a_a,a_b,a_corner.x);
  vec2 sa=A.xy/A.w*u_viewport*0.5, sb=B.xy/B.w*u_viewport*0.5;
  vec2 dir=normalize(sb-sa+vec2(1e-4,0.0)), nrm=vec2(-dir.y,dir.x);
  float w=a_corner.z, half_=u_px*(1.5+(1.5+w*9.0)*u_size);
  vec4 P=mix(A,B,a_corner.x);
  P.xy+=(nrm*a_corner.y*half_+dir*(a_corner.x*2.0-1.0)*u_px*0.6)/(u_viewport*0.5)*P.w;
  float t=1.0;
  if(u_has.x+u_has.y>0.0){ vec3 e=normalize(u_eye-p); float s=0.012; for(int i=0;i<14;i++){ t*=exp(-density(p+e*s)*0.30*(1.0+float(i)*0.20)); s+=0.012*(1.0+float(i)*0.45); if(t<0.02) break; } }
  if(u_has.z>0.0) t*=exp(-before(p,normalize(u_eye-p))*24.0);
  v_t=t*(u_fade>0.0?1.0-smoothstep(0.55,1.0,p.z):1.0);
  v_d=a_corner.y*half_/u_px/mix(0.45,1.0,u_size); v_w=w; gl_Position=P;
}`;
const FS = `#version 300 es
precision highp float; uniform float u_i; uniform vec3 u_tint; in float v_d; in float v_w; in float v_t; out vec4 o;
void main(){
  float d=abs(v_d), core=exp(-d*d/(0.10+v_w*0.30)), inner=exp(-d*d/(0.9+v_w*2.6))*0.42, halo=exp(-d/(0.9+v_w*2.2))*0.26*v_w;
  halo*=1.0-smoothstep(1.5+v_w*6.0,3.0+v_w*9.0,d);
  vec3 c=vec3(1.0,0.99,0.98)*core+mix(u_tint,vec3(1.0),0.35)*inner*(1.0-core)+u_tint*halo;
  float k=v_t*u_i*(0.45+0.55*min(1.0,v_w*1.8));
  o=vec4(c*k,min(1.0,core+inner*0.6)*k);
}`;
const GLOW_FS = `#version 300 es
precision mediump float; uniform float u_i; uniform vec3 u_tint; in vec2 v_q; out vec4 o;
void main(){ float r=length(v_q); if(r>1.0) discard; float a=(exp(-r*r*9.0)*0.8+pow(1.0-r,2.0)*0.3)*u_i; o=vec4(mix(u_tint,vec3(1.0),exp(-r*r*30.0))*a, a); }`;

/**
 * Zwei unabhängige Quellen, ein gemeinsames Licht: gelieferte Ereignisse (strikes) und atmosphärische Impulse (air).
 * Es leuchtet immer nur eine davon; Ereignisse werden nie ausgelassen, weil die Luft gerade flimmert.
 * air() → null oder { activity, strength, dynamic }; events() → { strength, ground }.
 */
export function createBoltLayer(map, id, strikes, { phase, loop = false, soft = () => false, air = () => null, events = () => ({ strength: 1, ground: true }) } = {}) {
  let raf = 0, timer = 0, visible = true, opacity = 1, current = null, plans = new Map(), shown = 0;
  let last = -Infinity;
  const sky = createAtmosphere({ seed: 20261227 }), governor = governorOf(map), meter = frameMeter(map);
  const queue = createFlashQueue({ loop, memory: flashMemory(map, id) }), activity = activityOf(map), start = performance.now();
  const clock = () => (performance.now() - start) / 1000;
  const allowed = () => visible && opacity > 0 && !reducedMotion() && activity.active();
  const inView = (s) => { const b = map.getBounds?.(); return !b || b.contains(s.lngLat); };
  const planOf = (s, bodies) => {
    if (!plans.has(s.id)) { if (plans.size > 12) plans.clear(); plans.set(s.id, planEffect(s, bodies, { groundAt: (p) => groundZ(map, p), topHeight: BOLT_TOP_M * mercator(s.lngLat).unit })); }
    return plans.get(s.id);
  };
  const usable = (s, bodies = getBodies(map)) => inView(s) && planOf(s, bodies) !== null;
  /** Schwache Geräte: weniger Impulse statt weniger Bildrate. */
  const thrift = () => ({ eco: 0.45, low: 0.7 }[governor.level] ?? 1) * ((meter.cost ?? 0) > 45 ? 0.6 : 1);
  const airNow = (bodies) => { const a = air(); return a ? { ...a, power: a.strength ?? 1, rate: thrift(), bodies, facing: [-Math.sin((map.getBearing() * Math.PI) / 180), Math.cos((map.getBearing() * Math.PI) / 180)] } : null; };
  function publish(hit) {
    current = null;
    if (!hit) { setFlash(map, null); return; }
    const plan = planOf(hit.strike, getBodies(map));
    if (!plan) { setFlash(map, null); return; }
    const from = hit.strike.air ? null : events(), damp = (soft() ? 0.5 : 1) * (from ? from.strength : hit.strike.power), others = (hit.also ?? []).flatMap((s) => planOf(s, getBodies(map))?.lights.slice(0, 1) ?? []).map((l) => ({ ...l, power: l.power * 0.45 }));
    const wave = from ? flashIntensity(hit.age, plan.soft || soft()) : airIntensity(hit.age, { ...hit.strike.shape, soft: plan.soft || soft() });
    const glow = wave * damp, spark = plan.soft || soft() ? 0 : (from ? flashIntensity(hit.age) ** 1.7 * from.strength : wave ** 1.7 * Math.min(1, damp * 1.15));
    if (glow <= 0) { setFlash(map, null); return; }
    current = { strike: hit.strike, plan, glow, spark };
    const top = plan.lights[0], ground = from?.ground && plan.foot && spark > 0 ? { ...plan.foot, radius: plan.scale * plan.reach * 1.5, power: 0.30, color: hit.strike.color } : null;
    // lamp: Lichtquelle für Spiegelungen auf Wasser; beim Erdblitz die Mitte des Kanals
    const lamp = plan.foot ? (from?.ground ? { x: plan.foot.x, y: plan.foot.y, z: plan.foot.z + plan.scale * plan.reach * 0.45, power: 1 } : null) : top ? { x: top.x, y: top.y, z: top.z, power: 0.45 } : null;
    setFlash(map, { ground, spark: spark * opacity, lamp, key: `${hit.strike.id}|${others.length}`, intensity: glow * opacity, color: hit.strike.color, lights: [...plan.lights.slice(0, 4 - Math.min(2, others.length)), ...others].slice(0, 4) });
  }

  // Zwei Zustände: warten (Zeitgeber) oder leuchten (Bildschleife bis zum Ende des Impulses).
  const stop = () => { cancelAnimationFrame(raf); clearTimeout(timer); raf = timer = 0; };
  const step = () => {
    raf = timer = 0;
    if (!allowed()) { if (current) { publish(null); map.triggerRepaint(); } return; }
    const frozen = typeof phase === 'function' ? phase() : phase, bodies = getBodies(map), airy = airNow(bodies);
    if (frozen !== undefined) { // fester Zeitpunkt für Prüfbilder und Filme
      const list = strikes().filter((s) => usable(s, bodies)).slice(0, 8), turn = Math.floor(frozen / FLASH_PERIOD);
      const own = list.length ? { strike: list[turn % list.length], age: frozen - turn * FLASH_PERIOD } : null;
      const free = (s) => (list.length ? (s % FLASH_PERIOD < FLASH_LENGTH ? 0 : FLASH_PERIOD - (s % FLASH_PERIOD)) : Infinity);
      publish(own && own.age <= FLASH_LENGTH ? own : airy ? sky.frozen(frozen, { ...airy, rate: 1 }, free) : own);
      map.triggerRepaint();
      return;
    }
    const lit = !!current, t = clock(), busy = airy ? sky.running(t) : null;
    let hit = busy ? { ...busy, next: 0 } : queue.at(t, (s) => usable(s, bodies));
    if (hit.strike && !hit.strike.air) { if (hit.age === 0) shown++; last = t; }
    else if (!busy && airy) { const a = t - last < AIR_PAUSE ? { strike: null, next: AIR_PAUSE - (t - last) } : sky.at(t, { ...airy, free: hit.next }); hit = a.strike ? a : { ...hit, next: Math.min(hit.next, a.next) }; }
    publish(hit.strike ? hit : null);
    if (current || lit) map.triggerRepaint();
    if (hit.strike) raf = requestAnimationFrame(step);
    else if (Number.isFinite(hit.next)) timer = setTimeout(step, Math.max(16, hit.next * 1000));
  };
  const wake = () => { stop(); step(); };
  const unsubscribe = activity.subscribe((on) => { if (on) { queue.skip(); sky.skip(clock()); } wake(); }), unbody = onBodies(map, () => { plans.clear(); wake(); });
  map.on('moveend', wake);

  const geometry = (segments) => { const data = []; for (const [ax, ay, az, bx, by, bz, w] of segments) for (const [end, side] of [[0, -1], [0, 1], [1, -1], [1, -1], [0, 1], [1, 1]]) data.push(ax, ay, az, bx, by, bz, end, side, w); return new Float32Array(data); };
  function build(gl, pool) {
    const bolt = pool.program(VS, FS), glow = pool.program(GLOW_VS, GLOW_FS), wide = groundProgram(pool), buffer = pool.buffer(), vao = pool.vertexArray();
    attributes(gl, bolt.p, vao, buffer, [['a_a', 3], ['a_b', 3], ['a_corner', 3]]);
    return { bolt, glow, wide, buffer, vao, plan: null, count: 0 };
  }
  function toVolume(b, plan) {
    const k = plan.scale / b.radius, dx = (plan.origin.x - b.c.x) / b.radius, dy = (plan.origin.y - b.c.y) / b.radius, dz = (plan.origin.z - b.ground) / b.radius, [ax, ay] = b.axis, size = [0, 1, 2].map((i) => b.hi[i] - b.lo[i]);
    return new Float32Array([ax * k / size[0], -ay * k / size[1], 0, 0, ay * k / size[0], ax * k / size[1], 0, 0, 0, 0, k / size[2], 0, (dx * ax + dy * ay - b.lo[0]) / size[0], (-dx * ay + dy * ax - b.lo[1]) / size[1], (dz - b.lo[2]) / size[2], 1]);
  }

  /** Nächste fremde Wolke zwischen Auge und Blitz. */
  function occluder(all, plan, eye) {
    const { origin: o, scale: s } = plan, end = plan.segments[plan.segments.length >> 1], m = [0, 1, 2].map((i) => end[i]), d = m.map((v, i) => v - eye[i]), n = d.reduce((q, v) => q + v * v, 0);
    let best = null, near = 1;
    for (const b of all) {
      if (plan.bodies.some((p) => p.id === b.id)) continue;
      const c = [(b.c.x - o.x) / s, (b.c.y - o.y) / s, (b.ground - o.z) / s + ((b.lo[2] + b.hi[2]) / 2) * (b.radius / s)], t = c.reduce((q, v, i) => q + (v - eye[i]) * d[i], 0) / n;
      if (t <= 0 || t >= near || Math.hypot(...c.map((v, i) => v - eye[i] - d[i] * t)) > (b.radius / s) * 1.3) continue;
      best = b; near = t;
    }
    return best ?? undefined;
  }

  const layer = customLayer(map, id, {
    mode: '3d', active: () => visible && current?.spark > 0 && current.plan.segments.length > 0, build,
    draw(gl, res, args) {
      const { strike, plan, spark } = current, { origin, scale } = plan, main = args.defaultProjectionData.mainMatrix;
      const matrix = localMatrix(main, origin.x, origin.y, scale, origin.z), inverse = invert(matrix), canvas = map.getCanvas();
      if (!inverse) return;
      flatState(gl);
      gl.bindVertexArray(null);
      const flash = getFlash(map);
      if (flash?.ground && !getBodies(map).length) drawGroundLight(gl, res.wide, main, flash.ground, spark * opacity); // mit Wolken zeichnet ihn deren Ebene darunter
      if (plan.foot) { // dezenter Schein am gelieferten Bodenpunkt
        gl.useProgram(res.glow.p);
        gl.uniformMatrix4fv(res.glow.u.u_matrix, false, Float32Array.from(localMatrix(main, plan.foot.x, plan.foot.y, scale * plan.reach * 0.42, plan.foot.z)));
        gl.uniform1f(res.glow.u.u_radius, 1); gl.uniform1f(res.glow.u.u_i, spark * opacity * 0.42); gl.uniform3fv(res.glow.u.u_tint, strike.color);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      gl.useProgram(res.bolt.p); gl.bindVertexArray(res.vao);
      if (res.plan !== plan) {
        const data = geometry(plan.segments);
        gl.bindBuffer(gl.ARRAY_BUFFER, res.buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
        res.plan = plan; res.count = data.length / 9;
      }
      const eye = [8, 9, 10].map((i) => inverse[i] / inverse[11]), all = getBodies(map);
      const u = res.bolt.u, bodies = all.filter((b) => plan.bodies.some((p) => p.id === b.id)).slice(0, 2), volumes = [];
      bodies[2] = occluder(all, plan, eye);
      bodies.forEach((b, i) => { if (!b) return; const t = b.texture(); if (!t) return; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_3D, t); volumes[i] = toVolume(b, plan); });
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(u.u_volA, 0); gl.uniform1i(u.u_volB, 1); gl.uniform1i(u.u_volC, 2); gl.uniform3f(u.u_has, ...[0, 1, 2].map((i) => (volumes[i] ? 1 : 0)));
      const both = new Float32Array(48); volumes.forEach((m, i) => both.set(m, i * 16)); gl.uniformMatrix4fv(u['u_toVol[0]'], false, both);
      gl.uniform3fv(u.u_eye, eye); gl.uniform1f(u.u_fade, plan.bodies.length ? 0 : 1);
      gl.uniformMatrix4fv(u.u_matrix, false, Float32Array.from(matrix)); gl.uniform2f(u.u_viewport, canvas.width, canvas.height);
      const w = matrix[15], span = Math.hypot(matrix[8] / w * canvas.clientWidth, matrix[9] / w * canvas.clientHeight, matrix[0] / w * canvas.clientWidth) / 2 * (plan.reach ?? 0.5);
      gl.uniform1f(u.u_size, Math.min(1, Math.max(0.16, span / 260)));
      gl.uniform1f(u.u_px, canvas.width / Math.max(1, canvas.clientWidth)); gl.uniform1f(u.u_i, spark * opacity); gl.uniform3fv(u.u_tint, strike.color);
      gl.blendEquation(gl.MAX); // überlappende Teilstücke dürfen sich nicht zu Perlen aufaddieren
      gl.drawArrays(gl.TRIANGLES, 0, res.count);
      gl.bindVertexArray(null);
    },
  });
  const release = () => { sky.skip(0); stop(); unsubscribe(); unbody(); map.off('moveend', wake); setFlash(map, null); };
  return {
    layer,
    refresh({ skip = false } = {}) { plans.clear(); queue.sync(strikes()); if (skip) queue.skip(); wake(); },
    setVisible(v) { if (v && !visible) queue.skip(); visible = v; wake(); },
    setOpacity(k) { opacity = k; wake(); },
    get running() { return raf !== 0; },
    get state() { return { kind: current?.plan.kind ?? null, id: current?.strike.id ?? null, source: !current ? null : current.strike.air ? 'atmosphere' : 'event', illustrative: !!current && (!!current.strike.air || current.plan.illustrative), shown, atmospheric: sky.count, level: sky.level, pending: queue.pending }; },
    detach: release,
    remove() { release(); if (map.getLayer(id)) map.removeLayer(id); },
  };
}
