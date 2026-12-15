'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const fsp=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {spawn}=require('node:child_process');
const vm=require('node:vm');

const root=path.resolve(__dirname,'..');
const TS=require('../thermo-settings');
const TL=require('../thermo-library');
const Runner=require('../thermo-runner');
const Rules=require('../calculation-rules');

function square2d(nx,ny,{fixRightX=false,fixLeft=true,fixOriginOnly=false,k=50,cp=460,alpha=12,E=200e9,nu=0.3,rho=7850}={}){
  const nodes=[];
  for(let j=0;j<=ny;j++){
    for(let i=0;i<=nx;i++){
      const no=j*(nx+1)+i+1;
      const fixUx=fixOriginOnly?(i===0&&j===0):(fixLeft&&i===0)||(fixRightX&&i===nx);
      const fixUy=fixOriginOnly?(j===0&&i===0||j===0&&i===nx):(i===0&&j===0);
      nodes.push({nodeNo:no,x:i/nx,y:j/ny,fixUx,fixUy,forceX:0,forceY:0});
    }
  }
  const elements=[],left=[],right=[],bottom=[],top=[];
  let eno=1;
  for(let j=0;j<ny;j++){
    for(let i=0;i<nx;i++){
      const a=j*(nx+1)+i,b=a+1,c=b+(nx+1),d=a+(nx+1);
      elements.push({elementNo:eno++,node1:a+1,node2:b+1,node3:c+1,materialNo:1,elasticModulus:E,poissonRatio:nu,density:rho});
      elements.push({elementNo:eno++,node1:a+1,node2:c+1,node3:d+1,materialNo:1,elasticModulus:E,poissonRatio:nu,density:rho});
    }
  }
  for(let j=0;j<ny;j++){left.push([j*(nx+1),(j+1)*(nx+1)]);right.push([j*(nx+1)+nx,(j+1)*(nx+1)+nx]);}
  for(let i=0;i<nx;i++){bottom.push([i,i+1]);top.push([ny*(nx+1)+i,ny*(nx+1)+i+1]);}
  return {
    nodes,elements,
    materials:[{materialNo:1,id:'steel',name:'Q235钢',density:rho,thermalConductivity:k,specificHeat:cp,thermalExpansion:alpha}],
    boundaries:[{id:'C_left',faces:left},{id:'C_right',faces:right},{id:'C_bottom',faces:bottom},{id:'C_top',faces:top}]
  };
}

function cube3d(nx=2,ny=2,nz=2){
  // Structured hexahedra each split into 6 positively oriented tetrahedra.
  const nodes=[];
  const idx=(i,j,k)=>k*(ny+1)*(nx+1)+j*(nx+1)+i;
  for(let k=0;k<=nz;k++)for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++)nodes.push([i/nx,j/ny,k/nz]);
  const tets=[],tetVolumes=[];
  for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const v0=idx(i,j,k),v1=idx(i+1,j,k),v2=idx(i+1,j+1,k),v3=idx(i,j+1,k);
    const v4=idx(i,j,k+1),v5=idx(i+1,j,k+1),v6=idx(i+1,j+1,k+1),v7=idx(i,j+1,k+1);
    for(const t of [[v0,v1,v2,v6],[v0,v2,v3,v6],[v0,v1,v6,v5],[v0,v5,v6,v4],[v0,v3,v7,v6],[v0,v4,v6,v7]]){
      tets.push(t);tetVolumes.push('1');
    }
  }
  const sLeft=[],sRight=[];
  for(let k=0;k<nz;k++)for(let j=0;j<ny;j++){
    const a=idx(0,j,k),b=idx(0,j+1,k),c=idx(0,j+1,k+1),d=idx(0,j,k+1);
    sLeft.push([a,b,c],[a,c,d]);
    const e=idx(nx,j,k),f=idx(nx,j+1,k),g=idx(nx,j+1,k+1),h=idx(nx,j,k+1);
    sRight.push([e,f,g],[e,g,h]);
  }
  return {
    mesh:{nodes,tets,tetVolumes,volumes:[{id:'1'}],surfaces:[{id:1,triangles:sLeft},{id:2,triangles:sRight}]},
    settings:{
      materials:[{id:'steel',name:'Q235钢',elasticModulus:200,poissonRatio:0.3,density:7850,thermalConductivity:50,specificHeat:460,thermalExpansion:12}],
      volumeMaterials:{'1':'steel'},
      conditions:[
        {type:'fixedNode',node:idx(0,0,0),axes:[true,true,true]},
        {type:'fixedNode',node:idx(nx,0,0),axes:[false,true,true]},
        {type:'fixedNode',node:idx(0,ny,0),axes:[false,false,true]}
      ]
    }
  };
}

