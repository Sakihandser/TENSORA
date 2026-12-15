'use strict';
const RunControl=require('./run-control');
// MFEM 4.10 adapter for the thermo-mechanical coupling workspace.
// Writes an MFEM v1.0 TRI3/TET4 mesh + thermo.dat, runs the bundled
// third_party/mfem/runtime-win-x64/mfem_thermo.exe (built from unmodified
// MFEM 4.10 source), and reads its nodal temperature, displacement, element
// heat flux and element stress output into nodal Float32 frames.
const fs=require('node:fs/promises');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {tetData}=require('./solid3d');
const TS=require('./thermo-settings');
const {elementHeatSource}=require('./thermo-model');

const executable=path.join(__dirname,'third_party','mfem','runtime-win-x64','mfem_thermo.exe');
const faceKey=nodes=>[...nodes].sort((a,b)=>a-b).join(',');
const vonMises=(a,b,c,xy,yz,xz)=>Math.sqrt(Math.max(0,((a-b)**2+(b-c)**2+(c-a)**2)/2+3*(xy*xy+yz*yz+xz*xz)));
const eqStrain=(a,b,c,xy,yz,xz)=>Math.sqrt(Math.max(0,2/9*((a-b)**2+(b-c)**2+(c-a)**2)+4/3*(xy*xy+yz*yz+xz*xz)));

function elementSizes(m){
  const sizes=new Float64Array(m.elements.length);
  for(let e=0;e<m.elements.length;e++){
    const ids=m.elements[e],p=ids.map(i=>m.coords[i]);
    if(m.dimension===3){
      sizes[e]=Math.max(1e-30,Math.abs(tetData(p).volume));
    }else{
      sizes[e]=Math.max(1e-30,Math.abs((p[1][0]-p[0][0])*(p[2][1]-p[0][1])-(p[1][1]-p[0][1])*(p[2][0]-p[0][0]))/2);
    }
  }
  return sizes;
}

