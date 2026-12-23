'use strict';
// Elmer FEM 26.2 adapter: static current with Joule heating, electrostatics, 2D
// magnetostatics and the Helmholtz equation. This file only writes the mesh and the
// .sif case, starts ElmerSolver.exe and reads its VTU output.
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {ROOT,runTool,readVtu}=require('./process');
const {exteriorFaces,outwardNormal,faceKey,region}=require('./model');

const HOME=path.join(ROOT,'third_party','elmer','runtime-win-x64');
const executable=path.join(HOME,'bin','ElmerSolver.exe');
const SOLVER='Elmer FEM 26.2';
const EPS0=8.8541878128e-12,MU0=4e-7*Math.PI;

const f=v=>{if(!Number.isFinite(v))throw Error('Elmer 输入数值无效。');return Number(v.toPrecision(14)).toString();};
const real=v=>`Real ${f(v)}`;

function section(name,entries){
  const lines=[name];
  for(const [key,value] of Object.entries(entries))if(value!==undefined&&value!==null)lines.push(`  ${key} = ${value}`);
  lines.push('End','');
  return lines.join('\n');
}

// Writes an Elmer mesh of the chosen elements. `bodyOf(e)` gives the body number and
// `boundaryOf(face)` the boundary number of an exterior or named face.
async function writeMesh(dir,m,{elements,bodyOf,named=new Map(),exteriorId}){
  const nodeOf=new Int32Array(m.coords.length).fill(-1),nodes=[];
  for(const e of elements)for(const n of m.elements[e])if(nodeOf[n]<0){nodeOf[n]=nodes.length;nodes.push(n);}
  const spatial=m.dimension===3;
  const parents=new Map();
  const local=spatial?[[0,1,2],[0,1,3],[1,2,3],[0,2,3]]:[[0,1],[1,2],[2,0]];
  elements.forEach((e,i)=>{for(const q of local){
    const face=q.map(k=>m.elements[e][k]),key=faceKey(face),old=parents.get(key);
    if(old)old.parents.push(i+1);else parents.set(key,{nodes:face,parents:[i+1],element:e});
  }});
  const boundary=[],faces=[];
  for(const [key,face] of parents){
    const id=named.get(key)??(face.parents.length===1?exteriorId?.(face,key):undefined);
    if(id===undefined||id===null)continue;
    boundary.push(`${boundary.length+1} ${id} ${face.parents[0]} ${face.parents[1]||0} ${spatial?303:202} ${face.nodes.map(n=>nodeOf[n]+1).join(' ')}`);
    faces.push({...face,id,key});
  }
  const mesh=path.join(dir,'mesh'),type=spatial?504:303;
  await fs.mkdir(mesh,{recursive:true});
  await Promise.all([
    fs.writeFile(path.join(mesh,'mesh.header'),`${nodes.length} ${elements.length} ${boundary.length}\n2\n${type} ${elements.length}\n${spatial?'303':'202'} ${boundary.length}\n`),
    fs.writeFile(path.join(mesh,'mesh.nodes'),nodes.map((n,i)=>`${i+1} -1 ${m.coords[n].map(f).join(' ')}`).join('\n')+'\n'),
    fs.writeFile(path.join(mesh,'mesh.elements'),elements.map((e,i)=>`${i+1} ${bodyOf(e)} ${type} ${m.elements[e].map(n=>nodeOf[n]+1).join(' ')}`).join('\n')+'\n'),
    fs.writeFile(path.join(mesh,'mesh.boundary'),boundary.join('\n')+'\n')
  ]);
  return {nodes,nodeOf,faces};
}

const symmetric=n=>n>60000
  ?{'Linear System Solver':'Iterative','Linear System Iterative Method':'BiCGStab','Linear System Preconditioning':'ILU1','Linear System Max Iterations':'5000','Linear System Convergence Tolerance':'1.0e-10','Linear System Residual Output':'50'}
  :{'Linear System Solver':'Direct','Linear System Direct Method':'UMFPACK'};
