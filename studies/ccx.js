'use strict';
const RunControl=require('../run-control');
// CalculiX 2.22 adapter for the study modules: linear static stress (also with an
// imported temperature field), linear buckling (*BUCKLE) and Norton creep (*VISCO).
// The solid mesh, .frd reader and process handling are shared with thermo-calculix.js.
const fs=require('node:fs/promises');
const path=require('node:path');
const {solidMesh,readFrdSets,runProcess,solverError,executable}=require('../thermo-calculix');
const {surfaceLoads,quadraticForces}=require('./model');
const {meshCpuThreads,threadedEnvironment}=require('../cpu-threads');

const SOLVER='CalculiX 2.22';
// Corner pairs of the mid-side nodes in CalculiX node order.
const MID_TET=[[0,1],[1,2],[2,0],[0,3],[1,3],[2,3]];
const MID_WEDGE=[[0,1],[1,2],[2,0],[3,4],[4,5],[5,3],[0,3],[1,4],[2,5]];

function fmt(v){
  if(!Number.isFinite(v))throw Error('CalculiX 卡片数值无效。');
  if(v===0)return '0';
  const text=String(Number(v.toPrecision(12)));
  return text.length<=20?text:v.toExponential(10);
}
const vonMises=(a,b,c,xy,yz,xz)=>Math.sqrt(Math.max(0,((a-b)**2+(b-c)**2+(c-a)**2)/2+3*(xy*xy+yz*yz+xz*xz)));

// Corner-node field -> every solver node (extruded copy and mid-side nodes).
function solverNodal(m,solid,values){
  const N=m.coords.length,out=new Float64Array(solid.nodes.length).fill(NaN);
  for(let i=0;i<N;i++){out[i]=values[i];if(m.dimension===2)out[i+N]=values[i];}
  const mids=m.dimension===3?MID_TET:MID_WEDGE,corners=m.dimension===3?4:6;
  for(const e of solid.elements)for(let k=corners;k<e.length;k++){
    const [a,b]=mids[k-corners];
    out[e[k]]=(out[e[a]]+out[e[b]])/2;
  }
  return out;
}

// Nodal forces [node,dof,force] for the solver mesh. Linear elements take the page's corner
// forces directly; quadratic ones need the loads that belong to a distributed traction.
function solverLoads(m,solid){
  if(solid.type==='C3D4'||solid.type==='C3D6')return solid.loads;
  const mids=new Map(),pairs=m.dimension===3?MID_TET:MID_WEDGE,corners=m.dimension===3?4:6;
  const key=(a,b)=>a<b?`${a},${b}`:`${b},${a}`;
  for(const e of solid.elements)pairs.forEach(([a,b],k)=>mids.set(key(e[a],e[b]),e[corners+k]));
  const mid=(a,b)=>mids.get(key(a,b));
  if(m.dimension===3)return [...quadraticForces(m,mid)].map(([k,v])=>[...k.split(',').map(Number),v]);
  // Side faces of the extruded wedges: eight-node quadrilaterals, traction constant through the thickness.
  const N=m.coords.length,t=solid.thickness,out=[],{points,faces}=surfaceLoads(m);
  for(const [i,d,F] of points)out.push([i,d,F*t/6],[i+N,d,F*t/6],[mid(i,i+N),d,F*t*2/3]);
  for(const {nodes:[a,b],area,dof:d,traction} of faces){
    const A=area*t,mean=(traction[0]+traction[1])/2,free=i=>!m.fixed[i*3+d];
    for(const [i,half] of [[a,(traction[0]-traction[1])/2],[b,(traction[1]-traction[0])/2]]){
      if(!free(i))continue;
      const corner=A*(half/36-mean/12);
      out.push([i,d,corner],[i+N,d,corner],[mid(i,i+N),d,A*(mean/3+half/9)]);
    }
    if(free(a)||free(b))out.push([mid(a,b),d,A*mean/3],[mid(a+N,b+N),d,A*mean/3]);
  }
  return out;
}

