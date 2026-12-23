'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const fsp=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const vm=require('node:vm');
const {spawn}=require('node:child_process');
const {setTimeout:delay}=require('node:timers/promises');

const ROOT=path.resolve(__dirname,'..');
const FluidLibrary=require('../fluid-library');
const ThermoLibrary=require('../thermo-library');
const CalcRules=require('../calculation-rules');
const FsiRunner=require('../fsi-runner');
const DynamicsRunner=require('../dynamics-runner');
const ThermoRunner=require('../thermo-runner');

const FLUIDS=JSON.parse(fs.readFileSync(path.join(ROOT,'fluids','library.json'),'utf8')).fluids;
const THERMOS=JSON.parse(fs.readFileSync(path.join(ROOT,'thermals','library.json'),'utf8')).materials;
const BASE_MATS=JSON.parse(fs.readFileSync(path.join(ROOT,'materials','materials.json'),'utf8')).materials;

// Helper: small 2D channel + solid block mesh (fluid [0,L]x[0,Hf], solid [x0,x1]x[-Hs,0])
function build2dChtMesh({nx=8,nyF=3,nyS=2,L=0.4,Hf=0.12,Hs=0.04,twoSolidLayers=false,clampBase=true}={}){
  const dx=L/nx,dyF=Hf/nyF,dyS=Hs/nyS;
  const i0=Math.round(nx*0.25),i1=Math.round(nx*0.75);
  const nodes=[],nodeAt=new Map();
  const addNode=(ix,iy)=>{
    const k=`${ix},${iy}`;
    if(nodeAt.has(k))return nodeAt.get(k);
    const id=nodes.length;
    const x=ix*dx,y=iy>=0?iy*dyF:iy*dyS;
    nodes.push([x,y]);nodeAt.set(k,id);return id;
  };
  const cells=[],cellRoles=[],cellMaterials=[];
  // Fluid cells
  for(let iy=0;iy<nyF;iy++){
    for(let ix=0;ix<nx;ix++){
      const a=addNode(ix,iy),b=addNode(ix+1,iy),c=addNode(ix+1,iy+1),d=addNode(ix,iy+1);
      cells.push([a,b,c],[a,c,d]);
      cellRoles.push('fluid','fluid');
      cellMaterials.push(null,null);
    }
  }
  // Solid cells (optionally split into 2 vertical material layers)
  for(let iy=-nyS;iy<0;iy++){
    const matId=twoSolidLayers&&iy===-nyS?'mat-chip':'mat-al';
    for(let ix=i0;ix<i1;ix++){
      const a=addNode(ix,iy),b=addNode(ix+1,iy),c=addNode(ix+1,iy+1),d=addNode(ix,iy+1);
      cells.push([a,b,c],[a,c,d]);
      cellRoles.push('solid','solid');
      cellMaterials.push(matId,matId);
    }
  }
  const fixed=new Array(nodes.length*2).fill(0);
  const segs={inlet:[],outlet:[],top:[],botL:[],botR:[],solidBase:[],solidL:[],solidR:[]};
  for(let iy=0;iy<nyF;iy++){
    segs.inlet.push([addNode(0,iy+1),addNode(0,iy)]);
    segs.outlet.push([addNode(nx,iy),addNode(nx,iy+1)]);
  }
  for(let ix=0;ix<nx;ix++){
    segs.top.push([addNode(ix+1,nyF),addNode(ix,nyF)]);
    if(ix<i0)segs.botL.push([addNode(ix,0),addNode(ix+1,0)]);
    else if(ix>=i1)segs.botR.push([addNode(ix,0),addNode(ix+1,0)]);
  }
  for(let ix=i0;ix<i1;ix++){
    const a=addNode(ix,-nyS),b=addNode(ix+1,-nyS);
    segs.solidBase.push([a,b]);
    if(clampBase){fixed[a*2]=1;fixed[a*2+1]=1;fixed[b*2]=1;fixed[b*2+1]=1;}
  }
  for(let iy=-nyS;iy<0;iy++){
    segs.solidL.push([addNode(i0,iy+1),addNode(i0,iy)]);
    segs.solidR.push([addNode(i1,iy),addNode(i1,iy+1)]);
  }
  const boundaries=Object.entries(segs).filter(([,f])=>f.length).map(([name,faces])=>({name,faces}));
  const materials={
    'mat-al':{name:'6063-T5 Aluminum',E:69e9,nu:0.33,density:2700,thermalConductivity:201,specificHeat:900,thermalExpansion:23.4e-6},
    ...(twoSolidLayers?{'mat-chip':{name:'Silicon Chip',E:160e9,nu:0.22,density:2329,thermalConductivity:148,specificHeat:710,thermalExpansion:2.6e-6}}:{})
  };
  return {dimension:2,nodes,cells,cellRoles,cellMaterials,materials,boundaries,fixed};
}

// Helper: small 2D clamped-clamped steel beam for thermal-dynamics & thermo handoff
function build2dBeamModel({nx=10,ny=2,L=1.0,H=0.04}={}){
  const dx=L/nx,dy=H/ny;
  const nodes=[],elements=[];
  for(let iy=0;iy<=ny;iy++){
    for(let ix=0;ix<=nx;ix++){
      const fix=ix===0||ix===nx;
      nodes.push({nodeNo:nodes.length+1,x:ix*dx,y:iy*dy,fixUx:fix,fixUy:fix,forceX:0,forceY:0});
    }
  }
  const id=(ix,iy)=>iy*(nx+1)+ix+1;
  for(let iy=0;iy<ny;iy++){
    for(let ix=0;ix<nx;ix++){
      const a=id(ix,iy),b=id(ix+1,iy),c=id(ix+1,iy+1),d=id(ix,iy+1);
      elements.push({elementNo:elements.length+1,node1:a,node2:b,node3:c,materialNo:1,elasticModulus:206e9,poissonRatio:0.3});
      elements.push({elementNo:elements.length+1,node1:a,node2:c,node3:d,materialNo:1,elasticModulus:206e9,poissonRatio:0.3});
    }
  }
  const leftFaces=[],rightFaces=[];
  for(let iy=0;iy<ny;iy++){
    leftFaces.push([id(0,iy)-1,id(0,iy+1)-1]);
    rightFaces.push([id(nx,iy)-1,id(nx,iy+1)-1]);
  }
  const materials=[{
    materialNo:1,id:'mat-q235-steel',name:'Q235 Steel',elasticModulus:206e9,poissonRatio:0.3,density:7850,
    thermalConductivity:50,specificHeat:460,thermalExpansion:12
  }];
  return {nodes,elements,materials,boundaries:[{id:'left',faces:leftFaces},{id:'right',faces:rightFaces}],elementRegions:elements.map(()=>'R1')};
}