function buildInputs(m,s){
  const dim=m.dimension,coupled=s.analysis!=='thermal',transient=TS.isTransient(s);
  const mode=coupled?(transient?1:0):(transient?3:2);
  const elemGeom=dim===3?4:2; // MFEM v1.0: 4=TET4, 2=TRI3
  const bdrGeom=dim===3?2:1;  // MFEM v1.0: 2=TRI3 face, 1=SEGMENT edge

  // Group elements into unique (materialIndex, qVol) slots -> 1-based element attributes.
  const slotMap=new Map(),slots=[];
  const elemLines=[];
  let bodyHeatElements=0;
  for(let e=0;e<m.elements.length;e++){
    const mi=m.elementMaterial[e],q=elementHeatSource(m,s,e);
    if(q!==0)bodyHeatElements++;
    const key=`${mi}|${q}`;
    let slot=slotMap.get(key);
    if(slot===undefined){
      const mat=m.materials[mi];
      const mu=coupled?mat.E/(2*(1+mat.nu)):1;
      const lam=coupled?mat.E*mat.nu/((1+mat.nu)*(1-2*mat.nu)):1;
      slot=slots.length+1;
      slotMap.set(key,slot);
      slots.push({k:mat.k,rhocp:transient?(mat.rho*mat.cp):0,qvol:q,lam,mu,alpha:mat.alpha||0});
    }
    elemLines.push(`${slot} ${elemGeom} ${m.elements[e].join(' ')}`);
  }

  // Count exterior faces so boundary integrators only apply on true exterior faces.
  const faceCount=new Map();
  for(const e of m.elements){
    const faces=dim===3
      ?[[e[0],e[1],e[2]],[e[0],e[1],e[3]],[e[1],e[2],e[3]],[e[0],e[2],e[3]]]
      :[[e[0],e[1]],[e[1],e[2]],[e[2],e[0]]];
    for(const f of faces){const k=faceKey(f);faceCount.set(k,(faceCount.get(k)||0)+1);}
  }

  const bdrMap=new Map((m.boundaries||[]).map(b=>[b.id,b.faces]));
  const tempByNode=new Map();
  const bdrSpecs=[]; // {kind: 2|3, v1, v2}
  const bdrLines=[];
  let filmFaces=0,fluxFaces=0;
  const usedFace=new Set();

  if(s.fieldTemp&&s.fieldTemp.kind==='gaussian'){
    for(let n=0;n<m.coords.length;n++){
      const p=m.coords[n];
      tempByNode.set(n,TS.evalGaussianTemp(s.fieldTemp,p[0],p[1],p[2]||0));
    }
  }
  for(const [id,bc] of Object.entries(s.boundaries||{})){
    const faces=bdrMap.get(id);
    if(!faces||!faces.length)continue;
    if(bc.kind==='temperature'){
      for(const f of faces)for(const n of f)tempByNode.set(n,bc.temperature);
    }else if(bc.kind==='gaussianTemp'){
      for(const f of faces)for(const n of f){
        const p=m.coords[n];
        tempByNode.set(n,TS.evalGaussianTemp(bc,p[0],p[1],p[2]||0));
      }
    }else if(bc.kind==='convection'||bc.kind==='heatFlux'){
      const attr=bdrSpecs.length+1;
      let added=0;
      for(const f of faces){
        const k=faceKey(f);
        if(faceCount.get(k)!==1||usedFace.has(k))continue;
        usedFace.add(k);
        bdrLines.push(`${attr} ${bdrGeom} ${f.join(' ')}`);
        added++;
      }
      if(added){
        if(bc.kind==='convection'){bdrSpecs.push({kind:2,v1:bc.coefficient,v2:bc.ambient});filmFaces+=added;}
        else{bdrSpecs.push({kind:3,v1:bc.flux,v2:0});fluxFaces+=added;}
      }
    }
  }

  // Mechanical essential tdofs (Ordering::byVDIM => vertex * dim + component).
  const mechBcMap=new Map(); // tdof -> prescribed value
  let prescribedDispDofs=0;
  if(coupled){
    for(let i=0;i<m.coords.length;i++){
      for(let d=0;d<dim;d++)if(m.fixed[i*3+d])mechBcMap.set(i*dim+d,0);
    }
    const dispAxisMap={ux:0,uy:1,uz:2};
    for(const [id,disp] of Object.entries(s.displacements||{})){
      const faces=bdrMap.get(id);
      if(!faces||!faces.length)continue;
      for(const f of faces)for(const n of f){
        for(const [key,d] of Object.entries(dispAxisMap)){
          if(d>=dim||disp[key]===undefined||disp[key]===null)continue;
          const val=Number(disp[key]);
          mechBcMap.set(n*dim+d,val);
        }
      }
    }
    for(const val of mechBcMap.values())if(val!==0)prescribedDispDofs++;
  }
  const hasMechLoad=coupled&&(prescribedDispDofs>0||Array.from(m.force).some(Boolean));
  if(!transient&&tempByNode.size===0&&filmFaces===0){
    if(hasMechLoad){
      for(let n=0;n<m.coords.length;n++)tempByNode.set(n,s.initialTemp);
    }else{
      throw Error('稳态传热至少需要设置一处固定温度、局部高斯温度场或对流换热边界，否则温度场不唯一。');
    }
  }

  const mesh=[
    'MFEM mesh v1.0','',
    'dimension',String(dim),'',
    'elements',String(elemLines.length),...elemLines,'',
    'boundary',String(bdrLines.length),...bdrLines,'',
    'vertices',String(m.coords.length),String(dim),
    ...m.coords.map(p=>p.slice(0,dim).map(v=>Number(v).toPrecision(17)).join(' ')),''
  ].join('\n');

  let nSteps=1,dt=1,saveEvery=1,endTime=1,loadSamples=null;
  if(transient){
    endTime=s.endTime;
    nSteps=Math.max(1,Math.ceil(Number((s.endTime/s.timeStep).toPrecision(14))));
    dt=s.endTime/nSteps;
    saveEvery=Math.max(1,Math.ceil(nSteps/Math.max(1,s.frames-1)));
    loadSamples=TS.loadSamples(s.load,s.endTime);
  }

  const fixedMech=[...mechBcMap.entries()];

  const dat=[];
  dat.push(`${mode} ${s.planeMode} ${s.referenceTemp.toPrecision(15)} ${s.initialTemp.toPrecision(15)} ${endTime.toPrecision(15)} ${dt.toPrecision(15)} ${nSteps} ${saveEvery} 1e-11 100000`);
  dat.push(String(slots.length));
  for(const sl of slots){
    dat.push([sl.k,sl.rhocp,sl.qvol,sl.lam,sl.mu,sl.alpha].map(v=>Number(v).toPrecision(17)).join(' '));
  }
  dat.push(String(bdrSpecs.length));
  for(const b of bdrSpecs)dat.push(`${b.kind} ${Number(b.v1).toPrecision(15)} ${Number(b.v2).toPrecision(15)}`);
  const amp=loadSamples||[];
  dat.push(String(amp.length));
  for(const [t,v] of amp)dat.push(`${Number(t).toPrecision(15)} ${Number(v).toPrecision(15)}`);
  dat.push(String(tempByNode.size));
  for(const [v,T] of tempByNode)dat.push(`${v} ${Number(T).toPrecision(15)}`);
  dat.push(String(fixedMech.length));
  for(const [dof,val] of fixedMech)dat.push(`${dof} ${Number(val).toPrecision(15)}`);
  if(coupled){
    for(let i=0;i<m.coords.length;i++){
      const row=[];
      for(let d=0;d<dim;d++)row.push(Number(m.force[i*3+d]||0).toPrecision(15));
      dat.push(row.join(' '));
    }
  }

  const meta={
    elementType:dim===3?'TET4':'TRI3',quadratic:false,solverNodes:m.coords.length,
    sectionThickness:null,plane:dim===3?null:s.planeMode===1?'strain':'stress',
    coupling:coupled?'sequential':'thermal',transient,hasPlastic:false,finiteStrain:false,
    fixedTempNodes:tempByNode.size,filmFaces,fluxFaces,radiationFaces:0,bodyHeatElements,
    prescribedDispDofs,
    loadedDofs:coupled?Array.from(m.force).filter(Boolean).length:0,fixedDofs:fixedMech.length,
    steps:transient?nSteps:1,timeStep:transient?dt:null,loadSamples
  };
  return {mesh,dat:dat.join('\n')+'\n',meta};
}