// Mesh, materials and supports common to every deck. `scale` converts stress and
// force units (1 = Pa and N, 1e-6 = MPa and MN).
function header(m,s,{scale=1,active=null,temperature=null,referenceTemp=20,creep=null,title}){
  const solid=solidMesh(m,{elementOrder:s.elementOrder||'quadratic',planeMode:s.planeMode==='strain'?1:0,analysis:'study'});
  const lines=['*HEADING',`TENSORA ${title}`,'*NODE'];
  const used=new Uint8Array(solid.nodes.length);
  // One material card per material, or per material and temperature bin for creep.
  const groups=new Map();
  m.elements.forEach((_,e)=>{
    if(active&&!active[e])return;
    const k=m.elementMaterial[e],bin=creep?creep.binOf(e):0,name=`M${k+1}T${bin}`;
    if(!groups.has(name))groups.set(name,{name,bin,mat:m.materials[k],ids:[]});
    groups.get(name).ids.push(e);
    for(const n of solid.elements[e])used[n]=1;
  });
  if(!groups.size)throw Error('材料布局中没有保留任何单元。');
  solid.nodes.forEach((p,i)=>{if(used[i])lines.push(`${i+1},${fmt(p[0])},${fmt(p[1])},${fmt(p[2])}`);});
  for(const {name,ids} of groups.values()){
    lines.push(`*ELEMENT,TYPE=${solid.type},ELSET=${name}`);
    for(const e of ids){
      const row=[e+1,...solid.elements[e].map(n=>n+1)];
      if(row.length<=16)lines.push(row.join(','));
      else lines.push(row.slice(0,16).join(',')+',',row.slice(16).join(','));
    }
  }
  for(const {name,mat,bin} of groups.values()){
    lines.push(`*MATERIAL,NAME=${name}`,'*ELASTIC',`${fmt(mat.E*scale)},${fmt(mat.nu)}`);
    if(temperature){
      const alpha=(mat.study?.thermalExpansion??(mat.thermalExpansion==null?0:mat.thermalExpansion*1e6))*1e-6;
      lines.push(`*EXPANSION,ZERO=${fmt(referenceTemp)}`,fmt(alpha));
    }
    if(creep)lines.push(...creep.cards(mat,bin));
  }
  for(const name of groups.keys())lines.push(`*SOLID SECTION,ELSET=${name},MATERIAL=${name}`);
  const fixed=[...new Set(solid.fixed.filter(([n])=>used[n]).map(([n,d])=>`${n+1},${d+1},${d+1}`))];
  if(!fixed.length)throw Error('模型没有约束，请先设置固定位置。');
  lines.push('*BOUNDARY',...fixed);
  const loads=new Map();
  for(const [n,d,f] of solverLoads(m,solid))if(used[n])loads.set(`${n+1},${d+1}`,(loads.get(`${n+1},${d+1}`)||0)+f*scale);
  const loadCards=[...loads].filter(([,f])=>f).map(([key,f])=>`${key},${fmt(f)}`);
  let initial=[],thermal=[];
  if(temperature){
    const all=solverNodal(m,solid,temperature);
    for(let i=0;i<all.length;i++)if(used[i]&&!Number.isFinite(all[i]))throw Error('导入的温度场不完整。');
    initial=['*INITIAL CONDITIONS,TYPE=TEMPERATURE'];
    for(let i=0;i<all.length;i++)if(used[i]){initial.push(`${i+1},${fmt(referenceTemp)}`);thermal.push(`${i+1},${fmt(all[i])}`);}
  }
  lines.push(...initial);
  return {lines,solid,used,loadCards,thermal};
}

