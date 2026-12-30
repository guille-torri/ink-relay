'use strict';
// Geometry only. No target intensity enters project() or merge().
// Coordinates are in native voxel units of ONE scan; distances are in µm.
const fs = require('node:fs');
const path = require('node:path');
const {gunzipSync} = require('node:zlib');
const assert = require('node:assert/strict');

function tiff(file) {
  const b = fs.readFileSync(file);
  assert(b.readUInt32LE(0) === 0x002a4949, 'Expected little-endian classic TIFF');
  const offset = b.readUInt32LE(4), tags = {};
  for (let i=0; i<b.readUInt16LE(offset); i++) {
    const p = offset+2+12*i;
    if (b.readUInt32LE(p+4) !== 1) continue;
    const value = b.readUInt16LE(p+2) === 3 ? b.readUInt16LE(p+8) : b.readUInt32LE(p+8);
    tags[b.readUInt16LE(p)] = value;
  }
  const w=tags[256], h=tags[257], start=tags[273];
  assert(w && h && tags[258]===32 && tags[339]===3 && tags[259]===1 &&
    tags[279]===w*h*4 && (tags[277]??1)===1 && start%4===0 && start+w*h*4<=b.length,
    'Use a single uncompressed, aligned float32 strip per TIFF');
  return {w,h,values:new Float32Array(b.buffer,b.byteOffset+start,w*h)};
}

function tifxyz(dir) {
  const planes = ['x','y','z'].map(c=>tiff(path.join(dir,c+'.tif')));
  const {w,h} = planes[0];
  assert(planes.every(p=>p.w===w && p.h===h));
  return {w,h,axes:planes.map(p=>p.values)};
}

// Read the delta-coded fine mesh used by the VOLUTA Paris 4 viewer.
function voluta(file) {
  const b=gunzipSync(fs.readFileSync(file),{maxOutputLength:64*1024*1024});
  const h=b.readUInt16LE(0),w=b.readUInt16LE(2),n=h*w;
  assert.equal(b.length,4+7*n);
  const axes = [];
  for (let d=0; d<3; d++) {
    const a=new Int16Array(n);
    for (let i=0;i<n;i++) {
      const j=4+2*d*n+i, code=b[j]+256*b[j+n];
      let value=(code>>>1)^-(code&1);
      if(i%w) value+=a[i-1];
      if(i>=w) value+=a[i-w];
      if(i>=w && i%w) value-=a[i-w-1];
      a[i]=value;
    }
    axes.unshift(Float32Array.from(a,t=>4*t+1.5));
  }
  return {w,h,axes,mark:b.subarray(4+6*n)};
}

const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const length2=a=>dot(a,a);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const add=(a,b,s=1)=>[a[0]+s*b[0],a[1]+s*b[1],a[2]+s*b[2]];
const inside=t=>Math.max(0,Math.min(1,t));

function face(mesh,k,pitch) {
  const {w,h,axes,mark}=mesh;
  if(k<0 || k>=w*(h-1) || k%w===w-1) return null;
  const ids=[k,k+1,k+w,k+w+1];
  if(mark && ids.some(i=>mark[i]!==1)) return null;
  const [p,r,s,t]=ids.map(i=>[axes[0][i],axes[1][i],axes[2][i]]);
  if([p,r,s,t].some(q=>q.some(v=>!(v>0) || !Number.isFinite(v)))) return null;
  const a=add(r,p,-1), b=add(s,p,-1), c=add(t,s,-1), d=add(t,r,-1);
  if([a,b,c,d].some(e=>length2(e)<.25*pitch*pitch || length2(e)>2.25*pitch*pitch)) return null;
  const ab=add(c,a,-1);
  return {p,a,b,ab};
}

function at(f,u,v) {
  const du=add(f.a,f.ab,v), dv=add(f.b,f.ab,u);
  const point=add(add(f.p,du,u),f.b,v);
  return {point,du,dv,normal:cross(du,dv)};
}

function target(mesh,x,y,pitch=64) {
  const i=Math.floor(x),j=Math.floor(y);
  if(i<0 || j<0 || i>=mesh.w-1 || j>=mesh.h-1) return null;
  const f=face(mesh,i+mesh.w*j,pitch);
  if(!f) return null;
  const p=at(f,x-i,y-j);
  return length2(p.normal)>1e-8?p:null;
}

