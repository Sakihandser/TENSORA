'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {fromPayload}=require('../dynamics-model');
const {geometry,frameFields,slabResultGeometry}=require('../dynamics-explicit');

test('a deleted slab corner removes one brick without suppressing its two neighbours',()=>{
  const model=fromPayload({model:{
    nodes:[[0,0],[1,0],[0,1]].map(([x,y],i)=>({nodeNo:10+i,x,y})),
    elements:[{elementNo:1,node1:10,node2:11,node3:12,materialNo:1,elasticModulus:1,poissonRatio:.25,density:1}]
  }});
  const g=geometry(model),deck={g,materials:new Map(),list:[]};
  const mesh=slabResultGeometry(g,model);
  assert.deepEqual(mesh.nodeNo.slice(0,3),[10,11,12]);
  assert.equal(mesh.nodes.length,7);
  assert.equal(mesh.triangles.length,6);
  // The converter may report elements in a different order than the card IDs.
  const array=values=>({values});
  const displacement=new Float32Array(3*g.coordinates.length);displacement[0]=Infinity;
  const vtk={pointData:{NODE_ID:array(g.coordinates.map((_,i)=>i+1)),Displacement:array(displacement)},cellData:{
    ELEMENT_ID:array([3,1,2]),EROSION_STATUS:array([1,0,1]),
    Stress:{width:9,values:Float32Array.from({length:27},(_,i)=>i%9===0?[4,100,2][Math.floor(i/9)]:0)}
  }};
  const deleted=new Uint8Array(3);
  const result=frameFields(vtk,deck,deleted);
  assert.deepEqual(result.newlyDeleted,[0]);
  assert.equal(result.peakDisplacement,0);
  assert.ok(Number.isNaN(result.fields.ux[0]));
  assert.deepEqual(Array.from(result.fields.sxx.slice(1,3)),[2,4]);
  assert.equal(result.fields.sxx[g.mesh.centroid[0]],3);
  const remainingTriangles=mesh.triangles.filter((_,i)=>Math.floor(i/mesh.trianglesPerCell)!==0);
  assert.ok(remainingTriangles.every(t=>!t.includes(0)));
  assert.equal(remainingTriangles.length,4);
  deleted[0]=1;
  assert.deepEqual(frameFields(vtk,deck,deleted).newlyDeleted,[]);
});

test('tetrahedron removal exposes the interior face to surface picking and cross sections',async()=>{
  const {liveTetSurfaces}=await import('../src/pages/solid3d-result-surfaces.js');
  const {cutTetrahedra}=await import('../src/pages/solid3d-sections.js');
  const mesh={nodes:[[0,0,0],[1,0,0],[0,1,0],[0,0,1],[0,0,-1]],
    tets:[[0,1,2,3],[0,2,1,4]],tetVolumes:['1','2'],surfaces:[{id:47,triangles:[[0,1,3]]}]};
  const visible=new Set(),deletion={count:1,first:[0,2],isDeleted:i=>i===1};
  const surfaces=liveTetSurfaces(mesh,deletion,visible),faces=surfaces.flatMap(s=>s.triangles);
  assert.equal(faces.length,4);
  assert.equal(surfaces.find(s=>s.id===47).triangles.length,1);
  assert.ok(faces.some(t=>t.slice().sort().join()==='0,1,2'));
  assert.ok(faces.every(t=>!t.includes(4)));
  assert.equal(liveTetSurfaces(mesh,deletion,visible),surfaces);
  assert.deepEqual(liveTetSurfaces(mesh,deletion,new Set(['1'])),[]);
  assert.equal(liveTetSurfaces(mesh,null,visible),mesh.surfaces);
  const cut=cutTetrahedra(mesh,[.2,0,0],[1,0,0],1e-10,visible,deletion);
  assert.deepEqual([...new Set(cut.elements)],[0]);
});
