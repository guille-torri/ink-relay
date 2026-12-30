'use strict';
// Outputs a numeric report, flat 8-bit maps and a PNG contact stack for each
// illustrative crop. The VOLUTA score is read for evaluation only.
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib');
const assert=require('node:assert/strict');
const {turns,crops,unpack}=require('./map.cjs');
const {voluta,merge}=require('./relay.cjs');
const {evaluate,pool}=require('./evaluate.cjs');

function u32(n){const b=Buffer.alloc(4);b.writeUInt32BE(n);return b;}
function block(type,payload){
  const raw=Buffer.concat([Buffer.from(type),payload]);
  return Buffer.concat([u32(payload.length),raw,u32(z.crc32(raw))]);
}
function png(w,h,get){
  const bytes=Buffer.alloc(h*(w+1));
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)bytes[y*(w+1)+x+1]=get(x,y);
  const header=Buffer.concat([u32(w),u32(h),Buffer.from([8,0,0,0,0])]);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),block('IHDR',header),
    block('IDAT',z.deflateSync(bytes,{level:9})),block('IEND',Buffer.alloc(0))]);
}

function render(work,name,width,height,primary,out) {
  const A=unpack(work,name,primary),B=unpack(work,name,primary==='june'?'july':'june');
  const size=width*height;
  assert(A.valid.equals(B.valid)&&A.valid.length===size);
  const scores=Buffer.alloc(size),flags=Buffer.alloc(size);
  let before=0,extra=0,valid=0,conflicts=0;
  for(let i=0;i<size;i++){
    const {data,source,overlap,conflict}=merge(A.rows[i],B.rows[i]);
    if(A.valid[i]){flags[i]|=16;valid++;}
    if(!data)continue;
    scores[i]=data.score;
    flags[i]|=source|(overlap?4:0)|(conflict?8:0);
    if(conflict) conflicts++;
    if(source===1)before++;else extra++;
  }
  fs.writeFileSync(path.join(work,name+'.u8'),scores);
  fs.writeFileSync(path.join(work,name+'.mask'),flags);
  if(out){
    const file=png(width,height*2,(x,y)=>{
      const i=x+(y%height)*width;
      return y<height?scores[i]:flags[i];
    });
    fs.writeFileSync(path.join(out,name+'.png'),file);
  }
  return {name,width,height,primary,valid,before,extra,conflicts};
}
function report(data,work,out){
  fs.mkdirSync(out,{recursive:true});
  const results=[],examples=[],settings=[[30,128],[15,128],[30,96],[30,160]];
  for(const turn of turns){
    const name='t'+turn,dir=path.join(data,name),mesh=voluta(path.join(dir,'fine.bin.gz'));
    const w=mesh.w-1,h=mesh.h-1,ink=fs.readFileSync(path.join(dir,'ink.lum'));
    assert.equal(ink.length,16*mesh.w*mesh.h);
    const a=unpack(work,name,'june'),b=unpack(work,name,'july');
    assert(a.valid.equals(b.valid));
    const ref=new Uint8Array(w*h);ref.valid=a.valid;
    // VOLUTA's viewer JPEG stores dark ink on white, whereas VC ds8 JPEGs
    // store bright predictions on black. Orient both to high = more ink.
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)ref[x+y*w]=255-ink[4*x+2+(4*y+2)*4*mesh.w];
    const rows=settings.map(([limit,t])=>({width:w,height:h,...evaluate(turn,w,h,a.rows,b.rows,ref,limit,t)}));
    const r=rows[0];
    const run=render(work,name,w,h,r.primary);
    assert(run.before===r.baseline&&run.extra===r.extra&&run.conflicts===r.disagree);
    results.push(rows);
    for(const c of crops.filter(c=>c.turn===turn)){
      const example=render(work,c.name,c.w,c.h,r.primary,out);
      examples.push({...example,turn});
    }
  }
  const reports=settings.map((_,i)=>{
    const individual=results.map(a=>a[i]);
    return {individual,pooled:pool(individual)};
  });
  fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({reports,examples},null,2)+'\n');
  console.log(reports[0].pooled);
}
if(require.main===module)report(...process.argv.slice(2));
module.exports={render,png,report};