const indefinite=n=>n>60000
  ?{'Linear System Solver':'Iterative','Linear System Iterative Method':'BiCGStabl','BiCGstabl polynomial degree':'4','Linear System Preconditioning':'ILUT','Linear System ILUT Tolerance':'1.0e-3','Linear System Max Iterations':'5000','Linear System Convergence Tolerance':'1.0e-8','Linear System Residual Output':'50'}
  :{'Linear System Solver':'Direct','Linear System Direct Method':'UMFPACK'};
const once={'Nonlinear System Max Iterations':'1','Steady State Convergence Tolerance':'1.0e-6'};
const output=(id,fields)=>section(`Solver ${id}`,{Equation:'"Result output"','Exec Solver':'After Simulation',Procedure:'"ResultOutputSolve" "ResultOutputSolver"',
  'Output File Name':'"case"','Output Format':'vtu','Ascii Output':'True','Single Precision':'False','Save Geometry Ids':'Logical False',
  ...Object.fromEntries(fields.map((name,i)=>[name[0]+` ${i+1}`,name[1]]))});
const header=()=>'Check Keywords "Warn"\n\n'+'Header\n  Mesh DB "." "mesh"\n  Results Directory "."\nEnd\n\n';

async function solve(dir,sif,{signal,timeoutMs,threads=1}){
  await fs.writeFile(path.join(dir,'case.sif'),sif);
  await fs.writeFile(path.join(dir,'ELMERSOLVER_STARTINFO'),'case.sif\n1\n');
  // Paths relative to the run folder stay ASCII even when the program folder is not.
  const home=path.relative(dir,HOME).replace(/\\/g,'/')||HOME;
  const env={...process.env,ELMER_HOME:home,ELMERSOLVER_HOME:`${home}/share/elmersolver`,
    PATH:`${path.join(HOME,'bin')};${path.join(HOME,'share','elmersolver','lib')};${process.env.PATH||''}`,
    OMP_NUM_THREADS:String(threads),OPENBLAS_NUM_THREADS:String(threads)};
  const {code,log,stopped}=await runTool(executable,[],{cwd:dir,env,signal,timeoutMs});
  await fs.writeFile(path.join(dir,'solver.log'),log);
  if(stopped)throw Error(stopped.message);
  const error=log.match(/ERROR::?\s*([^\r\n]*)/)?.[1];
  if(error||code||!/ALL DONE/.test(log))throw Error(`Elmer 计算失败：${error||`退出码 ${code}`}`);
  if(/failed convergence|did not converge/i.test(log))throw Error('Elmer 线性方程组没有收敛，请检查材料参数和边界条件。');
  const out=path.join(dir,'mesh');
  const file=(await fs.readdir(out)).filter(name=>/^case.*\.vtu$/.test(name)).sort().at(-1);
  if(!file)throw Error('Elmer 没有输出结果。');
  const result=await readVtu(path.join(out,file));
  await fs.rm(path.join(out,file),{force:true});
  return result;
}

// Submesh values -> model nodes.
function spread(count,map,data,component=0){
  const out=new Float32Array(count).fill(NaN);
  if(!data)throw Error('Elmer 结果缺少所需的场。');
  map.nodes.forEach((n,i)=>{out[n]=data.values[i*data.width+component];});
  return out;
}
const magnitude=(count,map,data)=>{
  const out=new Float32Array(count).fill(NaN);
  if(!data)throw Error('Elmer 结果缺少所需的场。');
  map.nodes.forEach((n,i)=>{let sum=0;for(let k=0;k<data.width;k++)sum+=data.values[i*data.width+k]**2;out[n]=Math.sqrt(sum);});
  return out;
};
const peak=(values,abs=false)=>{let v=-Infinity;for(const x of values)if(Number.isFinite(x))v=Math.max(v,abs?Math.abs(x):x);return v;};

