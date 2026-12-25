// Premium-Cluster als Shader: Aufbau und Maße der GewitterRadar-Bubbles (Kern, Ring, Aura, Lichtpartikel),
// je Bildschirmpixel gerechnet und daher bei jeder Pixeldichte scharf. Alle Cluster in einem Zeichenaufruf.
import { flatState, localMatrix, mercator } from '../fx/gl.js';
import { CLUSTER_COLORS } from './cluster-profiles.js';

export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const GLYPH = 96, FONT = 72;

const VS = `#version 300 es
uniform mat4 u_matrix; uniform vec2 u_viewport; uniform float u_lift;
in vec3 a_pos; in vec4 a_data; // Größe, Zustand, Auswahl, Anzahl
out vec2 v_p; flat out vec4 v_s;
void main(){
  vec2 q=vec2(float(gl_VertexID&1), float(gl_VertexID>>1))*2.0-1.0;
  float half_=a_data.x*0.5+34.0;
  v_p=q*half_*vec2(1.0,-1.0); v_s=a_data;
  vec4 P=u_matrix*vec4(a_pos,1.0);
  P.xy+=(q*half_+vec2(0.0,u_lift>0.0?u_lift+a_data.x*0.5:0.0))/(u_viewport*0.5)*P.w; gl_Position=P;
}`;
// Führungslinie: verbindet eine angehobene Bubble mit ihrem unveränderten Ort am Boden.
const PIN_VS = `#version 300 es
uniform mat4 u_matrix; uniform vec2 u_viewport; uniform float u_lift; in vec3 a_pos; in vec4 a_data; out vec2 v_p; flat out vec2 v_s;
void main(){ vec2 q=vec2(float(gl_VertexID&1)*2.0-1.0,float(gl_VertexID>>1)); vec2 at=vec2(q.x*13.0,mix(-8.0,u_lift,q.y)); v_p=at; v_s=vec2(a_data.y,u_lift); vec4 P=u_matrix*vec4(a_pos,1.0); P.xy+=at/(u_viewport*0.5)*P.w; gl_Position=P; }`;
const PIN_FS = `#version 300 es
precision highp float; uniform vec3 u_colors[3]; uniform float u_opacity, u_dpr; in vec2 v_p; flat in vec2 v_s; out vec4 o;
void main(){ vec3 c=u_colors[int(v_s.x+0.5)]; float g=length(v_p*vec2(1.0,2.1)), foot=exp(-g*g/34.0)*0.75+clamp((2.6-g)*u_dpr+0.5,0.0,1.0);
  float stem=step(0.0,v_p.y)*(clamp((0.85-abs(v_p.x))*u_dpr+0.5,0.0,1.0)+exp(-v_p.x*v_p.x/5.0)*0.28); float a=clamp(max(foot,stem*mix(0.65,1.0,v_p.y/v_s.y)),0.0,1.0); o=vec4(mix(c,vec3(1.0),0.25*step(0.8,a))*a,a)*u_opacity; }`;
