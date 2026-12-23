'use strict';
const RunControl=require('./run-control');
// CalculiX 2.22 adapter for the thermo-mechanical coupling workspace:
//   * Steady-state & transient coupled (*COUPLED TEMPERATURE-DISPLACEMENT)
//   * Steady-state & transient uncoupled (*UNCOUPLED TEMPERATURE-DISPLACEMENT)
//   * Pure heat transfer (*HEAT TRANSFER)
// Supports fixed temperature (*BOUNDARY DOF 11), convection (*FILM), surface
// heat flux (*DFLUX), radiation (*RADIATE), volumetric heat (*DFLUX, BF),
// linear elasticity & J2 plasticity (*PLASTIC + *INELASTIC HEAT FRACTION),
// small & finite deformation (NLGEOM), 2D C3D6/C3D15 wedges & 3D C3D4/C3D10 tets.
// TENSORA only builds the input deck, launches third_party/calculix/bin/ccx.exe
// and parses its .frd / .sta output.
const fs=require('node:fs/promises');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {createReadStream}=require('node:fs');
const {createInterface}=require('node:readline');
const TS=require('./thermo-settings');
const {elementHeatSource}=require('./thermo-model');
const {meshCpuThreads,threadedEnvironment}=require('./cpu-threads');

const executable=path.join(__dirname,'third_party','calculix','bin','ccx.exe');
// Quadratic edge order of C3D10 (nodes 5..10) in CalculiX.
const EDGES3=[[0,1],[1,2],[2,0],[0,3],[1,3],[2,3]];
const faceKey=nodes=>[...nodes].sort((a,b)=>a-b).join(',');

function fmt(v){
  if(!Number.isFinite(v))throw Error('CalculiX 卡片数值无效。');
  if(v===0)return '0';
  const text=String(Number(v.toPrecision(12)));
  return text.length<=20?text:v.toExponential(10);
}
const vonMises=(a,b,c,xy,yz,xz)=>Math.sqrt(Math.max(0,((a-b)**2+(b-c)**2+(c-a)**2)/2+3*(xy*xy+yz*yz+xz*xz)));
const eqStrain=(a,b,c,xy,yz,xz)=>Math.sqrt(Math.max(0,2/9*((a-b)**2+(b-c)**2+(c-a)**2)+4/3*(xy*xy+yz*yz+xz*xz)));

function layerThickness(m){
  let min=Infinity;
  for(const e of m.elements)for(let a=0;a<3;a++){
    const p=m.coords[e[a]],q=m.coords[e[(a+1)%3]];
    min=Math.min(min,Math.hypot(p[0]-q[0],p[1]-q[1]));
  }
  return Number((0.5*min).toPrecision(3));
}

