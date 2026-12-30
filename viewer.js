'use strict';
const el=id=>document.getElementById(id);
const pick=el('area'), stage=el('stage'), note=el('note');
const maps=[el('first'),el('both')], cache=new Map();
const comma=n=>n.toLocaleString('en-US');
let active, revision=0;
const captions={
  line:'The second map extends coverage to the left.',
  lower:'The second map fills gaps on the right.',
  upper:'Small gaps close between larger patches.',
  outside:'Here the July map covers more of the full turn.',
  wide:'Very little changes here. Only 47 display samples are added.'
};
function load(name){
  if(!cache.has(name)){
    const img=new Image();
    img.src=''+name+'.png';
    cache.set(name,img.decode().then(()=>{
      const tmp=document.createElement('canvas');
      const w=tmp.width=img.naturalWidth,h=(tmp.height=img.naturalHeight)/2;
      if(!w||!Number.isInteger(h))throw Error('Image size');
      const g=tmp.getContext('2d');
      g.drawImage(img,0,0);
      const rgba=g.getImageData(0,0,w,h*2).data;
      const f=new Uint8Array(w*h),v=new Uint8Array(w*h);
      for(let i=0;i<f.length;i++){
        v[i]=rgba[i*4];
        f[i]=rgba[(w*h+i)*4];
      }
      return {name,w,h,f,v};
    }));
  }
  return cache.get(name);
}
function summary(){
  if(!active)return;
  const {name,f}=active;
  const count=f.reduce((n,c)=>n+!!(c&8),0);
  note.textContent=el('conflict').checked
    ?comma(count)+' display samples disagree at the 128/255 cutoff. The primary score stays in place.'
    :captions[name];
}
function paint(){
  if(!active)return;
  const {w,h,v,f,name}=active;
  const july=name==='outside';
  el('one').textContent=july?'July map':'June map';
  el('two').textContent=july?'July + June':'June + July';
  const show=el('added').checked, warn=el('conflict').checked;
  maps.forEach((canvas,j)=>{
    canvas.width=w;canvas.height=h;
    const g=canvas.getContext('2d'), out=g.createImageData(w,h), rgb=out.data;
    for(let i=0;i<w*h;i++){
      const flag=f[i], present=flag&(j?3:1), offset=i*4, k=v[i]/255;
      let r=198,green=201,b=198;
      if(present){
        r=251-k*237;green=249-k*228;b=242-k*222;
        if(j&&show&&(flag&2)){r=160-k*160;green=227-k*164;b=201-k*151;}
        if(j&&warn&&(flag&8)){r=255-k*120;green=184-k*155;b=143-k*132;}
      }
      rgb[offset]=r;rgb[offset+1]=green;rgb[offset+2]=b;rgb[offset+3]=255;
    }
    g.putImageData(out,0,0);
  });
  summary();
}
async function select(){
  const run=++revision;
  stage.setAttribute('aria-busy','true');
  stage.classList.remove('inspect');
  el('fail').hidden=true;
  try{
    const data=await load(pick.value);
    if(run!==revision)return;
    active=data;stage.hidden=false;paint();
  }catch(e){
    if(run!==revision)return;
    cache.delete(pick.value);active=null;stage.hidden=true;
    note.textContent='';el('fail').hidden=false;
  }finally{if(run===revision)stage.setAttribute('aria-busy','false');}
}
pick.onchange=select;
el('prev').onclick=()=>step(-1);
el('next').onclick=()=>step(1);
function step(n){
  const count=pick.options.length;
  pick.selectedIndex=(pick.selectedIndex+n+count)%count;
  select();
}
el('added').onchange=el('conflict').onchange=paint;
for(const canvas of maps){
  canvas.onpointermove=e=>{
    if(!active||e.pointerType==='touch')return;
    const {w,h,v,f,name}=active;
    const box=canvas.getBoundingClientRect();
    const a=(e.clientX-box.left)/box.width, b=(e.clientY-box.top)/box.height;
    const x=Math.floor(a*w), y=Math.floor(b*h);
    if(x<0||x>=w||y<0||y>=h)return;
    stage.style.setProperty('--x',a*100+'%');
    stage.style.setProperty('--y',b*100+'%');
    stage.classList.add('inspect');
    const i=x+w*y, flag=f[i];
    const origin=name==='outside'?['July','June']:['June','July'];
    const source=flag&1?origin[0]:origin[1];
    note.textContent=flag&3
      ? source+' · '+v[i]+'/255'+(flag&2?' · added':flag&8?' · maps disagree':flag&4?' · both maps':' · primary only')
      :flag&16?'No map passed the match criteria.':'Outside eligible geometry.';
  };
  canvas.onpointerleave=()=>{stage.classList.remove('inspect');summary();};
}
select();
