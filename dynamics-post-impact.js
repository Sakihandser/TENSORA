'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const Restart=require('./opencourant-restart');
const RunControl=require('./run-control');
const {deletionReasons}=require('./element-deletion');
const {wallContact}=require('./dynamics-free-flight');
const {i10,f20}=require('./blast3d-cards');

const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const sub=(a,b)=>a.map((x,k)=>x-b[k]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function setup(g,s,materials){
  if(!s.postImpactRigid||s.explicitLoads||s.selfContact||s.minTimeStep||s.explicitTimeStep||s.initialTimeStep)return null;
  if(!s.walls.length&&!(s.contact&&g.partCount>1))return null;
  if(g.fixed.some(f=>f[0]||f[1]||(g.kind==='tetra'&&f[2])))return null;
  if([...materials.values()].some(mat=>!['elastic','jc'].includes(mat.law)))return null;
  const ids=Array.from({length:g.partCount},(_,i)=>g.coordinates.length+i+1);
  const masses=new Float64Array(g.coordinates.length),parts=new Int32Array(masses.length);
  for(const e of g.elements){
    const dm=g.weights[e.id-1]*materials.get(e.material).rho/e.nodes.length;
    for(const n of e.nodes){masses[n]+=dm;parts[n]=e.part;}
  }
  return {ids,masses,parts};
}

function bodyCard(id,group,part){
  return [`/RBODY/${part+1}`,`free flight part ${part+1}`,
    [id,0,0,0].map(i10).join('')+f20(0)+[group,1,2,0].map(i10).join(''),
    [0,0,0].map(f20).join(''),[0,0,0].map(f20).join(''),i10(1)+i10(0)];
}

// Project nodal velocities onto translation and rotation using lumped element masses.
// Include elastic strain energy so a vibration at its turning point is not mistaken for rest.
function coastDuration(d,vtk,absoluteTime,contact){
  const {ids,masses,parts}=d.postImpact,g=d.g;
  const bodies=ids.map(()=>({mass:0,x:[0,0,0],v:[0,0,0],L:[0,0,0],I:[[0,0,0],[0,0,0],[0,0,0]],
    radius:0,residual:0,elastic:0}));
  const positions=vtk.points,vel=vtk.pointData.Velocity?.values,nodeIds=vtk.pointData.NODE_ID?.values;
  if(!positions||!vel||!nodeIds)return 0;
  const count=masses.length,index=new Int32Array(count).fill(-1);
  for(let i=0;i<nodeIds.length;i++)if(nodeIds[i]>0&&nodeIds[i]<=count)index[nodeIds[i]-1]=3*i;
  if(index.includes(-1))return 0;
  for(let n=0;n<count;n++){
    const b=bodies[parts[n]],k=index[n],mass=masses[n];
    b.mass+=mass;
    for(let j=0;j<3;j++){b.x[j]+=mass*positions[k+j];b.v[j]+=mass*vel[k+j];}
  }
  for(const b of bodies)for(let j=0;j<3;j++){b.x[j]/=b.mass;b.v[j]/=b.mass;}
  for(let n=0;n<count;n++){
    const b=bodies[parts[n]],k=index[n],r=b.x.map((x,j)=>positions[k+j]-x);
    const v=b.v.map((x,j)=>vel[k+j]-x),rr=dot(r,r),angular=cross(r,v),m=masses[n];
    b.radius=Math.max(b.radius,Math.sqrt(rr));
    b.residual+=m*dot(v,v)/2;
    for(let j=0;j<3;j++){
      b.L[j]+=m*angular[j];
      for(let l=0;l<3;l++)b.I[j][l]+=m*((j===l?rr:0)-r[j]*r[l]);
    }
  }
  const tensor=vtk.cellData['3DELEM_Stress']?.values,eids=vtk.cellData.ELEMENT_ID?.values,alive=vtk.cellData.EROSION_STATUS?.values;
  if(!tensor||!eids||!alive)return 0;
  let solids=0;
  // anim_to_vtk lists auxiliary/rigid-body cells before the solid cells.
  for(let i=eids.length-g.elements.length;i<eids.length;i++){
    const e=g.elements[eids[i]-1];
    if(!e||alive[i]!==1)return 0;
    const {E,nu}=d.materials.get(e.material),k=9*i;
    let square=0;
    for(let j=0;j<9;j++)square+=tensor[k+j]**2;
    const trace=tensor[k]+tensor[k+4]+tensor[k+8];
    bodies[e.part].elastic+=g.weights[e.id-1]*((1+nu)*square-nu*trace*trace)/(2*E);
    solids++;
  }
  if(solids!==g.elements.length)return 0;
  let speed=0,angularSpeed=0,changed=false;
  for(const [i,b] of bodies.entries()){
    const [u,v,w]=b.I,det=dot(u,cross(v,w));
    if(!(det>0))return 0;
    const omega=[dot(b.L,cross(v,w)),dot(b.L,cross(w,u)),dot(b.L,cross(u,v))].map(x=>x/det);
    const rotation=dot(omega,b.L)/2,kinetic=b.mass*dot(b.v,b.v)/2+rotation;
    if(!(Math.max(0,b.residual-rotation)+b.elastic<=.03*kinetic+1e-14))return 0;
    const ballistic=d.meta.bodies[i].velocity.map((x,j)=>x+absoluteTime*d.meta.gravity[j]);
    if(Math.hypot(...sub(b.v,ballistic))>1e-4*Math.max(1,Math.hypot(...ballistic)))changed=true;
    speed=Math.max(speed,Math.hypot(...b.v)+b.radius*Math.hypot(...omega));
    angularSpeed=Math.max(angularSpeed,Math.hypot(...omega));
  }
  if(!changed)return 0;
  let duration=Infinity;
  const stepCap=Math.min(d.animDt/32,angularSpeed>0?.025/angularSpeed:Infinity);
  const guard=2*d.meta.contactGap+16*d.meta.stableStepEstimate*speed;
  for(const [i,b] of bodies.entries()){
    for(const {normal,point} of d.meta.walls){
      const dist=dot(sub(b.x,point),normal)-b.radius-guard;
      const acceleration=dot(d.meta.gravity,normal);
      duration=Math.min(duration,wallContact(dist,dot(b.v,normal)-Math.abs(acceleration)*stepCap,acceleration));
    }
    if(contact)for(let j=0;j<i;j++){
      const other=bodies[j],r=sub(b.x,other.x),v=sub(b.v,other.v);
      const gap=dot(r,r)-(b.radius+other.radius+guard)**2;
      duration=Math.min(duration,wallContact(gap,2*dot(r,v),2*dot(v,v)));
    }
  }
  return {duration,stepCap};
}

async function runPhases(d,s,config,readLastFrame){
  const {work,root}=config,step=d.animDt,offset=d.meta.freeFlightTime,stable=d.meta.stableStepEstimate;
  const final=Number(d.engine.match(/^\/RUN\/[^\n]+\n([^\n]+)/m)[1]);
  // The first engine cycle at/after a grid time writes its animation. Leave
  // more than one coarse step before ending a phase or numbering the next one.
  const margin=step/16;
  const recordsFile=path.join(work,'tensora-impact-phases.json');
  let resume=config.resume,next=null,start=resume?resume.time-offset:0;
  let rigid=resume?.phaseRigid||false,end=resume?.phaseEnd??Math.min(final,step+margin);
  let stepCap=resume?.phaseStepCap||step/32;
  let records=resume?JSON.parse(await fs.readFile(recordsFile,'utf8')).filter(r=>r.start<start)
    .map(r=>({...r,end:Math.min(r.end,start)})):[];
  let switchMode=resume?null:false,waitFrames=1;
  const deadline=RunControl.now()+config.options.timeoutMs;
  if(resume&&start>=end&&start<final){
    switchMode=rigid?false:null;
    rigid=false;
    end=Math.min(final,(Math.floor(start/step)+1)*step+margin);
  }
  for(;;){
    let deck=d.engine.replace(/^(\/RUN\/[^\n]+\n)[^\n]+/m,(_,head)=>head+end.toPrecision(15));
    const cards=[];
    if(switchMode!==null){
      cards.push(switchMode?'/RBODY/ON':'/RBODY/OFF');
      for(let i=0;i<d.postImpact.ids.length;i+=10)cards.push(d.postImpact.ids.slice(i,i+10).map(i10).join(''));
    }
    // Limit rigid steps for gravity/rotation and sampling. Restore the elastic scale on release.
    cards.push('/DTIX',rigid?`0 ${Math.min(stepCap,(end-start)/64)}`:`${stable/4} 0`);
    deck=deck.replace('/END',cards.join('\n')+'\n/END');
    records.push({start,end,rigid});
    await fs.writeFile(recordsFile+'.tmp',JSON.stringify(records));
    await fs.rename(recordsFile+'.tmp',recordsFile);
    if(config.options.signal?.aborted||RunControl.now()>=deadline){
      const cancelled=config.options.signal?.aborted;
      records.pop();
      return {records,result:{code:null,termination:{code:cancelled?'cancelled':'timeout',
        message:cancelled?'计算已取消。':'显式计算超时，已保留完整结果帧。'}}};
    }
    const options={...config.options,timeoutMs:Math.max(1,deadline-RunControl.now())};
    const result=await Restart.runEngine({...config,deck,resume,next,options,checkpoint:{...config.checkpoint,phaseEnd:end,phaseRigid:rigid,phaseStepCap:stepCap}});
    const listing=await fs.readFile(path.join(work,`${root}_${String(result.run).padStart(4,'0')}.out`),'latin1').catch(()=>'');
    if(result.run>1&&result.code===0&&!result.termination){
      // Saved pause checkpoints have their own copy. Only the latest native
      // restart is needed for the next automatic phase.
      await fs.rm(path.join(work,`${root}_${String(result.run-1).padStart(4,'0')}_0001.rst`),{force:true});
    }
    if(result.termination||result.code!==0||end>=final||config.options.signal?.aborted||
      !/NORMAL TERMINATION/i.test(listing)||/RUN KILLED|USER BREAK|TIME STEP LESS OR EQUAL DTMIN/i.test(listing))return {result,records};
    const cycles=Number(listing.match(/TOTAL NUMBER OF CYCLES\s*:\s*(\d+)/i)?.[1]||0);
    start=end;
    const firstGrid=Math.floor(start/step)+1;
    next={run:result.run+1,start,cyclesBefore:result.cyclesBefore+cycles,firstAnimation:firstGrid*step};
    resume=null;
    if(!rigid&&Object.values(deletionReasons(listing)).some(count=>count>0)){
      // Reactivating a rigid body's solids must never revive a deleted element.
      end=final;
      switchMode=null;
      continue;
    }
    let safe=0;
    if(!rigid){
      const vtk=await readLastFrame();
      const forecast=vtk&&coastDuration(d,vtk,offset+vtk.time,s.contact);
      if(forecast){safe=forecast.duration-(start-vtk.time);stepCap=forecast.stepCap;}
    }
    const wasRigid=rigid;
    const safeEnd=Math.min(final,start+safe-margin);
    const lastGrid=Math.floor((safeEnd-margin)/step);
    rigid=safe>0&&safeEnd-start>256*stable&&(safeEnd===final||lastGrid>=firstGrid);
    switchMode=rigid!==wasRigid?rigid:null;
    if(rigid){end=safeEnd===final?final:lastGrid*step+margin;waitFrames=1;}
    else{
      end=Math.min(final,(firstGrid+waitFrames-1)*step+margin);
      waitFrames=Math.min(8,waitFrames*2);
    }
  }
}

module.exports={setup,bodyCard,runPhases};
