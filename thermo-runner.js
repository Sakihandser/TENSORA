'use strict';
const RunControl=require('./run-control');
const {meshKey}=require('./studies/mesh-key');
// Thermo-mechanical coupling workspace runner: steady-state & transient coupled
// thermo-mechanical analysis and pure heat transfer using CalculiX 2.22 or MFEM 4.10.
// Manages run directories under calculation-data/thermo/run-*, Float32 frame storage,
// summaries and nodal probes.
const fs=require('node:fs/promises');
const {existsSync}=require('node:fs');
const path=require('node:path');
const TS=require('./thermo-settings');
const {fromPayload,modelStats}=require('./thermo-model');
const Calculix=require('./thermo-calculix');
const Mfem=require('./thermo-mfem');

const RUNS=process.env.TENSORA_THERMO_RUNS_DIR||path.join(__dirname,'calculation-data','thermo'),DEFAULT_RUNS=RUNS;
const KEEP_RUNS=8;
const FIELD_ORDER=['temp','dtemp','qmag','qx','qy','qz','umag','ux','uy','uz','vm','sxx','syy','szz','sxy','syz','sxz','eth','emeq','peeq'];
const PLANAR_ONLY=new Set(['qz','uz','syz','sxz']);

function available(){
  return {calculix:existsSync(Calculix.executable),mfem:existsSync(Mfem.executable)};
}

const activeRunDirs=new Set();
async function pruneRuns(RUNS){
  const entries=await fs.readdir(RUNS,{withFileTypes:true}).catch(()=>[]);
  const runs=[];
  for(const entry of entries)if(entry.isDirectory()&&entry.name.startsWith('run-')){
    const full=path.join(RUNS,entry.name);
    if(activeRunDirs.has(full))continue;
    const stat=await fs.stat(full).catch(()=>null);
    if(stat)runs.push({name:entry.name,full,time:stat.mtimeMs});
  }
  runs.sort((a,b)=>b.time-a.time);
  for(const run of runs.slice(KEEP_RUNS-1))await fs.rm(run.full,{recursive:true,force:true}).catch(()=>{});
}

function frameWriter(dir,dimension,nodeCount){
  let present=null;
  const frames=[];
  async function write(fields,value,extra={}){
    present??=FIELD_ORDER.filter(key=>fields[key]&&!(dimension===2&&PLANAR_ONLY.has(key)));
    const stats={},blocks=[];
    for(const key of present){
      const values=fields[key]||new Float32Array(nodeCount).fill(NaN);
      if(values.length!==nodeCount)throw Error('结果帧节点数不一致。');
      let min=Infinity,max=-Infinity;
      for(let i=0;i<nodeCount;i++){
        const v=values[i];
        if(Number.isFinite(v)){if(v<min)min=v;if(v>max)max=v;}
      }
      stats[key]=Number.isFinite(min)?[min,max]:[0,0];
      blocks.push(Buffer.from(values.buffer,values.byteOffset,values.byteLength));
    }
    const index=frames.length;
    await fs.writeFile(path.join(dir,`frame-${String(index).padStart(4,'0')}.bin`),Buffer.concat(blocks));
    frames.push({index,value,stats,...extra});
  }
  return {write,frames,fields:()=>present||[]};
}

async function runThermo(payload,{signal,onProgress,timeoutMs=2*60*60*1000,runsDirectory=DEFAULT_RUNS}={}){
  const RUNS=runsDirectory;
  const started=RunControl.now();
  const progress=(phase,fraction,extra={})=>onProgress?.({phase,fraction,elapsedMs:RunControl.now()-started,...extra});
  progress('preparing',0);
  const s=TS.normalize(payload?.settings);
  const model=fromPayload(payload,s);
  const state=available();
  if(s.solver==='calculix'&&!state.calculix)throw Error('项目内缺少 CalculiX 求解器 third_party/calculix/bin/ccx.exe。');
  if(s.solver==='mfem'&&!state.mfem)throw Error('项目内缺少 MFEM 热力求解器 third_party/mfem/runtime-win-x64/mfem_thermo.exe。');
  await fs.mkdir(RUNS,{recursive:true});
  await pruneRuns(RUNS);
  const dir=await fs.mkdtemp(path.join(RUNS,'run-'));
  activeRunDirs.add(dir);
  try{
  const runId=path.basename(dir);
  const writer=frameWriter(dir,model.dimension,model.coords.length);
  await fs.writeFile(path.join(dir,'request.json'),JSON.stringify({settings:s,dimension:model.dimension})).catch(()=>{});
  const adapter=s.solver==='mfem'?Mfem:Calculix;
  const outcome=await adapter.run(model,s,{dir,signal,timeoutMs,progress,writeFrame:writer.write});
  const frames=writer.frames;
  if(!frames.length)throw Error('没有有效结果帧。');
  const stats=modelStats(model,1);
  const summary={
    ok:true,runId,analysis:s.analysis,transient:TS.isTransient(s),dimension:model.dimension,
    solver:outcome.solver,solverId:s.solver,cpuThreads:outcome.cpuThreads,
    settings:s,meshKey:meshKey(model),nodeCount:model.coords.length,fields:writer.fields(),frames,
    meta:{
      ...outcome.meta,
      nodes:model.coords.length,elements:model.elements.length,
      volume:stats.volume,mass:stats.mass,modelSize:stats.diagonal,
      materials:model.materials.map(m=>({
        name:m.name,E:m.E,nu:m.nu,rho:m.rho,k:m.k,cp:m.cp,alpha:m.alpha,model:m.model,
        ...(m.model==='plastic'?{yieldStress:m.yieldStress,tangentModulus:m.tangentModulus,inelasticHeatFraction:m.inelasticHeatFraction}:{})
      }))
    },
    completed:!outcome.termination,termination:outcome.termination||null,
    elapsedMs:RunControl.now()-started
  };
  if(model.dimension===2){
    summary.geometry={
      nodes:model.coords.map(p=>[p[0],p[1]]),
      triangles:model.elements,
      nodeNo:model.nodeNo,
      materials:Array.from(model.elementMaterial),
      materialNames:model.materials.map(m=>m.name)
    };
  }
  await fs.writeFile(path.join(dir,'summary.json'),JSON.stringify(summary));
  progress(summary.completed?'complete':'partial',1);
  return summary;
  }finally{activeRunDirs.delete(dir);}
}

