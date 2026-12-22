// Stand-in for the parts of Windows/VCL that JansenPacman3_u.pas uses. The game logic is all in game.js.
(()=>{
const W=839,H=751,TICK=15.625; // TICK: how often Windows actually wakes a TTimer
const cv=document.getElementById('canvas'),g=cv.getContext('2d',{willReadFrequently:true});
const ctl={},order=[],pics={},timers=new Set();
let L,blob,dirty=true,focus=null,hover=null,down=null,closed=false,clock=0;
const hex=c=>'rgb('+(c&255)+','+(c>>8&255)+','+(c>>16&255)+')';
const NAMED={clWindowText:'#000',clBlack:'#000',clLime:'#0f0'};
function sprite(key){
  if(!key)return null;
  if(!pics[key]){const[o,w,h]=L.sprites[key],c=document.createElement('canvas');c.width=w;c.height=h;
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(blob,o,w*h*4),w,h),0,0);pics[key]=c;}
  return pics[key];
}
window.VCL={
  reg(n,x,y,w,h){
    const d=L.layout.find(e=>e.n===n);
    const o=ctl[n]={...d,x,y,w,h,visible:1,enabled:1,position:100,state:0,text:d.caption||'',pic:d.pic,
      color:n==='pnllose'?0x0000FF:0};
    order.push(o);dirty=true;
  },
  set(n,k,v){ctl[n][k]=v;dirty=true;},
  caption(n,v){ctl[n].text=v;dirty=true;},
  load(n,f){
    if(f&&!L.sprites[f.toLowerCase()])throw new Error('Cannot open file '+f);
    ctl[n].pic=f.toLowerCase();dirty=true;
  },
  focus(n){focus=n;dirty=true;},
  timer(t,on){if(on){t.due=clock+t.Interval;timers.add(t);}else timers.delete(t);},
  pixel(x,y){
    if(x<0||y<0||x>=W||y>=H)return -1;
    paint();const d=g.getImageData(x,y,1,1).data;return d[0]|d[1]<<8|d[2]<<16;
  },
  terminate(){closed=true;timers.clear();document.getElementById('frame').style.visibility='hidden';}
};
function font(o){
  const px=Math.abs(+(o.size||-11)),face=o.font||'Tahoma';
  g.font=((o.style||'').includes('fsBold')?'bold ':'')+px+'px "'+face+'",'+(face==='Arial Narrow'?'JPNarrow':'Arial')+',sans-serif';
  return{px,asc:Math.round(px*(face==='Tahoma'?1:.905)),line:Math.round(px*(face==='Tahoma'?1.207:1.15))};
}
function lines(text,max,wrap){
  if(!wrap)return[text];
  const out=[];let line='';
  for(const tok of text.split(/(\s+)/)){
    if(/\S/.test(tok)&&line.trim()&&g.measureText(line+tok).width>max){out.push(line.trimEnd());line=tok;}else line+=tok;
  }
  out.push(line.trimEnd());return out;
}
function text(o,x,y,colour,centre,middle){
  const f=font(o),ls=lines(o.text,o.w,o.wrap==='True');
  g.fillStyle=colour;g.textBaseline='alphabetic';g.textAlign=centre?'center':'left';
  let ty=middle?y+Math.round((o.h-ls.length*f.line)/2):y;
  for(const s of ls){g.fillText(s,centre?x+o.w/2:x,ty+f.asc);ty+=f.line;}
}
function box(x,y,w,h,fill,edge){g.fillStyle=edge;g.fillRect(x,y,w,h);g.fillStyle=fill;g.fillRect(x+1,y+1,w-2,h-2);}
function draw(o,ox,oy){
  if(!o.visible)return;
  const x=o.x+ox,y=o.y+oy;
  if(o.c==='TImage'){const s=sprite(o.pic);if(s)g.drawImage(s,x,y);}
  else if(o.c==='TShape'){box(x,y,o.w,o.h,'#fff','#000');}
  else if(o.c==='TLabel'){
    g.save();if(o.wrap||o.align){g.beginPath();g.rect(x,y,o.w,o.h);g.clip();}
    text(o,x,y,NAMED[o.fc]||'#000',o.align==='taCenter',false);g.restore();
  }else if(o.c==='TButton'){
    const on=o.enabled,hot=on&&hover===o.n,press=hot&&down===o.n,foc=on&&focus===o.n;
    box(x,y,o.w,o.h,press?'#cce4f7':hot?'#e5f1fb':on?'#e1e1e1':'#ccc',press?'#005499':hot||foc?'#0078d7':on?'#adadad':'#bfbfbf');
    if(foc&&!hot){g.strokeStyle='#0078d7';g.lineWidth=1;g.strokeRect(x+1.5,y+1.5,o.w-3,o.h-3);}
    text(o,x,y,on?'#000':'#838383',true,true);
  }else if(o.c==='TPanel'){
    g.fillStyle=hex(o.color);g.fillRect(x,y,o.w,o.h);
    g.fillStyle='#fff';g.fillRect(x,y,o.w,1);g.fillRect(x,y,1,o.h);
    g.fillStyle='#a0a0a0';g.fillRect(x,y+o.h-1,o.w,1);g.fillRect(x+o.w-1,y,1,o.h);
  }else if(o.c==='TProgressBar'){
    box(x,y,o.w,o.h,'#e6e6e6','#bcbcbc');
    g.fillStyle=['#06b025','#da2626','#dacb26'][o.state];
    g.fillRect(x+1,y+1,Math.round((o.w-2)*Math.max(0,o.position-1)/149),o.h-2);
  }
}
function paint(){
  if(!dirty)return;dirty=false;
  g.fillStyle='#f0f0f0';g.fillRect(0,0,W,H);
  // Delphi order: graphic controls in .dfm order, then the real windows (buttons, panel, bar) on top
  const windowed=o=>o.c==='TButton'||o.c==='TPanel'||o.c==='TProgressBar';
  for(const o of order)if(!o.parent&&!windowed(o))draw(o,0,0);
  for(const o of order)if(!o.parent&&windowed(o)){
    draw(o,0,0);
    if(o.c==='TPanel'&&o.visible){g.save();g.beginPath();g.rect(o.x,o.y,o.w,o.h);g.clip();
      for(const k of order)if(k.parent===o.n)draw(k,o.x,o.y);g.restore();}
  }
}
function at(e){
  const r=cv.getBoundingClientRect(),x=(e.clientX-r.left)*W/r.width,y=(e.clientY-r.top)*H/r.height;
  const inside=(o,ox=0,oy=0)=>x>=o.x+ox&&x<o.x+ox+o.w&&y>=o.y+oy&&y<o.y+oy+o.h;
  for(const o of order)if(o.c==='TButton'&&o.visible){
    const p=o.parent&&ctl[o.parent];
    if(inside(o,p?p.x:0,p?p.y:0))return o.n;
  }
  return null;
}
const click=n=>{if(n&&ctl[n].enabled&&!closed)FORM[n].OnClick(FORM[n]);};
cv.addEventListener('mousemove',e=>{const h=at(e);if(h!==hover){hover=h;dirty=true;}});
cv.addEventListener('mousedown',e=>{down=at(e);if(down&&ctl[down].enabled)focus=down;dirty=true;});
addEventListener('mouseup',e=>{const n=down;down=null;dirty=true;if(n&&at(e)===n)click(n);});
const VK={ArrowLeft:37,ArrowUp:38,ArrowRight:39,ArrowDown:40};
const release=k=>FORM.OnKeyUp(FORM,{get:()=>k,set(){}},{});
addEventListener('keydown',e=>{
  if(closed||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key===' '||e.key==='Enter'){e.preventDefault();if(focus&&ctl[focus].enabled){click(focus);return;}}
  if(VK[e.key])e.preventDefault();
  const k=e.key.length===1?e.key:e.key==='Enter'?'\r':null;if(k)FORM.OnKeyPress(FORM,{get:()=>k,set(){}});
});
addEventListener('keyup',e=>{if(!closed)release(VK[e.key]||e.keyCode);});
function step(){clock+=TICK;for(const t of [...timers])if(timers.has(t)&&clock>=t.due){t.due=clock+t.Interval;t.OnTimer(t);}}
let last=null,owed=0;
function frame(now){
  if(last!==null)owed=Math.min(owed+now-last,250);last=now;
  while(owed>=TICK){owed-=TICK;step();}
  paint();requestAnimationFrame(frame);
}
(async()=>{
  const[l,b]=await Promise.all([fetch('layout.json').then(r=>r.json()),fetch('sprites.bin').then(r=>r.arrayBuffer()),
    ...['Regular','Bold'].map(v=>new FontFace('JPNarrow','url(fonts/LiberationSansNarrow-'+v+'.ttf)',{weight:v==='Bold'?'bold':'normal'}).load().then(f=>document.fonts.add(f)))]);
  L=l;blob=b;rtl.run();
  // a captionless form gets OnActivate once it is on screen
  FORM.OnActivate(FORM);
  paint();document.getElementById('load').remove();requestAnimationFrame(frame);
})().catch(e=>{document.getElementById('load').textContent='Could not load: '+e.message;});
})();
