'use strict';
const RunControl=require('./run-control');
const {meshKey,sameMesh}=require('./studies/mesh-key');
// Structural dynamics workspace: modal, harmonic and implicit transient analyses on
// CalculiX 2.22, explicit impact on OpenCourant 20261011. This module only creates
// the run folder, dispatches to the adapters and stores their nodal frames.
const fs=require('node:fs/promises');
const {existsSync}=require('node:fs');
const path=require('node:path');
const DS=require('./dynamics-settings');
const {fromPayload,modelStats}=require('./dynamics-model');
const Calculix=require('./dynamics-calculix');
const Explicit=require('./dynamics-explicit');
const B3=require('./blast3d-runner');
const ThermoRunner=require('./thermo-runner');

const RUNS=process.env.TENSORA_DYNAMICS_RUNS_DIR||path.join(__dirname,'calculation-data','dynamics'),DEFAULT_RUNS=RUNS;
const KEEP_RUNS=8;
const FIELD_ORDER=['ux','uy','uz','umag','vx','vy','vz','vmag','sxx','syy','szz','sxy','syz','sxz','vm','pressure','peeq','damage','phx','phy','phz','phsxx','phsyy','phszz','phsxy','phsyz','phsxz'];
const PLANAR_ONLY=new Set(['uz','vz','syz','sxz','phz']);

function available(){
  return {calculix:existsSync(Calculix.executable),opencourant:B3.available().opencourant};
}

async function pruneRuns(RUNS){
  const entries=await fs.readdir(RUNS,{withFileTypes:true}).catch(()=>[]);
  const runs=[];
  for(const entry of entries)if(entry.isDirectory()&&entry.name.startsWith('run-')){
    const stat=await fs.stat(path.join(RUNS,entry.name)).catch(()=>null);
    if(stat)runs.push({name:entry.name,time:stat.mtimeMs});
  }
  runs.sort((a,b)=>b.time-a.time);
  for(const run of runs.slice(KEEP_RUNS-1))await fs.rm(path.join(RUNS,run.name),{recursive:true,force:true}).catch(()=>{});
}

// Writes each frame as consecutive Float32 blocks of the fields present in the first frame.
function frameWriter(dir,dimension,nodeCount){
  let present=null;
  const frames=[];
  async function write(fields,value,extra){
    nodeCount??=fields.ux.length;
    present??=FIELD_ORDER.filter(key=>fields[key]&&!(dimension===2&&!fields.phsxx&&PLANAR_ONLY.has(key)));
    const stats={},blocks=[];
    for(const key of present){
      const values=fields[key]||new Float32Array(nodeCount).fill(NaN);
      if(values.length!==nodeCount)throw Error('结果帧节点数不一致。');
      let min=Infinity,max=-Infinity;
      for(let i=0;i<nodeCount;i++){const v=values[i];if(Number.isFinite(v)){if(v<min)min=v;if(v>max)max=v;}}
      stats[key]=Number.isFinite(min)?[min,max]:[0,0];
      blocks.push(Buffer.from(values.buffer,values.byteOffset,values.byteLength));
    }
    const index=frames.length;
    await fs.writeFile(path.join(dir,`frame-${String(index).padStart(4,'0')}.bin`),Buffer.concat(blocks));
    frames.push({index,value,stats,...extra});
  }
  return {write,frames,fields:()=>present||[]};
}