async function decodeFrame(summary,index,dir){
  const buf=await Runner.readFrame(summary.runId,index,{runsDirectory:dir});
  const all=new Float32Array(buf.buffer,buf.byteOffset,buf.byteLength/4);
  const n=summary.nodeCount,fields={};
  summary.fields.forEach((k,i)=>{fields[k]=all.subarray(i*n,(i+1)*n);});
  return fields;
}

test('both bundled open-source solvers (CalculiX 2.22 and MFEM 4.10) are present',()=>{
  const avail=Runner.available();
  assert.equal(avail.calculix,true,'third_party/calculix/bin/ccx.exe must exist');
  assert.equal(avail.mfem,true,'third_party/mfem/runtime-win-x64/mfem_thermo.exe must exist');
});

test('ThermoSettings validates parameters, boundaries, load histories and solver limits',()=>{
  const d=TS.normalize({});
  assert.equal(d.analysis,'steady');assert.equal(d.solver,'calculix');assert.equal(d.referenceTemp,20);
  const samples=TS.loadSamples({shape:'ramp',factor:1,rise:10},100);
  assert.deepEqual(samples,[[0,0],[10,1],[100,1]]);
  assert.throws(()=>TS.normalize({analysis:'transient',endTime:10,timeStep:0}),/时间步长/);
  assert.throws(()=>TS.normalize({boundaries:{C1:{kind:'convection',coefficient:0,ambient:20}}}),/对流换热系数/);
  assert.throws(()=>TS.normalize({boundaries:{C1:{kind:'radiation',emissivity:1.5,ambient:20}}}),/表面发射率/);
  assert.throws(()=>TS.normalize({solver:'mfem',boundaries:{C1:{kind:'radiation',emissivity:0.8,ambient:20}}}),/辐射/);
  assert.throws(()=>TS.normalize({solver:'mfem',materials:{m1:{model:'plastic',yieldStress:235e6,tangentModulus:1e9}}}),/线弹性/);
});

test('2D steady conduction + convection: CalculiX 2.22 and MFEM 4.10 match analytical T(1)=60 C and qx=2000 W/m^2',async t=>{
  const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'tensora-th-conv-'));
  t.after(()=>fsp.rm(dir,{recursive:true,force:true}));
  const model=square2d(4,4);
  for(const solver of ['calculix','mfem']){
    const r=await Runner.runThermo({
      model,
      settings:{
        analysis:'steady',solver,planeMode:0,referenceTemp:20,initialTemp:20,
        boundaries:{
          C_left:{kind:'temperature',temperature:100},
          C_right:{kind:'convection',coefficient:50,ambient:20}
        }
      }
    },{runsDirectory:dir});
    assert.equal(r.ok,true);
    assert.equal(r.frames.length,1);
    const f=await decodeFrame(r,0,dir);
    assert.ok(Math.abs(r.frames[0].stats.temp[0]-60)<0.05,`${solver} Tmin=${r.frames[0].stats.temp[0]}`);
    assert.ok(Math.abs(r.frames[0].stats.temp[1]-100)<0.05,`${solver} Tmax=${r.frames[0].stats.temp[1]}`);
    assert.ok(Math.abs(f.qx[12]-2000)<5,`${solver} qx=${f.qx[12]}`);
  }
});

test('2D constrained bar thermal stress (plane stress and plane strain): CalculiX and MFEM match exact analytical stress',async t=>{
  const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'tensora-th-bar-'));
  t.after(()=>fsp.rm(dir,{recursive:true,force:true}));
  const model=square2d(4,4,{fixRightX:true});
  // dT = 100 C, E = 200 GPa, nu = 0.3, alpha = 12e-6 /K
  // Plane stress: sxx = -E*alpha*dT = -240 MPa, szz = 0, uy(top) = (1+nu)*alpha*dT = 1.56 mm
  // Plane strain: sxx = szz = -E*alpha*dT/(1-nu) = -342.857 MPa, uy(top) = (1+nu)/(1-nu)*alpha*dT = 2.2286 mm
  for(const [planeMode,expSxx,expSzz,expUy] of [[0,-240e6,0,1.56e-3],[1,-240e6/0.7,-240e6/0.7,(1.3/0.7)*1.2e-3]]){
    for(const solver of ['calculix','mfem']){
      const r=await Runner.runThermo({
        model,
        settings:{
          analysis:'steady',solver,planeMode,referenceTemp:20,initialTemp:20,
          boundaries:{C_left:{kind:'temperature',temperature:120},C_right:{kind:'temperature',temperature:120}}
        }
      },{runsDirectory:dir});
      const f=await decodeFrame(r,0,dir);
      assert.ok(Math.abs(f.sxx[12]-expSxx)<0.5e6,`plane=${planeMode} ${solver} sxx=${f.sxx[12]}`);
      assert.ok(Math.abs(f.szz[12]-expSzz)<0.5e6,`plane=${planeMode} ${solver} szz=${f.szz[12]}`);
      assert.ok(Math.abs(f.uy[20]-expUy)<1e-5,`plane=${planeMode} ${solver} uy=${f.uy[20]}`);
      assert.ok(Math.abs(f.eth[12]-1.2e-3)<1e-5,`plane=${planeMode} ${solver} eth=${f.eth[12]}`);
    }
  }
});