// Helper: tiny 3D structured hex->5-tet mesh (for 3D CHT/FTSI and 3D thermo-modal)
function build3dTetBox({nx=2,ny=2,nz=2,Lx=0.2,Ly=0.1,Lz=0.1,volOf=()=>1}={}){
  const nodes=[],tets=[],tetVolumes=[];
  const idx=(i,j,k)=>(k*(ny+1)+j)*(nx+1)+i;
  for(let k=0;k<=nz;k++)for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
    nodes.push([i*Lx/nx,j*Ly/ny,k*Lz/nz]);
  }
  const addHex=(i,j,k,vol)=>{
    const c=[idx(i,j,k),idx(i+1,j,k),idx(i+1,j+1,k),idx(i,j+1,k),
      idx(i,j,k+1),idx(i+1,j,k+1),idx(i+1,j+1,k+1),idx(i,j+1,k+1)];
    const parity=(i+j+k)&1;
    const split=parity===0
      ?[[c[0],c[1],c[3],c[4]],[c[1],c[2],c[3],c[6]],[c[1],c[4],c[5],c[6]],[c[3],c[4],c[6],c[7]],[c[1],c[3],c[4],c[6]]]
      :[[c[0],c[1],c[2],c[5]],[c[0],c[2],c[3],c[7]],[c[0],c[4],c[5],c[7]],[c[2],c[5],c[6],c[7]],[c[0],c[2],c[5],c[7]]];
    for(const t of split){
      // Ensure positive signed volume
      const a=nodes[t[0]],b=nodes[t[1]],d=nodes[t[2]],e=nodes[t[3]];
      const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[d[0]-a[0],d[1]-a[1],d[2]-a[2]],w=[e[0]-a[0],e[1]-a[1],e[2]-a[2]];
      const det=u[0]*(v[1]*w[2]-v[2]*w[1])-u[1]*(v[0]*w[2]-v[2]*w[0])+u[2]*(v[0]*w[1]-v[1]*w[0]);
      tets.push(det>=0?t:[t[0],t[2],t[1],t[3]]);
      tetVolumes.push(vol);
    }
  };
  for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)addHex(i,j,k,volOf(i,j,k));

  // Extract exterior faces grouped by plane + volume
  const fMap=new Map();
  const F=[[0,2,1],[0,1,3],[1,2,3],[2,0,3]];
  tets.forEach((t,ti)=>{
    for(const [a,b,c] of F){
      const tri=[t[a],t[b],t[c]],key=[...tri].sort((x,y)=>x-y).join(',');
      if(!fMap.has(key))fMap.set(key,{tri,vol:tetVolumes[ti],count:1});
      else fMap.get(key).count++;
    }
  });
  const bySurf=new Map();
  const addSurf=(id,tri)=>{if(!bySurf.has(id))bySurf.set(id,[]);bySurf.get(id).push(tri);};
  for(const {tri,vol,count} of fMap.values()){
    if(count!==1)continue;
    const pts=tri.map(n=>nodes[n]);
    const avg=d=>(pts[0][d]+pts[1][d]+pts[2][d])/3;
    const eps=1e-9;
    let sid=null;
    if(avg(0)<eps)sid=vol*10+1;        // x=0
    else if(avg(0)>Lx-eps)sid=vol*10+2; // x=Lx
    else if(avg(2)<eps)sid=vol*10+3;    // z=0
    else if(avg(2)>Lz-eps)sid=vol*10+4; // z=Lz
    else if(avg(1)<eps)sid=vol*10+5;    // y=0
    else if(avg(1)>Ly-eps)sid=vol*10+6; // y=Ly
    if(sid!=null)addSurf(sid,tri);
  }
  const surfaces=[...bySurf.entries()].map(([id,triangles])=>({id,triangles}));
  const volumes=[...new Set(tetVolumes)].map(id=>({id}));
  return {nodes,tets,tetVolumes,surfaces,volumes};
}

// ------------------------------------------------------------------ 1. Libraries & rules
test('upgraded fluid, thermo and base material libraries support multiphysics coupling',()=>{
  assert.equal(FLUIDS.length,20);
  const cats=new Set(FLUIDS.map(f=>f.category));
  for(const c of ['water','gas','thermal_oil','coolant','liquid_metal'])assert.ok(cats.has(c),`missing fluid category ${c}`);
  const normLib=FluidLibrary.normalize({version:1,revision:1,fluids:FLUIDS});
  assert.equal(normLib.fluids.length,20);
  for(const f of FLUIDS){
    const n=FluidLibrary.entry(f);
    const tp=FluidLibrary.thermalProps(n);
    assert.equal(tp.hasThermal,true,`${f.id} should have thermal properties`);
    assert.ok(tp.prandtl>0&&Number.isFinite(tp.prandtl),`${f.id} Prandtl invalid`);
    assert.ok(tp.nu>0&&tp.alpha>0,`${f.id} nu/alpha invalid`);
  }
  // Backward compatibility: legacy 'liquid' category still normalizes
  const legacy=FluidLibrary.entry({id:'legacy-1',name:'Legacy Liquid',category:'liquid',model:'incompressible',density:1000,viscosity:0.001});
  assert.equal(legacy.category,'liquid');

  assert.ok(THERMOS.length>=39);
  const normTh=ThermoLibrary.normalize({version:1,revision:1,materials:THERMOS});
  const heatsinkCards=normTh.materials.filter(m=>m.category==='heatsink');
  assert.ok(heatsinkCards.length>=5);
  for(const m of heatsinkCards)assert.ok(ThermoLibrary.entry(m).card.thermalConductivity>0);

  assert.ok(BASE_MATS.length>=29);
  const al6063=BASE_MATS.find(m=>m.id==='mat-al-6063-t5');
  assert.ok(al6063);
  assert.equal(al6063.category,'heatsink');
  assert.equal(al6063.thermoMaterialId,'thermo-al6063-t5-heatsink');
  assert.equal(al6063.dynamicsMaterialId,'dyn-al6063-t5');
  assert.equal(al6063.deformationMaterialId,'def-al-6063-t5');
  assert.equal(al6063.blastMaterialId,'blast-al-6063-t5');
});

