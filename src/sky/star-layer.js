// Zeichnet den Sternenhimmel in die Horizontebene: hinter Wolken, Gelände und Wetterdaten.
import { attributes, localMatrix } from '../fx/gl.js';

const STAR_VS = `#version 300 es
precision highp float; uniform mat4 u_m; uniform float u_limit, u_t, u_dpr; uniform vec4 u_moon; in vec4 a_star; in vec4 a_look; out vec3 v_c; out float v_big;
float hash(vec2 p){ p=fract(p*vec2(0.1031,0.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec4 p=u_m*vec4(a_star.xyz,0.0); float mag=a_star.w, h=abs(a_look.w), calm=step(0.0,a_look.w), seed=hash(a_star.xy*917.0)*40.0;
  float seen=smoothstep(0.0,1.6,u_limit-mag), air=exp(-h/2.4);                           // air: viel Luft nahe dem Horizont
  float d=acos(clamp(dot(a_star.xyz,u_moon.xyz),-1.0,1.0)); if(u_moon.w>0.0) seen*=smoothstep(0.024,0.11,d);
  vec3 q=calm*vec3(sin(u_t*5.1+seed)+sin(u_t*8.3+seed*2.3),sin(u_t*5.7+seed*1.7)+sin(u_t*8.9+seed*0.7),sin(u_t*6.3+seed*3.1)+sin(u_t*9.7+seed*1.1))*0.5;
  float all_=(q.x+q.y+q.z)/3.0, slow=noise(a_star.xy*9.0+vec2(u_t*0.045,-u_t*0.028));     // Funkeln und ziehender Dunst
  float glow=(1.0-0.62*air)*(0.66+0.46*slow)*(1.0+(0.20+0.55*air)*all_);
  float power=clamp(pow(10.0,-0.16*(mag-1.2)),0.26,1.6);
  v_c=max(vec3(0.0),a_look.rgb*(1.0+(q-all_)*(0.10+0.45*air)*step(mag,2.6))*power*glow*seen);
  v_big=smoothstep(2.4,-0.6,mag);
  gl_PointSize=u_dpr*(mix(3.0,6.4,smoothstep(5.8,2.0,mag))+v_big*14.0);
  gl_Position=p.w>0.0&&seen>0.0?vec4(p.xy,0.0,p.w):vec4(2.0,2.0,2.0,1.0);
}`;
const STAR_FS = `#version 300 es
precision mediump float; in vec3 v_c; in float v_big; out vec4 o;
void main(){ vec2 q=gl_PointCoord*2.0-1.0; float r=length(q); if(r>1.0) discard; float k=mix(3.6,26.0,v_big);
  float core=exp(-r*r*k), halo=exp(-r*4.6)*0.24*v_big, ray=(exp(-abs(q.x)*34.0)+exp(-abs(q.y)*34.0))*exp(-r*4.2)*0.34*v_big;
  vec3 c=v_c*(core+(halo+ray)*(1.0-r))+vec3(core*core*0.35)*v_c; o=vec4(c,0.0); }`;
const LINE_VS = `#version 300 es
precision highp float; uniform mat4 u_m; uniform vec2 u_view; uniform float u_dpr; in vec3 a_a; in vec3 a_b; in vec2 a_c; out float v_s; out vec3 v_h;
void main(){ vec4 A=u_m*vec4(a_a,0.0), B=u_m*vec4(a_b,0.0); if(A.w<=0.0||B.w<=0.0){ gl_Position=vec4(2.0,2.0,2.0,1.0); return; }
  vec2 a=A.xy/A.w*u_view*0.5, b=B.xy/B.w*u_view*0.5, d=b-a; float n=max(1e-3,length(d)); d/=n; float gap=min(n*0.3,5.0*u_dpr);
  vec2 p=mix(a+d*gap,b-d*gap,a_c.x)+vec2(-d.y,d.x)*a_c.y*1.4*u_dpr; v_s=a_c.y*1.4; v_h=mix(a_a,a_b,a_c.x); gl_Position=vec4(p/(u_view*0.5),0.0,1.0); }`;
