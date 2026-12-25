// Shader der Volumenwolken. Der Körper (Abstandsfeld, Besonnung, Himmelslicht) ist vorgerechnet; hier kommen
// Feinstruktur, Streuung, Niederschlagsvorhang, Bodenschatten und örtliches Blitzlicht hinzu.
import { SDF_RANGE } from '../fx/cloud-volume.js';

export const MARCH_VS = `#version 300 es
uniform vec4 u_rect; uniform vec2 u_jitter; out vec2 v_ndc;
void main(){ vec2 c=vec2(float(gl_VertexID&1), float(gl_VertexID>>1)); vec2 p=mix(u_rect.xy,u_rect.zw,c); v_ndc=p+u_jitter; gl_Position=vec4(p,0.0,1.0); }`;

export const MARCH_FS = `#version 300 es
precision highp float; precision highp sampler3D;
uniform sampler3D u_noise, u_vol; uniform sampler2D u_rain; uniform mat4 u_inv;
uniform vec3 u_lo, u_hi, u_sun, u_sunColor, u_sky, u_bounce, u_tint, u_haze, u_flashPos, u_look; // look: Relief, Feinheit, dunkle Basis
uniform float u_zb, u_k, u_shrink, u_thin, u_time, u_opacity, u_shade, u_flash, u_near, u_frame, u_fog, u_curtain, u_seed, u_edge, u_puff;
uniform vec4 u_rainUv; uniform vec2 u_rainY, u_axis; uniform int u_steps, u_light;
in vec2 v_ndc; out vec4 o;
const float R=${SDF_RANGE};

float shape(vec3 p, vec4 v, bool fine){
  float s=(v.r-0.5)*2.0*R-u_shrink, soft=v.a;
  vec3 q=p*mix(vec3(1.0),vec3(0.42,1.25,1.1),soft)+vec3(u_seed,u_seed*1.7,0.0)+vec3(u_time*0.010,0.0,u_time*0.003);
  float a=texture(u_noise,q*0.95).g, b=texture(u_noise,q*2.35+0.31).g;
  s+=((a-0.50)*0.135+(b-0.50)*0.052)*u_look.x*(1.0-0.55*soft)+u_puff*soft;
  if(fine){ float c=texture(u_noise,q*6.1+0.7).g; s+=(c-0.5)*0.024*u_look.y; if(u_near>0.0) s+=(texture(u_noise,q*14.5).g-0.5)*0.010*u_near*u_look.y; }
  s-=max(0.0,0.055-(p.z-u_lo.z))*1.6*(1.0-soft);                          // Unterseite liegt auf einem gemeinsamen Niveau
  float d=smoothstep(0.0,mix(u_edge,0.10,soft),s);
  if(soft>0.05){ float f=texture(u_noise,vec3(q.x*0.55,q.y*3.4,q.z*2.2)).r; d*=mix(1.0,0.10+0.62*smoothstep(u_puff>0.02?0.40:0.18,0.80,f),soft)*(u_puff>0.02?smoothstep(0.30,0.66,texture(u_noise,vec3(q.x*0.8,q.y*8.5,q.z*4.0)).r+0.12):1.0); }
  return d*u_thin;
}
vec4 vol(vec3 p){ return texture(u_vol,(p-u_lo)/(u_hi-u_lo)); }
bool inside(vec3 p){ return all(greaterThan(p,u_lo))&&all(lessThan(p,u_hi)); }
float hg(float c,float g){ float k=1.0+g*g-2.0*g*c; return (1.0-g*g)/(k*sqrt(k)); }
float rainAt(vec2 c){
  vec2 xy=vec2(u_axis.x*c.x-u_axis.y*c.y,u_axis.y*c.x+u_axis.x*c.y), uv=u_rainUv.xy+xy*u_rainUv.zw;
  float lat=2.0*atan(exp((0.5-uv.y)*6.2831853))-1.5707963, v=(u_rainY.x-lat)/(u_rainY.x-u_rainY.y); // Rasterzeile aus Mercator
  if(uv.x<=0.0||uv.x>=1.0||v<=0.0||v>=1.0) return 0.0;
  return texture(u_rain,vec2(uv.x,v)).r;
}
vec3 tone(vec3 c){ c*=0.92; return clamp((c*(2.51*c+0.03))/(c*(2.43*c+0.59)+0.14),0.0,1.0); }

void main(){
  vec4 a=u_inv*vec4(v_ndc,-1.0,1.0), b=u_inv*vec4(v_ndc,1.0,1.0);
  vec3 ro=a.xyz/a.w, rd=normalize(b.xyz/b.w-ro), inv=1.0/rd;
  vec3 l=(u_lo-ro)*inv, h=(u_hi-ro)*inv, n=min(l,h), f=max(l,h);
  float t0=max(max(n.x,n.y),max(n.z,0.0)), t1=min(min(f.x,f.y),f.z), H=u_hi.z-u_lo.z;
  float dither=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715)))+u_frame*0.61803399);
  vec3 col=vec3(0.0); float alpha=0.0, first=-1.0;
  if(t1>t0){
    float ds=max(0.0085,(t1-t0)/float(u_steps)*0.55), t=t0+ds*dither, cosA=dot(rd,u_sun), slack=0.085*u_look.x+u_puff;
    // Zwei Keulen: Silberrand im Gegenlicht, breite Rückstreuung mit der Sonne im Rücken
    float ph1=min(2.1,mix(hg(cosA,0.62),hg(cosA,-0.22),0.52)), ph2=mix(hg(cosA,0.30),hg(cosA,-0.12),0.5);
    for(int i=0;i<160;i++){
      if(i>=u_steps||t>t1||alpha>0.985) break;
      vec3 p=ro+rd*t; vec4 v=vol(p);
      float far=-((v.r-0.5)*2.0*R-u_shrink)-slack;                          // sicherer leerer Abstand
      // Nach dem Sprung wieder auf das versetzte Schrittraster: sonst träfen alle Strahlen gleich auf und es entstünde eine Maserung.
      if(far>0.0){ float next=t0+(floor((t+far-t0)/ds-dither)+dither)*ds; t=next>t+ds*0.25?next:t+ds; continue; }
      float d=shape(p,v,true);
      if(d<=0.004){ t+=ds; continue; }
      if(first<0.0) first=t;
      float od=-log(max(v.g,0.004))*4.0, near_=0.0;
      if(u_light>0){ vec3 q=p+u_sun*0.030; if(inside(q)) near_+=shape(q,vol(q),false)*0.030; }
      if(u_light>1){ vec3 q=p+u_sun*0.080; if(inside(q)) near_+=shape(q,vol(q),false)*0.045; }
      float odn=near_*u_k, z=clamp((p.z-u_lo.z)/H,0.0,1.0);
      // Drei Streuordnungen: scharfer Schatten, weiches Mehrfachlicht, tiefes Eigenleuchten
      float light=exp(-od*1.05-odn*0.90)*1.12*ph1+exp(-od*0.30-odn*0.36)*0.36*ph2+exp(-od*0.085-odn*0.14)*0.085;
      light*=mix(1.0-exp(-(od*0.5+odn+d)*2.6),1.0,0.50);                    // dünne Ränder leuchten weniger
      float under=mix(1.0-0.80*u_look.z,1.0,smoothstep(0.0,0.36,z)), crease=mix(0.50,1.0,exp(-odn*0.55));
      vec3 c=u_sunColor*light*mix(1.0,under,0.72)+(u_sky*(0.34+0.95*v.b)*mix(0.72,1.10,z)+u_bounce*(1.0-z)*(0.4+0.6*v.b))*under*crease;
      c*=u_tint;
      if(u_flash>0.0){
        vec3 fd=p-u_flashPos; fd.z*=0.72; float m=dot(fd,fd);               // Licht im Wolkeninneren, örtlich begrenzt
        c+=vec3(0.60,0.72,1.0)*u_flash*(exp(-m*42.0)*3.0+exp(-m*12.0)*0.62+exp(-m*4.0)*0.05)*(1.15-0.75*d)*(0.35+0.65*crease);
      }
      float sa=1.0-exp(-d*u_k*ds);
      col+=(1.0-alpha)*sa*c; alpha+=(1.0-alpha)*sa; t+=ds*mix(1.0,1.9,alpha);
    }
  }
  float tg=rd.z<0.0?-ro.z*inv.z:-1.0;
  // Niederschlagsvorhang: nur wo das gelieferte Raster Niederschlag belegt
  if(u_curtain>0.0&&alpha<0.97){
    vec3 cl=(vec3(u_lo.xy,0.0)-ro)*inv, ch=(vec3(u_hi.xy,u_zb*1.30)-ro)*inv, cn=min(cl,ch), cf=max(cl,ch);
    float ta=max(max(cn.x,cn.y),max(cn.z,0.0)), tb=min(min(cf.x,cf.y),cf.z);
    if(tb>ta){
      float dt=(tb-ta)/18.0, sum=0.0; vec2 side=normalize(vec2(-rd.y,rd.x)+vec2(1e-5));
      for(int i=0;i<18;i++){
        vec3 p=ro+rd*(ta+dt*(float(i)+dither)); float z=p.z/(u_zb*1.30); vec2 foot=p.xy+vec2(-0.035,0.012)*(1.0-z);
        float amount=rainAt(foot); if(amount<=0.02) continue;
        amount*=smoothstep(-0.10,0.01,(vol(vec3(foot,u_lo.z+0.05)).r-0.5)*2.0*R); // nur unter dem Wolkenkörper
        // Schächte räumlich, Fallstreifen quer zum Blick: So bleiben sie auch durch die ganze Tiefe hindurch sichtbar.
        float across=dot(foot,side), shafts=texture(u_noise,vec3(foot*1.55,0.37+u_seed)).r;
        float streak=texture(u_noise,vec3(across*3.1,0.13+u_seed,p.z*0.10+u_time*0.06)).g*0.60+texture(u_noise,vec3(across*9.7,0.57+u_seed,p.z*0.24+u_time*0.18)).g*0.62;
        float m=amount*amount*(0.22+1.25*smoothstep(0.20,0.78,shafts))*(0.06+2.1*smoothstep(0.40,0.80,streak));
        m*=smoothstep(0.0,0.05,z)*mix(0.55,1.0,z)*(1.0-smoothstep(0.80,1.10,length(p.xy)*0.92));
        sum+=m*dt;
      }
      float ra=min(0.72,1.0-exp(-sum*u_curtain*1.55/max(u_zb,0.03)))*(1.0-alpha);
      vec3 rc=(u_sky*0.95+u_sunColor*0.11+u_bounce*0.5)*vec3(0.92,0.98,1.06);
      if(u_flash>0.0){ vec3 g=ro+rd*tb-u_flashPos; rc+=vec3(0.55,0.68,1.0)*u_flash*exp(-dot(g.xy,g.xy)*14.0)*0.9; }
      col+=rc*ra; alpha+=ra;
    }
  }
  if(alpha>0.0){ vec3 c=col/alpha; c=mix(c,u_haze,first>0.0?u_fog:u_fog*0.6); col=tone(c)*alpha; }
  float shadow=0.0;                                                          // Bodenschatten in Lichtrichtung
  if(tg>0.0&&alpha<0.97&&u_shade>0.0){
    vec3 g=ro+rd*tg; float dark=1.0;
    for(int i=0;i<6;i++){ float z=u_lo.z+H*(float(i)+0.25+0.5*dither)/6.0; vec3 q=g+u_sun*(z/u_sun.z); if(inside(q)){ vec4 v=vol(q); dark=min(dark,mix(v.g,1.0,smoothstep(0.02,-0.05,(v.r-0.5)*2.0*R)*0.25)); } }
    shadow=(1.0-pow(dark,1.7))*u_shade;
  }
  o=vec4(col,alpha+(1.0-alpha)*shadow)*u_opacity;
}`;

export const BLIT_VS = `#version 300 es
out vec2 v_uv; void main(){ vec2 c=vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2)); v_uv=c; gl_Position=vec4(c*2.0-1.0,0.0,1.0); }`;
/** Hochrechnen: weicher Kern (Catmull-Rom über vier bilineare Proben), bei wenigen Bildern zusätzlich entkörnt. */
export const BLIT_FS = `#version 300 es
precision highp float; uniform sampler2D u_image; uniform vec2 u_texel; uniform float u_blur; in vec2 v_uv; out vec4 o;
void main(){
  vec4 near_=texture(u_image,v_uv);
  if(u_blur<=0.0){ o=near_; return; }
  vec2 d=u_texel*0.75; vec4 ring=texture(u_image,v_uv+d)+texture(u_image,v_uv-d)+texture(u_image,v_uv+vec2(d.x,-d.y))+texture(u_image,v_uv+vec2(-d.x,d.y));
  o=mix(near_,(near_*2.0+ring)/6.0,u_blur);
}`;