test('multiphysics preflight rules validate CHT, buoyancy and thermal pre-stressed dynamics',()=>{
  const air=FLUIDS.find(f=>f.id==='fluid-air-20c-low-speed');
  const water=FLUIDS.find(f=>f.id==='fluid-water-20c');
  // Pure CHT does NOT require mechanical restraints
  const chtOk=CalcRules.checkFsi({dimension:2,engine:'cht',analysis:'steady',turbulence:'none',fluid:air,speed:1.5,length:0.1,inlets:1,outlets:1,farfields:0,hasRestraints:false,buoyancy:false,hasSolidThermalBc:true});
  assert.equal(chtOk.some(f=>f.code==='fsi.restraint'),false);
  assert.equal(chtOk.filter(f=>f.level==='error').length,0);
  // Natural convection allows zero inlets for gases
  const buoyGas=CalcRules.checkFsi({dimension:2,engine:'cht',analysis:'steady',turbulence:'none',fluid:air,speed:0,length:0.1,inlets:0,outlets:0,farfields:0,hasRestraints:false,buoyancy:true,hasSolidThermalBc:true});
  assert.equal(buoyGas.filter(f=>f.level==='error').length,0);
  // Buoyancy with water triggers warning
  const buoyLiq=CalcRules.checkFsi({dimension:2,engine:'cht',analysis:'steady',turbulence:'none',fluid:water,speed:0,length:0.1,inlets:0,outlets:0,farfields:0,hasRestraints:false,buoyancy:true,hasSolidThermalBc:true});
  assert.ok(buoyLiq.some(f=>f.code==='fsi.cht.buoyancyLiquid'));
  // Missing fluid thermal properties errors in CHT
  const noThermal=CalcRules.checkFsi({dimension:2,engine:'cht',analysis:'steady',turbulence:'none',fluid:{name:'X',category:'water',model:'incompressible',density:1000,viscosity:0.001},speed:1,length:0.1,inlets:1,outlets:1,farfields:0,hasRestraints:true});
  assert.ok(noThermal.some(f=>f.code==='fsi.cht.fluidThermal'));
  // Dynamics thermal prestress rejects explicit
  const dynExp=CalcRules.checkDynamics({dimension:2,analysis:'explicit',mesh:true,restraints:true,loads:0,materials:[{name:'Steel',elasticModulus:200,density:7850}],settings:{thermalPrestress:{enabled:true},explicitLoads:false},velocities:[[1,0,0]]});
  assert.ok(dynExp.some(f=>f.code==='dynamics.thermal.explicit'));
});

test('boundary-layer analyzer computes delta_T, delta_u, wall heat flux and local h',()=>{
  const code=fs.readFileSync(path.join(ROOT,'src','core','multiphysics-couplings.js'),'utf8');
  const sandbox={window:{dispatchEvent:()=>{}},document:{getElementById:()=>null,querySelectorAll:()=>[]},CustomEvent:class{constructor(t,d){this.type=t;this.detail=d;}}};
  vm.runInNewContext(code,sandbox);
  const {analyzeBoundaryLayer}=sandbox.window.tensoraMultiphysics;
  // Synthetic laminar thermal + velocity boundary layer: Tw=80 C, Tinf=20 C, delta=0.01 m
  const samples=[];
  for(let i=0;i<=50;i++){
    const s=i*0.001;
    const eta=Math.min(1,s/0.01);
    const temp=20+60*(1-eta)*(1-eta);
    const vmag=2.0*(2*eta-eta*eta);
    samples.push({s,temp,vmag,role:'fluid'});
  }
  const bl=analyzeBoundaryLayer(samples,0.0257);
  assert.ok(bl);
  assert.equal(bl.Tw,80);
  assert.equal(bl.Tinf,20);
  assert.ok(bl.deltaT>0.007&&bl.deltaT<0.0105,`deltaT=${bl.deltaT}`);
  assert.ok(bl.deltaU>0.007&&bl.deltaU<0.0105,`deltaU=${bl.deltaU}`);
  assert.ok(bl.qw>0&&bl.hLocal>0);
});

// ------------------------------------------------------------------ 2. SU2 2D CHT (steady, transient, buoyancy)
test('2D steady forced-convection CHT via SU2 8.6.0 resolves thermal boundary layer and cooling KPIs',async()=>{
  const model=build2dChtMesh({nx:8,nyF:3,nyS:2,clampBase:false});
  const air=FLUIDS.find(f=>f.id==='fluid-air-20c-low-speed');
  const res=await FsiRunner.runFsi({
    model,fluid:air,
    settings:{
      engine:'cht',analysis:'steady',turbulence:'none',flowFirstOrder:true,
      outerIterations:18,fluidIterations:30,solidIterations:20,threads:2,
      fluidInitialTemp:20,solidInitialTemp:60,referenceTemp:20,
      boundaries:{
        inlet:{kind:'inlet',velocity:1.5,temperature:20},
        outlet:{kind:'outlet',pressure:0},
        top:{kind:'slip'},botL:{kind:'wall'},botR:{kind:'wall'}
      },
      solidThermalBoundaries:{solidBase:{kind:'temperature',temperature:100}}
    }
  });
  assert.equal(res.ok,true);
  assert.equal(res.coupling,'fsi-thermo');
  assert.equal(res.engine,'cht');
  assert.ok(res.fields.includes('temperature'));
  assert.ok(res.fields.includes('qmag'));
  assert.ok(res.fields.includes('htc'));
  assert.ok(res.thermal.fluidTmax>20.2,`expected downstream fluid heating, got fluidTmax=${res.thermal.fluidTmax}`);
  assert.ok(res.thermal.solidTmax>90&&res.thermal.solidTmax<=101,`solidTmax=${res.thermal.solidTmax}`);
  assert.ok(res.thermal.interfaceHeatRate>0,`interfaceHeatRate=${res.thermal.interfaceHeatRate}`);
  assert.ok(res.thermal.meanHtc>0&&res.thermal.meanNusselt>0);
});

test('2D unsteady transient CHT via SU2 8.6.0 produces multi-frame temperature evolution',async()=>{
  const model=build2dChtMesh({nx:6,nyF:2,nyS:2,clampBase:false});
  const air=FLUIDS.find(f=>f.id==='fluid-air-20c-low-speed');
  const res=await FsiRunner.runFsi({
    model,fluid:air,
    settings:{
      engine:'cht',analysis:'transient',turbulence:'none',flowFirstOrder:true,
      timeStep:0.05,steps:4,frames:3,outerIterations:6,fluidIterations:15,solidIterations:15,threads:2,
      fluidInitialTemp:20,solidInitialTemp:40,referenceTemp:20,
      boundaries:{
        inlet:{kind:'inlet',velocity:1.0,temperature:20},
        outlet:{kind:'outlet',pressure:0},
        top:{kind:'slip'},botL:{kind:'wall'},botR:{kind:'wall'}
      },
      solidThermalBoundaries:{solidBase:{kind:'temperature',temperature:90}}
    }
  });
  assert.equal(res.ok,true);
  assert.ok(res.frames.length>=2,`expected >=2 transient frames, got ${res.frames.length}`);
  assert.ok(Number.isFinite(res.frames.at(-1).thermal.solidTmax));
});