/** Anhebung in Bildpunkten: in der Draufsicht 0 (Classic unverändert), ab 25° Neigung wachsend. */
export const pinLift = (pitch) => 34 * Math.min(1, Math.max(0, (pitch - 25) / 25));
const FS = `#version 300 es
precision highp float;
uniform vec3 u_colors[3]; uniform float u_light, u_opacity, u_dpr, u_advance; uniform sampler2D u_atlas;
in vec2 v_p; flat in vec4 v_s; out vec4 o;
vec4 over(vec4 a, vec4 b){ return a+b*(1.0-a.a); }                       // a über b, vormultipliziert
vec4 pm(vec3 c, float a){ return vec4(c*a,a); }
float gauss(float d, float blur){ return 1.0/(1.0+exp(1.7*d/(blur*0.5))); } // Kante eines Weichschattens
float dotAt(vec2 at, float r, float box){ float d=distance(v_p,(at-0.5)*box); return clamp((r+0.35-d)*u_dpr*0.8+0.3,0.0,1.0)+0.55*exp(-d*d/5.0); }
// Anzahl mittig in der Bubble; die Zahl gehört zum selben Zeichenaufruf und wird mit ihrer Bubble verdeckt.
vec4 label(float S, float count){
  float n=floor(log(max(count,1.0)+0.5)/log(10.0))+1.0;
  float px=(11.0+clamp((S-30.0)/28.0,0.0,1.0)*2.6)*(n>4.0?0.88:1.0), step_=px*u_advance, em=px*${(GLYPH / FONT).toFixed(4)};
  vec4 sum=vec4(0.0); vec2 dx=dFdx(v_p)/em*vec2(0.1,1.0), dy=dFdy(v_p)/em*vec2(0.1,1.0);
  for(int i=0;i<6;i++){
    if(float(i)>=n) break;
    float digit=mod(floor(count/pow(10.0,n-1.0-float(i))+0.0001),10.0);
    vec2 q=vec2(v_p.x-(float(i)-(n-1.0)*0.5)*step_, v_p.y)/em+0.5;
    if(q.x<=0.0||q.x>=1.0||q.y<=0.0||q.y>=1.0) continue;
    sum=over(textureGrad(u_atlas,vec2((digit+q.x)/10.0,q.y),dx*0.75,dy*0.75), sum);
  }
  return sum;
}
void main(){
  float S=v_s.x, R=S*0.5; int state=int(v_s.y+0.5); vec3 c=u_colors[state], w=vec3(1.0);
  float r=length(v_p), aa=0.75/u_dpr, inside=1.0-smoothstep(R-aa,R+aa,r);
  vec4 col=vec4(0.0);
  // Kontaktschatten: hebt die Bubble auf hellen Karten vom Untergrund ab
  col=over(col, pm(vec3(0.02,0.04,0.08), u_light*0.42*gauss(distance(v_p,vec2(0.0,2.0))-R,9.0)));
  // Außenleuchten wie box-shadow der Vorlage
  vec2 g=state==0?vec2(12.0,25.0):state==2?vec2(12.0,28.0):vec2(10.0,24.0), ga=state==0?vec2(0.52,0.18):state==2?vec2(0.55,0.20):vec2(0.42,0.16);
  vec3 glow=mix(c, c*0.80, u_light);
  float shine=1.0-(1.0-ga.x*gauss(r-R,g.x))*(1.0-ga.y*gauss(r-R,g.y));
  col=over(pm(glow, shine*(1.0-inside)*(1.0+0.25*u_light)), col);
  // Kern: dunkles Glas mit Farbschimmer oben links
  float k=distance(v_p,vec2(-0.14,-0.20)*S)/(0.9487*S);
  vec4 A=pm((36.0*c+7.0*w)/43.0,0.43), B=pm(vec3(10.0,13.0,18.0)/255.0,0.88), C=pm(vec3(6.0,8.0,12.0)/255.0,0.96);
  vec4 core=k<0.58?mix(A,B,k/0.58):mix(B,C,(k-0.58)/0.42);
  core=over(core, pm(mix(vec3(0.045,0.055,0.08),c*0.30,0.35), 0.86+0.10*u_light));      // ruhiger Untergrund für die Zahl
  col=over(core*inside, col*(1.0-inside*0.0));
  // Farbaura über dem Kern, nach außen verlaufend
  float t=r/(1.4142*(R+12.0));
  float aura=t<0.28?0.23:t<0.46?mix(0.23,0.10,(t-0.28)/0.18):t<0.72?mix(0.10,0.0,(t-0.46)/0.26):0.0;
  aura*=(state==2?0.96:state==0?0.90:0.78)*(1.0-smoothstep(R+7.0,R+13.0,r));
  col=over(pm(glow,aura*mix(1.0,0.75,u_light)), col);
  // Räumliche Tiefe: Lichtkante oben links, Schattenkante unten rechts
  float edge=smoothstep(R-7.0,R-1.0,r)*inside, dir=dot(normalize(v_p+vec2(1e-4)),normalize(vec2(-0.62,-0.78)));
  col=over(pm(mix(c,w,0.55), edge*pow(max(dir,0.0),3.0)*0.34), col);
  col=over(pm(vec3(0.0), edge*pow(max(-dir,0.0),2.0)*0.28), col);
  // Filigraner Ring
  float ring=clamp((0.62-abs(r-(R-0.6)))*u_dpr+0.5,0.0,1.0);
  col=over(pm(mix(mix(c,w,0.26), mix(c,w,0.55), max(dir,0.0)*0.7), ring), col);
  // Lichtpartikel an den Plätzen der Vorlage
  float box=S+16.0, dots=max(max(max(dotAt(vec2(0.15,0.33),1.2,box),dotAt(vec2(0.82,0.24),1.0,box)),max(dotAt(vec2(0.93,0.65),1.1,box),dotAt(vec2(0.31,0.91),1.0,box))),dotAt(vec2(0.07,0.75),0.9,box));
  col=over(pm(mix(mix(c,w,0.12),c*0.62,u_light), min(1.0,dots)*0.80), col);
  // Auswahl: zweiter Ring mit vier Marken
  if(v_s.z>0.5){
    float sel=clamp((0.8-abs(r-(R+7.0)))*u_dpr+0.5,0.0,1.0), a=atan(v_p.y,v_p.x);
    float marks=step(0.93,abs(cos(2.0*a)))*clamp((2.4-abs(r-(R+7.0)))*u_dpr+0.5,0.0,1.0);
    col=over(pm(mix(vec3(1.0,0.96,0.82),vec3(0.10,0.13,0.20),u_light), max(sel*0.85,marks)), col);
  }
  o=over(label(S,v_s.w),col)*u_opacity;
}`;
/** Ziffern mit dunklem Saum; 72-px-Vorlage für höchstens 14 px Schrift (über 5-fach). */
function digitAtlas() {
  const c = document.createElement('canvas');
  c.width = GLYPH * 10; c.height = GLYPH;
  const g = c.getContext('2d');
  g.font = `800 ${FONT}px Roboto, system-ui, "Segoe UI", sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
  for (let i = 0; i < 10; i++) {
    const x = GLYPH * (i + 0.5), y = GLYPH / 2 + FONT * 0.36;
    g.lineWidth = FONT * 0.2; g.strokeStyle = 'rgba(5,8,13,0.55)'; g.strokeText(String(i), x, y);
    g.fillStyle = '#ffffff'; g.fillText(String(i), x, y);
  }
  const advance = Math.max(...Array.from({ length: 10 }, (_, i) => g.measureText(String(i)).width)) / FONT;
  return { canvas: c, advance };
}

export function createClusterRenderer(gl, pool) {
  const { p, u } = pool.program(VS, FS), pin = pool.program(PIN_VS, PIN_FS), pinVao = pool.vertexArray(), vao = pool.vertexArray(), buffer = pool.buffer(), atlas = pool.texture(), digits = digitAtlas();
  for (const [program, array] of [[p, vao], [pin.p, pinVao]]) for (const [name, size, offset] of [['a_pos', 3, 0], ['a_data', 4, 12]]) {
    gl.bindVertexArray(array); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const loc = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 28, offset); gl.vertexAttribDivisor(loc, 1);
  }
  gl.bindVertexArray(null);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, atlas);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, digits.canvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const colors = new Float32Array([CLUSTER_COLORS.active, CLUSTER_COLORS.older, CLUSTER_COLORS.extreme].flatMap(rgb));
  let origin = { x: 0, y: 0 }, count = 0;

  return {
    /** Südlichere Cluster liegen vorn, der ausgewählte ganz oben – wie im Original. */
    upload(clusters, selectedId, at, ground = () => 0) {
      origin = at; count = clusters.length;
      const sorted = [...clusters].sort((a, b) => (a.id === selectedId) - (b.id === selectedId) || b.lat - a.lat), data = new Float32Array(count * 7);
      sorted.forEach((c, i) => {
        const m = mercator([c.lon, c.lat]);
        data.set([m.x - at.x, m.y - at.y, ground([c.lon, c.lat]), Math.round(c.size), c.state === 'active' ? 0 : c.state === 'extreme' ? 2 : 1, c.id === selectedId ? 1 : 0, c.count], i * 7);
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    },
    draw(matrix, copies, { width, height, dpr, light, opacity, lift = 0 }) {
      if (!count) return;
      flatState(gl);
      if (lift > 0) {
        gl.useProgram(pin.p); gl.bindVertexArray(pinVao);
        gl.uniform2f(pin.u.u_viewport, width / dpr, height / dpr); gl.uniform1f(pin.u.u_lift, lift); gl.uniform1f(pin.u.u_opacity, opacity); gl.uniform1f(pin.u.u_dpr, dpr); gl.uniform3fv(pin.u['u_colors[0]'], colors);
        for (const k of copies) { gl.uniformMatrix4fv(pin.u.u_matrix, false, Float32Array.from(localMatrix(matrix, origin.x + k, origin.y, 1))); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count); }
      }
      gl.useProgram(p); gl.bindVertexArray(vao);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, atlas); gl.uniform1i(u.u_atlas, 0);
      gl.uniform1f(u.u_lift, lift); gl.uniform2f(u.u_viewport, width / dpr, height / dpr); gl.uniform1f(u.u_opacity, opacity); gl.uniform1f(u.u_advance, digits.advance);
      gl.uniform3fv(u['u_colors[0]'], colors); gl.uniform1f(u.u_light, light ? 1 : 0); gl.uniform1f(u.u_dpr, dpr);
      for (const k of copies) {
        gl.uniformMatrix4fv(u.u_matrix, false, Float32Array.from(localMatrix(matrix, origin.x + k, origin.y, 1)));
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      }
      gl.bindVertexArray(null);
    },
    get count() { return count; },
  };
}
