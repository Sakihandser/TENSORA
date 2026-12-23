'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {meshKey,sameMesh}=require('../studies/mesh-key');

test('mesh transfers check node order, connectivity and source dimension',()=>{
  const m={dimension:2,coords:[[0,0],[1,0],[1,1],[0,1]],elements:[[0,1,2],[0,2,3]]};
  const legacy={dimension:2,nodeCount:4,geometry:{nodes:m.coords,triangles:[[2,0,1],[3,2,0]]}};
  const current={dimension:2,nodeCount:4,meshKey:meshKey(m)};
  for(const run of [legacy,current]){
    assert.ok(sameMesh(m,run));
    assert.ok(!sameMesh({...m,elements:[[0,1,3],[1,2,3]]},run));
    assert.ok(!sameMesh({...m,coords:m.coords.slice().reverse()},run));
    assert.ok(!sameMesh(m,{...run,nodeCount:3}));
    assert.ok(!sameMesh({...m,dimension:3},run));
  }
  assert.ok(!sameMesh({...m,dimension:3},{dimension:3,nodeCount:4}));
  const slab={...current,analysis:'explicit',nodeCount:11,geometry:{trianglesPerCell:2}};
  assert.ok(sameMesh(m,slab));
  assert.ok(!sameMesh(m,{...slab,meshKey:null}));
});
