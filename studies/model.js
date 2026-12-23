'use strict';
// Neutral model for the study adapters: the shared dynamics model (mesh, materials,
// loads, supports) plus region ids, named boundaries and mesh fingerprint.
const Dynamics=require('../dynamics-model');
const Registry=require('./registry');
const {meshKey}=require('./mesh-key');

const faceKey=nodes=>[...nodes].sort((a,b)=>a-b).join(',');

// Exterior faces of the mesh: edges of triangles or faces of tetrahedra that
// belong to exactly one element (of `elements`, a list of element indices).
function exteriorFaces(m,elements=null){
  const local=m.dimension===3?[[0,1,2],[0,1,3],[1,2,3],[0,2,3]]:[[0,1],[1,2],[2,0]];
  const owners=new Map();
  const visit=e=>{
    for(const f of local){
      const nodes=f.map(k=>m.elements[e][k]),key=faceKey(nodes),old=owners.get(key);
      if(old)old.count++;else owners.set(key,{nodes,element:e,count:1});
    }
  };
  if(elements)elements.forEach(visit);else m.elements.forEach((_,e)=>visit(e));
  return [...owners.values()].filter(f=>f.count===1);
}

// Unit normal of a face pointing out of the element that owns it.
function outwardNormal(m,nodes,element){
  const p=nodes.map(i=>m.coords[i]);
  let n;
  if(m.dimension===3){
    const u=p[1].map((v,d)=>v-p[0][d]),v=p[2].map((w,d)=>w-p[0][d]);
    n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
  }else n=[p[1][1]-p[0][1],p[0][0]-p[1][0],0];
  const length=Math.hypot(...n)||1;
  n=n.map(v=>v/length);
  const inside=m.elements[element].find(i=>!nodes.includes(i));
  const toInside=m.coords[inside].map((v,d)=>v-p[0][d]);
  return n[0]*toInside[0]+n[1]*toInside[1]+n[2]*toInside[2]>0?n.map(v=>-v):n;
}

function fromPayload(payload,moduleId){
  const m=Dynamics.fromPayload(payload),module=Registry.get(moduleId);
  const settings=Registry.normalize(moduleId,payload.settings,{dimension:m.dimension});
  m.elementRegions=m.dimension===3?m.volumes:m.elements.map((_,k)=>String(payload.model?.elementRegions?.[k]??''));
  const width=m.dimension;
  m.boundaries=(m.boundaries||[]).map(b=>({id:String(b.id),faces:(b.faces||[]).filter(f=>
    Array.isArray(f)&&f.length===width&&f.every(i=>Number.isSafeInteger(i)&&i>=0&&i<m.coords.length))})).filter(b=>b.faces.length);
  // Base library values are SI in the dynamics model; the registry works in the units it displays.
  m.materials.forEach(mat=>{
    const base={id:mat.id,thermalConductivity:mat.thermalConductivity,specificHeat:mat.specificHeat,
      thermalExpansion:mat.thermalExpansion==null?null:mat.thermalExpansion*1e6};
    mat.study=Object.fromEntries((module.material||[]).map(f=>[f.key,Registry.materialValue(moduleId,settings,base,f.key)]));
    // Mechanical values of the card replace those of the base material; its limits stay available for checks.
    const card=settings.cards[String(mat.id)];
    mat.card=card?{id:card.id,name:card.name,...(card.nameEn?{nameEn:card.nameEn}:{})}:null;
    mat.limits=card?.values||{};
    for(const f of module.card||[])if(f.model&&card&&Number.isFinite(card.values[f.key]))mat[f.model]=card.values[f.key]*f.scale;
  });
  m.regionIds=[...new Set(m.elementRegions)];
  m.meshKey=meshKey(m);
  return {model:m,settings};
}

const region=(settings,moduleId,id,key)=>{
  const field=Registry.get(moduleId).region.find(f=>f.key===key);
  return settings.regions?.[id]?.[key]??field.def;
};

function faceSize(m,nodes){
  const p=nodes.map(i=>m.coords[i]),u=p[1].map((v,d)=>v-p[0][d]);
  if(m.dimension===2)return Math.hypot(...u);
  const v=p[2].map((w,d)=>w-p[0][d]);
  return Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])/2;
}

// The page sends every load as forces on corner nodes. On quadratic elements that would
// cause false stress peaks, so forces that cover whole exterior faces are turned back into
// the traction they came from; isolated forces and body loads stay on their nodes.
// Returns {points:[[node,dof,force]], faces:[{nodes,area,dof,traction:[per node]}]}.
function surfaceLoads(m){
  const exterior=exteriorFaces(m).map(f=>f.nodes),points=[],faces=[];
  const surface=new Uint8Array(m.coords.length);
  for(const f of exterior)for(const i of f)surface[i]=1;
  for(let d=0;d<m.dimension;d++){
    const F=i=>m.force[i*3+d];
    let body=false;
    for(let i=0;i<m.coords.length;i++)if(F(i)&&!surface[i]){body=true;break;}
    const loaded=body?[]:exterior.filter(f=>f.every(F)),area=new Map();
    for(const f of loaded)for(const i of f)area.set(i,(area.get(i)||0)+faceSize(m,f)/f.length);
    for(let i=0;i<m.coords.length;i++)if(F(i)&&!area.has(i)&&!m.fixed[i*3+d])points.push([i,d,F(i)]);
    for(const f of loaded)faces.push({nodes:f,area:faceSize(m,f),dof:d,traction:f.map(i=>F(i)/area.get(i))});
  }
  return {points,faces};
}

// Equivalent nodal forces on a mesh with mid-side nodes; mid(a,b) gives the node on an edge.
function quadraticForces(m,mid){
  const out=new Map(),fixed=(i,d)=>m.fixed[i*3+d];
  const add=(node,d,v)=>{if(v)out.set(`${node},${d}`,(out.get(`${node},${d}`)||0)+v);};
  const {points,faces}=surfaceLoads(m);
  for(const [i,d,v] of points)add(i,d,v);
  for(const {nodes:f,area:A,dof:d,traction:t} of faces){
    const corner=(i,v)=>{if(!fixed(i,d))add(i,d,v);};
    const edge=(a,b,v)=>{if(!(fixed(a,d)&&fixed(b,d)))add(mid(a,b),d,v);};
    if(m.dimension===2){corner(f[0],A*t[0]/6);corner(f[1],A*t[1]/6);edge(f[0],f[1],A*(t[0]+t[1])/3);}
    else for(let k=0;k<3;k++){
      const n=(k+1)%3,a=t[k],b=t[n],c=t[(k+2)%3];
      corner(f[k],A*(2*a-b-c)/60);edge(f[k],f[n],A*(2*a+2*b+c)/15);
    }
  }
  return out;
}

module.exports={surfaceLoads,quadraticForces,faceSize,fromPayload,exteriorFaces,outwardNormal,faceKey,region};
