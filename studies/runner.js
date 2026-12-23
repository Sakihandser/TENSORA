'use strict';
const RunControl=require('../run-control');
// Runs one study: validates the request, loads linked results, calls the solver adapter
// and stores Float32 nodal frames plus summary.json in calculation-data/studies/<module>.
const fs=require('node:fs/promises');
const {existsSync}=require('node:fs');
const path=require('node:path');
const Registry=require('./registry');
const Model=require('./model');
const Links=require('./links');
const Ccx=require('./ccx');
const Elmer=require('./elmer');
const Ogs=require('./ogs');
const Beso=require('./beso');
const Fatigue=require('./fatigue');
const Aster=require('./aster');
const {modelStats}=require('../dynamics-model');
const Cards=require('./material-store');

const KEEP_RUNS=8;
const FIELD_ORDER=Object.keys(Registry.FIELDS);
const PLANAR_ONLY=new Set(['uz','vz','syz','sxz']);
const ccxReady=()=>existsSync(Ccx.executable),elmerReady=()=>existsSync(Elmer.executable);
const ADAPTERS={
  buckling:{ready:s=>s?.analysis==='thermal'?Aster.available():ccxReady(),run:Ccx.buckling},
  creep:{ready:ccxReady,run:Ccx.creep},
  fatigue:{ready:s=>Fatigue.available()&&(s?.analysis==='history'||ccxReady()),run:Fatigue.run},
  topology:{ready:Beso.available,run:Beso.run},
  seepage:{ready:Ogs.available,run:Ogs.run},
  electric:{ready:elmerReady,run:Elmer.electric},
  acoustic:{ready:elmerReady,run:(m,s,ctx)=>s.analysis==='vibro'?require('./vibro').run(m,s,ctx):Elmer.acoustic(m,s,ctx)}
};
const available=()=>Object.fromEntries(Registry.MODULE_IDS.map(id=>[id,ADAPTERS[id].ready()]));
const base=(module,overrides)=>{
  if(!Registry.MODULE_IDS.includes(module))throw Error('未知的专业模块。');
  return Links.directories(overrides)[module];
};

const activeDirs=new Set();
async function prune(folder){
  const runs=[];
  for(const entry of await fs.readdir(folder,{withFileTypes:true}).catch(()=>[])){
    const full=path.join(folder,entry.name);
    if(!entry.isDirectory()||!entry.name.startsWith('run-')||activeDirs.has(full))continue;
    const stat=await fs.stat(full).catch(()=>null);
    if(stat)runs.push({full,time:stat.mtimeMs});
  }
  runs.sort((a,b)=>b.time-a.time);
  for(const run of runs.slice(KEEP_RUNS-1))await fs.rm(run.full,{recursive:true,force:true}).catch(()=>{});
}

function frameWriter(dir,dimension,nodeCount){
  let present=null;
  const frames=[];
  return {frames,fields:()=>present||[],async write(fields,value,extra={}){
    present??=FIELD_ORDER.filter(key=>fields[key]&&!(dimension===2&&PLANAR_ONLY.has(key)));
    const stats={},blocks=[];
    for(const key of present){
      const values=fields[key]||new Float32Array(nodeCount).fill(NaN);
      if(values.length!==nodeCount)throw Error('结果帧节点数不一致。');
      let min=Infinity,max=-Infinity;
      for(const v of values)if(Number.isFinite(v)){if(v<min)min=v;if(v>max)max=v;}
      stats[key]=Number.isFinite(min)?[min,max]:null;
      blocks.push(Buffer.from(values.buffer,values.byteOffset,values.byteLength));
    }
    await fs.writeFile(path.join(dir,`frame-${String(frames.length).padStart(4,'0')}.bin`),Buffer.concat(blocks));
    frames.push({index:frames.length,value,stats,...extra});
  }};
}