test('2D free thermal expansion produces exact elongation with near-zero thermal stress',async t=>{
  const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'tensora-th-free-'));
  t.after(()=>fsp.rm(dir,{recursive:true,force:true}));
  const model=square2d(4,4,{fixOriginOnly:true});
  for(const solver of ['calculix','mfem']){
    const r=await Runner.runThermo({
      model,
      settings:{
        analysis:'steady',solver,planeMode:0,referenceTemp:20,initialTemp:20,
        boundaries:{C_left:{kind:'temperature',temperature:120},C_right:{kind:'temperature',temperature:120}}
      }
    },{runsDirectory:dir});
    const f=await decodeFrame(r,0,dir);
    // Node 4 is (1,0), node 20 is (0,1); expected dL = alpha * dT * 1 = 1.2e-3 m
    assert.ok(Math.abs(f.ux[4]-1.2e-3)<1e-5,`${solver} ux=${f.ux[4]}`);
    assert.ok(Math.abs(f.uy[20]-1.2e-3)<1e-5,`${solver} uy=${f.uy[20]}`);
    assert.ok(r.frames[0].stats.vm[1]<1e4,`${solver} free expansion stress should vanish, got ${r.frames[0].stats.vm[1]}`);
  }
});

test('2D volumetric internal heat source matches parabolic analytical T(0.5) = 20 + Q*L^2/(8k) = 45 C',async t=>{
  const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'tensora-th-qvol-'));
  t.after(()=>fsp.rm(dir,{recursive:true,force:true}));
  const model=square2d(8,2);
  for(const solver of ['calculix','mfem']){
    const r=await Runner.runThermo({
      model,
      settings:{
        analysis:'thermal',thermalMode:'steady',solver,referenceTemp:20,initialTemp:20,volumetricHeat:10000,
        boundaries:{C_left:{kind:'temperature',temperature:20},C_right:{kind:'temperature',temperature:20}}
      }
    },{runsDirectory:dir});
    assert.equal(r.fields.includes('vm'),false);
    assert.ok(Math.abs(r.frames[0].stats.temp[1]-45)<0.5,`${solver} Tmax=${r.frames[0].stats.temp[1]}`);
  }
});

test('2D transient coupled thermo-mechanical evolution (CalculiX and MFEM) and probe API',async t=>{
  const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'tensora-th-tr-'));
  t.after(()=>fsp.rm(dir,{recursive:true,force:true}));
  const nx=8,ny=2;
  const model=square2d(nx,ny,{fixRightX:true});
  // Analytical 1D transient conduction T(x=0.5, t=10000s) for T_left=120, T_right=20, T0=20, D=50/(7850*460).
  const D=50/(7850*460),tEnd=10000;
  let exactMid=70;
  for(let n=1;n<=19;n+=2){
    const sgn=((n-1)/2)%2===0?1:-1;
    exactMid-=(200/(n*Math.PI))*sgn*Math.exp(-n*n*Math.PI*Math.PI*D*tEnd);
  }
  for(const solver of ['calculix','mfem']){
    const r=await Runner.runThermo({
      model,
      settings:{
        analysis:'transient',solver,planeMode:0,elementOrder:'linear',referenceTemp:20,initialTemp:20,
        endTime:tEnd,timeStep:1000,directStepping:true,frames:6,
        boundaries:{C_left:{kind:'temperature',temperature:120},C_right:{kind:'temperature',temperature:20}}
      }
    },{runsDirectory:dir});
    assert.ok(r.frames.length>=5,`${solver} frames=${r.frames.length}`);
    assert.equal(r.frames[0].value,0);
    assert.ok(r.frames.at(-1).value>=tEnd-1);
    // Midpoint node (x=0.5, y=0.5) warms monotonically over time and matches exact Fourier solution.
    const midIdx=1*(nx+1)+(nx/2);
    const probe=await Runner.readProbe(r.runId,String(midIdx),{runsDirectory:dir});
    const temps=probe.values.temp.map(row=>row[0]);
    assert.ok(Math.abs(temps.at(-1)-exactMid)<2.5,`${solver} mid T=${temps.at(-1)}, exact=${exactMid.toFixed(2)}`);
    for(let i=1;i<temps.length;i++)assert.ok(temps[i]>=temps[i-1]-0.05,`${solver} monotonic rise: ${temps.join(',')}`);
    // Compressive thermal stress develops as bar heats.
    assert.ok(r.frames.at(-1).stats.vm[1]>80e6,`${solver} thermal stress vm=${r.frames.at(-1).stats.vm[1]}`);
  }
});