test('2D natural-convection buoyancy CHT via SU2 8.6.0 (variable ideal-gas density)',async()=>{
  // 3 cm enclosed air cavity (laminar Ra ~ 1.7e5) with heated solid block on bottom
  const model=build2dChtMesh({nx:8,nyF:4,nyS:2,L:0.04,Hf:0.03,Hs:0.01,clampBase:false});
  const air=FLUIDS.find(f=>f.id==='fluid-air-20c-low-speed');
  const res=await FsiRunner.runFsi({
    model,fluid:air,
    settings:{
      engine:'cht',analysis:'steady',turbulence:'none',buoyancy:true,flowFirstOrder:true,
      outerIterations:20,fluidIterations:35,solidIterations:20,threads:2,
      fluidInitialTemp:20,solidInitialTemp:50,referenceTemp:20,
      boundaries:{
        inlet:{kind:'wall',thermalKind:'temperature',temperature:20},
        outlet:{kind:'wall',thermalKind:'temperature',temperature:20},
        top:{kind:'wall',thermalKind:'temperature',temperature:20},
        botL:{kind:'wall'},botR:{kind:'wall'}
      },
      solidThermalBoundaries:{solidBase:{kind:'temperature',temperature:80}}
    }
  });
  assert.equal(res.ok,true);
  assert.equal(res.meta.buoyancy,true);
  assert.ok(res.thermal.fluidTmin>=15&&res.thermal.fluidTmax<=82,`bounded buoyancy temp [${res.thermal.fluidTmin}, ${res.thermal.fluidTmax}]`);
  assert.ok(res.frames[0].stats.vmag[1]>1e-4,'expected buoyancy-driven convective flow');
  assert.ok(res.frames[0].stats.density[1]>res.frames[0].stats.density[0],'expected variable density across hot/cold air');
});

// ------------------------------------------------------------------ 3. 2D Multi-material 3-Field FTSI
test('2D multi-material 3-field FTSI (SU2 CHT + CalculiX 2.22) solves silicon+heatsink cooling and CTE-mismatch stress',async()=>{
  const model=build2dChtMesh({nx:8,nyF:3,nyS:2,twoSolidLayers:true,clampBase:true});
  const water=FLUIDS.find(f=>f.id==='fluid-water-20c');
  const res=await FsiRunner.runFsi({
    model,fluid:water,
    settings:{
      engine:'ftsi',analysis:'steady',plane:'stress',turbulence:'none',flowFirstOrder:true,
      elementOrder:'linear',includeFluidLoads:true,
      outerIterations:30,fluidIterations:30,solidIterations:25,threads:2,
      fluidInitialTemp:20,solidInitialTemp:60,referenceTemp:20,
      boundaries:{
        inlet:{kind:'inlet',velocity:0.5,temperature:20},
        outlet:{kind:'outlet',pressure:0},
        top:{kind:'slip'},botL:{kind:'wall'},botR:{kind:'wall'}
      },
      solidThermalBoundaries:{solidBase:{kind:'temperature',temperature:100}}
    }
  });
  assert.equal(res.ok,true);
  assert.equal(res.engine,'ftsi');
  assert.equal(res.meta.solidZones,2,'expected 2 distinct solid CHT zones');
  assert.ok(res.thermal.solidTmax>95&&res.thermal.solidTmax<=101,`solidTmax=${res.thermal.solidTmax}`);
  assert.ok(res.thermal.interfaceHeatRate>100,`interfaceHeatRate=${res.thermal.interfaceHeatRate}`);
  assert.ok(res.fields.includes('vm')&&res.fields.includes('umag')&&res.fields.includes('eth'));
  assert.ok(res.frames[0].stats.vm[1]>1e6,`expected significant CTE-mismatch + fluid stress, got ${res.frames[0].stats.vm[1]}`);
  assert.ok(res.frames[0].stats.umag[1]>0);
});

// ------------------------------------------------------------------ 4. 3D CHT / FTSI (tiny mesh)
test('3D FTSI (SU2 8.6.0 3D CHT + CalculiX 2.22) solves fluid-solid cooling and stress on a tiny 3D mesh',async()=>{
  // Box [0,0.2]x[0,0.08]x[0,0.12]: z<0.04 is solid (vol 1), z>=0.04 is fluid (vol 2)
  const mesh=build3dTetBox({nx:2,ny:1,nz:3,Lx:0.2,Ly:0.08,Lz:0.12,volOf:(_i,_j,k)=>k===0?1:2});
  const solid={
    mesh,
    settings:{
      materials:[{id:'mat-al-6063-t5',name:'6063-T5 Aluminum',elasticModulus:69,poissonRatio:0.33,density:2700,thermalConductivity:201,specificHeat:900,thermalExpansion:23.4}],
      volumeMaterials:{'1':'mat-al-6063-t5'},
      conditions:[{type:'fixed',surface:13,axes:{x:true,y:true,z:true}}] // z=0 bottom face of vol 1
    }
  };
  const air=FLUIDS.find(f=>f.id==='fluid-air-20c-low-speed');
  const res=await FsiRunner.runFsi({
    solid,fluid:air,
    settings:{
      engine:'ftsi',analysis:'steady',turbulence:'none',flowFirstOrder:true,elementOrder:'linear',
      outerIterations:12,fluidIterations:25,solidIterations:20,threads:2,
      fluidInitialTemp:20,solidInitialTemp:50,referenceTemp:20,
      volumeRoles:{'1':'solid','2':'fluid'},
      boundaries:{
        S21:{kind:'inlet',velocity:1.5,temperature:20}, // vol 2 x=0
        S22:{kind:'outlet',pressure:0},                  // vol 2 x=Lx
        S24:{kind:'slip'},S25:{kind:'slip'},S26:{kind:'slip'}
      },
      solidThermalBoundaries:{S13:{kind:'temperature',temperature:90}} // vol 1 z=0
    }
  });
  assert.equal(res.ok,true);
  assert.equal(res.dimension,3);
  assert.equal(res.engine,'ftsi');
  assert.ok(res.thermal.solidTmax>75&&res.thermal.solidTmax<=91,`3D solidTmax=${res.thermal.solidTmax}`);
  assert.ok(res.thermal.interfaceHeatRate>0,`3D Q=${res.thermal.interfaceHeatRate}`);
  assert.ok(res.frames[0].stats.vm[1]>1e5,`3D thermal-fluid stress=${res.frames[0].stats.vm[1]}`);
});

// ------------------------------------------------------------------ 5. 2D Thermal Pre-stressed Modal, Buckling & Thermo-Run Handoff
test('2D thermal pre-stressed modal captures heating softening, cooling stiffening and thermal buckling via CalculiX 2.22',async()=>{
  const model=build2dBeamModel({nx:10,ny:2});
  const base={analysis:'modal',planeMode:0,elementOrder:'linear',modes:4,threads:2};

  // Heated +40 C with cold baseline comparison
  const hot=await DynamicsRunner.runDynamics({
    model,
    settings:{...base,thermalPrestress:{enabled:true,source:'uniform',referenceTemp:20,targetTemp:60,compareCold:true}}
  });
  assert.equal(hot.ok,true);
  assert.equal(hot.coupling,'thermo-dynamics');
  const m1Hot=hot.modes.find(m=>!m.rigid);
  assert.ok(m1Hot.coldFrequency>0&&m1Hot.frequency<m1Hot.coldFrequency,`heating should reduce f1: ${m1Hot.frequency} vs ${m1Hot.coldFrequency}`);
  assert.ok(m1Hot.frequencyShiftPct<-0.2,`expected negative shift, got ${m1Hot.frequencyShiftPct}%`);
  assert.ok(hot.thermalPrestress.prestressVmMax>5e7);

  // Cooled -40 C raises f1 (tensile geometric stiffening)
  const cold=await DynamicsRunner.runDynamics({
    model,
    settings:{...base,thermalPrestress:{enabled:true,source:'uniform',referenceTemp:20,targetTemp:-20,compareCold:false}}
  });
  const m1Cold=cold.modes.find(m=>!m.rigid);
  assert.ok(m1Cold.frequency>m1Hot.coldFrequency,`cooling should stiffen f1: ${m1Cold.frequency} vs ${m1Hot.coldFrequency}`);

  // Extreme heating triggers thermal buckling detection on thin clamped beam (quadratic elements avoid shear locking)
  const thinModel=build2dBeamModel({nx:10,ny:2,L:1.0,H:0.015});
  const buckled=await DynamicsRunner.runDynamics({
    model:thinModel,
    settings:{...base,elementOrder:'quadratic',thermalPrestress:{enabled:true,source:'uniform',referenceTemp:20,targetTemp:150,compareCold:false}}
  });
  assert.equal(buckled.ok,true);
  assert.equal(buckled.thermalPrestress.buckled,true,'expected thermal buckling detection on thin heated clamped beam');
});

