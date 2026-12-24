// Verzweigte 3D-Blitze an den gelieferten Einschlagorten. ILLUSTRATIV: Ort und Alter kommen aus den Daten;
// Form, Höhe und Verlauf des Kanals sind Gestaltung und keine Messung. Eine Ortung belegt keinen Wolke-Boden-Blitz.
// Keine Animation bei „Bewegung reduzieren“ oder unsichtbarer Karte; zwischen den Impulsen läuft keine Schleife.
import { createPool, flatState, guard, isWebGL2, reducedMotion, mercator, localMatrix } from './gl.js';
import { activityOf } from './activity.js';
import { getCover, setFlash, roofAt, flashMemory } from './storm-bus.js';
import { createFlashQueue, flashIntensity, FLASH_PERIOD } from './flash-queue.js';

export { flashIntensity, FLASH_PERIOD };
export const BOLT_TOP_M = 17000;

function random(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Segmente [ax,ay,az, bx,by,bz, stärke] in Einheiten der Blitzhöhe, Einschlag im Ursprung. */
export function boltSegments(seed) {
  const rnd = random(seed), out = [];
  const branch = (a, b, jag, width, depth) => {
    let points = [a, b];
    for (let level = 0, amp = jag; level < 6; level++, amp *= 0.54) {
      const next = [points[0]];
      for (let i = 1; i < points.length; i++) {
        const p = points[i - 1], q = points[i];
        next.push([0, 1, 2].map((k) => (p[k] + q[k]) / 2 + (rnd() - 0.5) * amp * (k === 2 ? 0.35 : 1)), q);
      }
      points = next;
    }
    for (let i = 1; i < points.length; i++) {
      out.push([...points[i - 1], ...points[i], width * (depth ? 1 - (i / points.length) * 0.7 : 1)]);
      if (depth < 2 && i % 8 === (depth ? 5 : 3) && rnd() < (depth ? 0.2 : 0.62)) {
        const p = points[i], len = 0.18 + rnd() * 0.3, angle = rnd() * Math.PI * 2;
        branch(p, [p[0] + Math.cos(angle) * len * 0.55, p[1] + Math.sin(angle) * len * 0.55, Math.max(0, p[2] - len)], jag * 0.45, width * 0.45, depth + 1);
      }
    }
  };
  branch([(rnd() - 0.5) * 0.22, (rnd() - 0.5) * 0.22, 1], [0, 0, 0], 0.2, 1, 0);
  return out;
}

const VS = `#version 300 es
uniform mat4 u_matrix; uniform vec2 u_viewport; uniform float u_px, u_size;
in vec3 a_a; in vec3 a_b; in vec3 a_corner; out float v_d; out float v_w; out float v_z;
void main(){
  vec4 A=u_matrix*vec4(a_a,1.0), B=u_matrix*vec4(a_b,1.0);
  vec2 sa=A.xy/A.w*u_viewport*0.5, sb=B.xy/B.w*u_viewport*0.5;
  vec2 dir=normalize(sb-sa+vec2(1e-4,0.0)), nrm=vec2(-dir.y,dir.x);
  float w=a_corner.z, half_=u_px*(1.5+(1.5+w*13.0)*u_size);
  vec4 P=mix(A,B,a_corner.x);
  vec2 off=nrm*a_corner.y*half_ + dir*(a_corner.x*2.0-1.0)*u_px*0.6;
  P.xy+=off/(u_viewport*0.5)*P.w;
  v_d=a_corner.y*half_/u_px/mix(0.45,1.0,u_size); v_w=w; v_z=mix(a_a.z,a_b.z,a_corner.x); gl_Position=P;
}`;
const FS = `#version 300 es
precision highp float; uniform float u_i, u_base, u_covered; uniform vec3 u_tint; uniform vec2 u_viewport; uniform sampler2D u_cloud; in float v_d; in float v_w; in float v_z; out vec4 o;
void main(){
  float d=abs(v_d);
  // Dünner, heißer Kanal mit eng begrenztem Lichthof; innerhalb der Wolke nur noch als Schimmer.
  float veil=mix(1.0,0.10,smoothstep(u_base*0.92,u_base*1.35,v_z));
  veil*=1.0-0.62*u_covered*texture(u_cloud,gl_FragCoord.xy/u_viewport).a;   // hinter der Wolke gedämpft
  float core=exp(-d*d/(0.16+v_w*0.75)), inner=exp(-d*d/(1.5+v_w*7.0))*0.55, halo=exp(-d/(1.2+v_w*3.4))*0.26*v_w;
  float edge=1.0-smoothstep(2.0+v_w*9.0,3.0+v_w*13.0,d);
  vec3 c=vec3(1.0,0.99,0.97)*core + mix(u_tint,vec3(1.0),0.35)*inner*(1.0-core) + u_tint*halo*edge;
  float a=min(1.0,core+inner*0.7+halo*edge*0.6)*veil*u_i;
  o=vec4(c*veil*u_i, a);
}`;
const GLOW_VS = `#version 300 es
uniform mat4 u_matrix; uniform float u_radius; out vec2 v_q;
void main(){ vec2 q=vec2(float(gl_VertexID&1), float(gl_VertexID>>1))*2.0-1.0; v_q=q; gl_Position=u_matrix*vec4(q*u_radius,0.0,1.0); }`;
const GLOW_FS = `#version 300 es
precision mediump float; uniform float u_i; uniform vec3 u_tint; in vec2 v_q; out vec4 o;
void main(){ float r=length(v_q); if(r>1.0) discard; float a=(exp(-r*r*9.0)*0.8+pow(1.0-r,2.0)*0.3)*u_i; o=vec4(mix(u_tint,vec3(1.0),exp(-r*r*30.0))*a, a); }`;

/** strikes(): [{ id, lngLat, color:[r,g,b], seed }] – nur frische Blitze, neueste zuerst. */
export function createBoltLayer(map, id, strikes, { phase, loop = false } = {}) {
  let gl, pool = null, res = null, raf = 0, timer = 0, visible = true, opacity = 1, current = null, failed = false;
  const queue = createFlashQueue({ loop, memory: flashMemory(map, id) }), activity = activityOf(map), start = performance.now();
  const clock = () => (performance.now() - start) / 1000;
  const allowed = () => visible && !reducedMotion() && activity.active();
  const inView = (s) => { const b = map.getBounds?.(); return !b || b.contains(s.lngLat); };
  const publish = (hit) => {
    current = hit;
    const at = hit && mercator(hit.strike.lngLat);
    setFlash(map, hit ? { x: at.x, y: at.y, intensity: hit.intensity * opacity } : null);
  };

  // Genau zwei Zustände: warten (Zeitgeber, keine Bildschleife) oder leuchten (Bildschleife bis zum Ende des Impulses).
  const stop = () => { cancelAnimationFrame(raf); clearTimeout(timer); raf = timer = 0; };
  const step = () => {
    raf = timer = 0;
    if (!allowed()) { if (current) { publish(null); map.triggerRepaint(); } return; }
    const frozen = typeof phase === 'function' ? phase() : phase;
    if (frozen !== undefined) { // fester Zeitpunkt für Prüfbilder und Filme
      const list = strikes().filter(inView).slice(0, 8), turn = Math.floor(frozen / FLASH_PERIOD), intensity = flashIntensity(frozen - turn * FLASH_PERIOD);
      publish(list.length && intensity > 0 ? { strike: list[turn % list.length], intensity } : null);
      map.triggerRepaint();
      return;
    }
    const lit = !!current, { strike, intensity, next } = queue.at(clock(), inView);
    publish(strike && intensity > 0 ? { strike, intensity } : null);
    if (current || lit) map.triggerRepaint();
    if (current) raf = requestAnimationFrame(step);
    else if (Number.isFinite(next)) timer = setTimeout(step, Math.max(16, next * 1000));
  };
  const wake = () => { stop(); step(); };
  const unsubscribe = activity.subscribe(wake);
  map.on('moveend', wake);

  function geometry(seed) {
    const data = [];
    for (const [ax, ay, az, bx, by, bz, w] of boltSegments(seed)) {
      for (const [end, side] of [[0, -1], [0, 1], [1, -1], [1, -1], [0, 1], [1, 1]]) data.push(ax, ay, az, bx, by, bz, end, side, w);
    }
    return new Float32Array(data);
  }
  function init() {
    const next = createPool(gl);
    try {
      const bolt = next.program(VS, FS), glow = next.program(GLOW_VS, GLOW_FS), buffer = next.buffer(), vao = next.vertexArray();
      gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      for (const [name, offset] of [['a_a', 0], ['a_b', 12], ['a_corner', 24]]) { const loc = gl.getAttribLocation(bolt.p, name); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 36, offset); }
      gl.bindVertexArray(null);
      pool = next; res = { bolt, glow, buffer, vao, seed: null, count: 0 };
    } catch (error) { next.dispose(); failed = true; map.fire?.('error', { error }); }
  }

  const layer = {
    id, type: 'custom', renderingMode: '3d',
    onAdd(_m, context) { gl = context; pool = res = null; failed = false; },
    render(_gl, args) {
      if (!visible || failed || !current || !isWebGL2(gl)) return;
      guard(gl, () => {
        if (!res) init();
        if (!res) return;
        const { strike, intensity } = current, c = mercator(strike.lngLat), height = roofAt(map, c.x, c.y) ?? BOLT_TOP_M * c.unit;
        const matrix = Float32Array.from(localMatrix(args.defaultProjectionData.mainMatrix, c.x, c.y, height)), canvas = map.getCanvas();
        flatState(gl);
        gl.bindVertexArray(null);
        gl.useProgram(res.glow.p);
        gl.uniformMatrix4fv(res.glow.u.u_matrix, false, matrix);
        gl.uniform1f(res.glow.u.u_radius, 0.55); gl.uniform1f(res.glow.u.u_i, intensity * opacity * 0.62);
        gl.uniform3fv(res.glow.u.u_tint, strike.color);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

        gl.useProgram(res.bolt.p); gl.bindVertexArray(res.vao);
        if (res.seed !== strike.seed) {
          const data = geometry(strike.seed);
          gl.bindBuffer(gl.ARRAY_BUFFER, res.buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
          res.seed = strike.seed; res.count = data.length / 9;
        }
        const u = res.bolt.u;
        gl.uniformMatrix4fv(u.u_matrix, false, matrix); gl.uniform2f(u.u_viewport, canvas.width, canvas.height);
        // Strichstärke folgt der Bildgröße des Kanals: weit entfernt fein, nah kräftig.
        const clip = (z) => { const w = matrix[11] * z + matrix[15]; return [(matrix[8] * z + matrix[12]) / w * canvas.clientWidth / 2, (matrix[9] * z + matrix[13]) / w * canvas.clientHeight / 2]; };
        const [ax, ay] = clip(0), [bx, by] = clip(1), cover = getCover(map);
        gl.uniform1f(u.u_size, Math.min(1, Math.max(0.16, Math.hypot(ax - bx, ay - by) / 240)));
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cover); gl.uniform1i(u.u_cloud, 0); gl.uniform1f(u.u_covered, cover ? 1 : 0);
        gl.uniform1f(u.u_px, canvas.width / Math.max(1, canvas.clientWidth)); gl.uniform1f(u.u_i, intensity * opacity);
        gl.uniform1f(u.u_base, 0.62); gl.uniform3fv(u.u_tint, strike.color);
        gl.drawArrays(gl.TRIANGLES, 0, res.count);
        gl.bindVertexArray(null);
      });
    },
    onRemove() { pool?.dispose(); pool = res = null; },
  };
  const release = () => { stop(); unsubscribe(); map.off('moveend', wake); setFlash(map, null); };
  return {
    layer,
    refresh() { queue.sync(strikes()); wake(); },
    setVisible(v) { visible = v; wake(); },
    setOpacity(k) { opacity = k; },
    get running() { return raf !== 0; },
    detach: release,
    remove() { release(); if (map.getLayer(id)) map.removeLayer(id); },
  };
}
