'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {compare,add}=require('./concordance.cjs');
const {screen}=require('./screen.cjs');
const hit=(score,d=30)=>({score,d});
test('Compare only matched locations and preserve the direction of the test',()=>{
  const a=[hit(129),hit(128),hit(0),hit(20),null,hit(1,31)];
  const b=[hit(140),hit(65),hit(125),hit(255),hit(255),hit(255)];
  const r=compare(6,1,a,b).full;
  assert.deepEqual([r.n,r.hh,r.hl,r.lh,r.ll],[4,1,1,1,1]);
  assert.equal(r.dice,.5);assert.equal(r.fpr,.5);
  assert.equal(compare(6,1,a,b,128,15).full.n,0);
});
test('Shifted controls cannot wrap rows or change the evaluated population',()=>{
  const a=Array(68).fill(hit(0)),b=a.slice();
  for(const i of [16,17,50,51])a[i]=b[i]=hit(255);
  b[0]=null;
  const {controls}=compare(34,2,a,b);
  assert(controls.every(c=>c.n===3));
  assert.equal(controls[2].dice,1);
  assert.equal(controls[4].dice,0);
});
test('Pool counts and reject blank, sparse and incompatible overlaps',()=>{
  const x={hh:24,hl:1,lh:2,ll:500},y={hh:0,hl:300,lh:80,ll:5000};
  assert.equal(screen(add([x])),'passed');
  assert.equal(screen(add([y])),'poor agreement');
  assert.equal(screen(add([x,y])),'poor agreement');
  assert.equal(screen(add([{hh:0,hl:0,lh:0,ll:10000}])),'insufficient evidence');
  assert.equal(screen(add([{hh:100,hl:0,lh:0,ll:0}])),'insufficient evidence');
});
