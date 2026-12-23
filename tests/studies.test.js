'use strict';
// Study modules against analytic solutions, using the bundled solvers through the same
// runner the server uses, plus the data links between modules.
const {test,describe,before,after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {planeModel,solidPayload}=require('./helpers/dynamics-models');
const Registry=require('../studies/registry');
const Studies=require('../studies/runner');
const Thermo=require('../thermo-runner');
const Dynamics=require('../dynamics-runner');

const steel={id:'m',name:'steel',E:2e11,nu:0.3,rho:7850,thermalConductivity:50,specificHeat:460,thermalExpansion:12};
const near=(actual,expected,tolerance,label)=>assert.ok(Math.abs(actual-expected)<=tolerance*Math.abs(expected),`${label}: ${actual} instead of ${expected}`);
const metric=(result,key)=>result.metrics.find(m=>m.key===key)?.value;

let root,dirs;
before(async()=>{
  root=await fs.mkdtemp(path.join(os.tmpdir(),'tensora-studies-'));
  dirs={studies:path.join(root,'studies'),thermo:path.join(root,'thermo'),dynamics:path.join(root,'dynamics')};
});
after(()=>fs.rm(root,{recursive:true,force:true}));
const run=(module,model,settings)=>Studies.run(module,model.mesh?{solid:model,settings}:{model,settings},{directories:dirs});
async function field(result,key,index=result.frames.length-1){
  const data=await Studies.readFrame(result.module,result.runId,index,dirs),n=result.nodeCount,k=result.fields.indexOf(key);
  assert.ok(k>=0,`field ${key} missing`);
  return new Float32Array(data.buffer.slice(data.byteOffset+k*n*4,data.byteOffset+(k+1)*n*4));
}

// Rectangle L x H with named edges; `regions(x,y)` names the region of an element.
function plate(L,H,nx,ny,material=steel,regions=()=>'R1'){
  const m=planeModel([{n:[nx,ny],size:[L,H]}],material);
  Object.assign(m.materials[0],{thermalConductivity:material.thermalConductivity,specificHeat:material.specificHeat,thermalExpansion:material.thermalExpansion});
  const id=(i,j)=>i*(ny+1)+j,edges={left:[],right:[],bottom:[],top:[]};
  for(let j=0;j<ny;j++){edges.left.push([id(0,j),id(0,j+1)]);edges.right.push([id(nx,j),id(nx,j+1)]);}
  for(let i=0;i<nx;i++){edges.bottom.push([id(i,0),id(i+1,0)]);edges.top.push([id(i,ny),id(i+1,ny)]);}
  m.boundaries=Object.entries(edges).map(([name,faces])=>({id:name,faces}));
  const at=new Map(m.nodes.map(n=>[n.nodeNo,n]));
  m.elementRegions=m.elements.map(e=>{const p=[e.node1,e.node2,e.node3].map(k=>at.get(k));return regions((p[0].x+p[1].x+p[2].x)/3,(p[0].y+p[1].y+p[2].y)/3);});
  return m;
}
const share=(v,lo,hi)=>Math.abs(v-lo)<1e-9||Math.abs(v-hi)<1e-9?0.5:1;
// Tension along x on the right edge, sliding support on the left edge.
function tension(m,L,H,ny,stress){
  for(const n of m.nodes){
    if(n.x<1e-9){n.fixUx=true;if(n.y<1e-9)n.fixUy=true;}
    if(n.x>L-1e-9)n.forceX=stress*H/ny*share(n.y,0,H);
  }
  return m;
}

// The solvers run in separate processes, so several cases can go at once.
describe('studies',{concurrency:4},()=>{
test('registry: defaults are valid and every label is bilingual',()=>{
  for(const module of Registry.MODULES){
    for(const analysis of module.analyses){
      const links=Object.fromEntries(module.links.filter(l=>l.required).map(l=>[l.key,{module:Registry.LINKS[l.key].modules[0],run:'run-abcdef'}]));
      const s=Registry.normalize(module.id,{analysis:analysis.id,links},{dimension:2});
      assert.equal(s.analysis,analysis.id);
    }
    for(const field of [...module.settings,...(module.material||[]),...(module.region||[])])assert.ok(field.label[0]&&field.label[1],`${module.id}.${field.key}`);
    for(const key of [module.defaultField,...Object.values(module.defaultFieldBy||{})])assert.ok(Registry.FIELDS[key],key);
  }
  for(const chain of Registry.CHAINS)if(chain.link)assert.ok(Registry.LINKS[chain.link].modules.includes(chain.from),chain.id);
  assert.throws(()=>Registry.normalize('creep',{duration:-1}),/必须大于/);
  assert.throws(()=>Registry.normalize('electric',{analysis:'magnetostatic'},{dimension:3}),/二维/);
  assert.ok(Registry.check('seepage',{analysis:'steady'}).some(f=>f.code==='study-head'));
});

test('buckling: Euler column in 2D and thermal buckling of a clamped bar',async()=>{
  const L=1,H=0.02,m=plate(L,H,40,2);
  for(const n of m.nodes){if(n.x<1e-9)n.fixUx=n.fixUy=true;if(n.x>L-1e-9)n.forceX=-1e5*H/2*share(n.y,0,H);}
  const EI=2e11*H**3/12,cantilever=await run('buckling',m,{analysis:'mechanical',modes:2});
  near(metric(cantilever,'critical'),Math.PI**2*EI/4/(1e5*H),0.01,'load factor');
  const bar=plate(L,H,40,2);
  for(const n of bar.nodes)if(n.x<1e-9||n.x>L-1e-9)n.fixUx=n.fixUy=true;
  const thermal=await run('buckling',bar,{analysis:'thermal',deltaT:50,modes:1});
  assert.match(thermal.solver,/code_aster/);
  near(metric(thermal,'criticalDelta'),Math.PI**2*H**2/3/(12e-6*L**2),0.02,'critical temperature rise');
});

test('creep: uniaxial Norton law',async()=>{
  const result=await run('creep',tension(plate(0.2,0.05,8,2),0.2,0.05,2,50e6),{duration:1000,frames:4,temperature:550,materials:{m:{creepA:1e-15,creepN:5,creepM:0}}});
  const creep=await field(result,'creep');
  near(creep[creep.length>>1],1e-15*50**5*1000,0.01,'creep strain');
  assert.equal(result.completed,true);
});

test('fatigue: S-N life, mean stress and load sequence',async()=>{
  const m=tension(plate(1,0.1,10,2),1,0.1,2,20e6),card={snSD:10,snND:1e6,snK:5,snTS:1,meanSensitivity:0.3};
  const [reversed,pulsating,sequence]=[
    await run('fatigue',m,{analysis:'cyclic',ratio:-1,materials:{m:card}}),
    await run('fatigue',m,{analysis:'cyclic',ratio:0,materials:{m:card}}),
    await run('fatigue',m,{analysis:'cyclic',loading:'table',sequence:'0 1 -1 0.5 -0.5 0',meanStress:'none',materials:{m:card}})];
  near(metric(reversed,'life'),1e6*2**-5,0.005,'R=-1');
  near(metric(reversed,'safety'),0.5,0.005,'safety');
  near(metric(pulsating,'life'),1e6*1.3**-5,0.005,'R=0 with FKM-Goodman');
  near(metric(sequence,'life'),1e6/(2**5+1),0.005,'two-level sequence');
});

test('topology: keeps the requested material and the layout feeds a buckling check',async()=>{
  const m=plate(2,1,20,10);
  for(const n of m.nodes){if(n.x<1e-9)n.fixUx=n.fixUy=true;if(n.x>2-1e-9&&Math.abs(n.y-0.5)<0.06)n.forceY=-1e5;}
  const result=await run('topology',m,{massRatio:60,removalRate:8,additionRate:3,maxIterations:14});
  near(metric(result,'kept'),60,0.05,'material kept');
  assert.ok(metric(result,'stiffness')>1&&metric(result,'stiffness')<3);
  const check=await run('buckling',m,{analysis:'mechanical',modes:1,links:{layout:{module:'topology',run:result.runId}}});
  assert.equal(check.links.layout.module,'topology');
  const u=await field(check,'umag');
  assert.ok(u.some(Number.isNaN)&&u.some(Number.isFinite),'removed material has no result');
  const other=plate(2,1,21,10);
  for(const n of other.nodes){if(n.x<1e-9)n.fixUx=n.fixUy=true;if(n.x>2-1e-9)n.forceY=-1e4;}
  await assert.rejects(run('buckling',other,{links:{layout:{module:'topology',run:result.runId}}}),/网格不一致/);
});

test('seepage: Darcy flow and Terzaghi consolidation',async()=>{
  const soil={...steel,E:1e7,rho:2000},flow={left:{kind:'head',head:12},right:{kind:'head',head:2}};
  const steady=await run('seepage',plate(10,2,20,4,soil),{analysis:'steady',boundaries:{flow},materials:{m:{conductivity:1e-5}}});
  near(metric(steady,'flow'),1e-5*2*86400,1e-4,'flow');
  const H=1,q=1e5,k=1e-8,column=plate(0.1,H,2,20,soil);
  for(const n of column.nodes){if(n.y<1e-9)n.fixUx=n.fixUy=true;if(n.x<1e-9||n.x>0.1-1e-9)n.fixUx=true;if(n.y>H-1e-9)n.forceY=-q*0.05*share(n.x,0,0.1);}
  const result=await run('seepage',column,{analysis:'consolidation',duration:1,frames:6,fluidCompressibility:0,boundaries:{flow:{top:{kind:'pressure',pressure:0}}},materials:{m:{conductivity:k}}});
  const Eoed=1e7*0.7/(1.3*0.4),cv=k*Eoed/9810,time=result.frames[3].value*86400;
  let p=0,U=1;
  for(let j=0;j<100;j++){const M=Math.PI*(2*j+1)/2,decay=Math.exp(-M*M*cv*time);p+=2*q/M*Math.sin(M)*decay;U-=2/M/M*decay;}
  near((await field(result,'pressure',3))[0],p,0.02,'pore pressure');
  near(Math.max(...await field(result,'umag',3)),q*H/Eoed*U,0.01,'settlement');
  // Fully drained long before the end: only round-off is left of the pressure, and the run must still finish.
  for(const n of column.nodes)if(n.forceY)n.forceY=-q*0.05*share(n.x,0,0.1);
  const drained=await run('seepage',column,{analysis:'consolidation',duration:1000,frames:4,fluidCompressibility:0,boundaries:{flow:{top:{kind:'pressure',pressure:0}}},materials:{m:{conductivity:1e-5}}});
  near(Math.max(...await field(drained,'umag',3)),q*H/Eoed,0.001,'final settlement');
});

test('electric: Joule heating, capacitor and magnet',async()=>{
  const joule=await run('electric',plate(0.1,0.01,20,4),{analysis:'joule',film:0,thermalStress:false,materials:{m:{electricConductivity:6e6,thermalConductivity:50}},
    boundaries:{electric:{left:{kind:'potential',potential:0.1},right:{kind:'potential',potential:0}},thermal:{left:{kind:'temperature',temperature:20},right:{kind:'temperature',temperature:20}}}});
  near(metric(joule,'temp')-20,6e6*0.1**2/8/50,0.01,'temperature rise');
  near(metric(joule,'jmag'),6e6,0.01,'current density');
  const plates=await run('electric',plate(0.01,0.01,6,6),{analysis:'electrostatic',materials:{m:{permittivity:4}},boundaries:{electric:{bottom:{kind:'potential',potential:0},top:{kind:'potential',potential:1000}}}});
  near(metric(plates,'emag'),1e5,1e-4,'field');
  near(metric(plates,'capacitance'),4*8.8541878128,1e-3,'capacitance');
});

test('acoustic: resonance of an open tube driven by a piston',async()=>{
  const L=1,c=343,rho=1.204,frequency=60,k=2*Math.PI*frequency/c;
  const tube=await run('acoustic',plate(L,0.05,60,3),{analysis:'harmonic',frequencyStart:frequency,frequencyCount:1,
    boundaries:{sound:{left:{kind:'velocity',velocity:0.01},right:{kind:'pressure',pressure:0}}}});
  const pressure=await field(tube,'pamp');
  near(Math.max(...pressure),rho*c*0.01*Math.tan(k*L),0.01,'piston pressure');
});

test('3D models run through the same path',async()=>{
  const L=1,H=0.1,payload=solidPayload([{n:[20,2,2],size:[L,H,H]}],{id:'m',name:'steel',elasticModulus:200,poissonRatio:0.3,density:7850});
  const {nodes}=payload.mesh,tip=nodes.map((p,i)=>p[0]>L-1e-9?i:-1).filter(i=>i>=0);
  payload.settings.conditions=[...nodes.flatMap((p,i)=>p[0]<1e-9?[{type:'fixedNode',node:i,axes:[true,true,true]}]:[]),...tip.map(node=>({type:'pointForce',node,fx:-1e4,fy:0,fz:0}))];
  const result=await run('buckling',payload,{analysis:'mechanical',modes:2});
  const I=H**4/12,P=1e4*tip.length;
  assert.equal(result.dimension,3);
  near(metric(result,'critical'),Math.PI**2*2e11*I/4/P,0.05,'3D column');
});

test('links: heat -> buckling / creep / fatigue, vibration -> fatigue',async()=>{
  const L=1,H=0.02,m=plate(L,H,40,2);
  for(const n of m.nodes)if(n.x<1e-9||n.x>L-1e-9)n.fixUx=n.fixUy=true;
  const heat=await Thermo.runThermo({model:m,settings:{analysis:'steady',referenceTemp:20,
    boundaries:{left:{kind:'temperature',temperature:70},right:{kind:'temperature',temperature:70}}}},{runsDirectory:dirs.thermo});
  assert.match(heat.meshKey,/^[0-9a-f]{16}$/);
  const link={temperature:{module:'thermo',run:heat.runId}};
  const buckled=await run('buckling',m,{analysis:'thermal',referenceTemp:20,modes:1,links:link});
  near(metric(buckled,'critical')*50,Math.PI**2*H**2/3/12e-6,0.02,'linked thermal buckling');
  const listed=await Studies.listLinks(dirs),entry=listed.find(r=>r.run===heat.runId);
  assert.deepEqual(entry.provides.sort(),['stress','temperature']);
  // Clamped bar heated by 50 K: axial stress -E alpha dT, taken as start-stop cycles.
  const tired=await run('fatigue',m,{analysis:'history',meanStress:'none',materials:{m:{snSD:100,snND:1e6,snK:5,snTS:1}},links:{stress:{module:'thermo',run:heat.runId}}});
  const amplitude=await field(tired,'amplitude');
  near(amplitude[20*3+1],2e11*12e-6*50/2,0.02,'start-stop amplitude');

  const beam=tension(plate(0.5,0.05,20,2),0.5,0.05,2,1e7);
  const shake=await Dynamics.runDynamics({model:beam,settings:{analysis:'transient',transientMethod:'modal',transientModes:10,endTime:0.002,timeStep:2e-5,frames:41,load:{shape:'step',factor:1}}},{runsDirectory:dirs.dynamics});
  const life=await run('fatigue',beam,{analysis:'history',materials:{m:{snSD:10,snND:1e6,snK:5,snTS:1}},links:{stress:{module:'dynamics',run:shake.runId}}});
  assert.ok(metric(life,'amplitude')>4&&metric(life,'amplitude')<20,`amplitude ${metric(life,'amplitude')}`);
  assert.equal(life.links.stress.module,'dynamics');
});

test('links: Joule heat -> creep and vibration -> noise',async()=>{
  const bar=tension(plate(0.1,0.01,20,4),0.1,0.01,4,20e6);
  const hot=await run('electric',bar,{analysis:'joule',film:0,thermalStress:false,materials:{m:{electricConductivity:6e6,thermalConductivity:50}},
    boundaries:{electric:{left:{kind:'potential',potential:0.16},right:{kind:'potential',potential:0}},thermal:{left:{kind:'temperature',temperature:20},right:{kind:'temperature',temperature:20}}}});
  const creep=await run('creep',bar,{duration:100,frames:3,materials:{m:{creepA:1e-12,creepN:4,creepM:0,activation:200,creepTref:400,thermalExpansion:0}},links:{temperature:{module:'electric',run:hot.runId}}});
  const strain=await field(creep,'creep');
  // Elements use their mean temperature, so the peak of a coarse mesh is slightly low.
  near(strain[10*5+2],1e-12*20**4*100*Math.exp(-(200000/8.314462618)*(1/(404+273.15)-1/673.15)),0.1,'creep strain at the hottest section');
  assert.ok(strain[10*5+2]>100*strain[1*5+2],`creep follows the local temperature: ${strain[10*5+2]} / ${strain[1*5+2]}; T ${(await field(hot,'temp'))[10*5+2]}`);

  // Solid strip shaken sideways next to an air duct: sound level must follow the wall velocity.
  const duct=plate(1,0.1,40,4,{...steel,E:7e10,rho:2700},x=>x<0.1?'wall':'air');
  for(const n of duct.nodes){if(n.y<1e-9&&n.x<0.1+1e-9)n.fixUx=n.fixUy=true;if(n.x<1e-9)n.forceX=100*0.025*share(n.y,0,0.1);}
  const noise=await run('acoustic',duct,{analysis:'vibro',frequencyStart:200,frequencyEnd:400,frequencyCount:3,regions:{air:{acoustic:true},wall:{acoustic:false}},
    boundaries:{sound:{right:{kind:'impedance',impedance:1}}}});
  assert.match(noise.solver,/CalculiX.*Elmer/);
  const umag=await field(noise,'umag'),pressure=await field(noise,'pamp'),spl=noise.frames[2].value*2*Math.PI;
  const wall=duct.nodes.map((n,i)=>Math.abs(n.x-0.1)<1e-9?i:-1).filter(i=>i>=0),mean=wall.reduce((sum,i)=>sum+umag[i],0)/wall.length;
  const far=duct.nodes.map((n,i)=>n.x>0.6?i:-1).filter(i=>i>=0),level=far.reduce((sum,i)=>sum+pressure[i],0)/far.length;
  // Plane wave in a duct with a matched end: p = rho c v (the clamped wall moves mostly along x).
  near(level,1.204*343*spl*mean,0.25,'radiated pressure');
});
});
