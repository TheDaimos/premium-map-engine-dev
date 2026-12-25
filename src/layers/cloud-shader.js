// Shader der Volumenwolken. Der Körper (Abstandsfeld, Besonnung, Himmelslicht) ist vorgerechnet; hier kommen
// Bewegung, Feinstruktur, Streuung, Niederschlagsvorhang und Bodenschatten hinzu.
// Zweite Fassung (GLOW): nur das Blitzlicht im Wolkeninneren. Es wird je Ereignis einmal gerechnet und danach nur noch gedimmt.
import { SDF_RANGE } from '../fx/cloud-volume.js';

export const MARCH_VS = `#version 300 es
uniform vec4 u_rect; uniform vec2 u_jitter; out vec2 v_ndc;
void main(){ vec2 c=vec2(float(gl_VertexID&1), float(gl_VertexID>>1)); vec2 p=mix(u_rect.xy,u_rect.zw,c); v_ndc=p+u_jitter; gl_Position=vec4(p,0.0,1.0); }`;

const SOURCE = `precision highp float; precision highp sampler3D;
uniform sampler3D u_noise, u_vol, u_warp; uniform sampler2D u_rain; uniform mat4 u_inv;
uniform vec3 u_lo, u_hi, u_sun, u_sunColor, u_sky, u_bounce, u_tint, u_haze, u_look; // look: Relief, Feinheit, dunkle Basis
uniform vec4 u_drift, u_flash[4]; uniform vec3 u_flashColor;
uniform float u_zb, u_k, u_shrink, u_thin, u_opacity, u_shade, u_near, u_frame, u_fog, u_curtain, u_seed, u_edge, u_puff, u_move, u_fan, u_fall;
uniform vec4 u_rainUv; uniform vec2 u_rainY, u_axis; uniform int u_steps, u_light;
in vec2 v_ndc; out vec4 o;
const float R=${SDF_RANGE};

// Körper an einer Stelle: x Abstand (innen positiv), y Besonnung, z Himmelslicht, w Faserigkeit
vec4 body(vec3 p, vec4 w){ vec4 v=textureLod(u_vol,(p-w.xyz-u_lo)/(u_hi-u_lo),0.0); v.x=(v.x-0.5)*2.0*R-u_shrink+w.w; return v; }
vec4 warp(vec3 p){ return u_move>0.0?texture(u_warp,(p-u_lo)/(u_hi-u_lo))*u_move:vec4(0.0); }
float shape(vec3 p, vec4 v, vec4 w, bool fine){
  float s=v.x, soft=v.w; vec3 q=p-w.xyz+vec3(u_seed,u_seed*1.7,0.0);
  if(s<-0.075) return 0.0;
  if(s>0.075&&soft<0.04&&p.z>u_lo.z+0.06) return u_thin;                  // tief im Inneren ändert Feinstruktur nichts
  float up=min(1.0,0.30+(p.z-u_lo.z)*2.4), b=texture(u_noise,q*2.9+vec3(u_drift.x,0.31,-u_drift.y)).g;
  s+=(b-0.52)*0.040*u_look.x*up*(1.0-0.7*soft)+u_puff*soft;
  if(fine){
    float c=texture(u_noise,q*6.7+vec3(0.7,0.2,0.4-u_drift.z)).g; s+=(c-0.52)*(0.017-w.w*0.35)*u_look.y*up;
    if(u_near>0.0) s+=(texture(u_noise,q*15.5+vec3(0.0,0.0,-u_drift.z)).g-0.5)*0.009*u_near*u_look.y;
  }
  s-=max(0.0,0.050-(p.z-u_lo.z))*1.5*(1.0-soft);                          // Unterseite liegt auf einem gemeinsamen Niveau
  float d=smoothstep(0.0,mix(u_edge,0.085,soft),s);
  if(soft>0.05){                                                           // Fasern: im Schirm strahlenförmig vom Turm weg, sonst in Bahnen
    vec2 e=p.xy-vec2(0.10,0.0); vec3 f=u_fan>0.0?vec3(length(e)*0.42-u_drift.w,atan(e.y,e.x+1e-4)*1.05,q.z*1.6):u_puff>0.02?vec3(q.x*0.36-u_drift.w,q.y*4.6+texture(u_noise,q*0.6).r*0.5,q.z*2.6):vec3(q.x*0.50-u_drift.w,q.y*2.9,q.z*2.0);
    float a=texture(u_noise,f).r, h=texture(u_noise,f*vec3(1.7,3.1,2.3)+0.4).r;
    d*=mix(1.0,smoothstep(u_puff>0.02?0.40:0.10,0.86,a*0.62+h*0.42)*(u_puff>0.02?0.62:0.80)+(u_puff>0.02?0.0:0.06),soft);
  }
  return d*u_thin;
}
bool inside(vec3 p){ return all(greaterThan(p,u_lo))&&all(lessThan(p,u_hi)); }
float hg(float c,float g){ float k=1.0+g*g-2.0*g*c; return (1.0-g*g)/(k*sqrt(k)); }
float rainAt(vec2 c){
  vec2 xy=vec2(u_axis.x*c.x-u_axis.y*c.y,u_axis.y*c.x+u_axis.x*c.y), uv=u_rainUv.xy+xy*u_rainUv.zw;
  float lat=2.0*atan(exp((0.5-uv.y)*6.2831853))-1.5707963, v=(u_rainY.x-lat)/(u_rainY.x-u_rainY.y); // Rasterzeile aus Mercator
  if(uv.x<=0.0||uv.x>=1.0||v<=0.0||v>=1.0) return 0.0;
  return texture(u_rain,vec2(uv.x,v)).r;
}
vec3 tone(vec3 c){ c*=0.92; return clamp((c*(2.51*c+0.03))/(c*(2.43*c+0.59)+0.14),0.0,1.0); }
// Licht des Kanals an einer Stelle: nahe Ränder hell, dahinter verschlucken dichte Quellungen das Licht.
vec3 glow(vec3 p, bool deep){
  float sum=0.0;
  for(int i=0;i<4;i++){
    if(u_flash[i].w<=0.0) continue;
    vec3 d=u_flash[i].xyz-p; float r=length(d); if(r>1.1) continue;
    float block=0.0;
    if(deep){ vec3 q=p+d*min(1.0,0.035/max(r,1e-4)); block+=smoothstep(-0.01,0.06,body(q,vec4(0.0)).x)*0.6; q=p+d*min(1.0,0.10/max(r,1e-4)); block+=smoothstep(-0.01,0.09,body(q,vec4(0.0)).x)*0.9; }
    sum+=u_flash[i].w*exp(-r*u_fall-block*1.1)*(0.0060/(r*r+0.0060)*1.0+0.034/(r*r+0.05));
  }
  return u_flashColor*sum;
}

void main(){
  vec4 a=u_inv*vec4(v_ndc,-1.0,1.0), b=u_inv*vec4(v_ndc,1.0,1.0);
  vec3 ro=a.xyz/a.w, rd=normalize(b.xyz/b.w-ro), inv=1.0/rd;
  vec3 l=(u_lo-ro)*inv, h=(u_hi-ro)*inv, n=min(l,h), f=max(l,h);
  float t0=max(max(n.x,n.y),max(n.z,0.0)), t1=min(min(f.x,f.y),f.z), H=u_hi.z-u_lo.z;
  float dither=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*u_frame,vec2(0.06711056,0.00583715))));
  vec3 col=vec3(0.0); float alpha=0.0, first=-1.0;
  if(t1>t0){
    float ds=max(0.0085,(t1-t0)/float(u_steps)*0.62), t=t0+ds*dither, held=-9.0, st=ds, until=-9.0, spent=0.0, cosA=dot(rd,u_sun), slack=0.055*u_look.x+0.015+u_puff;
    // Zwei Keulen: Silberrand im Gegenlicht, breite Rückstreuung mit der Sonne im Rücken
    float ph1=min(2.3,mix(hg(cosA,0.64),hg(cosA,-0.24),0.55)), ph2=mix(hg(cosA,0.28),hg(cosA,-0.12),0.5);
    vec4 w=vec4(0.0);
    for(int i=0;i<220;i++){
      if(spent>=float(u_steps)*1.7||t>t1||alpha>0.985) break;                 // das ganze Volumen durchmessen, sonst klafften bei flachem Blick Lücken
      spent+=st/ds;
      vec3 p=ro+rd*t;
      if(t-held>0.045){ w=warp(p); held=t; }                               // die Verformung ist grob: nicht jeder Schritt braucht sie neu
      vec4 v=body(p,w);
      float far=-v.x-slack;                                                // sicherer leerer Abstand
      // Nach dem Sprung wieder auf das versetzte Schrittraster: sonst träfen alle Strahlen gleich auf und es entstünde eine Maserung.
      if(far>0.0){ float next=t0+(floor((t+far-t0)/ds-dither)+dither)*ds; t=next>t+ds*0.25?next:t+ds; st=ds; continue; }
      float d=shape(p,v,w,true);
      // Am Rand eine Schrittweite zurück und dreimal feiner weiter (nicht in faserigen Bereichen): Dort fällt das Licht am stärksten ab, grobe Schritte zeichneten Rillen.
      if(d>0.004&&st==ds&&t>until&&alpha<0.35&&v.w<0.25&&t-ds>t0){ until=t; st=ds*0.333; t-=ds-st; spent-=1.0; continue; }
      if(d<=0.004){ t+=st; if(t>until) st=ds; continue; }
      if(first<0.0) first=t;
      float sa=1.0-exp(-d*u_k*st);
#ifdef GLOW
      col+=(1.0-alpha)*sa*glow(p,true);
#else
      float od=-log(max(v.y,0.004))*4.0, near_=0.0, wide=-log(max(textureLod(u_vol,(p-w.xyz-u_lo)/(u_hi-u_lo),2.4).g,0.004))*4.0;
      if(u_light>0){ vec3 q=p+u_sun*0.024; if(inside(q)) near_+=shape(q,body(q,w),w,false)*0.026; }
      if(u_light>1){ vec3 q=p+u_sun*0.062; if(inside(q)) near_+=shape(q,body(q,w),w,false)*0.040; }
      float odn=near_*u_k, z=clamp((p.z-u_lo.z)/H,0.0,1.0);
      // Streuordnungen: direktes Licht zeichnet die Quellungen, weit gestreutes Licht (aus der groben Fassung) formt den Turm im Ganzen.
      float direct=exp(-od*0.85-odn*0.80)*1.95*ph1, soft_=exp(-wide*0.36-odn*0.36)*0.25*ph2+exp(-wide*0.075-odn*0.10)*0.048;
      direct*=mix(1.0-exp(-(od*0.5+odn+d)*2.4),1.0,0.55);                   // dünne Ränder leuchten weniger
      float under=mix(1.0-0.72*u_look.z,1.0,smoothstep(0.0,0.46,z)), crease=mix(0.55,1.0,exp(-odn*0.50));
      // Weit gestreutes Licht verliert Farbe: Schattenseiten bleiben kühl statt braun.
      vec3 tinted=u_sunColor*direct+mix(vec3(dot(u_sunColor,vec3(0.34,0.52,0.14))),u_sunColor,0.35)*vec3(0.94,0.98,1.08)*soft_;
      vec3 c=tinted*mix(1.0,under,0.75)+(u_sky*(0.30+0.95*v.z)*mix(0.78,1.12,z)+u_bounce*(1.0-z)*(0.5+0.6*v.z))*under*crease;
      col+=(1.0-alpha)*sa*c*u_tint;
#endif
      alpha+=(1.0-alpha)*sa; if(alpha>0.55||t>until+ds) st=ds; t+=st*mix(1.0,1.9,alpha);
    }
  }
  float tg=rd.z<0.0?-ro.z*inv.z:-1.0;
  // Niederschlagsvorhang: nur wo das gelieferte Raster Niederschlag belegt
  if(u_curtain>0.0&&alpha<0.97){
    vec3 cl=(vec3(u_lo.xy,0.0)-ro)*inv, ch=(vec3(u_hi.xy,u_zb*1.30)-ro)*inv, cn=min(cl,ch), cf=max(cl,ch);
    float ta=max(max(cn.x,cn.y),max(cn.z,0.0)), tb=min(min(cf.x,cf.y),cf.z);
    if(tb>ta){
      float dt=(tb-ta)/18.0, sum=0.0, lit=0.0, high=0.0; vec2 side=normalize(vec2(-rd.y,rd.x)+vec2(1e-5));
      for(int i=0;i<18;i++){
        vec3 p=ro+rd*(ta+dt*(float(i)+dither)); float z=p.z/(u_zb*1.30); vec2 foot=p.xy+vec2(-0.035,0.012)*(1.0-z);
        float amount=rainAt(foot); if(amount<=0.02) continue;
        amount*=smoothstep(-0.10,0.01,body(vec3(foot,u_lo.z+0.05),vec4(0.0)).x); // nur unter dem Wolkenkörper
        // Schächte verschiedener Dichte im Raum; feine Fallstreifen nur als leise Zeichnung darin, quer zum Blick.
        float across=dot(foot,side), shafts=texture(u_noise,vec3(foot*1.25,0.37+u_seed)).r, veil=texture(u_noise,vec3(across*1.35,0.71+u_seed,p.z*0.10)).r;
        float streak=texture(u_noise,vec3(across*3.6+p.z*0.10,0.13+u_seed,p.z*0.07)).g*0.6+texture(u_noise,vec3(across*10.5+p.z*0.2,0.57+u_seed,p.z*0.12)).g*0.5;
        float m=amount*(0.25+0.75*amount)*(0.10+1.25*smoothstep(0.18,0.82,shafts))*(0.40+0.85*smoothstep(0.15,0.85,veil))*(0.74+0.42*smoothstep(0.34,0.82,streak));
        m*=smoothstep(-0.02,0.30,z)*mix(0.30,1.0,smoothstep(0.0,0.8,z))*(1.0-smoothstep(0.80,1.10,length(p.xy)*0.92))*dt;
#ifdef GLOW
        lit+=m*dot(glow(p,false),vec3(0.33));
#endif
        sum+=m; high+=m*z;
      }
      float ra=min(0.80,1.0-exp(-sum*u_curtain*4.4/max(u_zb,0.03)))*(1.0-alpha);
#ifdef GLOW
      col+=u_flashColor*lit/max(sum,1e-4)*ra;
#else
      // Farbe aus Himmel und gestreutem Sonnenlicht, nie aus der Radarskala: silbergrau bei Tag, tiefblau bei Nacht.
      float lum=dot(u_sunColor,vec3(0.30,0.55,0.15)), back=0.55+0.55*pow(max(0.0,dot(rd,u_sun)),3.0);
      vec3 silver=(u_sky*0.72+mix(vec3(lum),u_sunColor,0.30)*0.085*back+u_bounce*0.35)*mix(1.38,0.55,clamp(high/max(sum,1e-5),0.0,1.0)); // oben im Schatten der Wolke
      col+=silver*vec3(0.95,0.99,1.05)*ra;
#endif
      alpha+=ra;
    }
  }
#ifdef GLOW
  if(tg>0.0&&alpha<0.97){ vec3 g=ro+rd*tg; col+=(1.0-alpha)*glow(vec3(g.xy,0.0),false)*0.10; }  // schwacher Schein am Boden
  o=vec4(col,alpha)*u_opacity;
#else
  if(alpha>0.0){ vec3 c=col/alpha; c=mix(c,u_haze,first>0.0?u_fog:u_fog*0.6); col=tone(c)*alpha; }
  float shadow=0.0;                                                          // Bodenschatten in Lichtrichtung
  if(tg>0.0&&alpha<0.97&&u_shade>0.0){
    vec3 g=ro+rd*tg; float dark=1.0;
    for(int i=0;i<6;i++){ float z=u_lo.z+H*(float(i)+0.25+0.5*dither)/6.0; vec3 q=g+u_sun*(z/u_sun.z); if(inside(q)){ vec4 v=body(q,vec4(0.0)); dark=min(dark,mix(v.y,1.0,smoothstep(0.02,-0.05,v.x)*0.25)); } }
    shadow=(1.0-pow(dark,1.7))*u_shade*(1.0-smoothstep(1.1,2.5,-dot(g.xy,normalize(u_sun.xy+1e-5)))); // sehr lange Schatten laufen weich aus
  }
  o=vec4(col,alpha+(1.0-alpha)*shadow)*u_opacity;
#endif
}`;
export const MARCH_FS = `#version 300 es\n${SOURCE}`;
export const GLOW_FS = `#version 300 es\n#define GLOW\n${SOURCE}`;

export const BLIT_VS = `#version 300 es
out vec2 v_uv; void main(){ vec2 c=vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2)); v_uv=c; gl_Position=vec4(c*2.0-1.0,0.0,1.0); }`;
/** Hochrechnen; bei wenigen Bildern zusätzlich entkörnt. u_gain dimmt das gespeicherte Blitzlicht (Alpha 0 = nur Licht hinzufügen). */
export const BLIT_FS = `#version 300 es
precision highp float; uniform sampler2D u_image; uniform vec2 u_texel; uniform float u_blur, u_gain, u_opacity; in vec2 v_uv; out vec4 o;
void main(){
  vec4 c=texture(u_image,v_uv);
  if(u_blur>0.0){ vec2 d=u_texel*0.75; vec4 ring=texture(u_image,v_uv+d)+texture(u_image,v_uv-d)+texture(u_image,v_uv+vec2(d.x,-d.y))+texture(u_image,v_uv+vec2(-d.x,d.y)); c=mix(c,(c*2.0+ring)/6.0,u_blur); }
  o=(u_gain>0.0?vec4(1.0-exp(-c.rgb*u_gain),0.0):c)*u_opacity;
}`;
