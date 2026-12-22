'use strict';
const RunControl=require('./run-control');
// CalculiX 2.22 adapter of the dynamics workspace: modal analysis (*FREQUENCY),
// harmonic response (*STEADY STATE DYNAMICS on the modal basis) and implicit
// transient dynamics (*DYNAMIC, alpha method, Rayleigh *DAMPING). TENSORA only
// writes the input deck, launches the bundled ccx.exe (PaStiX / ARPACK, threaded
// through OMP_NUM_THREADS and CCX_NPROC_*) and reads the .dat / .frd output.
const fs=require('node:fs/promises');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {createReadStream}=require('node:fs');
const {createInterface}=require('node:readline');
const DS=require('./dynamics-settings');
const {meshCpuThreads,threadedEnvironment}=require('./cpu-threads');

const executable=path.join(__dirname,'third_party','calculix','bin','ccx.exe');
// Quadratic edge order of C3D10 (nodes 5..10) in CalculiX.
const EDGES3=[[0,1],[1,2],[2,0],[0,3],[1,3],[2,3]];
const STRESS_KEYS=['sxx','syy','szz','sxy','syz','sxz'];
const faceKey=nodes=>[...nodes].sort((a,b)=>a-b).join(',');

function fmt(v){
  if(!Number.isFinite(v))throw Error('CalculiX 卡片数值无效。');
  if(v===0)return '0';
  const text=String(Number(v.toPrecision(12)));
  return text.length<=20?text:v.toExponential(10);
}
const vonMises=(a,b,c,xy,yz,xz)=>Math.sqrt(((a-b)**2+(b-c)**2+(c-a)**2)/2+3*(xy*xy+yz*yz+xz*xz));

// Rigid-body modes appear when the restraints cannot remove every rigid motion.
function rigidModeCount(m){
  const {count,nodePart}=DS.components(m.elements,m.coords.length);
  const spatial=m.dimension===3,dofs=spatial?6:3;
  if(!m.fixed.some(Boolean))return dofs*count;
  const parts=Array.from({length:count},()=>({origin:null,size:0,basis:[]}));
  // Local coordinates make the constraint rank invariant to the model origin and units.
  for(let i=0;i<m.coords.length;i++){
    const part=parts[nodePart[i]];
    if(!part)continue;
    const p=m.coords[i],origin=part.origin??=p;
    for(let d=0;d<m.dimension;d++)part.size=Math.max(part.size,Math.abs(p[d]-origin[d]));
  }
  for(let i=0;i<m.coords.length;i++){
    const part=parts[nodePart[i]];
    if(!part||part.basis.length===dofs)continue;
    for(let d=0;d<m.dimension;d++){
      if(!m.fixed[3*i+d])continue;
      const scale=part.size||1;
      const [x,y,z]=m.coords[i].map((v,k)=>(v-part.origin[k])/scale);
      // A restraint removes a component of translation + rotation cross position.
      const row=spatial?[[1,0,0,0,z,-y],[0,1,0,-z,0,x],[0,0,1,y,-x,0]][d]
        :d===0?[1,0,-y]:[0,1,x];
      for(const unit of part.basis){
        let dot=0;
        for(let k=0;k<dofs;k++)dot+=row[k]*unit[k];
        for(let k=0;k<dofs;k++)row[k]-=dot*unit[k];
      }
      const norm=Math.hypot(...row);
      if(norm>1e-10)part.basis.push(row.map(v=>v/norm));
    }
  }
  return parts.reduce((sum,part)=>sum+dofs-part.basis.length,0);
}

// 2D models are written as one layer of 3D wedges (C3D6 / C3D15) of thickness t.
// CalculiX's own plane elements expand internally through MPCs, and their concentrated
// loads are not carried correctly into *STEADY STATE DYNAMICS, so the extrusion is
// explicit: plane strain fixes every out-of-plane displacement, plane stress keeps a
// thin free layer (fixed only at the mid-plane against rigid z motion). Loads are per
// unit thickness and reported masses are divided by t.
function layerThickness(m){
  let min=Infinity;
  for(const e of m.elements)for(let a=0;a<3;a++){const p=m.coords[e[a]],q=m.coords[e[(a+1)%3]];min=Math.min(min,Math.hypot(p[0]-q[0],p[1]-q[1]));}
  return Number((0.5*min).toPrecision(3));
}