function elementSize(m,e){
  const p=m.elements[e].map(i=>m.coords[i]);
  const u=p[1].map((v,d)=>v-p[0][d]),v=p[2].map((w,d)=>w-p[0][d]);
  if(m.dimension===2)return Math.abs(u[0]*v[1]-u[1]*v[0])/2;
  const w=p[3].map((x,d)=>x-p[0][d]);
  return Math.abs(u[0]*(v[1]*w[2]-v[2]*w[1])-u[1]*(v[0]*w[2]-v[2]*w[0])+u[2]*(v[0]*w[1]-v[1]*w[0]))/6;
}
function integrate(m,values){
  let sum=0;
  m.elements.forEach((e,k)=>{let mean=0;for(const n of e)mean+=values[n];sum+=mean/e.length*elementSize(m,k);});
  return sum;
}

// ---------------------------------------------------------------- electric & magnetic
async function electric(m,s,ctx){
  const N=m.coords.length,{dir}=ctx,kind=s.analysis;
  const bodies=[];                                 // one body per (region, material)
  const bodyIndex=new Map(),bodyOf=new Int32Array(m.elements.length);
  m.elements.forEach((_,e)=>{
    const key=`${m.elementRegions[e]}|${m.elementMaterial[e]}`;
    if(!bodyIndex.has(key)){bodyIndex.set(key,bodies.length+1);bodies.push({region:m.elementRegions[e],material:m.elementMaterial[e]});}
    bodyOf[e]=bodyIndex.get(key);
  });
  const slots=kind==='magnetostatic'?['magnetic']:kind==='joule'?['electric','thermal']:['electric'];
  const named=new Map(),conditions=[];
  for(const b of m.boundaries){
    const set=Object.fromEntries(slots.map(slot=>[slot,s.boundaries[slot]?.[b.id]]));
    if(!Object.values(set).some(Boolean))continue;
    conditions.push(set);
    for(const face of b.faces)named.set(faceKey(face),conditions.length);
  }
  conditions.push({});                             // remaining exterior faces
  const defaultId=conditions.length;
  const map=await writeMesh(dir,m,{elements:m.elements.map((_,e)=>e),bodyOf:e=>bodyOf[e],named,exteriorId:()=>defaultId});
  ctx.progress('solving',0.1);

  const parts=[header(),section('Simulation',{'Max Output Level':'5','Coordinate System':'Cartesian','Simulation Type':'Steady state','Steady State Max Iterations':'1'}),
    section('Constants',{'Permittivity Of Vacuum':real(EPS0),'Permeability of Vacuum':real(MU0)})];
  bodies.forEach((b,i)=>parts.push(section(`Body ${i+1}`,{'Target Bodies(1)':String(i+1),Equation:'1',Material:String(kind==='magnetostatic'?i+1:b.material+1),
    'Body Force':kind==='magnetostatic'?String(i+1):kind==='joule'?'1':null})));
  if(kind!=='magnetostatic')m.materials.forEach((mat,k)=>{
    const p=mat.study;
    parts.push(section(`Material ${k+1}`,kind==='joule'?{Density:'Real 1.0','Heat Conductivity':real(p.thermalConductivity),'Electric Conductivity':real(p.electricConductivity)}
      :{'Relative Permittivity':real(p.permittivity)}));
  });
  const direct=symmetric(N);
  if(kind==='joule'){
    parts.push(section('Body Force 1',{'Joule Heat':'Logical True'}),
      section('Solver 1',{Equation:'"Static current"',Procedure:'"StatCurrentSolve" "StatCurrentSolver"',Variable:'"Potential"','Variable DOFs':'1','Calculate Volume Current':'True','Calculate Joule Heating':'True',...direct,...once}),
      section('Solver 2',{Equation:'"Heat"',Procedure:'"HeatSolve" "HeatSolver"',Variable:'"Temperature"','Variable DOFs':'1',...direct,...once}),
      output(3,[]),section('Equation 1',{'Active Solvers(3)':'1 2 3'}));
  }else if(kind==='electrostatic'){
    parts.push(section('Solver 1',{Equation:'"Electrostatics"',Procedure:'"StatElecSolve" "StatElecSolver"',Variable:'"Potential"','Variable DOFs':'1','Calculate Electric Field':'True','Calculate Electric Energy':'True',...direct,...once}),
      output(2,[]),section('Equation 1',{'Active Solvers(2)':'1 2'}));
  }else{
    bodies.forEach((b,i)=>{
      const mu=m.materials[b.material].study.permeability,of=key=>region(s,'electric',b.region,key);
      parts.push(section(`Material ${i+1}`,{'Relative Permeability':real(mu),
          'Magnetization 1':real(of('remanenceX')/MU0/mu),'Magnetization 2':real(of('remanenceY')/MU0/mu)}),
        section(`Body Force ${i+1}`,{'Current Density':real(of('currentDensity'))}));
    });
    parts.push(section('Solver 1',{Equation:'"MgDyn2D"',Procedure:'"MagnetoDynamics2D" "MagnetoDynamics2D"',Variable:'"Potential"','Variable DOFs':'1',...direct,...once}),
      section('Solver 2',{Equation:'"Fields"',Procedure:'"MagnetoDynamics" "MagnetoDynamicsCalcFields"','Potential Variable':'"Potential"','Calculate Magnetic Field Strength':'True',
        'Calculate Nodal Fields':'True','Calculate Elemental Fields':'False',...direct,...once}),
      output(3,[]),section('Equation 1',{'Active Solvers(3)':'1 2 3'}));
  }
  conditions.forEach((set,i)=>{
    const card={'Target Boundaries(1)':String(i+1)};
    const e=set.electric;
    if(e?.kind==='potential')card.Potential=real(e.potential);
    if(e?.kind==='current'){card['Current Density BC']='Logical True';card['Current Density']=real(e.current);}
    if(e?.kind==='charge'){card['Electric Flux BC']='Logical True';card['Electric Flux']=real(e.charge);}
    if(kind==='joule'){
      const t=set.thermal;
      if(t?.kind==='temperature')card.Temperature=real(t.temperature);
      else if(t?.kind!=='adiabatic'){
        const film=t?.kind==='convection'?t.film:s.film,ambient=t?.kind==='convection'?t.ambient:s.ambient;
        if(film>0){card['Heat Transfer Coefficient']=real(film);card['External Temperature']=real(ambient);}
      }
    }
    if(kind==='magnetostatic'&&set.magnetic?.kind!=='natural')card.Potential='Real 0.0';
    parts.push(section(`Boundary Condition ${i+1}`,card));
  });
  const data=await solve(dir,parts.join('\n'),{...ctx,threads:1});
  ctx.progress('processing',0.5);

  const fields={},metrics=[],perDepth=m.dimension===2,saturated=new Map();
  const potentials=Object.values(s.boundaries.electric||{}).filter(b=>b.kind==='potential').map(b=>b.potential);
  const drop=potentials.length?Math.max(...potentials)-Math.min(...potentials):0,two=new Set(potentials).size===2;
  if(kind==='joule'){
    fields.temp=spread(N,map,data.temperature);
    fields.potential=spread(N,map,data.potential);
    fields.jmag=magnitude(N,map,data['volume current']);
    fields.joule=spread(N,map,data['joule heating']);
    const power=integrate(m,fields.joule);
    metrics.push({key:'temp',label:['最高温度','Peak temperature'],value:peak(fields.temp),unit:'°C'},
      {key:'power',label:['发热功率','Heating power'],value:power,unit:perDepth?'W/m':'W'});
    if(two&&power>0)metrics.push({key:'resistance',label:['等效电阻','Resistance'],value:drop*drop/power,unit:perDepth?'Ω·m':'Ω'});
    metrics.push({key:'jmag',label:['最大电流密度','Peak current density'],value:peak(fields.jmag),unit:'A/m²'});
  }else if(kind==='electrostatic'){
    fields.potential=spread(N,map,data.potential);
    fields.emag=magnitude(N,map,data['electric field']);
    const w=new Float32Array(N).fill(0);
    let energy=0;
    m.elements.forEach((e,k)=>{
      const g=gradient(m,e,fields.potential);
      energy+=EPS0*m.materials[m.elementMaterial[k]].study.permittivity/2*(g[0]**2+g[1]**2+g[2]**2)*elementSize(m,k);
    });
    metrics.push({key:'emag',label:['最大电场强度','Peak field strength'],value:peak(fields.emag),unit:'V/m'},
      {key:'energy',label:['电场能量','Field energy'],value:energy,unit:perDepth?'J/m':'J'});
    // Field strength against the dielectric strength of each material (MV/m on the card).
    let use=0;
    m.elements.forEach((e,k)=>{const limit=m.materials[m.elementMaterial[k]].study.dielectricStrength;if(limit>0)use=Math.max(use,Math.hypot(...gradient(m,e,fields.potential))/(limit*1e6));});
    if(use>0)metrics.push({key:'insulation',label:['场强 / 介电强度','Field / dielectric strength'],value:use,unit:'×',level:use>=1?'error':use>=0.5?'warning':'ok'});
    if(two&&drop>0)metrics.push({key:'capacitance',label:['电容','Capacitance'],value:2*energy/drop**2*1e12,unit:perDepth?'pF/m':'pF'});
  }else{
    fields.bmag=magnitude(N,map,data['magnetic flux density']);
    fields.az=spread(N,map,data.potential);
    let energy=0;
    m.elements.forEach((e,k)=>{
      const g=gradient(m,e,fields.az);
      energy+=(g[0]**2+g[1]**2)/(2*MU0*m.materials[m.elementMaterial[k]].study.permeability)*elementSize(m,k);
    });
    // Only materials with a saturation value on their card are checked.
    for(const [k,e] of m.elements.entries()){
      const mat=m.materials[m.elementMaterial[k]],limit=mat.study.saturation;
      if(limit>0&&Math.hypot(...gradient(m,e,fields.az))>limit)saturated.set(mat.name||'',limit);
    }
    metrics.push({key:'bmag',label:['最大磁感应强度','Peak flux density'],value:peak(fields.bmag),unit:'T',level:saturated.size?'warning':'ok'},
      ...(bodies.some(b=>region(s,'electric',b.region,'remanenceX')||region(s,'electric',b.region,'remanenceY'))?[]:[{key:'energy',label:['磁场能量','Field energy'],value:energy,unit:'J/m'}]));
  }
  for(const [key,values] of Object.entries(fields))if(!Array.prototype.some.call(values,Number.isFinite))throw Error(`Elmer 结果 ${key} 无效。`);
  const outcome={solver:SOLVER,cpuThreads:1,metrics,notes:[],meta:{}};
  for(const [name,limit] of saturated)outcome.notes.push([`“${name}”的磁感应强度超过饱和值 ${limit} T；本模块按恒定磁导率求解，结果偏高。`,`Flux density in "${name}" exceeds its saturation value of ${limit} T; this module uses constant permeability, so the result is too high.`]);
  if(kind==='joule'&&s.thermalStress){
    ctx.progress('stress',0.6);
    const {solveStatic,SOLVER:ccx}=require('./ccx');
    const sub=path.join(dir,'stress');
    await fs.mkdir(sub,{recursive:true});
    const stress=await solveStatic(m,{...s,elementOrder:'quadratic'},{...ctx,dir:sub,progress:()=>{},temperature:fields.temp,referenceTemp:s.ambient});
    Object.assign(fields,stress.fields);
    outcome.solver=`${SOLVER} + ${ccx}`;outcome.cpuThreads=stress.threads;
    metrics.push({key:'vm',label:['最大热应力','Peak thermal stress'],value:peak(fields.vm)*1e-6,unit:'MPa'},
      {key:'umag',label:['最大变形','Peak displacement'],value:peak(fields.umag),unit:'m'});
  }
  await ctx.writeFrame(fields,0);
  return outcome;
}

