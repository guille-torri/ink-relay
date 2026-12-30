'use strict';
// Apply the same transfer to another target in the same 2.4 µm scan.
// The first map wins ties in coverage. Keep both original projection records.
const fs=require('node:fs'), path=require('node:path');
const {tifxyz,voluta,project}=require('./relay.cjs');
const {mapJob}=require('./map.cjs');
const {render}=require('./report.cjs');

function transfer(targetPath,step,a,b,work) {
  const pitch=Number(step);
  if(!work || !(pitch>0 && Number.isFinite(pitch)))
    throw Error('node render.cjs TARGET PITCH SOURCE_A SOURCE_B NEW_OUTPUT_DIRECTORY');
  const mesh=targetPath.endsWith('.bin.gz')?voluta(targetPath):tifxyz(targetPath);
  fs.mkdirSync(work);
  function run(dir,tag){
    const src=tifxyz(dir);
    if(Math.max(src.w,src.h)*20/8>65536) throw Error('Source image exceeds UInt16 index range');
    const lookup=project(src,fs.readFileSync(path.join(dir,'ink.lum')));
    const result=mapJob(mesh,lookup,null,pitch);
    fs.writeFileSync(path.join(work,'target-'+tag+'.bin'),result.data);
    return result.hits;
  }
  // Use the benchmark's two internal file labels for compatibility with render().
  const june=run(a,'june'), july=run(b,'july');
  const primary=june>=july?'june':'july';
  const meta=render(work,'target',mesh.w-1,mesh.h-1,primary);
  const details={...meta,pitch,inputs:{june:a,july:b},matched:{june,july}};
  fs.writeFileSync(path.join(work,'target.json'),JSON.stringify(details,null,2)+'\n');
  return details;
}
if(require.main===module)console.log(transfer(...process.argv.slice(2)));
module.exports={transfer};
