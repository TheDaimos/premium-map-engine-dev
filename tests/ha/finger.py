"""Nachgestellte Finger für Browserprüfungen. Muster gemessen auf einem Android-Gerät, Angaben künstlich."""
# Künstliche Finger nach dem Muster der Gerätemessung. keep: Phantome vom vorigen Aufruf behalten. Beim Screenshot nennt touchcancel nur einen von drei Fingern, für die anderen kommt kein Ende. Zwei Phantome, eines verschwindet, sobald ein echter Finger seine Kennung übernimmt.
PHANTOM = """async({moves,keep=false,taps=1,ende='gemessen'})=>{const m=__KARTE__,t=m.getCanvas(),r=t.getBoundingClientRect(),wait=(ms)=>new Promise(k=>setTimeout(k,ms)),frame=()=>new Promise(requestAnimationFrame);
 const T=(id,x,y)=>new Touch({identifier:id,target:t,clientX:r.left+x*r.width,clientY:r.top+y*r.height}),fire=(type,list,changed)=>t.dispatchEvent(new TouchEvent(type,{touches:list,targetTouches:list,changedTouches:changed,bubbles:true,cancelable:true,composed:true})),P=(type,id,x,y)=>t.dispatchEvent(new PointerEvent(type,{pointerId:id,pointerType:'touch',isPrimary:false,clientX:r.left+x*r.width,clientY:r.top+y*r.height,bubbles:true,composed:true}));
 let on=window.__on??new Map();const all=()=>[...on].sort((a,b)=>a[0]-b[0]).map(([,v])=>v);
 if(!keep){on=window.__on=new Map();for(const i of [0,1,2]){P('pointerdown',200+i,.3+i*.2,.4);const f=T(i,.3+i*.2,.4);on.set(i,f);fire('touchstart',all(),[f])}if(ende==='gemessen'){const f=on.get(0);on.delete(0);fire('touchcancel',all(),[f])}else{for(const i of [0,1,2])P('pointercancel',200+i,0,0);on.delete(0)}await wait(1700)}
 for(let n=0;n<taps;n++){if(!moves.length)break;const id=moves.map((_,i)=>i);window.__p=(window.__p??300);const pid=id.map(()=>window.__p++);
  for(const i of id){P('pointerdown',pid[i],moves[i][0],moves[i][1]);const f=T(i,moves[i][0],moves[i][1]);on.set(i,f);fire('touchstart',all(),[f])}
  if(taps===1)for(let k=1;k<=16;k++){await frame();const ch=id.map((i)=>{const [a,b,c,d]=moves[i],x=a+(c-a)*k/16,y=b+(d-b)*k/16;P('pointermove',pid[i],x,y);const f=T(i,x,y);on.set(i,f);return f});fire('touchmove',all(),ch)}else await wait(40);
  if(taps===1)await wait(250);for(const i of id){const f=on.get(i);P('pointerup',pid[i],moves[i][2],moves[i][3]);on.delete(i);fire('touchend',all(),[f])}await wait(90)}}"""


def phantom(karte):
    """Skript für die MapLibre-Karte, die der Ausdruck `karte` liefert."""
    return PHANTOM.replace("__KARTE__", karte)