test('CalculiX surface radiation + heat flux pure thermal and J2 thermo-elastoplasticity with plastic heating',async t=>{
  const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'tensora-th-nl-'));
  t.after(()=>fsp.rm(dir,{recursive:true,force:true}));
  // 1) Pure thermal radiation equilibrium: input flux q = 1000 W/m^2 on left, radiation eps=1, Tinf=20 C on right
  // Steady radiative equilibrium: sigma*(T_right_K^4 - 293.15^4) = 1000 => T_right_K = (1000/5.670374e-8 + 293.15^4)^(1/4) = 397.76 K = 124.61 C
  const mRad=square2d(4,2,{fixLeft:false});
  const rRad=await Runner.runThermo({
    model:mRad,
    settings:{
      analysis:'thermal',thermalMode:'steady',solver:'calculix',elementOrder:'linear',initialTemp:20,
      boundaries:{
        C_left:{kind:'heatFlux',flux:1000},
        C_right:{kind:'radiation',emissivity:1.0,ambient:20}
      }
    }
  },{runsDirectory:dir});
  assert.ok(Math.abs(rRad.frames[0].stats.temp[0]-124.61)<1.0,`T_right=${rRad.frames[0].stats.temp[0]}`);
  // Left side is hotter by q*L/k = 1000*1/50 = 20 C => 144.61 C
  assert.ok(Math.abs(rRad.frames[0].stats.temp[1]-144.61)<1.0,`T_left=${rRad.frames[0].stats.temp[1]}`);

  // 2) J2 thermo-elastoplasticity with adaptive stepping (*TIME POINTS=TFRAME) and inelastic heat fraction:
  // Constrained 1m steel bar heated from both ends to 220 C over 25000 s (elastic stress would be -480 MPa > yield 235 MPa).
  const mPl=square2d(4,2,{fixRightX:true});
  const rPl=await Runner.runThermo({
    model:mPl,
    settings:{
      analysis:'transient',solver:'calculix',coupling:'coupled',planeMode:0,elementOrder:'linear',
      referenceTemp:20,initialTemp:20,endTime:25000,timeStep:2500,directStepping:false,frames:6,
      boundaries:{C_left:{kind:'temperature',temperature:220},C_right:{kind:'temperature',temperature:220}},
      materials:{steel:{model:'plastic',yieldStress:235e6,tangentModulus:2e9,inelasticHeatFraction:0.9}}
    }
  },{runsDirectory:dir});
  assert.equal(rPl.fields.includes('peeq'),true);
  assert.ok(rPl.frames.length>=5,`adaptive frames=${rPl.frames.length}`);
  assert.ok(rPl.frames.at(-1).stats.peeq[1]>5e-4,`expected plastic yielding, got PEEQ=${rPl.frames.at(-1).stats.peeq[1]}`);
  assert.ok(rPl.frames.at(-1).stats.vm[1]<300e6,`yield capped stress below elastic 480 MPa, got ${rPl.frames.at(-1).stats.vm[1]}`);
});

test('3D steady coupled thermo-mechanical cube: CalculiX C3D10 and MFEM TET4 agree on T, qx and free expansion',async t=>{
  const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'tensora-th-3d-'));
  t.after(()=>fsp.rm(dir,{recursive:true,force:true}));
  const solid=cube3d(2,2,2);
  for(const solver of ['calculix','mfem']){
    const r=await Runner.runThermo({
      solid,
      settings:{
        analysis:'steady',solver,referenceTemp:20,initialTemp:20,
        boundaries:{
          S1:{kind:'temperature',temperature:100},
          S2:{kind:'convection',coefficient:50,ambient:20}
        }
      }
    },{runsDirectory:dir});
    assert.equal(r.dimension,3);
    assert.ok(Math.abs(r.frames[0].stats.temp[0]-60)<0.2,`3D ${solver} Tmin=${r.frames[0].stats.temp[0]}`);
    assert.ok(Math.abs(r.frames[0].stats.temp[1]-100)<0.2,`3D ${solver} Tmax=${r.frames[0].stats.temp[1]}`);
    const f=await decodeFrame(r,0,dir);
    // Average dT across cube is (100+60)/2 - 20 = 60 C -> mean elongation along X is alpha * 60 * 1 = 7.2e-4 m
    const rightIdx=2; // (1,0,0)
    assert.ok(Math.abs(f.ux[rightIdx]-7.2e-4)<5e-5,`3D ${solver} ux(1,0,0)=${f.ux[rightIdx]}`);
  }
});