// Solid mesh written to CalculiX: nodes, connectivity, restraints and nodal loads.
// The first N nodes are always the TENSORA model nodes (results are read on them).
function solidMesh(m,s){
  const quadratic=s.elementOrder==='quadratic',N=m.coords.length;
  const tp=s.thermalPrestress?.enabled?s.thermalPrestress:null;
  const cornerTemps=tp?(tp.source==='thermo-run'&&Array.isArray(tp.nodalTemperatures)&&tp.nodalTemperatures.length===N
    ?tp.nodalTemperatures:new Array(N).fill(tp.source==='uniform'?tp.targetTemp:tp.referenceTemp)):null;
  const nodes=m.coords.map(p=>[...p]);
  const nodeTemps=cornerTemps?[...cornerTemps]:null;
  const fixed=[],loads=[];
  const fix=(node,d)=>fixed.push([node,d]);
  if(m.dimension===3){
    const midOf=new Map();
    const midKey=(i,j)=>(i<j?i:j)*N+(i<j?j:i);
    const mid=(i,j)=>{const key=midKey(i,j);let id=midOf.get(key);if(id===undefined){const pa=nodes[i],pb=nodes[j];id=nodes.length;nodes.push([(pa[0]+pb[0])/2,(pa[1]+pb[1])/2,(pa[2]+pb[2])/2]);if(nodeTemps)nodeTemps.push((nodeTemps[i]+nodeTemps[j])/2);midOf.set(key,id);
      for(let d=0;d<3;d++)if(m.fixed[i*3+d]&&m.fixed[j*3+d])fix(id,d);}return id;};
    const elements=m.elements.map(e=>quadratic?[...e,...EDGES3.map(([a,b])=>mid(e[a],e[b]))]:[...e]);
    for(let i=0;i<N;i++)for(let d=0;d<3;d++){if(m.fixed[i*3+d])fix(i,d);else if(m.force[i*3+d])loads.push([i,d,m.force[i*3+d]]);}
    const faceOwners=new Map();
    if(tp?.source==='thermo-boundaries'){
      m.elements.forEach((e,idx)=>{
        [[e[0],e[1],e[2]],[e[0],e[1],e[3]],[e[1],e[2],e[3]],[e[0],e[2],e[3]]].forEach((f,fi)=>{
          const k=faceKey(f),list=faceOwners.get(k);
          if(list)list.push({elem:idx+1,faceNo:fi+1});else faceOwners.set(k,[{elem:idx+1,faceNo:fi+1}]);
        });
      });
    }
    const thermalNodesForFace=([a,b,c])=>{
      const out=[a,b,c];
      if(quadratic)for(const [u,v] of [[a,b],[b,c],[c,a]]){const id=midOf.get(midKey(u,v));if(id!==undefined)out.push(id);}
      return out;
    };
    return {nodes,nodeTemps,elements,fixed,loads,type:quadratic?'C3D10':'C3D4',thickness:null,faceOwners,thermalNodesForFace};
  }
  const t=layerThickness(m),strain=s.planeMode===1;
  for(let i=0;i<N;i++){nodes.push([m.coords[i][0],m.coords[i][1],t]);if(nodeTemps)nodeTemps.push(cornerTemps[i]);} // top layer N..2N-1
  const edgeMid=new Map(),vertical=new Map();
  const edgeKey=(i,j,top)=>((i<j?i:j)*N+(i<j?j:i))*2+top;
  const add=(p,fixXY,tv)=>{nodes.push(p);if(nodeTemps)nodeTemps.push(tv);const id=nodes.length-1;fixXY.forEach((on,d)=>{if(on)fix(id,d);});if(strain)fix(id,2);return id;};
  const inPlane=(i,j,top)=>{
    const key=edgeKey(i,j,top);
    let id=edgeMid.get(key);
    if(id===undefined){const pa=m.coords[i],pb=m.coords[j];id=add([(pa[0]+pb[0])/2,(pa[1]+pb[1])/2,top?t:0],[0,1].map(d=>m.fixed[i*3+d]&&m.fixed[j*3+d]),nodeTemps?(nodeTemps[i]+nodeTemps[j])/2:0);edgeMid.set(key,id);}
    return id;
  };
  const vert=i=>{if(!vertical.has(i)){const id=add([m.coords[i][0],m.coords[i][1],t/2],[0,1].map(d=>m.fixed[i*3+d]),nodeTemps?nodeTemps[i]:0);if(!strain)fix(id,2);vertical.set(i,id);}return vertical.get(i);};
  const elements=m.elements.map(([a,b,c])=>{
    const corners=[a,b,c,a+N,b+N,c+N];
    if(!quadratic)return corners;
    return [...corners,inPlane(a,b,0),inPlane(b,c,0),inPlane(c,a,0),inPlane(a,b,1),inPlane(b,c,1),inPlane(c,a,1),vert(a),vert(b),vert(c)];
  });
  for(let i=0;i<N;i++){
    for(const node of [i,i+N]){for(let d=0;d<2;d++)if(m.fixed[i*3+d])fix(node,d);if(strain)fix(node,2);}
    // Linear plane stress: hold the bottom face against rigid z motion; the layer thins freely upward.
    if(!strain&&!quadratic)fix(i,2);
    // Unit-thickness load F carried by the layer: t*F, split 1/2-1/2 (linear) or 1/6-2/3-1/6 (quadratic).
    for(let d=0;d<2;d++){
      const f=m.force[i*3+d];if(!f||m.fixed[i*3+d])continue;
      if(quadratic){loads.push([i,d,f*t/6],[i+N,d,f*t/6],[vert(i),d,f*t*2/3]);}
      else loads.push([i,d,f*t/2],[i+N,d,f*t/2]);
    }
  }
  const faceOwners=new Map();
  if(tp?.source==='thermo-boundaries'){
    m.elements.forEach(([a,b,c],idx)=>{
      [[a,b,3],[b,c,4],[c,a,5]].forEach(([u,v,faceNo])=>{
        const k=faceKey([u,v]),list=faceOwners.get(k);
        if(list)list.push({elem:idx+1,faceNo});else faceOwners.set(k,[{elem:idx+1,faceNo}]);
      });
    });
  }
  const thermalNodesForFace=([a,b])=>{
    const out=[a,b,a+N,b+N];
    if(quadratic){
      for(const top of [0,1]){const id=edgeMid.get(edgeKey(a,b,top));if(id!==undefined)out.push(id);}
      if(vertical.has(a))out.push(vertical.get(a));
      if(vertical.has(b))out.push(vertical.get(b));
    }
    return out;
  };
  return {nodes,nodeTemps,elements,fixed,loads,type:quadratic?'C3D15':'C3D6',thickness:t,faceOwners,thermalNodesForFace};
}