const LINE_FS = `#version 300 es
precision highp float; uniform float u_i; uniform vec4 u_moon; in float v_s; in vec3 v_h; out vec4 o; void main(){ float k=exp(-v_s*v_s*3.2)*u_i*smoothstep(0.004,0.045,v_h.z); if(u_moon.w>0.0) k*=smoothstep(0.022,0.045,distance(normalize(v_h),u_moon.xyz)); o=vec4(vec3(0.46,0.62,0.95)*k,0.0); }`;
const NAME_VS = `#version 300 es
precision highp float; uniform mat4 u_m; uniform vec4 u_moon; uniform vec2 u_view; in vec3 a_at; in vec4 a_box; in vec2 a_c; out vec2 v_uv;
void main(){ vec4 p=u_m*vec4(a_at,0.0); v_uv=a_box.xy+a_c*a_box.zw; vec2 size=a_box.zw*vec2(1024.0); gl_Position=p.w>0.0&&(u_moon.w==0.0||distance(a_at,u_moon.xyz)>0.045)?vec4((floor(p.xy/p.w*u_view*0.5)+(a_c*vec2(1.0,-1.0)-vec2(0.5,0.0))*size)/(u_view*0.5),0.0,1.0):vec4(2.0,2.0,2.0,1.0); }`;
const NAME_FS = `#version 300 es
precision mediump float; uniform sampler2D u_text; uniform float u_i; in vec2 v_uv; out vec4 o; void main(){ float a=texture(u_text,v_uv).a*u_i; o=vec4(vec3(0.66,0.77,0.98)*a,0.0); }`;

const METEOR_VS = `#version 300 es
precision highp float; uniform mat4 u_m; uniform vec3 u_a, u_b; uniform vec2 u_view; uniform float u_w; out vec2 v_q;
void main(){ vec2 c=vec2(float(gl_VertexID&1),float(gl_VertexID>>1)*2.0-1.0); vec4 A=u_m*vec4(u_a,0.0), B=u_m*vec4(u_b,0.0); if(A.w<=0.0||B.w<=0.0){ gl_Position=vec4(2.0,2.0,2.0,1.0); return; }
  vec2 a=A.xy/A.w*u_view*0.5, b=B.xy/B.w*u_view*0.5, d=normalize(a-b+vec2(1e-4,0.0)); vec2 p=mix(b,a+d*u_w,c.x)+vec2(-d.y,d.x)*c.y*u_w; v_q=c; gl_Position=vec4(p/(u_view*0.5),0.0,1.0); }`;
const METEOR_FS = `#version 300 es
precision highp float; uniform float u_i, u_glow, u_heat, u_train; in vec2 v_q; out vec4 o;
void main(){
  float t=v_q.x, y=v_q.y;
  if(u_train>0.0){ float k=exp(-y*y*30.0)*smoothstep(0.0,0.35,t)*(0.55+0.45*t); o=vec4(mix(vec3(1.0,0.72,0.42),vec3(0.48,0.92,0.80),u_heat)*k*u_train,0.0); return; }    // nachleuchtende Spur
  float end=1.0-smoothstep(0.965,1.0,t), thin=mix(0.05,1.0,pow(t,2.2));    // Schweif läuft spitz aus
  float core=exp(-y*y/(0.022*thin+0.0009))*(0.06+0.94*pow(t,1.7)), halo=exp(-y*y*6.0)*pow(t,7.0)*mix(0.14,0.42,u_glow);
  vec3 far_=mix(vec3(1.0,0.62,0.34),vec3(0.46,0.72,1.0),u_heat), near_=mix(vec3(1.0,0.90,0.74),vec3(0.94,1.0,1.0),u_heat), rim=mix(vec3(1.0,0.66,0.36),vec3(0.40,1.0,0.72),u_heat);
  o=vec4((mix(far_,near_,t*t)*core+rim*halo)*end*u_i,0.0);
}`;

