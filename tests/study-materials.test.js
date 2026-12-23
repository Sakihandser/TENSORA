'use strict';
// Material libraries of the study modules: shipped cards, bindings and the values that reach the solver model.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const Registry=require('../studies/registry');
const Library=require('../studies/material-library');
const Store=require('../studies/material-store');
const Model=require('../studies/model');
const Studies=require('../studies/runner');
const {applyMaterialBinding,normalizeMaterialPayload}=require('../server.js');
const {planeModel}=require('./helpers/dynamics-models');

const steel={id:'m',name:'steel',E:2e11,nu:0.3,rho:7850,thermalConductivity:50,specificHeat:460,thermalExpansion:12};

test('every study module ships a library of valid, sourced, bilingual cards',async()=>{
  const libraries=await Store.readAll();
  for(const m of Registry.LIBRARIES){
    const {materials}=libraries[m.id];
    assert.ok(materials.length>=9,`${m.id}: ${materials.length} cards`);
    for(const card of materials){
      assert.ok(card.nameEn&&card.source,`${card.id} needs an English name and a source`);
      assert.ok(card.sourceEn||!/[\u3400-\u9fff]/u.test(card.source),`${card.id} needs an English source`);
      assert.ok(card.basis!=='user',card.id);
      if(card.basis!=='typical')assert.ok(card.sourceUrl,`${card.id} needs a link to its source`);
      const essential=(m.material||[]).filter(f=>f.essential).map(f=>f.key);
      if(essential.length)assert.ok(essential.some(key=>card.values[key]!==undefined),`${card.id} lacks ${essential}`);
    }
  }
  const window={};new Function('window',await fs.readFile(path.join(Store.HOME,'library.js'),'utf8'))(window);
  assert.deepEqual(window.STUDY_MATERIAL_LIBRARIES,libraries,'offline copy');
});

test('shipped bindings point to existing cards',async()=>{
  const libraries=await Store.readAll(),{materials}=normalizeMaterialPayload(JSON.parse(await fs.readFile(path.join(__dirname,'../materials/materials.json'),'utf8')));
  for(const id of Registry.LIBRARY_IDS){
    const {active,list}=Library.bindingKeys(id),known=new Set(Library.bindable(id,libraries[id].materials).map(c=>c.id));
    for(const m of materials){
      for(const card of m[list])assert.ok(known.has(card),`${m.id}: ${card}`);
      assert.ok(!m[active]||m[list].includes(m[active]));
    }
  }
});

test('study cards bind like the other specialty libraries; acoustic media do not',async()=>{
  const cards=(await Store.read('creep')).materials;
  const base={...normalizeMaterialPayload({materials:[{id:'a',name:'钢'}]}),creepMaterials:cards};
  let next=applyMaterialBinding(base,{library:'creep',materialId:'a',cardId:'creep-304',action:'bind'});
  assert.equal(next.materials[0].creepMaterialId,'creep-304');
  next=applyMaterialBinding(next,{library:'creep',materialId:'a',cardId:'creep-316',action:'activate'});
  assert.deepEqual([next.materials[0].creepMaterialId,next.materials[0].creepMaterialIds],['creep-316',['creep-304','creep-316']]);
  assert.throws(()=>applyMaterialBinding(next,{library:'creep',materialId:'a',cardId:'x',action:'bind'}),/找不到所选高温蠕变材料卡/);
  assert.ok(!Library.bindable('acoustic',(await Store.read('acoustic')).materials).some(c=>c.category==='medium'));
});

test('cards are validated; own values take precedence over the card, the card over the base material',()=>{
  const card={id:'x-1',name:'测试',category:'other',values:{creepA:1e-20,creepN:6,elasticModulus:150}};
  assert.equal(Library.entry('creep',card).basis,'user');
  assert.throws(()=>Library.entry('creep',{...card,values:{creepN:-1}}),/应力指数/);
  assert.throws(()=>Library.entry('creep',{...card,values:{}}),/没有任何参数/);
  assert.throws(()=>Library.normalize('creep',{materials:[card,card]}),/编号重复/);
  assert.throws(()=>Library.entry('acoustic',{id:'g',name:'气体',category:'medium',values:{soundSpeed:300}}),/声速和密度/);
  const s=Registry.normalize('creep',{cards:{m:card},materials:{m:{creepN:7}}}),source=key=>Registry.materialSource('creep',s,{id:'m'},key);
  assert.deepEqual([source('creepN'),source('creepA'),source('creepM')],[{value:7,source:'own'},{value:1e-20,source:'card'},{value:0,source:'default'}]);
  const codes=Registry.check('creep',{temperature:700,cards:{m:{...card,values:{...card.values,tempMax:650}}}},{materials:[{id:'m',name:'钢'},{id:'n',name:'铜'}]}).map(f=>f.code);
  assert.ok(codes.includes('study-card')&&codes.includes('study-card-range'));
});

// P91 also covers coefficients below the smallest value CalculiX accepts (1e-20).
test('a card named by its id reaches the solver: uniaxial creep of 304 and P91 steel',async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'tensora-cards-'));
  try{
    const L=0.2,H=0.05,ny=2,stress=50e6,model=planeModel([{n:[4,ny],size:[L,H]}],steel);
    for(const n of model.nodes){
      if(n.x<1e-9){n.fixUx=true;if(n.y<1e-9)n.fixUy=true;}
      if(n.x>L-1e-9)n.forceX=stress*H/ny*(n.y<1e-9||n.y>H-1e-9?.5:1);
    }
    for(const id of ['creep-304','creep-p91']){
    const payload={model,settings:{duration:1000,frames:3,temperature:600,cards:{m:id}}};
    const resolved=await Store.resolve('creep',payload),used=Model.fromPayload(resolved,'creep').model.materials[0];
    const card=Library.toRequest((await Store.read('creep')).materials.find(c=>c.id===id));
    assert.equal(used.E,card.values.elasticModulus?card.values.elasticModulus*1e9:steel.E);
    const result=await Studies.run('creep',payload,{directories:{studies:root}});
    assert.equal(result.meta.materials[0].card.id,id);
    // Median of the nodes: away from the loaded edge the stress is uniform.
    const frame=await Studies.readFrame('creep',result.runId,result.frames.length-1,{studies:root}),count=result.nodeCount,at=result.fields.indexOf('creep')*count*4;
    const values=new Float32Array(frame.buffer.slice(frame.byteOffset+at,frame.byteOffset+at+count*4)).sort(),strain=values[count>>1],expected=card.values.creepA*50**card.values.creepN*1000;
    assert.ok(Math.abs(strain/expected-1)<0.02,`${id} [${values[0]}, ${values.at(-1)}] ${strain} instead of ${expected}`);
    }
    await assert.rejects(Studies.run('creep',{model,settings:{cards:{m:'missing'}}},{directories:{studies:root}}),/找不到材料卡/);
  }finally{await fs.rm(root,{recursive:true,force:true});}
});
