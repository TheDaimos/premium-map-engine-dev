// Einzelblitze als ein gebündelter Zeichenaufruf (keine HTML-Marker), auch bei vielen Tausend Treffern.
// Formen der Vorlage: filigranes X (Einzelblitz-Ansicht), „+“ und vierzackiger Stern für Gefahr (Cluster-Ansicht).
import { flatState, localMatrix, mercator } from '../fx/gl.js';
import { STRIKE_COLORS } from './cluster-profiles.js';
import { rgb } from './cluster-renderer.js';

export const SHAPES = Object.freeze({ cross: 0, plus: 1, star: 2 });
const STRIDE = 12;
const VS = `#version 300 es
uniform mat4 u_matrix; uniform vec2 u_viewport;
in vec3 a_pos; in vec4 a_color; in vec4 a_form; in float a_extreme; // Form: Radius, Strich, Leuchten, Gestalt
out vec2 v_p; flat out vec4 v_c, v_f; flat out float v_x;
void main(){
  vec2 q=vec2(float(gl_VertexID&1), float(gl_VertexID>>1))*2.0-1.0;
  float half_=a_form.w<0.5?a_form.x*(a_extreme>0.5?1.92:1.0)*1.5+(a_extreme>0.5?8.0:a_form.z*1.6+1.5):17.0;
  v_p=q*half_; v_c=a_color; v_f=a_form; v_x=a_extreme;
  vec4 P=u_matrix*vec4(a_pos,1.0); P.xy+=q*half_/(u_viewport*0.5)*P.w; gl_Position=P;
}`;
const FS = `#version 300 es
precision highp float; uniform float u_opacity, u_dpr, u_light; uniform vec3 u_purple, u_halo;
in vec2 v_p; flat in vec4 v_c, v_f; flat in float v_x; out vec4 o;
vec4 over(vec4 a, vec4 b){ return a+b*(1.0-a.a); }
vec4 pm(vec3 c, float a){ return vec4(c*a,a); }
float cross_(vec2 p, float r){ p=abs(p); float t=clamp((p.x+p.y)*0.5,0.0,r); return distance(p,vec2(t)); }
float plus_(vec2 p, float r){ p=abs(p); return min(distance(p,vec2(min(p.x,r),0.0)),distance(p,vec2(0.0,min(p.y,r)))); }
float line(float d, float w){ return clamp((w*0.5-d)*u_dpr+0.5,0.0,1.0)*min(1.0,w*u_dpr); }
float blur(float d, float b){ return exp(-d*d*2.0/(b*b)); }
void main(){
  vec3 c=mix(v_c.rgb,v_c.rgb*0.74,u_light); float a=v_c.a, r=v_f.x, w=v_f.y*mix(1.0,1.5,u_light); vec4 col=vec4(0.0);
  if(v_f.w<0.5){
    if(v_x>0.5){
      float d=cross_(v_p,r*1.92);
      col=over(pm(u_halo,0.24*(0.55*blur(d,7.4)+line(d,max(0.62,w*1.12)))), col);
      col=over(pm(u_purple,0.90*max(line(d,max(0.66,w*1.36)),0.45*blur(d,2.8))), col);
      r*=0.70; a=min(0.68,a); w=max(0.40,w*0.82);
    }
    float d=cross_(v_p,r);
    if(v_f.z>=0.8) col=over(pm(c,min(0.34,v_c.a*0.30)*blur(d,v_f.z+1.0)), col);
    col=over(pm(c,a*line(d,w)), col);
  } else if(v_f.w<1.5){
    float d=plus_(v_p,r), s=length(v_p);
    col=over(pm(vec3(0.03,0.05,0.09),0.45*clamp((w*0.5+0.7-d)*u_dpr+0.5,0.0,1.0)), col);
    col=over(pm(c,0.50*blur(max(0.0,d-w*0.5),3.6)+0.16*blur(s,11.0)), col);
    col=over(pm(c,line(d,w)), col);
  } else {
    vec2 q=abs(v_p)/r; float f=pow(q.x+1e-4,0.58)+pow(q.y+1e-4,0.58), s=length(v_p);
    float cover=1.0-smoothstep(1.0-0.20/u_dpr,1.0+0.20/u_dpr,f);
    col=over(pm(vec3(0.05,0.0,0.02),0.55*(1.0-smoothstep(1.10,1.32,f))), col);
    col=over(pm(c,0.62*blur(s,9.0)+0.24*blur(s,16.0)), col);
    col=over(pm(mix(c,vec3(1.0,0.93,0.92),mix(0.38,0.10,u_light)*exp(-s*s/5.0)),cover), col);
  }
  o=col*u_opacity;
}`;

export function createStrikeRenderer(gl, pool) {
  const { p, u } = pool.program(VS, FS), vao = pool.vertexArray(), buffer = pool.buffer();
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  for (const [name, size, offset] of [['a_pos', 3, 0], ['a_color', 4, 12], ['a_form', 4, 28], ['a_extreme', 1, 44]]) {
    const loc = gl.getAttribLocation(p, name);
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, STRIDE * 4, offset); gl.vertexAttribDivisor(loc, 1);
  }
  gl.bindVertexArray(null);
  let origin = { x: 0, y: 0 }, count = 0;
  const cache = new Map(), color = (hex) => { if (!cache.has(hex)) cache.set(hex, rgb(hex)); return cache.get(hex); };
  return {
    /** Ältere zuerst, Gefahr zuletzt: aktuelle Gefahr liegt immer oben. */
    upload(items, at, ground = () => 0) {
      origin = at; count = items.length;
      const data = new Float32Array(count * STRIDE);
      const rank = (i) => (i.danger ? 2 : 0) + (i.extreme ? 1 : 0);
      [...items].sort((a, b) => rank(a) - rank(b) || b.age - a.age).forEach((i, n) => {
        const m = mercator([i.lon, i.lat]), c = color(i.color);
        data.set([m.x - at.x, m.y - at.y, ground([i.lon, i.lat]), c[0], c[1], c[2], i.opacity ?? 1, i.radius, i.weight, i.glow ?? 0, i.shape, i.extreme ? 1 : 0], n * STRIDE);
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    },
    draw(matrix, copies, { width, height, dpr, light, opacity }) {
      if (!count) return;
      flatState(gl);
      gl.useProgram(p); gl.bindVertexArray(vao);
      gl.uniform2f(u.u_viewport, width / dpr, height / dpr); gl.uniform1f(u.u_opacity, opacity); gl.uniform1f(u.u_dpr, dpr); gl.uniform1f(u.u_light, light ? 1 : 0);
      gl.uniform3fv(u.u_purple, rgb(STRIKE_COLORS.extreme)); gl.uniform3fv(u.u_halo, rgb(STRIKE_COLORS.extremeHalo));
      for (const k of copies) {
        gl.uniformMatrix4fv(u.u_matrix, false, Float32Array.from(localMatrix(matrix, origin.x + k, origin.y, 1)));
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      }
      gl.bindVertexArray(null);
    },
    get count() { return count; },
  };
}

/** Darstellungsdaten der Einzelblitze in der Cluster-Ansicht („+“ bzw. Stern bei aktueller Gefahr). */
export const glyphOf = (i) => (i.status === 'danger'
  ? { ...i, danger: true, shape: SHAPES.star, radius: 9, weight: 1, glow: 1 }
  : { ...i, danger: false, shape: SHAPES.plus, radius: 3.7, weight: 1.45, glow: 1 });
