'use strict';
// Conjugate Heat Transfer (CHT) and Fluid–Thermal–Structural Interaction (FTSI)
// multiphysics coupling pipeline for TENSORA (2D TRI3 and 3D TET4).
//
// Open-source solver architecture (zero hand-written PDE solvers):
//   Stage 1 (SU2 8.6.0 SOLVER=MULTIPHYSICS):
//     - Zone 0: Incompressible NS/RANS with INC_ENERGY_EQUATION=YES (constant
//       density or variable-density natural convection buoyancy) OR Compressible
//       Ideal-Gas NS/RANS.
//     - Zones 1..M: Solid HEAT_EQUATION zones (one per distinct solid material)
//       coupled across fluid-solid and solid-solid interfaces via
//       MARKER_CHT_INTERFACE + DIRECT_TEMPERATURE_ROBIN_HEATFLUX.
//   Stage 2 (FTSI mode, CalculiX 2.22 ccx.exe):
//     - Imports converged SU2 solid nodal temperatures (*TEMPERATURE) and SU2
//       interface pressure + viscous shear traction (*CLOAD) onto the solid mesh,
//       with temperature-dependent E(T), nu(T), alpha(T) and optional J2
//       thermo-elastoplasticity / NLGEOM from the Thermo Material Library.

const fs=require('node:fs/promises');
const {existsSync}=require('node:fs');
const path=require('node:path');
const {spawn}=require('node:child_process');
const FluidLibrary=require('./fluid-library');
const {readVtk,execute}=require('./blast3d-runner');
const ThermoCcx=require('./thermo-calculix');
const {meshCpuThreads,threadedEnvironment}=require('./cpu-threads');
const RunControl=require('./run-control');

const SU2=path.join(__dirname,'third_party','su2','runtime-win-x64','SU2_CFD.exe');
const CCX=ThermoCcx.executable;
const KELVIN=273.15;
const LIMITS={nodes:400000,cells:1500000,steps:20000,outer:300,frames:201};
const FLUID_BOUNDARY_KINDS=['inlet','outlet','wall','slip','farfield'];
const WALL_THERMAL_KINDS=['adiabatic','temperature','heatFlux'];

const CHT_FIELDS=[
  'temperature','dtemp','pressure','vmag','vx','vy','vz','vorticity','q','cp','density','mach',
  'heatFlux','qx','qy','qz','qmag','htc','nusselt',
  'ux','uy','uz','umag','sxx','syy','szz','sxy','syz','sxz','vm','eth','peeq',
  'flowUx','flowUy','flowUz'
];

const key=nodes=>[...nodes].sort((a,b)=>a-b).join(',');
const pick=(v,list,fb)=>list.includes(v)?v:fb;
const finite=(v,name,{min=-Infinity,max=Infinity,positive=false}={})=>{
  const n=Number(v);
  if(!Number.isFinite(n)||n<min||n>max||(positive&&!(n>0)))throw Error(`${name} 输入无效。`);
  return n;
};
const integer=(v,name,min,max)=>{
  const n=Number(v);
  if(!Number.isSafeInteger(n)||n<min||n>max)throw Error(`${name}须为 ${min}–${max} 的整数。`);
  return n;
};
const fmt=v=>{
  const [m,e]=Number(v).toPrecision(15).split('e');
  const t=m.includes('.')?m.replace(/\.?0+$/,''):m;
  return e===undefined?t:`${t}e${e}`;
};
const ccxFmt=v=>{
  if(!Number.isFinite(v))throw Error('CalculiX 卡片数值无效。');
  if(v===0)return '0';
  const t=String(Number(v.toPrecision(12)));
  return t.length<=20?t:v.toExponential(10);
};
const tuple=values=>`( ${values.join(', ')} )`;
const lines=obj=>Object.entries(obj).filter(([,v])=>v!==undefined&&v!==null).map(([k,v])=>`${k}= ${v}`).join('\n')+'\n';
const vonMises=(a,b,c,xy,yz,xz)=>Math.sqrt(Math.max(0,((a-b)**2+(b-c)**2+(c-a)**2)/2+3*(xy*xy+yz*yz+xz*xz)));

function toKelvin(c){
  const k=Number(c)+KELVIN;
  if(!Number.isFinite(k)||k<=1)throw Error(`温度 ${c} °C 无效（低于绝对零度）。`);
  return k;
}

// ---------------------------------------------------------------- settings
const CHT_DEFAULTS={
  engine:'cht',           // 'cht' (SU2 flow + solid heat) | 'ftsi' (SU2 CHT -> CalculiX stress)
  analysis:'steady',      // 'steady' | 'transient'
  plane:'strain',         // 'strain' | 'stress' (for 2D FTSI solid stress)
  turbulence:'none',      // 'none' | 'sa' | 'sst'
  buoyancy:false,         // variable-density natural convection for gases
  gravity:[0,-9.81,0],    // gravity vector for buoyancy (auto-defaults to [0,0,-9.81] in 3D)
  fluidInitialTemp:20,    // °C
  solidInitialTemp:20,    // °C
  referenceTemp:20,       // °C (stress-free temperature for FTSI thermal expansion)
  outerIterations:40,
  fluidIterations:40,
  solidIterations:25,
  timeStep:0.05,
  steps:20,
  frames:11,
  threads:4,
  convergence:-6,
  referencePressure:101325,
  finiteStrain:false,
  elementOrder:'linear',  // 'linear' | 'quadratic' for CalculiX FTSI stage
  includeFluidLoads:true,
  flowFirstOrder:false,
  flowCfl:null
};

function normalizeChtSettings(raw={},dimension){
  const s={...CHT_DEFAULTS,...raw};
  const out={
    engine:pick(s.engine,['cht','ftsi'],'cht'),
    analysis:pick(s.analysis,['steady','transient'],'steady'),
    plane:pick(s.plane,['strain','stress'],'strain'),
    turbulence:pick(s.turbulence,['none','sa','sst'],'none'),
    buoyancy:Boolean(s.buoyancy),
    gravity:Array.isArray(s.gravity)&&s.gravity.length>=dimension
      ?[0,1,2].map(d=>d<dimension?finite(s.gravity[d]??0,`重力分量 ${d+1}`):0)
      :(dimension===3?[0,0,-9.81]:[0,-9.81,0]),
    fluidInitialTemp:finite(s.fluidInitialTemp,'流体初始/参考温度',{min:-270,max:5000}),
    solidInitialTemp:finite(s.solidInitialTemp,'固体初始温度',{min:-270,max:5000}),
    referenceTemp:finite(s.referenceTemp,'无应力参考温度 Tref',{min:-270,max:5000}),
    outerIterations:integer(s.outerIterations,'耦合迭代次数',1,LIMITS.outer),
    fluidIterations:integer(s.fluidIterations,'流体内迭代次数',1,100000),
    solidIterations:integer(s.solidIterations,'固体传热内迭代次数',1,5000),
    timeStep:finite(s.timeStep,'时间步长',{positive:true}),
    steps:integer(s.steps,'时间步数',1,LIMITS.steps),
    frames:integer(s.frames,'保存帧数',2,LIMITS.frames),
    threads:integer(s.threads,'CPU 线程数',1,64),
    convergence:finite(s.convergence,'收敛判据',{min:-16,max:0}),
    referencePressure:finite(s.referencePressure,'参考压力',{min:0}),
    finiteStrain:Boolean(s.finiteStrain),
    elementOrder:pick(s.elementOrder,['linear','quadratic'],'linear'),
    includeFluidLoads:s.includeFluidLoads!==false,
    flowFirstOrder:Boolean(s.flowFirstOrder),
    flowCfl:s.flowCfl!=null&&s.flowCfl!==''?finite(s.flowCfl,'流体 CFL',{positive:true}):null,
    dimension
  };
  // Fluid exterior boundaries
  out.boundaries={};
  for(const [name,value] of Object.entries(s.boundaries||{})){
    if(!/^[A-Za-z0-9_-]{1,40}$/.test(name))continue;
    if(!FLUID_BOUNDARY_KINDS.includes(value?.kind))continue;
    const kind=value.kind;
    const b={kind};
    if(kind==='inlet'||kind==='farfield'){
      b.velocity=finite(value.velocity??1,`边界 ${name} 的流速`,{min:0});
      b.temperature=finite(value.temperature??out.fluidInitialTemp,`边界 ${name} 的来流温度`,{min:-270,max:5000});
      if(kind==='farfield'||Array.isArray(value.direction)){
        const dir=(value.direction||[1,0,0]).slice(0,3).map((v,i)=>finite(v??0,`边界 ${name} 的方向分量 ${i+1}`));
        const len=Math.hypot(...dir);
        if(!(len>0))throw Error(`边界 ${name} 的流动方向不能为零向量。`);
        b.direction=dir.map(v=>v/len);
      }
    }else if(kind==='outlet'){
      b.pressure=finite(value.pressure??0,`边界 ${name} 的出口压力`);
    }else if(kind==='wall'){
      b.thermalKind=pick(value.thermalKind,WALL_THERMAL_KINDS,'adiabatic');
      if(b.thermalKind==='temperature')b.temperature=finite(value.temperature??out.fluidInitialTemp,`壁面 ${name} 温度`,{min:-270,max:5000});
      if(b.thermalKind==='heatFlux')b.heatFlux=finite(value.heatFlux??0,`壁面 ${name} 热流密度`);
    }
    out.boundaries[name]=b;
  }
  // Solid exterior thermal boundaries (by original curve/surface marker name, e.g. C3 or S5)
  out.solidThermalBoundaries={};
  for(const [name,value] of Object.entries(s.solidThermalBoundaries||{})){
    if(!/^[A-Za-z0-9_-]{1,40}$/.test(name))continue;
    const kind=pick(value?.kind,WALL_THERMAL_KINDS,'adiabatic');
    if(kind==='adiabatic')continue;
    const entry={kind};
    if(kind==='temperature')entry.temperature=finite(value.temperature,`固体边界 ${name} 温度`,{min:-270,max:5000});
    if(kind==='heatFlux')entry.heatFlux=finite(value.heatFlux,`固体边界 ${name} 热流密度`);
    out.solidThermalBoundaries[name]=entry;
  }
  // Solid thermal & thermo-mechanical overrides (from bound/selected Thermo Material Library cards)
  out.solidThermalMaterials={};
  for(const [id,card] of Object.entries(s.solidThermalMaterials||{})){
    if(card&&typeof card==='object')out.solidThermalMaterials[String(id)]={...card};
  }
  return out;
}

