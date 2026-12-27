export function compile(gl, vs, fs) {
  const p = gl.createProgram(), shaders = [];
  try {
    if (!p) throw new Error('WebGL-Programm nicht verfügbar');
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      if (!s) throw new Error('WebGL-Shader nicht verfügbar');
      shaders.push(s);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`Shader: ${gl.getShaderInfoLog(s)}`);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`Programm: ${gl.getProgramInfoLog(p)}`);
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  } catch (error) {
    if (p) gl.deleteProgram(p);
    throw error;
  } finally {
    for (const s of shaders) gl.deleteShader(s); // bleibt am Programm, bis dieses gelöscht wird
  }
}

// Bestand je Grafikkontext: Shader und Wolkenkörper überdauern Stilwechsel.
const stores = new WeakMap(), storeOf = (gl) => { if (!stores.has(gl)) stores.set(gl, new Map()); return stores.get(gl); };
export function shared(gl, key, make, alive = (v) => gl.isTexture(v)) {
  const store = storeOf(gl); let e = store.get(key);
  if (!e || !alive(e.value)) store.set(key, (e = { value: make(), refs: 0 }));
  clearTimeout(e.timer); e.refs++;
  return e.value;
}
/** Ohne weiteren Nutzer nach 8 Sekunden gelöscht (Stilwechsel ist dann fertig). */
export function unshare(gl, key) {
  const store = storeOf(gl), e = store.get(key);
  if (e && --e.refs <= 0) { clearTimeout(e.timer); e.timer = setTimeout(() => { if (store.get(key) === e) { store.delete(key); if (!gl.isContextLost() && gl.isTexture(e.value)) gl.deleteTexture(e.value); /* nach Kontextverlust gehört sie schon niemandem mehr */ } }, 8000); }
}

/** Sammelt GL-Objekte für Abbau und fehlgeschlagenen Aufbau. Programme bleiben beim Kontext. */
export function createPool(gl) {
  const list = [];
  const kinds = { Program: 0, Texture: 0, Buffer: 0, Framebuffer: 0, VertexArray: 0 };
  const add = (kind, object) => { if (!object) throw new Error(`WebGL: ${kind} nicht verfügbar`); list.push([kind, object]); kinds[kind]++; return object; };
  let disposed = false;
  return {
    get disposed() { return disposed; },
    program(vs, fs) { kinds.Program++; return shared(gl, vs + fs, () => compile(gl, vs, fs), (c) => gl.isProgram(c.p)); },
    texture: () => add('Texture', gl.createTexture()),
    buffer: () => add('Buffer', gl.createBuffer()),
    framebuffer: () => add('Framebuffer', gl.createFramebuffer()),
    vertexArray: () => add('VertexArray', gl.createVertexArray()),
    get count() { return list.length + kinds.Program; },
    kinds,
    dispose() { disposed = true; for (const [kind, object] of list.splice(0).reverse()) gl[`delete${kind}`](object); for (const k of Object.keys(kinds)) kinds[k] = 0; },
  };
}

/** Stellt den gesamten GL-Zustand wieder her: MapLibre 6.6 verfolgt Scissor, 3D-Texturen und Pufferbindung nicht. */
export function guard(gl, fn) {
  if (gl.isContextLost()) return undefined; // verlorener Kontext liefert nur null
  const get = (k) => gl.getParameter(k), flags = [gl.BLEND, gl.DEPTH_TEST, gl.STENCIL_TEST, gl.SCISSOR_TEST, gl.CULL_FACE];
  const on = flags.map((f) => gl.isEnabled(f));
  const unit = get(gl.ACTIVE_TEXTURE);
  const s = {
    program: get(gl.CURRENT_PROGRAM), vao: get(gl.VERTEX_ARRAY_BINDING), buffer: get(gl.ARRAY_BUFFER_BINDING), fbo: get(gl.FRAMEBUFFER_BINDING),
    viewport: get(gl.VIEWPORT), clear: get(gl.COLOR_CLEAR_VALUE), mask: get(gl.COLOR_WRITEMASK), depthMask: get(gl.DEPTH_WRITEMASK),
    blend: [gl.BLEND_SRC_RGB, gl.BLEND_DST_RGB, gl.BLEND_SRC_ALPHA, gl.BLEND_DST_ALPHA].map(get), equation: [gl.BLEND_EQUATION_RGB, gl.BLEND_EQUATION_ALPHA].map(get),
    blendColor: get(gl.BLEND_COLOR), align: get(gl.UNPACK_ALIGNMENT), flip: get(gl.UNPACK_FLIP_Y_WEBGL), premultiply: get(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL),
  };
  const units = [0, 1, 2, 3, 4], textures = units.map((i) => { gl.activeTexture(gl.TEXTURE0 + i); return [get(gl.TEXTURE_BINDING_2D), get(gl.TEXTURE_BINDING_3D), get(gl.SAMPLER_BINDING)]; });
  for (const i of units) gl.bindSampler(i, null);
  gl.activeTexture(gl.TEXTURE0);
  try { return fn(); } finally { if (!gl.isContextLost()) {
    textures.forEach(([t2, t3, sampler], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t2); gl.bindTexture(gl.TEXTURE_3D, t3); gl.bindSampler(i, sampler); });
    gl.activeTexture(unit);
    gl.useProgram(s.program); gl.bindVertexArray(s.vao); gl.bindBuffer(gl.ARRAY_BUFFER, s.buffer); gl.bindFramebuffer(gl.FRAMEBUFFER, s.fbo);
    gl.viewport(...s.viewport); gl.clearColor(...s.clear); gl.colorMask(...s.mask); gl.depthMask(s.depthMask);
    gl.blendFuncSeparate(...s.blend); gl.blendColor(...s.blendColor); gl.blendEquationSeparate(...s.equation);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, s.align); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, s.flip); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, s.premultiply);
    flags.forEach((f, i) => gl[on[i] ? 'enable' : 'disable'](f));
  } }
}