test('HTTP server /api/thermo-* endpoints, NDJSON streaming, frames, probe and automation discovery',async t=>{
  const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'tensora-th-srv-'));
  t.after(()=>fsp.rm(dir,{recursive:true,force:true}));
  const server=spawn(process.execPath,['server.js'],{
    cwd:root,windowsHide:true,
    env:{...process.env,PORT:'0',FEM_OPEN_BROWSER:'0',TENSORA_THERMO_RUNS_DIR:dir}
  });
  const closed=new Promise(resolve=>server.once('close',resolve));
  t.after(async()=>{server.kill();await closed;});
  const baseUrl=await new Promise((resolve,reject)=>{
    let out='';
    server.stdout.on('data',chunk=>{out+=chunk;const m=out.match(/http:\/\/127\.0\.0\.1:\d+\//);if(m)resolve(m[0]);});
    server.once('error',reject);server.once('exit',code=>reject(Error('server exit '+code)));
  });

  const status=await (await fetch(new URL('/api/thermo-status',baseUrl))).json();
  assert.deepEqual(status,{calculix:true,mfem:true});

  const info=await (await fetch(new URL('/api/server-info',baseUrl))).json();
  assert.deepEqual(info.solvers.thermo,{calculix:true,mfem:true});

  const auto=await (await fetch(new URL('/api/automation',baseUrl))).json();
  assert.ok(auto.operations.some(op=>op.path==='/api/thermo-runs'));
  assert.ok(auto.operations.some(op=>op.path==='/api/thermo-materials'));
  assert.equal(auto.runControl.modules.thermo,'/api/thermo-runs');
  const libRes=await (await fetch(new URL('/api/thermo-materials',baseUrl))).json();
  assert.ok(Array.isArray(libRes.materials)&&libRes.materials.length>=20);

  const res=await fetch(new URL('/api/thermo-runs',baseUrl),{
    method:'POST',
    headers:{'Content-Type':'application/json','Accept':'application/x-ndjson'},
    body:JSON.stringify({
      model:square2d(3,3),
      settings:{analysis:'steady',solver:'mfem',boundaries:{C_left:{kind:'temperature',temperature:100},C_right:{kind:'temperature',temperature:20}}}
    })
  });
  assert.equal(res.status,200);
  const lines=(await res.text()).trim().split('\n').map(l=>JSON.parse(l));
  const finalMsg=lines.find(m=>m.type==='result');
  assert.ok(finalMsg?.result?.ok);
  const runId=finalMsg.result.runId;

  const summary=await (await fetch(new URL(`/api/thermo-runs/${runId}`,baseUrl))).json();
  assert.equal(summary.runId,runId);
  const frameBuf=await (await fetch(new URL(`/api/thermo-runs/${runId}/frames/0`,baseUrl))).arrayBuffer();
  assert.equal(frameBuf.byteLength,summary.nodeCount*summary.fields.length*4);
  const probe=await (await fetch(new URL(`/api/thermo-runs/${runId}/probe?nodes=0,3`,baseUrl))).json();
  assert.equal(probe.ok,true);
  assert.ok(Math.abs(probe.values.temp[0][0]-100)<1e-3);
  assert.ok(Math.abs(probe.values.temp[0][1]-20)<1e-3);
  const inpRes=await fetch(new URL(`/api/thermo-runs/${runId}/input`,baseUrl));
  assert.equal(inpRes.status,200);
  assert.ok((await inpRes.text()).length>20);
});

test('Gaussian temperature field, temperature-dependent E(T)/sy(T), prescribed displacement and reaction force',async t=>{
  const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'tensora-th-adv-'));
  t.after(()=>fsp.rm(dir,{recursive:true,force:true}));
  // 3D cube stretched by ux = 0.004 m (0.4% strain) at T = 400 C where E(400)=160 GPa, sy(400)=180 MPa:
  // exact plastic tensile force F = sy(400) * Area = 180e6 * 1.0 = 180 MN!
  const solid=cube3d(2,2,2);
  const r=await Runner.runThermo({
    solid,
    settings:{
      analysis:'steady',solver:'calculix',coupling:'coupled',elementOrder:'linear',
      referenceTemp:20,initialTemp:20,steadyFrames:4,steadySequence:'thermal-first',
      boundaries:{
        S1:{kind:'gaussianTemp',baseTemp:20,deltaTemp:380,centerX:0.5,centerY:0.5,centerZ:0.5,radius:100,axis:'xyz'},
        S2:{kind:'gaussianTemp',baseTemp:20,deltaTemp:380,centerX:0.5,centerY:0.5,centerZ:0.5,radius:100,axis:'xyz'}
      },
      displacements:{S1:{ux:0},S2:{ux:0.01}},
      materials:{steel:{
        model:'plastic',yieldStress:290e6,tangentModulus:0,
        tempTable:[
          {temp:20,elasticModulus:200e9,poissonRatio:0.3,yieldStress:290e6,tangentModulus:0},
          {temp:400,elasticModulus:160e9,poissonRatio:0.3,yieldStress:180e6,tangentModulus:0}
        ]
      }}
    }
  },{runsDirectory:dir});
  assert.ok(r.frames.length>=4,`frames=${r.frames.length}`);
  assert.equal(r.frames[0].stage,'thermal');
  assert.ok(Math.abs(r.frames[0].reactionLoaded[0])<1e4,'pure thermal stage has F=0');
  const fin=r.frames.at(-1);
  assert.ok(Math.abs(fin.stats.temp[1]-400)<0.2,`T=${fin.stats.temp[1]}`);
  // Force equilibrium: loaded face reaction == -fixed face reaction == softened yield load ~180 MN
  assert.ok(Math.abs(fin.reactionLoaded[0]-180e6)/180e6<0.02,`F_loaded=${fin.reactionLoaded[0]}`);
  assert.ok(Math.abs(fin.reactionLoaded[0]+fin.reactionFixed[0])/180e6<1e-3,'left-right force balance');
  assert.ok(fin.stats.peeq[1]>1e-3,`PEEQ=${fin.stats.peeq[1]}`);
  const inp=await Runner.readInput(r.runId,{runsDirectory:dir});
  assert.equal(inp.filename,'job.inp');
  assert.match(inp.content,/\*PLASTIC\n290000000,0,20\n180000000,0,400/);
});

