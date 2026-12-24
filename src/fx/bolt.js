// Verzweigte 3D-Blitze an den gelieferten Einschlagorten. Reine Darstellung: Ort und Alter kommen aus
// den Daten, Form und Höhe sind Gestaltung. Höchstens zwei Lichtimpulse je 2,4 s (schonend),
// keine Animation bei „Bewegung reduzieren“.
import { compile, isWebGL2, reducedMotion, mercator, localMatrix } from './gl.js';
import { setFlash } from './storm-bus.js';

export const FLASH_PERIOD = 2.4;
export const BOLT_TOP_M = 15000;

/** Helligkeit 0..1 im Verlauf eines Blitzes (Sekunden seit Beginn). */
export function flashIntensity(s) {
  if (s < 0 || s > 0.6) return 0;
  if (s < 0.08) return 1;
  if (s < 0.17) return 0.25;
  if (s < 0.26) return 0.85;
  return 0.85 * (1 - (s - 0.26) / 0.34) ** 2;
}

function random(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Segmente [ax,ay,az, bx,by,bz, stärke] in Einheiten der Blitzhöhe, Einschlag im Ursprung. */
export function boltSegments(seed) {
  const rnd = random(seed), out = [];
  const branch = (a, b, jag, width, depth) => {
    let points = [a, b];
    for (let level = 0, amp = jag; level < 5; level++, amp *= 0.55) {
      const next = [points[0]];
      for (let i = 1; i < points.length; i++) {
        const p = points[i - 1], q = points[i];
        next.push([0, 1, 2].map((k) => (p[k] + q[k]) / 2 + (rnd() - 0.5) * amp * (k === 2 ? 0.35 : 1)), q);
      }
      points = next;
    }
    for (let i = 1; i < points.length; i++) {
      out.push([...points[i - 1], ...points[i], width * (depth ? 1 - (i / points.length) * 0.7 : 1)]);
      if (depth < 1 && i % 6 === 3 && rnd() < 0.75) {
        const p = points[i], len = 0.18 + rnd() * 0.3, angle = rnd() * Math.PI * 2;
        branch(p, [p[0] + Math.cos(angle) * len * 0.8, p[1] + Math.sin(angle) * len * 0.8, Math.max(0, p[2] - len)], jag * 0.45, width * 0.45, depth + 1);
      }
    }
  };
  branch([(rnd() - 0.5) * 0.35, (rnd() - 0.5) * 0.35, 1], [0, 0, 0], 0.3, 1, 0);
  return out;
}

const VS = `#version 300 es
uniform mat4 u_matrix; uniform vec2 u_viewport; uniform float u_px;
in vec3 a_a; in vec3 a_b; in vec3 a_corner; out float v_d; out float v_w;
void main(){
  vec4 A=u_matrix*vec4(a_a,1.0), B=u_matrix*vec4(a_b,1.0);
  vec2 sa=A.xy/A.w*u_viewport*0.5, sb=B.xy/B.w*u_viewport*0.5;
  vec2 dir=normalize(sb-sa+vec2(1e-4,0.0)), nrm=vec2(-dir.y,dir.x);
  float w=a_corner.z, half_=u_px*(4.0+w*8.0);
  vec4 P=mix(A,B,a_corner.x);
  vec2 off=nrm*a_corner.y*half_ + dir*(a_corner.x*2.0-1.0)*u_px*1.5;
  P.xy+=off/(u_viewport*0.5)*P.w;
  v_d=a_corner.y*half_/u_px; v_w=w; gl_Position=P;
}`;
const FS = `#version 300 es
precision mediump float; uniform float u_i; uniform vec3 u_tint; in float v_d; in float v_w; out vec4 o;
void main(){
  float d=abs(v_d);
  float core=exp(-d*d/(0.5+v_w*1.3)), halo=exp(-d/(1.6+v_w*2.6))*0.55*v_w;
  vec3 c=vec3(1.0,0.99,0.95)*core + u_tint*halo;
  o=vec4(c*u_i, min(1.0,core+halo)*u_i);
}`;
const GLOW_VS = `#version 300 es
uniform mat4 u_matrix; uniform float u_radius; out vec2 v_q;
void main(){ vec2 q=vec2(float(gl_VertexID&1), float(gl_VertexID>>1))*2.0-1.0; v_q=q; gl_Position=u_matrix*vec4(q*u_radius,0.0,1.0); }`;
const GLOW_FS = `#version 300 es
precision mediump float; uniform float u_i; uniform vec3 u_tint; in vec2 v_q; out vec4 o;
void main(){ float r=length(v_q); if(r>1.0) discard; float a=(exp(-r*r*9.0)*0.8+pow(1.0-r,2.0)*0.3)*u_i; o=vec4(mix(u_tint,vec3(1.0),exp(-r*r*30.0))*a, a); }`;

/** strikes(): [{ lngLat, color:[r,g,b], seed }] – nur frische Blitze, neueste zuerst. */
export function createBoltLayer(map, id, strikes, { phase } = {}) {
  let gl, res = null, raf = 0, visible = true, opacity = 1, current = null, lit = false;
  const start = performance.now();
  const animating = () => visible && !reducedMotion() && !document.hidden && strikes().length > 0;
  const now = () => (phase ?? (performance.now() - start) / 1000);
  const state = () => {
    // Nur Einschläge im sichtbaren Ausschnitt: ein Blitz außerhalb wäre nicht zu sehen.
    const bounds = map.getBounds?.();
    const list = strikes().filter((s) => !bounds || bounds.contains(s.lngLat)).slice(0, 8), t = now();
    if (!list.length || reducedMotion()) return { intensity: 0 };
    const n = Math.floor(t / FLASH_PERIOD), strike = list[n % list.length];
    return { strike, intensity: flashIntensity(t - n * FLASH_PERIOD - (phase === undefined ? (strike.seed % 7) * 0.12 : 0)) };
  };
  // Neu zeichnen nur während eines Blitzes (und einmal danach zum Löschen).
  const tick = () => {
    raf = 0;
    if (!animating() || phase !== undefined) return;
    const on = state().intensity > 0;
    if (on || lit) map.triggerRepaint();
    lit = on;
    raf = requestAnimationFrame(tick);
  };
  const run = () => { if (!raf && animating()) raf = requestAnimationFrame(tick); };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  const onVisibility = () => (document.hidden ? stop() : run());
  document.addEventListener('visibilitychange', onVisibility);
  const release = () => { stop(); document.removeEventListener('visibilitychange', onVisibility); setFlash(map, null); };

  function geometry(seed) {
    const data = [];
    for (const [ax, ay, az, bx, by, bz, w] of boltSegments(seed)) {
      for (const [end, side] of [[0, -1], [0, 1], [1, -1], [1, -1], [0, 1], [1, 1]]) data.push(ax, ay, az, bx, by, bz, end, side, w);
    }
    return new Float32Array(data);
  }

  const layer = {
    id, type: 'custom', renderingMode: '3d',
    onAdd(_m, context) {
      gl = context; res = null;
    },
    prerender() {
      const s = state();
      current = s.strike && s.intensity > 0 ? s : null;
      const at = current && mercator(current.strike.lngLat);
      setFlash(map, current ? { x: at.x, y: at.y, intensity: current.intensity * opacity } : null);
    },
    render(_gl, args) {
      if (!visible || !current || !isWebGL2(gl)) return;
      if (!res) res = { bolt: compile(gl, VS, FS), glow: compile(gl, GLOW_VS, GLOW_FS), buffer: gl.createBuffer(), seed: null, count: 0, vao: gl.createVertexArray() };
      const { strike, intensity } = current, c = mercator(strike.lngLat), height = BOLT_TOP_M * c.unit;
      const matrix = Float32Array.from(localMatrix(args.defaultProjectionData.mainMatrix, c.x, c.y, height));
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      gl.bindVertexArray(null);
      gl.useProgram(res.glow.p);
      gl.uniformMatrix4fv(res.glow.u.u_matrix, false, matrix);
      gl.uniform1f(res.glow.u.u_radius, 0.9); gl.uniform1f(res.glow.u.u_i, intensity * opacity);
      gl.uniform3fv(res.glow.u.u_tint, strike.color);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      gl.useProgram(res.bolt.p);
      gl.bindVertexArray(res.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, res.buffer);
      if (res.seed !== strike.seed) {
        const data = geometry(strike.seed);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
        res.seed = strike.seed; res.count = data.length / 9;
        for (const [name, size, offset] of [['a_a', 3, 0], ['a_b', 3, 12], ['a_corner', 3, 24]]) {
          const loc = gl.getAttribLocation(res.bolt.p, name);
          gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 36, offset);
        }
      }
      const canvas = map.getCanvas();
      gl.uniformMatrix4fv(res.bolt.u.u_matrix, false, matrix);
      gl.uniform2f(res.bolt.u.u_viewport, canvas.width, canvas.height);
      gl.uniform1f(res.bolt.u.u_px, canvas.width / Math.max(1, canvas.clientWidth));
      gl.uniform1f(res.bolt.u.u_i, intensity * opacity);
      gl.uniform3fv(res.bolt.u.u_tint, strike.color);
      gl.drawArrays(gl.TRIANGLES, 0, res.count);
      gl.bindVertexArray(null);
    },
    onRemove() {
      if (res) { gl.deleteProgram(res.bolt.p); gl.deleteProgram(res.glow.p); gl.deleteBuffer(res.buffer); gl.deleteVertexArray(res.vao); res = null; }
    },
  };

  return {
    layer,
    refresh() { run(); map.triggerRepaint(); },
    setVisible(v) { visible = v; if (v) run(); else { stop(); setFlash(map, null); } },
    setOpacity(k) { opacity = k; },
    detach: release,
    remove() { release(); if (map.getLayer(id)) map.removeLayer(id); },
  };
}