/** Rahmen eigener Ebenen: Aufbau beim ersten Zeichnen, ein einziger Fehlversuch, geschützter Zustand, Abbau. */
export function customLayer(map, id, { mode = '2d', active, build, draw, reset }) {
  let gl = null, pool = null, res = null, failed = false;
  return {
    id, type: 'custom', renderingMode: mode,
    onAdd(_m, context) { gl = context; pool = res = null; failed = false; reset?.(); },
    render(_gl, args) {
      if (failed || !active() || !isWebGL2(gl)) return;
      guard(gl, () => {
        if (!pool) { const next = createPool(gl); try { res = build(gl, next); pool = next; } catch (error) { next.dispose(); failed = true; map.fire?.('error', { error }); return; } }
        draw(gl, res, args);
      });
    },
    onRemove() { pool?.dispose(); pool = res = null; },
    get objects() { return pool?.count ?? 0; },
  };
}
export function viewRay(map, args) {
  const c = map.getCenter(), at = mercator([c.lng, c.lat]), zoom = map.getZoom();
  const inverse = invert(localMatrix(args.defaultProjectionData.mainMatrix, at.x, at.y, 900 / (512 * 2 ** zoom)));
  return inverse && { inverse: Float32Array.from(inverse), at, zoom };
}
/** Bindet Attribute [[Name, Größe], …] lückenlos hintereinander; divisor 1 = je Exemplar. */
export function attributes(gl, program, vao, buffer, list, divisor = 0) {
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  const stride = list.reduce((n, [, size]) => n + size, 0) * 4; let at = 0;
  for (const [name, size] of list) { const loc = gl.getAttribLocation(program, name); if (loc >= 0) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, at); gl.vertexAttribDivisor(loc, divisor); } at += size * 4; }
  gl.bindVertexArray(null);
}
/** Ruft done auf, sobald die Grafikkarte alles bis hierher erledigt hat. */
export function whenDone(gl, done) {
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
  const check = () => { if (gl.isContextLost()) done(false); else if (gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.SIGNALED) { gl.deleteSync(sync); done(true); } else setTimeout(check, 3); };
  setTimeout(check, 0);
}
export const SCREEN_VS = `#version 300 es
out vec2 v; void main(){ v=vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2))*2.0-1.0; gl_Position=vec4(v,0.0,1.0); }`;

export function flatState(gl) {
  for (const f of [gl.DEPTH_TEST, gl.STENCIL_TEST, gl.SCISSOR_TEST, gl.CULL_FACE]) gl.disable(f);
  gl.colorMask(true, true, true, true); gl.depthMask(false);
  gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
}

export function worldCopies(map) {
  const b = map.getBounds?.();
  if (!b || map.getRenderWorldCopies?.() === false) return [0];
  const from = Math.floor((b.getWest() + 180) / 360), to = Math.floor((b.getEast() + 180) / 360), out = [];
  for (let k = from; k <= to && out.length < 5; k++) out.push(k);
  return out.length ? out : [0];
}

export const isWebGL2 = (gl) => typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
export const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

export function mercator([lon, lat]) {
  const rad = (lat * Math.PI) / 180;
  return { x: (lon + 180) / 360, y: (1 - Math.log(Math.tan(Math.PI / 4 + rad / 2)) / Math.PI) / 2, unit: 1 / (40075016.686 * Math.cos(rad)) };
}

export const lngLatOf = ({ x, y }) => [x * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI];

export function groundZ(map, lngLat) {
  const t = map.terrain;
  if (!t) return 0;
  const c = map.getCenter(), at = new c.constructor(lngLat[0], lngLat[1]), z = t.tileManager?.maxzoom;
  // Eine Kachel gezielt abfragen: Die öffentliche Abfrage sucht jedes Mal alle sichtbaren Kacheln ab.
  const m = (t.getElevationForLngLatZoom && Number.isFinite(z) ? t.getElevationForLngLatZoom(at, Math.min(z, Math.max(0, Math.floor(map.getZoom())))) : 0) || map.queryTerrainElevation?.(at) || 0;
  return m * mercator([0, c.lat]).unit;
}

export function localMatrix(m, x, y, s, z = 0) {
  const out = new Float64Array(16);
  for (let r = 0; r < 4; r++) {
    out[r] = m[r] * s; out[4 + r] = m[4 + r] * s; out[8 + r] = m[8 + r] * s;
    out[12 + r] = m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r];
  }
  return out;
}

export function invert(a) {
  const n = [[], [], [], []];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) n[r][c] = c < 4 ? a[c * 4 + r] : +(c - 4 === r);
  for (let col = 0; col < 4; col++) {
    let piv = col;
    for (let r = col + 1; r < 4; r++) if (Math.abs(n[r][col]) > Math.abs(n[piv][col])) piv = r;
    if (!n[piv][col]) return null;
    [n[col], n[piv]] = [n[piv], n[col]];
    const d = n[col][col];
    for (let c = 0; c < 8; c++) n[col][c] /= d;
    for (let r = 0; r < 4; r++) if (r !== col) { const f = n[r][col]; for (let c = 0; c < 8; c++) n[r][c] -= f * n[col][c]; }
  }
  const out = new Float64Array(16);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) out[c * 4 + r] = n[r][4 + c];
  return out;
}