test('2D Thermo-mechanical run hands off non-uniform temperature field into pre-stressed Dynamics',async()=>{
  const model=build2dBeamModel({nx:10,ny:2});
  const thermo=await ThermoRunner.runThermo({
    model,
    settings:{
      analysis:'thermal',solver:'calculix',thermalMode:'steady',elementOrder:'linear',threads:2,
      referenceTemp:20,initialTemp:20,
      boundaries:{left:{kind:'temperature',temperature:20},right:{kind:'temperature',temperature:140}}
    }
  });
  assert.equal(thermo.ok,true);
  assert.ok(thermo.runId);

  const dyn=await DynamicsRunner.runDynamics({
    model,
    settings:{
      analysis:'modal',planeMode:0,elementOrder:'linear',modes:3,threads:2,
      thermalPrestress:{enabled:true,source:'thermo-run',thermoRunId:thermo.runId,thermoFrameIndex:0,referenceTemp:20,compareCold:true}
    }
  });
  assert.equal(dyn.ok,true);
  assert.ok(dyn.thermalPrestress.tempMin>=19&&dyn.thermalPrestress.tempMin<=21);
  assert.ok(dyn.thermalPrestress.tempMax>=139&&dyn.thermalPrestress.tempMax<=141);
  const m1=dyn.modes.find(m=>!m.rigid);
  assert.ok(m1.frequency<m1.coldFrequency,'non-uniform heating should soften fundamental frequency');
  // The same number of nodes on a different beam must not reuse the thermal field.
  await assert.rejects(DynamicsRunner.runDynamics({
    model:build2dBeamModel({nx:10,ny:2,L:2.75}),
    settings:{analysis:'modal',thermalPrestress:{enabled:true,source:'thermo-run',thermoRunId:thermo.runId}}
  }),/网格.*不一致/);
});

// ------------------------------------------------------------------ 6. 3D Thermal Pre-stressed Modal
test('3D thermal pre-stressed modal via CalculiX 2.22 captures frequency shift on a tiny 3D bar',async()=>{
  const mesh=build3dTetBox({nx:6,ny:1,nz:1,Lx:0.8,Ly:0.04,Lz:0.04});
  const solid={
    mesh,
    settings:{
      materials:[{id:'mat-q235-steel',name:'Q235 Steel',elasticModulus:206,poissonRatio:0.3,density:7850,thermalConductivity:50,specificHeat:460,thermalExpansion:12}],
      volumeMaterials:{'1':'mat-q235-steel'},
      conditions:[
        {type:'fixed',surface:11,axes:{x:true,y:true,z:true}},
        {type:'fixed',surface:12,axes:{x:true,y:true,z:true}}
      ]
    }
  };
  const res=await DynamicsRunner.runDynamics({
    solid,
    settings:{
      analysis:'modal',elementOrder:'linear',modes:3,threads:2,
      thermalPrestress:{enabled:true,source:'uniform',referenceTemp:20,targetTemp:70,compareCold:true}
    }
  });
  assert.equal(res.ok,true);
  assert.equal(res.dimension,3);
  const m1=res.modes.find(m=>!m.rigid);
  assert.ok(m1.coldFrequency>0&&m1.frequency<m1.coldFrequency,`3D heating should reduce f1: ${m1.frequency} vs ${m1.coldFrequency}`);
});

