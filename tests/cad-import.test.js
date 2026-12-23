'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const path=require('node:path');
const fs=require('node:fs');
const os=require('node:os');
const {execFileSync}=require('node:child_process');
const {PYTHON}=require('../studies/process');
const {readDrawing,drawingKind,FILE_LIMIT,status}=require('../cad-import');
const {build,drawingUnit}=require('../src/core/cad-geometry');
const plate=path.resolve(__dirname,'../examples/cad/plate.dxf');

test('CAD reader rejects invalid or oversized data before invoking a converter',async()=>{
  assert.equal(drawingKind(Buffer.from('AC1032')),'dwg');
  assert.equal(drawingKind(Buffer.from('AutoCAD Binary DXF')),'dxf');
  await assert.rejects(readDrawing(Buffer.alloc(0)),/为空/);
  await assert.rejects(readDrawing(Buffer.from('not CAD')),/无法识别/);
  await assert.rejects(readDrawing({length:FILE_LIMIT+1}),{statusCode:413});
});

test('CAD layer overrides, unit conversion, reversed duplicates and overlapping lines',()=>{
  const data={units:1,curves:[[0,0,'line',10,0,12,0],[0,0,'line',12,0,10,0],[0,0,'line',11,0,13,0],[1,1,'line',10,0,10,1]]};
  assert.equal(drawingUnit(data),'in');
  const out=build(data,{origin:'zero',layers:['auto','skip']});
  assert.equal(out.curves.length,3);
  assert.equal(out.open.length,2);
  assert.equal(out.dropped,1);
  assert.ok(Math.abs(out.size[0]-3*.0254)<1e-10);
  assert.equal(out.bounds[0],0);
  assert.equal(build(data,{layers:['skip','outline']}).curves[0].construction,false);
  assert.equal(build(data,{layers:['skip','auto']}).curves[0].construction,true);
  assert.equal(build(data,{layers:['skip','skip']}).curves.length,0);
});

test('CAD joins small gaps and retains distinct cubic curves sharing a midpoint',()=>{
  const data={units:6,curves:[[0,0,'line',0,0,1,0],[0,0,'line',1.00005,0,0,1],[0,0,'line',0,1,0,0]]};
  assert.equal(build(data).open.length,2);
  assert.equal(build(data,{tolerance:.0001}).open.length,0);
  const curves=[[0,0,'cubic',0,0,1,1,2,-1,3,0],[0,0,'cubic',0,0,1,-1,2,1,3,0]];
  assert.equal(build({units:6,curves}).curves.length,2);
});

test('ASCII and binary DXF preserve plate dimensions, circle arcs and construction geometry',
  {skip:!status().dxf},async t=>{
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tensora-dxf-test-'));
    t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
    const binary=path.join(dir,'plate.dxf');
    execFileSync(PYTHON,['-B','-c',"import sys;sys.path.append(sys.argv[1]);import ezdxf;d=ezdxf.readfile(sys.argv[2]);d.header['$ACADVER']='AC1015';d.dxfversion='AC1015';d.saveas(sys.argv[3],fmt='bin')",path.resolve(__dirname,'../third_party/ezdxf/site-packages'),plate,binary],{windowsHide:true});
    for(const file of [plate,binary]){
      const data=await readDrawing(fs.readFileSync(file)),out=build(data);
      assert.equal(data.units,4);
      assert.equal(data.failed,0);
      assert.deepEqual(out.size,[.2,.1]);
      assert.equal(out.curves.filter(c=>c.type==='arc').length,4);
      assert.equal(out.curves.filter(c=>c.construction).length,1);
      assert.deepEqual(out.open,[]);
    }
  });