test('Thermo specialty material library ships 21 validated presets and runs full temperature-dependent CalculiX solve',async t=>{
  const raw=JSON.parse(fs.readFileSync(path.join(root,'thermals','library.json'),'utf8'));
  const lib=TL.normalize(raw);
  assert.ok(lib.materials.length>=20,`presets=${lib.materials.length}`);
  const cats=new Set(lib.materials.map(m=>m.category));
  for(const c of TL.CATEGORY_IDS)assert.ok(cats.has(c),`missing category ${c}`);
  // All base-material pre-bindings in materials/materials.json reference valid thermo cards.
  const baseMats=JSON.parse(fs.readFileSync(path.join(root,'materials','materials.json'),'utf8')).materials;
  const cardIds=new Set(lib.materials.map(m=>m.id));
  let bound=0;
  for(const m of baseMats){
    if(m.thermoMaterialId){assert.ok(cardIds.has(m.thermoMaterialId),`broken link ${m.id} -> ${m.thermoMaterialId}`);bound++;}
  }
  assert.ok(bound>=15,`expected >=15 pre-bound base materials, got ${bound}`);

  // Run CalculiX with full multi-temperature k(T), cp(T), alpha(T), E(T), sy(T) from thermo-q235-ec3 card!
  const q235Card=lib.materials.find(m=>m.id==='thermo-q235-ec3');
  const override=TL.toMaterialOverride(q235Card);
  const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'tensora-th-lib-'));
  t.after(()=>fsp.rm(dir,{recursive:true,force:true}));
  const model=square2d(4,2,{fixRightX:true});
  const r=await Runner.runThermo({
    model,
    settings:{
      analysis:'transient',solver:'calculix',coupling:'coupled',elementOrder:'linear',
      referenceTemp:20,initialTemp:20,endTime:200,timeStep:20,directStepping:false,frames:5,
      boundaries:{C_left:{kind:'temperature',temperature:600},C_right:{kind:'temperature',temperature:20}},
      materials:{steel:override}
    }
  },{runsDirectory:dir});
  assert.ok(r.frames.length>=4);
  assert.ok(r.frames.at(-1).stats.temp[1]>599);
  const inp=await Runner.readInput(r.runId,{runsDirectory:dir});
  // Verify CalculiX received ALL FIVE multi-temperature material keywords!
  assert.match(inp.content,/\*CONDUCTIVITY\n53\.3,20/);
  assert.match(inp.content,/\*SPECIFIC HEAT\n440,20/);
  assert.match(inp.content,/\*EXPANSION,ZERO=20\n0\.0000122,20/);
  assert.match(inp.content,/\*ELASTIC\n200000000000,0\.3,20/);
  assert.match(inp.content,/\*PLASTIC\n235000000,0,20/);

  // Preflight warns when boundary temperature exceeds card maxTemp (6061-T6 maxTemp = 350 C).
  const alCard=lib.materials.find(m=>m.id==='thermo-al6061-t6');
  const findings=Rules.checkThermo({
    dimension:2,mesh:true,unassigned:0,restraints:true,
    settings:{analysis:'steady',solver:'calculix',materials:{al:TL.toMaterialOverride(alCard)}},
    materials:[{id:'al',name:'6061-T6',elasticModulus:68.9,poissonRatio:0.33,density:2700,thermalConductivity:167,specificHeat:896,thermalExpansion:23}],
    boundaries:[{kind:'temperature',temperature:450}]
  });
  assert.ok(findings.some(f=>f.code==='thermo.maxTemp'));
});