test('2D thermal pre-stressed harmonic, modal-transient, direct-transient and thermo-boundaries (NDTEMP) all solve cleanly via CalculiX 2.22',async t=>{
  const runsDirectory=await fsp.mkdtemp(path.join(os.tmpdir(),'tensora-dyn-tp-all-'));
  t.after(()=>fsp.rm(runsDirectory,{recursive:true,force:true,maxRetries:3}).catch(()=>{}));
  const model=build2dBeamModel({nx:4,ny:1,L:1.0,H:0.05});
  // Apply transverse load at midspan top node for harmonic & transient excitation
  const midTop=model.nodes.find(n=>Math.abs(n.x-0.5)<1e-6&&Math.abs(n.y-0.05)<1e-6);
  midTop.forceY=-100;
  // Attach left & right boundary edges for thermo-boundaries test
  const leftNodes=model.nodes.map((n,i)=>({n,i})).filter(x=>Math.abs(x.n.x)<1e-6).map(x=>x.i);
  const rightNodes=model.nodes.map((n,i)=>({n,i})).filter(x=>Math.abs(x.n.x-1.0)<1e-6).map(x=>x.i);
  model.boundaries=[
    {id:'C_left',faces:[[leftNodes[0],leftNodes[1]]]},
    {id:'C_right',faces:[[rightNodes[0],rightNodes[1]]]}
  ];

  // 1. Thermal pre-stressed harmonic (*STEP,PERTURBATION on both *FREQUENCY & *STEADY STATE DYNAMICS)
  const harm=await DynamicsRunner.runDynamics({
    model,
    settings:{
      analysis:'harmonic',planeMode:0,elementOrder:'quadratic',
      freqMin:10,freqMax:300,freqPoints:3,dampingRatio:0.02,harmonicModes:4,threads:2,
      thermalPrestress:{enabled:true,source:'uniform',referenceTemp:20,targetTemp:50}
    }
  },{runsDirectory});
  assert.equal(harm.ok,true);
  assert.equal(harm.completed,true,`harmonic failed: ${harm.termination?.message}`);
  assert.ok(harm.frames.length>=3,`expected >=3 harmonic frames, got ${harm.frames.length}`);
  assert.ok(harm.thermalPrestress.prestressVmMax>1e7,'harmonic thermal pre-stress should be nonzero');

  // 2. Thermal pre-stressed modal transient (*MODAL DYNAMIC + timeOffset subtraction)
  const modDyn=await DynamicsRunner.runDynamics({
    model,
    settings:{
      analysis:'transient',transientMethod:'modal',transientModes:4,planeMode:0,elementOrder:'quadratic',
      endTime:0.01,timeStep:0.002,frames:6,rayleighAlpha:1,rayleighBeta:1e-5,
      load:{shape:'step',factor:1},threads:2,
      thermalPrestress:{enabled:true,source:'uniform',referenceTemp:20,targetTemp:50}
    }
  },{runsDirectory});
  assert.equal(modDyn.ok,true);
  assert.equal(modDyn.completed,true,`modal transient failed: ${modDyn.termination?.message}`);
  assert.equal(modDyn.frames[0].value,0,'t=0 initial frame');
  assert.ok(Math.abs(modDyn.frames.at(-1).value-0.01)<1e-4,`endTime should be 0.01 s (not 1.01 s), got ${modDyn.frames.at(-1).value}`);

  // 3. Thermal pre-stressed direct transient (*DYNAMIC,DIRECT + Step 1 S,ENER + pre-stressed t=0 + timeOffset)
  const dirDyn=await DynamicsRunner.runDynamics({
    model,
    settings:{
      analysis:'transient',transientMethod:'direct',planeMode:0,elementOrder:'quadratic',
      endTime:0.01,timeStep:0.002,frames:6,rayleighAlpha:1,rayleighBeta:1e-5,
      load:{shape:'step',factor:1},threads:2,
      thermalPrestress:{enabled:true,source:'uniform',referenceTemp:20,targetTemp:50}
    }
  },{runsDirectory});
  assert.equal(dirDyn.ok,true);
  assert.equal(dirDyn.completed,true,`direct transient failed: ${dirDyn.termination?.message}`);
  assert.equal(dirDyn.frames[0].value,0);
  assert.ok(dirDyn.frames[0].stats.vm[1]>1e7,'direct transient t=0 frame should carry static thermal pre-stress');
  assert.ok(Math.abs(dirDyn.frames.at(-1).value-0.01)<1e-4,`direct endTime should be 0.01 s, got ${dirDyn.frames.at(-1).value}`);

  // 4. Thermal pre-stressed modal from thermo-boundaries verifying NDTEMP capture (20..80 C)
  const thBdr=await DynamicsRunner.runDynamics({
    model,
    settings:{
      analysis:'modal',planeMode:0,elementOrder:'quadratic',modes:3,threads:2,
      thermalPrestress:{
        enabled:true,source:'thermo-boundaries',referenceTemp:20,compareCold:true,
        boundaries:{C_left:{kind:'temperature',temperature:20},C_right:{kind:'temperature',temperature:80}}
      }
    }
  },{runsDirectory});
  assert.equal(thBdr.ok,true);
  assert.equal(thBdr.completed,true);
  assert.ok(Math.abs(thBdr.thermalPrestress.tempMin-20)<0.5,`NDTEMP min should be ~20 C, got ${thBdr.thermalPrestress.tempMin}`);
  assert.ok(Math.abs(thBdr.thermalPrestress.tempMax-80)<0.5,`NDTEMP max should be ~80 C, got ${thBdr.thermalPrestress.tempMax}`);
  const m1=thBdr.modes.find(m=>!m.rigid);
  assert.ok(m1.coldFrequency>0&&m1.frequency<m1.coldFrequency,'non-uniform heating from thermo-boundaries should soften f1');
});

test('ideal-gas fluid card with buoyancy routes cleanly to variable-density INC_IDEAL_GAS in SU2 CHT',()=>{
  const Cht=require('../fsi-cht');
  const model=build2dChtMesh({nx:4,nyF:2,nyS:1,L:0.06,Hf:0.03,Hs:0.015,clampBase:false});
  const idealAir=FLUIDS.find(f=>f.model==='idealgas');
  assert.ok(idealAir,'bundled library has idealgas fluid');
  const built=Cht.buildChtInputs(model,{
    engine:'cht',analysis:'steady',buoyancy:true,fluidInitialTemp:20,solidInitialTemp:60,
    outerIterations:5,fluidIterations:10,solidIterations:10,
    boundaries:{inlet:{kind:'wall',thermalKind:'temperature',temperature:20},outlet:{kind:'wall',thermalKind:'temperature',temperature:20}},
    solidThermalBoundaries:{solid_base:{kind:'temperature',temperature:70}}
  },idealAir);
  assert.match(built.files['config_flow.cfg'],/SOLVER= INC_NAVIER_STOKES/);
  assert.match(built.files['config_flow.cfg'],/FLUID_MODEL= INC_IDEAL_GAS/);
  assert.match(built.files['config_flow.cfg'],/BODY_FORCE= YES/);
});

// ------------------------------------------------------------------ 7. Headless Browser UI E2E smoke test
const browserCandidates=[
  process.env.TENSORA_TEST_BROWSER,
  path.join(ROOT,'browser','chrome-win64','chrome.exe'),
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
].filter(Boolean);
const chromeExe=browserCandidates.find(p=>fs.existsSync(p))||'';
function killTree(pid){
  if(!pid)return;
  if(process.platform==='win32'){
    try{require('node:child_process').execFileSync(path.join(process.env.SystemRoot||'C:\\Windows','System32','taskkill.exe'),['/F','/T','/PID',String(pid)],{windowsHide:true,stdio:'ignore'});}catch{}
  }else{
    try{process.kill(pid,'SIGKILL');}catch{}
  }
}