function normalizeChtFluid(raw,s){
  if(!raw||typeof raw!=='object')throw Error('请选择流体材料。');
  const model=pick(raw.model,['incompressible','idealgas'],'incompressible');
  const fluid={
    id:String(raw.id||''),name:String(raw.name||'流体').slice(0,160),model,
    category:String(raw.category||(model==='idealgas'?'gas':'water')),
    density:finite(raw.density,'流体密度',{positive:true}),
    viscosity:finite(raw.viscosity,'动力黏度',{min:0})
  };
  if(model==='idealgas'){
    fluid.gamma=finite(raw.gamma??1.4,'比热比 γ',{min:1.0001,max:3});
    fluid.gasConstant=finite(raw.gasConstant??287.058,'气体常数 R',{positive:true});
    fluid.temperature=finite(raw.temperature??toKelvin(s.fluidInitialTemp),'参考温度',{positive:true});
  }
  const tp=FluidLibrary.thermalProps({...raw,...fluid});
  fluid.specificHeat=tp?.cp??(model==='idealgas'?(fluid.gamma*fluid.gasConstant)/(fluid.gamma-1):null);
  fluid.thermalConductivity=tp?.k??null;
  if(!(fluid.specificHeat>0))throw Error(`流体“${fluid.name}”缺少定压比热容 cp，请在流体材料库中补全热物性后再运行流-热耦合。`);
  if(!(fluid.thermalConductivity>0)){
    if(model==='idealgas'&&fluid.viscosity>0)fluid.thermalConductivity=(fluid.viscosity*fluid.specificHeat)/0.72;
    else throw Error(`流体“${fluid.name}”缺少导热系数 k，请在流体材料库中补全热物性后再运行流-热耦合。`);
  }
  fluid.prandtl=(fluid.viscosity*fluid.specificHeat)/fluid.thermalConductivity;
  fluid.prandtlTurbulent=tp?.prandtlTurbulent??0.85;
  fluid.molecularWeight=tp?.molecularWeight??28.96;
  fluid.thermalExpansion=tp?.thermalExpansion??null;
  if(s.buoyancy&&model==='incompressible'&&fluid.category!=='gas'){
    throw Error('SU2 变密度浮力自然对流模式目前仅适用于气体流体（如空气、氮气、氦气）；液体请关闭自然对流浮力或采用强迫对流。');
  }
  return fluid;
}

// ---------------------------------------------------------------- mesh splitting (1 fluid + M solid zones)
function cellFaces(cell,dim){
  if(dim===2){const [a,b,c]=cell;return [[a,b,c],[b,c,a],[c,a,b]];}
  const [a,b,c,d]=cell;return [[a,b,c,d],[a,b,d,c],[a,c,d,b],[b,c,d,a]];
}

function orientFace(model,nodesArr,ownerCell,dim){
  const face=[...nodesArr];
  const cell=model.cells[ownerCell],opp=cell.find(n=>!face.includes(n));
  if(dim===2){
    const [a,b]=face.map(n=>model.nodes[n]),o=model.nodes[opp];
    if((b[0]-a[0])*(o[1]-a[1])-(b[1]-a[1])*(o[0]-a[0])<0)face.reverse();
    return face;
  }
  const [a,b,c]=face.map(n=>model.nodes[n]),o=model.nodes[opp];
  const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
  const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
  if(n[0]*(o[0]-a[0])+n[1]*(o[1]-a[1])+n[2]*(o[2]-a[2])>0)[face[1],face[2]]=[face[2],face[1]];
  return face;
}

function resolveSolidMaterials(model,solidMaterialIds,settings){
  return solidMaterialIds.map(id=>{
    const base=model.materials?.[id];
    if(!base)throw Error('结构区域缺少基础材料，请先为结构/固体区域分配材料。');
    const ov=settings.solidThermalMaterials?.[id]||{};
    const k=finite(ov.thermalConductivity??base.thermalConductivity,`材料 ${base.name||id} 的导热系数 k`,{positive:true});
    const cp=finite(ov.specificHeat??base.specificHeat,`材料 ${base.name||id} 的比热容 cp`,{positive:true});
    const rho=finite(ov.density??base.density,`材料 ${base.name||id} 的密度 ρ`,{positive:true});
    const E=finite(ov.elasticModulus??base.E,`材料 ${base.name||id} 的弹性模量 E`,{positive:true});
    const nu=finite(ov.poissonRatio??base.nu,`材料 ${base.name||id} 的泊松比 ν`,{min:-0.99,max:0.4999});
    const alphaRaw=ov.thermalExpansion??base.thermalExpansion;
    const alpha=alphaRaw!=null?finite(alphaRaw,`材料 ${base.name||id} 的线膨胀系数 α`,{min:-1e-2,max:1e-2}):12e-6;
    const mat={
      id,name:String(base.name||id),cardName:ov.cardName||null,
      k,cp,rho,E,nu,alpha,
      model:ov.model==='plastic'?'plastic':'elastic',
      yieldStress:ov.yieldStress!=null?Number(ov.yieldStress):null,
      tangentModulus:ov.tangentModulus!=null?Number(ov.tangentModulus):0,
      tempTable:Array.isArray(ov.tempTable)&&ov.tempTable.length>=2?ov.tempTable:null
    };
    return mat;
  });
}

function splitChtMesh(model){
  const dim=Number(model?.dimension);
  if(dim!==2&&dim!==3)throw Error('流-热-固耦合模型维度须为 2 或 3。');
  const per=dim===2?3:4,nodes=model.nodes,cells=model.cells,roles=model.cellRoles;
  if(!Array.isArray(nodes)||!nodes.length||nodes.length>LIMITS.nodes)throw Error(`节点数须在 1–${LIMITS.nodes} 之间。`);
  if(!Array.isArray(cells)||!cells.length||cells.length>LIMITS.cells)throw Error(`单元数须在 1–${LIMITS.cells} 之间。`);
  if(!Array.isArray(roles)||roles.length!==cells.length)throw Error('单元角色数量与单元数不一致。');

  const fluidCells=[],solidCells=[];
  const solidMatOrder=[],solidMatIndex=new Map();
  const cellZone=new Int32Array(cells.length).fill(-1); // 0 = fluid, 1..M = solid zone by material
  roles.forEach((role,i)=>{
    if(role==='fluid'){fluidCells.push(i);cellZone[i]=0;}
    else if(role==='solid'){
      solidCells.push(i);
      const mid=String(model.cellMaterials?.[i]??'');
      if(!mid)throw Error('固体区域缺少材料，请先为所有固体区域分配材料。');
      if(!solidMatIndex.has(mid)){solidMatIndex.set(mid,solidMatOrder.length+1);solidMatOrder.push(mid);}
      cellZone[i]=solidMatIndex.get(mid);
    }
  });
  if(!fluidCells.length)throw Error('模型中没有流体区域。请把至少一个区域设为“流体”。');
  if(!solidCells.length)throw Error('模型中没有固体区域。请把至少一个区域设为“结构 / 固体”。');

  const zoneCells=[fluidCells,...solidMatOrder.map(()=>[])];
  for(const i of solidCells)zoneCells[cellZone[i]].push(i);

  const buildZone=(list)=>{
    const map=new Map(),local=[];
    for(const c of list)for(const n of cells[c])if(!map.has(n)){map.set(n,local.length);local.push(n);}
    return {cells:list,map,nodes:local};
  };
  const zones=zoneCells.map(buildZone);
  const allSolid=buildZone(solidCells);

  // Build face map across active zones
  const faceMap=new Map();
  cells.forEach((cell,i)=>{
    if(cellZone[i]<0)return;
    for(const f of cellFaces(cell,dim)){
      const face=f.slice(0,dim),k=key(face);
      let entry=faceMap.get(k);
      if(!entry){entry={nodes:face,owners:[]};faceMap.set(k,entry);}
      entry.owners.push(i);
    }
  });
  // Use rawBoundaries (preserving geometric names even on restrained faces!) for thermal & fluid BCs
  const named=new Map();
  for(const b of (model.rawBoundaries||model.boundaries||[])){
    if(!/^[A-Za-z0-9_-]{1,40}$/.test(String(b?.name)))continue;
    for(const f of b.faces||[])if(Array.isArray(f)&&f.length===dim)named.set(key(f),String(b.name));
  }

  const fluidMarkers=new Map();
  const solidZoneMarkers=solidMatOrder.map(()=>new Map());
  const interfacePairs=[]; // [{tagA, tagB, zoneA, zoneB, facesA, facesB}]
  const pairLookup=new Map();
  const interfaceFluid=[],interfaceSolid=[];
  const push=(map,name,face)=>{if(!map.has(name))map.set(name,[]);map.get(name).push(face);};

  const getPair=(za,zb)=>{
    const lo=Math.min(za,zb),hi=Math.max(za,zb),pk=`${lo}-${hi}`;
    if(!pairLookup.has(pk)){
      const tagA=lo===0?`cht_f_s${hi}`:`cht_s${lo}_s${hi}`;
      const tagB=lo===0?`cht_s${hi}_f`:`cht_s${hi}_s${lo}`;
      const p={zoneA:lo,zoneB:hi,tagA,tagB,facesA:[],facesB:[]};
      pairLookup.set(pk,p);interfacePairs.push(p);
    }
    return pairLookup.get(pk);
  };

  for(const [k,entry] of faceMap){
    if(entry.owners.length>2)throw Error('网格存在非流形面，请重新生成网格。');
    if(entry.owners.length===2){
      const [c1,c2]=entry.owners,z1=cellZone[c1],z2=cellZone[c2];
      if(z1===z2)continue;
      const p=getPair(z1,z2);
      const o1=orientFace(model,entry.nodes,c1,dim),o2=orientFace(model,entry.nodes,c2,dim);
      if(z1===p.zoneA){p.facesA.push(o1);p.facesB.push(o2);}
      else{p.facesA.push(o2);p.facesB.push(o1);}
      if(z1===0||z2===0){
        interfaceFluid.push(z1===0?o1:o2);
        interfaceSolid.push(z1===0?o2:o1);
      }
      continue;
    }
    const c=entry.owners[0],z=cellZone[c],face=orientFace(model,entry.nodes,c,dim);
    const bName=named.get(k);
    if(z===0){
      push(fluidMarkers,bName||'wall_default',face);
    }else{
      push(solidZoneMarkers[z-1],bName||'solid_ext_default',face);
    }
  }
  if(!interfaceFluid.length)throw Error('流体区与固体区没有共享共轭界面。请确认流体与固体相邻且界面共节点。');

  // Attach interface markers to respective zones
  for(const p of interfacePairs){
    if(p.zoneA===0)fluidMarkers.set(p.tagA,p.facesA);
    else solidZoneMarkers[p.zoneA-1].set(p.tagA,p.facesA);
    solidZoneMarkers[p.zoneB-1].set(p.tagB,p.facesB);
  }

  return {
    dimension:dim,fluidCells,solidCells,solidMatOrder,zones,allSolid,
    fluidMarkers,solidZoneMarkers,interfacePairs,interfaceFluid,interfaceSolid
  };
}