// Solid mesh written to CalculiX: nodes, connectivity, mechanical restraints, loads,
// and helpers to map 2D boundary edges or 3D boundary faces onto CalculiX element
// faces and thermal Dirichlet node sets (including mid-side and extruded nodes).
function solidMesh(m,s){
  const quadratic=s.elementOrder==='quadratic',N=m.coords.length;
  const coupled=s.analysis!=='thermal';
  const nodes=m.coords.map(p=>[...p]);
  const fixed=[],loads=[];
  const fix=(node,d)=>fixed.push([node,d]);

  if(m.dimension===3){
    const midOf=new Map();
    const midKey=(i,j)=>{const a=i<j?i:j,b=i<j?j:i;return a*N+b;};
    const mid=(i,j)=>{
      const key=midKey(i,j);
      let id=midOf.get(key);
      if(id===undefined){
        const pa=nodes[i],pb=nodes[j];
        id=nodes.length;
        nodes.push([(pa[0]+pb[0])/2,(pa[1]+pb[1])/2,(pa[2]+pb[2])/2]);
        midOf.set(key,id);
        if(coupled)for(let d=0;d<3;d++)if(m.fixed[i*3+d]&&m.fixed[j*3+d])fix(id,d);
      }
      return id;
    };
    const elements=m.elements.map(e=>quadratic?[...e,...EDGES3.map(([a,b])=>mid(e[a],e[b]))]:[...e]);
    if(coupled){
      for(let i=0;i<N;i++)for(let d=0;d<3;d++){
        if(m.fixed[i*3+d])fix(i,d);
        else if(m.force[i*3+d])loads.push([i,d,m.force[i*3+d]]);
      }
    }
    // Map each exterior triangle face key -> {elem (1-based), faceNo (1..4)}
    // CalculiX C3D4/C3D10 face numbers: F1={0,1,2}, F2={0,1,3}, F3={1,2,3}, F4={0,2,3}
    const faceOwners=new Map();
    m.elements.forEach((e,idx)=>{
      const faces=[[e[0],e[1],e[2]],[e[0],e[1],e[3]],[e[1],e[2],e[3]],[e[0],e[2],e[3]]];
      faces.forEach((f,fi)=>{
        const k=faceKey(f);
        const list=faceOwners.get(k);
        if(list)list.push({elem:idx+1,faceNo:fi+1});
        else faceOwners.set(k,[{elem:idx+1,faceNo:fi+1}]);
      });
    });
    const thermalNodesForFace=([a,b,c])=>{
      const out=[a,b,c];
      if(quadratic){
        for(const [u,v] of [[a,b],[b,c],[c,a]]){
          const id=midOf.get(midKey(u,v));
          if(id!==undefined)out.push(id);
        }
      }
      return out;
    };
    return {nodes,elements,fixed,loads,type:quadratic?'C3D10':'C3D4',thickness:null,faceOwners,thermalNodesForFace};
  }

  // 2D model extruded to one layer of C3D6 / C3D15 wedges of thickness t.
  const t=layerThickness(m),strain=s.planeMode===1;
  for(let i=0;i<N;i++)nodes.push([m.coords[i][0],m.coords[i][1],t]);
  const edgeMid=new Map(),vertical=new Map();
  const edgeKey=(i,j,top)=>{const a=i<j?i:j,b=i<j?j:i;return (a*N+b)*2+top;};
  const add=(p,fixXY)=>{
    nodes.push(p);
    const id=nodes.length-1;
    if(coupled){
      fixXY.forEach((on,d)=>{if(on)fix(id,d);});
      if(strain)fix(id,2);
    }
    return id;
  };
  const inPlane=(i,j,top)=>{
    const key=edgeKey(i,j,top);
    let id=edgeMid.get(key);
    if(id===undefined){
      const pa=m.coords[i],pb=m.coords[j];
      id=add([(pa[0]+pb[0])/2,(pa[1]+pb[1])/2,top?t:0],[0,1].map(d=>m.fixed[i*3+d]&&m.fixed[j*3+d]));
      edgeMid.set(key,id);
    }
    return id;
  };
  const vert=i=>{
    if(!vertical.has(i)){
      const id=add([m.coords[i][0],m.coords[i][1],t/2],[0,1].map(d=>m.fixed[i*3+d]));
      if(coupled&&!strain)fix(id,2);
      vertical.set(i,id);
    }
    return vertical.get(i);
  };
  const elements=m.elements.map(([a,b,c])=>{
    const corners=[a,b,c,a+N,b+N,c+N];
    if(!quadratic)return corners;
    return [...corners,inPlane(a,b,0),inPlane(b,c,0),inPlane(c,a,0),inPlane(a,b,1),inPlane(b,c,1),inPlane(c,a,1),vert(a),vert(b),vert(c)];
  });
  if(coupled){
    for(let i=0;i<N;i++){
      for(const node of [i,i+N]){
        for(let d=0;d<2;d++)if(m.fixed[i*3+d])fix(node,d);
        if(strain)fix(node,2);
      }
      if(!strain&&!quadratic)fix(i,2);
      for(let d=0;d<2;d++){
        const f=m.force[i*3+d];if(!f||m.fixed[i*3+d])continue;
        if(quadratic){loads.push([i,d,f*t/6],[i+N,d,f*t/6],[vert(i),d,f*t*2/3]);}
        else loads.push([i,d,f*t/2],[i+N,d,f*t/2]);
      }
    }
  }
  // CalculiX C3D6/C3D15 side faces: F3={0,1,4,3}, F4={1,2,5,4}, F5={2,0,3,5}
  const faceOwners=new Map();
  m.elements.forEach(([a,b,c],idx)=>{
    [[a,b,3],[b,c,4],[c,a,5]].forEach(([u,v,faceNo])=>{
      const k=faceKey([u,v]);
      const list=faceOwners.get(k);
      if(list)list.push({elem:idx+1,faceNo});
      else faceOwners.set(k,[{elem:idx+1,faceNo}]);
    });
  });
  const thermalNodesForFace=([a,b])=>{
    const out=[a,b,a+N,b+N];
    if(quadratic){
      for(const top of [0,1]){
        const id=edgeMid.get(edgeKey(a,b,top));
        if(id!==undefined)out.push(id);
      }
      if(vertical.has(a))out.push(vertical.get(a));
      if(vertical.has(b))out.push(vertical.get(b));
    }
    return out;
  };
  return {nodes,elements,fixed,loads,type:quadratic?'C3D15':'C3D6',thickness:t,faceOwners,thermalNodesForFace};
}