const RUN_ID=/^run-[A-Za-z0-9_-]{4,40}$/;
async function readFrame(runId,index,{runsDirectory:RUNS=DEFAULT_RUNS}={}){
  if(!RUN_ID.test(runId)||!Number.isSafeInteger(index)||index<0)throw Error('无效的热力耦合结果请求。');
  return fs.readFile(path.join(RUNS,runId,`frame-${String(index).padStart(4,'0')}.bin`));
}
async function readSummary(runId,{runsDirectory:RUNS=DEFAULT_RUNS}={}){
  if(!RUN_ID.test(runId))throw Error('无效的热力耦合结果请求。');
  return JSON.parse(await fs.readFile(path.join(RUNS,runId,'summary.json'),'utf8'));
}
async function readProbe(runId,nodeList,options={}){
  const summary=await readSummary(runId,options),n=summary.nodeCount;
  const nodes=String(nodeList??'').split(',').filter(Boolean).map(Number);
  if(!nodes.length||nodes.length>64||nodes.some(v=>!Number.isSafeInteger(v)||v<0||v>=n))throw Error('测点节点编号无效。');
  const RUNS=options.runsDirectory||DEFAULT_RUNS;
  const fieldCount=summary.fields.length,minBytes=fieldCount*n*4,frameCount=summary.frames.length;
  const values=Object.fromEntries(summary.fields.map(key=>[key,new Array(frameCount)]));
  const readOne=async k=>{
    const file=path.join(RUNS,runId,`frame-${String(k).padStart(4,'0')}.bin`);
    const handle=await fs.open(file,'r');
    try{
      const {size}=await handle.stat();
      if(size<minBytes)throw Error('热力耦合结果帧不完整，请重新计算。');
      if(size<=65536||nodes.length>=n/8){
        const buffer=await handle.readFile();
        for(let f=0;f<fieldCount;f++){
          const base=f*n,row=new Array(nodes.length);
          for(let j=0;j<nodes.length;j++)row[j]=buffer.readFloatLE((base+nodes[j])*4);
          values[summary.fields[f]][k]=row;
        }
      }else{
        const slot=Buffer.allocUnsafe(4);
        for(let f=0;f<fieldCount;f++){
          const base=f*n,row=new Array(nodes.length);
          for(let j=0;j<nodes.length;j++){
            const {bytesRead}=await handle.read(slot,0,4,(base+nodes[j])*4);
            if(bytesRead<4)throw Error('热力耦合结果帧不完整，请重新计算。');
            row[j]=slot.readFloatLE(0);
          }
          values[summary.fields[f]][k]=row;
        }
      }
    }finally{await handle.close();}
  };
  const concurrency=Math.min(8,frameCount||1);
  let next=0;
  await Promise.all(Array.from({length:concurrency},async()=>{while(next<frameCount){const k=next++;await readOne(k);}}));
  return {ok:true,nodes,fields:summary.fields,axis:summary.frames.map(frame=>frame.value),values};
}

async function readInput(runId,{runsDirectory:RUNS=DEFAULT_RUNS}={}){
  if(!RUN_ID.test(runId))throw Error('无效的热力耦合结果请求。');
  const dir=path.join(RUNS,runId);
  for(const name of ['job.inp','thermo.dat']){
    try{
      const content=await fs.readFile(path.join(dir,name),'utf8');
      return {filename:name,content};
    }catch{}
  }
  const err=Error('未找到该计算任务的求解器输入文件。');
  err.code='ENOENT';
  throw err;
}

module.exports={runThermo,readFrame,readSummary,readProbe,readInput,available,RUNS,FIELD_ORDER};
