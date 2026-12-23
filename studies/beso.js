'use strict';
// BESO topology optimisation: writes the CalculiX model and beso_conf.py, runs the
// unmodified BESO scripts and turns the element states of each iteration into frames.
const fs=require('node:fs/promises');
const path=require('node:path');
const {existsSync}=require('node:fs');
const {ROOT,PYTHON,runTool}=require('./process');
const {region,quadraticForces}=require('./model');
const {executable}=require('../thermo-calculix');
const {meshCpuThreads}=require('../cpu-threads');
const Ccx=require('./ccx');

const HOME=path.join(ROOT,'third_party','beso');
const SOLVER=`BESO + ${Ccx.SOLVER}`;
const f=v=>String(Number(v.toPrecision(12)));
const EDGES={2:[[0,1],[1,2],[2,0]],3:[[0,1],[1,2],[2,0],[0,3],[1,3],[2,3]]};

function quadraticMesh(m,quadratic){
  const nodes=m.coords.map(p=>[...p]),mids=new Map(),parents=[];
  const elements=m.elements.map(e=>{
    if(!quadratic)return [...e];
    return [...e,...EDGES[m.dimension].map(([a,b])=>{
      const p=Math.min(e[a],e[b]),q=Math.max(e[a],e[b]),key=`${p},${q}`;
      if(!mids.has(key)){mids.set(key,nodes.length);parents.push([p,q]);nodes.push(nodes[p].map((v,d)=>(v+nodes[q][d])/2));}
      return mids.get(key);
    })];
  });
  return {nodes,elements,parents,mid:(a,b)=>mids.get(a<b?`${a},${b}`:`${b},${a}`)};
}

