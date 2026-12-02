'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const DS=require('../dynamics-settings');
const {fromPayload}=require('../dynamics-model');
const {buildDecks}=require('../dynamics-explicit');
const {runDynamics}=require('../dynamics-runner');
const {planeModel,solidPayload}=require('./helpers/dynamics-models');

const settings=overrides=>DS.normalize({analysis:'explicit',planeMode:1,...overrides});
const bar2d=()=>({model:planeModel([{n:[4,2],size:[0.1,0.05]}],{id:'bar',name:'Bar',E:1e7,nu:0.25,rho:1000})});
const bar3d=()=>({solid:solidPayload([{n:[4,2,2],size:[0.1,0.05,0.05]}],{id:'bar',name:'Bar',elasticModulus:0.01,poissonRatio:0.25,density:1000})});

test('older explicit inputs use automatic stable stepping and the default distortion ratio',()=>{
  const s=settings({});
  assert.equal(s.explicitTimeStep,0);
  assert.equal(s.deleteDistorted,true);
  assert.equal(s.minVolumeRatio,0.1);
  for(const ratio of [0,-1,1,1.1,NaN])assert.throws(()=>settings({minVolumeRatio:ratio}),/体积比/);
  for(const dt of [-1,Infinity,0.006])assert.throws(()=>settings({explicitTimeStep:dt}),/时间步上限/);
  assert.throws(()=>settings({minTimeStep:0.0002,explicitTimeStep:0.0001}),/质量缩放/);
  assert.equal(settings({explicitTimeStep:1e-5,minTimeStep:1e-5}).minTimeStep,1e-5);
});

test('reference, maximum and minimum steps and the extended deletion criteria are validated',()=>{
  const s=settings({});
  assert.equal(s.initialTimeStep,0);
  assert.equal(s.minStepAction,'mass');
  assert.equal(s.maxVolumeRatio,0);
  assert.equal(s.maxAspectRatio,0);
  assert.equal(settings({minStepAction:'bogus'}).minStepAction,'mass');
  assert.throws(()=>settings({initialTimeStep:-1e-7}),/参考时间步/);
  assert.throws(()=>settings({initialTimeStep:2e-6,explicitTimeStep:1e-6}),/参考时间步不能大于最大时间步/);
  assert.throws(()=>settings({initialTimeStep:1e-7,minTimeStep:2e-7}),/参考时间步不能小于最小时间步/);
  assert.equal(settings({initialTimeStep:1e-7,minTimeStep:2e-7,minStepAction:'delete'}).minTimeStep,2e-7);
  assert.throws(()=>settings({minTimeStep:2e-6,explicitTimeStep:1e-6,minStepAction:'stop'}),/最小时间步不能大于最大时间步/);
  for(const value of [0.5,1,-2])assert.throws(()=>settings({maxVolumeRatio:value}),/最大体积比/);
  for(const value of [0.5,1])assert.throws(()=>settings({maxAspectRatio:value}),/最大长宽比/);
  const off=settings({deleteDistorted:false,maxVolumeRatio:3,maxAspectRatio:20});
  assert.equal(off.maxVolumeRatio,0);assert.equal(off.maxAspectRatio,0);
});

test('OpenCourant aspect ratio of a regular tetrahedron is one and the threshold must exceed the mesh',()=>{
  const Deletion=require('../element-deletion');
  const regular=[[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]];
  assert.ok(Math.abs(Deletion.tetAspectRatio(regular)-1)<0.01);
  const flat=[[0,0,0],[1,0,0],[0,1,0],[0.3,0.3,0.02]];
  assert.ok(Deletion.tetAspectRatio(flat)>3);
  assert.throws(()=>Deletion.checkAspect(2,2),/须大于网格初始最大长宽比/);
  Deletion.checkAspect(5,2);
  const listing=['','THE FOLLOWING SOLID ELEMENTS WILL BE DELETED BY MINIMUM VOLUME RATIO','','      12   9.0000000000000E-02','      13   8.0000000000000E-02','',
    ' -- DELETE SOLID ELEMENTS          7',' -- DELETE SOLID ELEMENTS          7',' ZERO OR NEGATIVE VOLUME : DELETE 3D-ELEMENT NB         9'].join('\n');
  assert.deepEqual(Deletion.deletionReasons(listing),{minVolume:2,maxVolume:0,aspect:0,collapse:0,timeStep:1,negativeVolume:1});
  assert.equal(Deletion.describeReasons({minVolume:2,timeStep:1}),'最小体积比 2 · 单元时间步过小 1');
});