// Compact spatial hash. Hash collisions only cost comparisons; exact
// distances are checked against every node in the candidate lists.
function index(mesh,step=32) {
  const n=mesh.w*mesh.h,[x,y,z]=mesh.axes;
  const bits=Math.max(8,Math.min(24,Math.ceil(Math.log2(n/2))));
  const heads=new Int32Array(2**bits), links=new Int32Array(n);
  const hash=(i,j,k)=>(Math.imul(i,73856093)^Math.imul(j,19349663)^Math.imul(k,83492791))&(heads.length-1);
  for(let p=0;p<n;p++) if(x[p]>0 && y[p]>0 && z[p]>0) {
    const h=hash(Math.floor(x[p]/step),Math.floor(y[p]/step),Math.floor(z[p]/step));
    links[p]=heads[h]; heads[h]=p+1;
  }
  return ([a,b,c])=>{
    let best=step*step,hit=-1;
    const i=Math.floor(a/step),j=Math.floor(b/step),k=Math.floor(c/step);
    for(let u=i-1;u<=i+1;u++)for(let v=j-1;v<=j+1;v++)for(let t=k-1;t<=k+1;t++){
      for(let p=heads[hash(u,v,t)]-1;p>=0;p=links[p]-1){
        const d=(x[p]-a)**2+(y[p]-b)**2+(z[p]-c)**2;
        if(d<best){best=d;hit=p;}
      }
    }
    return hit;
  };
}

// Clamped Gauss-Newton fit on one bilinear face, starting at its centre.
function fit(f,query) {
  let u=.5,v=.5;
  for(let i=0;i<5;i++){
    const {point,du,dv,normal}=at(f,u,v);
    const residual=add(query.point,point,-1);
    const a=length2(du), b=dot(du,dv), c=length2(dv), det=a*c-b*b;
    if(det<1e-8) return null;
    if(i===4) return {u,v,d2:length2(residual),normal};
    const s=dot(du,residual),t=dot(dv,residual);
    u=inside(u+(c*s-b*t)/det); v=inside(v+(a*t-b*s)/det);
  }
}

// Use the nearest valid incident face, then reject a poor match. Never
// search farther along the normal for a stronger response.
function project(mesh,image,settings={}) {
  const {voxelUm=2.4,pitch=20,ds=8,origin=3.5,limit=30,angle=30}=settings;
  const W=mesh.w*pitch/ds,H=mesh.h*pitch/ds;
  assert(Number.isInteger(W)&&Number.isInteger(H)&&image.length===W*H);
  const nearest=index(mesh,Math.ceil(1.6*pitch)), minCos=Math.cos(angle*Math.PI/180);
  return query=>{
    if(!query) return null;
    const node=nearest(query.point);
    if(node<0) return null;
    let best=null;
    for(const j of [node,node-1,node-mesh.w,node-mesh.w-1]){
      const f=face(mesh,j,pitch);
      if(!f) continue;
      const r=fit(f,query);
      if(r && (!best || r.d2<best.d2)) best={...r,j};
    }
    if(!best) return null;
    const d=Math.sqrt(best.d2)*voxelUm;
    const cosine=Math.abs(dot(best.normal,query.normal))/Math.sqrt(length2(best.normal)*length2(query.normal));
    if(d>limit || !(cosine>=minCos)) return null;
    const x=Math.round(((best.j%mesh.w+best.u)*pitch-origin)/ds);
    const y=Math.round(((Math.floor(best.j/mesh.w)+best.v)*pitch-origin)/ds);
    if(x<0 || x>=W || y<0 || y>=H) return null;
    return {x,y,d,score:image[x+W*y]};
  };
}

// 'a' is the priority map. A score of zero is observed background and is
// never treated as a hole. Missing values stay null.
function merge(a,b,threshold=128) {
  const data=a??b;
  return {data,source:a?1:b?2:0,overlap:!!a&&!!b,
    conflict:!!a&&!!b&&((a.score>=threshold)!==(b.score>=threshold))};
}
module.exports={tiff,tifxyz,voluta,face,target,index,fit,project,merge};
