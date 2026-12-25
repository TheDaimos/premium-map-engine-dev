// Blitzkanäle und Wolkenlicht an gelieferten Ereignissen. ILLUSTRATIV: Ort, Zeit und Typ kommen aus den Daten;
// Form, Höhe und Verlauf des Kanals sind Gestaltung und keine Messung (Regeln: lightning/strike-effects.js).
// Der Kanal liegt räumlich in der Wolke und wird von ihr verdeckt. Zwischen den Impulsen läuft keine Schleife.
import { createPool, flatState, groundZ, guard, isWebGL2, reducedMotion, mercator, localMatrix, invert } from './gl.js';
import { activityOf } from './activity.js';
import { getBodies, setFlash, flashMemory, onBodies } from './storm-bus.js';
import { SDF_RANGE } from './cloud-volume.js';
import { createFlashQueue, flashIntensity, FLASH_PERIOD } from './flash-queue.js';
import { planEffect } from '../lightning/strike-effects.js';

export { flashIntensity, FLASH_PERIOD };
export const BOLT_TOP_M = 17000; // gestaltete Kanallänge eines Bodenblitzes ohne gelieferte Wolke

const VS = `#version 300 es
precision highp float; precision highp sampler3D;
uniform mat4 u_matrix, u_toVol[2]; uniform vec2 u_viewport; uniform vec3 u_eye; uniform float u_px, u_size, u_fade; uniform sampler3D u_volA, u_volB; uniform vec2 u_has;
in vec3 a_a; in vec3 a_b; in vec3 a_corner; out float v_d; out float v_w; out float v_t;
float density(vec3 p){
  float d=0.0; vec3 a=(u_toVol[0]*vec4(p,1.0)).xyz, b=(u_toVol[1]*vec4(p,1.0)).xyz;
  if(u_has.x>0.0&&all(greaterThan(a,vec3(0.0)))&&all(lessThan(a,vec3(1.0)))) d+=smoothstep(-0.005,0.05,(textureLod(u_volA,a,0.0).r-0.5)*2.0*${SDF_RANGE});
  if(u_has.y>0.0&&all(greaterThan(b,vec3(0.0)))&&all(lessThan(b,vec3(1.0)))) d+=smoothstep(-0.005,0.05,(textureLod(u_volB,b,0.0).r-0.5)*2.0*${SDF_RANGE});
  return d;
}
void main(){
  vec4 A=u_matrix*vec4(a_a,1.0), B=u_matrix*vec4(a_b,1.0); vec3 p=mix(a_a,a_b,a_corner.x);
  vec2 sa=A.xy/A.w*u_viewport*0.5, sb=B.xy/B.w*u_viewport*0.5;
  vec2 dir=normalize(sb-sa+vec2(1e-4,0.0)), nrm=vec2(-dir.y,dir.x);
  float w=a_corner.z, half_=u_px*(1.5+(1.5+w*9.0)*u_size);
  vec4 P=mix(A,B,a_corner.x);
  P.xy+=(nrm*a_corner.y*half_+dir*(a_corner.x*2.0-1.0)*u_px*0.6)/(u_viewport*0.5)*P.w;
  // Sichtbarkeit: Wolkendichte zwischen Kanal und Auge
  float t=1.0;
  if(u_has.x+u_has.y>0.0){ vec3 e=normalize(u_eye-p); float s=0.012; for(int i=0;i<14;i++){ t*=exp(-density(p+e*s)*0.30*(1.0+float(i)*0.20)); s+=0.012*(1.0+float(i)*0.45); if(t<0.02) break; } }
  v_t=t*(u_fade>0.0?1.0-smoothstep(0.55,1.0,p.z):1.0);
  v_d=a_corner.y*half_/u_px/mix(0.45,1.0,u_size); v_w=w; gl_Position=P;
}`;
const FS = `#version 300 es
precision highp float; uniform float u_i; uniform vec3 u_tint; in float v_d; in float v_w; in float v_t; out vec4 o;
void main(){
  // Dünner, weißglühender Kern mit eng begrenztem, kühlem Lichthof
  float d=abs(v_d), core=exp(-d*d/(0.10+v_w*0.30)), inner=exp(-d*d/(0.9+v_w*2.6))*0.42, halo=exp(-d/(0.9+v_w*2.2))*0.26*v_w;
  halo*=1.0-smoothstep(1.5+v_w*6.0,3.0+v_w*9.0,d);
  vec3 c=vec3(1.0,0.99,0.98)*core+mix(u_tint,vec3(1.0),0.35)*inner*(1.0-core)+u_tint*halo;
  float k=v_t*u_i*(0.45+0.55*min(1.0,v_w*1.8));
  o=vec4(c*k,min(1.0,core+inner*0.6)*k);
}`;
const GLOW_VS = `#version 300 es
uniform mat4 u_matrix; uniform float u_radius; out vec2 v_q;
void main(){ vec2 q=vec2(float(gl_VertexID&1), float(gl_VertexID>>1))*2.0-1.0; v_q=q; gl_Position=u_matrix*vec4(q*u_radius,0.0,1.0); }`;
const GLOW_FS = `#version 300 es
precision mediump float; uniform float u_i; uniform vec3 u_tint; in vec2 v_q; out vec4 o;
void main(){ float r=length(v_q); if(r>1.0) discard; float a=(exp(-r*r*9.0)*0.8+pow(1.0-r,2.0)*0.3)*u_i; o=vec4(mix(u_tint,vec3(1.0),exp(-r*r*30.0))*a, a); }`;

