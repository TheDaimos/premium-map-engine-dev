// Ruhiges Bild bei bewegter Kamera: Das zuletzt gezeigte Bild wird lagerichtig in die neue Ansicht übernommen und mit dem neuen verrechnet.
// Ohne das stünde bei jedem Kameraschritt ein einzelnes, verrauschtes Rohbild auf dem Schirm.
import { invert } from './gl.js';

/**
 * Zeilen für „Bildpunkt + Tiefe jetzt → Bildpunkt vorher“. Beide Matrizen bilden dieselben Weltkoordinaten ab.
 * Tiefe ist w geteilt durch `unit`; das Ergebnis ist (x, y, w) des alten Bildes zu (ndc.x, ndc.y, 1, 1/Tiefe).
 */
export function reprojection(now, before, unit = 1) {
  const inverse = invert(now);
  if (!inverse) return null;
  // Bei einer Perspektive ist die Clip-Tiefe linear in w: z = a·w + b.
  const n = now[3] ** 2 + now[7] ** 2 + now[11] ** 2;
  if (!(n > 0)) return null;
  const a = (now[2] * now[3] + now[6] * now[7] + now[10] * now[11]) / n, b = now[14] - a * now[15], out = [];
  for (const r of [0, 1, 3]) {
    const d = [0, 1, 2, 3].map((c) => before[r] * inverse[c * 4] + before[4 + r] * inverse[c * 4 + 1] + before[8 + r] * inverse[c * 4 + 2] + before[12 + r] * inverse[c * 4 + 3]);
    out.push([d[0], d[1], d[2] * a + d[3], (d[2] * b) / unit]);
  }
  return out;
}

/** Gehört die neue Ansicht noch zur selben Bewegung? Große Sprünge beginnen mit einem neuen Bild statt mit einem falschen. depth = w der Bildmitte. */
export function follows(now, before, depth) {
  const rows = reprojection(now, before, depth);
  return !!rows && [[0, 0], [-0.7, -0.7], [0.7, -0.7]].every(([x, y]) => {
    const [a, b, w] = rows.map((r) => r[0] * x + r[1] * y + r[2] + r[3]);
    return w > 0.7 && w < 1.4 && Math.hypot(a / w - x, b / w - y) < 0.4;
  });
}

/** Anteil des sauber verfeinerten Standbildes nach dem Anhalten: weich herein, am Ende ausschließlich dieses. */
export const settle = (frames, target) => { const t = Math.min(1, Math.max(0, (frames - 1) / Math.max(1, target - 1))); return t * t * (3 - 2 * t); };

export const STEADY_FS = `#version 300 es
precision highp float;
uniform sampler2D u_now, u_depth, u_old; uniform vec4 u_re[3]; uniform vec2 u_oldSize, u_jitter; uniform float u_keep, u_clip, u_fine; in vec2 v_uv; out vec4 o;
// Bikubisch lesen: Beim wiederholten Übernehmen würde bilineares Lesen das Bild zunehmend weichzeichnen.
vec4 sharp(vec2 uv){
  vec2 p=uv*u_oldSize, c=floor(p-0.5)+0.5, f=p-c, t=1.0/u_oldSize;
  vec2 w0=f*(-0.5+f*(1.0-0.5*f)), w1=1.0+f*f*(-2.5+1.5*f), w2=f*(0.5+f*(2.0-1.5*f)), w3=f*f*(-0.5+0.5*f), w=w1+w2;
  vec2 a=(c-1.0)*t, b=(c+w2/w)*t, d=(c+2.0)*t;
  vec4 s=texture(u_old,vec2(b.x,a.y))*w.x*w0.y+texture(u_old,vec2(a.x,b.y))*w0.x*w.y+texture(u_old,b)*w.x*w.y+texture(u_old,vec2(d.x,b.y))*w3.x*w.y+texture(u_old,vec2(b.x,d.y))*w.x*w3.y;
  return max(s/(w.x*w0.y+w0.x*w.y+w.x*w.y+w3.x*w.y+w.x*w3.y),vec4(0.0));
}
void main(){
  // Das Rohbild darf kleiner sein: Seine Bildpunkte liegen je Bild versetzt und füllen über mehrere Bilder das feine Raster.
  ivec2 last=textureSize(u_now,0)-1; vec2 size=vec2(last+1), g=v_uv*size-u_jitter; ivec2 at=ivec2(floor(g));
  vec4 m=vec4(0.0), q=vec4(0.0), soft=vec4(0.0), near_=vec4(0.0); vec2 z=vec2(0.0), flow=vec2(0.0); float sum=0.0, best=0.0, wide=0.0;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    ivec2 c=clamp(at+ivec2(x,y),ivec2(0),last); vec4 s=texelFetch(u_now,c,0); vec4 e=texelFetch(u_depth,c,0); vec2 d=vec2(at+ivec2(x,y))+0.5-g; float r=dot(d,d), a=exp(-r*u_fine), b=exp(-r*0.9);
    m+=s; q+=s*s; near_+=s*a; sum+=a; best=max(best,a); soft+=s*b; wide+=b; if(e.a>0.02){ e/=e.a; if(z.y==0.0||e.x<z.x){ z=vec2(e.x,1.0); flow=e.yz; } }
  }
  near_/=sum; soft/=wide; m/=9.0; vec4 dev=sqrt(max(q/9.0-m*m,vec4(0.0)));
  vec4 p=vec4(v_uv*2.0-1.0,1.0,z.y>0.0?1.0/max(z.x,1e-6):1.0);
  vec3 b=vec3(dot(u_re[0],p),dot(u_re[1],p),dot(u_re[2],p)); vec2 uv=(b.xy/b.z-flow)*0.5+0.5, inside=min(uv,1.0-uv);
  if(b.z<=0.0||min(inside.x,inside.y)<0.0){ o=soft; return; }                 // neu im Bild: geglättet beginnen
  // Was nicht mehr zur Umgebung passt, war verdeckt oder ist weg: keine Geisterbilder.
  vec4 old=clamp(sharp(uv),m-dev*u_clip-0.004,m+dev*u_clip+0.004);
  o=mix(old,near_,u_keep*(0.25+0.75*best));
}`;
