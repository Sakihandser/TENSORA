'use strict';
// Vibration -> noise: CalculiX solves the harmonic response of the structure regions
// (the same adapter as the dynamics module), Elmer solves the sound field it drives.
// One-way coupling: the pressure acting back on the structure is neglected.
const fs=require('node:fs/promises');
const path=require('node:path');
const Harmonic=require('../dynamics-calculix');
const DynamicsSettings=require('../dynamics-settings');
const Elmer=require('./elmer');
const {region}=require('./model');

async function run(m,s,ctx){
  const N=m.coords.length,fluid=[],solid=[];
  m.elements.forEach((_,e)=>(region(s,'acoustic',m.elementRegions[e],'acoustic')?fluid:solid).push(e));
  if(!fluid.length)throw Error('请指定哪些区域是传声介质。');
  if(!solid.length)throw Error('至少需要保留一个区域作为振动结构。');
  // Structure submodel with its own node numbers.
  const index=new Int32Array(N).fill(-1),nodes=[];
  for(const e of solid)for(const n of m.elements[e])if(index[n]<0){index[n]=nodes.length;nodes.push(n);}
  const force=new Float64Array(nodes.length*3),fixed=new Uint8Array(nodes.length*3);
  nodes.forEach((n,i)=>{for(let d=0;d<3;d++){force[i*3+d]=m.force[n*3+d];fixed[i*3+d]=m.fixed[n*3+d];}});
  if(!force.some(Boolean))throw Error('振动结构上没有载荷，请在结构区域施加简谐力的幅值。');
  const used=[...new Set(solid.map(e=>m.elementMaterial[e]))];
  const structure={dimension:m.dimension,coords:nodes.map(n=>m.coords[n]),elements:solid.map(e=>m.elements[e].map(n=>index[n])),
    elementMaterial:Int32Array.from(solid.map(e=>used.indexOf(m.elementMaterial[e]))),materials:used.map(k=>m.materials[k]),force,fixed,boundaries:[]};
  const first=s.frequencies[0],last=s.frequencies.at(-1);
  // Modal damping: the added ratio plus half the loss factor, averaged over the structure
  // with the weight E·V, i.e. in proportion to the strain energy at equal strain.
  let stiffness=0,loss=0;
  solid.forEach(e=>{const mat=m.materials[m.elementMaterial[e]],w=mat.E*Elmer.elementSize(m,e);stiffness+=w;loss+=w*(mat.study.lossFactor||0);});
  const damping=s.structuralDamping/100+loss/(stiffness||1)/2;
  const settings=DynamicsSettings.normalize({analysis:'harmonic',planeMode:s.planeMode==='strain'?1:0,elementOrder:'quadratic',threads:s.threads,
    freqMin:first*0.99,freqMax:last*1.01,freqPoints:30,dampingRatio:damping,harmonicModes:s.structuralModes});
  const dir=path.join(ctx.dir,'structure');
  await fs.mkdir(dir,{recursive:true});
  // CalculiX places its own frequencies between the resonances; keep complex displacements only.
  const sweep=[];
  const outcome=await Harmonic.run(structure,settings,{...ctx,dir,progress:(phase,fraction)=>ctx.progress('structure',(fraction||0)*0.4),
    writeFrame:async(f,value)=>{
      const re=new Float32Array(nodes.length*3),im=new Float32Array(nodes.length*3);
      [['ux','phx'],['uy','phy'],['uz','phz']].forEach(([u,p],d)=>{for(let i=0;i<nodes.length;i++){
        const a=f[p][i]*Math.PI/180;re[i*3+d]=f[u][i]*Math.cos(a);im[i*3+d]=f[u][i]*Math.sin(a);
      }});
      sweep.push({value,re,im});
    }});
  if(outcome.termination)throw Error(outcome.termination.message);
  sweep.sort((a,b)=>a.value-b.value);
  const at=frequency=>{
    let k=sweep.findIndex(f=>f.value>=frequency);
    if(k<0)k=sweep.length-1;
    if(k===0)return {a:sweep[0],b:sweep[0],t:0};
    const a=sweep[k-1],b=sweep[k];
    return {a,b,t:Math.min(1,Math.max(0,(frequency-a.value)/(b.value-a.value||1)))};
  };
  const motion=k=>{
    const {a,b,t}=at(s.frequencies[k]),re=new Float64Array(N*3),im=new Float64Array(N*3);
    nodes.forEach((n,i)=>{for(let d=0;d<3;d++){re[n*3+d]=a.re[i*3+d]*(1-t)+b.re[i*3+d]*t;im[n*3+d]=a.im[i*3+d]*(1-t)+b.im[i*3+d]*t;}});
    return {re,im};
  };
  // Structure displacement shown together with the sound field.
  let written=0;
  const writeFrame=(fields,value)=>{
    const {re,im}=motion(written++),umag=new Float32Array(N).fill(NaN);
    for(const n of nodes)umag[n]=Math.hypot(...[0,1,2].map(d=>Math.hypot(re[n*3+d],im[n*3+d])));
    return ctx.writeFrame({...fields,umag},value);
  };
  const sound=await Elmer.acoustic(m,s,{...ctx,writeFrame,progress:(phase,fraction)=>ctx.progress(phase,0.4+0.6*(fraction||0))},{elements:fluid,motion});
  const modes=(outcome.modes||[]).filter(v=>v.frequency>0).map(v=>v.frequency),near=modes.filter(v=>v>=first&&v<=last);
  return {...sound,solver:`CalculiX 2.22 + ${Elmer.SOLVER}`,cpuThreads:Math.max(outcome.cpuThreads,sound.cpuThreads),
    metrics:[...sound.metrics,{key:'mode',label:['结构第一阶固有频率','First structural frequency'],value:modes[0]??null,unit:'Hz'}],
    notes:[...sound.notes,['采用单向耦合，未计入声压对结构的反作用；对轻质结构或液体介质，误差会明显增大。','One-way coupling: the pressure acting back on the structure is neglected, which is inaccurate for very light structures or in liquids.'],
      [`结构总阻尼比 ${(damping*100).toPrecision(3)} %，由附加阻尼比与材料损耗因子的一半相加得到。`,`Total structural damping ratio ${(damping*100).toPrecision(3)} %: the added ratio plus half the material loss factor.`]],
    meta:{...sound.meta,structuralModes:near}};
}

module.exports={run};
