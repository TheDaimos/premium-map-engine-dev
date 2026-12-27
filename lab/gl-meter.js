// Zählt, was die Karte bei der Grafikschnittstelle bestellt: Speicher, Shader, Zeichenaufrufe, Bildschirmkopien.
// Nur Labor und Messungen, nicht Teil des Pakets. Muss vor der Karte geladen werden.
// Grenzen: Der Browser verrät keinen tatsächlichen Grafikspeicher. „bytes“ ist die Summe der Bestellungen (ohne Füllbytes,
// Kachelung, Kantenglättung des Bildschirms und Verwaltung des Treibers), also ein berechneter Wert, keine Messung.
(() => {
  const proto = globalThis.WebGL2RenderingContext?.prototype;
  if (!proto || globalThis.PME_GL) return;
  const meters = new WeakMap(), all = [];
  const SIZE = { 6408: 4, 32856: 4, 34842: 8, 34836: 16, 33321: 1, 33323: 2, 6403: 1, 33319: 2, 6407: 4, 32849: 4, 33189: 2, 33190: 4, 36012: 4, 35056: 4, 36013: 8, 34041: 4, 6409: 1, 6406: 1, 6402: 4 };
  const of = (gl) => {
    let m = meters.get(gl);
    if (!m) { m = { live: { Texture: 0, Buffer: 0, Program: 0, Framebuffer: 0, Renderbuffer: 0, VertexArray: 0 }, bytes: 0, peak: 0, compiles: 0, copies: 0, copiedPixels: 0, draws: 0, uploads: 0, uploadedBytes: 0, size: new Map(), bound: {}, unit: 0, gl: new WeakRef(gl) }; meters.set(gl, m); all.push(m); }
    return m;
  };
  const set = (m, object, key, bytes) => {
    if (!object) return;
    const parts = m.size.get(object) ?? new Map(), old = parts.get(key) ?? 0;
    parts.set(key, bytes); m.size.set(object, parts); m.bytes += bytes - old; m.peak = Math.max(m.peak, m.bytes);
  };
  const wrap = (name, before) => { const f = proto[name]; if (f) proto[name] = function (...a) { const r = f.apply(this, a); before(of(this), a, r); return r; }; };
  for (const kind of ['Texture', 'Buffer', 'Program', 'Framebuffer', 'Renderbuffer', 'VertexArray']) {
    wrap(`create${kind}`, (m) => { m.live[kind]++; });
    wrap(`delete${kind}`, (m, [o]) => { if (!o) return; m.live[kind]--; for (const v of m.size.get(o)?.values() ?? []) m.bytes -= v; m.size.delete(o); });
  }
  wrap('activeTexture', (m, [u]) => { m.unit = u; });
  wrap('bindTexture', (m, [t, o]) => { m.bound[`${m.unit}|${t}`] = o; });
  wrap('bindBuffer', (m, [t, o]) => { m.bound[t] = o; });
  wrap('bindRenderbuffer', (m, [, o]) => { m.bound.rb = o; });
  const tex = (m, target) => m.bound[`${m.unit}|${target >= 34069 && target <= 34074 ? 34067 : target}`];
  const upload = (m, n) => { m.uploads++; m.uploadedBytes += n; };
  wrap('texImage2D', (m, a) => { const src = a.length < 9 ? a[5] : null, w = src ? src.width ?? src.videoWidth : a[3], h = src ? src.height ?? src.videoHeight : a[4], n = w * h * (SIZE[a[2]] ?? 4); set(m, tex(m, a[0]), `${a[0]}|${a[1]}`, n); if (src || a[8]) upload(m, n); });
  wrap('texImage3D', (m, a) => { const n = a[3] * a[4] * a[5] * (SIZE[a[2]] ?? 4); set(m, tex(m, a[0]), `${a[0]}|${a[1]}`, n); if (a[9]) upload(m, n); });
  wrap('texStorage2D', (m, a) => { let n = 0; for (let i = 0; i < a[1]; i++) n += Math.max(1, a[3] >> i) * Math.max(1, a[4] >> i) * (SIZE[a[2]] ?? 4); set(m, tex(m, a[0]), a[0], n); });
  wrap('texStorage3D', (m, a) => set(m, tex(m, a[0]), a[0], a[3] * a[4] * a[5] * (SIZE[a[2]] ?? 4)));
  wrap('texSubImage3D', (m, a) => upload(m, a[5] * a[6] * a[7] * 16));
  wrap('generateMipmap', (m, [t]) => { const o = tex(m, t), base = m.size.get(o)?.get(`${t}|0`); if (base) set(m, o, 'mip', Math.round(base / (t === 32879 ? 7 : 3))); });
  wrap('copyTexImage2D', (m, a) => { m.copies++; m.copiedPixels += a[5] * a[6]; set(m, tex(m, a[0]), `${a[0]}|${a[1]}`, a[5] * a[6] * 4); });
  wrap('copyTexSubImage2D', (m, a) => { m.copies++; m.copiedPixels += a[6] * a[7]; });
  wrap('bufferData', (m, a) => { const n = typeof a[1] === 'number' ? a[1] : a[1]?.byteLength ?? 0; set(m, m.bound[a[0]], 'b', n); if (typeof a[1] !== 'number') upload(m, n); });
  wrap('renderbufferStorage', (m, a) => set(m, m.bound.rb, 'r', a[2] * a[3] * (SIZE[a[1]] ?? 4)));
  wrap('renderbufferStorageMultisample', (m, a) => set(m, m.bound.rb, 'r', a[1] * a[3] * a[4] * (SIZE[a[2]] ?? 4)));
  wrap('compileShader', (m) => { m.compiles++; });
  for (const n of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) wrap(n, (m) => { m.draws++; });
  const plain = (m) => ({ live: { ...m.live }, bytes: m.bytes, peak: m.peak, compiles: m.compiles, copies: m.copies, copiedPixels: m.copiedPixels, draws: m.draws, uploads: m.uploads, uploadedBytes: m.uploadedBytes });
  globalThis.PME_GL = {
    /** Zähler eines Kontexts oder aller noch lebenden Kontexte. */
    read: (gl) => (gl ? meters.has(gl) ? plain(meters.get(gl)) : null : all.filter((m) => { const c = m.gl.deref(); return c && !c.isContextLost(); }).map(plain)),
  };
})();
