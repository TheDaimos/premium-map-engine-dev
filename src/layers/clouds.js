// Stilisierte Wolken als eigener WebGL2-Layer: mehrere Scheiben mit Rauschtextur über der Karte.
// GRAFIK, KEINE MESSUNG: Höhe und Dicke sind Gestaltungsparameter, keine Wetterdaten.
// Daten: { areas: [{ center:[lon,lat], radiusKm, density 0..1 }] } – im Labor simuliert.
import { validateCloudAreas, cloudTier, cloudViewFactor, CLOUD_STYLES } from './cloud-model.js';

const VS = `#version 300 es
uniform mat4 u_matrix; uniform float u_z;
in vec2 a_pos; in vec2 a_uv; out vec2 v_uv;
void main(){ v_uv=a_uv; gl_Position=u_matrix*vec4(a_pos,u_z,1.0); }`;

const FS = `#version 300 es
precision mediump float;
uniform float u_slice, u_time, u_opacity, u_density, u_shadow, u_stretch, u_soft;
uniform vec3 u_low, u_high; in vec2 v_uv; out vec4 o;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float v=0.0,a=0.5; for(int i=0;i<OCTAVES;i++){ v+=a*n(p); p=p*2.03+17.1; a*=0.5; } return v; }
void main(){
  vec2 q=v_uv*2.0-1.0;
  float r=length(q);
  if(r>1.0) discard;
  vec2 p=q*vec2(3.2,3.2*u_stretch)+vec2(u_time*0.03, u_slice*0.55);
  float f=fbm(p+fbm(p*0.7));
  float shape=smoothstep(1.0,0.25,r+ (0.5-f)*0.55);
  float a=smoothstep(u_soft-u_density*0.22+u_slice*0.20, 0.86, f)*shape;
  if(u_shadow>0.5){ o=vec4(0.0,0.0,0.0,a*0.30*u_opacity); return; }
  vec3 c=mix(u_low,u_high,clamp(u_slice*0.8+f*0.45,0.0,1.0));
  float al=a*u_opacity;
  o=vec4(c*al,al);
}`;

export function createCloudsLayerType(maplibre) {
  return {
    slot: 'field',
    mount({ map, id, before, data, options }) {
      let areas = validateCloudAreas(data), opts = { style: 'cumulus', quality: 'auto', ...options };
      let opacity = 1, visible = true, gl, programs = {}, buffer, raf = 0, last = 0, clock = 0;
      const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
      const tier = () => cloudTier(opts.quality, { cores: navigator.hardwareConcurrency, memory: navigator.deviceMemory, width: map.getCanvas().clientWidth });

      const program = (octaves) => {
        if (programs[octaves]) return programs[octaves];
        const p = gl.createProgram();
        for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS.replace('OCTAVES', String(octaves))]]) {
          const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
          if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
          gl.attachShader(p, s); gl.deleteShader(s);
        }
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
        const u = {}; for (const k of ['matrix', 'z', 'slice', 'time', 'opacity', 'density', 'shadow', 'stretch', 'soft', 'low', 'high']) u[k] = gl.getUniformLocation(p, `u_${k}`);
        return (programs[octaves] = { p, u, pos: gl.getAttribLocation(p, 'a_pos'), uv: gl.getAttribLocation(p, 'a_uv') });
      };

      const quad = (area, offsetKm) => {
        const c = maplibre.MercatorCoordinate.fromLngLat(area.center);
        const unit = c.meterInMercatorCoordinateUnits(), r = area.radiusKm * 1000 * unit, o = offsetKm * 1000 * unit;
        const x = c.x + o, y = c.y + o;
        return { unit, verts: new Float32Array([x - r, y - r, 0, 0, x + r, y - r, 1, 0, x - r, y + r, 0, 1, x + r, y + r, 1, 1]) };
      };

      const tick = (t) => {
        raf = 0;
        if (!visible || document.hidden) return;
        if (t - last > 66) { clock += Math.min(0.1, (t - last) / 1000); last = t; map.triggerRepaint(); } // max. 15 Bilder/s
        raf = requestAnimationFrame(tick);
      };
      const run = () => { if (!raf && visible && opts.animate && !reduced && !document.hidden) raf = requestAnimationFrame(tick); };
      const stop = () => { cancelAnimationFrame(raf); raf = 0; };
      const onVisibility = () => (document.hidden ? stop() : run());
      document.addEventListener('visibilitychange', onVisibility);

      const custom = {
        id, type: 'custom', renderingMode: '3d',
        onAdd(_map, context) { gl = context; buffer = gl.createBuffer(); },
        render(_gl, args) {
          if (!visible || opacity <= 0 || typeof WebGL2RenderingContext === 'undefined' || !(gl instanceof WebGL2RenderingContext)) return;
          const t = tier(), style = CLOUD_STYLES[opts.style] ?? CLOUD_STYLES.cumulus;
          const { p, u, pos, uv } = program(t.octaves);
          gl.useProgram(p);
          gl.bindVertexArray(null);
          gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
          gl.enableVertexAttribArray(pos); gl.enableVertexAttribArray(uv);
          gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 16, 0); gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 16, 8);
          gl.uniformMatrix4fv(u.matrix, false, args.defaultProjectionData.mainMatrix);
          gl.uniform1f(u.time, clock); gl.uniform1f(u.stretch, style.stretch); gl.uniform1f(u.soft, style.soft);
          gl.uniform3fv(u.low, style.low); gl.uniform3fv(u.high, style.high);
          gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          gl.disable(gl.DEPTH_TEST);
          // Senkrecht von oben würden Wolken Niederschlag und Gefahren verdecken.
          const view = cloudViewFactor(map.getPitch());
          const draw = (area, slice, altitudeM, shadow) => {
            const q = quad(area, shadow ? area.radiusKm * 0.08 : 0);
            gl.bufferData(gl.ARRAY_BUFFER, q.verts, gl.DYNAMIC_DRAW);
            gl.uniform1f(u.z, altitudeM * q.unit); gl.uniform1f(u.slice, slice); gl.uniform1f(u.density, area.density);
            gl.uniform1f(u.shadow, shadow ? 1 : 0); gl.uniform1f(u.opacity, view * opacity * (shadow ? 1 : style.alpha * Math.min(1, 4 / t.slices + 0.15)));
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          };
          if (t.shadow) for (const a of areas) draw(a, 0, 0, true);
          for (let i = 0; i < t.slices; i++) {
            const s = t.slices === 1 ? 0 : i / (t.slices - 1);
            for (const a of areas) draw(a, s, style.baseM + s * style.thicknessM, false);
          }
          gl.disableVertexAttribArray(pos); gl.disableVertexAttribArray(uv);
        },
        onRemove() { for (const x of Object.values(programs)) gl.deleteProgram(x.p); programs = {}; gl.deleteBuffer(buffer); },
      };
      map.addLayer(custom, before);
      run();
      return {
        layerIds: [id], selectable: [],
        setVisible(v) { visible = v; v ? run() : stop(); map.triggerRepaint(); },
        setOpacity(k) { opacity = k; map.triggerRepaint(); },
        update(next, o) { areas = validateCloudAreas(next); opts = { ...opts, ...o }; stop(); run(); map.triggerRepaint(); },
        detach() { stop(); document.removeEventListener('visibilitychange', onVisibility); },
        remove() { stop(); document.removeEventListener('visibilitychange', onVisibility); if (map.getLayer(id)) map.removeLayer(id); },
      };
    },
  };
}
