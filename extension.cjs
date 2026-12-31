'use strict';
// Coverage is evaluated on the entire target grid, including uncovered cells.
// No tuning per turn. Use the benchmark's fixed defaults throughout.
const fs=require('node:fs'), path=require('node:path');
const {tifxyz,voluta,project}=require('./relay.cjs');
const {mapJob}=require('./map.cjs');
const {turns}=require('./map.cjs');
const {compare,add}=require('./concordance.cjs');
const {screen}=require('./screen.cjs');
const grids=[138,139,140,141,142,143,144], extra=grids.filter(n=>!turns.includes(n));
function build(data,work,tag){
  if(!['june','july','west'].includes(tag))throw Error('Unknown source');
  const p=path.join(data,tag);
  const lookup=project(tifxyz(p),fs.readFileSync(path.join(p,'ink.lum')));
  for(const t of tag==='west'?grids:extra){
    const mesh=voluta(path.join(data,'t'+t,'fine.bin.gz'));
    const r=mapJob(mesh,lookup);
    fs.writeFileSync(path.join(work,'t'+t+'-'+tag+'.bin'),r.data);
    console.log(tag,t,r.hits,r.valid);
  }
}
function summarize(data,work,dest){
  const all=[];
  for(const t of grids){
    const m=voluta(path.join(data,'t'+t,'fine.bin.gz'));
    const width=m.w-1,height=m.h-1,size=width*height;
    const input=['june','july','west'].map(key=>{
      const b=fs.readFileSync(path.join(work,'t'+t+'-'+key+'.bin'));
      if(b.length!==12*size)throw Error('Shape mismatch');
      const rows=new Array(size).fill(null);
      let hit=0;
      for(let i=0;i<size;i++)if(b[12*i+1]){
        hit++;rows[i]={score:b[12*i+2],d:b.readFloatLE(12*i+8)};
      }
      return {key,b,rows,hit};
    });
    const [a,b,c]=input;
    const [p,q]=a.hit>=b.hit?[a,b]:[b,a];
    let valid=0,pair=0,triple=0,addedHigh=0;
    const previous=Array(size);
    for(let i=0;i<size;i++){
      const e=a.b[i*12];
      if(e!==b.b[i*12]||e!==c.b[i*12])throw Error('Inconsistent validity');
      valid+=e;
      previous[i]=p.rows[i]??q.rows[i];
      if(previous[i])pair++;
      if(previous[i]||c.rows[i])triple++;
      if(!previous[i]&&c.rows[i]?.score>=128)addedHigh++;
    }
    const dual=compare(width,height,p.rows,q.rows);
    const third=compare(width,height,previous,c.rows);
    all.push({t,width,height,valid,primary:p.key,baseline:p.hit,june:a.hit,july:b.hit,
      pair,west:c.hit,triple,addedHigh,dual:dual.full,third:third.full,
      screenPair:screen(dual.full),screenThird:screen(third.full),offsets:dual.controls});
  }
  function pool(rows){
    const sum=k=>rows.reduce((s,row)=>s+row[k],0);
    const counts=Object.fromEntries(['valid','baseline','pair','west','triple','addedHigh'].map(k=>[k,sum(k)]));
    return {...counts,dual:add(rows.map(r=>r.dual)),third:add(rows.map(r=>r.third)),
      offsets:rows[0].offsets.map(({dx},i)=>({dx,...add(rows.map(r=>r.offsets[i]))}))};
  }
  const x={rows:all,initial:pool(all.filter(r=>turns.includes(r.t))),
    extension:pool(all.filter(r=>extra.includes(r.t))),all:pool(all)};
  fs.writeFileSync(path.join(dest,'extension.json'),JSON.stringify(x,null,2)+'\n');
  console.log(x.extension,x.all);
}
if(require.main===module){
  const [data,work,op,dest]=process.argv.slice(2);
  if(op==='report')summarize(data,work,dest);else build(data,work,op);
}
module.exports={build,summarize};