function deck(m,s){
  const spatial=m.dimension===3,quadratic=s.elementOrder==='quadratic';
  const tp=s.thermalPrestress?.enabled?s.thermalPrestress:null;
  for(const mat of m.materials)if(!(mat.rho>0))throw Error(`${mat.name}：动力学计算需要材料密度。`);
  const solid=solidMesh(m,s);
  const lines=['*HEADING',tp?'TENSORA thermal pre-stressed structural dynamics; SI units (T in degC)':'TENSORA structural dynamics; SI units','*NODE'];
  solid.nodes.forEach((p,i)=>lines.push(`${i+1},${fmt(p[0])},${fmt(p[1])},${fmt(p[2])}`));
  const byMaterial=m.materials.map(()=>[]);
  for(let e=0;e<m.elementMaterial.length;e++)byMaterial[m.elementMaterial[e]]?.push(e);
  m.materials.forEach((mat,k)=>{
    const ids=byMaterial[k];
    if(!ids.length)return;
    lines.push(`*ELEMENT,TYPE=${solid.type},ELSET=M${k+1}`);
    for(const e of ids){
      const row=[e+1,...solid.elements[e].map(n=>n+1)];
      // Data lines hold at most 16 entries; C3D15 continues on a second line.
      if(row.length<=16)lines.push(row.join(','));else lines.push(row.slice(0,16).join(',')+',',row.slice(16).join(','));
    }
  });
  if(tp)lines.push('*NSET,NSET=NALL,GENERATE',`1,${solid.nodes.length},1`);
  m.materials.forEach((mat,k)=>{
    lines.push(`*MATERIAL,NAME=M${k+1}`);
    const ov=tp?.materials?.[mat.id]||null;
    const tt=tp&&Array.isArray(ov?.tempTable)&&ov.tempTable.length>=2?[...ov.tempTable].sort((a,b)=>a.temp-b.temp):null;
    const eRows=tt?tt.filter(r=>(r.elasticModulus??r.E)!=null):[];
    if(eRows.length>=2){
      lines.push('*ELASTIC');
      for(const r of eRows)lines.push(`${fmt(r.elasticModulus??r.E)},${fmt(r.poissonRatio??r.nu??mat.nu)},${fmt(r.temp)}`);
    }else lines.push('*ELASTIC',`${fmt(mat.E)},${fmt(mat.nu)}`);
    lines.push('*DENSITY',fmt(mat.rho));
    if(tp){
      const alpha=ov?.thermalExpansion??mat.thermalExpansion;
      const aRows=tt?tt.filter(r=>(r.thermalExpansion??r.alpha)!=null):[];
      if(!(alpha!=null&&Number.isFinite(alpha))&&aRows.length<2){
        throw Error(`${mat.name}：热-振预应力联动需要线膨胀系数 α，请在材料库或热力材料库中填写。`);
      }
      lines.push(`*EXPANSION,ZERO=${fmt(tp.referenceTemp)}`);
      if(aRows.length>=2){for(const r of aRows)lines.push(`${fmt(r.thermalExpansion??r.alpha)},${fmt(r.temp)}`);}
      else lines.push(fmt(alpha));
      if(tp.source==='thermo-boundaries'){
        const kVal=ov?.thermalConductivity??mat.thermalConductivity;
        const kRows=tt?tt.filter(r=>(r.thermalConductivity??r.k)!=null):[];
        if(!(kVal>0)&&kRows.length<2)throw Error(`${mat.name}：复用热边界求温度场需要导热系数 k。`);
        lines.push('*CONDUCTIVITY');
        if(kRows.length>=2){for(const r of kRows)lines.push(`${fmt(r.thermalConductivity??r.k)},${fmt(r.temp)}`);}
        else lines.push(fmt(kVal));
        const cpVal=ov?.specificHeat??mat.specificHeat??460;
        const cpRows=tt?tt.filter(r=>(r.specificHeat??r.cp)!=null):[];
        lines.push('*SPECIFIC HEAT');
        if(cpRows.length>=2){for(const r of cpRows)lines.push(`${fmt(r.specificHeat??r.cp)},${fmt(r.temp)}`);}
        else lines.push(fmt(cpVal));
      }
    }
    // *DAMPING (ALPHA, BETA) is a global Rayleigh damping read under a material card (direct integration).
    if(k===0&&s.analysis==='transient'&&s.transientMethod==='direct'&&(s.rayleighAlpha>0||s.rayleighBeta>0))lines.push(`*DAMPING,ALPHA=${fmt(s.rayleighAlpha)},BETA=${fmt(s.rayleighBeta)}`);
  });
  m.materials.forEach((mat,k)=>{if(byMaterial[k].length)lines.push(`*SOLID SECTION,ELSET=M${k+1},MATERIAL=M${k+1}`);});
  if(tp){
    lines.push('*PHYSICAL CONSTANTS,ABSOLUTE ZERO=-273.15,STEFAN BOLTZMANN=5.670374419e-8');
    lines.push('*INITIAL CONDITIONS,TYPE=TEMPERATURE',`NALL,${fmt(tp.referenceTemp)}`);
  }
  const unique=new Set(solid.fixed.map(([n,d])=>`${n+1},${d+1},${d+1}`));
  if(unique.size){
    lines.push('*BOUNDARY');
    for(const constraint of unique)lines.push(constraint);
  }
  const loads=solid.loads.map(([n,d,f])=>[n+1,d+1,f]);
  const output='';
  const rigid=rigidModeCount(m);
  const stepShift=tp?1:0;
  const meta={elementType:solid.type,quadratic,solverNodes:solid.nodes.length,rigidModes:rigid,loadedDofs:loads.length,fixedDofs:unique.size,
    sectionThickness:spatial?null:solid.thickness,plane:spatial?null:s.planeMode===1?'strain':'stress',
    thermalPrestress:Boolean(tp),stepShift};

  // Step 1 (optional): Nonlinear thermal pre-stress equilibrium (*STEP, NLGEOM).
  // When followed by implicit *DYNAMIC,DIRECT, CalculiX requires ENER in Step 1.
  const step1ElOut=s.analysis==='transient'&&s.transientMethod==='direct'?'S,ENER':'S';
  if(tp){
    if(tp.source==='thermo-boundaries'){
      const bdrMap=new Map((m.boundaries||[]).map(b=>[b.id,b.faces]));
      const tempByNode=new Map(),filmEntries=[],fluxEntries=[],radEntries=[];
      for(const [id,bc] of Object.entries(tp.boundaries||{})){
        const faces=bdrMap.get(id);
        if(!faces||!faces.length)continue;
        if(bc.kind==='temperature'){
          for(const f of faces)for(const n of solid.thermalNodesForFace(f))tempByNode.set(n,Number(bc.temperature));
        }else if(bc.kind==='convection'||bc.kind==='heatFlux'||bc.kind==='radiation'){
          for(const f of faces){
            const owners=solid.faceOwners.get(faceKey(f));
            if(!owners||owners.length!==1)continue;
            const {elem,faceNo}=owners[0];
            if(bc.kind==='convection')filmEntries.push([elem,`F${faceNo}`,Number(bc.ambient),Number(bc.coefficient)]);
            else if(bc.kind==='heatFlux')fluxEntries.push([elem,`S${faceNo}`,Number(bc.flux)]);
            else if(bc.kind==='radiation')radEntries.push([elem,`R${faceNo}`,Number(bc.ambient),Number(bc.emissivity)]);
          }
        }
      }
      if(!tempByNode.size&&!filmEntries.length&&!radEntries.length){
        throw Error('复用热力耦合边界时，请先在热力耦合页设置至少一处固定温度、对流换热或表面辐射边界。');
      }
      lines.push('*STEP,NLGEOM,INC=100','*COUPLED TEMPERATURE-DISPLACEMENT,STEADY STATE','1,1');
      if(tempByNode.size){
        lines.push('*BOUNDARY');
        for(const [n,val] of tempByNode)lines.push(`${n+1},11,11,${fmt(val)}`);
      }
      if(filmEntries.length){lines.push('*FILM');for(const [e,f,amb,h] of filmEntries)lines.push(`${e},${f},${fmt(amb)},${fmt(h)}`);}
      if(fluxEntries.length||(tp.volumetricHeat&&tp.volumetricHeat!==0)){
        lines.push('*DFLUX');
        for(const [e,f,q] of fluxEntries)lines.push(`${e},${f},${fmt(q)}`);
        if(tp.volumetricHeat)for(let e=0;e<m.elements.length;e++)lines.push(`${e+1},BF,${fmt(tp.volumetricHeat)}`);
      }
      if(radEntries.length){lines.push('*RADIATE');for(const [e,f,amb,eps] of radEntries)lines.push(`${e},${f},${fmt(amb)},${fmt(eps)}`);}
      lines.push('*NODE FILE','NT,U','*EL FILE',step1ElOut,'*END STEP');
    }else{
      // Uniform target temperature or imported nodal temperatures from a Thermo run.
      lines.push('*STEP,NLGEOM,INC=100','*STATIC','1,1','*TEMPERATURE');
      solid.nodeTemps.forEach((tv,i)=>lines.push(`${i+1},${fmt(tv)}`));
      lines.push('*NODE FILE','NT,U','*EL FILE',step1ElOut,'*END STEP');
    }
  }

  const freqStepHeader=tp?'*STEP,PERTURBATION':'*STEP';
  if(s.analysis==='modal'){
    // Unrestrained models: two spare pairs absorb spurious negative eigenvalues.
    meta.requestedModes=s.modes+(rigid?rigid+2:0);
    lines.push(freqStepHeader,'*FREQUENCY,STORAGE=YES',String(meta.requestedModes),`*NODE FILE${output}`,'U',`*EL FILE${output}`,'S','*END STEP');
  }else if(s.analysis==='harmonic'){
    if(!loads.length)throw Error('谐响应分析需要模型中的载荷作为简谐力幅值，请在结构上施加载荷。');
    const modes=s.harmonicModes+rigid;
    meta.requestedModes=modes;
    lines.push(freqStepHeader,'*FREQUENCY,STORAGE=YES',String(modes),'*END STEP',
      freqStepHeader,'*STEADY STATE DYNAMICS',`${fmt(s.freqMin)},${fmt(s.freqMax)},${s.freqPoints},1`,
      '*MODAL DAMPING',`1,${modes},${fmt(s.dampingRatio)}`,'*CLOAD');
    for(const [n,d,f] of loads)lines.push(`${n},${d},${fmt(f)}`);
    lines.push(`*NODE FILE${output}`,'PU',`*EL FILE${output}`,'S','*END STEP');
  }else{
    if(!loads.length)throw Error('瞬态动力学需要模型中的载荷，请在结构上施加载荷（时程由载荷曲线给定）。');
    const steps=Math.ceil(Number((s.endTime/s.timeStep).toPrecision(14)));
    const every=Math.max(1,Math.ceil(steps/(s.frames-1)));
    const samples=DS.loadSamples(s.load,s.endTime);
    meta.steps=steps;meta.timeStep=s.transientMethod==='modal'?s.endTime/steps:s.timeStep;
    meta.outputEvery=every;meta.loadSamples=samples;
    lines.push('*AMPLITUDE,NAME=LOADHIST');
    for(let i=0;i<samples.length;i+=4)lines.push(samples.slice(i,i+4).map(([t,v])=>`${fmt(t)},${fmt(v)}`).join(','));
    if(s.transientMethod==='modal'){
      // Mode superposition: the eigenmodes are extracted once, then the modal equations are integrated.
      const modes=s.transientModes+rigid;
      meta.requestedModes=modes;
      lines.push(freqStepHeader,'*FREQUENCY,STORAGE=YES',String(modes),'*END STEP',
        `*STEP${tp?',PERTURBATION':''},INC=${steps+100}`,'*MODAL DYNAMIC',`${fmt(meta.timeStep)},${fmt(s.endTime)}`);
      if(s.rayleighAlpha>0||s.rayleighBeta>0)lines.push('*MODAL DAMPING,RAYLEIGH',`,,${fmt(s.rayleighAlpha)},${fmt(s.rayleighBeta)}`);
    }else lines.push(`*STEP${tp?',NLGEOM':''},INC=${steps+100}`,'*DYNAMIC,DIRECT',`${fmt(s.timeStep)},${fmt(s.endTime)}`);
    lines.push('*CLOAD,AMPLITUDE=LOADHIST');
    for(const [n,d,f] of loads)lines.push(`${n},${d},${fmt(f)}`);
    lines.push(`*NODE FILE${output},FREQUENCY=${every}`,'U,V',`*EL FILE${output},FREQUENCY=${every}`,'S','*END STEP');
  }
  return {input:lines.join('\n')+'\n',meta};
}