function writeSu2ZoneMesh(model,zone,markers,dim){
  const cellType=dim===2?5:10,faceType=dim===2?3:5;
  const out=[`NDIME= ${dim}`,`NELEM= ${zone.cells.length}`];
  zone.cells.forEach((c,i)=>{
    let nodes=model.cells[c].map(n=>zone.map.get(n));
    if(dim===2){
      const [a,b,c2]=model.cells[c].map(n=>model.nodes[n]);
      if((b[0]-a[0])*(c2[1]-a[1])-(b[1]-a[1])*(c2[0]-a[0])<0)nodes=[nodes[0],nodes[2],nodes[1]];
    }
    out.push(`${cellType} ${nodes.join(' ')} ${i}`);
  });
  out.push(`NPOIN= ${zone.nodes.length}`);
  zone.nodes.forEach((n,i)=>out.push(`${model.nodes[n].slice(0,dim).map(fmt).join(' ')} ${i}`));
  out.push(`NMARK= ${markers.size}`);
  for(const [name,faces] of markers){
    out.push(`MARKER_TAG= ${name}`,`MARKER_ELEMS= ${faces.length}`);
    for(const f of faces)out.push(`${faceType} ${f.map(n=>zone.map.get(n)).join(' ')}`);
  }
  return out.join('\n')+'\n';
}

function averageNormal(model,faces,dim){
  const sum=[0,0,0];
  for(const f of faces){
    const p=f.map(n=>model.nodes[n]);
    if(dim===2){sum[0]+=p[1][1]-p[0][1];sum[1]+=-(p[1][0]-p[0][0]);}
    else{
      const u=[0,1,2].map(k=>p[1][k]-p[0][k]),v=[0,1,2].map(k=>p[2][k]-p[0][k]);
      sum[0]+=u[1]*v[2]-u[2]*v[1];sum[1]+=u[2]*v[0]-u[0]*v[2];sum[2]+=u[0]*v[1]-u[1]*v[0];
    }
  }
  const l=Math.hypot(...sum)||1;
  return sum.map(v=>v/l);
}

// ---------------------------------------------------------------- SU2 CHT configs
function chtFlowConfig(model,split,s,fluid){
  const dim=split.dimension,cfg={};
  const fluidInterfaceTags=split.interfacePairs.filter(p=>p.zoneA===0).map(p=>p.tagA);
  const interfaceSet=new Set(fluidInterfaceTags);
  const heatfluxWalls=[],isoWalls=[],slip=[],inlets=[],outlets=[],far=[];
  let reference=null;

  for(const [name,faces] of split.fluidMarkers){
    if(interfaceSet.has(name))continue;
    const b=name==='wall_default'?{kind:'wall',thermalKind:'adiabatic'}:(s.boundaries[name]||{kind:'wall',thermalKind:'adiabatic'});
    if(b.kind==='wall'){
      if(b.thermalKind==='temperature')isoWalls.push([name,toKelvin(b.temperature)]);
      else heatfluxWalls.push([name,b.thermalKind==='heatFlux'?b.heatFlux:0]);
    }else if(b.kind==='slip')slip.push(name);
    else if(b.kind==='outlet')outlets.push([name,b.pressure??0]);
    else if(b.kind==='farfield'){
      far.push(name);
      reference??={velocity:b.velocity,direction:b.direction,temperature:b.temperature};
    }else if(b.kind==='inlet'){
      const dir=b.direction||averageNormal(model,faces,dim).map(v=>-v);
      inlets.push([name,b.velocity,dir,b.temperature]);
      reference??={velocity:b.velocity,direction:dir,temperature:b.temperature};
    }
  }
  if(!inlets.length&&!far.length&&!s.buoyancy){
    throw Error('流体区至少需要一个“速度入口”或“远场”边界（自然对流封闭腔模式请勾选“变密度浮力自然对流”）。');
  }
  if(inlets.length&&!outlets.length&&!far.length){
    throw Error('设置了速度入口时还需要“压力出口”或“远场”边界。');
  }
  const speed=reference?reference.velocity:0.01;
  const dir=reference?[...reference.direction,0,0].slice(0,3):[1,0,0];
  const initTempK=toKelvin(reference?.temperature??s.fluidInitialTemp);
  const viscous=fluid.viscosity>0;
  const turb={none:'NONE',sa:'SA',sst:'SST'}[s.turbulence];

  const useIncompressible=fluid.model==='incompressible'||s.buoyancy;
  if(useIncompressible){
    const molWeight=fluid.molecularWeight||(fluid.gasConstant>0?8314.4626/fluid.gasConstant:28.96);
    Object.assign(cfg,{
      SOLVER:viscous?(turb!=='NONE'?'INC_RANS':'INC_NAVIER_STOKES'):'INC_EULER',
      KIND_TURB_MODEL:viscous&&turb!=='NONE'?turb:undefined,
      INC_NONDIM:'DIMENSIONAL',
      INC_DENSITY_MODEL:s.buoyancy?'VARIABLE':'CONSTANT',
      INC_ENERGY_EQUATION:'YES',
      INC_DENSITY_INIT:fmt(fluid.density),
      INC_VELOCITY_INIT:tuple(reference?dir.map(v=>fmt(v*speed)):['0.1','0','0']),
      INC_TEMPERATURE_INIT:fmt(initTempK),
      FLUID_MODEL:s.buoyancy?'INC_IDEAL_GAS':'CONSTANT_DENSITY',
      SPECIFIC_HEAT_CP:fmt(fluid.specificHeat),
      MOLECULAR_WEIGHT:s.buoyancy?fmt(molWeight):undefined,
      BODY_FORCE:s.buoyancy?'YES':undefined,
      BODY_FORCE_VECTOR:s.buoyancy?tuple(s.gravity.map(fmt)):undefined,
      VISCOSITY_MODEL:viscous?'CONSTANT_VISCOSITY':undefined,
      MU_CONSTANT:viscous?fmt(fluid.viscosity):undefined,
      CONDUCTIVITY_MODEL:'CONSTANT_CONDUCTIVITY',
      THERMAL_CONDUCTIVITY_CONSTANT:fmt(fluid.thermalConductivity),
      TURBULENT_CONDUCTIVITY_MODEL:viscous&&turb!=='NONE'?'CONSTANT_PRANDTL_TURB':undefined,
      PRANDTL_TURB:viscous&&turb!=='NONE'?fmt(fluid.prandtlTurbulent):undefined
    });
    if(inlets.length){
      cfg.INC_INLET_TYPE=inlets.map(()=>'VELOCITY_INLET').join(', ');
      cfg.MARKER_INLET=tuple(inlets.flatMap(([n,v,d,tc])=>[n,fmt(toKelvin(tc)),fmt(v),...[...d,0,0].slice(0,3).map(fmt)]));
    }
    if(outlets.length){
      cfg.INC_OUTLET_TYPE=outlets.map(()=>'PRESSURE_OUTLET').join(', ');
      cfg.MARKER_OUTLET=tuple(outlets.flatMap(([n,p])=>[n,fmt(p)]));
    }
    if(viscous&&turb==='SST'){cfg.FREESTREAM_TURBULENCEINTENSITY='0.05';cfg.FREESTREAM_TURB2LAMVISCRATIO='10';}
    if(viscous&&turb==='SA')cfg.FREESTREAM_NU_FACTOR='3';
  }else{
    const T=initTempK,R=fluid.gasConstant,g=fluid.gamma,a=Math.sqrt(g*R*T),mach=speed/a;
    if(mach>=5)throw Error(`来流马赫数 ${mach.toFixed(2)} 超出本模块范围（< 5）。`);
    const p=s.referencePressure>0?s.referencePressure:fluid.density*R*T;
    Object.assign(cfg,{
      SOLVER:viscous?(turb!=='NONE'?'RANS':'NAVIER_STOKES'):'EULER',
      KIND_TURB_MODEL:viscous&&turb!=='NONE'?turb:undefined,
      FLUID_MODEL:'IDEAL_GAS',GAMMA_VALUE:fmt(g),GAS_CONSTANT:fmt(R),REF_DIMENSIONALIZATION:'DIMENSIONAL',
      FREESTREAM_OPTION:'TEMPERATURE_FS',FREESTREAM_PRESSURE:fmt(p),FREESTREAM_TEMPERATURE:fmt(T),INIT_OPTION:'TD_CONDITIONS',
      MACH_NUMBER:fmt(Math.max(mach,1e-6)),AOA:fmt(Math.atan2(dir[1],dir[0])*180/Math.PI),
      SIDESLIP_ANGLE:fmt(dim===3?Math.asin(Math.max(-1,Math.min(1,dir[2])))*180/Math.PI:0),
      VISCOSITY_MODEL:viscous?'CONSTANT_VISCOSITY':undefined,MU_CONSTANT:viscous?fmt(fluid.viscosity):undefined,
      CONDUCTIVITY_MODEL:viscous?'CONSTANT_PRANDTL':undefined,
      PRANDTL_LAM:viscous?fmt(Math.max(1e-4,fluid.prandtl||0.72)):undefined,
      PRANDTL_TURB:viscous&&turb!=='NONE'?fmt(fluid.prandtlTurbulent):undefined,
      REYNOLDS_NUMBER:viscous?fmt(Math.max(1,fluid.density*speed/Math.max(fluid.viscosity,1e-30))):undefined,REYNOLDS_LENGTH:'1.0',
      CONV_NUM_METHOD_FLOW:'ROE',MUSCL_FLOW:s.flowFirstOrder?'NO':'YES',
      SLOPE_LIMITER_FLOW:s.flowFirstOrder?'NONE':'VENKATAKRISHNAN',VENKAT_LIMITER_COEFF:'0.05'
    });
    if(inlets.length)cfg.MARKER_INLET=tuple(inlets.flatMap(([n,v,d,tc])=>{
      const ti=toKelvin(tc),ai=Math.sqrt(g*R*ti),m=v/ai,f=1+(g-1)/2*m*m;
      return [n,fmt(ti*f),fmt(p*Math.pow(f,g/(g-1))),...[...d,0,0].slice(0,3).map(fmt)];
    }));
    if(outlets.length)cfg.MARKER_OUTLET=tuple(outlets.flatMap(([n,pr])=>[n,fmt(p+pr)]));
  }

  if(viscous){
    if(heatfluxWalls.length)cfg.MARKER_HEATFLUX=tuple(heatfluxWalls.flatMap(([n,q])=>[n,fmt(q)]));
    if(isoWalls.length)cfg.MARKER_ISOTHERMAL=tuple(isoWalls.flatMap(([n,tK])=>[n,fmt(tK)]));
  }else{
    const eulerWalls=[...heatfluxWalls.map(x=>x[0]),...isoWalls.map(x=>x[0])];
    if(eulerWalls.length)cfg.MARKER_EULER=tuple(eulerWalls);
  }
  if(slip.length)cfg.MARKER_SYM=tuple(slip);
  if(far.length)cfg.MARKER_FAR=tuple(far);

  const defaultCfl=s.buoyancy?'2':(s.analysis==='transient'?'100':'25');
  Object.assign(cfg,{
    MARKER_PLOTTING:tuple(fluidInterfaceTags),
    MARKER_MONITORING:tuple(fluidInterfaceTags),
    NUM_METHOD_GRAD:s.buoyancy?'GREEN_GAUSS':'WEIGHTED_LEAST_SQUARES',
    CONV_NUM_METHOD_FLOW:cfg.CONV_NUM_METHOD_FLOW||'FDS',
    MUSCL_FLOW:s.flowFirstOrder?'NO':'YES',
    SLOPE_LIMITER_FLOW:s.flowFirstOrder?'NONE':(cfg.SLOPE_LIMITER_FLOW||'VENKATAKRISHNAN'),
    VENKAT_LIMITER_COEFF:s.flowFirstOrder?undefined:'0.05',
    CONV_NUM_METHOD_TURB:turb!=='NONE'&&viscous?'SCALAR_UPWIND':undefined,
    MUSCL_TURB:turb!=='NONE'&&viscous?'NO':undefined,
    TIME_DISCRE_FLOW:'EULER_IMPLICIT',
    TIME_DISCRE_TURB:turb!=='NONE'&&viscous?'EULER_IMPLICIT':undefined,
    CFL_NUMBER:s.flowCfl!=null?fmt(s.flowCfl):defaultCfl,
    CFL_ADAPT:s.analysis==='transient'||s.flowCfl!=null?'NO':'YES',
    CFL_ADAPT_PARAM:s.analysis==='transient'||s.flowCfl!=null?undefined:(s.buoyancy?'( 0.5, 1.1, 1.0, 20.0 )':'( 0.5, 1.5, 5.0, 500 )'),
    LINEAR_SOLVER:'FGMRES',LINEAR_SOLVER_PREC:'ILU',LINEAR_SOLVER_ERROR:'1E-5',LINEAR_SOLVER_ITER:'20',
    INNER_ITER:String(s.fluidIterations),
    CONV_FIELD:useIncompressible?'RMS_PRESSURE':'RMS_DENSITY',
    CONV_RESIDUAL_MINVAL:fmt(s.convergence),CONV_STARTITER:'0',
    MESH_FILENAME:'mesh_fluid.su2',MESH_FORMAT:'SU2',
    SCREEN_OUTPUT:'( INNER_ITER, RMS_RES )',SCREEN_WRT_FREQ_INNER:'1',
    HISTORY_OUTPUT:'( ITER, RMS_RES, HEAT, AERO_COEFF )',
    VOLUME_OUTPUT:'( COORDINATES, SOLUTION, PRIMITIVE, VORTEX_IDENTIFICATION )',
    OUTPUT_FILES:'( RESTART_ASCII, PARAVIEW_ASCII, SURFACE_CSV )',TABULAR_FORMAT:'CSV',
    RESTART_FILENAME:'restart_flow',SOLUTION_FILENAME:'solution_flow',VOLUME_FILENAME:'flow',
    SURFACE_FILENAME:'surface_flow',CONV_FILENAME:'history_flow'
  });
  if(s.analysis==='transient')cfg.TIME_MARCHING='DUAL_TIME_STEPPING-2ND_ORDER';
  return cfg;
}

