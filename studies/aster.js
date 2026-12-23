'use strict';
// code_aster 18.1 adapter for thermal buckling. CalculiX refuses temperature loads in
// *BUCKLE steps, so the thermal stress and geometric stiffness come from code_aster.
const fs=require('node:fs/promises');
const path=require('node:path');
const {existsSync}=require('node:fs');
const {nativeEnvironment,prepareNativeWork,nativePython,exportFile}=require('../aster-deformation-runner');
const {solidMesh}=require('../thermo-calculix');
const {meshCpuThreads}=require('../cpu-threads');
const {ROOT,runTool}=require('./process');

const SOLVER='code_aster 18.1.11';
// CalculiX C3D15 lists bottom, top, vertical edges; ASTER PENTA15 bottom, vertical, top.
const WEDGE15=[0,1,2,3,4,5,6,7,8,12,13,14,9,10,11];

function record(id,fields){
  const line=[id,...fields].join(' ');
  return line.length<=80?line:[id,...fields.map(v=>`  ${v}`)].join('\n');
}
function group(kind,name,items){
  const lines=[kind,name];
  for(let i=0;i<items.length;i+=6)lines.push(items.slice(i,i+6).join(' '));
  lines.push('FINSF');
  return lines;
}

async function thermalBuckling(m,s,ctx){
  const solid=solidMesh(m,{elementOrder:s.elementOrder||'quadratic',planeMode:s.planeMode==='strain'?1:0,analysis:'study'});
  const N=m.coords.length,active=e=>!ctx.active||ctx.active[e];
  const reference=ctx.temperature?s.referenceTemp:20;
  const {solverNodal}=require('./ccx');
  const corner=ctx.temperature||new Float32Array(N).fill(reference+s.deltaT);
  const nodal=solverNodal(m,solid,corner);
  // Compact numbering: only nodes of active elements, model corner nodes first.
  const used=new Uint8Array(solid.nodes.length);
  solid.elements.forEach((e,i)=>{if(active(i))for(const n of e)used[n]=1;});
  const order=[],id=new Int32Array(solid.nodes.length).fill(-1);
  for(let i=0;i<used.length;i++)if(used[i]){id[i]=order.length;order.push(i);}
  if(!order.length)throw Error('材料布局中没有保留任何单元。');
  const corners=order.findIndex(i=>i>=N);
  const temperature=order.map(i=>nodal[i]);
  if(temperature.some(v=>!Number.isFinite(v)))throw Error('导入的温度场不完整。');

  const lines=['TITRE','TENSORA thermal buckling, SI units','FINSF','COOR_3D'];
  order.forEach((n,i)=>lines.push(record(`N${i+1}`,solid.nodes[n].map(v=>String(Number(v.toPrecision(16)))))));
  lines.push('FINSF',{C3D4:'TETRA4',C3D10:'TETRA10',C3D6:'PENTA6',C3D15:'PENTA15'}[solid.type]);
  const byMaterial=m.materials.map(()=>[]);
  solid.elements.forEach((e,i)=>{
    if(!active(i))return;
    const nodes=solid.type==='C3D15'?WEDGE15.map(k=>e[k]):e;
    lines.push(record(`E${i+1}`,nodes.map(n=>`N${id[n]+1}`)));
    byMaterial[m.elementMaterial[i]].push(`E${i+1}`);
  });
  lines.push('FINSF');
  const materials={};
  byMaterial.forEach((list,k)=>{
    if(!list.length)return;
    const mat=m.materials[k];
    materials[`M${k+1}`]={E:mat.E,nu:mat.nu,alpha:mat.study.thermalExpansion*1e-6};
    lines.push(...group('GROUP_MA',`M${k+1}`,list));
  });
  const masks=new Map();
  for(const [n,d] of solid.fixed)if(used[n])masks.set(n,(masks.get(n)||0)|1<<d);
  if(!masks.size)throw Error('模型没有约束，请先设置固定位置。');
  const supports={},sets=new Map();
  for(const [n,bits] of masks){if(!sets.has(bits))sets.set(bits,[]);sets.get(bits).push(`N${id[n]+1}`);}
  for(const [bits,list] of sets){
    supports[`FIX${bits}`]=['DX','DY','DZ'].filter((_,d)=>bits&(1<<d));
    lines.push(...group('GROUP_NO',`FIX${bits}`,list));
  }
  lines.push('FIN');

  const threads=meshCpuThreads(s.threads||0,m.elements.length,4000),dir=ctx.dir;
  await Promise.all([
    fs.writeFile(path.join(dir,'mesh.mail'),lines.join('\n')+'\n'),
    fs.writeFile(path.join(dir,'job.export'),exportFile(threads)),
    fs.copyFile(path.join(ROOT,'scripts','aster-buckling.comm'),path.join(dir,'job.comm')),
    fs.writeFile(path.join(dir,'request.json'),JSON.stringify({reference,temperature,materials,supports,modes:s.modes,corners:corners<0?order.length:corners}))
  ]);
  ctx.progress('solving',0);
  const stage=await prepareNativeWork(dir);
  let frames=null;
  try{
    const work=path.join(stage.work,'solver');
    const {code,log,stopped}=await runTool(path.join(stage.runtime,'python.exe'),['-m','run_aster.run_aster_main','--workdir',work,'job.export'],
      {cwd:stage.work,env:nativeEnvironment(stage.runtime,stage.work,threads),signal:ctx.signal,timeoutMs:ctx.timeoutMs});
    await fs.writeFile(path.join(dir,'solver.log'),log);
    if(stopped)throw Error(stopped.message);
    frames=await fs.readFile(path.join(work,'frame-00001.json'),'utf8').then(JSON.parse).catch(()=>null);
    if(!frames)throw Error(`code_aster 计算失败（退出码 ${code}），详见任务日志。`);
  }finally{await stage.cleanup();}
  ctx.progress('processing',0);
  // CHAR_CRIT has the sign of (K + λ Kg)x = 0, so it multiplies the applied heating directly.
  frames.sort((a,b)=>Math.abs(a.factor)-Math.abs(b.factor));
  for(let k=0;k<frames.length;k++){
    const f=Object.fromEntries(['ux','uy','uz','umag'].map(key=>[key,new Float32Array(N).fill(NaN)]));
    let max=0;
    frames[k].shape.forEach((u,i)=>{
      const n=order[i],size=m.dimension===2?Math.hypot(u[0],u[1]):Math.hypot(...u);
      [f.ux[n],f.uy[n],f.uz[n]]=u;f.umag[n]=size;if(size>max)max=size;
    });
    if(max>0)for(const values of Object.values(f))for(let i=0;i<N;i++)values[i]/=max;
    await ctx.writeFrame(f,frames[k].factor,{label:`${k+1}`});
  }
  const factors=frames.map(v=>v.factor);
  return {solver:SOLVER,cpuThreads:threads,factors,elementType:solid.type};
}

module.exports={thermalBuckling,available:()=>existsSync(nativePython),SOLVER};