// Fields of one .frd data set at the model (corner) nodes; unused nodes stay NaN.
function fieldsFrom(m,set,{scale=1,temperature=null}={}){
  const N=m.coords.length,out={};
  const disp=set.blocks.DISP,stress=set.blocks.STRESS,pe=set.blocks.PE;
  if(disp?.values){
    const f={ux:new Float32Array(N),uy:new Float32Array(N),uz:new Float32Array(N),umag:new Float32Array(N)};
    for(let i=0;i<N;i++){
      const b=i*disp.width,x=disp.values[b],y=disp.values[b+1],z=disp.values[b+2];
      f.ux[i]=x;f.uy[i]=y;f.uz[i]=z;f.umag[i]=m.dimension===2?Math.hypot(x,y):Math.hypot(x,y,z);
    }
    Object.assign(out,f);
  }
  if(stress?.values){
    const keys=['sxx','syy','szz','sxy','syz','sxz'],f=Object.fromEntries(keys.map(k=>[k,new Float32Array(N)]));
    f.vm=new Float32Array(N);
    for(let i=0;i<N;i++){
      const v=keys.map((_,k)=>stress.values[i*stress.width+k]/scale);
      keys.forEach((key,k)=>{f[key][i]=v[k];});
      f.vm[i]=vonMises(...v);
    }
    Object.assign(out,f);
  }
  if(pe?.values){
    out.creep=new Float32Array(N);
    for(let i=0;i<N;i++)out.creep[i]=pe.values[i*pe.width];
  }
  if(temperature)out.temp=Float32Array.from(temperature);
  return out;
}

async function execute(m,s,input,{dir,signal,timeoutMs,progress,onPoll}){
  let threads=meshCpuThreads(s.threads||0,m.elements.length,1500);
  const environment=count=>({...threadedEnvironment(count),CCX_NPROC_STIFFNESS:String(count),CCX_NPROC_RESULTS:String(count),
    CCX_NPROC_EQUATION_SOLVER:String(count),PASTIX_NUM_THREADS:String(count)});
  await fs.writeFile(path.join(dir,'job.inp'),input);
  progress('solving',0);
  let result=await runProcess(dir,environment(threads),{signal,timeoutMs,onPoll});
  const code=result.code==null?0:result.code>>>0;
  if(!result.stopped&&code>=0xC0000000&&threads>1){
    threads=1;
    await Promise.all(['job.sta','job.frd','job.dat','job.cvg'].map(name=>fs.rm(path.join(dir,name),{force:true})));
    result=await runProcess(dir,environment(1),{signal,timeoutMs,onPoll});
  }
  await fs.writeFile(path.join(dir,'solver.log'),result.log);
  const failure=result.stopped?.message||solverError(result.log,result.code);
  return {threads,failure,stopped:result.stopped,log:result.log};
}

async function dataSets(m,dir,signal){
  const sets=[];
  try{await readFrdSets(path.join(dir,'job.frd'),m.coords.length,set=>{if(set.blocks.DISP?.complete)sets.push(set);},signal);}
  catch(error){if(!sets.length&&error.code!=='ENOENT')throw error;}
  return sets;
}

// Linear static solution; returns nodal fields (Pa, m).
async function solveStatic(m,s,{dir,signal,timeoutMs,progress,active=null,temperature=null,referenceTemp=20}){
  const h=header(m,s,{active,temperature,referenceTemp,title:'linear static analysis'});
  if(!h.loadCards.length&&!temperature)throw Error('模型没有载荷，请先施加载荷。');
  const lines=[...h.lines,'*STEP','*STATIC'];
  if(h.loadCards.length)lines.push('*CLOAD',...h.loadCards);
  if(h.thermal.length)lines.push('*TEMPERATURE',...h.thermal);
  lines.push('*NODE FILE','U','*EL FILE','S','*END STEP');
  const result=await execute(m,s,lines.join('\n')+'\n',{dir,signal,timeoutMs,progress});
  const sets=await dataSets(m,dir,signal);
  if(result.failure||!sets.length)throw Error(result.failure||'CalculiX 没有输出结果。');
  return {fields:fieldsFrom(m,sets.at(-1),{temperature}),threads:result.threads,elementType:h.solid.type};
}

function bucklingFactors(text){
  const start=text.search(/B U C K L I N G\s+F A C T O R\s+O U T P U T/);
  if(start<0)return [];
  const out=[];
  for(const line of text.slice(start).split(/\r?\n/).slice(1)){
    const p=line.trim().split(/\s+/);
    if(p.length===2&&/^\d+$/.test(p[0])&&Number.isFinite(Number(p[1])))out.push(Number(p[1]));
    else if(out.length&&line.trim())break;
  }
  return out;
}

