// Kleine WebGL2-Helfer für die eigenen Kartenebenen.
export function compile(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s); gl.deleteShader(s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
  return { p, u };
}

export const isWebGL2 = (gl) => typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
export const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/** Web-Mercator in Kartenkoordinaten 0..1 (doppelte Genauigkeit). */
export function mercator([lon, lat]) {
  const rad = (lat * Math.PI) / 180;
  return { x: (lon + 180) / 360, y: (1 - Math.log(Math.tan(Math.PI / 4 + rad / 2)) / Math.PI) / 2, unit: 1 / (40075016.686 * Math.cos(rad)) };
}

/** m * Verschiebung(x,y,0) * Skalierung(s) – spaltenweise wie in WebGL. */
export function localMatrix(m, x, y, s) {
  const out = new Float64Array(16);
  for (let r = 0; r < 4; r++) {
    out[r] = m[r] * s; out[4 + r] = m[4 + r] * s; out[8 + r] = m[8 + r] * s;
    out[12 + r] = m[r] * x + m[4 + r] * y + m[12 + r];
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