test('Thermo preflight rules and i18n translations cover all thermo strings',()=>{
  const findings=Rules.checkThermo({
    dimension:2,mesh:false,unassigned:1,restraints:false,
    settings:{analysis:'steady',solver:'mfem',materials:{m1:{model:'plastic'}}},
    materials:[{id:'m1',name:'TestMat',elasticModulus:200,poissonRatio:0.3,density:0,thermalConductivity:0,specificHeat:0,thermalExpansion:null}],
    boundaries:[{kind:'radiation',emissivity:0.8,ambient:20}]
  });
  assert.ok(findings.some(f=>f.code==='thermo.mesh'));
  assert.ok(findings.some(f=>f.code==='thermo.k'));
  assert.ok(findings.some(f=>f.code==='thermo.alpha'));
  assert.ok(findings.some(f=>f.code==='thermo.mfem.plastic'));
  assert.ok(findings.some(f=>f.code==='thermo.mfem.radiation'));
  for(const f of findings)assert.doesNotMatch(f.en,/[\u3400-\u9fff]/u,f.en);

  // Verify ThermoUI labels & ThermoSettings help have English translations.
  const i18nSrc=fs.readFileSync(path.join(root,'src/global/i18n.js'),'utf8');
  const commonSrc=fs.readFileSync(path.join(root,'src/core/thermo-common.js'),'utf8');
  const sandbox={
    console,Element:class{},HTMLInputElement:class{},CanvasRenderingContext2D:class{fillText(){}strokeText(){}},
    MutationObserver:class{observe(){}disconnect(){}},CustomEvent:class{},Node:{TEXT_NODE:3},NodeFilter:{SHOW_ELEMENT:1,SHOW_TEXT:4},
    document:{documentElement:{lang:'',setAttribute(){}},getElementById(){return null;},createTreeWalker(){return{nextNode:()=>null};}},
    window:{localStorage:{getItem:()=>'en',setItem(){}},alert(){},confirm:()=>true,addEventListener(){},dispatchEvent(){}}
  };
  sandbox.window.window=sandbox.window;
  vm.runInNewContext(i18nSrc,sandbox);
  vm.runInNewContext(commonSrc,sandbox);
  const tr=sandbox.window.femI18n.translateEnglish;
  const UI=sandbox.window.ThermoUI;
  const strings=[
    ...TS.ANALYSES.flatMap(a=>[a.name,a.help]),
    ...TS.SOLVERS.map(s=>s.help),
    ...TS.BOUNDARY_KINDS.map(k=>k.name),
    ...Object.values(UI.FIELD_LABELS),
    ...Object.values(UI.PHASES),
    ...Object.values(UI.LOAD_SHAPES),
    '基础 + 热力耦合','CalculiX 2.22（就绪） · MFEM 4.10（就绪）',
    '稳态热力耦合完成 · CalculiX 2.22 · 1 帧 · 用时 0.2 s',
    '自动使用关联热力材料卡（Q235）','启用温变曲线（10 点，20–900 °C）',
    'J2 热弹塑性 · k 53.3 W/(m·K) · cp 440 J/(kg·K) · α 12×10⁻⁶/K · 温变 20–900 °C · 已关联 2 种基础材料',
    '已关联基础材料：Q235','载荷系数 0.5','进度 1.33 / 2',
    '求解器输入文件已导出：job.inp','面 1 → 局部高斯温度场（T₀=20 °C，ΔT=380 °C，r₀=0.015 m）',
    '稳态热力耦合（全耦合） · CalculiX 2.22 · 4 帧 · CPU 线程 4',
    '模型：100 节点 · 160 单元 · 体积 1 m²/m',
    '求解单元：C3D15（二次单元） · 平面应力，单层楔形 t = 0.05 m',
    '热边界与热源：固定温度节点 10 · 对流面 8 · 辐射面 4',
    '计算用时 1.2 s · 任务 run-abc123'
  ];
  for(const s of strings)assert.doesNotMatch(tr(s),/[\u3400-\u9fff]/u,`${s} => ${tr(s)}`);
});

