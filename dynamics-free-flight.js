'use strict';

const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];

// All bodies have the same gravity, so their relative trajectories are linear.
// Swept, gap-expanded boxes give a lower bound on the first possible contact.
function boxContact(a,b,gap){
  let enter=0,exit=Infinity;
  for(let d=0;d<3;d++){
    const lo=b.lo[d]-a.hi[d]-gap,hi=b.hi[d]-a.lo[d]+gap;
    const speed=a.velocity[d]-b.velocity[d];
    if(speed===0){
      if(lo>0||hi<0)return Infinity;
    }else{
      const first=lo/speed,last=hi/speed;
      enter=Math.max(enter,Math.min(first,last));
      exit=Math.min(exit,Math.max(first,last));
    }
  }
  return enter<=exit?enter:Infinity;
}

// First nonnegative root of distance + velocity*t + acceleration*t²/2.
function wallContact(distance,velocity,acceleration){
  if(distance<=0)return 0;
  if(acceleration===0)return velocity<0?-distance/velocity:Infinity;
  const disc=velocity*velocity-2*acceleration*distance;
  if(disc<0)return Infinity;
  const q=-velocity-(velocity<0?-1:1)*Math.sqrt(disc);
  const t1=q/acceleration,t2=2*distance/q;
  return Math.min(t1>=0?t1:Infinity,t2>=0?t2:Infinity);
}

function plan(g,s,velocities,gravity,walls,gap,stableStep){
  if(s.explicitLoads||s.selfContact||s.minTimeStep||s.initialTimeStep||s.explicitTimeStep)return null;
  if(!walls.length&&!(s.contact&&g.partCount>1))return null;
  if(Object.values(s.cards).some(c=>c.model==='linked'))return null;
  const parts=velocities.map(velocity=>({velocity,lo:[Infinity,Infinity,Infinity],hi:[-Infinity,-Infinity,-Infinity],
    distances:walls.map(()=>Infinity),mass:0}));
  const nodePart=new Int32Array(g.coordinates.length).fill(-1);
  for(const e of g.elements)for(const n of e.nodes)nodePart[n]=e.part;
  for(let n=0;n<nodePart.length;n++){
    const part=parts[nodePart[n]],p=g.coordinates[n];
    if(!part)return null;
    for(let d=0;d<3;d++){
      if(g.fixed[n][d]&&(part.velocity[d]||gravity[d]))return null;
      part.lo[d]=Math.min(part.lo[d],p[d]);
      part.hi[d]=Math.max(part.hi[d],p[d]);
    }
    walls.forEach(({point,normal},w)=>{
      const distance=(p[0]-point[0])*normal[0]+(p[1]-point[1])*normal[1]+(p[2]-point[2])*normal[2];
      part.distances[w]=Math.min(part.distances[w],distance);
    });
  }
  let event=Infinity;
  parts.forEach((part,i)=>{
    if(s.contact)for(let j=0;j<i;j++)event=Math.min(event,boxContact(part,parts[j],2*gap));
    walls.forEach(({normal},w)=>{
      event=Math.min(event,wallContact(part.distances[w]-2*gap,dot(part.velocity,normal),dot(gravity,normal)));
    });
  });
  // Leave several stable cycles for engine startup, even for a wholly free trajectory.
  const time=Math.min(s.explicitEndTime,event)-8*stableStep;
  if(!(time>64*stableStep))return null;
  const frameCount=s.explicitFrames;
  const frameStep=s.explicitEndTime/(frameCount-1);
  // Keep the requested output grid for a wholly free flight. If contact is
  // possible, reserve at least three quarters of the samples for the engine.
  const keepGrid=event>=s.explicitEndTime&&time>s.explicitEndTime-frameStep;
  const prefixCount=keepGrid?frameCount-1:Math.max(1,Math.min(frameCount-2,
    Math.ceil((frameCount-1)/4),Math.ceil(time/frameStep)));
  const prefixTimes=Array.from({length:prefixCount},(_,i)=>i*(keepGrid?frameStep:time/prefixCount));
  function state(t){
    return parts.map(({velocity})=>({
      u:velocity.map((v,d)=>t*(v+0.5*t*gravity[d])),
      v:velocity.map((v,d)=>v+t*gravity[d])
    }));
  }
  return {time,parts,nodePart,prefixTimes,state,handoff:state(time),freeThroughEnd:event>=s.explicitEndTime};
}

function writeMotion(fields,flight,state,addOffset){
  const axes=['x','y','z'];
  for(let i=0;i<fields.ux.length;i++){
    const {u,v}=state[flight.nodePart[i]];
    for(let d=0;d<3;d++){
      const disp=fields['u'+axes[d]];
      if(addOffset)disp[i]+=u[d];
      else{disp[i]=u[d];fields['v'+axes[d]][i]=v[d];}
    }
    fields.umag[i]=Math.hypot(fields.ux[i],fields.uy[i],fields.uz[i]);
    if(!addOffset)fields.vmag[i]=Math.hypot(...v);
  }
}

function prependHistory(history,flight,times){
  const kinetic=t=>flight.state(t).reduce((sum,{v},i)=>sum+0.5*flight.parts[i].mass*dot(v,v),0);
  const initial=kinetic(0),work=kinetic(flight.time)-initial;
  for(const [key,series] of Object.entries(history)){
    const prefix=times.map(t=>key==='kinetic'?kinetic(t):key==='external'?kinetic(t)-initial:0);
    series.x=times.concat(series.x);
    series.y=prefix.concat(key==='external'?series.y.map(y=>y+work):series.y);
  }
}

module.exports={plan,writeMotion,prependHistory,wallContact};
