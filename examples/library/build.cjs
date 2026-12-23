'use strict';
// Writes the example models of this folder from examples/classic-models with coarser meshes,
// so that every example runs in seconds. Usage: node examples/library/build.cjs
const {spawnSync}=require('node:child_process');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const classic=path.join(__dirname,'..','classic-models');
const MODELS={'simple-beam':['2d','elasticSimpleBeam'],'hole-plate':['2d','kirschPlate'],'crack-plate':['2d','modeI'],'hole-plate-plastic':['2d','holePlate'],'cantilever-modal':['2d','cantileverModal'],
  'cantilever-3d':['3d','cantilever3d'],'thick-cylinder-3d':['3d','lame3d'],'plate-modal-3d':['3d','plateModal3d']};
const {list}=require('./index.js');
for(const [id,[kind,key]] of Object.entries(MODELS)){
  const out=fs.mkdtempSync(path.join(os.tmpdir(),'tensora-example-'));
  const run=spawnSync(process.execPath,[path.join(classic,`build-${kind}.cjs`),out,key],{encoding:'utf8',env:{...process.env,MODEL_MAX_NODES:'1500',MODEL_MESH_SCALE:key==='cantilever3d'?'4':'2'}});
  const file=fs.readdirSync(out)[0];
  if(!file)throw Error(`${id}: ${run.stdout}${run.stderr}`);
  const model=JSON.parse(fs.readFileSync(path.join(out,file),'utf8'));
  model.name=list().find(e=>e.id===id).name[0];
  fs.writeFileSync(path.join(__dirname,`${id}.json`),JSON.stringify(model));
  fs.rmSync(out,{recursive:true,force:true});
  console.log(id,run.stdout.trim().split('\n')[0].slice(0,200));
}