function chtSolidConfig(zoneIndex,split,s,mat){
  const markers=split.solidZoneMarkers[zoneIndex-1];
  const interfaceTags=[];
  for(const p of split.interfacePairs){
    if(p.zoneA===zoneIndex)interfaceTags.push(p.tagA);
    if(p.zoneB===zoneIndex)interfaceTags.push(p.tagB);
  }
  const interfaceSet=new Set(interfaceTags);
  const iso=[],flux=[];
  for(const [name] of markers){
    if(interfaceSet.has(name))continue;
    const bc=s.solidThermalBoundaries[name];
    if(bc?.kind==='temperature')iso.push([name,toKelvin(bc.temperature)]);
    else if(bc?.kind==='heatFlux')flux.push([name,bc.heatFlux]);
    else flux.push([name,0]);
  }
  const cfg={
    SOLVER:'HEAT_EQUATION',
    INC_NONDIM:'DIMENSIONAL',
    FREESTREAM_TEMPERATURE:fmt(toKelvin(s.solidInitialTemp)),
    MATERIAL_DENSITY:fmt(mat.rho),
    SPECIFIC_HEAT_CP:fmt(mat.cp),
    THERMAL_CONDUCTIVITY_CONSTANT:fmt(mat.k),
    MARKER_ISOTHERMAL:iso.length?tuple(iso.flatMap(([n,tK])=>[n,fmt(tK)])):undefined,
    MARKER_HEATFLUX:flux.length?tuple(flux.flatMap(([n,q])=>[n,fmt(q)])):undefined,
    MARKER_PLOTTING:tuple(interfaceTags),
    MARKER_MONITORING:tuple(interfaceTags),
    NUM_METHOD_GRAD:'WEIGHTED_LEAST_SQUARES',
    TIME_DISCRE_HEAT:'EULER_IMPLICIT',
    CFL_NUMBER:s.analysis==='transient'?'100':'1e4',
    LINEAR_SOLVER:'FGMRES',LINEAR_SOLVER_PREC:'ILU',LINEAR_SOLVER_ERROR:'1E-8',LINEAR_SOLVER_ITER:'20',
    INNER_ITER:String(s.solidIterations),
    CONV_FIELD:'RMS_TEMPERATURE',CONV_RESIDUAL_MINVAL:'-10',CONV_STARTITER:'0',
    MESH_FILENAME:`mesh_solid_${zoneIndex}.su2`,MESH_FORMAT:'SU2',
    HISTORY_OUTPUT:'( ITER, RMS_RES, HEAT )',
    VOLUME_OUTPUT:'( COORDINATES, SOLUTION, PRIMITIVE )',
    OUTPUT_FILES:'( RESTART_ASCII, PARAVIEW_ASCII, SURFACE_CSV )',TABULAR_FORMAT:'CSV',
    RESTART_FILENAME:'restart_solid',SOLUTION_FILENAME:'solution_solid',VOLUME_FILENAME:'solid',
    SURFACE_FILENAME:'surface_solid',CONV_FILENAME:'history_solid'
  };
  if(s.analysis==='transient')cfg.TIME_MARCHING='DUAL_TIME_STEPPING-2ND_ORDER';
  return cfg;
}

function chtMasterConfig(split,s){
  const configs=['config_flow.cfg',...split.solidMatOrder.map((_,i)=>`config_solid_${i+1}.cfg`)];
  const ifaceFlat=split.interfacePairs.flatMap(p=>[p.tagA,p.tagB]);
  const bgsFields=configs.map((_,i)=>`AVG_BGS_RES[${i}]`);
  const cfg={
    SOLVER:'MULTIPHYSICS',
    MATH_PROBLEM:'DIRECT',
    CONFIG_LIST:tuple(configs),
    MULTIZONE_MESH:'NO',
    MULTIZONE_SOLVER:'BLOCK_GAUSS_SEIDEL',
    MARKER_ZONE_INTERFACE:tuple(ifaceFlat),
    MARKER_CHT_INTERFACE:tuple(ifaceFlat),
    CHT_COUPLING_METHOD:'DIRECT_TEMPERATURE_ROBIN_HEATFLUX',
    OUTER_ITER:String(s.outerIterations),
    CONV_FIELD:tuple(bgsFields),
    CONV_RESIDUAL_MINVAL:fmt(Math.min(s.convergence,-8)),
    TIME_DOMAIN:s.analysis==='transient'?'YES':'NO',
    WRT_ZONE_HIST:'YES',WRT_ZONE_CONV:'NO',
    SCREEN_OUTPUT:tuple(['TIME_ITER','OUTER_ITER','AVG_BGS_RES[0]','AVG_BGS_RES[1]']),
    OUTPUT_FILES:'( RESTART_ASCII, PARAVIEW_ASCII, SURFACE_CSV )',
    OUTPUT_WRT_FREQ:s.analysis==='transient'?String(Math.max(1,Math.floor(s.steps/(s.frames-1)))):String(s.outerIterations)
  };
  if(s.analysis==='transient'){
    Object.assign(cfg,{
      TIME_STEP:fmt(s.timeStep),TIME_ITER:String(s.steps),
      MAX_TIME:fmt(s.timeStep*s.steps*1.0001),RESTART_SOL:'NO'
    });
  }
  return cfg;
}

function buildChtInputs(model,rawSettings,rawFluid){
  const split=splitChtMesh(model);
  const settings=normalizeChtSettings(rawSettings,split.dimension);
  const fluid=normalizeChtFluid(rawFluid,settings);
  const materials=resolveSolidMaterials(model,split.solidMatOrder,settings);

  // Verify at least one thermal source/difference exists so the CHT setup is physically meaningful
  const files={'mesh_fluid.su2':writeSu2ZoneMesh(model,split.zones[0],split.fluidMarkers,split.dimension)};
  files['config_flow.cfg']=lines(chtFlowConfig(model,split,settings,fluid));
  materials.forEach((mat,i)=>{
    const z=i+1;
    files[`mesh_solid_${z}.su2`]=writeSu2ZoneMesh(model,split.zones[z],split.solidZoneMarkers[i],split.dimension);
    files[`config_solid_${z}.cfg`]=lines(chtSolidConfig(z,split,settings,mat));
  });
  files['config.cfg']=lines(chtMasterConfig(split,settings));

  // Reference speed, pressure & inlet temp for dynamic pressure / HTC / Nu calculations
  let speed=0,inletTemp=settings.fluidInitialTemp;
  for(const [name] of split.fluidMarkers){
    const b=settings.boundaries[name];
    if(b&&(b.kind==='inlet'||b.kind==='farfield')){speed=b.velocity;inletTemp=b.temperature??inletTemp;break;}
  }
  const rho=fluid.model==='idealgas'?(settings.referencePressure>0?settings.referencePressure/(fluid.gasConstant*toKelvin(inletTemp)):fluid.density):fluid.density;
  const freestreamPressure=fluid.model==='idealgas'?(settings.referencePressure>0?settings.referencePressure:fluid.density*fluid.gasConstant*toKelvin(inletTemp)):0;

  // Solid bounding box characteristic length for Nusselt number
  const mins=[Infinity,Infinity,Infinity],maxs=[-Infinity,-Infinity,-Infinity];
  for(const g of split.allSolid.nodes){
    const p=model.nodes[g];
    for(let d=0;d<split.dimension;d++){mins[d]=Math.min(mins[d],p[d]);maxs[d]=Math.max(maxs[d],p[d]);}
  }
  const spans=[0,1,2].slice(0,split.dimension).map(d=>Math.max(0,maxs[d]-mins[d]));
  const charLength=Math.max(Math.max(...spans),1e-6);

  const meta={
    dimension:split.dimension,
    couplingMode:settings.engine,
    fluidCells:split.fluidCells.length,
    solidCells:split.solidCells.length,
    solidZones:materials.length,
    fluidNodes:split.zones[0].nodes.length,
    solidNodes:split.allSolid.nodes.length,
    interfaceFaces:split.interfaceFluid.length,
    materials,fluid,
    compressible:fluid.model==='idealgas',
    buoyancy:settings.buoyancy,
    referenceSpeed:speed,
    dynamicPressure:0.5*rho*speed*speed,
    freestreamPressure,
    inletTemp,
    charLength
  };
  return {files,split,settings,fluid,materials,meta};
}

