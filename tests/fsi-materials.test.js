'use strict';
// Structural cards of the fluid–structure module: values that reach the solvers and the strength check.
const test=require('node:test');
const assert=require('node:assert/strict');
const {applySolidCards,strengthRecorder}=require('../fsi-materials');

const model=()=>({dimension:2,nodes:[[0,0],[1,0],[0,1],[1,1],[2,0]],cells:[[0,1,2],[1,3,2],[1,4,3]],cellRoles:['solid','solid','fluid'],cellMaterials:['a','b',null],
  materials:{a:{name:'钢',E:2e11,nu:.26,density:7850},b:{name:'其他',E:1e9,nu:.3,density:1000}}});

test('a card, given in full or by id, replaces the base values and leaves other materials alone',async()=>{
  const request={model:model(),settings:{engine:'su2',solidCards:{a:'fsi-q345r'}}},{payload,cards}=await applySolidCards(request);
  assert.deepEqual(payload.model.materials.a,{name:'钢',E:201e9,nu:.3,density:7850});
  assert.deepEqual(payload.model.materials.b,request.model.materials.b);
  assert.equal(payload.settings.solidCards,undefined);
  assert.equal(request.model.materials.a.E,2e11,'the request itself is not changed');
  assert.equal(cards.get('a').name,'Q345R 容器钢板');
  await assert.rejects(applySolidCards({model:model(),settings:{solidCards:{a:'missing'}}}),/找不到流固耦合结构材料卡/);
  await assert.rejects(applySolidCards({model:model(),settings:{solidCards:{a:{id:'x',name:'x',values:{poissonRatio:.6}}}}}),/泊松比/);
});

test('3D materials keep GPa and only given values are replaced',async()=>{
  const solid={mesh:{tets:[]},settings:{materials:[{id:'a',name:'钢',elasticModulus:200,poissonRatio:.26,density:7850}],volumeMaterials:{}}};
  const {payload}=await applySolidCards({solid,settings:{solidCards:{a:{id:'x',name:'x',values:{elasticModulus:70}}}}});
  assert.deepEqual(payload.solid.settings.materials[0],{id:'a',name:'钢',elasticModulus:70,poissonRatio:.26,density:7850});
});

test('peak stress per material, compared with the allowable stress before the yield strength',async()=>{
  const {payload,cards}=await applySolidCards({model:model(),settings:{solidCards:{a:'fsi-q345r',b:{id:'y',name:'y',values:{yieldStrength:10}}}}});
  const recorder=strengthRecorder(payload,cards);
  recorder.add(Float32Array.of(50e6,900e6,900e6,5e6,NaN),0,0);
  recorder.add(Float32Array.of(94.5e6,0,0,20e6,NaN),1,.5);
  const [a,b]=recorder.result();
  assert.deepEqual([a.limitKind,a.peak,a.frame,a.time],['allowable',94.5e6,1,.5]);
  assert.ok(Math.abs(a.utilisation-.5)<1e-9);
  assert.deepEqual([b.limitKind,b.utilisation],['yield',2]);
  assert.equal(strengthRecorder(payload,new Map()).result(),undefined);
});