// ---------------------------------------------------------------- output
function number(text){
  const n=Number(text);
  if(Number.isFinite(n))return n;
  const s=String(text).trim();
  return s?Number(s.replace(/[dD]/,'E')):NaN;
}
// Streams an FRD file and calls onSet({key,value,blocks}) for every result set.
// Only the first `count` nodes (the corner nodes of the TENSORA mesh) are kept.
async function readFrdSets(file,count,onSet,signal,range={}){
  const stream=createReadStream(file,{encoding:'latin1',signal,...range});
  const lines=createInterface({input:stream,crlfDelay:Infinity});
  let current=null,block=null,step=null,modeNo=null;
  const flush=async()=>{if(current){const done=current;current=null;await onSet(done);}};
  try{
    for await(const line of lines){
      if(line.startsWith('    1PSTEP')){step=Number(line.trim().split(/\s+/)[3]);modeNo=null;}
      if(line.startsWith('    1PMODE'))modeNo=Number(line.trim().split(/\s+/)[1]);
      if(line.startsWith('  100C')){
        const key=line.slice(6,12).trim(),value=number(line.slice(12,24));
        if(!current||current.key!==key||(current.step!=null&&current.step!==step)){await flush();current={key,value,step,modeNo,blocks:{}};}
        block=null;continue;
      }
      if(!current)continue;
      if(line.startsWith(' -4')){
        const name=line.slice(3).trim().split(/\s+/)[0];
        block={name,width:0,values:null,seen:0};
        current.blocks[name]=block;continue;
      }
      if(block&&line.startsWith(' -1')){
        const id=Number(line.slice(3,13));
        if(!(id>=1&&id<=count))continue;
        const len=line.length;
        const width=Math.floor((len-12)/12);
        if(width<=0)continue;
        if(!block.values){block.width=width;block.values=new Float64Array(count*width).fill(NaN);}
        const cols=Math.min(width,block.width),base=(id-1)*block.width,out=block.values;
        for(let k=0,p=13;k<cols;k++,p+=12)out[base+k]=number(line.slice(p,p+12));
        block.seen++;
      }else if(block&&line.startsWith(' -3')){block.complete=true;block=null;}
    }
    await flush();
  }finally{stream.destroy();}
}

// Eigenvalue table, participation factors and effective modal mass from the .dat file.
function parseModalDat(text){
  const lines=text.split(/\r?\n/);
  const table=(title,width)=>{
    const at=lines.findIndex(line=>line.includes(title));
    if(at<0)return [];
    const rows=[];
    for(let i=at+1;i<lines.length;i++){
      const t=lines[i].trim();
      if(!t){if(rows.length)break;continue;}
      const parts=t.split(/\s+/);
      if(!/^\d+$/.test(parts[0])){if(rows.length)break;continue;}
      const row=parts.slice(0,width+1).map(number);
      if(row.length!==width+1||!row.every(Number.isFinite))break;
      rows.push(row);
    }
    return rows;
  };
  const eigen=table('E I G E N V A L U E   O U T P U T',4);
  const participation=table('P A R T I C I P A T I O N   F A C T O R S',6);
  const effective=table('E F F E C T I V E   M O D A L   M A S S',6);
  const totalAt=lines.findIndex(line=>line.includes('T O T A L   E F F E C T I V E   M A S S'));
  let total=null;
  if(totalAt>=0)for(let i=totalAt+1;i<lines.length;i++){const parts=lines[i].trim().split(/\s+/);if(parts.length>=6&&parts.every(p=>Number.isFinite(number(p)))){total=parts.slice(0,6).map(number);break;}}
  return {eigen,participation,effective,total};
}