// ---------------------------------------------------------------- solid heat flux + interface KPIs
function computeSolidHeatFlux(model,split,materials,tempC){
  const n=model.nodes.length,dim=split.dimension;
  const qx=new Float32Array(n).fill(NaN),qy=new Float32Array(n).fill(NaN),qz=new Float32Array(n).fill(NaN),qmag=new Float32Array(n).fill(NaN);
  const sum=new Float64Array(n*3),wSum=new Float64Array(n);
  const matById=new Map(materials.map(m=>[m.id,m]));

  for(const c of split.solidCells){
    const cell=model.cells[c];
    const mat=matById.get(String(model.cellMaterials[c]));
    if(!mat)continue;
    const k=mat.k;
    if(dim===2){
      const [i0,i1,i2]=cell;
      const p0=model.nodes[i0],p1=model.nodes[i1],p2=model.nodes[i2];
      const t0=tempC[i0],t1=tempC[i1],t2=tempC[i2];
      if(!Number.isFinite(t0)||!Number.isFinite(t1)||!Number.isFinite(t2))continue;
      const det=(p1[0]-p0[0])*(p2[1]-p0[1])-(p2[0]-p0[0])*(p1[1]-p0[1]);
      const area=Math.abs(det)*0.5;
      if(!(area>1e-18))continue;
      const dTdx=((p1[1]-p2[1])*t0+(p2[1]-p0[1])*t1+(p0[1]-p1[1])*t2)/det;
      const dTdy=((p2[0]-p1[0])*t0+(p0[0]-p2[0])*t1+(p1[0]-p0[0])*t2)/det;
      const ex=-k*dTdx,ey=-k*dTdy;
      for(const id of cell){wSum[id]+=area;sum[id*3]+=area*ex;sum[id*3+1]+=area*ey;}
    }else{
      const [i0,i1,i2,i3]=cell;
      const p0=model.nodes[i0],p1=model.nodes[i1],p2=model.nodes[i2],p3=model.nodes[i3];
      const t0=tempC[i0],t1=tempC[i1],t2=tempC[i2],t3=tempC[i3];
      if(!Number.isFinite(t0)||!Number.isFinite(t1)||!Number.isFinite(t2)||!Number.isFinite(t3))continue;
      const x1=p1[0]-p0[0],y1=p1[1]-p0[1],z1=p1[2]-p0[2];
      const x2=p2[0]-p0[0],y2=p2[1]-p0[1],z2=p2[2]-p0[2];
      const x3=p3[0]-p0[0],y3=p3[1]-p0[1],z3=p3[2]-p0[2];
      const det=x1*(y2*z3-y3*z2)-y1*(x2*z3-x3*z2)+z1*(x2*y3-x3*y2);
      const vol=Math.abs(det)/6;
      if(!(vol>1e-24))continue;
      const dt1=t1-t0,dt2=t2-t0,dt3=t3-t0;
      const c11=y2*z3-y3*z2,c12=-(x2*z3-x3*z2),c13=x2*y3-x3*y2;
      const c21=-(y1*z3-y3*z1),c22=x1*z3-x3*z1,c23=-(x1*y3-x3*y1);
      const c31=y1*z2-y2*z1,c32=-(x1*z2-x2*z1),c33=x1*y2-x2*y1;
      const dTdx=(c11*dt1+c21*dt2+c31*dt3)/det;
      const dTdy=(c12*dt1+c22*dt2+c32*dt3)/det;
      const dTdz=(c13*dt1+c23*dt2+c33*dt3)/det;
      const ex=-k*dTdx,ey=-k*dTdy,ez=-k*dTdz;
      for(const id of cell){wSum[id]+=vol;sum[id*3]+=vol*ex;sum[id*3+1]+=vol*ey;sum[id*3+2]+=vol*ez;}
    }
  }
  for(const g of split.allSolid.nodes){
    if(!(wSum[g]>0))continue;
    qx[g]=sum[g*3]/wSum[g];qy[g]=sum[g*3+1]/wSum[g];qz[g]=dim===3?sum[g*3+2]/wSum[g]:0;
    qmag[g]=Math.hypot(qx[g],qy[g],qz[g]);
  }
  return {qx,qy,qz,qmag};
}

// Consistent fluid pressure + viscous shear nodal forces on the solid interface.
function integrateInterfaceForces(model,split,flowPressure,cf,inputs){
  const dim=split.dimension,qRef=inputs.meta.dynamicPressure,pRef=inputs.meta.freestreamPressure||0;
  const fMap=split.zones[0].map;
  const forces=new Map(); // globalNode -> [fx, fy, fz]
  const addF=(g,fx,fy,fz)=>{
    let v=forces.get(g);if(!v){v=[0,0,0];forces.set(g,v);}
    v[0]+=fx;v[1]+=fy;v[2]+=fz;
  };
  const total=[0,0,0];
  const hasCf=Boolean(cf&&cf.width>=3&&qRef>0);
  const cfVal=(idx,comp)=>{if(!hasCf||idx===undefined)return 0;const v=cf.values[idx*cf.width+comp]*qRef;return Number.isFinite(v)?v:0;};
  for(const face of split.interfaceSolid){
    if(dim===2){
      const [a,b]=face,pa=model.nodes[a],pb=model.nodes[b];
      const dx=pb[0]-pa[0],dy=pb[1]-pa[1],L=Math.hypot(dx,dy);
      if(!(L>1e-18))continue;
      const nx=dy/L,ny=-dx/L; // outward normal from solid into fluid
      const ia=fMap.get(a),ib=fMap.get(b);
      const paRaw=ia!==undefined?flowPressure?.[ia]:pRef,pbRaw=ib!==undefined?flowPressure?.[ib]:pRef;
      const paVal=(Number.isFinite(paRaw)?paRaw:pRef)-pRef,pbVal=(Number.isFinite(pbRaw)?pbRaw:pRef)-pRef;
      const tax=cfVal(ia,0),tay=cfVal(ia,1);
      const tbx=cfVal(ib,0),tby=cfVal(ib,1);
      const trxA=-paVal*nx+tax,tryA=-paVal*ny+tay;
      const trxB=-pbVal*nx+tbx,tryB=-pbVal*ny+tby;
      const faX=L/6*(2*trxA+trxB),faY=L/6*(2*tryA+tryB);
      const fbX=L/6*(trxA+2*trxB),fbY=L/6*(tryA+2*tryB);
      addF(a,faX,faY,0);addF(b,fbX,fbY,0);
      total[0]+=faX+fbX;total[1]+=faY+fbY;
    }else{
      const [a,b,c]=face,pa=model.nodes[a],pb=model.nodes[b],pc=model.nodes[c];
      const u=[pb[0]-pa[0],pb[1]-pa[1],pb[2]-pa[2]],v=[pc[0]-pa[0],pc[1]-pa[1],pc[2]-pa[2]];
      const ax=u[1]*v[2]-u[2]*v[1],ay=u[2]*v[0]-u[0]*v[2],az=u[0]*v[1]-u[1]*v[0];
      const area=0.5*Math.hypot(ax,ay,az);
      if(!(area>1e-18))continue;
      const nx=ax/(2*area),ny=ay/(2*area),nz=az/(2*area);
      const tr=[a,b,c].map(g=>{
        const idx=fMap.get(g),pRaw=idx!==undefined?flowPressure?.[idx]:pRef,dp=(Number.isFinite(pRaw)?pRaw:pRef)-pRef;
        return [-dp*nx+cfVal(idx,0),-dp*ny+cfVal(idx,1),-dp*nz+cfVal(idx,2)];
      });
      const w=area/12;
      for(let k=0;k<3;k++){
        const k1=(k+1)%3,k2=(k+2)%3;
        const fx=w*(2*tr[k][0]+tr[k1][0]+tr[k2][0]);
        const fy=w*(2*tr[k][1]+tr[k1][1]+tr[k2][1]);
        const fz=w*(2*tr[k][2]+tr[k1][2]+tr[k2][2]);
        addF(face[k],fx,fy,fz);
        total[0]+=fx;total[1]+=fy;total[2]+=fz;
      }
    }
  }
  return {forces,resultant:total};
}