async function runDynamics(payload,{signal,onProgress,timeoutMs=2*60*60*1000,runsDirectory=DEFAULT_RUNS}={}){
  const RUNS=runsDirectory;
  const started=RunControl.now();
  const progress=(phase,fraction,extra={})=>onProgress?.({phase,fraction,elapsedMs:RunControl.now()-started,...extra});
  progress('preparing',0);
  const s=DS.normalize(payload?.settings);
  const model=fromPayload(payload);
  if(model.dimension===2&&s.analysis==='explicit'&&s.planeMode!==1)throw Error('二维显式动力学按平面应变单层薄片计算，请把二维假设设为平面应变。');
  // Resolve imported nodal temperatures from a saved Thermo run when requested.
  if(s.thermalPrestress?.enabled&&s.thermalPrestress.source==='thermo-run'){
    const thOpts=payload?.thermoRunsDirectory?{runsDirectory:payload.thermoRunsDirectory}:{};
    const thSummary=await ThermoRunner.readSummary(s.thermalPrestress.thermoRunId,thOpts).catch(()=>{throw Error('找不到所选热力耦合结果，请重新运行热力耦合计算。');});
    if(!sameMesh(model,thSummary)){
      throw Error(`所选热力结果网格（${thSummary.nodeCount} 节点）与当前动力学网格（${model.coords.length} 节点）不一致，请在同一网格上运行热力耦合。`);
    }
    const tFieldIdx=thSummary.fields.indexOf('temp');
    if(tFieldIdx<0)throw Error('所选热力耦合结果中缺少温度场。');
    const frameIdx=s.thermalPrestress.thermoFrameIndex!=null?Math.min(s.thermalPrestress.thermoFrameIndex,thSummary.frames.length-1):(thSummary.frames.length-1);
    const buf=await ThermoRunner.readFrame(s.thermalPrestress.thermoRunId,frameIdx,thOpts);
    if(buf.byteLength!==thSummary.fields.length*thSummary.nodeCount*4)throw Error('热力结果帧不完整，请重新运行热力耦合计算。');
    const all=new Float32Array(buf.buffer,buf.byteOffset,buf.byteLength/4);
    const n=thSummary.nodeCount;
    s.thermalPrestress.nodalTemperatures=Array.from(all.subarray(tFieldIdx*n,(tFieldIdx+1)*n));
    s.thermalPrestress.thermoFrameIndex=frameIdx;
    if(thSummary.settings?.referenceTemp!=null&&payload?.settings?.thermalPrestress?.referenceTemp==null){
      s.thermalPrestress.referenceTemp=thSummary.settings.referenceTemp;
    }
  }
  const state=available();
  const solver=DS.ANALYSES.find(a=>a.id===s.analysis).solver;
  if(solver==='calculix'&&!state.calculix)throw Error('项目内缺少 CalculiX 求解器 third_party/calculix/bin/ccx.exe。');
  if(solver==='opencourant'&&!state.opencourant)throw Error('项目内缺少 OpenCourant 运行时，请恢复 third_party/opencourant/runtime-win-x64。');
  await fs.mkdir(RUNS,{recursive:true});
  await pruneRuns(RUNS);
  const dir=await fs.mkdtemp(path.join(RUNS,'run-'));
  const runId=path.basename(dir);
  // Explicit 2D frames also carry the slab's mid-edge and centroid nodes.
  const writer=frameWriter(dir,model.dimension,model.dimension===2&&s.analysis==='explicit'?null:model.coords.length);
  await fs.writeFile(path.join(dir,'request.json'),JSON.stringify({settings:s,dimension:model.dimension})).catch(()=>{});
  const adapter=solver==='calculix'?Calculix:Explicit;
  const outcome=await adapter.run(model,s,{dir,signal,timeoutMs,progress,writeFrame:writer.write});
  const frames=writer.frames;
  const nodeCount=outcome.geometry?.nodes.length??model.coords.length;
  if(!frames.length&&!(outcome.termination&&outcome.modes?.length))throw Error('没有有效结果帧。');
  const stats=modelStats(model,1);
  const summary={ok:true,runId,analysis:s.analysis,dimension:model.dimension,solver:outcome.solver,cpuThreads:outcome.cpuThreads,
    ...(outcome.thermalPrestress?{coupling:'thermo-dynamics',thermalPrestress:outcome.thermalPrestress}:{}),
    settings:s,meshKey:meshKey(model),nodeCount,fields:writer.fields(),frames,modes:outcome.modes||null,history:outcome.history||{},meta:{...outcome.meta,
      nodes:model.coords.length,elements:model.elements.length,mass:stats.mass,modelSize:stats.diagonal,
      materials:outcome.meta?.materials||model.materials.map(m=>({name:m.name,E:m.E,nu:m.nu,rho:m.rho}))},
    completed:!outcome.termination,termination:outcome.termination||null,elapsedMs:RunControl.now()-started};
  // 2D results carry their own mesh so the result page does not depend on later edits.
  if(model.dimension===2)summary.geometry=outcome.geometry??{nodes:model.coords.map(p=>[p[0],p[1]]),triangles:model.elements,
    nodeNo:model.nodeNo,materials:Array.from(model.elementMaterial),materialNames:model.materials.map(m=>m.name)};
  await fs.writeFile(path.join(dir,'summary.json'),JSON.stringify(summary));
  progress(summary.completed?'complete':'partial',1);
  return summary;
}