// Eigenpairs in solver order. With an unrestrained structure the shift-invert Lanczos
// can return a large negative eigenvalue besides the near-zero rigid-body modes; such a
// pair is not a vibration mode and is marked `spurious` (dropped from the results).
function modeTable(dat,rigid,{thermalPrestress=false}={}){
  const pairs=dat.eigen.map(r=>({mode:r[0],eigenvalue:r[1],frequency:r[3]}));
  const maxEigen=pairs.reduce((max,f)=>Math.max(max,Math.abs(f.eigenvalue)),0);
  const maxFrequency=pairs.reduce((max,f)=>Math.max(max,Math.abs(f.frequency)),0);
  const threshold=Math.max(1e-3,1e-4*maxFrequency);
  // With thermal pre-stress on a restrained structure (rigid === 0), negative eigenvalues
  // signify genuine thermal buckling rather than unrestrained Lanczos shift artifacts.
  const buckledPair=f=>thermalPrestress&&rigid===0&&f.eigenvalue<0&&Math.abs(f.eigenvalue)>1e-6*Math.max(1,maxEigen);
  const spuriousPair=f=>!buckledPair(f)&&f.eigenvalue<0&&Math.abs(f.eigenvalue)>1e-6*maxEigen;
  const nearZero=pairs.filter(f=>!spuriousPair(f)&&!buckledPair(f)&&Math.abs(f.frequency)<threshold);
  nearZero.sort((a,b)=>Math.abs(a.eigenvalue)-Math.abs(b.eigenvalue));
  const rigidPairs=new Set(nearZero.slice(0,rigid));
  const partByMode=new Map(dat.participation.map(r=>[r[0],r]));
  const effByMode=new Map(dat.effective.map(r=>[r[0],r]));
  return pairs.map(f=>{
    const p=partByMode.get(f.mode),e=effByMode.get(f.mode);
    const buckled=buckledPair(f);
    const spurious=spuriousPair(f);
    const isRigid=rigidPairs.has(f);
    return {mode:f.mode,frequency:isRigid||spurious||buckled?0:f.frequency,period:!isRigid&&!spurious&&!buckled&&f.frequency>0?1/f.frequency:null,rigid:isRigid,spurious,buckled,
      participation:p?p.slice(1,4):null,effectiveMass:e?e.slice(1,4):null,rotationalMass:e?e.slice(4,7):null};
  });
}
// Keeps the rigid-body modes and the first `count` elastic modes (indices into the table).
function keptModes(table,count){
  const kept=[];let elastic=0;
  table.forEach((mode,i)=>{if(mode.spurious)return;if(mode.rigid)kept.push(i);else if(elastic<count){kept.push(i);elastic++;}});
  return kept;
}

