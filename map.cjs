'use strict';
// node map.cjs data work june    (run once for each source)
// Run in separate processes to cap memory. Only target geometry is used.
const path=require('node:path'), fs=require('node:fs');
const {voluta,tifxyz,target,project}=require('./relay.cjs');
const turns=[138,140,141,142];
const crops=[
  {name:'upper',turn:140,w:860,h:173,x:1104,y:519,slope:.32},
  {name:'lower',turn:140,w:730,h:164,x:1090,y:665,slope:.30},
  {name:'line',turn:140,w:970,h:162,x:796,y:1115,slope:.253},
  {name:'outside',turn:141,w:670,h:300,x:1045,y:1570,slope:Math.tan(14.5*Math.PI/180),top:true},
  {name:'wide',turn:138,w:1030,h:222,x:1250,y:1390,slope:.12}
];
function walk(spec,mesh,callback){
  const {w,h,x,y,slope,top}=spec;
  const norm=Math.hypot(1,slope);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const v=top?j:j-h/2;
    const u=Math.round(x+(i-slope*v)/norm),t=Math.round(y+(i*slope+v)/norm);
    callback(i+j*w,u,t,target(mesh,u/4,t/4));
  }
}
// Record format: valid target, matched, score, reserved, source x/y,
// residual in µm. UInt16 + float32 fields are little-endian.
function mapJob(mesh,source,spec,pitch=64){
  const width=spec?spec.w:mesh.w-1,height=spec?spec.h:mesh.h-1;
  const data=Buffer.alloc(12*width*height);
  let valid=0,hits=0;
  function write(i,u,v,q){
    if(!q) return;
    const k=12*i; valid++;data[k]=1;
    const r=source(q);
    if(!r) return;
    hits++;data[k+1]=1;data[k+2]=r.score;
    data.writeUInt16LE(r.x,k+4);data.writeUInt16LE(r.y,k+6);
    data.writeFloatLE(r.d,k+8);
  }
  if(spec) walk(spec,mesh,write);
  else for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    write(i+j*width,i,j,target(mesh,i+.5,j+.5,pitch));
  }
  return {width,height,data,valid,hits};
}
function unpack(work,name,source){
  const buf=fs.readFileSync(path.join(work,name+'-'+source+'.bin'));
  const rows=Array(buf.length/12).fill(null),valid=Buffer.alloc(rows.length);
  for(let i=0;i<rows.length;i++){
    const k=12*i;
    valid[i]=buf[k];
    if(buf[k+1])rows[i]={score:buf[k+2],x:buf.readUInt16LE(k+4),y:buf.readUInt16LE(k+6),d:buf.readFloatLE(k+8)};
  }
  return {rows,valid};
}
if(require.main===module){
  const [data,work,source]=process.argv.slice(2);
  if(!['june','july'].includes(source))throw Error('node map.cjs data work june|july');
  fs.mkdirSync(work,{recursive:true});
  const dir=path.join(data,source);
  const lookup=project(tifxyz(dir),fs.readFileSync(path.join(dir,'ink.lum')));
  for(let turn of turns){
    const mesh=voluta(path.join(data,'t'+turn,'fine.bin.gz'));
    for(const spec of [null,...crops.filter(c=>c.turn===turn)]){
      const run=mapJob(mesh,lookup,spec),id=spec?spec.name:'t'+turn;
      fs.writeFileSync(path.join(work,id+'-'+source+'.bin'),run.data);
      console.log(source,id,'matched',run.hits,'of',run.valid);
    }
  }
}
module.exports={turns,crops,walk,mapJob,unpack};