// ---------------------------------------------------------------- Stage 2: CalculiX 2.22 FTSI structural solve
function buildFtsiCalculixDeck(model,inputs,solidTempC,interfaceForces){
  const {split,settings:s,materials}=inputs;
  const dim=split.dimension,zone=split.allSolid,N=zone.nodes.length;
  const quadratic=s.elementOrder==='quadratic';
  const strain=s.plane==='strain';

  // Verify restraints exist on solid nodes
  let fixedCount=0;
  const isFixed=(g,d)=>Boolean(model.fixed&&(model.fixed[g*dim+d]===1||model.fixed[g*dim+d]===true));
  for(const g of zone.nodes)for(let d=0;d<dim;d++)if(isFixed(g,d))fixedCount++;
  if(!fixedCount)throw Error('流-热-固三场耦合（FTSI）需要为固体设置机械位移约束以消除刚体位移；若仅需分析散热与温度边界层，请切换为“共轭传热 (CHT)”模式。');

  const EDGES3=[[0,1],[1,2],[2,0],[0,3],[1,3],[2,3]];
  const nodes=zone.nodes.map(g=>dim===3?[...model.nodes[g]]:[model.nodes[g][0],model.nodes[g][1],0]);
  const nodeTemps=zone.nodes.map(g=>solidTempC[g]);
  const fixed=[],loads=[];
  const fix=(id,d)=>fixed.push([id,d]);
  let elements,elemType,t=null;

  if(dim===3){
    const midOf=new Map(),midKey=(i,j)=>(i<j?i:j)*N+(i<j?j:i);
    const mid=(i,j)=>{
      const mk=midKey(i,j);
      let id=midOf.get(mk);
      if(id===undefined){
        const pa=nodes[i],pb=nodes[j];
        id=nodes.length;
        nodes.push([(pa[0]+pb[0])/2,(pa[1]+pb[1])/2,(pa[2]+pb[2])/2]);
        nodeTemps.push((nodeTemps[i]+nodeTemps[j])/2);
        midOf.set(mk,id);
        const gi=zone.nodes[i],gj=zone.nodes[j];
        for(let d=0;d<3;d++)if(isFixed(gi,d)&&isFixed(gj,d))fix(id,d);
      }
      return id;
    };
    elements=zone.cells.map(c=>{
      const loc=model.cells[c].map(g=>zone.map.get(g));
      return quadratic?[...loc,...EDGES3.map(([a,b])=>mid(loc[a],loc[b]))]:loc;
    });
    for(let i=0;i<N;i++){
      const g=zone.nodes[i];
      for(let d=0;d<3;d++){
        if(isFixed(g,d))fix(i,d);
        else{
          const fFl=s.includeFluidLoads?(interfaceForces.get(g)?.[d]||0):0;
          const fExt=model.force?.[g*3+d]||0;
          if(fFl+fExt)loads.push([i,d,fFl+fExt]);
        }
      }
    }
    elemType=quadratic?'C3D10':'C3D4';
  }else{
    let minEdge=Infinity;
    for(const c of zone.cells){
      const cell=model.cells[c];
      for(let a=0;a<3;a++){const p=model.nodes[cell[a]],q=model.nodes[cell[(a+1)%3]];minEdge=Math.min(minEdge,Math.hypot(p[0]-q[0],p[1]-q[1]));}
    }
    t=Number((0.5*minEdge).toPrecision(3));
    for(let i=0;i<N;i++){nodes.push([nodes[i][0],nodes[i][1],t]);nodeTemps.push(nodeTemps[i]);}
    const edgeMid=new Map(),vertical=new Map();
    const edgeKey=(i,j,top)=>((i<j?i:j)*N+(i<j?j:i))*2+top;
    const add=(p,tempVal,fixXY)=>{
      const id=nodes.length;nodes.push(p);nodeTemps.push(tempVal);
      fixXY.forEach((on,d)=>{if(on)fix(id,d);});
      if(strain)fix(id,2);
      return id;
    };
    const inPlane=(i,j,top)=>{
      const ek=edgeKey(i,j,top);let id=edgeMid.get(ek);
      if(id===undefined){
        const pa=nodes[i],pb=nodes[j],gi=zone.nodes[i],gj=zone.nodes[j];
        id=add([(pa[0]+pb[0])/2,(pa[1]+pb[1])/2,top?t:0],(nodeTemps[i]+nodeTemps[j])/2,[0,1].map(d=>isFixed(gi,d)&&isFixed(gj,d)));
        edgeMid.set(ek,id);
      }
      return id;
    };
    const vert=i=>{
      if(!vertical.has(i)){
        const gi=zone.nodes[i];
        const id=add([nodes[i][0],nodes[i][1],t/2],nodeTemps[i],[0,1].map(d=>isFixed(gi,d)));
        if(!strain)fix(id,2);
        vertical.set(i,id);
      }
      return vertical.get(i);
    };
    elements=zone.cells.map(c=>{
      let [a,b,d]=model.cells[c].map(g=>zone.map.get(g));
      const pa=nodes[a],pb=nodes[b],pd=nodes[d];
      if((pb[0]-pa[0])*(pd[1]-pa[1])-(pb[1]-pa[1])*(pd[0]-pa[0])<0)[b,d]=[d,b];
      const corners=[a,b,d,a+N,b+N,d+N];
      if(!quadratic)return corners;
      return [...corners,inPlane(a,b,0),inPlane(b,d,0),inPlane(d,a,0),inPlane(a,b,1),inPlane(b,d,1),inPlane(d,a,1),vert(a),vert(b),vert(d)];
    });
    for(let i=0;i<N;i++){
      const g=zone.nodes[i];
      for(const node of [i,i+N]){for(let d=0;d<2;d++)if(isFixed(g,d))fix(node,d);if(strain)fix(node,2);}
      if(!strain&&!quadratic)fix(i,2);
      for(let d=0;d<2;d++){
        if(isFixed(g,d))continue;
        const fFl=s.includeFluidLoads?(interfaceForces.get(g)?.[d]||0):0;
        const fExt=model.force?.[g*3+d]||0;
        const f=fFl+fExt;
        if(!f)continue;
        if(quadratic)loads.push([i,d,f*t/6],[i+N,d,f*t/6],[vert(i),d,f*t*2/3]);
        else loads.push([i,d,f*t/2],[i+N,d,f*t/2]);
      }
    }
    elemType=quadratic?'C3D15':'C3D6';
  }

  const out=['*HEADING','TENSORA FTSI Stage 2 (CalculiX thermo-mechanical + fluid load); SI units (T in degC)','*NODE'];
  nodes.forEach((p,i)=>out.push(`${i+1},${ccxFmt(p[0])},${ccxFmt(p[1])},${ccxFmt(p[2])}`));

  const matIndex=new Map(materials.map((m,i)=>[m.id,i]));
  const byMat=materials.map(()=>[]);
  zone.cells.forEach((c,eIdx)=>byMat[matIndex.get(String(model.cellMaterials[c]))].push(eIdx));
  materials.forEach((mat,k)=>{
    if(!byMat[k].length)return;
    out.push(`*ELEMENT,TYPE=${elemType},ELSET=M${k+1}`);
    for(const e of byMat[k]){
      const row=[e+1,...elements[e].map(n=>n+1)];
      if(row.length<=16)out.push(row.join(','));
      else out.push(row.slice(0,16).join(',')+',',row.slice(16).join(','));
    }
  });
  out.push('*NSET,NSET=NALL,GENERATE',`1,${nodes.length},1`);

  let hasPlastic=false;
  materials.forEach((mat,k)=>{
    out.push(`*MATERIAL,NAME=M${k+1}`);
    const tt=Array.isArray(mat.tempTable)&&mat.tempTable.length>=2?[...mat.tempTable].sort((a,b)=>a.temp-b.temp):null;
    const eRows=tt?tt.filter(r=>(r.elasticModulus??r.E)!=null):[];
    if(eRows.length>=2){
      out.push('*ELASTIC');
      for(const r of eRows)out.push(`${ccxFmt(r.elasticModulus??r.E)},${ccxFmt(r.poissonRatio??r.nu??mat.nu)},${ccxFmt(r.temp)}`);
    }else out.push('*ELASTIC',`${ccxFmt(mat.E)},${ccxFmt(mat.nu)}`);
    out.push(`*EXPANSION,ZERO=${ccxFmt(s.referenceTemp)}`);
    const aRows=tt?tt.filter(r=>(r.thermalExpansion??r.alpha)!=null):[];
    if(aRows.length>=2){
      for(const r of aRows)out.push(`${ccxFmt(r.thermalExpansion??r.alpha)},${ccxFmt(r.temp)}`);
    }else out.push(ccxFmt(mat.alpha));
    if(mat.model==='plastic'&&mat.yieldStress>0){
      hasPlastic=true;
      out.push('*PLASTIC');
      const pRows=tt?tt.filter(r=>r.yieldStress!=null):[];
      if(pRows.length>=2){
        const anyH=pRows.some(r=>(r.tangentModulus??mat.tangentModulus)>0);
        for(const r of pRows){
          const effE=r.elasticModulus??r.E??mat.E,effEt=r.tangentModulus??mat.tangentModulus;
          const H=effEt>0&&effEt<effE?(effE*effEt)/(effE-effEt):0;
          out.push(`${ccxFmt(r.yieldStress)},0,${ccxFmt(r.temp)}`);
          if(anyH)out.push(`${ccxFmt(r.yieldStress+H)},1,${ccxFmt(r.temp)}`);
        }
      }else{
        const H=mat.tangentModulus>0&&mat.tangentModulus<mat.E?(mat.E*mat.tangentModulus)/(mat.E-mat.tangentModulus):0;
        out.push(`${ccxFmt(mat.yieldStress)},0`);
        if(H>0)out.push(`${ccxFmt(mat.yieldStress+H)},1`);
      }
    }
  });
  materials.forEach((mat,k)=>{if(byMat[k].length)out.push(`*SOLID SECTION,ELSET=M${k+1},MATERIAL=M${k+1}`);});
  out.push('*PHYSICAL CONSTANTS,ABSOLUTE ZERO=-273.15');
  out.push('*INITIAL CONDITIONS,TYPE=TEMPERATURE',`NALL,${ccxFmt(s.referenceTemp)}`);

  const uniqueFixed=new Set(fixed.map(([n,d])=>`${n+1},${d+1},${d+1}`));
  if(uniqueFixed.size){out.push('*BOUNDARY');for(const line of uniqueFixed)out.push(line);}

  out.push(s.finiteStrain?'*STEP,NLGEOM,INC=200':'*STEP,INC=100');
  out.push('*STATIC',hasPlastic||s.finiteStrain?'0.2,1.0,1e-4,1.0':'1.0,1.0');
  out.push('*TEMPERATURE');
  nodeTemps.forEach((tv,i)=>out.push(`${i+1},${ccxFmt(tv)}`));
  if(loads.length){
    out.push('*CLOAD');
    for(const [n,d,val] of loads)out.push(`${n+1},${d+1},${ccxFmt(val)}`);
  }
  out.push('*NODE FILE','U','*EL FILE',hasPlastic?'S,E,THE,PEEQ':'S,E,THE','*END STEP');
  return {input:out.join('\n')+'\n',hasPlastic,elemType,N};
}