// --------------------------------------------------------------- execution
function staTime(text,step=null){
  let latest=0;
  for(const line of text.split(/\r?\n/)){
    const p=line.trim().split(/\s+/);
    if(p.length!==7||!p.slice(0,4).every(v=>/^\d+$/.test(v)))continue;
    if(step!==null&&Number(p[0])!==step)continue;
    const t=number(p[5]);if(Number.isFinite(t)&&t>latest)latest=t;
  }
  return latest;
}
function runProcess(dir,env,{signal,timeoutMs,onPoll}){
  return new Promise((resolve,reject)=>{
    if(signal?.aborted)return reject(Error('计算已取消。'));
    const child=spawn(executable,['-i','job'],{cwd:dir,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
    let log='',stopped=null;
    const kill=()=>{
      if(!child.pid)return;
      if(process.env.SystemRoot){const k=spawn(path.join(process.env.SystemRoot,'System32','taskkill.exe'),['/F','/T','/PID',String(child.pid)],{windowsHide:true,stdio:'ignore'});k.on('error',()=>child.kill());}
      else child.kill();
    };
    const stop=(code,message)=>{if(!stopped){stopped={code,message};kill();}};
    const abort=()=>stop('cancelled','计算已取消。');
    signal?.addEventListener('abort',abort,{once:true});
    const timer=RunControl.setRunTimeout(()=>stop('timeout','计算超时。'),timeoutMs);
    const poll=onPoll?setInterval(onPoll,500):null;
    const append=b=>{log=(log+b.toString('latin1')).slice(-2_000_000);};
    child.stdout.on('data',append);child.stderr.on('data',append);
    const cleanup=()=>{timer.clear();clearInterval(poll);signal?.removeEventListener('abort',abort);};
    child.on('error',error=>{cleanup();reject(error);});
    child.on('close',code=>{cleanup();resolve({code,log,stopped});});
  });
}
function solverError(log,code){
  const line=log.match(/\*ERROR[^\r\n]*/i)?.[0];
  if(line)return 'CalculiX：'+line.replace(/^\*ERROR\s*/i,'').trim();
  if(/singular|zero pivot/i.test(log))return 'CalculiX：刚度矩阵奇异，请检查约束与材料。';
  return code?`CalculiX 计算失败（退出码 ${code}）。`:null;
}

// Runs one CalculiX dynamics job. `writeFrame(fields,value)` stores nodal Float32 fields.
async function run(m,s,{dir,signal,timeoutMs,progress,writeFrame}){
  const {input,meta}=deck(m,s);
  const threads=meshCpuThreads(s.threads,m.elements.length,1500);
  const count=String(threads);
  const env={...threadedEnvironment(threads),CCX_NPROC_STIFFNESS:count,CCX_NPROC_RESULTS:count,CCX_NPROC_EQUATION_SOLVER:count,PASTIX_NUM_THREADS:count};
  await fs.writeFile(path.join(dir,'job.inp'),input);
  progress('solving',0);
  let offset=0,pending='',lastTime=0,reading=false;
  const tp=s.thermalPrestress?.enabled?s.thermalPrestress:null;
  const stepShift=meta.stepShift||0;
  const targetStep=(s.transientMethod==='modal'?2:1)+stepShift;
  const onPoll=s.analysis==='transient'?async()=>{
    if(reading)return;reading=true;
    try{
      const handle=await fs.open(path.join(dir,'job.sta'),'r');
      try{
        const buffer=Buffer.alloc(65536);const {bytesRead}=await handle.read(buffer,0,buffer.length,offset);offset+=bytesRead;
        pending+=buffer.toString('latin1',0,bytesRead);
        const end=pending.lastIndexOf('\n');
        if(end>=0){const t=staTime(pending.slice(0,end),targetStep);pending=pending.slice(end+1);if(t>lastTime)lastTime=t;}
      }finally{await handle.close();}
      progress('solving',Math.min(1,lastTime/s.endTime),{time:lastTime});
    }catch{/* status file not written yet */}
    finally{reading=false;}
  }:()=>progress('solving',0);
  let {code,log,stopped}=await runProcess(dir,env,{signal,timeoutMs,onPoll});
  // Retry a native exception once on one thread. Windows heap corruption can also occur in a single-thread job.
  const ucode=code==null?0:(code>>>0);
  if(!stopped && ucode>=0xC0000000 && (threads>1 || ucode===0xC0000374)){
    meta.singleThreadRetry=`0x${ucode.toString(16).toUpperCase()}`;
    await fs.writeFile(path.join(dir,'solver-crash.log'),log);
    await Promise.all(['job.sta','job.frd','job.dat','job.eig','job.cvg'].map(name=>fs.rm(path.join(dir,name),{force:true}).catch(()=>{})));
    offset=0;pending='';lastTime=0;
    const single={...threadedEnvironment(1),CCX_NPROC_STIFFNESS:'1',CCX_NPROC_RESULTS:'1',CCX_NPROC_EQUATION_SOLVER:'1',PASTIX_NUM_THREADS:'1'};
    ({code,log,stopped}=await runProcess(dir,single,{signal,timeoutMs,onPoll}));
  }
  await fs.writeFile(path.join(dir,'solver.log'),log);

  const failure=stopped?.message||solverError(log,code);
  const N=m.coords.length,spatial=m.dimension===3;
  const frames=[];
  let modes=null,termination=stopped||(failure?{code:'solver-stop',message:failure}:null);
  const noOutput=()=>signal?.aborted?'已停止计算，尚无完整结果帧。':failure||'求解器尚未输出完整结果帧。';
  const hasPartialModes=()=>Boolean((termination||signal?.aborted)&&modes?.length);
  const complete=(block,width)=>block?.complete&&block.seen===N&&block.width>=width;
  // Once the solver exits, salvage complete sets from its closed output. A stop
  // during conversion returns the prefix already decoded, including its last frame.
  const solverStopped=Boolean(stopped);
  const finishPrefix=()=>!solverStopped&&signal?.aborted&&frames.length>(s.analysis==='transient'?1:0);
  const readSets=async consume=>{
    try{await readFrdSets(frd,N,async set=>{
      if(finishPrefix())throw Error('已停止整理结果。');
      await consume(set);
    });}catch(error){
      if(!frames.length&&!hasPartialModes())throw Error((failure||signal?.aborted)?noOutput():error.message);
      termination??={code:signal?.aborted?'cancelled':'frame-error',message:error.message};
    }
  };
  progress('processing',0);
  const frd=path.join(dir,'job.frd');
  // Thin plane-stress sections: report masses and mass-normalized shapes per unit thickness.
  const t=meta.sectionThickness||1;
  const perUnitThickness=list=>{for(const mode of list){
    if(mode.effectiveMass)mode.effectiveMass=mode.effectiveMass.map(v=>v/t);
    if(mode.rotationalMass)mode.rotationalMass=mode.rotationalMass.map(v=>v/t);
    if(mode.participation)mode.participation=mode.participation.map(v=>v/Math.sqrt(t));
  }return list;};
  let thermalSummary=null,prestressTimeOffset=tp?1:0,prestressInitialFields=null;
  const capturePrestress=set=>{
    if(!tp||set.step!==1)return;
    if(Number.isFinite(set.value)&&set.value>0)prestressTimeOffset=set.value;
    let tMin=Infinity,tMax=-Infinity,vmMax=0;
    const tb=set.blocks.NDTEMP?.values||set.blocks.TEMP?.values;
    if(tb&&tp.source==='thermo-boundaries'){
      for(let i=0;i<N;i++){const v=tb[i];if(Number.isFinite(v)){if(v<tMin)tMin=v;if(v>tMax)tMax=v;}}
    }else if(Array.isArray(tp.nodalTemperatures)&&tp.nodalTemperatures.length){
      for(const v of tp.nodalTemperatures)if(Number.isFinite(v)){if(v<tMin)tMin=v;if(v>tMax)tMax=v;}
    }else if(tb){
      for(let i=0;i<N;i++){const v=tb[i];if(Number.isFinite(v)){if(v<tMin)tMin=v;if(v>tMax)tMax=v;}}
    }
    const sb=set.blocks.STRESS?.values,sw=set.blocks.STRESS?.width||6;
    if(sb)for(let i=0;i<N;i++){
      const b=i*sw;
      const vm=vonMises(sb[b],sb[b+1],sb[b+2],sb[b+3],sb[b+4],sb[b+5]);
      if(Number.isFinite(vm)&&vm>vmMax)vmMax=vm;
    }
    if(s.analysis==='transient'&&s.transientMethod==='direct'&&complete(set.blocks.DISP,3)&&complete(set.blocks.STRESS,6)){
      prestressInitialFields=nodalFields(N,set.blocks.DISP,set.blocks.STRESS,null,1,true);
    }
    thermalSummary={enabled:true,source:tp.source,referenceTemp:tp.referenceTemp,
      tempMin:Number.isFinite(tMin)?tMin:(tp.source==='uniform'?tp.targetTemp:tp.referenceTemp),
      tempMax:Number.isFinite(tMax)?tMax:(tp.source==='uniform'?tp.targetTemp:tp.referenceTemp),
      prestressVmMax:vmMax,buckled:false};
  };
  const modalStep=1+stepShift,harmonicStep=2+stepShift;
  if(s.analysis==='modal'){
    const dat=parseModalDat(await fs.readFile(path.join(dir,'job.dat'),'latin1').catch(()=>''));
    const table=perUnitThickness(modeTable(dat,meta.rigidModes,{thermalPrestress:Boolean(tp)}));
    if(!table.length&&!stopped)throw Error(failure||'CalculiX 没有输出特征频率。');
    const kept=keptModes(table,s.modes);
    meta.spuriousModes=table.filter(mode=>mode.spurious).length;
    meta.totalEffectiveMass=dat.total?dat.total.slice(0,3).map(v=>v/t):null;
    modes=kept.map(i=>table[i]);
    const keptMap=new Map(kept.map((idx,pos)=>[idx,pos+1]));
    let k=0;
    await readSets(async set=>{
      if(tp&&set.step===1){capturePrestress(set);return;}
      const disp=set.blocks.DISP,stress=set.blocks.STRESS;
      if(set.step!==modalStep||!disp||!stress)return;
      const ordinal=k++,index=set.modeNo?set.modeNo-1:ordinal;
      if(!table.length&&Number.isFinite(set.value)&&complete(disp,3)&&complete(stress,6)){
        const frequency=Math.abs(set.value);
        modes.push({mode:index+1,frequency,rigid:frequency===0,period:frequency?1/frequency:null});
        keptMap.set(index,modes.length);
      }
      const modeNo=keptMap.get(index);
      if(modeNo===undefined)return;
      if(!complete(disp,3)||!complete(stress,6))throw Error('CalculiX 振型输出不完整。');
      const mode=table[index]||modes[modeNo-1];
      const fields=nodalFields(N,disp,stress,null,Math.sqrt(t));
      if(!fields.umag.every(Number.isFinite)||!fields.vm.every(Number.isFinite))throw Error('CalculiX 模态输出出现非有限数值。');
      await writeFrame(fields,mode.frequency,{mode:modeNo,rigid:mode.rigid});
      frames.push(index);progress('processing',frames.length/Math.max(1,kept.length));
    });
    if(!frames.length&&!hasPartialModes())throw Error(noOutput());
    if(frames.length<kept.length&&!termination&&!signal?.aborted)throw Error('CalculiX 振型输出不完整。');
    // Renumber the kept modes 1..n in frequency order (solver numbers stay in `solverMode`).
    modes.forEach((mode,i)=>{mode.solverMode=mode.mode;mode.mode=i+1;});
    // Optional cold-baseline comparison for thermal pre-stressed modal analysis.
    if(tp&&tp.compareCold&&!termination&&!signal?.aborted){
      try{
        const coldDir=path.join(dir,'cold');
        await fs.mkdir(coldDir,{recursive:true});
        const coldSettings={...s,thermalPrestress:{enabled:false}};
        const coldDeck=deck(m,coldSettings);
        await fs.writeFile(path.join(coldDir,'job.inp'),coldDeck.input);
        const coldRes=await runProcess(coldDir,env,{signal,timeoutMs:Math.min(timeoutMs,10*60*1000)});
        if(coldRes.code===0){
          const coldDat=parseModalDat(await fs.readFile(path.join(coldDir,'job.dat'),'latin1').catch(()=>''));
          const coldTable=perUnitThickness(modeTable(coldDat,coldDeck.meta.rigidModes));
          const coldKept=keptModes(coldTable,s.modes).map(i=>coldTable[i]);
          const coldElastic=coldKept.filter(x=>!x.rigid);
          let ei=0;
          for(const mode of modes){
            if(mode.rigid)continue;
            const ref=coldElastic[ei++];
            if(ref&&ref.frequency>0){
              mode.coldFrequency=ref.frequency;
              mode.frequencyShiftHz=mode.frequency-ref.frequency;
              mode.frequencyShiftPct=((mode.frequency-ref.frequency)/ref.frequency)*100;
            }
          }
          if(thermalSummary)thermalSummary.coldComparison=true;
        }
      }catch{/* cold baseline comparison is advisory; never fail the primary hot solve */}
    }
    if(thermalSummary)thermalSummary.buckled=modes.some(mode=>mode.buckled);
  }else if(s.analysis==='harmonic'){
    const dat=parseModalDat(await fs.readFile(path.join(dir,'job.dat'),'latin1').catch(()=>''));
    modes=perUnitThickness(modeTable(dat,meta.rigidModes,{thermalPrestress:Boolean(tp)})).filter(mode=>!mode.spurious);
    modes.forEach((mode,i)=>{mode.solverMode=mode.mode;mode.mode=i+1;});
    await readSets(async set=>{
      if(tp&&set.step===1){capturePrestress(set);return;}
      const pdisp=set.blocks.PDISP,stress=set.blocks.STRESS,stressI=set.blocks.STRESSI;
      if(set.step!==harmonicStep||!complete(pdisp,6)||!complete(stress,6)||!complete(stressI,6))return;
      const fields=harmonicFields(N,pdisp,stress,stressI);
      if(!fields.umag.every(Number.isFinite)||(fields.vm&&!fields.vm.every(Number.isFinite)))throw Error('CalculiX 谐响应输出出现非有限数值。');
      await writeFrame(fields,set.value,{});
      frames.push(set.value);progress('processing',Math.min(1,(set.value-s.freqMin)/(s.freqMax-s.freqMin)));
    });
    if(!frames.length&&!hasPartialModes())throw Error(noOutput());
    if(thermalSummary)thermalSummary.buckled=modes.some(mode=>mode.buckled);
  }else{
    if(s.transientMethod==='modal'){
      const dat=parseModalDat(await fs.readFile(path.join(dir,'job.dat'),'latin1').catch(()=>''));
      modes=perUnitThickness(modeTable(dat,meta.rigidModes,{thermalPrestress:Boolean(tp)})).filter(mode=>!mode.spurious);
      modes.forEach((mode,i)=>{mode.solverMode=mode.mode;mode.mode=i+1;});
      if(!modes.length)modes=null;
    }
    // Initial state at rest.
    const zero=nodalFields(N,null,null,null,1,true);

    await readSets(async set=>{
      if(tp&&set.step===1){capturePrestress(set);return;}
      const disp=set.blocks.DISP,velo=set.blocks.VELO,stress=set.blocks.STRESS;
      if(set.step!==targetStep||!complete(disp,3)||!complete(stress,6)||!complete(velo,3)||!Number.isFinite(set.value))return;
      // CalculiX reports cumulative total time in FRD; subtract Step 1 pre-stress duration (1.0 s).
      const time=tp?Number((set.value-prestressTimeOffset).toPrecision(10)):set.value;
      if(!(time>(frames.at(-1)??0)))return;
      const fields=nodalFields(N,disp,stress,velo);
      if(![fields.umag,fields.vm].every(a=>a.every(Number.isFinite)))throw Error(`t = ${time} s 的结果出现非有限数值，计算发散。`);
      if(!frames.length){await writeFrame(prestressInitialFields||zero,0,{});frames.push(0);}
      await writeFrame(fields,time,{});
      frames.push(time);progress('processing',Math.min(1,time/s.endTime));
    });
    if(frames.length<2&&!hasPartialModes())throw Error(noOutput());
    // ASCII FRD timestamps have six significant digits.
    const reached=frames.at(-1)>=s.endTime*(1-5e-6);
    if(failure||!reached)termination??={code:'solver-stop',message:(failure||'CalculiX 提前停止')+`，只保留到 t = ${(frames.at(-1)??0).toPrecision(4)} s 的结果。`};
  }
  if(signal?.aborted)termination={code:'cancelled',message:frames.length?'计算已停止，已保留 '+frames.length+' 个完整结果帧。':
    '计算已停止，已保留 '+modes.length+' 阶特征频率，尚无完整场结果。'};
  return {solver:tp?'CalculiX 2.22（热-振预应力耦合）':'CalculiX 2.22',cpuThreads:meta.singleThreadRetry?1:threads,modes,meta,termination,
    thermalPrestress:thermalSummary,spatialFields:spatial};
}

function nodalFields(N,disp,stress,velo,scale=1,withVelocity=Boolean(velo)){
  const ux=new Float32Array(N),uy=new Float32Array(N),uz=new Float32Array(N),umag=new Float32Array(N);
  const sxx=new Float32Array(N),syy=new Float32Array(N),szz=new Float32Array(N),sxy=new Float32Array(N),syz=new Float32Array(N),sxz=new Float32Array(N),vm=new Float32Array(N);
  const f={ux,uy,uz,umag,sxx,syy,szz,sxy,syz,sxz,vm};
  let vx,vy,vz,vmag;
  if(withVelocity){vx=new Float32Array(N);vy=new Float32Array(N);vz=new Float32Array(N);vmag=new Float32Array(N);f.vx=vx;f.vy=vy;f.vz=vz;f.vmag=vmag;}
  if(disp){
    const dv=disp.values,dw=disp.width;
    for(let i=0;i<N;i++){
      const b=i*dw,x=(dw>0?dv[b]:0)*scale,y=(dw>1?dv[b+1]:0)*scale,z=(dw>2?dv[b+2]:0)*scale;
      ux[i]=x;uy[i]=y;uz[i]=z;umag[i]=Math.hypot(x,y,z);
    }
  }
  if(stress){
    const sv=stress.values,sw=stress.width;
    for(let i=0;i<N;i++){
      const b=i*sw;
      const a=(sw>0?sv[b]:0)*scale,c=(sw>1?sv[b+1]:0)*scale,e=(sw>2?sv[b+2]:0)*scale;
      const xy=(sw>3?sv[b+3]:0)*scale,yz=(sw>4?sv[b+4]:0)*scale,xz=(sw>5?sv[b+5]:0)*scale;
      sxx[i]=a;syy[i]=c;szz[i]=e;sxy[i]=xy;syz[i]=yz;sxz[i]=xz;
      vm[i]=vonMises(a,c,e,xy,yz,xz);
    }
  }
  if(velo){
    const vv=velo.values,vw=velo.width;
    for(let i=0;i<N;i++){
      const b=i*vw,x=vw>0?vv[b]:0,y=vw>1?vv[b+1]:0,z=vw>2?vv[b+2]:0;
      vx[i]=x;vy[i]=y;vz[i]=z;vmag[i]=Math.hypot(x,y,z);
    }
  }
  return f;
}
// Steady-state fields: displacement amplitude and phase (PDISP), stress amplitude
// |S + i S_I| per component and the exact von Mises peak over one period.
function harmonicFields(N,pdisp,stress,stressI){
  const ux=new Float32Array(N),uy=new Float32Array(N),uz=new Float32Array(N),umag=new Float32Array(N);
  const phx=new Float32Array(N),phy=new Float32Array(N),phz=new Float32Array(N);
  const f={ux,uy,uz,umag,phx,phy,phz};
  const pv=pdisp.values,pw=pdisp.width;
  for(let i=0;i<N;i++){
    const b=i*pw,x=pw>0?pv[b]:0,y=pw>1?pv[b+1]:0,z=pw>2?pv[b+2]:0;
    ux[i]=x;uy[i]=y;uz[i]=z;umag[i]=Math.hypot(x,y,z);
    phx[i]=pw>3?pv[b+3]:0;phy[i]=pw>4?pv[b+4]:0;phz[i]=pw>5?pv[b+5]:0;
  }
  if(!stress)return f;
  const sxx=new Float32Array(N),syy=new Float32Array(N),szz=new Float32Array(N),sxy=new Float32Array(N),syz=new Float32Array(N),sxz=new Float32Array(N),vm=new Float32Array(N);
  Object.assign(f,{sxx,syy,szz,sxy,syz,sxz,vm});
  const keys=['sxx','syy','szz','sxy','syz','sxz'];
  for(const key of keys)f['ph'+key]=new Float32Array(N);
  const sv=stress.values,sw=stress.width,iv=stressI?.values,iw=stressI?.width||0;
  for(let i=0;i<N;i++){
    const sb=i*sw,ib=i*iw;
    const r0=sw>0?sv[sb]:0,r1=sw>1?sv[sb+1]:0,r2=sw>2?sv[sb+2]:0,r3=sw>3?sv[sb+3]:0,r4=sw>4?sv[sb+4]:0,r5=sw>5?sv[sb+5]:0;
    const i0=iv&&iw>0?iv[ib]:0,i1=iv&&iw>1?iv[ib+1]:0,i2=iv&&iw>2?iv[ib+2]:0,i3=iv&&iw>3?iv[ib+3]:0,i4=iv&&iw>4?iv[ib+4]:0,i5=iv&&iw>5?iv[ib+5]:0;
    for(let axis=0;axis<6;axis++)f['ph'+keys[axis]][i]=Math.atan2(iv?.[ib+axis]||0,sv[sb+axis])*180/Math.PI;
    sxx[i]=Math.hypot(r0,i0);syy[i]=Math.hypot(r1,i1);szz[i]=Math.hypot(r2,i2);
    sxy[i]=Math.hypot(r3,i3);syz[i]=Math.hypot(r4,i4);sxz[i]=Math.hypot(r5,i5);
    // Squared von Mises stress of re*cos(t) - im*sin(t) is a quadratic
    // form on the unit circle. Its peak is the larger of its two eigenvalues.
    const a0=r0-r1,a1=r1-r2,a2=r2-r0,b0=i0-i1,b1=i1-i2,b2=i2-i0;
    const rr=0.5*(a0*a0+a1*a1+a2*a2)+3*(r3*r3+r4*r4+r5*r5);
    const ii=0.5*(b0*b0+b1*b1+b2*b2)+3*(i3*i3+i4*i4+i5*i5);
    const ri=0.5*(a0*b0+a1*b1+a2*b2)+3*(r3*i3+r4*i4+r5*i5);
    vm[i]=Math.sqrt((rr+ii+Math.hypot(rr-ii,2*ri))/2);
  }
  return f;
}

module.exports={deck,run,readFrdSets,parseModalDat,modeTable,rigidModeCount,harmonicFields,executable};
