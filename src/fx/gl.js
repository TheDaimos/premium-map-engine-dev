// Kleine WebGL2-Helfer für die eigenen Kartenebenen.
/** Übersetzt ein Shaderpaar. Bei jedem Fehler werden alle Teilobjekte wieder freigegeben. */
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

/** Sammelt GL-Objekte, damit Abbau und fehlgeschlagener Aufbau denselben Weg nehmen. */
export function createPool(gl) {
  const list = [];
  const kinds = { Program: 0, Texture: 0, Buffer: 0, Framebuffer: 0, VertexArray: 0 };
  const add = (kind, object) => { if (!object) throw new Error(`WebGL: ${kind} nicht verfügbar`); list.push([kind, object]); kinds[kind]++; return object; };
  return {
    program(vs, fs) { const c = compile(gl, vs, fs); add('Program', c.p); return c; },
    texture: () => add('Texture', gl.createTexture()),
    buffer: () => add('Buffer', gl.createBuffer()),
    framebuffer: () => add('Framebuffer', gl.createFramebuffer()),
    vertexArray: () => add('VertexArray', gl.createVertexArray()),
    get count() { return list.length; },
    kinds,
    dispose() { for (const [kind, object] of list.splice(0).reverse()) gl[`delete${kind}`](object); for (const k of Object.keys(kinds)) kinds[k] = 0; },
  };
}

/**
 * Führt fn aus und stellt danach den gesamten veränderten GL-Zustand wieder her.
 * MapLibre 6.6 markiert seinen eigenen Zustand nach custom layers als ungültig (context.setDirty);
 * Scissor, 3D-Texturen und Pufferbindung verfolgt es aber nicht. Deshalb hier vollständig.
 */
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
  const textures = [0, 1, 2, 3].map((i) => { gl.activeTexture(gl.TEXTURE0 + i); return [get(gl.TEXTURE_BINDING_2D), get(gl.TEXTURE_BINDING_3D), get(gl.SAMPLER_BINDING)]; });
  for (const i of [0, 1, 2, 3]) gl.bindSampler(i, null);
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

/** Grundzustand für flache, vormultipliziert überblendete Zeichnung. */
export function flatState(gl) {
  for (const f of [gl.DEPTH_TEST, gl.STENCIL_TEST, gl.SCISSOR_TEST, gl.CULL_FACE]) gl.disable(f);
  gl.colorMask(true, true, true, true); gl.depthMask(false);
  gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
}

/** Sichtbare Weltkopien (0 = Hauptkarte), damit Symbole an der Datumsgrenze nicht verschwinden. */
export function worldCopies(map) {
  const b = map.getBounds?.();
  if (!b || map.getRenderWorldCopies?.() === false) return [0];
  const from = Math.floor((b.getWest() + 180) / 360), to = Math.floor((b.getEast() + 180) / 360), out = [];
  for (let k = from; k <= to && out.length < 5; k++) out.push(k);
  return out.length ? out : [0];
}

export const isWebGL2 = (gl) => typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
export const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/** Web-Mercator in Kartenkoordinaten 0..1 (doppelte Genauigkeit). */
export function mercator([lon, lat]) {
  const rad = (lat * Math.PI) / 180;
  return { x: (lon + 180) / 360, y: (1 - Math.log(Math.tan(Math.PI / 4 + rad / 2)) / Math.PI) / 2, unit: 1 / (40075016.686 * Math.cos(rad)) };
}

/** Höhe des dargestellten Geländes an einem Ort in Kartenkoordinaten; ohne Gelände 0. */
export function groundZ(map, lngLat) {
  const t = map.terrain;
  if (!t) return 0;
  const c = map.getCenter(), at = new c.constructor(lngLat[0], lngLat[1]), z = t.tileManager?.maxzoom;
  // Eine Kachel gezielt abfragen: Die öffentliche Abfrage sucht jedes Mal alle sichtbaren Kacheln ab.
  const m = (t.getElevationForLngLatZoom && Number.isFinite(z) ? t.getElevationForLngLatZoom(at, Math.min(z, Math.max(0, Math.floor(map.getZoom())))) : 0) || map.queryTerrainElevation?.(at) || 0;
  return m * mercator([0, c.lat]).unit;
}

/** m * Verschiebung(x,y,z) * Skalierung(s) – spaltenweise wie in WebGL. */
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
