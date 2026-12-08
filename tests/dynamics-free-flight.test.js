'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {fromPayload}=require('../dynamics-model');
const {buildDecks}=require('../dynamics-explicit');
const {normalize}=require('../dynamics-settings');
const {runDynamics,readProbe}=require('../dynamics-runner');

function pair(){
  const nodes=[],elements=[];
  const add=(a,b,c)=>elements.push({elementNo:elements.length+1,node1:a,node2:b,node3:c,materialNo:1,elasticModulus:1e7,poissonRatio:.25,density:1000});
  for(const x of [0,.5]){
    const center=nodes.length+1;
    nodes.push({nodeNo:center,x,y:0});
    for(let ring=1;ring<=2;ring++)for(let i=0;i<24;i++){
      const angle=i*2*Math.PI/24,r=ring*.025;
      nodes.push({nodeNo:nodes.length+1,x:x+r*Math.cos(angle),y:r*Math.sin(angle)});
    }
    for(let i=0;i<24;i++){
      const a=center+1+i,b=center+1+(i+1)%24;
      add(center,a,b);add(a,a+24,b+24);add(a,b+24,b);
    }
  }
  return {nodes,elements,materials:[{id:'disc',materialNo:1,name:'Disc',density:1000}]};
}
const settings={analysis:'explicit',planeMode:1,bodies:{1:{velocity:[5,0,0]},2:{velocity:[-5,0,0]}},
  gravity:[0,-9.8,0],explicitEndTime:.046,explicitFrames:33,threads:1};

test('the first possible body or wall contact limits free flight under gravity',()=>{
  const model=fromPayload({model:pair()});
  const deck=overrides=>buildDecks(model,normalize({...settings,...overrides}));
  const two=deck({});
  assert.ok(two.flight.time>.039&&two.flight.time<.04);
  const floor=deck({walls:[{point:[0,-.054,0],normal:[0,1,0]}]});
  assert.ok(floor.flight.time>0&&floor.flight.time<Math.sqrt(2*.004/9.8));
  assert.ok(floor.flight.time<two.flight.time);
  assert.equal(deck({walls:[{point:[0,-.05,0],normal:[0,1,0]}]}).flight,null);
  assert.equal(deck({selfContact:true}).flight,null);
  assert.equal(deck({explicitTimeStep:.001}).flight,null);
  model.fixed[0]=1;
  assert.equal(deck({}).flight,null);
});

test('ballistic transfer preserves displacement, velocity, rebound and the energy history',async t=>{
  const runsDirectory=await fs.mkdtemp(path.join(os.tmpdir(),'tensora-flight-'));
  t.after(()=>fs.rm(runsDirectory,{recursive:true,force:true}));
  const model=pair(),run=overrides=>runDynamics({model,settings:{...settings,...overrides}},{runsDirectory});
  // This cap exceeds the natural stable step, giving a full explicit reference.
  const reference=await run({explicitTimeStep:.001}),fast=await run({});
  assert.ok(reference.completed,reference.termination?.message);
  assert.ok(fast.completed,fast.termination?.message);
  assert.equal(reference.meta.freeFlightTime,0);
  assert.equal(fast.frames.length,settings.explicitFrames);
  assert.ok(fast.meta.cycles<reference.meta.cycles/4);
  const probe=result=>readProbe(result.runId,'0,49',{runsDirectory});
  const a=await probe(fast),b=await probe(reference);
  for(let i=0;i<a.axis.length;i++){
    const time=a.axis[i];
    if(i)assert.ok(time>a.axis[i-1]);
    if(time>fast.meta.freeFlightTime+1e-12)break;
    assert.ok(Math.abs(a.values.ux[i][0]-5*time)<1e-5);
    assert.ok(Math.abs(a.values.uy[i][0]+4.9*time*time)<1e-5);
    assert.ok(Math.abs(a.values.vy[i][0]+9.8*time)<.001);
    assert.ok(a.values.vm[i][0]<1);
  }
  assert.ok(a.values.vx.at(-1)[0]<0&&a.values.vx.at(-1)[1]>0);
  const onset=result=>result.history.internal.x[result.history.internal.y.findIndex(y=>y>.1)];
  // The reference samples energy every 0.144 ms.
  assert.ok(Math.abs(onset(fast)-onset(reference))<.00015);
  for(const field of ['ux','uy','vx','vy']){
    const tolerance=field.startsWith('u')?.001:.12;
    for(let n=0;n<2;n++)assert.ok(Math.abs(a.values[field].at(-1)[n]-b.values[field].at(-1)[n])<tolerance,field);
  }
  const {kinetic,external}=fast.history;
  for(let i=0;i<kinetic.x.length&&kinetic.x[i]<=fast.meta.freeFlightTime;i++){
    const work=.5*fast.meta.mass*(9.8*kinetic.x[i])**2;
    assert.ok(Math.abs(kinetic.y[i]-(0.5*fast.meta.mass*25+work))<.01);
    assert.ok(Math.abs(external.y[i]-work)<.01);
  }
  assert.ok(Math.abs(external.y.at(-1)-reference.history.external.y.at(-1))<.1);
});