function deck(m,s){
  const spatial=m.dimension===3,quadratic=s.elementOrder==='quadratic';
  const coupled=s.analysis!=='thermal',transient=TS.isTransient(s);
  const solid=solidMesh(m,s);
  const lines=['*HEADING','TENSORA thermo-mechanical analysis; SI units (T in degC)','*NODE'];
  solid.nodes.forEach((p,i)=>lines.push(`${i+1},${fmt(p[0])},${fmt(p[1])},${fmt(p[2])}`));

  const byMaterial=m.materials.map(()=>[]);
  for(let e=0;e<m.elementMaterial.length;e++)byMaterial[m.elementMaterial[e]]?.push(e);
  m.materials.forEach((mat,k)=>{
    const ids=byMaterial[k];
    if(!ids.length)return;
    lines.push(`*ELEMENT,TYPE=${solid.type},ELSET=M${k+1}`);
    for(const e of ids){
      const row=[e+1,...solid.elements[e].map(n=>n+1)];
      if(row.length<=16)lines.push(row.join(','));
      else lines.push(row.slice(0,16).join(',')+',',row.slice(16).join(','));
    }
  });
  lines.push(`*NSET,NSET=NALL,GENERATE`,`1,${solid.nodes.length},1`);

  let hasPlastic=false,hasTempTable=false;
  m.materials.forEach((mat,k)=>{
    lines.push(`*MATERIAL,NAME=M${k+1}`);
    const tt=Array.isArray(mat.tempTable)&&mat.tempTable.length>=2?mat.tempTable:null;
    const kRows=tt?tt.filter(r=>r.k!=null):[];
    if(kRows.length>=2){
      hasTempTable=true;
      lines.push('*CONDUCTIVITY');
      for(const row of kRows)lines.push(`${fmt(row.k)},${fmt(row.temp)}`);
    }else{
      lines.push('*CONDUCTIVITY',fmt(mat.k));
    }
    if(transient){
      lines.push('*DENSITY',fmt(mat.rho));
      const cpRows=tt?tt.filter(r=>r.cp!=null):[];
      if(cpRows.length>=2){
        hasTempTable=true;
        lines.push('*SPECIFIC HEAT');
        for(const row of cpRows)lines.push(`${fmt(row.cp)},${fmt(row.temp)}`);
      }else{
        lines.push('*SPECIFIC HEAT',fmt(mat.cp));
      }
    }
    if(coupled){
      const eRows=tt?tt.filter(r=>r.hasElastic):[];
      if(eRows.length>=2){
        hasTempTable=true;
        lines.push('*ELASTIC');
        for(const row of eRows)lines.push(`${fmt(row.E)},${fmt(row.nu)},${fmt(row.temp)}`);
      }else{
        lines.push('*ELASTIC',`${fmt(mat.E)},${fmt(mat.nu)}`);
      }
      const aRows=tt?tt.filter(r=>r.alpha!=null):[];
      lines.push(`*EXPANSION,ZERO=${fmt(s.referenceTemp)}`);
      if(aRows.length>=2){
        hasTempTable=true;
        for(const row of aRows)lines.push(`${fmt(row.alpha)},${fmt(row.temp)}`);
      }else{
        lines.push(fmt(mat.alpha));
      }
      if(mat.model==='plastic'){
        hasPlastic=true;
        lines.push('*PLASTIC');
        const pRows=tt?tt.filter(r=>r.hasPlastic):[];
        if(pRows.length>=2){
          hasTempTable=true;
          const anyHardening=pRows.some(r=>r.tangentModulus>0);
          for(const row of pRows){
            const H=row.tangentModulus>0?(row.E*row.tangentModulus)/(row.E-row.tangentModulus):0;
            lines.push(`${fmt(row.yieldStress)},0,${fmt(row.temp)}`);
            if(anyHardening)lines.push(`${fmt(row.yieldStress+H)},1,${fmt(row.temp)}`);
          }
        }else{
          // Convert tangent modulus Et to isotropic plastic hardening modulus H = E*Et/(E-Et).
          const H=mat.tangentModulus>0?(mat.E*mat.tangentModulus)/(mat.E-mat.tangentModulus):0;
          lines.push(`${fmt(mat.yieldStress)},0`);
          if(H>0)lines.push(`${fmt(mat.yieldStress+H)},1`);
        }
        if(transient&&s.coupling==='coupled'&&mat.inelasticHeatFraction>0){
          lines.push('*INELASTIC HEAT FRACTION',fmt(mat.inelasticHeatFraction));
        }
      }
    }
  });
  m.materials.forEach((mat,k)=>{
    if(byMaterial[k].length)lines.push(`*SOLID SECTION,ELSET=M${k+1},MATERIAL=M${k+1}`);
  });
  lines.push('*PHYSICAL CONSTANTS,ABSOLUTE ZERO=-273.15,STEFAN BOLTZMANN=5.670374419e-8');
  lines.push('*INITIAL CONDITIONS,TYPE=TEMPERATURE',`NALL,${fmt(s.initialTemp)}`);

  const bdrMap=new Map((m.boundaries||[]).map(b=>[b.id,b.faces]));
  const dispAxisMap={ux:0,uy:1,uz:2};
  const zeroDispBcs=new Set();
  const stepDispMap=new Map(); // "node,dof" -> [node,dof,val]
  const loadedDofs=[new Set(),new Set(),new Set()]; // 1-based solver node IDs per axis (includes mid-side nodes!)
  const fixedDofs=[new Set(),new Set(),new Set()];  // 1-based solver node IDs per axis
  if(coupled){
    // Resolve all prescribed displacements per (node, dof) first so shared corner
    // nodes between adjacent boundaries never emit conflicting *BOUNDARY cards.
    const resolvedDisp=new Map(); // "node,dof" -> [node,dof,val]
    for(const [id,disp] of Object.entries(s.displacements||{})){
      const faces=bdrMap.get(id);
      if(!faces||!faces.length)continue;
      for(const f of faces){
        for(const n of solid.thermalNodesForFace(f)){
          for(const [key,dof] of Object.entries(dispAxisMap)){
            if(disp[key]===undefined||disp[key]===null)continue;
            if(!spatial&&dof===2)continue;
            resolvedDisp.set(`${n},${dof}`,[n,dof,Number(disp[key])]);
          }
        }
      }
    }
    for(const [key,[n,dof,val]] of resolvedDisp){
      if(val===0){
        zeroDispBcs.add(`${n+1},${dof+1},${dof+1}`);
        fixedDofs[dof].add(n+1);
      }else{
        stepDispMap.set(key,[n,dof,val]);
        loadedDofs[dof].add(n+1);
      }
    }
    const unique=new Set(zeroDispBcs);
    for(const [n,d] of solid.fixed){
      if(stepDispMap.has(`${n},${d}`))continue;
      unique.add(`${n+1},${d+1},${d+1}`);
      fixedDofs[d].add(n+1);
    }
    if(unique.size){
      lines.push('*BOUNDARY');
      for(const c of unique)lines.push(c);
    }
  }
  const stepDispEntries=[...stepDispMap.values()];

  // Classify thermal boundary conditions (including spatially varying Gaussian temperature fields).
  const tempByNode=new Map(); // nodeIndex -> temperature
  const filmEntries=[],fluxEntries=[],radEntries=[];
  let activeThermalBCs=0;
  if(s.fieldTemp&&s.fieldTemp.kind==='gaussian'){
    activeThermalBCs++;
    for(let n=0;n<solid.nodes.length;n++){
      const p=solid.nodes[n];
      tempByNode.set(n,TS.evalGaussianTemp(s.fieldTemp,p[0],p[1],p[2]));
    }
  }
  for(const [id,bc] of Object.entries(s.boundaries||{})){
    const faces=bdrMap.get(id);
    if(!faces||!faces.length)continue;
    if(bc.kind==='temperature'){
      activeThermalBCs++;
      for(const f of faces)for(const n of solid.thermalNodesForFace(f))tempByNode.set(n,bc.temperature);
    }else if(bc.kind==='gaussianTemp'){
      activeThermalBCs++;
      for(const f of faces){
        for(const n of solid.thermalNodesForFace(f)){
          const p=solid.nodes[n];
          tempByNode.set(n,TS.evalGaussianTemp(bc,p[0],p[1],p[2]));
        }
      }
    }else if(bc.kind==='convection'||bc.kind==='heatFlux'||bc.kind==='radiation'){
      let matched=0;
      for(const f of faces){
        const owners=solid.faceOwners.get(faceKey(f));
        if(!owners||owners.length!==1)continue; // surface fluxes only on exterior faces
        const {elem,faceNo}=owners[0];
        matched++;
        if(bc.kind==='convection')filmEntries.push([elem,`F${faceNo}`,bc.ambient,bc.coefficient]);
        else if(bc.kind==='heatFlux')fluxEntries.push([elem,`S${faceNo}`,bc.flux]);
        else if(bc.kind==='radiation')radEntries.push([elem,`R${faceNo}`,bc.ambient,bc.emissivity]);
      }
      if(matched)activeThermalBCs++;
    }
  }

  // Volumetric internal heat generation per element.
  const bodyFluxEntries=[];
  for(let e=0;e<m.elements.length;e++){
    const q=elementHeatSource(m,s,e);
    if(q!==0)bodyFluxEntries.push([e+1,q]);
  }

  const hasTempAnchor=tempByNode.size>0||filmEntries.length>0||radEntries.length>0;
  if(!transient&&!hasTempAnchor&&!(coupled&&(stepDispEntries.length||solid.loads.length))){
    throw Error('稳态传热至少需要设置一处固定温度、局部高斯温度场、对流换热或表面辐射边界，否则温度场不唯一。');
  }
  // If coupled isothermal mechanical run has no thermal boundary at all, pin all nodes to initialTemp.
  if(!transient&&coupled&&!hasTempAnchor){
    for(let n=0;n<solid.nodes.length;n++)tempByNode.set(n,s.initialTemp);
  }

  // Time amplitude for transient thermal loading.
  let loadSamples=null,useAmplitude=false;
  const tempAmpNames=new Map();
  if(transient){
    loadSamples=TS.loadSamples(s.load,s.endTime);
    useAmplitude=!(s.load.shape==='step'&&s.load.factor===1);
    if(useAmplitude){
      lines.push('*AMPLITUDE,NAME=THAMP');
      for(let i=0;i<loadSamples.length;i+=4){
        lines.push(loadSamples.slice(i,i+4).map(([t,v])=>`${fmt(t)},${fmt(v)}`).join(','));
      }
      // Dedicated temperature amplitudes: T(t) = T_init + g(t) * (T_target - T_init).
      // Quantize spatially varying fields (e.g. transient Gaussian) to <= 128 levels
      // so large meshes never emit thousands of *AMPLITUDE cards.
      const MAX_TEMP_AMPS=128;
      let uniqueTemps=[...new Set(tempByNode.values())];
      if(uniqueTemps.length>MAX_TEMP_AMPS){
        let tLo=Infinity,tHi=-Infinity;
        for(const v of uniqueTemps){if(v<tLo)tLo=v;if(v>tHi)tHi=v;}
        const span=Math.max(tHi-tLo,1e-12);
        const quant=v=>tLo+Math.round(((v-tLo)/span)*(MAX_TEMP_AMPS-1))*span/(MAX_TEMP_AMPS-1);
        for(const [n,val] of tempByNode)tempByNode.set(n,quant(val));
        uniqueTemps=[...new Set(tempByNode.values())];
      }
      uniqueTemps.forEach((target,idx)=>{
        const name=`THAMPT${idx+1}`;
        tempAmpNames.set(target,name);
        lines.push(`*AMPLITUDE,NAME=${name}`);
        const pts=loadSamples.map(([t,g])=>[t,s.initialTemp+g*(target-s.initialTemp)]);
        for(let i=0;i<pts.length;i+=4){
          lines.push(pts.slice(i,i+4).map(([t,v])=>`${fmt(t)},${fmt(v)}`).join(','));
        }
      });
    }
    if(!s.directStepping){
      // Exact output timestamps via *TIME POINTS for adaptive stepping.
      const nOut=Math.max(1,s.frames-1);
      const dtOut=s.endTime/nOut;
      lines.push('*TIME POINTS,NAME=TFRAME');
      const tp=Array.from({length:nOut},(_,i)=>i===nOut-1?s.endTime:(i+1)*dtOut);
      for(let i=0;i<tp.length;i+=8)lines.push(tp.slice(i,i+8).map(fmt).join(','));
    }
  }

  // Helper to emit thermal BCs inside a step.
  const pushThermalBCs=()=>{
    if(tempByNode.size){
      if(useAmplitude){
        const byTarget=new Map();
        for(const [n,val] of tempByNode){
          const list=byTarget.get(val)||[];
          list.push(n);
          byTarget.set(val,list);
        }
        for(const [val,nodeList] of byTarget){
          lines.push(`*BOUNDARY,AMPLITUDE=${tempAmpNames.get(val)}`);
          for(const n of nodeList)lines.push(`${n+1},11,11,1`);
        }
      }else{
        lines.push('*BOUNDARY');
        for(const [n,val] of tempByNode)lines.push(`${n+1},11,11,${fmt(val)}`);
      }
    }
    if(filmEntries.length){
      lines.push('*FILM');
      for(const [e,face,amb,h] of filmEntries)lines.push(`${e},${face},${fmt(amb)},${fmt(h)}`);
    }
    if(radEntries.length){
      lines.push('*RADIATE');
      for(const [e,face,amb,eps] of radEntries)lines.push(`${e},${face},${fmt(amb)},${fmt(eps)}`);
    }
    if(fluxEntries.length||bodyFluxEntries.length){
      lines.push(useAmplitude?'*DFLUX,AMPLITUDE=THAMP':'*DFLUX');
      for(const [e,face,q] of fluxEntries)lines.push(`${e},${face},${fmt(q)}`);
      for(const [e,q] of bodyFluxEntries)lines.push(`${e},BF,${fmt(q)}`);
    }
  };
  const pushMechLoads=()=>{
    if(stepDispEntries.length){
      lines.push('*BOUNDARY');
      for(const [n,d,val] of stepDispEntries)lines.push(`${n+1},${d+1},${d+1},${fmt(val)}`);
    }
    if(solid.loads.length){
      lines.push('*CLOAD');
      for(const [n,d,f] of solid.loads)lines.push(`${n+1},${d+1},${fmt(f)}`);
    }
  };

  // Step definition.
  const nonlinear=hasPlastic||hasTempTable||s.finiteStrain||radEntries.length>0;
  const steadyMulti=!transient&&coupled&&s.steadyFrames>1;
  const twoStep=!transient&&coupled&&s.steadySequence==='thermal-first'&&(stepDispEntries.length>0||solid.loads.length>0);
  const estSteps=transient?Math.ceil(Number((s.endTime/s.timeStep).toPrecision(14))):1;
  const outputEvery=transient?Math.max(1,Math.ceil(estSteps/Math.max(1,s.frames-1))):1;
  const maxInc=transient?Math.max(estSteps*4+200,500):(steadyMulti?Math.max(s.steadyFrames*8+100,300):(nonlinear?200:50));
  const nlgeom=coupled&&s.finiteStrain?',NLGEOM':'';
  const nodeVars=coupled?'U,NT,RF':'NT';
  const elVars=coupled?(hasPlastic?'S,E,ME,PEEQ,HFL':'S,E,ME,HFL'):'HFL';
  const kw=s.coupling==='uncoupled'?'*UNCOUPLED TEMPERATURE-DISPLACEMENT':'*COUPLED TEMPERATURE-DISPLACEMENT';

  if(twoStep){
    // Step 1: establish steady temperature field & pure self-equilibrating thermal stress before mechanical loading.
    lines.push(`*STEP,INC=${nonlinear?200:50}${nlgeom}`,`${kw},STEADY STATE`,nonlinear?'0.2,1,1e-5,1':'1,1');
    pushThermalBCs();
    lines.push('*NODE FILE',nodeVars,'*EL FILE',elVars,'*END STEP');
    // Step 2: quasi-static mechanical loading (prescribed displacements / loads) at the established temperature field.
    const dtStep=steadyMulti?(1/s.steadyFrames):(nonlinear?0.1:1);
    lines.push(`*STEP,INC=${maxInc}${nlgeom}`,`${kw},STEADY STATE`,
      steadyMulti?`${fmt(dtStep)},1,1e-5,${fmt(dtStep)}`:(nonlinear?'0.1,1,1e-5,1':'1,1'));
    pushMechLoads();
    lines.push('*NODE FILE',nodeVars,'*EL FILE',elVars,'*END STEP');
  }else{
    lines.push(`*STEP,INC=${maxInc}${nlgeom}`);
    if(s.analysis==='thermal'){
      if(transient){
        lines.push(`*HEAT TRANSFER${s.directStepping?',DIRECT':''}`);
        lines.push(s.directStepping?`${fmt(s.timeStep)},${fmt(s.endTime)}`:`${fmt(s.timeStep)},${fmt(s.endTime)},${fmt(s.timeStep*1e-5)},${fmt(Math.max(s.timeStep,s.endTime/Math.max(1,s.frames-1)))}`);
      }else{
        lines.push('*HEAT TRANSFER,STEADY STATE','1,1');
      }
    }else{
      if(transient){
        lines.push(`${kw}${s.directStepping?',DIRECT':''}`);
        lines.push(s.directStepping?`${fmt(s.timeStep)},${fmt(s.endTime)}`:`${fmt(s.timeStep)},${fmt(s.endTime)},${fmt(s.timeStep*1e-5)},${fmt(Math.max(s.timeStep,s.endTime/Math.max(1,s.frames-1)))}`);
      }else{
        lines.push(`${kw},STEADY STATE`);
        if(steadyMulti){
          const dtStep=1/s.steadyFrames;
          lines.push(`${fmt(dtStep)},1,1e-5,${fmt(dtStep)}`);
        }else{
          lines.push(nonlinear?'0.2,1,1e-5,1':'1,1');
        }
      }
    }
    pushThermalBCs();
    if(coupled)pushMechLoads();
    const tpAttr=transient?(s.directStepping?`,FREQUENCY=${outputEvery}`:',TIME POINTS=TFRAME'):'';
    lines.push(`*NODE FILE${tpAttr}`,nodeVars,`*EL FILE${tpAttr}`,elVars,'*END STEP');
  }

  const meta={
    elementType:solid.type,quadratic,solverNodes:solid.nodes.length,
    sectionThickness:spatial?null:solid.thickness,
    plane:spatial?null:s.planeMode===1?'strain':'stress',
    coupling:coupled?s.coupling:'thermal',
    transient,hasPlastic,hasTempTable,steadyMulti,twoStep,finiteStrain:Boolean(nlgeom),
    fixedTempNodes:tempByNode.size,filmFaces:filmEntries.length,fluxFaces:fluxEntries.length,
    radiationFaces:radEntries.length,bodyHeatElements:bodyFluxEntries.length,
    prescribedDispDofs:stepDispEntries.length,
    loadedDofs:coupled?solid.loads.length:0,fixedDofs:coupled?solid.fixed.length:0,
    loadSamples
  };
  return {input:lines.join('\n')+'\n',meta,reactionSets:{loaded:loadedDofs,fixed:fixedDofs}};
}

