'use strict';
// Converts the shared 2D (TRI3 direct model + boundary edge groups) or 3D
// (Gmsh TET4 mesh + CAD conditions + surface groups) model into one neutral
// form for the thermo-mechanical solver adapters (CalculiX 2.22 and MFEM 4.10).
const {assembleLoads,tetData}=require('./solid3d');
const TS=require('./thermo-settings');

const {LIMITS}=TS;
const finite=v=>Number.isFinite(Number(v));

function resolveThermalProps(base,override,needsElastic,needsTransient){
  const k=override?.thermalConductivity ?? (Number(base.thermalConductivity)>0?Number(base.thermalConductivity):0);
  const cp=override?.specificHeat ?? (Number(base.specificHeat)>0?Number(base.specificHeat):0);
  // Base library stores thermalExpansion in 10^-6 /K (ppm/K); settings override is in SI (1/K).
  const alpha=override?.thermalExpansion!=null
    ? Number(override.thermalExpansion)
    : (base.thermalExpansion!=null && base.thermalExpansion!=='' && Number.isFinite(Number(base.thermalExpansion))
      ? Number(base.thermalExpansion)*1e-6 : null);
  const E=Number(base.E);
  const nu=Number(base.nu);
  const rho=Number(base.rho)||0;
  if(!(k>0))throw Error(`${base.name}：热力耦合计算需要大于零的导热系数 k。`);
  if(needsTransient){
    if(!(cp>0))throw Error(`${base.name}：瞬态计算需要大于零的比热容 cp。`);
    if(!(rho>0))throw Error(`${base.name}：瞬态计算需要大于零的材料密度 ρ。`);
  }
  if(needsElastic){
    if(!(E>0))throw Error(`${base.name}：弹性模量必须大于零。`);
    if(!(nu>-1&&nu<0.5))throw Error(`${base.name}：泊松比须在 -1 与 0.5 之间。`);
    if(alpha===null||!Number.isFinite(alpha))throw Error(`${base.name}：热力耦合计算需要线膨胀系数 α。`);
  }
  const model=override?.model==='plastic'?'plastic':'elastic';
  const out={
    id:base.id,name:base.name,E,nu,rho,k,cp,alpha:alpha??0,model,
    yieldStrength:Number(base.yieldStrength)||0,
    color:base.color||null
  };
  if(model==='plastic'){
    out.yieldStress=override.yieldStress;
    out.tangentModulus=override.tangentModulus;
    out.inelasticHeatFraction=override.inelasticHeatFraction||0;
    if(needsElastic && out.tangentModulus>=E)throw Error(`${base.name}：切线模量 Et 必须小于弹性模量 E。`);
  }
  if(Array.isArray(override?.tempTable)&&override.tempTable.length>=2){
    out.tempTable=override.tempTable.map(row=>{
      const rowE=row.elasticModulus??E;
      const rowNu=row.poissonRatio??nu;
      const rowSy=model==='plastic'?(row.yieldStress??out.yieldStress):null;
      const rowEt=model==='plastic'?(row.tangentModulus??out.tangentModulus):null;
      if(needsElastic&&model==='plastic'&&rowEt>=rowE){
        throw Error(`${base.name}（${row.temp} °C）：切线模量 Et 必须小于弹性模量 E。`);
      }
      return {
        temp:row.temp,
        k:row.thermalConductivity??null,
        cp:row.specificHeat??null,
        alpha:row.thermalExpansion??null,
        E:rowE,nu:rowNu,yieldStress:rowSy,tangentModulus:rowEt,
        hasElastic:row.elasticModulus!=null||row.poissonRatio!=null,
        hasPlastic:row.yieldStress!=null||row.tangentModulus!=null
      };
    });
  }
  return out;
}