async function runCalculixFtsiStage(workDir,model,inputs,solidTempC,interfaceForces,{signal,timeoutMs,log}){
  if(!existsSync(CCX))throw Error('项目内缺少 CalculiX 2.22 求解器（third_party/calculix/bin/ccx.exe），无法执行流-热-固结构应力阶段。');
  const ccxDir=path.join(workDir,'ccx_ftsi');
  await fs.rm(ccxDir,{recursive:true,force:true}).catch(()=>{});
  await fs.mkdir(ccxDir,{recursive:true});
  const {input,hasPlastic,N}=buildFtsiCalculixDeck(model,inputs,solidTempC,interfaceForces);
  await fs.writeFile(path.join(ccxDir,'job.inp'),input);
  const threads=meshCpuThreads(inputs.settings.threads,inputs.split.solidCells.length,1500);
  const runOnce=async(th)=>{
    const c=String(th);
    const env={...threadedEnvironment(th),CCX_NPROC_STIFFNESS:c,CCX_NPROC_RESULTS:c,CCX_NPROC_EQUATION_SOLVER:c,PASTIX_NUM_THREADS:c};
    return new Promise((resolve,reject)=>{
      if(signal?.aborted)return reject(Error('计算已取消。'));
      const child=spawn(CCX,['-i','job'],{cwd:ccxDir,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
      let out='';
      const kill=()=>{if(child.pid&&process.env.SystemRoot)spawn(path.join(process.env.SystemRoot,'System32','taskkill.exe'),['/F','/T','/PID',String(child.pid)],{windowsHide:true,stdio:'ignore'});else child.kill();};
      const abort=()=>kill();
      signal?.addEventListener('abort',abort,{once:true});
      const timer=RunControl.setRunTimeout(()=>kill(),timeoutMs);
      const append=b=>{const s=b.toString('latin1');out=(out+s).slice(-500000);log?.write(s);};
      child.stdout.on('data',append);child.stderr.on('data',append);
      const done=()=>{timer.clear();signal?.removeEventListener('abort',abort);};
      child.on('error',err=>{done();reject(err);});
      child.on('close',code=>{done();resolve({code,out});});
    });
  };
  let res=await runOnce(threads);
  const ucode=res.code==null?0:(res.code>>>0);
  if(!signal?.aborted&&ucode>=0xC0000000&&threads>1){
    await Promise.all(['job.frd','job.sta','job.dat','job.cvg'].map(f=>fs.rm(path.join(ccxDir,f),{force:true}).catch(()=>{})));
    res=await runOnce(1);
  }
  const frd=path.join(ccxDir,'job.frd');
  if(!existsSync(frd))throw Error(`CalculiX FTSI 结构求解未输出 .frd（退出码 ${res.code}）。请检查固体约束与材料参数。`);
  let lastSet=null;
  await ThermoCcx.readFrdSets(frd,N,async set=>{lastSet=set;},signal);
  if(!lastSet?.blocks?.DISP?.values)throw Error('CalculiX FTSI 结果不完整，未读取到节点位移。');
  return {blocks:lastSet.blocks,hasPlastic,input};
}

// ---------------------------------------------------------------- read CSV & assemble CHT/FTSI frame
async function readCsv(file){
  const text=await fs.readFile(file,'latin1');
  const rows=text.split(/\r?\n/).filter(l=>l.trim());
  const header=rows.shift().split(',').map(h=>h.replace(/"/g,'').trim());
  const columns=Object.fromEntries(header.map(h=>[h,new Float64Array(rows.length)]));
  rows.forEach((row,i)=>{
    const values=row.split(',');
    if(values.length!==header.length)throw Error('SU2 CSV 结果帧未写完。');
    values.forEach((v,k)=>{columns[header[k]][i]=v.trim()?Number(v):NaN;});
  });
  return {header,columns,count:rows.length};
}
const vtkField=(vtk,name)=>vtk&&vtk.pointData[Object.keys(vtk.pointData).find(k=>k.toLowerCase()===name.toLowerCase())];

function assembleChtFrame(model,inputs,{flowVtk,flowRestart,solidVtks,solidRestarts,ccxResult}){
  const n=model.nodes.length,dim=model.dimension,split=inputs.split;
  const fields=Object.fromEntries(CHT_FIELDS.map(k=>[k,new Float32Array(n).fill(NaN)]));
  const fZone=split.zones[0],fluidNodes=fZone.nodes;
  const pressure=flowRestart?.columns?.Pressure||(flowVtk&&vtkField(flowVtk,'Pressure')?.values);
  const vel=['Velocity_x','Velocity_y','Velocity_z'].map(k=>flowRestart?.columns?.[k]);
  const vtkVel=vtkField(flowVtk,'Velocity'),vort=vtkField(flowVtk,'Vorticity'),qCrit=vtkField(flowVtk,'Q_Criterion'),
    dens=vtkField(flowVtk,'Density'),tempF=vtkField(flowVtk,'Temperature'),mach=vtkField(flowVtk,'Mach'),
    cp=vtkField(flowVtk,'Pressure_Coefficient'),hfF=vtkField(flowVtk,'Heat_Flux'),cf=vtkField(flowVtk,'Skin_Friction_Coefficient');
  const vortAxes=dim===3&&flowVtk?['x','y','z'].map(a=>vtkField(flowVtk,'Vorticity_'+a)):null;
  const tRef=inputs.meta.inletTemp;

  // 1. Fluid zone fields (rigid fluid mesh in CHT -> zero flow mesh displacement)
  for(let i=0;i<fluidNodes.length;i++){
    const g=fluidNodes[i];
    fields.flowUx[g]=0;fields.flowUy[g]=0;fields.flowUz[g]=0;
    fields.ux[g]=0;fields.uy[g]=0;fields.uz[g]=0;fields.umag[g]=0;
    fields.pressure[g]=pressure?.[i]??NaN;
    for(let d=0;d<3;d++){
      const k=['vx','vy','vz'][d];
      fields[k][g]=dim===2&&d===2?0:(vel[d]?vel[d][i]:vtkVel?vtkVel.values[i*3+d]:NaN);
    }
    fields.vmag[g]=Math.hypot(fields.vx[g],fields.vy[g],fields.vz[g]);
    if(vort)fields.vorticity[g]=vort.width===3?Math.hypot(vort.values[i*3],vort.values[i*3+1],vort.values[i*3+2])*(dim===2?Math.sign(vort.values[i*3+2])||1:1):vort.values[i];
    else if(vortAxes?.every(Boolean))fields.vorticity[g]=Math.hypot(...vortAxes.map(a=>a.values[i]));
    if(qCrit)fields.q[g]=qCrit.values[i];
    if(dens)fields.density[g]=dens.values[i];
    if(mach)fields.mach[g]=mach.values[i];
    if(cp)fields.cp[g]=cp.values[i];
    if(tempF){
      const tc=tempF.values[i]-KELVIN;
      fields.temperature[g]=tc;
      fields.dtemp[g]=tc-tRef;
    }
    if(hfF)fields.heatFlux[g]=hfF.values[i];
  }

  // 2. Solid zones temperature (overwrites shared interface nodes cleanly with converged solid T)
  for(let z=1;z<=inputs.materials.length;z++){
    const sZone=split.zones[z],sVtk=solidVtks[z-1],sRes=solidRestarts[z-1];
    const tCol=sRes?.columns?.Temperature||(sVtk&&vtkField(sVtk,'Temperature')?.values);
    const hfCol=sVtk&&vtkField(sVtk,'Heat_Flux')?.values;
    for(let i=0;i<sZone.nodes.length;i++){
      const g=sZone.nodes[i];
      if(tCol&&Number.isFinite(tCol[i])){
        const tc=tCol[i]-KELVIN;
        fields.temperature[g]=tc;
        fields.dtemp[g]=tc-tRef;
      }
      if(!Number.isFinite(fields.heatFlux[g])&&hfCol&&Number.isFinite(hfCol[i]))fields.heatFlux[g]=hfCol[i];
    }
  }

  // 3. Reconstruct continuous interior solid heat flux vectors q = -k grad(T)
  const sq=computeSolidHeatFlux(model,split,inputs.materials,fields.temperature);
  for(const g of split.allSolid.nodes){
    fields.qx[g]=sq.qx[g];fields.qy[g]=sq.qy[g];fields.qz[g]=sq.qz[g];fields.qmag[g]=sq.qmag[g];
    if(!Number.isFinite(fields.heatFlux[g])||fields.heatFlux[g]===0)fields.heatFlux[g]=sq.qmag[g];
  }

  // 4. Interface heat transfer KPIs (integrated Q, mean/local h, Nu, fluid/solid T ranges)
  const interfaceNodeSet=new Set(split.interfaceFluid.flat());
  let intArea=0,intHeatRate=0,intTempSum=0,maxWallQ=0;
  const kFluid=inputs.fluid.thermalConductivity,Lchar=inputs.meta.charLength;
  for(const face of split.interfaceFluid){
    let area=0;
    if(dim===2){
      const pa=model.nodes[face[0]],pb=model.nodes[face[1]];
      area=Math.hypot(pb[0]-pa[0],pb[1]-pa[1]);
    }else{
      const pa=model.nodes[face[0]],pb=model.nodes[face[1]],pc=model.nodes[face[2]];
      const u=[pb[0]-pa[0],pb[1]-pa[1],pb[2]-pa[2]],v=[pc[0]-pa[0],pc[1]-pa[1],pc[2]-pa[2]];
      area=0.5*Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]);
    }
    if(!(area>0))continue;
    let qAvg=0,tAvg=0,valid=0;
    for(const g of face){
      const fi=fZone.map.get(g);
      const qv=hfF&&fi!==undefined?hfF.values[fi]:NaN;
      const tv=fields.temperature[g];
      if(Number.isFinite(qv)){qAvg+=qv;valid++;}
      if(Number.isFinite(tv))tAvg+=tv;
    }
    if(valid){
      qAvg/=valid;tAvg/=face.length;
      intArea+=area;
      intHeatRate+=qAvg*area;   // signed: heat entering and leaving the fluid cancel
      intTempSum+=tAvg*area;
      if(Math.abs(qAvg)>maxWallQ)maxWallQ=Math.abs(qAvg);
    }
  }
  intHeatRate=Math.abs(intHeatRate);   // net heat exchanged over the interface
  let intTmin=Infinity,intTmax=-Infinity;
  for(const g of interfaceNodeSet){
    const fi=fZone.map.get(g);
    const tw=fields.temperature[g],qw=hfF&&fi!==undefined?Math.abs(hfF.values[fi]):NaN;
    if(Number.isFinite(tw)){intTmin=Math.min(intTmin,tw);intTmax=Math.max(intTmax,tw);}
    if(Number.isFinite(tw)&&Number.isFinite(qw)){
      const dT=Math.abs(tw-tRef);
      if(dT>1e-4){
        const hLoc=qw/dT;
        fields.htc[g]=hLoc;
        fields.nusselt[g]=hLoc*Lchar/kFluid;
      }
    }
  }
  let fTmin=Infinity,fTmax=-Infinity,sTmin=Infinity,sTmax=-Infinity,sTsum=0,sTcnt=0;
  for(const g of fluidNodes){const tv=fields.temperature[g];if(Number.isFinite(tv)){fTmin=Math.min(fTmin,tv);fTmax=Math.max(fTmax,tv);}}
  for(const g of split.allSolid.nodes){const tv=fields.temperature[g];if(Number.isFinite(tv)){sTmin=Math.min(sTmin,tv);sTmax=Math.max(sTmax,tv);sTsum+=tv;sTcnt++;}}
  const intTavg=intArea>0?intTempSum/intArea:NaN;
  const dTmean=Number.isFinite(intTavg)?Math.abs(intTavg-tRef):0;
  const meanHtc=intArea>0&&dTmean>1e-4?intHeatRate/(intArea*dTmean):NaN;
  const meanNusselt=Number.isFinite(meanHtc)?meanHtc*Lchar/kFluid:NaN;

  // 5. Stage 2 CalculiX FTSI solid structural fields
  if(ccxResult?.blocks){
    const B=ccxResult.blocks,solidNodes=split.allSolid.nodes;
    const disp=B.DISP?.values,str=B.STRESS?.values,the=B.THSTRAIN?.values,pe=B.PE?.values;
    const sw=B.STRESS?.width||6,tw=B.THSTRAIN?.width||6;
    for(let i=0;i<solidNodes.length;i++){
      const g=solidNodes[i];
      if(disp){
        fields.ux[g]=disp[i*3];fields.uy[g]=disp[i*3+1];fields.uz[g]=dim===3?disp[i*3+2]:0;
        fields.umag[g]=Math.hypot(fields.ux[g],fields.uy[g],fields.uz[g]);
      }
      if(str){
        const b=i*sw;
        const sxx=str[b],syy=str[b+1],szz=str[b+2],sxy=str[b+3],syz=str[b+4],sxz=str[b+5];
        fields.sxx[g]=sxx;fields.syy[g]=syy;fields.szz[g]=szz;
        fields.sxy[g]=sxy;fields.syz[g]=dim===3?syz:0;fields.sxz[g]=dim===3?sxz:0;
        fields.vm[g]=vonMises(sxx,syy,szz,sxy,fields.syz[g],fields.sxz[g]);
      }
      if(the){
        const b=i*tw;
        fields.eth[g]=(the[b]+the[b+1]+the[b+2])/3;
      }
      if(ccxResult.hasPlastic&&pe){
        fields.peeq[g]=pe[i*(B.PE?.width||1)];
      }
    }
  }

  const thermalKpi={
    mode:inputs.settings.engine,
    inletTemp:tRef,
    referenceTemp:inputs.settings.referenceTemp,
    fluidTmin:fTmin,fluidTmax:fTmax,
    solidTmin:sTmin,solidTmax:sTmax,solidTavg:sTcnt?sTsum/sTcnt:NaN,
    interfaceTmin:intTmin,interfaceTmax:intTmax,interfaceTavg:intTavg,
    interfaceArea:intArea,
    interfaceHeatRate:intHeatRate,
    maxWallHeatFlux:maxWallQ,
    meanHtc,meanNusselt,
    fluidPrandtl:inputs.fluid.prandtl,
    fluidThermalConductivity:kFluid,
    fluidSpecificHeat:inputs.fluid.specificHeat,
    buoyancy:inputs.settings.buoyancy
  };
  return {fields,thermalKpi,pressure,cf};
}

function presentChtFields(fields,{compressible,dimension}){
  return Object.keys(fields).filter(k=>{
    if(dimension===2&&['uz','vz','qz','syz','sxz'].includes(k))return false;
    if(!compressible&&['mach'].includes(k))return false;
    return fields[k].some(v=>Number.isFinite(v));
  });
}

async function su2Error(dir){
  await new Promise(r=>setTimeout(r,80));
  const text=await fs.readFile(path.join(dir,'solver.log'),'latin1').catch(()=>'');
  const rows=text.split(/\r?\n/);
  const at=rows.findIndex(l=>/^Error in /.test(l.trim()));
  if(at<0)return '';
  const msg=[];
  for(const l of rows.slice(at+1,at+8)){const t=l.trim();if(/^-+$/.test(t))continue;if(/Error Exit/.test(t))break;if(t)msg.push(t);}
  return msg.length?`SU2：${msg.join(' ')}`:'';
}

const ROW=/^\|\s*(-?\d+)\|\s*(-?\d+)\|\s*([-+0-9.eE]+)\|\s*([-+0-9.eE]+)\|/;

// ---------------------------------------------------------------- main runner
async function runChtFtsi(payload,{signal,onProgress,timeoutMs=2*60*60*1000,runsDirectory,prepareModel,pruneRuns,strength}){
  if(!existsSync(SU2))throw Error('项目内缺少 SU2 运行时，请恢复 third_party/su2/runtime-win-x64/SU2_CFD.exe。');
  const started=RunControl.now();
  const progress=(phase,fraction,extra={})=>onProgress?.({phase,fraction,elapsedMs:RunControl.now()-started,...extra});
  progress('preparing',0);

  const {model,settings:prepared}=prepareModel(payload);
  const inputs=buildChtInputs(model,prepared,payload?.fluid);
  const s=inputs.settings;
  if(s.engine==='ftsi'&&!existsSync(CCX))throw Error('项目内缺少 CalculiX 2.22 运行时，无法执行流-热-固三场耦合。');

  await fs.mkdir(runsDirectory,{recursive:true});
  if(pruneRuns)await pruneRuns(runsDirectory);
  const dir=await fs.mkdtemp(path.join(runsDirectory,'run-'));
  const runId=path.basename(dir);
  const log=(await fs.open(path.join(dir,'solver.log'),'w')).createWriteStream();
  const work=path.join(dir,'work');

  try{
    await fs.mkdir(work);
    await Promise.all(Object.entries(inputs.files).map(([name,text])=>fs.writeFile(path.join(work,name),text)));
    const env={...process.env,TMP:work,TEMP:work,OMP_NUM_THREADS:String(s.threads)};
    const history=[];
    let frames=[],present=null,termination=null,lastThermalKpi=null,fluidResultant=null;

    progress('su2',0);
    log.write(`=== SU2 8.6.0 Multizone CHT (${s.engine.toUpperCase()}) ===\n`);
    const total=s.analysis==='transient'?s.steps:s.outerIterations;
    const {code,termination:interruption}=await execute(SU2,['-t',String(s.threads),'config.cfg'],{
      cwd:work,env,signal,timeoutMs,log,captureStop:true,
      onLine:line=>{
        const m=line.match(ROW);if(!m)return;
        const timeIter=Number(m[1]),outer=Number(m[2]),bgsFluid=Number(m[3]),bgsSolid=Number(m[4]);
        history.push({timeIter,outer,bgsFluid,bgsSolid});
        const done=s.analysis==='transient'?timeIter+outer/s.outerIterations:outer+1;
        progress('su2',Math.min(1,done/total),{timeIter,outer,bgsFluid,bgsSolid,time:s.analysis==='transient'?(timeIter+1)*s.timeStep:undefined});
      }
    });
    termination=interruption;

    const names=await fs.readdir(work);
    const pairs=[];
    for(const name of names){
      const m=name.match(/^flow_0(?:_(\d+))?\.vtk$/);
      if(!m)continue;
      const suffix=m[1]?`_${m[1]}`:'';
      const allSolidsPresent=inputs.materials.every((_,i)=>names.includes(`solid_${i+1}${suffix}.vtk`));
      if(allSolidsPresent)pairs.push({iter:m[1]?Number(m[1]):s.outerIterations,suffix});
    }
    pairs.sort((a,b)=>a.iter-b.iter);
    if(!pairs.length){
      throw Error(termination?.message||`SU2 共轭传热没有输出结果（退出码 ${code}）。${await su2Error(dir)||'请查看任务日志 '+runId+'。'}`);
    }

    const writeFrame=async(fields,time,index,kpi)=>{
      present??=presentChtFields(fields,{compressible:inputs.meta.compressible,dimension:model.dimension});
      const stats={};
      for(const k of present){
        let lo=Infinity,hi=-Infinity;
        for(const v of fields[k])if(Number.isFinite(v)){if(v<lo)lo=v;if(v>hi)hi=v;}
        stats[k]=[lo,hi];
      }
      await fs.writeFile(path.join(dir,`frame-${String(index).padStart(4,'0')}.bin`),Buffer.concat(present.map(k=>Buffer.from(fields[k].buffer))));
      frames.push({index,time,stats,thermal:kpi});
      strength?.add(fields.vm,index,time);
    };

    for(let k=0;k<pairs.length;k++){
      const {suffix,iter}=pairs[k];
      progress(s.engine==='ftsi'?'calculix':'processing',k/pairs.length);
      const [flowVtk,flowRestart]=await Promise.all([
        readVtk(path.join(work,`flow_0${suffix}.vtk`)),
        readCsv(path.join(work,`restart_flow_0${suffix}.csv`)).catch(()=>null)
      ]);
      const solidVtks=await Promise.all(inputs.materials.map((_,i)=>readVtk(path.join(work,`solid_${i+1}${suffix}.vtk`))));
      const solidRestarts=await Promise.all(inputs.materials.map((_,i)=>readCsv(path.join(work,`restart_solid_${i+1}${suffix}.csv`)).catch(()=>null)));

      // First assemble thermal + fluid frame
      const base=assembleChtFrame(model,inputs,{flowVtk,flowRestart,solidVtks,solidRestarts,ccxResult:null});
      if(!inputs.split.zones[0].nodes.every(g=>Number.isFinite(base.fields.temperature[g])&&Number.isFinite(base.fields.vmag[g]))){
        throw Error('SU2 流-热共轭结果帧出现非有限数值（计算发散）。请尝试一阶迎风、减小 CFL 或检查入口温度/边界设置。');
      }

      let finalFrame=base;
      if(s.engine==='ftsi'){
        log.write(`\n=== CalculiX 2.22 FTSI Stage 2 (frame ${k+1}/${pairs.length}) ===\n`);
        const {forces,resultant}=integrateInterfaceForces(model,inputs.split,base.pressure,base.cf,inputs);
        fluidResultant=resultant;
        const ccxRes=await runCalculixFtsiStage(work,model,inputs,base.fields.temperature,forces,{signal,timeoutMs:30*60*1000,log});
        finalFrame=assembleChtFrame(model,inputs,{flowVtk,flowRestart,solidVtks,solidRestarts,ccxResult:ccxRes});
        finalFrame.thermalKpi.fluidForceResultant=resultant;
        if(k===pairs.length-1)await fs.writeFile(path.join(dir,'ftsi_solid.inp'),ccxRes.input).catch(()=>{});
      }
      lastThermalKpi=finalFrame.thermalKpi;
      await writeFrame(finalFrame.fields,s.analysis==='transient'?(iter+1)*s.timeStep:null,k,finalFrame.thermalKpi);
      progress('processing',(k+1)/pairs.length);
    }

    const last=history.at(-1);
    const converged=s.analysis==='steady'&&last?Math.max(last.bgsFluid,last.bgsSolid)<=Math.max(s.convergence,-8)+1e-9:null;
    if(code!==0||(s.analysis==='transient'&&(frames.at(-1)?.time??0)<s.steps*s.timeStep*0.999)){
      termination??={code:'solver-error',message:'SU2 提前停止，只保留已经输出的结果帧。'};
    }
    if(termination)inputs.meta.stoppedEarly=true;
    inputs.meta.exitCode=code;inputs.meta.converged=converged;
    if(fluidResultant)inputs.meta.fluidForceResultant=fluidResultant;

    const resultSettings=payload.solid?{...s,volumeRoles:prepared.volumeRoles||{}}:s;
    const solverName=s.engine==='ftsi'
      ?'SU2 8.6.0 共轭传热 (CHT) + CalculiX 2.22 热力结构耦合'
      :'SU2 8.6.0 多区共轭传热 (CHT)';
    const summary={
      ok:true,runId,engine:s.engine,solver:solverName,
      coupling:'fsi-thermo',
      dimension:model.dimension,settings:resultSettings,meta:inputs.meta,
      thermal:lastThermalKpi,
      history:history.slice(-4000),completed:!termination,termination,
      fields:present,nodeCount:model.nodes.length,frames,strength:strength?.result(),
      elapsedMs:RunControl.now()-started,
      zones:{fluid:inputs.split.zones[0].nodes.length,solid:inputs.split.allSolid.nodes.length}
    };
    await fs.writeFile(path.join(dir,'summary.json'),JSON.stringify(summary));
    await Promise.all(Object.keys(inputs.files).map(name=>fs.copyFile(path.join(work,name),path.join(dir,name)).catch(()=>{})));
    progress(termination?'partial':'complete',1);
    return summary;
  }finally{
    log.end();
    if(!process.env.TENSORA_KEEP_FSI_WORK)await fs.rm(work,{recursive:true,force:true,maxRetries:3}).catch(()=>{});
  }
}

module.exports={
  buildChtInputs,splitChtMesh,normalizeChtSettings,normalizeChtFluid,
  runChtFtsi,CHT_DEFAULTS,CHT_FIELDS
};