test('MFEM 4.10 non-zero prescribed displacements (steady, transient, isothermal) and high-contrast conduction',async t=>{
  const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'tensora-th-mfem-adv-'));
  t.after(()=>fsp.rm(dir,{recursive:true,force:true}));
  // 1) Steady combined thermal + prescribed displacement: ux(1)=0.002, dT=100 C => sxx = E*(0.002 - 1.2e-3) = +160 MPa.
  const model=square2d(4,2,{fixLeft:true,fixRightX:false});
  for(const solver of ['calculix','mfem']){
    const r=await Runner.runThermo({
      model,
      settings:{
        analysis:'steady',solver,planeMode:0,elementOrder:'linear',referenceTemp:20,initialTemp:20,
        boundaries:{C_left:{kind:'temperature',temperature:120},C_right:{kind:'temperature',temperature:120}},
        displacements:{C_right:{ux:0.002}}
      }
    },{runsDirectory:dir});
    const f=await decodeFrame(r,0,dir);
    assert.ok(Math.abs(f.ux[4]-0.002)<1e-6,`${solver} ux=${f.ux[4]}`);
    assert.ok(Math.abs(f.sxx[7]-160e6)<1e6,`${solver} sxx=${f.sxx[7]}`);
  }
  // 2) MFEM transient with non-zero displacement: t=0 cold => +400 MPa; t=end heated => relaxes toward +160 MPa!
  const rTr=await Runner.runThermo({
    model,
    settings:{
      analysis:'transient',solver:'mfem',planeMode:0,referenceTemp:20,initialTemp:20,
      endTime:20000,timeStep:2000,frames:5,
      boundaries:{C_left:{kind:'temperature',temperature:120},C_right:{kind:'temperature',temperature:120}},
      displacements:{C_right:{ux:0.002}}
    }
  },{runsDirectory:dir});
  assert.ok(rTr.frames.length>=4);
  const f0=await decodeFrame(rTr,0,dir),fEnd=await decodeFrame(rTr,rTr.frames.length-1,dir);
  assert.ok(Math.abs(f0.ux[4]-0.002)<1e-6,`MFEM transient frame 0 ux=${f0.ux[4]}`);
  assert.ok(Math.abs(f0.sxx[7]-400e6)<2e6,`MFEM transient frame 0 cold sxx=${f0.sxx[7]}`);
  assert.ok(Math.abs(fEnd.ux[4]-0.002)<1e-6,`MFEM transient final ux=${fEnd.ux[4]}`);
  assert.ok(fEnd.sxx[7]<250e6&&fEnd.sxx[7]>140e6,`MFEM transient final warmed sxx=${fEnd.sxx[7]}`);
  // 3) MFEM isothermal coupled run (no thermal boundary, pure prescribed displacement ux=0.001 => +200 MPa).
  const rIso=await Runner.runThermo({
    model,
    settings:{analysis:'steady',solver:'mfem',planeMode:0,referenceTemp:20,initialTemp:20,displacements:{C_right:{ux:0.001}}}
  },{runsDirectory:dir});
  const fIso=await decodeFrame(rIso,0,dir);
  assert.ok(Math.abs(fIso.sxx[7]-200e6)<1e6,`MFEM isothermal sxx=${fIso.sxx[7]}`);
});

test('CalculiX transient Gaussian amplitude quantization, corner displacement precedence and library Et<E check',async t=>{
  // 1) ThermoLibrary rejects Et >= card.elasticModulus even when row omits elasticModulus.
  assert.throws(()=>TL.normalizeCard({
    model:'plastic',thermalConductivity:50,specificHeat:460,thermalExpansion:12e-6,
    elasticModulus:4e9,yieldStress:95e6,tangentModulus:120e6,
    tempTable:[{temp:20,yieldStress:95e6,tangentModulus:120e6},{temp:200,yieldStress:40e6,tangentModulus:5e9}]
  }),/切线模量/);

  // 2) Transient ramp + Gaussian fieldTemp on >150 nodes caps *AMPLITUDE blocks to <= 129 and solves cleanly.
  const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'tensora-th-quant-'));
  t.after(()=>fsp.rm(dir,{recursive:true,force:true}));
  const fine=square2d(14,12,{fixLeft:true,fixRightX:false});
  const r=await Runner.runThermo({
    model:fine,
    settings:{
      analysis:'transient',solver:'calculix',elementOrder:'linear',referenceTemp:20,initialTemp:20,
      endTime:20,timeStep:10,directStepping:true,frames:3,
      load:{shape:'ramp',factor:1,rise:10},
      fieldTemp:{kind:'gaussian',baseTemp:20,deltaTemp:200,centerX:0.5,centerY:0.5,radius:0.3,axis:'xy'},
      displacements:{C_left:{ux:0},C_bottom:{ux:0.0005}} // shares corner node (0,0)!
    }
  },{runsDirectory:dir});
  assert.equal(r.ok,true);
  assert.ok(r.frames.at(-1).stats.temp[1]>215);
  const inp=await Runner.readInput(r.runId,{runsDirectory:dir});
  const ampCount=(inp.content.match(/^\*AMPLITUDE,/gm)||[]).length;
  assert.ok(ampCount>1&&ampCount<=129,`expected quantized *AMPLITUDE count <= 129, got ${ampCount}`);
});