test('a run ending before contact retains the requested frame grid',async t=>{
  const runsDirectory=await fs.mkdtemp(path.join(os.tmpdir(),'tensora-flight-grid-'));
  t.after(()=>fs.rm(runsDirectory,{recursive:true,force:true}));
  for(const count of [2,5]){
    const end=.02;
    const result=await runDynamics({model:pair(),settings:{...settings,explicitEndTime:end,
      explicitFrames:count,postImpactRigid:true}},{runsDirectory});
    assert.ok(result.completed,result.termination?.message);
    assert.equal(result.frames.length,count);
    result.frames.forEach(({value},k)=>assert.ok(Math.abs(value-end*k/(count-1))<result.meta.stableStepEstimate*2));
  }
});

test('optional rigid flight between two floor impacts restores deformable contact',async t=>{
  const runsDirectory=await fs.mkdtemp(path.join(os.tmpdir(),'tensora-rebound-'));
  t.after(()=>fs.rm(runsDirectory,{recursive:true,force:true}));
  const model=pair();
  for(const e of model.elements)e.elasticModulus=1e8;
  const bouncing={...settings,explicitFrames:41,explicitEndTime:.245,
    bodies:{1:{velocity:[2,-1,0]},2:{velocity:[2,-1,0]}},walls:[{point:[0,-.06,0],normal:[0,1,0]}]};
  const run=overrides=>runDynamics({model,settings:{...bouncing,...overrides}},{runsDirectory});
  assert.equal(normalize(bouncing).postImpactRigid,false);
  const reference=await run({}),fast=await run({postImpactRigid:true});
  assert.ok(reference.completed,reference.termination?.message);
  assert.ok(fast.completed,fast.termination?.message);
  const impacts=result=>{
    const {x,y}=result.history.wall1;
    return x.filter((_,i)=>y[i]>10&&(!i||y[i-1]<=10));
  };
  const expected=impacts(reference),actual=impacts(fast);
  assert.equal(actual.length,2);
  assert.equal(expected.length,2);
  actual.forEach((time,i)=>assert.ok(Math.abs(time-expected[i])<.002));
  const [a,b]=fast.meta.rigidIntervals[0];
  assert.ok(a>actual[0]&&b<actual[1]&&b-a>.15);
  assert.equal(fast.meta.deletedCount,0);
  assert.equal(fast.frames.length,41);
  assert.ok(fast.frames.some(f=>f.rigidMotion&&f.stats.vmag[0]>0));
  assert.ok(!reference.frames.some(f=>f.rigidMotion));
  assert.ok(fast.meta.cycles<reference.meta.cycles/3);
});