function from3d(solid,settings){
  const mesh=solid?.mesh,solidSettings=solid?.settings||{};
  if(!Array.isArray(mesh?.nodes)||!mesh.nodes.length||!Array.isArray(mesh.tets)||!mesh.tets.length){
    throw Error('请先在“计算”页生成四面体网格。');
  }
  if(mesh.nodes.length>LIMITS.nodes||mesh.tets.length>LIMITS.elements){
    throw Error(`热力耦合模块最多支持 ${LIMITS.nodes.toLocaleString()} 节点 / ${LIMITS.elements.toLocaleString()} 单元。`);
  }
  const needsElastic=settings.analysis!=='thermal';
  const needsTransient=TS.isTransient(settings);
  const library=new Map((solidSettings.materials||[]).map(m=>[String(m.id),m]));
  const materials=[],indexOf=new Map();
  const elementMaterial=new Int32Array(mesh.tets.length);
  const materialFor=new Map();
  const resolve=i=>{
    const volume=String(mesh.tetVolumes?.[i]??'0');
    if(materialFor.has(volume))return materialFor.get(volume);
    const raw=library.get(String(solidSettings.volumeMaterials?.[volume]));
    if(!raw)throw Error(`体域 ${volume} 尚未指定材料。`);
    const id=String(raw.id);
    if(!indexOf.has(id)){
      const base={
        id,name:raw.name||id,
        E:Number(raw.elasticModulus)*1e9,nu:Number(raw.poissonRatio),rho:Number(raw.density)||0,
        yieldStrength:Number(raw.yieldStrength)>0?Number(raw.yieldStrength)*1e6:0,
        thermalConductivity:raw.thermalConductivity,specificHeat:raw.specificHeat,thermalExpansion:raw.thermalExpansion,
        color:raw.color||null
      };
      const resolved=resolveThermalProps(base,settings.materials?.[id],needsElastic,needsTransient);
      indexOf.set(id,materials.length);
      materials.push(resolved);
    }
    const entry={index:indexOf.get(id),material:raw};
    materialFor.set(volume,entry);
    return entry;
  };
  mesh.tets.forEach((_,i)=>{elementMaterial[i]=resolve(i).index;});
  const conds=solidSettings.conditions||[];
  const useConds=settings.includeMechanicalLoads?conds:conds.filter(bc=>/^fixed/.test(bc.type));
  const {force,fixed}=assembleLoads(mesh,useConds,i=>({material:resolve(i).material}),null,{requireLoad:false,requireRestraint:false});
  const elements=mesh.tets.map(tet=>{
    const e=[...tet];
    if(tetData(e.map(n=>mesh.nodes[n])).orientation<0)[e[1],e[2]]=[e[2],e[1]];
    return e;
  });
  const elementRegions=mesh.tets.map((_,i)=>String(mesh.tetVolumes?.[i]??'0'));
  const boundaries=(mesh.surfaces||[]).map(surface=>({
    id:`S${surface.id}`,
    faces:Array.isArray(surface.triangles)?surface.triangles:[]
  }));
  return {
    dimension:3,
    coords:mesh.nodes.map(p=>[Number(p[0]),Number(p[1]),Number(p[2])]),
    elements,elementMaterial,materials,force,fixed,elementRegions,boundaries
  };
}

