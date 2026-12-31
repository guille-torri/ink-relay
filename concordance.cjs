'use strict';
// For all common cells hide the primary response. Predict it with the other
// source and evaluate the result only after freezing both geometry maps.
// This tests cross-map agreement. Both maps derive from one CT and model.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {turns,unpack}=require('./map.cjs');
const delta=[-16,-8,0,8,16];
function empty(){return {hh:0,hl:0,lh:0,ll:0};}
function note(a,truth,pred){
  a[truth?(pred?'hh':'hl'):(pred?'lh':'ll')]++;
}
function metric({hh,hl,lh,ll}){
  const rate=(a,b)=>b?a/b:null;
  return {hh,hl,lh,ll,n:hh+hl+lh+ll,recall:rate(hh,hh+hl),precision:rate(hh,hh+lh),
    fpr:rate(lh,lh+ll),dice:rate(2*hh,2*hh+hl+lh),accuracy:rate(hh+ll,hh+hl+lh+ll)};
}
function compare(w,h,primary,donor,cut=128,limit=30){
  assert.equal(primary.length,w*h);
  assert.equal(donor.length,w*h);
  const full=empty(),shifts=delta.map(empty);
  const ok=v=>v&&v.d<=limit;
  for(let i=0;i<w*h;i++){
    if(!ok(primary[i])||!ok(donor[i]))continue;
    const x=i%w, prediction=donor[i].score>=cut;
    const same=delta.every(dx=>x+dx>=0&&x+dx<w&&ok(donor[i+dx]));
    const hidden=primary[i].score>=cut;
    note(full,hidden,prediction);
    if(same)delta.forEach((dx,j)=>note(shifts[j],hidden,donor[i+dx].score>=cut));
  }
  return {full:metric(full),controls:shifts.map((r,j)=>({dx:delta[j],...metric(r)}))};
}
function add(list){
  const c=empty();
  for(const r of list)for(const k of Object.keys(c)) c[k]+=r[k];
  return metric(c);
}
function run(work,output){
  const manifest=JSON.parse(fs.readFileSync(path.join(output,'results.json')));
  const tests=manifest.reports.map(({individual,pooled})=>{
    const {threshold,limit}=pooled;
    const rows=individual.map(({turn,width,height,primary,overlap,disagree,bothHigh})=>{
      assert(turns.includes(turn));
      const a=unpack(work,'t'+turn,primary),b=unpack(work,'t'+turn,primary==='june'?'july':'june');
      const r=compare(width,height,a.rows,b.rows,threshold,limit);
      assert.equal(r.full.n,overlap);assert.equal(r.full.hh,bothHigh);assert.equal(r.full.hl+r.full.lh,disagree);
      return {turn,primary,...r};
    });
    const full=add(rows.map(r=>r.full));
    const controls=delta.map((dx,i)=>({dx,...add(rows.map(r=>r.controls[i]))}));
    return {threshold,limit,full,controls,rows};
  });
  fs.writeFileSync(path.join(output,'concordance.json'),JSON.stringify({tests},null,2)+'\n');
  console.log(tests[0].full);
  console.table(tests[0].controls);
}
if(require.main===module)run(...process.argv.slice(2));
module.exports={compare,add};