export function drawMeteor(gl, res, { matrix, at, size, meteor, canvas, dpr }) {
  const { p, u } = (res.meteor ??= res.pool.program(METEOR_VS, METEOR_FS));
  gl.useProgram(p); gl.bindVertexArray(null); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
  gl.uniformMatrix4fv(u.u_m, false, Float32Array.from(localMatrix(matrix, at.x, at.y, size))); gl.uniform3fv(u.u_a, meteor.head); gl.uniform2f(u.u_view, canvas.width, canvas.height);
  gl.uniform1f(u.u_glow, meteor.glow); gl.uniform1f(u.u_heat, meteor.heat);
  const stroke = (from, width, power, train) => { gl.uniform3fv(u.u_b, from); gl.uniform1f(u.u_w, width * dpr); gl.uniform1f(u.u_i, power); gl.uniform1f(u.u_train, train); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
  if (meteor.train > 0.004) stroke(meteor.start, meteor.width * 0.7, 0, meteor.train);
  if (meteor.power > 0.004) stroke(meteor.tail, meteor.width, meteor.power, 0);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
}

export function buildStars(gl, pool) {
  const star = pool.program(STAR_VS, STAR_FS), line = pool.program(LINE_VS, LINE_FS), name = pool.program(NAME_VS, NAME_FS), set = () => ({ buffer: pool.buffer(), vao: pool.vertexArray(), count: 0 }), S = set(), L = set(), N = set(), text = pool.texture();
  attributes(gl, star.p, S.vao, S.buffer, [['a_star', 4], ['a_look', 4]]);
  attributes(gl, line.p, L.vao, L.buffer, [['a_a', 3], ['a_b', 3], ['a_c', 2]]);
  attributes(gl, name.p, N.vao, N.buffer, [['a_at', 3], ['a_box', 4], ['a_c', 2]]);
  return { pool, meteor: null, star, line, name, S, L, N, text, field: null };
}

function upload(gl, res, field, dpr) {
  const put = (t, data, size) => { gl.bindBuffer(gl.ARRAY_BUFFER, t.buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); t.count = data.length / size; };
  put(res.S, field.stars, 8);
  const quad = [[0, -1], [0, 1], [1, -1], [1, -1], [0, 1], [1, 1]], lines = [], names = [], l = field.lines;
  for (let i = 0; i < l.length; i += 6) for (const c of quad) lines.push(l[i], l[i + 1], l[i + 2], l[i + 3], l[i + 4], l[i + 5], ...c);
  put(res.L, new Float32Array(lines), 8);
  const k = Math.min(2.5, dpr), canvas = document.createElement('canvas'), g = canvas.getContext('2d'), high = Math.ceil(17 * k); canvas.width = canvas.height = 1024;
  g.font = `500 ${11 * k}px Inter, system-ui, sans-serif`; g.fillStyle = '#fff'; g.textBaseline = 'middle'; if ('letterSpacing' in g) g.letterSpacing = `${0.6 * k}px`;
  let x = 0, y = 0;
  for (const n of field.names) {
    const w = Math.ceil(g.measureText(n.name).width + 6 * k); if (x + w > 1024) { x = 0; y += high; } if (y + high > 1024) break;
    g.fillText(n.name, x + 3 * k, y + high / 2);
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) names.push(...n.dir, x / 1024, y / 1024, w / 1024, high / 1024, a, b);
    x += w;
  }
  put(res.N, new Float32Array(names), 9);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, res.text); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
  for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
  res.field = field;
}

/** limit: schwächste sichtbare Größe; time in Sekunden, bei angehaltener Darstellung 0. */
export function drawStars(gl, res, { matrix, at, size, field, figures, limit, time, moon, canvas, dpr }) {
  if (res.field !== field) upload(gl, res, field, dpr);
  const m = Float32Array.from(localMatrix(matrix, at.x, at.y, size)), view = [canvas.width, canvas.height];
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
  if (figures) {
    const i = Math.min(1, Math.max(0, (limit - 1) / 2.5));
    gl.useProgram(res.line.p); gl.bindVertexArray(res.L.vao); gl.uniformMatrix4fv(res.line.u.u_m, false, m); gl.uniform2fv(res.line.u.u_view, view); gl.uniform1f(res.line.u.u_dpr, dpr); gl.uniform1f(res.line.u.u_i, i * 0.42); gl.uniform4fv(res.line.u.u_moon, moon ? [...moon.dir, 1] : [0, 0, 1, 0]);
    gl.drawArrays(gl.TRIANGLES, 0, res.L.count);
    gl.useProgram(res.name.p); gl.bindVertexArray(res.N.vao); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, res.text); gl.uniform1i(res.name.u.u_text, 0); gl.uniformMatrix4fv(res.name.u.u_m, false, m); gl.uniform2fv(res.name.u.u_view, view); gl.uniform1f(res.name.u.u_i, i * 0.62); gl.uniform4fv(res.name.u.u_moon, moon ? [...moon.dir, 1] : [0, 0, 1, 0]); // kein Name auf der Mondscheibe
    gl.drawArrays(gl.TRIANGLES, 0, res.N.count);
  }
  const u = res.star.u; gl.useProgram(res.star.p); gl.bindVertexArray(res.S.vao);
  gl.uniformMatrix4fv(u.u_m, false, m); gl.uniform1f(u.u_limit, limit); gl.uniform1f(u.u_t, time); gl.uniform1f(u.u_dpr, dpr); gl.uniform4fv(u.u_moon, moon ? [...moon.dir, 1] : [0, 0, 1, 0]);
  gl.drawArrays(gl.POINTS, 0, res.S.count);
  gl.bindVertexArray(null); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
}