test('headless browser UI E2E verifies 1-tap multiphysics scenarios, demos, upgraded libraries and EN/ZH toggle',
  {skip:!fs.existsSync(chromeExe),timeout:120000},async t=>{
  const work=await fsp.mkdtemp(path.join(os.tmpdir(),'tensora-mp-ui-'));
  // Node runs after hooks in registration order. Close the browser before
  // removing its profile, otherwise Windows can keep retrying locked files.
  let browserProcess, socket;
  t.after(async()=>{
    socket?.close();
    if(browserProcess?.exitCode===null)killTree(browserProcess.pid);
    await delay(300);
    await fsp.rm(work,{recursive:true,force:true,maxRetries:3}).catch(()=>{});
  });
  const server=spawn(process.execPath,['server.js'],{
    cwd:ROOT,windowsHide:true,
    env:{...process.env,PORT:'0',FEM_OPEN_BROWSER:'0',TENSORA_RECOVERY_DIR:path.join(work,'recovery')}
  });
  const serverClosed=new Promise(resolve=>server.once('close',resolve));
  t.after(async()=>{killTree(server.pid);await Promise.race([serverClosed,delay(2000)]);});
  const url=await new Promise((resolve,reject)=>{
    let out='';
    server.stdout.on('data',c=>{out+=c;const m=out.match(/http:\/\/127\.0\.0\.1:\d+\//);if(m)resolve(m[0]);});
    server.once('error',reject);server.once('exit',code=>reject(Error('server exit '+code)));
  });

  const profileDir=path.join(work,'profile');
  browserProcess=spawn(chromeExe,[
    '--headless=new','--no-first-run','--no-default-browser-check','--no-proxy-server',
    '--use-gl=angle','--use-angle=swiftshader',
    '--disable-background-networking','--window-size=1500,1000',
    '--remote-debugging-address=127.0.0.1','--remote-debugging-port=0',
    `--user-data-dir=${profileDir}`,url
  ],{windowsHide:true,stdio:'ignore'});
  const portFile=path.join(profileDir,'DevToolsActivePort');
  let port=null;
  for(let i=0;i<100;i++){
    try{const p=Number((await fsp.readFile(portFile,'utf8')).trim().split(/\r?\n/)[0]);if(p>0){port=p;break;}}catch{}
    await delay(100);
  }
  assert.ok(port,'DevToolsActivePort not opened');
  let target=null;
  for(let i=0;i<80;i++){
    try{
      const list=await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target=list.find(x=>x.type==='page'&&x.url.startsWith(url));
      if(target)break;
    }catch{}
    await delay(100);
  }
  assert.ok(target,'CDP page target not found');
  const ws=socket=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
  let seq=0;const pending=new Map(),errors=[];
  ws.onmessage=ev=>{
    const msg=JSON.parse(ev.data);
    if(msg.id&&pending.has(msg.id)){
      const {resolve,reject}=pending.get(msg.id);pending.delete(msg.id);
      if(msg.error)reject(Error(msg.error.message));else resolve(msg.result);
    }else if(msg.method==='Runtime.exceptionThrown'){
      const d=msg.params.exceptionDetails;
      errors.push(`${d?.url||''}:${d?.lineNumber||0} ${d?.exception?.description||d?.text}`);
    }else if(msg.method==='Network.responseReceived'&&msg.params.response.status>=400){
      errors.push(`HTTP ${msg.params.response.status} ${msg.params.response.url}`);
    }
  };
  const send=(method,params={})=>new Promise((resolve,reject)=>{
    const id=++seq;
    const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method));},15000);
    pending.set(id,{resolve:v=>{clearTimeout(timer);resolve(v);},reject:e=>{clearTimeout(timer);reject(e);}});
    ws.send(JSON.stringify({id,method,params}));
  });

  await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
  const evaluate=async expr=>{
    const r=await send('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true});
    if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
    return r.result?.value;
  };
  if((await evaluate('location.href'))==='about:blank'){
    await send('Page.navigate',{url});
  }
  let ready=false;
  for(let i=0;i<100;i++){
    ready=await evaluate('Boolean(window.tensoraMultiphysics && typeof fsiFluids !== "undefined" && fsiFluids.length === 20 && materialLibrary.length >= 29 && document.querySelector(\'[data-mp-scenario="fsi-thermo"]\'))');
    if(ready)break;
    await delay(100);
  }
  if(!ready){
    const diag=await evaluate('({href:location.href,readyState:document.readyState,mp:Boolean(window.tensoraMultiphysics),fsiLen:typeof fsiFluids!=="undefined"?fsiFluids.length:-1,matLen:typeof materialLibrary!=="undefined"?materialLibrary.length:-1,btn:Boolean(document.querySelector(\'[data-mp-scenario="fsi-thermo"]\'))})');
    assert.fail(`App not ready in headless browser: ${JSON.stringify(diag)}; errors=${errors.join(' | ')}`);
  }

  const uiCheck=await evaluate(`(async () => {
    window.confirm = () => true;
    // 1. Activate 1-tap Fluid-Thermal-Solid scenario
    document.querySelector('[data-mp-scenario="fsi-thermo"]').click();
    await new Promise(r => setTimeout(r, 80));
    const fsiActive = !document.getElementById('multiphysicsActivePill').hidden;
    const fsiBannerShown = !document.getElementById('fsiMultiphysicsBanner').hidden;
    const chtCardShown = !document.getElementById('fsiChtCard').hidden;
    const fsiPage = currentPageKey();
    // 2. Build a tiny fluid+solid geometry inside the test to verify CHT solid thermal boundaries & material linkage
    scene = normalizeScene({
      version: 6, name: 'Test CHT Geometry', staticPlaneMode: 0,
      geometryNodes: [
        { id: 'G1', x: 0, y: 0, mechanicalState: 'free' },
        { id: 'G2', x: 0.2, y: 0, mechanicalState: 'free' },
        { id: 'G3', x: 0.2, y: 0.1, mechanicalState: 'free' },
        { id: 'G4', x: 0, y: 0.1, mechanicalState: 'free' },
        { id: 'G5', x: 0, y: -0.04, mechanicalState: 'static' },
        { id: 'G6', x: 0.2, y: -0.04, mechanicalState: 'static' }
      ],
      curves: [
        { id: 'C1', type: 'line', geometryNodeIds: ['G1', 'G2'], mechanicalState: 'free' },
        { id: 'C2', type: 'line', geometryNodeIds: ['G2', 'G3'], mechanicalState: 'free' },
        { id: 'C3', type: 'line', geometryNodeIds: ['G3', 'G4'], mechanicalState: 'free' },
        { id: 'C4', type: 'line', geometryNodeIds: ['G4', 'G1'], mechanicalState: 'free' },
        { id: 'C5', type: 'line', geometryNodeIds: ['G1', 'G5'], mechanicalState: 'free' },
        { id: 'C6', type: 'line', geometryNodeIds: ['G5', 'G6'], mechanicalState: 'static' },
        { id: 'C7', type: 'line', geometryNodeIds: ['G6', 'G2'], mechanicalState: 'free' }
      ],
      regions: [], pointLoads: [], distributedLoads: [], bodyLoads: []
    });
    clearFsiState();
    rebuildDerivedRegions();
    const al = materialLibrary.find(m => m.id === 'mat-al-6063-t5') || materialLibrary[0];
    const fSt = fsiState();
    fSt.roles = {};
    for (const r of scene.regions) {
      const pts = r.polygon || r.points || [];
      const cy = pts.reduce((s, p) => s + p.y, 0) / Math.max(1, pts.length);
      if (cy < 0) { assignMaterialToRegion(r.id, al.id); fSt.roles[String(r.id)] = 'solid'; }
      else { fSt.roles[String(r.id)] = 'fluid'; }
    }
    await autoGenerateAnalysisMesh({ maxNodes: 80, regenerateNodes: true });
    document.getElementById('fsiEngine').value = 'ftsi';
    document.getElementById('fsiEngine').dispatchEvent(new Event('change'));
    renderFsiSetup();
    await new Promise(r => setTimeout(r, 80));
    const chtDemoRegions = scene.regions.length;
    const chtDemoElems = scene.mesh?.elements?.length || 0;
    const chtDemoEngine = document.getElementById('fsiEngine').value;
    const solidThRows = document.querySelectorAll('#fsiSolidThermalBoundaries .fsi-boundary-row').length;
    const solidMatItems = document.querySelectorAll('#fsiSolidThermalMaterials .cht-solid-mat-item').length;
    // 3. Check upgraded Fluid Library (20 fluids + 5 categories + live Pr/nu/alpha strip)
    setPage('fsi-library');
    await new Promise(r => setTimeout(r, 50));
    const fluidTotal = document.querySelectorAll('#fsiLibraryList .fsi-library-item').length;
    const fluidComputed = document.querySelectorAll('#fsiLibraryComputed .dyn-computed-item').length;
    // 4. Check upgraded Base Material Library category filter (heatsink = 4)
    setPage('materials');
    await new Promise(r => setTimeout(r, 50));
    document.getElementById('materialCategoryFilter').value = 'heatsink';
    document.getElementById('materialCategoryFilter').dispatchEvent(new Event('change'));
    const heatsinkCount = document.querySelectorAll('#materialList .material-item').length;
    // 5. Activate 1-tap Thermo-Dynamics scenario & verify no embedded demo buttons remain
    document.querySelector('[data-mp-scenario="thermo-dynamics"]').click();
    await new Promise(r => setTimeout(r, 80));
    const dynBannerShown = !document.getElementById('dynMultiphysicsBanner').hidden;
    const dynThermalShown = !document.getElementById('dynThermalCard').hidden;
    const dynThermalChecked = document.getElementById('dynThermalEnable').checked;
    const dynDemoElems = scene.mesh?.elements?.length || 0;
    const noEmbeddedDemoButtons = !document.getElementById('fsiLoadChtDemo')
      && !document.getElementById('dynLoadThermalDemo')
      && !document.getElementById('calcLoadChtDemo')
      && !document.getElementById('calcLoadThermoDynDemo')
      && typeof window.tensoraMultiphysics.loadChtDemoScene === 'undefined'
      && typeof window.tensoraMultiphysics.loadThermoDynamicsDemoScene === 'undefined';
    // 6. Toggle language EN -> ZH and verify no exceptions or untranslated Chinese on pill
    window.femI18n.setLanguage('en');
    await new Promise(r => setTimeout(r, 80));
    const pillEn = document.getElementById('multiphysicsActivePillText').textContent;
    window.femI18n.setLanguage('zh-CN');
    await new Promise(r => setTimeout(r, 80));
    // 7. Verify 1-click toggle OFF on top-right scenario card, base Calculation hub toggle, and in-page FSI off-switch
    document.querySelector('[data-mp-scenario="thermo-dynamics"]').click();
    await new Promise(r => setTimeout(r, 80));
    const dynToggledOff = !window.tensoraMultiphysics.isCouplingActive('thermo-dynamics') && !document.getElementById('dynThermalEnable').checked;
    // Toggle FSI+Thermo OFF via top-right scenario button (re-click closes!)
    document.querySelector('[data-mp-scenario="fsi-thermo"]').click();
    await new Promise(r => setTimeout(r, 80));
    const fsiToggledOff = !window.tensoraMultiphysics.isCouplingActive('fsi-thermo') && document.getElementById('multiphysicsActivePill').hidden;
    // Base Calculation page expandable hub: toggle FSI+Thermo ON in-place and verify inline sub-drawer unfolds
    setPage('calculation');
    await new Promise(r => setTimeout(r, 60));
    const calcSw = document.getElementById('calcToggleFsiThermo');
    calcSw.checked = true;
    calcSw.dispatchEvent(new Event('change'));
    await new Promise(r => setTimeout(r, 60));
    const calcSubUnfolded = !document.getElementById('calcFsiThermoBody').hidden && document.querySelectorAll('#calcWorkflowHub .calc-wf-btn').length >= 1;
    // Navigate to FSI page and click in-page "关闭流-热联动" -> stays on FSI, collapses Step 05 & resets engine to su2
    setPage('fsi');
    await new Promise(r => setTimeout(r, 60));
    document.getElementById('fsiToggleThermalCoupling').click();
    await new Promise(r => setTimeout(r, 60));
    const inPageClosedCleanly = currentPageKey() === 'fsi'
      && document.getElementById('fsiChtCard').hidden
      && document.getElementById('fsiEngine').value === 'su2'
      && document.getElementById('fsiMultiphysicsBanner').dataset.coupled === 'false';
    // Reset to pure basic via #mpResetBasic
    document.getElementById('mpResetBasic').click();
    await new Promise(r => setTimeout(r, 60));
    const resetBasicClean = document.getElementById('professionalSummary').textContent === '基础';
    return { fsiActive, fsiBannerShown, chtCardShown, fsiPage, chtDemoRegions, chtDemoElems, chtDemoEngine,
      solidThRows, solidMatItems, fluidTotal, fluidComputed, heatsinkCount,
      dynBannerShown, dynThermalShown, dynThermalChecked, dynDemoElems, pillEn,
      dynToggledOff, fsiToggledOff, calcSubUnfolded, inPageClosedCleanly, resetBasicClean, noEmbeddedDemoButtons };
  })()`);

  assert.equal(errors.length,0,`Browser runtime/network errors: ${errors.join('; ')}`);
  assert.equal(uiCheck.fsiActive,true);
  assert.equal(uiCheck.fsiBannerShown,true);
  assert.equal(uiCheck.chtCardShown,true);
  assert.equal(uiCheck.fsiPage,'fsi');
  assert.ok(uiCheck.chtDemoRegions>=2,`expected fluid+solid regions, got ${uiCheck.chtDemoRegions}`);
  assert.ok(uiCheck.chtDemoElems>20,`expected meshed CHT geometry, got ${uiCheck.chtDemoElems} elems`);
  assert.equal(uiCheck.chtDemoEngine,'ftsi');
  assert.ok(uiCheck.solidThRows>=1,'solid exterior thermal boundary rows should render');
  assert.ok(uiCheck.solidMatItems>=1,'solid thermal material linkage should render');
  assert.equal(uiCheck.fluidTotal,20);
  assert.ok(uiCheck.fluidComputed>=4,'fluid library computed thermal strip should render');
  assert.equal(uiCheck.heatsinkCount,4);
  assert.equal(uiCheck.dynBannerShown,true);
  assert.equal(uiCheck.dynThermalShown,true);
  assert.equal(uiCheck.dynThermalChecked,true);
  assert.ok(uiCheck.dynDemoElems>10,`expected meshed geometry, got ${uiCheck.dynDemoElems}`);
  assert.doesNotMatch(uiCheck.pillEn,/[\u3400-\u9fff]/u,`pill should translate to English: ${uiCheck.pillEn}`);
  assert.equal(uiCheck.dynToggledOff,true,'re-clicking active thermo-dynamics scenario should toggle it OFF');
  assert.equal(uiCheck.fsiToggledOff,true,'re-clicking active fsi-thermo scenario should toggle it OFF');
  assert.equal(uiCheck.calcSubUnfolded,true,'base calculation page switch should unfold inline sub-drawer and workflow hub');
  assert.equal(uiCheck.inPageClosedCleanly,true,'in-page FSI off-switch should stay on FSI, collapse Step 05 and reset engine to su2');
  assert.equal(uiCheck.resetBasicClean,true,'reset-to-basic button should return summary to 基础');
  assert.equal(uiCheck.noEmbeddedDemoButtons,true,'embedded demo buttons and loaders should be removed');
});