async function run(moduleId,payload,{signal,onProgress,timeoutMs=4*60*60*1000,directories={}}={}){
  const folder=base(moduleId,directories),started=RunControl.now(),module=Registry.get(moduleId);
  const progress=(phase,fraction,extra={})=>onProgress?.({phase,fraction,elapsedMs:RunControl.now()-started,...extra});
  progress('preparing',0);
  const {model,settings}=Model.fromPayload(await Cards.resolve(moduleId,payload),moduleId);
  const adapter=ADAPTERS[moduleId];
  if(!adapter.ready(settings))throw Error(`项目内缺少“${module.name[0]}”所需的求解器，请恢复 third_party 目录。`);
  const links=await Links.resolve(settings,model,directories);
  if(links.context.active&&!links.context.active.some(Boolean))throw Error('材料布局中没有保留任何单元。');
  await fs.mkdir(folder,{recursive:true});
  await prune(folder);
  const dir=await fs.mkdtemp(path.join(folder,'run-'));
  activeDirs.add(dir);
  let finished=false;
  try{
    await fs.writeFile(path.join(dir,'request.json'),JSON.stringify({settings,dimension:model.dimension}));
    const writer=frameWriter(dir,model.dimension,model.coords.length);
    const outcome=await adapter.run(model,settings,{...links.context,dir,signal,timeoutMs,progress,writeFrame:writer.write,
      writeMask:(index,mask)=>fs.writeFile(path.join(dir,`mask-${String(index).padStart(4,'0')}.bin`),mask)});
    if(!writer.frames.length)throw Error('没有有效结果帧。');
    const stats=modelStats(model,1);
    const summary={ok:true,runId:path.basename(dir),module:moduleId,analysis:settings.analysis,dimension:model.dimension,
      solver:outcome.solver,cpuThreads:outcome.cpuThreads,settings,links:links.sources,nodeCount:model.coords.length,meshKey:model.meshKey,
      fields:writer.fields(),frames:writer.frames,openFrame:outcome.openFrame??writer.frames.length-1,
      metrics:outcome.metrics,notes:outcome.notes||[],
      ...(outcome.hotSpot!==undefined?{hotSpot:outcome.hotSpot}:{}),...(outcome.normalizedShape?{normalizedShape:true,openFrame:0}:{}),
      ...(outcome.masked?{masked:true}:{}),
      meta:{...outcome.meta,nodes:model.coords.length,elements:model.elements.length,modelSize:stats.diagonal,
        materials:model.materials.map(m=>({name:m.name,...(m.card?{card:m.card}:{}),E:m.E,nu:m.nu,rho:m.rho,...m.study}))},
      completed:!outcome.termination,termination:outcome.termination||null,elapsedMs:RunControl.now()-started};
    if(model.dimension===2)summary.geometry={nodes:model.coords.map(p=>[p[0],p[1]]),triangles:model.elements,nodeNo:model.nodeNo,
      materials:Array.from(model.elementMaterial),materialNames:model.materials.map(m=>m.name)};
    await fs.writeFile(path.join(dir,'summary.json'),JSON.stringify(summary));
    finished=true;
    progress(summary.completed?'complete':'partial',1);
    return summary;
  }finally{
    activeDirs.delete(dir);
    // A failed run keeps its solver log for diagnosis; a cancelled one has nothing to show.
    if(!finished&&signal?.aborted)await fs.rm(dir,{recursive:true,force:true}).catch(()=>{});
  }
}

const runFolder=(module,run,overrides)=>{
  const folder=base(module,overrides);
  if(!Links.RUN_ID.test(run))throw Error('无效的结果请求。');
  return path.join(folder,run);
};
async function readFrame(module,run,index,overrides){
  if(!Number.isSafeInteger(index)||index<0)throw Error('无效的结果请求。');
  return fs.readFile(path.join(runFolder(module,run,overrides),`frame-${String(index).padStart(4,'0')}.bin`));
}
async function readMask(module,run,index,overrides){
  if(!Number.isSafeInteger(index)||index<0)throw Error('无效的结果请求。');
  return fs.readFile(path.join(runFolder(module,run,overrides),`mask-${String(index).padStart(4,'0')}.bin`));
}
async function readSummary(module,run,overrides){
  return JSON.parse(await fs.readFile(path.join(runFolder(module,run,overrides),'summary.json'),'utf8'));
}
async function readProbe(module,run,nodeList,overrides){
  const summary=await Links.readSummary(module,run,overrides),n=summary.nodeCount;
  const nodes=String(nodeList??'').split(',').filter(Boolean).map(Number);
  if(!nodes.length||nodes.length>16||nodes.some(v=>!Number.isSafeInteger(v)||v<0||v>=n))throw Error('测点节点编号无效。');
  const values=Object.fromEntries(summary.fields.map(key=>[key,[]]));
  for(const frame of summary.frames){
    const data=await readFrame(module,run,frame.index,overrides);
    // JSON has no NaN; points without a result become null.
    summary.fields.forEach((key,f)=>values[key].push(nodes.map(node=>{const v=data.readFloatLE((f*n+node)*4);return Number.isFinite(v)?v:null;})));
  }
  return {ok:true,nodes,fields:summary.fields,axis:summary.frames.map(f=>f.value),values};
}
// Solver input of a run, for checking or running it by hand.
async function readInput(module,run,overrides){
  const dir=runFolder(module,run,overrides);
  for(const name of ['case.prj','case.sif','acoustic/f000/case.sif','job.inp','job.comm','fatigue.json']){
    const content=await fs.readFile(path.join(dir,name),'utf8').catch(()=>null);
    if(content!==null)return {filename:path.basename(name),content};
  }
  const error=Error('未找到该计算任务的求解器输入文件。');error.code='ENOENT';throw error;
}

module.exports={run,available,readFrame,readMask,readSummary,readProbe,readInput,listLinks:Links.list,MODULE_IDS:Registry.MODULE_IDS};
