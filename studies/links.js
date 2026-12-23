'use strict';
// Data exchange between modules. A finished run can hand its temperature field, stress
// history or optimised layout to another module, provided both used the same mesh.
const fs=require('node:fs/promises');
const path=require('node:path');
const Registry=require('./registry');
const {sameMesh}=require('./mesh-key');

const RUN_ID=/^run-[A-Za-z0-9_-]{4,40}$/;
const SHARED=['thermo','dynamics'];                // modules outside the study framework
const STRESS=['sxx','syy','szz','sxy','syz','sxz'];
const NAMES={thermo:['热力耦合','Thermo-mechanical'],dynamics:['结构动力学','Structural dynamics'],
  ...Object.fromEntries(Registry.MODULES.map(m=>[m.id,m.name]))};

function directories(overrides={}){
  const studies=overrides.studies||process.env.TENSORA_STUDY_RUNS_DIR||path.join(__dirname,'..','calculation-data','studies');
  return {
    thermo:overrides.thermo||require('../thermo-runner').RUNS,
    dynamics:overrides.dynamics||require('../dynamics-runner').RUNS,
    ...Object.fromEntries(Registry.MODULE_IDS.map(id=>[id,path.join(studies,id)]))
  };
}

const cache=new Map();
async function readSummary(module,run,overrides){
  const base=directories(overrides)[module];
  if(!base||!RUN_ID.test(run))throw Error('无效的结果编号。');
  const file=path.join(base,run,'summary.json'),stat=await fs.stat(file),tag=`${stat.mtimeMs}|${stat.size}`;
  const old=cache.get(file);
  if(old?.tag===tag)return old.summary;
  const summary=JSON.parse(await fs.readFile(file,'utf8'));
  cache.set(file,{tag,summary});
  if(cache.size>12)cache.delete(cache.keys().next().value);
  return summary;
}
async function readFields(module,run,summary,index,keys,overrides){
  const file=path.join(directories(overrides)[module],run,`frame-${String(index).padStart(4,'0')}.bin`);
  const data=await fs.readFile(file),n=summary.nodeCount,out={};
  if(data.length<summary.fields.length*n*4)throw Error('所选结果文件不完整，请重新计算。');
  for(const key of keys){
    const k=summary.fields.indexOf(key);
    if(k>=0)out[key]=new Float32Array(data.buffer.slice(data.byteOffset+k*n*4,data.byteOffset+(k+1)*n*4));
  }
  return out;
}

// What a finished run can hand on.
function provides(module,summary){
  const has=key=>summary.fields?.includes(key),out=[];
  if(!summary.frames?.length)return out;
  if(Registry.LINKS.temperature.modules.includes(module)&&has('temp'))out.push('temperature');
  if(Registry.LINKS.stress.modules.includes(module)&&has('sxx')&&has('syy')&&has('sxy')
    &&!(module==='dynamics'&&!['transient','explicit'].includes(summary.analysis)))out.push('stress');
  if(module==='topology')out.push('layout');
  return out;
}

async function open(link,key,model,overrides){
  const label=Registry.LINKS[key].label[0],name=NAMES[link.module][0];
  const summary=await readSummary(link.module,link.run,overrides).catch(()=>{throw Error(`找不到所选的“${name}”结果，可能已被清理，请重新计算后再选择。`);});
  if(!provides(link.module,summary).includes(key))throw Error(`所选的“${name}”结果不包含${label}。`);
  if(!sameMesh(model,summary))throw Error(`所选的“${name}”结果与当前网格不一致。请在当前网格上重新计算“${name}”，或恢复原来的网格。`);
  return summary;
}
const pick=(link,summary)=>link.frame==null?summary.frames.length-1:Math.min(link.frame,summary.frames.length-1);
const describe=(link,summary,frame)=>({module:link.module,run:link.run,frame,name:NAMES[link.module],
  ...(frame===undefined?{}:{value:summary.frames[frame].value})});

// Loads every link of a request. Returns the data for the adapter context and a
// record of the sources for the summary.
async function resolve(settings,model,overrides={}){
  const out={context:{},sources:{}},N=model.coords.length;
  const {temperature,stress,layout}=settings.links;
  if(temperature){
    const summary=await open(temperature,'temperature',model,overrides),frame=pick(temperature,summary);
    out.context.temperature=(await readFields(temperature.module,temperature.run,summary,frame,['temp'],overrides)).temp.slice(0,N);
    out.sources.temperature=describe(temperature,summary,frame);
  }
  if(layout){
    const summary=await open(layout,'layout',model,overrides),frame=pick(layout,summary);
    const mask=await fs.readFile(path.join(directories(overrides)[layout.module],layout.run,`mask-${String(frame).padStart(4,'0')}.bin`)).catch(()=>null);
    if(!mask||mask.length!==model.elements.length)throw Error('所选的拓扑优化结果缺少材料布局，请重新计算。');
    out.context.active=new Uint8Array(mask);
    out.sources.layout=describe(layout,summary,frame);
  }
  if(stress){
    const summary=await open(stress,'stress',model,overrides);
    out.context.stress={frames:summary.frames.map((_,i)=>i),
      read:async index=>{
        const fields=await readFields(stress.module,stress.run,summary,index,STRESS,overrides);
        for(const key of Object.keys(fields))fields[key]=fields[key].slice(0,N);
        return fields;
      }};
    out.sources.stress=describe(stress,summary);
  }
  return out;
}

// Every stored run that can feed another module, newest first.
async function list(overrides={}){
  const out=[];
  for(const [module,base] of Object.entries(directories(overrides))){
    if(!SHARED.includes(module)&&!Object.values(Registry.LINKS).some(l=>l.modules.includes(module)))continue;
    for(const entry of await fs.readdir(base,{withFileTypes:true}).catch(()=>[])){
      if(!entry.isDirectory()||!RUN_ID.test(entry.name))continue;
      const stat=await fs.stat(path.join(base,entry.name,'summary.json')).catch(()=>null);
      const summary=stat&&await readSummary(module,entry.name,overrides).catch(()=>null);
      const data=summary?provides(module,summary):[];
      if(!data.length)continue;
      out.push({module,run:entry.name,name:NAMES[module],analysis:summary.analysis,dimension:summary.dimension,savedAt:stat.mtime.toISOString(),
        nodeCount:summary.nodeCount,meshKey:summary.meshKey||null,provides:data,frames:summary.frames.map(f=>f.value)});
    }
  }
  return out.sort((a,b)=>b.savedAt.localeCompare(a.savedAt));
}

module.exports={resolve,list,provides,sameMesh,directories,readSummary,readFields,RUN_ID};