// ---------------------------------------------------------------- FRD & STA parsing
function number(text){
  const n=Number(text);
  if(Number.isFinite(n))return n;
  const s=String(text).trim();
  return s?Number(s.replace(/[dD]/,'E')):NaN;
}

async function readFrdSets(file,count,onSet,signal,reactionSets=null){
  const stream=createReadStream(file,{encoding:'latin1',signal});
  const lines=createInterface({input:stream,crlfDelay:Infinity});
  let current=null,block=null,step=null;
  const flush=async()=>{if(current){const done=current;current=null;await onSet(done);}};
  try{
    for await(const line of lines){
      if(line.startsWith('    1PSTEP'))step=Number(line.trim().split(/\s+/)[3]);
      if(line.startsWith('  100C')){
        const key=line.slice(6,12).trim(),value=number(line.slice(12,24));
        if(!current||current.key!==key||(current.step!=null&&current.step!==step)){
          await flush();
          current={key,value,step,blocks:{},reactions:reactionSets?{loaded:[0,0,0],fixed:[0,0,0],loadedCount:0,fixedCount:0}:null};
        }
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
        const width=Math.floor((line.length-12)/12);
        if(width<=0)continue;
        // Sum reaction forces (FORC) per constrained axis across ALL solver nodes (including quadratic mid-side nodes!).
        if(reactionSets&&block.name==='FORC'&&width>=3){
          for(let d=0;d<3;d++){
            const inL=reactionSets.loaded[d].has(id);
            const inF=reactionSets.fixed[d].has(id);
            if(inL||inF){
              const val=number(line.slice(13+d*12,25+d*12));
              if(inL){current.reactions.loaded[d]+=val;current.reactions.loadedCount++;}
              if(inF){current.reactions.fixed[d]+=val;current.reactions.fixedCount++;}
            }
          }
        }
        if(!(id>=1&&id<=count))continue;
        if(!block.values){block.width=width;block.values=new Float64Array(count*width).fill(NaN);}
        const cols=Math.min(width,block.width),base=(id-1)*block.width,out=block.values;
        for(let k=0,p=13;k<cols;k++,p+=12)out[base+k]=number(line.slice(p,p+12));
        block.seen++;
      }else if(block&&line.startsWith(' -3')){block.complete=true;block=null;}
    }
    await flush();
  }finally{stream.destroy();}
}