function runProcess(dir,{signal,timeoutMs,onStep}){
  return new Promise((resolve,reject)=>{
    if(signal?.aborted)return reject(Error('计算已取消。'));
    const child=spawn(executable,['.'],{cwd:dir,windowsHide:true,stdio:['ignore','pipe','pipe']});
    let stdout='',stderr='',stopped=null,pending='';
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
    child.stdout.on('data',chunk=>{
      const text=chunk.toString('utf8');
      stdout=(stdout+text).slice(-500000);
      pending+=text;
      const lines=pending.split(/\r?\n/);pending=lines.pop();
      for(const line of lines){
        const m=line.match(/^STEP\s+(\d+)\s+(\d+)\s+(\S+)/);
        if(m)onStep?.(Number(m[1]),Number(m[2]),Number(m[3]));
      }
    });
    child.stderr.on('data',chunk=>{stderr=(stderr+chunk.toString('utf8')).slice(-500000);});
    const cleanup=()=>{timer.clear();signal?.removeEventListener('abort',abort);};
    child.on('error',error=>{cleanup();reject(error);});
    child.on('close',code=>{cleanup();resolve({code,stdout,stderr,stopped});});
  });
}

async function run(m,s,{dir,signal,timeoutMs,progress,writeFrame}){
  const {mesh,dat,meta}=buildInputs(m,s);
  await fs.writeFile(path.join(dir,'thermo.mesh'),mesh,'ascii');
  await fs.writeFile(path.join(dir,'thermo.dat'),dat,'ascii');
  progress('solving',0);

  const {code,stdout,stderr,stopped}=await runProcess(dir,{
    signal,timeoutMs,
    onStep:(step,total,time)=>progress('solving',Math.min(1,step/Math.max(1,total)),{time})
  });
  await fs.writeFile(path.join(dir,'solver.log'),`${stdout}\n${stderr}`.trim()+'\n');
  if(stopped)throw Error(stopped.message);
  if(code!==0){
    const msg=stderr.trim();
    throw Error(msg?`MFEM：${msg}`:`MFEM 求解失败（退出码 ${code}）。`);
  }

  progress('processing',0);
  const text=await fs.readFile(path.join(dir,'thermo.out'),'ascii');
  const lines=text.trim().split(/\r?\n/);
  let cursor=0;
  const header=lines[cursor++].trim().split(/\s+/).map(Number);
  const [converged,frameCount,thIters,maxThRel,mechIters,maxMechRel]=header;
  meta.converged=Boolean(converged);
  meta.thermalIterations=thIters;
  meta.maxThermalRelResidual=maxThRel;
  meta.mechIterations=mechIters;
  meta.maxMechRelResidual=maxMechRel;

  const N=m.coords.length,NE=m.elements.length,dim=m.dimension,coupled=s.analysis!=='thermal';
  const weights=elementSizes(m);
  const nodeWeight=new Float64Array(N);
  for(let e=0;e<NE;e++){
    const w=weights[e];
    for(const v of m.elements[e])nodeWeight[v]+=w;
  }

  for(let f=0;f<frameCount;f++){
    const hdr=(lines[cursor++]||'').trim().split(/\s+/);
    if(hdr[0]!=='FRAME')throw Error('MFEM 输出格式无效。');
    const time=Number(hdr[1]);
    const temp=new Float32Array(N),dtemp=new Float32Array(N);
    for(let i=0;i<N;i++){
      const T=Number(lines[cursor++]);
      temp[i]=T;dtemp[i]=T-s.referenceTemp;
    }
    const qxSum=new Float64Array(N),qySum=new Float64Array(N),qzSum=new Float64Array(N);
    for(let e=0;e<NE;e++){
      const p=lines[cursor++].trim().split(/\s+/).map(Number),w=weights[e];
      for(const v of m.elements[e]){
        qxSum[v]+=w*p[0];qySum[v]+=w*p[1];
        if(dim===3)qzSum[v]+=w*p[2];
      }
    }
    const qx=new Float32Array(N),qy=new Float32Array(N),qz=new Float32Array(N),qmag=new Float32Array(N);
    for(let i=0;i<N;i++){
      const inv=nodeWeight[i]>0?1/nodeWeight[i]:0;
      const x=qxSum[i]*inv,y=qySum[i]*inv,z=qzSum[i]*inv;
      qx[i]=x;qy[i]=y;qz[i]=z;qmag[i]=Math.hypot(x,y,z);
    }
    const fields={temp,dtemp,qx,qy,qz,qmag};
    if(coupled){
      const ux=new Float32Array(N),uy=new Float32Array(N),uz=new Float32Array(N),umag=new Float32Array(N);
      for(let i=0;i<N;i++){
        const p=lines[cursor++].trim().split(/\s+/).map(Number);
        const x=p[0]||0,y=p[1]||0,z=dim===3?(p[2]||0):0;
        ux[i]=x;uy[i]=y;uz[i]=z;umag[i]=Math.hypot(x,y,z);
      }
      const sSum=Array.from({length:6},()=>new Float64Array(N));
      const ethSum=new Float64Array(N),emeqSum=new Float64Array(N);
      for(let e=0;e<NE;e++){
        const p=lines[cursor++].trim().split(/\s+/).map(Number),w=weights[e];
        const mat=m.materials[m.elementMaterial[e]];
        const [a,b,c,xy,yz,xz,ethVal]=p;
        const exx=(a-mat.nu*(b+c))/mat.E,eyy=(b-mat.nu*(a+c))/mat.E,ezz=(c-mat.nu*(a+b))/mat.E;
        const G=mat.E/(2*(1+mat.nu));
        const em=eqStrain(exx,eyy,ezz,xy/(2*G),yz/(2*G),xz/(2*G));
        for(const v of m.elements[e]){
          for(let k=0;k<6;k++)sSum[k][v]+=w*p[k];
          ethSum[v]+=w*ethVal;
          emeqSum[v]+=w*em;
        }
      }
      const sxx=new Float32Array(N),syy=new Float32Array(N),szz=new Float32Array(N);
      const sxy=new Float32Array(N),syz=new Float32Array(N),sxz=new Float32Array(N);
      const vm=new Float32Array(N),eth=new Float32Array(N),emeq=new Float32Array(N);
      for(let i=0;i<N;i++){
        const inv=nodeWeight[i]>0?1/nodeWeight[i]:0;
        const a=sSum[0][i]*inv,b=sSum[1][i]*inv,c=sSum[2][i]*inv;
        const xy=sSum[3][i]*inv,yz=sSum[4][i]*inv,xz=sSum[5][i]*inv;
        sxx[i]=a;syy[i]=b;szz[i]=c;sxy[i]=xy;syz[i]=yz;sxz[i]=xz;
        vm[i]=vonMises(a,b,c,xy,yz,xz);
        eth[i]=ethSum[i]*inv;
        emeq[i]=emeqSum[i]*inv;
      }
      Object.assign(fields,{ux,uy,uz,umag,sxx,syy,szz,sxy,syz,sxz,vm,eth,emeq});
    }
    if(!fields.temp.every(Number.isFinite))throw Error('MFEM 温度场出现非有限数值。');
    if(coupled&&(!fields.umag.every(Number.isFinite)||!fields.vm.every(Number.isFinite)))throw Error('MFEM 结构场出现非有限数值。');
    await writeFrame(fields,time,{});
    progress('processing',(f+1)/Math.max(1,frameCount));
  }

  return {solver:'MFEM 4.10',cpuThreads:1,meta,termination:null};
}

module.exports={buildInputs,run,executable};