// Constant gradient of a nodal field in a linear triangle or tetrahedron.
function gradient(m,e,values){
  const p=e.map(i=>m.coords[i]),d=e.map(i=>values[i]-values[e[0]]);
  if(m.dimension===2){
    const [x1,y1]=[p[1][0]-p[0][0],p[1][1]-p[0][1]],[x2,y2]=[p[2][0]-p[0][0],p[2][1]-p[0][1]],det=x1*y2-x2*y1;
    return [(d[1]*y2-d[2]*y1)/det,(x1*d[2]-x2*d[1])/det,0];
  }
  const a=[1,2,3].map(k=>p[k].map((v,i)=>v-p[0][i]));
  const cross=(u,v)=>[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
  const c=[cross(a[1],a[2]),cross(a[2],a[0]),cross(a[0],a[1])],det=a[0][0]*c[0][0]+a[0][1]*c[0][1]+a[0][2]*c[0][2];
  return [0,1,2].map(i=>(d[1]*c[0][i]+d[2]*c[1][i]+d[3]*c[2][i])/det);
}

// ---------------------------------------------------------------- acoustics
// Elmer restart file holding nodal boundary fluxes, so that a spatially varying
// surface velocity can be prescribed without one boundary card per node.
function restartFile(names,arrays){
  const n=arrays[0].length;
  const lines=[' ASCII 3','!File started at: TENSORA',' Degrees of freedom: '];
  names.forEach(name=>lines.push(`${name.padEnd(25)}:${String(n).padStart(9)}${String(n).padStart(8)}${String(1).padStart(4)} : helmholtz`));
  lines.push(` Total DOFs:${String(names.length).padStart(13)}`,` Number Of Nodes:${String(n).padStart(13)}`,'Time:       1      1  1.00000000E+000');
  arrays.forEach((values,k)=>{
    lines.push(names[k],`Perm:${String(n).padStart(13)}${String(n).padStart(13)}`);
    for(let i=0;i<n;i++)lines.push(`${i+1} ${i+1}`);
    for(let i=0;i<n;i++)lines.push(Number(values[i]).toExponential(15));
  });
  return lines.join('\n')+'\n';
}

// `motion(frequencyIndex)` returns {re,im} nodal displacement vectors of the structure.
async function acoustic(m,s,ctx,{elements=null,motion=null}={}){
  const N=m.coords.length,list=elements||m.elements.map((_,e)=>e);
  const named=new Map(),conditions=[];
  for(const b of m.boundaries){
    const set=s.boundaries.sound[b.id];
    if(!set)continue;
    conditions.push(set);
    for(const face of b.faces)named.set(faceKey(face),conditions.length);
  }
  let wetId=null;
  const outer=elements?new Set(exteriorFaces(m).map(face=>faceKey(face.nodes))):null;
  if(motion){conditions.push({kind:'structure'});wetId=conditions.length;}
  conditions.push({kind:'none'});
  const rigidId=conditions.length;
  const shared=path.join(ctx.dir,'acoustic');
  const map=await writeMesh(shared,m,{elements:list,bodyOf:()=>1,named,exteriorId:(_,key)=>outer&&!outer.has(key)?wetId:rigidId});
  const wet=motion?map.faces.filter(face=>face.id===wetId):[];
  if(motion&&!wet.length)throw Error('传声介质区域与振动结构没有接触面。');
  const n=map.nodes.length,rho=s.mediumDensity,c=s.soundSpeed;
  const frames=new Array(s.frequencies.length);
  let next=0,done=0;
  const one=async index=>{
    const frequency=s.frequencies[index],omega=2*Math.PI*frequency;
    const dir=path.join(shared,`f${String(index).padStart(3,'0')}`);
    await fs.mkdir(dir,{recursive:true});
    await fs.cp(path.join(shared,'mesh'),path.join(dir,'mesh'),{recursive:true});
    const parts=[header(),section('Simulation',{'Max Output Level':'5','Coordinate System':'Cartesian','Simulation Type':'Steady state','Steady State Max Iterations':'1',
      Frequency:real(frequency),...(motion?{'Restart File':'"flux.result"','Restart Position':'1','Restart Before Initial Conditions':'Logical True'}:{})}),
      section('Body 1',{'Target Bodies(1)':'1',Equation:'1',Material:'1'}),
      section('Material 1',{Density:real(rho),'Sound Speed':real(c)}),
      section('Solver 1',{Equation:'"Helmholtz"',Procedure:'"HelmholtzSolve" "HelmholtzSolver"',Variable:'-dofs 2 "Pressure Wave"',...indefinite(n),...once,
        ...(motion?{'Exported Variable 1':'-dofs 1 "fluxre"','Exported Variable 2':'-dofs 1 "fluxim"'}:{})}),
      output(2,[]),section('Equation 1',{'Active Solvers(2)':'1 2'})];
    conditions.forEach((b,i)=>{
      const card={'Target Boundaries(1)':String(i+1)};
      // Time factor e^{iωt}; a surface moving into the medium with velocity v gives ∂p/∂n = iωρv.
      if(b.kind==='velocity'){card['Wave Flux 1']=real(0);card['Wave Flux 2']=real(omega*rho*b.velocity);}
      if(b.kind==='pressure'){card['Pressure Wave 1']=real(b.pressure);card['Pressure Wave 2']=real(0);}
      if(b.kind==='impedance'){card['Wave Impedance 1']=real(b.impedance*c);card['Wave Impedance 2']=real(0);}
      if(b.kind==='structure'){card['Wave Flux 1']='Equals "fluxre"';card['Wave Flux 2']='Equals "fluxim"';}
      parts.push(section(`Boundary Condition ${i+1}`,card));
    });
    if(motion){
      // ∂p/∂n = ρω²(u·n), with n pointing out of the medium, averaged over the faces at a node.
      const {re,im}=motion(index),flux=[new Float64Array(n),new Float64Array(n)],weight=new Float64Array(n);
      for(const face of wet){
        const normal=outwardNormal(m,face.nodes,face.element);
        for(const node of face.nodes){
          const i=map.nodeOf[node];weight[i]++;
          for(let d=0;d<m.dimension;d++){flux[0][i]+=re[node*3+d]*normal[d];flux[1][i]+=im[node*3+d]*normal[d];}
        }
      }
      for(let i=0;i<n;i++)if(weight[i])for(const values of flux)values[i]*=rho*omega*omega/weight[i];
      await fs.writeFile(path.join(dir,'mesh','flux.result'),restartFile(['fluxre','fluxim'],flux));
    }
    const data=await solve(dir,parts.join('\n'),{...ctx,threads:1});
    await fs.rm(path.join(dir,'mesh'),{recursive:true,force:true});
    const p=data['pressure wave'],re=p?spread(N,map,p,0):spread(N,map,data['pressure wave 1']),im=p?spread(N,map,p,1):spread(N,map,data['pressure wave 2']);
    const pamp=new Float32Array(N).fill(NaN),spl=new Float32Array(N).fill(NaN);
    for(const node of map.nodes){
      pamp[node]=Math.hypot(re[node],im[node]);
      spl[node]=20*Math.log10(Math.max(pamp[node]/Math.SQRT2,1e-12)/(s.liquid?1e-6:20e-6));
    }
    frames[index]={spl,pamp,preal:re,pimag:im};
    ctx.progress('solving',++done/s.frequencies.length);
  };
  const workers=Math.min(s.frequencies.length,n>60000?1:Math.max(1,Math.min(4,Math.floor(os.availableParallelism()/2))));
  await Promise.all(Array.from({length:workers},async()=>{while(next<s.frequencies.length)await one(next++);}));
  let loud=-Infinity,at=0;
  for(let i=0;i<frames.length;i++){
    const level=peak(frames[i].spl);if(level>loud){loud=level;at=i;}
    await ctx.writeFrame(frames[i],s.frequencies[i]);
  }
  return {solver:SOLVER,cpuThreads:workers,openFrame:at,metrics:[
    {key:'spl',label:['最大声压级','Peak sound level'],value:loud,unit:'dB'},
    {key:'frequency',label:['最大声压级对应频率','Frequency of the peak level'],value:s.frequencies[at],unit:'Hz'}
  ],notes:[[`传声介质：声速 ${f(c)} m/s，密度 ${f(rho)} kg/m³；声压级参考值 ${s.liquid?1:20} μPa。`,`Medium: speed of sound ${f(c)} m/s, density ${f(rho)} kg/m³; level reference ${s.liquid?1:20} μPa.`]],meta:{acousticNodes:n}};
}

module.exports={electric,acoustic,elementSize,executable,SOLVER,HOME,writeMesh};