async function run(m,s,ctx){
  const {dir}=ctx,N=m.coords.length,spatial=m.dimension===3;
  const quadratic=m.elements.length<=(spatial?20000:60000);
  const mesh=quadraticMesh(m,quadratic);
  const loadedOrFixed=new Uint8Array(N);
  let anyLoad=false,anyFixed=false;
  for(let i=0;i<N;i++)for(let d=0;d<m.dimension;d++){
    if(m.fixed[i*3+d]){loadedOrFixed[i]=1;anyFixed=true;}
    else if(m.force[i*3+d]){loadedOrFixed[i]=1;anyLoad=true;}
  }
  if(!anyFixed)throw Error('模型没有约束，请先设置固定位置。');
  if(!anyLoad)throw Error('模型没有载荷，请先施加载荷。');
  // One set per material and role; only the design sets change during the run.
  const sets=new Map();
  m.elements.forEach((e,k)=>{
    const fixedRegion=!region(s,'topology',m.elementRegions[k],'design');
    const keep=fixedRegion||(s.keepLoaded&&e.some(n=>loadedOrFixed[n]));
    const name=`${keep?'K':'D'}${m.elementMaterial[k]+1}X`;
    if(!sets.has(name))sets.set(name,{name,design:!keep,material:m.materials[m.elementMaterial[k]],elements:[]});
    sets.get(name).elements.push(k);
  });
  if(![...sets.values()].some(v=>v.design))throw Error('没有可以优化的单元，请让至少一个区域参与优化。');
  const type=spatial?(quadratic?'C3D10':'C3D4'):`CP${s.planeMode==='strain'?'E':'S'}${quadratic?6:3}`;
  const lines=['*NODE',...mesh.nodes.map((p,i)=>`${i+1},${p.map(f).join(',')}`)];
  for(const set of sets.values()){
    lines.push(`*ELEMENT, TYPE=${type}, ELSET=${set.name}`);
    for(const k of set.elements)lines.push([k+1,...mesh.elements[k].map(n=>n+1)].join(','));
  }
  for(const set of sets.values())if(!set.design)lines.push(`*MATERIAL, NAME=M${set.name}`,'*ELASTIC',`${f(set.material.E)},${f(set.material.nu)}`,
    `*SOLID SECTION, ELSET=${set.name}, MATERIAL=M${set.name}`,...(spatial?[]:['1.0']));
  const supports=[];
  for(let i=0;i<N;i++)for(let d=0;d<m.dimension;d++)if(m.fixed[i*3+d])supports.push(`${i+1},${d+1},${d+1}`);
  mesh.parents.forEach(([p,q],i)=>{for(let d=0;d<m.dimension;d++)if(m.fixed[p*3+d]&&m.fixed[q*3+d])supports.push(`${N+i+1},${d+1},${d+1}`);});
  const loads=[];
  // Quadratic elements need consistent forces at the mid-side nodes as well.
  if(quadratic)for(const [key,v] of quadraticForces(m,mesh.mid)){const [i,d]=key.split(',').map(Number);loads.push(`${i+1},${d+1},${f(v)}`);}
  else for(let i=0;i<N;i++)for(let d=0;d<m.dimension;d++)if(m.force[i*3+d]&&!m.fixed[i*3+d])loads.push(`${i+1},${d+1},${f(m.force[i*3+d])}`);
  lines.push('*BOUNDARY',...supports,'*STEP','*STATIC','*CLOAD',...loads,'*NODE FILE','U','*EL FILE','S','*END STEP');
  await fs.writeFile(path.join(dir,'job.inp'),lines.join('\n')+'\n');

  const threads=meshCpuThreads(s.threads||0,m.elements.length,1500);
  const config=['import os','path = "."','path_calculix = os.environ["TENSORA_CCX"]','file_name = "job.inp"'];
  for(const set of sets.values()){
    const E=set.material.E,nu=set.material.nu,key=JSON.stringify(set.name),density=set.material.rho>0?set.material.rho:1;
    config.push(`domain_optimized[${key}] = ${set.design?'True':'False'}`,
      `domain_density[${key}] = ${set.design?`[${f(density*1e-6)}, ${f(density)}]`:`[${f(density)}]`}`,
      `domain_thickness[${key}] = ${set.design?'[1.0, 1.0]':'[1.0]'}`,`domain_offset[${key}] = 0.0`,`domain_orientation[${key}] = []`,`domain_FI[${key}] = []`,
      `domain_material[${key}] = ${set.design?`["*ELASTIC\\n${f(E*1e-6)}, ${f(nu)}", "*ELASTIC\\n${f(E)}, ${f(nu)}"]`:`["*ELASTIC\\n${f(E)}, ${f(nu)}"]`}`,
      `domain_same_state[${key}] = False`);
  }
  config.push(`mass_goal_ratio = ${f(s.massRatio/100)}`,'continue_from = ""',
    `filter_list = [["simple", ${s.filterRadius>0?f(s.filterRadius):'"auto"'}]]`,
    'optimization_base = "stiffness"',`cpu_cores = ${threads}`,'FI_violated_tolerance = 1','decay_coefficient = -0.2','shells_as_composite = False',
    'reference_points = "integration points"','reference_value = "max"','sensitivity_averaging = True',
    `mass_addition_ratio = ${f(Math.min(s.additionRate,s.removalRate*0.9)/100)}`,`mass_removal_ratio = ${f(s.removalRate/100)}`,'ratio_type = "relative"','compensate_state_filter = False',
    'steps_superposition = []',`iterations_limit = ${s.maxIterations>0?s.maxIterations:'"auto"'}`,'tolerance = 1e-3','displacement_graph = []',
    'save_iteration_results = 1','save_solver_files = ""','save_resulting_format = "csv"');
  await fs.writeFile(path.join(dir,'beso_conf.py'),config.join('\n')+'\n');

  let limit=s.maxIterations||0,iteration=0;
  const energy=[];
  ctx.progress('solving',0);
  const {code,log,stopped}=await runTool(PYTHON,['-I',path.join(__dirname,'bridge','run_beso.py'),HOME],{cwd:dir,signal:ctx.signal,timeoutMs:ctx.timeoutMs,
    env:{...process.env,TENSORA_CCX:executable,PYTHONUTF8:'1'},
    onLine:line=>{
      let v;
      if((v=/iterations_limit set automatically to (\d+)/.exec(line)))limit=Number(v[1]);
      if((v=/new iteration number (\d+)/.exec(line))){iteration=Number(v[1]);ctx.progress('solving',limit?Math.min(0.99,iteration/limit):0,{step:iteration});}
      if((v=/energy_density_mean\s*=\s*([\d.eE+-]+)/.exec(line)))energy.push(Number(v[1]));
    }});
  await fs.writeFile(path.join(dir,'solver.log'),log);
  const files=(await fs.readdir(dir)).filter(name=>/^file\d+\.csv$/.test(name)).sort();
  if(!files.length||(!stopped&&code))throw Error(stopped?.message||`BESO 计算失败：${log.trim().split(/\r?\n/).at(-1)}`);

  ctx.progress('processing',0);
  const share=new Float32Array(N);
  for(const e of m.elements)for(const n of e)share[n]++;
  let state=null;
  // Domains outside the design keep their single state 0 in BESO; here they always count as material.
  const designed=new Uint8Array(m.elements.length);
  for(const set of sets.values())if(set.design)for(const k of set.elements)designed[k]=1;
  const readStates=async name=>{
    const out=new Uint8Array(m.elements.length).fill(1);
    for(const line of (await fs.readFile(path.join(dir,name),'latin1')).split(/\r?\n/).slice(1)){
      const p=line.split(',');if(p.length>4&&designed[Number(p[0])-1])out[Number(p[0])-1]=Number(p[4])>0?1:0;
    }
    return out;
  };
  const densities=[];
  for(const name of files){
    state=await readStates(name);
    const density=new Float32Array(N);
    m.elements.forEach((e,k)=>{if(state[k])for(const n of e)density[n]+=1/share[n];});
    densities.push({density,state});
  }
  // Check the first and last layout with the same static solution as the other modules.
  const solve=async(folder,active)=>{
    const sub=path.join(dir,folder);await fs.mkdir(sub,{recursive:true});
    return (await Ccx.solveStatic(m,{...s,elementOrder:quadratic?'quadratic':'linear'},{...ctx,dir:sub,progress:()=>{},active})).fields;
  };
  const aborted=Boolean(stopped);
  const before=aborted?null:await solve('check-full',null);
  let after=aborted?null:await solve('check-final',state);
  const peak=(fields,key)=>{let v=0;for(const x of fields[key])if(x>v)v=x;return v;};
  // Loads on a part that is cut off, or held by single nodes, move almost freely: no valid stress.
  const broken=Boolean(after)&&!(peak(after,'umag')<=1e3*peak(before,'umag'));
  if(broken)after=null;
  for(let k=0;k<densities.length;k++){
    const {density,state:mask}=densities[k],stress=k===0?before:k===densities.length-1?after:null;
    const none=()=>new Float32Array(N).fill(NaN);
    // A run stopped early has no static check, so it only has layouts.
    await ctx.writeFrame(aborted?{density}:{density,vm:stress?.vm||none(),umag:stress?.umag||none(),ux:stress?.ux||none(),uy:stress?.uy||none(),uz:stress?.uz||none()},k);
    await ctx.writeMask(k,mask);
  }
  await Promise.all((await fs.readdir(dir)).filter(name=>/^file\d+|^resulting_states/.test(name)).map(name=>fs.rm(path.join(dir,name),{force:true})));
  const size=k=>{
    const p=m.elements[k].map(i=>m.coords[i]),u=p[1].map((v,d)=>v-p[0][d]),v=p[2].map((w,d)=>w-p[0][d]);
    if(!spatial)return Math.abs(u[0]*v[1]-u[1]*v[0])/2;
    const w=p[3].map((x,d)=>x-p[0][d]);
    return Math.abs(u[0]*(v[1]*w[2]-v[2]*w[1])-u[1]*(v[0]*w[2]-v[2]*w[0])+u[2]*(v[0]*w[1]-v[1]*w[0]))/6;
  };
  let kept=0,total=0,mass=0;
  m.elements.forEach((_,k)=>{const v=size(k);total+=v;if(state[k]){kept+=v;mass+=v*(m.materials[m.elementMaterial[k]].rho||0);}});
  const metrics=[{key:'kept',label:['保留材料','Material kept'],value:kept/total*100,unit:'%'},{key:'iterations',label:['迭代次数','Iterations'],value:files.length-1,unit:''}];
  if(mass>0)metrics.push({key:'mass',label:['优化后质量','Mass (optimised)'],value:mass,unit:spatial?'kg':'kg/m'});
  if(broken)metrics.push({key:'path',label:['传力路径','Load path'],value:0,unit:'',text:['不连续','Interrupted'],level:'error'});
  if(after){
    metrics.push({key:'umag',label:['最大位移（优化后）','Peak displacement (optimised)'],value:peak(after,'umag'),unit:'m'},
      {key:'stiffness',label:['优化前后位移比','Displacement ratio to the full design'],value:peak(after,'umag')/peak(before,'umag'),unit:'×'},
      {key:'vm',label:['最大应力（优化后）','Peak stress (optimised)'],value:peak(after,'vm')*1e-6,unit:'MPa'});
    // Stress against the allowable value of the material of each remaining element.
    let use=0;
    m.elements.forEach((e,k)=>{const limit=m.materials[m.elementMaterial[k]].study.allowableStress;if(state[k]&&limit>0)use=Math.max(use,...e.map(n=>after.vm[n]*1e-6/limit).filter(Number.isFinite));});
    if(use>0)metrics.push({key:'utilisation',label:['最大应力 / 许用应力','Peak / allowable stress'],value:use,unit:'×',level:use>1?'error':use>0.8?'warning':'ok'});
  }
  return {solver:SOLVER,cpuThreads:threads,metrics,masked:true,openFrame:densities.length-1,
    notes:[...(broken?[['最终布局未形成连续的传力路径，位移与应力无效；请提高保留材料比例、设置最小构件尺寸或加密网格后重新计算。','The final layout has no continuous load path, so displacement and stress are not valid. Keep more material, set a minimum member size or refine the mesh, then run again.']]:[]),['优化结果为概念布局，边界呈锯齿状；应据此重建光滑几何后再进行强度校核。','The result is a concept layout with jagged edges. Redraw a smooth part from it and check its strength.']],
    meta:{elementType:type,energy},
    termination:aborted?{code:stopped.code,message:`计算已停止，已保留 ${densities.length} 步布局。`}:null};
}

module.exports={run,SOLVER,available:()=>existsSync(path.join(HOME,'beso_main.py'))&&existsSync(PYTHON)&&existsSync(executable)};