// Linear buckling holds only while the critical stress stays below yield. The 95 % volume
// quantile of the element stress is used, so stress peaks at corners and supports do not count.
function yieldNote(m,fields,factor){
  const limited=m.elements.map((e,k)=>({k,limit:m.materials[m.elementMaterial[k]].yieldStrength*1e-6,stress:e.reduce((sum,n)=>sum+fields.vm[n],0)/e.length*1e-6*factor})).filter(v=>v.limit>0&&Number.isFinite(v.stress));
  if(!limited.length||!Number.isFinite(factor))return [];
  const {elementSize}=require('./elmer');
  limited.sort((a,b)=>a.stress/a.limit-b.stress/b.limit);
  const volumes=limited.map(v=>elementSize(m,v.k)),total=volumes.reduce((a,b)=>a+b,0);
  let sum=0,i=0;
  while(i<limited.length-1&&(sum+=volumes[i])<0.95*total)i++;
  const {stress,limit}=limited[i],a=Number(stress.toPrecision(3)),b=Number(limit.toPrecision(3));
  return stress>limit?[[`弹性临界应力约 ${a} MPa，超过材料屈服强度 ${b} MPa；实际承载力由屈服或弹塑性屈曲控制，线性屈曲系数偏高。`,`The elastic critical stress of about ${a} MPa exceeds the yield strength of ${b} MPa: yielding or inelastic buckling governs, and the linear load factor is too high.`]]
    :[[`弹性临界应力约 ${a} MPa，低于材料屈服强度 ${b} MPa，线性屈曲假设成立。`,`The elastic critical stress of about ${a} MPa is below the yield strength of ${b} MPa, so linear buckling applies.`]];
}