function from2d(model,settings){
  const nodes=model?.nodes,elements=model?.elements;
  if(!Array.isArray(nodes)||!nodes.length||!Array.isArray(elements)||!elements.length){
    throw Error('请先在基础计算页划分网格。');
  }
  if(nodes.length>LIMITS.nodes||elements.length>LIMITS.elements){
    throw Error(`热力耦合模块最多支持 ${LIMITS.nodes.toLocaleString()} 节点 / ${LIMITS.elements.toLocaleString()} 单元。`);
  }
  const needsElastic=settings.analysis!=='thermal';
  const needsTransient=TS.isTransient(settings);
  const index=new Map();
  const coords=nodes.map((n,i)=>{
    if(!Number.isSafeInteger(n.nodeNo)||index.has(n.nodeNo)||!finite(n.x)||!finite(n.y)){
      throw Error('节点编号或坐标无效。');
    }
    index.set(n.nodeNo,i);
    return [Number(n.x),Number(n.y),0];
  });
  const force=new Float64Array(nodes.length*3),fixed=new Uint8Array(nodes.length*3);
  nodes.forEach((n,i)=>{
    if(settings.includeMechanicalLoads){
      force[i*3]=Number(n.forceX)||0;
      force[i*3+1]=Number(n.forceY)||0;
    }
    fixed[i*3]=n.fixUx?1:0;
    fixed[i*3+1]=n.fixUy?1:0;
  });
  const byNo=new Map((model.materials||[]).map(m=>[m.materialNo,m]));
  const materials=[],indexOf=new Map();
  const elementMaterial=new Int32Array(elements.length);
  const elementRegions=new Array(elements.length);
  const list=elements.map((e,k)=>{
    const ids=[e.node1,e.node2,e.node3].map(no=>{
      const i=index.get(no);
      if(i===undefined)throw Error('单元引用不存在的节点。');
      return i;
    });
    if(new Set(ids).size!==3)throw Error('存在退化三角形。');
    const [a,b,c]=ids.map(i=>coords[i]);
    const area=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    if(Math.abs(area)<1e-20)throw Error('存在退化三角形。');
    if(area<0)[ids[1],ids[2]]=[ids[2],ids[1]];
    const base=byNo.get(e.materialNo)||{};
    const id=String(base.id??e.materialNo??'legacy');
    if(!indexOf.has(id)){
      const raw={
        id,name:base.name||`材料 ${e.materialNo}`,
        E:Number(e.elasticModulus),nu:Number(e.poissonRatio),
        rho:Number(base.density??e.density)||0,
        yieldStrength:Number(base.yieldStrength??e.yieldStrength)||0,
        thermalConductivity:base.thermalConductivity??e.thermalConductivity,
        specificHeat:base.specificHeat??e.specificHeat,
        thermalExpansion:base.thermalExpansion??e.thermalExpansion,
        materialNo:e.materialNo
      };
      const resolved=resolveThermalProps(raw,settings.materials?.[id],needsElastic,needsTransient);
      indexOf.set(id,materials.length);
      materials.push(resolved);
    }
    elementMaterial[k]=indexOf.get(id);
    elementRegions[k]=String(model.elementRegions?.[k]??e.regionId??'');
    return ids;
  });
  // Normalize 2D boundaries: [{id: 'C1', faces: [[n0,n1], ...]}] (0-based node indices)
  const boundaries=[];
  for(const b of model.boundaries||[]){
    if(!b||!b.id||!Array.isArray(b.faces))continue;
    const faces=[];
    for(const f of b.faces){
      if(!Array.isArray(f)||f.length!==2)continue;
      const a=Number(f[0]),c=Number(f[1]);
      if(Number.isSafeInteger(a)&&Number.isSafeInteger(c)&&a>=0&&a<coords.length&&c>=0&&c<coords.length&&a!==c){
        faces.push([a,c]);
      }
    }
    if(faces.length)boundaries.push({id:String(b.id),faces});
  }
  return {
    dimension:2,coords,elements:list,elementMaterial,materials,force,fixed,elementRegions,boundaries,
    nodeNo:nodes.map(n=>n.nodeNo),elementNo:elements.map(e=>e.elementNo),source:model
  };
}

function fromPayload(payload,settings){
  return payload?.solid?from3d(payload.solid,settings):from2d(payload?.model,settings);
}

function elementHeatSource(m,s,eIndex){
  const region=m.elementRegions?.[eIndex];
  const override=region!=null&&Object.hasOwn(s.heatSources||{},region)?Number(s.heatSources[region]):null;
  return override!=null&&Number.isFinite(override)?override:s.volumetricHeat;
}

function modelStats(m,thickness=1){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(const p of m.coords)for(let d=0;d<3;d++){lo[d]=Math.min(lo[d],p[d]);hi[d]=Math.max(hi[d],p[d]);}
  let volume=0,mass=0,minEdge=Infinity;
  m.elements.forEach((e,k)=>{
    const p=e.map(i=>m.coords[i]);
    const size=m.dimension===3?Math.abs(tetData(p).volume)
      :Math.abs((p[1][0]-p[0][0])*(p[2][1]-p[0][1])-(p[1][1]-p[0][1])*(p[2][0]-p[0][0]))/2*thickness;
    volume+=size;
    mass+=size*(m.materials[m.elementMaterial[k]].rho||0);
    for(let a=0;a<e.length;a++)for(let b=a+1;b<e.length;b++){
      minEdge=Math.min(minEdge,Math.hypot(p[a][0]-p[b][0],p[a][1]-p[b][1],p[a][2]-p[b][2]));
    }
  });
  return {lo,hi,diagonal:Math.hypot(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2]),volume,mass,minEdge};
}

module.exports={fromPayload,from2d,from3d,elementHeatSource,modelStats};