const RUN_ID=/^run-[A-Za-z0-9_-]{4,40}$/;
async function readFrame(runId,index,{runsDirectory:RUNS=DEFAULT_RUNS}={}){
  if(!RUN_ID.test(runId)||!Number.isSafeInteger(index)||index<0)throw Error('无效的动力学结果请求。');
  return fs.readFile(path.join(RUNS,runId,`frame-${String(index).padStart(4,'0')}.bin`));
}
async function readSummary(runId,{runsDirectory:RUNS=DEFAULT_RUNS}={}){
  if(!RUN_ID.test(runId))throw Error('无效的动力学结果请求。');
  return JSON.parse(await fs.readFile(path.join(RUNS,runId,'summary.json'),'utf8'));
}
// Values of every saved field at selected nodes, frame by frame (time, frequency or mode).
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
      if(size<minBytes)throw Error('动力学结果帧不完整，请重新计算。');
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
            if(bytesRead<4)throw Error('动力学结果帧不完整，请重新计算。');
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

// Older saved frame binaries retain amplitudes. Index their original FRD once
// and decode only the selected frequency without modifying the saved run.
const legacyIndices=new Map();
async function indexFrequencies(file,size){
  const handle=await fs.open(file,'r'),chunk=1024*1024,buf=Buffer.alloc(chunk+96),ranges=[];
  try{
    for(let offset=0;offset<size;offset+=chunk){
      const {bytesRead}=await handle.read(buf,0,buf.length,offset);
      const part=buf.subarray(0,bytesRead);
      for(let at=part.indexOf('  100C');at>=0&&at<chunk;at=part.indexOf('  100C',at+6)){
        const key=part.toString('latin1',at+6,at+12),value=Number(part.toString('latin1',at+12,at+24));
        const last=ranges.at(-1);
        if(last&&last.key===key&&last.value===value)continue;
        if(last)last.end=offset+at-1;
        ranges.push({key,value,start:offset+at,end:size-1});
      }
    }
  }finally{await handle.close();}
  return ranges;
}
async function readLegacyCycle(runId,index,options={}){
  const run=await readSummary(runId,options),frame=run.frames[index];
  if(run.analysis!=='harmonic'||!frame||run.fields.includes('phsxx'))return null;
  const file=path.join(options.runsDirectory||DEFAULT_RUNS,runId,'job.frd');
  const stat=await fs.stat(file).catch(()=>null);
  if(!stat)return null;
  const tag=file+'|'+stat.size+'|'+stat.mtimeMs;
  if(!legacyIndices.has(tag)){
    const task=indexFrequencies(file,stat.size).catch(error=>{legacyIndices.delete(tag);throw error;});
    legacyIndices.set(tag,task);
    if(legacyIndices.size>4)legacyIndices.delete(legacyIndices.keys().next().value);
  }
  const ranges=await legacyIndices.get(tag);
  for(const {start,end} of ranges.filter(r=>r.value===frame.value)){
    let recovered=null;
    await Calculix.readFrdSets(file,run.nodeCount,set=>{
      const {PDISP,STRESS,STRESSI}=set.blocks;
      if(![PDISP,STRESS,STRESSI].every(b=>b?.complete&&b.width>=6&&b.seen===run.nodeCount))return;
      const fields=Calculix.harmonicFields(run.nodeCount,PDISP,STRESS,STRESSI);
      const keys=Object.keys(fields).filter(k=>!run.fields.includes(k));
      recovered={keys,bytes:Buffer.concat(keys.map(k=>Buffer.from(fields[k].buffer)))};
    },undefined,{start,end});
    if(recovered)return recovered;
  }
  return null;
}

module.exports={readLegacyCycle,runDynamics,readFrame,readSummary,readProbe,available,RUNS,FIELD_ORDER};