for(const [dim,bar] of [[2,bar2d],[3,bar3d]]){
  test(`${dim}D Engine cards follow the reference step and the minimum-step action`,()=>{
    const model=fromPayload(bar());
    const del=buildDecks(model,settings({initialTimeStep:1e-8,explicitTimeStep:1e-6,minTimeStep:1e-9,minStepAction:'delete',maxVolumeRatio:4,maxAspectRatio:dim===3?50:0}));
    assert.match(del.engine,/\/DTIX\n1e-8 0.000001\n/);
    assert.match(del.engine,/\/DT\/NODA\/CST\/0\n0.67 0\n/);
    assert.match(del.engine,/\/DT\/BRICK\/DEL\n0.67 1e-9\n/);
    assert.equal(del.meta.minTimeStep,0);
    assert.equal(del.meta.minStepAction,'delete');
    const line=del.starter.match(/^#.*\bvdef_min\b.*\n([^\n]+)/m)[1];
    assert.equal(Number(line.slice(40,60)),4);
    assert.equal(Number(line.slice(60,80)),dim===3?50:0);
    const stop=buildDecks(model,settings({minTimeStep:1e-9,minStepAction:'stop'}));
    assert.match(stop.engine,/\/DT\/BRICK\/STOP\n0.67 1e-9\n/);
    assert.doesNotMatch(stop.engine,/\/DTIX/);
    const mass=buildDecks(model,settings({minTimeStep:1e-9}));
    assert.match(mass.engine,/\/DT\/NODA\/CST\/0\n0.67 1e-9\n/);
    assert.doesNotMatch(mass.engine,/\/DT\/BRICK/);
    if(dim===3)assert.throws(()=>buildDecks(model,settings({maxAspectRatio:1.01})),/须大于网格初始最大长宽比/);
  });

  test(`${dim}D OpenCourant starts from the reference step and deletes elements below the minimum step`,async t=>{
    const runsDirectory=await fs.mkdtemp(path.join(os.tmpdir(),'tensora-dyn-minstep-'));
    t.after(()=>fs.rm(runsDirectory,{recursive:true,force:true,maxRetries:3}));
    // The soft bar (P-wave speed about 110 m/s) hits the wall at 80 m/s, so the element
    // steps next to the wall fall well below half of the initial stable step.
    const end=0.001;
    const probe=buildDecks(fromPayload(bar()),settings({}));
    const stable=probe.meta.stableStepEstimate,initial=stable/20;
    const result=await runDynamics({...bar(),settings:settings({
      explicitEndTime:end,explicitFrames:11,initialTimeStep:initial,minTimeStep:stable/2,minStepAction:'delete',deleteDistorted:false,
      walls:[{point:[0.101,0,0],normal:[-1,0,0]}],bodies:{1:{velocity:[80,0,0]}},threads:1
    })},{runsDirectory});
    const run=path.join(runsDirectory,result.runId);
    const engine=await fs.readFile(path.join(run,'dyn_0001.rad'),'latin1');
    assert.match(engine,/\/DT\/BRICK\/DEL/);
    const log=await fs.readFile(path.join(run,'dyn_0001.out'),'latin1');
    assert.match(log,/DELETE SOLID ELEMENTS/);
    assert.ok(result.meta.deletionReasons.timeStep>0,JSON.stringify(result.meta.deletionReasons));
    assert.ok(result.meta.deletedCount>0&&result.meta.deletedCount<result.meta.solverElementCount);
    assert.equal(result.completed,true,result.termination?.message);
    const solverLog=await fs.readFile(path.join(run,'solver.log'),'latin1');
    const first=Number(solverLog.match(/NC=\s*0\s+T=\s*[-+\d.E]+\s+DT=\s*([-+\d.E]+)/)?.[1]);
    assert.ok(first>0&&first<=initial*1.0001,`first step ${first} vs reference ${initial}`);
  });
}

for(const [dim,bar] of [[2,bar2d],[3,bar3d]]){
  test(`${dim}D solid properties, contact and Engine reflect independent step and erosion controls`,()=>{
    const model=fromPayload(bar());
    const deck=buildDecks(model,settings({selfContact:true,minVolumeRatio:0.22,explicitTimeStep:1e-7}));
    function volumeRatio(starter){
      const line=starter.match(/^#.*\bvdef_min\b.*\n([^\n]+)/m)[1];
      return Number(line.slice(20,40));
    }
    function contactDeletion(starter){
      const line=starter.match(/^# grnod_id.*\n([^\n]+)/m)[1];
      return Number(line.slice(70,80));
    }
    assert.equal(volumeRatio(deck.starter),0.22);
    assert.equal(contactDeletion(deck.starter),2);
    assert.match(deck.engine,/\/NEGVOL\/DEL\n/);
    assert.match(deck.engine,/\/DTIX\n0 1e-7\n/);
    assert.match(deck.engine,/\/DT\/NODA\/CST\/0\n0.67 0\n/);
    assert.equal(deck.meta.timeStepEstimate,1e-7);
    const off=buildDecks(model,settings({selfContact:true,deleteDistorted:false}));
    assert.equal(volumeRatio(off.starter),0);
    assert.equal(contactDeletion(off.starter),0);
    assert.doesNotMatch(off.engine,/\/NEGVOL|\/DTIX/);
  });

  test(`${dim}D OpenCourant continues wall impact after solid deletion and respects the step cap`,async t=>{
    const runsDirectory=await fs.mkdtemp(path.join(os.tmpdir(),'tensora-dyn-controls-'));
    t.after(()=>fs.rm(runsDirectory,{recursive:true,force:true,maxRetries:3}));
    const end=0.001,step=1e-5;
    const result=await runDynamics({...bar(),settings:settings({
      explicitEndTime:end,explicitFrames:11,explicitTimeStep:step,minVolumeRatio:0.95,
      walls:[{point:[0.101,0,0],normal:[-1,0,0]}],bodies:{1:{velocity:[20,0,0]}},threads:1
    })},{runsDirectory});
    const log=await fs.readFile(path.join(runsDirectory,result.runId,'dyn_0001.out'),'latin1');
    assert.match(log,/DELETED BY MINIMUM VOLUME RATIO/);
    assert.equal(result.completed,true,result.termination?.message);
    assert.ok(result.frames.at(-1).value>=end-step);
    assert.ok(result.meta.cycles>=Math.floor(end/step));
    const deleted=result.frames.flatMap(frame=>frame.newlyDeleted||[]);
    assert.equal(deleted.length,result.meta.deletedCount);
    assert.equal(new Set(deleted).size,deleted.length);
    assert.ok(deleted.length>0&&deleted.length<result.meta.solverElementCount);
    assert.ok(result.meta.sampledTimeStepRange[0]>0);
    assert.ok(result.meta.sampledTimeStepRange[1]<=step*(1+1e-6));
    const solverLog=await fs.readFile(path.join(runsDirectory,result.runId,'solver.log'),'latin1');
    const steps=[...solverLog.matchAll(/\bDT=\s*([-+\d.E]+)/g)].map(m=>Number(m[1]));
    assert.ok(steps.length>0);
    assert.ok(steps.every(dt=>dt<=step*(1+1e-6)),JSON.stringify(steps));
  });
}
