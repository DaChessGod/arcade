// Stand-in for the parts of Windows/VCL that these two games use. The game logic is all in game.js.
(()=>{
const TICK=15.625; // how often Windows actually wakes a TTimer
const cv=document.getElementById('canvas'),g=cv.getContext('2d');
const imgs={},timers=new Map();let root=null,dirty=true,clock=0,down=null,hover=null,focus=null;
const rgb=c=>'rgb('+(c&255)+','+(c>>8&255)+','+(c>>16&255)+')';
const norm=f=>f.replace(/\\/g,'/').toLowerCase();
const attach=(c,p)=>{if(c.up){const i=c.up.kids.indexOf(c);if(i>=0)c.up.kids.splice(i,1);}c.up=p;if(p)p.kids.push(c);dirty=true;};
const VCL=window.VCL={
  errors:[],
  make(kind,obj){
    const c={kind,obj,up:null,kids:[],x:0,y:0,w:105,h:105,visible:true,pic:'',text:'',color:null,
      fontName:'Tahoma',fontPx:11,fontColor:0,bold:false,italic:false,underline:false,autosize:true,position:0,state:0};
    if(kind==='form')root=c;
    return c;
  },
  set(c,k,v){c[k]=v;dirty=true;},
  fontSize(c,pt){c.fontPx=Math.round(pt*96/72);dirty=true;},
  parent:attach,
  remove(c){attach(c,null);},
  front(c){const p=c.up;if(p)attach(c,p);},
  page(pc,sheet){pc.active=sheet;dirty=true;},
  load(c,f){const k=norm(f);if(!imgs[k])throw new Error('Cannot open file '+f);c.pic=k;dirty=true;},
  timer(t){if(t.FEnabled&&t.FInterval>0)timers.set(t,clock+t.FInterval);else timers.delete(t);},
};
const windowed=c=>c.kind==='panel'||c.kind==='button'||c.kind==='progress'||c.kind==='pages'||c.kind==='sheet';
// Delphi paints graphic controls first, then real windows (panels, bars, buttons) over them
const zorder=c=>[...c.kids.filter(k=>!windowed(k)),...c.kids.filter(windowed)].filter(k=>k.kind==='sheet'?c.active===k:k.visible);
function font(c){g.font=(c.italic?'italic ':'')+(c.bold?'bold ':'')+c.fontPx+'px '+(c.fontName==='Arial Narrow'?'"Arial Narrow",JPNarrow':'"'+c.fontName+'",Arial')+',sans-serif';}
function text(c,x,y,colour,center,middle){
  font(c);const line=Math.round(c.fontPx*1.18);
  g.fillStyle=colour;g.textBaseline='alphabetic';g.textAlign=center?'center':'left';
  const tx=center?x+c.w/2:x,ty=(middle?y+Math.round((c.h-line)/2):y)+Math.round(c.fontPx*.93);
  g.fillText(c.text,tx,ty);
  if(c.underline){const w=g.measureText(c.text).width;g.fillRect(center?tx-w/2:tx,ty+2,w,2);}
}
function picture(c,x,y){
  const im=imgs[c.pic];if(!im)return;
  let w=im.width,h=im.height;
  if(c.proportional&&(c.stretch||w>c.w||h>c.h)){
    const r=im.width/im.height;
    if(r>1){w=c.w;h=Math.trunc(c.w/r);}else{h=c.h;w=Math.trunc(c.h*r);}
    if(w>c.w||h>c.h){w=Math.min(w,c.w);h=Math.min(h,c.h);}
  }else if(c.stretch){w=c.w;h=c.h;}
  if(c.center){x+=Math.trunc((c.w-w)/2);y+=Math.trunc((c.h-h)/2);}
  g.save();g.beginPath();g.rect(x,y,c.w,c.h);g.clip();g.imageSmoothingEnabled=false;g.drawImage(im,x,y,w,h);g.restore();
}
function box(x,y,w,h,fill,edge){g.fillStyle=edge;g.fillRect(x,y,w,h);g.fillStyle=fill;g.fillRect(x+1,y+1,w-2,h-2);}
function draw(c,ox,oy){
  let x=ox+c.x,y=oy+c.y;
  if(c.kind==='image')picture(c,x,y);
  else if(c.kind==='label'){
    g.save();if(!c.autosize){g.beginPath();g.rect(x,y,c.w,c.h);g.clip();}
    text(c,x,y,rgb(c.fontColor),c.center&&!c.autosize,c.middle&&!c.autosize);g.restore();
  }else if(c.kind==='button'){
    const hot=hover===c,press=hot&&down===c;
    box(x,y,c.w,c.h,press?'#cce4f7':hot?'#e5f1fb':'#e1e1e1',press?'#005499':hot||focus===c?'#0078d7':'#adadad');
    text(c,x,y,'#000',true,true);
  }else if(c.kind==='panel'){
    g.fillStyle=c.color==null?'#f0f0f0':rgb(c.color);g.fillRect(x,y,c.w,c.h);
    g.fillStyle='#fff';g.fillRect(x,y,c.w,1);g.fillRect(x,y,1,c.h);
    g.fillStyle='#a0a0a0';g.fillRect(x,y+c.h-1,c.w,1);g.fillRect(x+c.w-1,y,1,c.h);
  }else if(c.kind==='progress'){
    box(x,y,c.w,c.h,'#e6e6e6','#bcbcbc');
    g.fillStyle=['#06b025','#da2626','#dacb26'][c.state];
    g.fillRect(x+1,y+1,Math.round((c.w-2)*Math.max(0,Math.min(100,c.position))/100),c.h-2);
  }else if(c.kind==='sheet'){g.fillStyle='#fff';g.fillRect(x,y,c.w,c.h);}
  if(c.kids.length){
    g.save();g.beginPath();g.rect(x,y,c.w,c.h);g.clip();
    for(const k of zorder(c))draw(k,x,y);
    g.restore();
  }
}
function paint(){
  if(!dirty)return;dirty=false;
  g.fillStyle='#f0f0f0';g.fillRect(0,0,cv.width,cv.height);
  for(const k of zorder(root))draw(k,0,0);
}
function hit(c,x,y){
  const z=zorder(c);
  for(let i=z.length-1;i>=0;i--){const k=z[i];
    if(x>=k.x&&y>=k.y&&x<k.x+k.w&&y<k.y+k.h){const r=hit(k,x-k.x,y-k.y);return r||{c:k,x:x-k.x,y:y-k.y};}}
  return null;
}
const at=e=>{const r=cv.getBoundingClientRect();return hit(root,Math.floor((e.clientX-r.left)*cv.width/r.width),Math.floor((e.clientY-r.top)*cv.height/r.height));};
// an error in an event handler pops up a box in Delphi and the game carries on; here it is only logged
function run(fn){try{fn();}catch(e){const m=String(e&&e.message||e);if(VCL.errors.length<200)VCL.errors.push(m);console.warn(m);}dirty=true;}
cv.addEventListener('contextmenu',e=>e.preventDefault());
cv.addEventListener('mousemove',e=>{const h=at(e),c=h&&h.c;if(c!==hover){hover=c;dirty=true;}});
cv.addEventListener('mousedown',e=>{
  e.preventDefault();cv.focus();const h=at(e);down=h&&h.c;dirty=true;if(!down)return;
  if(down.kind==='button')focus=down;
  const o=down.obj;if(o.OnMouseDown)run(()=>o.OnMouseDown(o,[0,2,1][e.button]||0,{},h.x,h.y));
});
addEventListener('mouseup',e=>{
  const c=down;down=null;dirty=true;if(!c)return;
  const h=at(e),o=c.obj;
  // Delphi raises OnClick before OnMouseUp, and always reports the release to the control that was pressed
  if(e.button===0&&h&&h.c===c&&o.OnClick)run(()=>o.OnClick(o));
  if(o.OnMouseUp)run(()=>o.OnMouseUp(o,[0,2,1][e.button]||0,{},h?h.x:0,h?h.y:0));
});
addEventListener('keydown',e=>{
  if(!root||e.ctrlKey||e.metaKey||e.altKey)return;
  if((e.key===' '||e.key==='Enter')&&focus){e.preventDefault();const o=focus.obj;if(o.OnClick)run(()=>o.OnClick(o));return;}
  const k=e.key.length===1?e.key:null,f=root.obj;
  if(k&&f.OnKeyPress)run(()=>f.OnKeyPress(f,{get:()=>k,set(){}}));
});
function step(){clock+=TICK;for(const [t,due] of [...timers]){if(timers.get(t)!==due||clock<due)continue;timers.set(t,clock+t.FInterval);if(t.OnTimer)run(()=>t.OnTimer(t));}}
let last=null,owed=0;
function frame(now){
  if(last!==null)owed=Math.min(owed+now-last,250);last=now;
  while(owed>=TICK){owed-=TICK;step();}
  paint();requestAnimationFrame(frame);
}
(async()=>{
  const list=await fetch('images.json').then(r=>r.json());
  await Promise.all(Object.entries(list).map(([k,src])=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>{imgs[k]=i;ok();};i.onerror=()=>no(new Error(src));i.src=src;})));
  await Promise.all(['Regular','Bold'].map(v=>new FontFace('JPNarrow','url(fonts/LiberationSansNarrow-'+v+'.ttf)',{weight:v==='Bold'?'bold':'normal'}).load().then(f=>document.fonts.add(f))));
  rtl.run();
  const f=window.FORM;if(f.OnActivate)run(()=>f.OnActivate(f));
  paint();document.getElementById('load').remove();requestAnimationFrame(frame);
})().catch(e=>{document.getElementById('load').textContent='Could not load: '+e.message;});
})();