function staTime(text){
  let latest=0;
  for(const line of text.split(/\r?\n/)){
    const p=line.trim().split(/\s+/);
    if(p.length!==7||!p.slice(0,4).every(v=>/^\d+$/.test(v)))continue;
    // Column 5 (index 4) is TOT TIME (monotonically advances across multi-step runs).
    const t=number(p[4]);if(Number.isFinite(t)&&t>latest)latest=t;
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
      if(process.env.SystemRoot){
        const k=spawn(path.join(process.env.SystemRoot,'System32','taskkill.exe'),['/F','/T','/PID',String(child.pid)],{windowsHide:true,stdio:'ignore'});
        k.on('error',()=>child.kill());
      }else child.kill();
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
  if(/singular|zero pivot/i.test(log))return 'CalculiX：方程组奇异，请检查温度与位移边界条件。';
  return code?`CalculiX 计算失败（退出码 ${code}）。`:null;
}

function nodalFields(N,s,blocks,hasPlastic){
  const nt=blocks.NDTEMP,hfl=blocks.FLUX,disp=blocks.DISP,stress=blocks.STRESS,tostrain=blocks.TOSTRAIN,mestrain=blocks.MESTRAIN,pe=blocks.PE;
  const temp=new Float32Array(N),dtemp=new Float32Array(N);
  const qx=new Float32Array(N),qy=new Float32Array(N),qz=new Float32Array(N),qmag=new Float32Array(N);
  const f={temp,dtemp,qx,qy,qz,qmag};
  if(nt){
    const tv=nt.values,tw=nt.width;
    for(let i=0;i<N;i++){
      const T=tv[i*tw];
      temp[i]=T;
      dtemp[i]=T-s.referenceTemp;
    }
  }else{
    temp.fill(s.initialTemp);
    dtemp.fill(s.initialTemp-s.referenceTemp);
  }
  if(hfl){
    const fv=hfl.values,fw=hfl.width;
    for(let i=0;i<N;i++){
      const b=i*fw,x=fw>0?fv[b]:0,y=fw>1?fv[b+1]:0,z=fw>2?fv[b+2]:0;
      qx[i]=x;qy[i]=y;qz[i]=z;qmag[i]=Math.hypot(x,y,z);
    }
  }
  if(s.analysis!=='thermal'){
    const ux=new Float32Array(N),uy=new Float32Array(N),uz=new Float32Array(N),umag=new Float32Array(N);
    const sxx=new Float32Array(N),syy=new Float32Array(N),szz=new Float32Array(N),sxy=new Float32Array(N),syz=new Float32Array(N),sxz=new Float32Array(N),vm=new Float32Array(N);
    const eth=new Float32Array(N),emeq=new Float32Array(N);
    Object.assign(f,{ux,uy,uz,umag,sxx,syy,szz,sxy,syz,sxz,vm,eth,emeq});
    if(disp){
      const dv=disp.values,dw=disp.width;
      for(let i=0;i<N;i++){
        const b=i*dw,x=dw>0?dv[b]:0,y=dw>1?dv[b+1]:0,z=dw>2?dv[b+2]:0;
        ux[i]=x;uy[i]=y;uz[i]=z;umag[i]=Math.hypot(x,y,z);
      }
    }
    if(stress){
      const sv=stress.values,sw=stress.width;
      for(let i=0;i<N;i++){
        const b=i*sw;
        const a=sv[b],c=sv[b+1],e=sv[b+2],xy=sv[b+3],yz=sv[b+4],xz=sv[b+5];
        sxx[i]=a;syy[i]=c;szz[i]=e;sxy[i]=xy;syz[i]=yz;sxz[i]=xz;
        vm[i]=vonMises(a,c,e,xy,yz,xz);
      }
    }
    if(tostrain?.complete&&mestrain?.complete&&tostrain.width>=3&&mestrain.width>=6){
      const tv=tostrain.values,tw=tostrain.width,mv=mestrain.values,mw=mestrain.width;
      for(let i=0;i<N;i++){
        const tb=i*tw,mb=i*mw;
        const th=((tv[tb]-mv[mb])+(tv[tb+1]-mv[mb+1])+(tv[tb+2]-mv[mb+2]))/3;
        const me=eqStrain(mv[mb],mv[mb+1],mv[mb+2],mv[mb+3],mv[mb+4],mv[mb+5]);
        eth[i]=Number.isFinite(th)?th:0;
        emeq[i]=Number.isFinite(me)?me:0;
      }
    }
    if(hasPlastic){
      const peeq=new Float32Array(N);
      if(pe?.complete&&pe.width>=1){
        const pv=pe.values,pw=pe.width;
        for(let i=0;i<N;i++){const v=pv[i*pw];peeq[i]=Number.isFinite(v)?v:0;}
      }
      f.peeq=peeq;
    }
  }
  return f;
}

async function run(m,s,{dir,signal,timeoutMs,progress,writeFrame}){
  const {input,meta,reactionSets}=deck(m,s);
  const threads=meshCpuThreads(s.threads,m.elements.length,1500);
  const count=String(threads);
  const env={...threadedEnvironment(threads),CCX_NPROC_STIFFNESS:count,CCX_NPROC_RESULTS:count,CCX_NPROC_EQUATION_SOLVER:count,PASTIX_NUM_THREADS:count};
  await fs.writeFile(path.join(dir,'job.inp'),input);
  progress('solving',0);

  const transient=meta.transient;
  const pollTotal=transient?s.endTime:(meta.twoStep?2:1);
  let offset=0,pending='',lastTime=0,reading=false;
  const onPoll=(transient||meta.steadyMulti||meta.twoStep)?async()=>{
    if(reading)return;reading=true;
    try{
      const handle=await fs.open(path.join(dir,'job.sta'),'r');
      try{
        const buffer=Buffer.alloc(65536);
        const {bytesRead}=await handle.read(buffer,0,buffer.length,offset);
        offset+=bytesRead;
        pending+=buffer.toString('latin1',0,bytesRead);
        const end=pending.lastIndexOf('\n');
        if(end>=0){
          const t=staTime(pending.slice(0,end));
          pending=pending.slice(end+1);
          if(t>lastTime)lastTime=t;
        }
      }finally{await handle.close();}
      progress('solving',Math.min(1,lastTime/pollTotal),{time:lastTime});
    }catch{/* sta not written yet */}
    finally{reading=false;}
  }:()=>progress('solving',0);

  let {code,log,stopped}=await runProcess(dir,env,{signal,timeoutMs,onPoll});
  const ucode=code==null?0:(code>>>0);
  if(!stopped&&ucode>=0xC0000000&&(threads>1||ucode===0xC0000374)){
    meta.singleThreadRetry=`0x${ucode.toString(16).toUpperCase()}`;
    await fs.writeFile(path.join(dir,'solver-crash.log'),log);
    await Promise.all(['job.sta','job.frd','job.dat','job.cvg'].map(name=>fs.rm(path.join(dir,name),{force:true}).catch(()=>{})));
    offset=0;pending='';lastTime=0;
    const single={...threadedEnvironment(1),CCX_NPROC_STIFFNESS:'1',CCX_NPROC_RESULTS:'1',CCX_NPROC_EQUATION_SOLVER:'1',PASTIX_NUM_THREADS:'1'};
    ({code,log,stopped}=await runProcess(dir,single,{signal,timeoutMs,onPoll}));
  }
  await fs.writeFile(path.join(dir,'solver.log'),log);

  const failure=stopped?.message||solverError(log,code);
  const N=m.coords.length,coupled=s.analysis!=='thermal';
  const complete=(block,width)=>block?.complete&&block.seen===N&&block.width>=width;
  const frd=path.join(dir,'job.frd');
  let termination=stopped||(failure?{code:'solver-stop',message:failure}:null);
  const noOutput=()=>signal?.aborted?'已停止计算，尚无完整结果帧。':failure||'CalculiX 尚未输出完整结果帧。';

  progress('processing',0);
  const savedSets=[];
  try{
    await readFrdSets(frd,N,async set=>{
      const okThermal=complete(set.blocks.NDTEMP,1)&&complete(set.blocks.FLUX,3);
      const okMech=!coupled||(complete(set.blocks.DISP,3)&&complete(set.blocks.STRESS,6));
      if(!okThermal||!okMech||!Number.isFinite(set.value))return;
      savedSets.push(set);
    },signal,coupled?reactionSets:null);
  }catch(error){
    if(!savedSets.length)throw Error((failure||signal?.aborted)?noOutput():error.message);
    termination??={code:signal?.aborted?'cancelled':'frame-error',message:error.message};
  }

  if(!savedSets.length)throw Error(noOutput());

  const frameMeta=(set,stage=null)=>{
    const out={};
    if(stage)out.stage=stage;
    if(set.step!=null)out.step=set.step;
    if(set.reactions&&(set.reactions.loadedCount||set.reactions.fixedCount)){
      out.reactionLoaded=set.reactions.loaded;
      out.reactionFixed=set.reactions.fixed;
    }
    return out;
  };

  const writtenTimes=[];
  if(!transient){
    if(meta.twoStep){
      // Step 1 final converged state (pure thermal equilibrium) + Step 2 mechanical loading increments.
      const step1=savedSets.filter(set=>set.step===1);
      const step2=savedSets.filter(set=>set.step===2);
      const toWrite=[];
      if(step1.length)toWrite.push({set:step1.at(-1),value:0,stage:'thermal'});
      if(meta.steadyMulti){
        for(const set of step2)toWrite.push({set,value:Math.max(0,set.value-1),stage:'mechanical'});
      }else if(step2.length){
        toWrite.push({set:step2.at(-1),value:Math.max(0,step2.at(-1).value-1),stage:'mechanical'});
      }
      if(!toWrite.length)toWrite.push({set:savedSets.at(-1),value:savedSets.at(-1).value,stage:null});
      for(let i=0;i<toWrite.length;i++){
        const {set,value,stage}=toWrite[i];
        const fields=nodalFields(N,s,set.blocks,meta.hasPlastic);
        if(!fields.temp.every(Number.isFinite))throw Error('温度场出现非有限数值，计算发散。');
        if(coupled&&(!fields.umag.every(Number.isFinite)||!fields.vm.every(Number.isFinite)))throw Error('结构场出现非有限数值，计算发散。');
        await writeFrame(fields,value,frameMeta(set,stage));
        writtenTimes.push(value);
        progress('processing',Math.min(1,(i+1)/toWrite.length));
      }
    }else if(meta.steadyMulti){
      for(let i=0;i<savedSets.length;i++){
        const set=savedSets[i];
        if(writtenTimes.length&&set.value<=writtenTimes.at(-1)+1e-12)continue;
        const fields=nodalFields(N,s,set.blocks,meta.hasPlastic);
        if(!fields.temp.every(Number.isFinite))throw Error('温度场出现非有限数值，计算发散。');
        if(coupled&&(!fields.umag.every(Number.isFinite)||!fields.vm.every(Number.isFinite)))throw Error('结构场出现非有限数值，计算发散。');
        await writeFrame(fields,set.value,frameMeta(set));
        writtenTimes.push(set.value);
        progress('processing',Math.min(1,(i+1)/savedSets.length));
      }
    }else{
      // Single-frame steady-state: store the final converged state.
      const last=savedSets.at(-1);
      const fields=nodalFields(N,s,last.blocks,meta.hasPlastic);
      if(!fields.temp.every(Number.isFinite))throw Error('温度场出现非有限数值，计算发散。');
      if(coupled&&(!fields.umag.every(Number.isFinite)||!fields.vm.every(Number.isFinite)))throw Error('结构场出现非有限数值，计算发散。');
      await writeFrame(fields,last.value,frameMeta(last));
      writtenTimes.push(last.value);
      progress('processing',1);
    }
    if(failure){
      termination??={code:'solver-stop',message:failure};
    }
  }else{
    // If initial t=0 was not written by CCX, prepend the uniform initial state at t=0.
    if(savedSets[0].value>1e-9*s.endTime){
      const initFields=nodalFields(N,s,{},meta.hasPlastic);
      await writeFrame(initFields,0,{});
      writtenTimes.push(0);
    }
    for(let i=0;i<savedSets.length;i++){
      const set=savedSets[i];
      if(writtenTimes.length&&set.value<=writtenTimes.at(-1)+1e-12*s.endTime)continue;
      const fields=nodalFields(N,s,set.blocks,meta.hasPlastic);
      if(!fields.temp.every(Number.isFinite))throw Error(`t = ${set.value} s 温度场出现非有限数值，计算发散。`);
      if(coupled&&(!fields.umag.every(Number.isFinite)||!fields.vm.every(Number.isFinite)))throw Error(`t = ${set.value} s 结构场出现非有限数值，计算发散。`);
      await writeFrame(fields,set.value,frameMeta(set));
      writtenTimes.push(set.value);
      progress('processing',Math.min(1,(i+1)/savedSets.length));
    }
    const reached=writtenTimes.at(-1)>=s.endTime*(1-5e-5);
    if(failure||!reached){
      termination??={code:'solver-stop',message:(failure||'CalculiX 提前停止')+`，只保留到 t = ${(writtenTimes.at(-1)??0).toPrecision(4)} s 的结果。`};
    }
  }
  if(signal?.aborted){
    termination={code:'cancelled',message:`计算已停止，已保留 ${writtenTimes.length} 个完整结果帧。`};
  }
  return {
    solver:'CalculiX 2.22',
    cpuThreads:meta.singleThreadRetry?1:threads,
    meta,termination
  };
}

module.exports={deck,run,readFrdSets,executable,solidMesh,runProcess,solverError};