/** strikes(): [{ id, lngLat, type, color:[r,g,b], seed, … }] – nur frische Blitze, neueste zuerst. soft(): true = nur gedämpftes Wolkenlicht. */
export function createBoltLayer(map, id, strikes, { phase, loop = false, soft = () => false } = {}) {
  let gl, pool = null, res = null, raf = 0, timer = 0, visible = true, opacity = 1, current = null, failed = false, plans = new Map(), shown = 0;
  const queue = createFlashQueue({ loop, memory: flashMemory(map, id) }), activity = activityOf(map), start = performance.now();
  const clock = () => (performance.now() - start) / 1000;
  const allowed = () => visible && opacity > 0 && !reducedMotion() && activity.active();
  const inView = (s) => { const b = map.getBounds?.(); return !b || b.contains(s.lngLat); };
  const planOf = (s, bodies) => {
    if (!plans.has(s.id)) { if (plans.size > 12) plans.clear(); plans.set(s.id, planEffect(s, bodies, { groundAt: (p) => groundZ(map, p), topHeight: BOLT_TOP_M * mercator(s.lngLat).unit })); }
    return plans.get(s.id);
  };
  // Nur Blitze, zu denen eine Lichterscheinung gehört, belegen einen Impuls; alle anderen bleiben allein als Kartenzeichen.
  const usable = (s, bodies = getBodies(map)) => inView(s) && planOf(s, bodies) !== null;
  /** Leuchtet ein Ereignis; gleichzeitig wartende werden nur optisch als schwaches Mitleuchten zusammengefasst. */
  function publish(hit) {
    current = null;
    if (!hit) { setFlash(map, null); return; }
    const plan = planOf(hit.strike, getBodies(map));
    if (!plan) { setFlash(map, null); return; }
    const damp = soft() ? 0.5 : 1, others = (hit.also ?? []).flatMap((s) => planOf(s, getBodies(map))?.lights.slice(0, 1) ?? []).map((l) => ({ ...l, power: l.power * 0.45 }));
    const glow = flashIntensity(hit.age, plan.soft || soft()) * damp, spark = plan.soft || soft() ? 0 : flashIntensity(hit.age) ** 1.7;
    if (glow <= 0) { setFlash(map, null); return; }
    current = { strike: hit.strike, plan, glow, spark };
    setFlash(map, { key: `${hit.strike.id}|${others.length}`, intensity: glow * opacity, color: hit.strike.color, lights: [...plan.lights.slice(0, 4 - Math.min(2, others.length)), ...others].slice(0, 4) });
  }

  // Genau zwei Zustände: warten (Zeitgeber, keine Bildschleife) oder leuchten (Bildschleife bis zum Ende des Impulses).
  const stop = () => { cancelAnimationFrame(raf); clearTimeout(timer); raf = timer = 0; };
  const step = () => {
    raf = timer = 0;
    if (!allowed()) { if (current) { publish(null); map.triggerRepaint(); } return; }
    const frozen = typeof phase === 'function' ? phase() : phase, bodies = getBodies(map);
    if (frozen !== undefined) { // fester Zeitpunkt für Prüfbilder und Filme
      const list = strikes().filter((s) => usable(s, bodies)).slice(0, 8), turn = Math.floor(frozen / FLASH_PERIOD);
      publish(list.length ? { strike: list[turn % list.length], age: frozen - turn * FLASH_PERIOD } : null);
      map.triggerRepaint();
      return;
    }
    const lit = !!current, hit = queue.at(clock(), (s) => usable(s, bodies));
    if (hit.strike && hit.age === 0) shown++;
    publish(hit.strike ? hit : null);
    if (current || lit) map.triggerRepaint();
    if (hit.strike) raf = requestAnimationFrame(step);
    else if (Number.isFinite(hit.next)) timer = setTimeout(step, Math.max(16, hit.next * 1000));
  };
  const wake = () => { stop(); step(); };
  const unsubscribe = activity.subscribe((on) => { if (on) queue.skip(); wake(); }), unbody = onBodies(map, () => { plans.clear(); wake(); });
  map.on('moveend', wake);

  const geometry = (segments) => { const data = []; for (const [ax, ay, az, bx, by, bz, w] of segments) for (const [end, side] of [[0, -1], [0, 1], [1, -1], [1, -1], [0, 1], [1, 1]]) data.push(ax, ay, az, bx, by, bz, end, side, w); return new Float32Array(data); };
  function init() {
    const next = createPool(gl);
    try {
      const bolt = next.program(VS, FS), glow = next.program(GLOW_VS, GLOW_FS), buffer = next.buffer(), vao = next.vertexArray();
      gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      for (const [name, offset] of [['a_a', 0], ['a_b', 12], ['a_corner', 24]]) { const loc = gl.getAttribLocation(bolt.p, name); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 36, offset); }
      gl.bindVertexArray(null);
      pool = next; res = { bolt, glow, buffer, vao, plan: null, count: 0 };
    } catch (error) { next.dispose(); failed = true; map.fire?.('error', { error }); }
  }
  /** Umrechnung von Kanal- in Texturkoordinaten eines Wolkenkörpers. */
  function toVolume(b, plan) {
    const k = plan.scale / b.radius, dx = (plan.origin.x - b.c.x) / b.radius, dy = (plan.origin.y - b.c.y) / b.radius, dz = (plan.origin.z - b.ground) / b.radius, [ax, ay] = b.axis, size = [0, 1, 2].map((i) => b.hi[i] - b.lo[i]);
    return new Float32Array([ax * k / size[0], -ay * k / size[1], 0, 0, ay * k / size[0], ax * k / size[1], 0, 0, 0, 0, k / size[2], 0, (dx * ax + dy * ay - b.lo[0]) / size[0], (-dx * ay + dy * ax - b.lo[1]) / size[1], (dz - b.lo[2]) / size[2], 1]);
  }

  const layer = {
    id, type: 'custom', renderingMode: '3d',
    onAdd(_m, context) { gl = context; pool = res = null; failed = false; },
    render(_gl, args) {
      if (!visible || failed || !current?.spark || !current.plan.segments.length || !isWebGL2(gl)) return;
      guard(gl, () => {
        if (!res) init();
        if (!res) return;
        const { strike, plan, spark } = current, { origin, scale } = plan, main = args.defaultProjectionData.mainMatrix;
        const matrix = localMatrix(main, origin.x, origin.y, scale, origin.z), inverse = invert(matrix), canvas = map.getCanvas();
        if (!inverse) return;
        flatState(gl);
        gl.bindVertexArray(null);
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
        const u = res.bolt.u, bodies = getBodies(map).filter((b) => plan.bodies.some((p) => p.id === b.id)).slice(0, 2), volumes = [];
        bodies.forEach((b, i) => { const t = b.texture(); if (!t) return; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_3D, t); volumes[i] = toVolume(b, plan); });
        gl.activeTexture(gl.TEXTURE0);
        gl.uniform1i(u.u_volA, 0); gl.uniform1i(u.u_volB, 1); gl.uniform2f(u.u_has, volumes[0] ? 1 : 0, volumes[1] ? 1 : 0);
        const both = new Float32Array(32); volumes.forEach((m, i) => both.set(m, i * 16)); gl.uniformMatrix4fv(u['u_toVol[0]'], false, both);
        // Augpunkt: Schnitt zweier Sehstrahlen liegt bei w = 0
        const eye = [8, 9, 10].map((i) => inverse[i] / inverse[11]);
        gl.uniform3fv(u.u_eye, eye); gl.uniform1f(u.u_fade, plan.bodies.length ? 0 : 1);
        gl.uniformMatrix4fv(u.u_matrix, false, Float32Array.from(matrix)); gl.uniform2f(u.u_viewport, canvas.width, canvas.height);
        // Strichstärke folgt der Bildgröße: weit entfernt fein, nah kräftig.
        const w = matrix[15], span = Math.hypot(matrix[8] / w * canvas.clientWidth, matrix[9] / w * canvas.clientHeight, matrix[0] / w * canvas.clientWidth) / 2 * (plan.reach ?? 0.5);
        gl.uniform1f(u.u_size, Math.min(1, Math.max(0.16, span / 260)));
        gl.uniform1f(u.u_px, canvas.width / Math.max(1, canvas.clientWidth)); gl.uniform1f(u.u_i, spark * opacity); gl.uniform3fv(u.u_tint, strike.color);
        gl.blendEquation(gl.MAX); // überlappende Teilstücke dürfen sich nicht zu Perlen aufaddieren
        gl.drawArrays(gl.TRIANGLES, 0, res.count);
        gl.bindVertexArray(null);
      });
    },
    onRemove() { pool?.dispose(); pool = res = null; },
  };
  const release = () => { stop(); unsubscribe(); unbody(); map.off('moveend', wake); setFlash(map, null); };
  return {
    layer,
    /** skip = Bestand ohne Aufleuchten übernehmen, etwa beim Sprung aus dem Rückblick in die Gegenwart. */
    refresh({ skip = false } = {}) { plans.clear(); queue.sync(strikes()); if (skip) queue.skip(); wake(); },
    setVisible(v) { if (v && !visible) queue.skip(); visible = v; wake(); },
    setOpacity(k) { opacity = k; wake(); },
    get running() { return raf !== 0; },
    /** Zuletzt gezeigte Erscheinung und Zahl der Impulse – für Diagnose und Prüfungen. */
    get state() { return { kind: current?.plan.kind ?? null, id: current?.strike.id ?? null, shown, pending: queue.pending }; },
    detach: release,
    remove() { release(); if (map.getLayer(id)) map.removeLayer(id); },
  };
}