async function buckling(m,s,ctx){
  const thermal=s.analysis==='thermal',notes=[];
  let factors,solver=SOLVER,threads,elementType;
  if(thermal){
    const result=await require('./aster').thermalBuckling(m,s,ctx);
    ({factors,solver,cpuThreads:threads,elementType}=result);
  }else{
    const h=header(m,s,{active:ctx.active,title:'linear buckling analysis'});
    if(!h.loadCards.length)throw Error('模型没有载荷，请先施加参考载荷。');
    const lines=[...h.lines,'*STEP','*BUCKLE',String(s.modes),'*CLOAD',...h.loadCards,'*NODE FILE','U','*EL FILE','S','*END STEP'];
    const result=await execute(m,s,lines.join('\n')+'\n',ctx);
    if(result.failure)throw Error(result.failure);
    factors=bucklingFactors(await fs.readFile(path.join(ctx.dir,'job.dat'),'latin1').catch(()=>''));
    if(!factors.length)throw Error('CalculiX 没有找到屈曲模态；在当前载荷方向上结构可能不会失稳。');
    // The first data set is the static reference solution; the buckling shapes follow it.
    const all=await dataSets(m,ctx.dir,ctx.signal),sets=all.slice(-factors.length);
    ctx.progress('processing',0);
    if(all.length>sets.length)notes.push(...yieldNote(m,fieldsFrom(m,all[0]),Math.min(...factors.filter(v=>v>0))));
    for(let i=0;i<sets.length;i++){
      delete sets[i].blocks.STRESS;                 // the stress of a mode shape has no magnitude
      const fields=fieldsFrom(m,sets[i]);
      let max=0;for(const v of fields.umag)if(v>max)max=v;
      if(max>0)for(const key of ['ux','uy','uz','umag'])for(let k=0;k<fields[key].length;k++)fields[key][k]/=max;
      await ctx.writeFrame(fields,factors[i],{label:`${i+1}`});
    }
    threads=result.threads;elementType=h.solid.type;
  }
  const positive=factors.filter(v=>v>0),lowest=positive.length?Math.min(...positive):null;
  if(factors.some(v=>v<0))notes.push(['负的载荷系数表示载荷反向时发生失稳。','A negative factor means the structure buckles only when the load is reversed.']);
  notes.push(['振型仅表示失稳形态，幅值已归一化为 1。','Mode shapes show only the form of buckling; amplitudes are scaled to 1.']);
  return {solver,cpuThreads:threads,normalizedShape:true,notes,
    metrics:[{key:'critical',label:['最小屈曲系数','Lowest load factor'],value:lowest,unit:'×',level:lowest===null?'ok':lowest<1?'error':lowest<3?'warning':'ok'},
      ...(thermal&&!ctx.temperature&&lowest!==null?[{key:'criticalDelta',label:['临界温升','Critical temperature rise'],value:lowest*s.deltaT,unit:'°C'}]:[])],
    meta:{elementType,factors}};
}
// Stress beyond the range in which the power law of a card holds.
function creepNotes(m,fields){
  const over=new Map();
  m.elements.forEach((e,k)=>{
    const mat=m.materials[m.elementMaterial[k]],limit=mat.limits?.stressMax;
    if(limit>0&&e.every(n=>fields.vm[n]*1e-6>limit))over.set(mat.card,limit);
  });
  return [...over].map(([card,limit])=>[`局部应力超过“${card.name}”的适用上限 ${limit} MPa，该处蠕变速率可能被低估。`,`Local stress exceeds the upper limit of "${card.nameEn||card.name}" (${limit} MPa); the creep rate may be underestimated there.`]);
}
async function creep(m,s,ctx){
  // Units: 100 MPa, 100 MN, m, h. CalculiX raises any Norton coefficient below 1e-20 to 1e-20;
  // published values in MPa^-n are often smaller, but A*100^n (the rate at 100 MPa) is not.
  const unit=100,scale=1e-6/unit;
  const N=m.coords.length,ref=20;
  const temperature=ctx.temperature||new Float32Array(N).fill(s.temperature);
  let lo=Infinity,hi=-Infinity;
  for(const t of temperature)if(Number.isFinite(t)){lo=Math.min(lo,t);hi=Math.max(hi,t);}
  // A uniform field causes no thermal strain here; an imported field keeps its expansion.
  const expand=Boolean(ctx.temperature);
  // CalculiX 2.22 does not interpolate a multi-temperature *CREEP table reliably, so elements
  // are grouped by temperature and every group gets its own coefficient. The bins are narrow
  // enough that the coefficient changes by at most 4 % across one (400 bins at most).
  const steepest=Math.max(...m.materials.map(mat=>mat.study.activation*1000/8.314462618/(lo+273.15)**2));
  const bins=hi-lo>1e-6?Math.max(1,Math.min(400,Math.ceil((hi-lo)*steepest/0.04))):1;
  const mean=e=>{const list=m.elements[e];let sum=0;for(const n of list)sum+=temperature[n];return sum/list.length;};
  const creepData={
    binOf:e=>Math.min(bins-1,Math.max(0,Math.floor((mean(e)-lo)/(hi-lo||1)*bins)))||0,
    cards:(mat,bin)=>{
      const p=mat.study,T=lo+(hi-lo)*(bin+0.5)/bins;
      const A=p.creepA*Math.exp(-(p.activation*1000/8.314462618)*(1/(T+273.15)-1/(p.creepTref+273.15)));
      return ['*CREEP,LAW=NORTON',`${fmt(A*unit**p.creepN)},${fmt(p.creepN)},${fmt(p.creepM)}`];
    }
  };
  const model=expand?m:{...m,materials:m.materials.map(mat=>({...mat,study:{...mat.study,thermalExpansion:0}}))};
  const h=header(model,s,{scale,active:ctx.active,temperature,referenceTemp:ref,creep:creepData,title:'creep analysis; 100 MPa, 100 MN, m, h'});
  if(!h.loadCards.length&&!expand)throw Error('模型没有载荷，请先施加载荷。');
  const T=s.duration,times=Array.from({length:s.frames-1},(_,i)=>T*(i+1)/(s.frames-1));
  // CalculiX never cuts an increment below 1e-6 of the step length. Highly stressed parts
  // need far smaller ones at the start, so a short start-up step comes before the real one.
  const instant=Math.min(1e-6,T*1e-9),startUp=T*1e-5;
  const lines=[...h.lines,'*TIME POINTS,NAME=TOUT,TIME=TOTAL TIME'];
  for(let i=0;i<times.length;i+=8)lines.push(times.slice(i,i+8).map(t=>(t+instant).toPrecision(12)).join(','));
  const load=[...(h.loadCards.length?['*CLOAD',...h.loadCards]:[]),'*TEMPERATURE',...h.thermal];
  lines.push('*STEP,INC=100','*STATIC',`${fmt(instant)},${fmt(instant)}`,...load,'*NODE FILE','U','*EL FILE','S,PEEQ','*END STEP');
  lines.push('*STEP,INC=100000',`*VISCO,CETOL=${fmt(s.cetol)}`,`${fmt(startUp*1e-3)},${fmt(startUp)},${fmt(startUp*1e-6)}`,'*NODE FILE,FREQUENCY=1000000','U','*EL FILE,FREQUENCY=1000000','S,PEEQ','*END STEP');
  lines.push('*STEP,INC=100000',`*VISCO,CETOL=${fmt(s.cetol)}`,`${fmt(startUp)},${(T-startUp).toPrecision(12)},${fmt(T*1e-6)},${fmt(T/(s.frames-1))}`,
    '*NODE FILE,TIME POINTS=TOUT','U','*EL FILE,TIME POINTS=TOUT','S,PEEQ','*END STEP');
  const onPoll=async()=>{
    const text=await fs.readFile(path.join(ctx.dir,'job.sta'),'latin1').catch(()=>'');
    const last=text.trim().split(/\r?\n/).at(-1)?.trim().split(/\s+/);
    const t=Number(last?.[4]);
    if(Number.isFinite(t))ctx.progress('solving',Math.min(1,t/T),{time:t});
  };
  const result=await execute(m,s,lines.join('\n')+'\n',{...ctx,onPoll});
  const sets=await dataSets(m,ctx.dir,ctx.signal);
  if(!sets.length)throw Error(result.failure||'CalculiX 没有输出结果。');
  ctx.progress('processing',0);
  let first=null,last=null,previous=-1;
  for(const set of sets){
    // Skip the end of the start-up step and the unconverged state written after a failure.
    if(set.step===2||!set.blocks.STRESS?.complete)continue;
    const time=set.step===1?0:Math.max(0,set.value-instant);
    if(time<=previous)continue;
    previous=time;
    const fields=fieldsFrom(m,set,{scale,temperature});
    if(time===0)fields.creep=new Float32Array(N);
    fields.creep??=new Float32Array(N);
    // Extrapolation from the integration points to the nodes can undershoot; an equivalent strain is never negative.
    for(let i=0;i<N;i++)if(fields.creep[i]<0)fields.creep[i]=0;
    first??=fields;last=fields;
    await ctx.writeFrame(fields,Number(time.toPrecision(9)));
  }
  if(!first)throw Error(result.failure||'CalculiX 没有输出结果。');
  const peak=(f,key)=>{let v=0;for(const x of f[key])if(x>v)v=x;return v;};
  const complete=previous>=T*(1-1e-4);
  return {solver:SOLVER,cpuThreads:result.threads,
    metrics:[
      {key:'creep',label:['最大蠕变应变','Largest creep strain'],value:peak(last,'creep')*100,unit:'%',level:peak(last,'creep')>0.01?'warning':'ok'},
      {key:'umag0',label:['初始最大位移','Initial displacement'],value:peak(first,'umag'),unit:'m'},
      {key:'umag',label:['最终最大位移','Final displacement'],value:peak(last,'umag'),unit:'m'},
      {key:'vm',label:['最终最大应力','Final peak stress'],value:peak(last,'vm')*1e-6,unit:'MPa'}
    ],
    meta:{elementType:h.solid.type,temperatureRange:[lo,hi]},
    notes:creepNotes(m,first),
    termination:complete?null:(result.stopped||{code:'solver-stop',message:`${result.failure||'CalculiX 提前停止'}，只保留到 ${previous.toPrecision(4)} h 的结果。`})};
}

module.exports={solverNodal,solveStatic,buckling,creep,header,fieldsFrom,bucklingFactors,executable,SOLVER};
