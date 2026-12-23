'use strict';
// OpenGeoSys 6.5.9 adapter: steady and transient seepage (LIQUID_FLOW) and Biot
// consolidation (HYDRO_MECHANICS). Writes VTU meshes and the .prj project file.
const fs=require('node:fs/promises');
const path=require('node:path');
const {existsSync}=require('node:fs');
const {ROOT,PYTHON,runTool,readVtu}=require('./process');
const {exteriorFaces,outwardNormal,faceKey,faceSize,quadraticForces}=require('./model');

const RUNTIME=path.join(ROOT,'third_party','opengeosys','runtime-win-x64');
const SOLVER='OpenGeoSys 6.5.9';
const G=9.81,DAY=86400;
const n=v=>{if(!Number.isFinite(v))throw Error('OpenGeoSys 输入数值无效。');return String(Number(v.toPrecision(14)));};
const EDGE={2:[[0,1],[1,2],[2,0]],3:[[0,1],[1,2],[2,0],[0,3],[1,3],[2,3]]};

function vtu(points,cells,type,pointData,cellData){
  const array=(name,kind,values,width=1)=>`<DataArray type="${kind}" Name="${name}" ${width>1?`NumberOfComponents="${width}" `:''}format="ascii">\n${values.join(' ')}\n</DataArray>`;
  const width=cells[0]?.length||1;
  return `<?xml version="1.0"?>
<VTKFile type="UnstructuredGrid" version="1.0" byte_order="LittleEndian" header_type="UInt64"><UnstructuredGrid>
<Piece NumberOfPoints="${points.length}" NumberOfCells="${cells.length}">
<PointData>${Object.entries(pointData).map(([k,[kind,v]])=>array(k,kind,v)).join('\n')}</PointData>
<CellData>${Object.entries(cellData).map(([k,[kind,v]])=>array(k,kind,v)).join('\n')}</CellData>
<Points>${array('Points','Float64',points.map(p=>p.map(n).join(' ')),3)}</Points>
<Cells>${array('connectivity','Int64',cells.map(c=>c.join(' ')))}
${array('offsets','Int64',cells.map((_,i)=>(i+1)*width))}
${array('types','UInt8',cells.map(()=>type))}</Cells>
</Piece></UnstructuredGrid></VTKFile>
`;
}

// Linear mesh plus optional mid-side nodes.
function mesh(m,quadratic){
  const points=m.coords.map(p=>[...p]),mids=new Map(),parents=[];
  const mid=(a,b)=>{
    const p=Math.min(a,b),q=Math.max(a,b),key=`${p},${q}`;
    if(!mids.has(key)){mids.set(key,points.length);parents.push([p,q]);points.push(points[p].map((v,d)=>(v+points[q][d])/2));}
    return mids.get(key);
  };
  const cells=m.elements.map(e=>quadratic?[...e,...EDGE[m.dimension].map(([a,b])=>mid(e[a],e[b]))]:[...e]);
  const face=f=>!quadratic?[...f]:m.dimension===2?[...f,mid(f[0],f[1])]:[...f,mid(f[0],f[1]),mid(f[1],f[2]),mid(f[2],f[0])];
  const types=m.dimension===2?{cell:quadratic?22:5,face:quadratic?21:3}:{cell:quadratic?24:10,face:quadratic?22:5};
  return {points,cells,parents,face,types,mid};
}

const constant=(name,value)=>`<property><name>${name}</name><type>Constant</type><value>${value}</value></property>`;
const parameter=(name,value)=>`<parameter><name>${name}</name><type>Constant</type><value>${n(value)}</value></parameter>`;

async function run(m,s,ctx){
  const {dir}=ctx,N=m.coords.length,dim=m.dimension,up=dim-1;
  const consolidation=s.analysis==='consolidation',steady=s.analysis==='steady';
  const grid=mesh(m,consolidation),weight=s.fluidDensity*G;
  const work=path.join(dir,'ogs'),out=path.join(work,'out');
  await fs.mkdir(out,{recursive:true});
  const files=[fs.writeFile(path.join(work,'bulk.vtu'),vtu(grid.points,grid.cells,grid.types.cell,{},{MaterialIDs:['Int32',Array.from(m.elementMaterial)]}))];
  const meshes=['bulk'],parameters=[],flowConditions=[];
  const owner=new Map(exteriorFaces(m).map(f=>[faceKey(f.nodes),f.element]));
  // One boundary mesh per named boundary, carrying the nodal pressure when it varies.
  m.boundaries.forEach((b,index)=>{
    const set=s.boundaries.flow[b.id];
    if(!set)return;
    const faces=b.faces.filter(f=>owner.has(faceKey(f)));
    if(!faces.length)return;
    const local=new Map(),ids=[],cells=faces.map(f=>grid.face(f).map(i=>{if(!local.has(i)){local.set(i,ids.length);ids.push(i);}return local.get(i);}));
    const name=`b${index}`,data={bulk_node_ids:['UInt64',ids]};
    if(set.kind==='flux'){
      parameters.push(parameter(name,set.flux));
      flowConditions.push(`<boundary_condition><mesh>${name}</mesh><type>Neumann</type><parameter>${name}</parameter></boundary_condition>`);
    }else{
      data[name]=['Float64',ids.map(i=>n(set.kind==='head'?weight*(set.head-grid.points[i][up]):set.pressure*1000))];
      parameters.push(`<parameter><name>${name}</name><type>MeshNode</type><mesh>${name}</mesh><field_name>${name}</field_name></parameter>`);
      flowConditions.push(`<boundary_condition><mesh>${name}</mesh><type>Dirichlet</type><parameter>${name}</parameter></boundary_condition>`);
    }
    meshes.push(name);
    files.push(fs.writeFile(path.join(work,`${name}.vtu`),vtu(ids.map(i=>grid.points[i]),cells,grid.types.face,data,{bulk_element_ids:['UInt64',faces.map(f=>owner.get(faceKey(f)))]})));
  });

  // Output times: evenly spaced for seepage, denser at the start for consolidation.
  const T=s.duration*DAY,count=steady?1:s.frames-1,sub=steady?1:Math.max(4,Math.ceil((dim===2?120:60)/count)); // backward Euler needs many small steps
  const times=steady?[1]:Array.from({length:count},(_,i)=>T*(consolidation?((i+1)/count)**2:(i+1)/count));
  const steps=[];
  if(consolidation){times.unshift(T*1e-6);steps.push(T*1e-6);}
  for(let i=consolidation?1:0;i<times.length;i++){const from=i?times[i-1]:0;for(let k=0;k<sub;k++)steps.push((times[i]-from)/sub);}

  const point=async(name,ids,data)=>fs.writeFile(path.join(work,`${name}.vtu`),
    vtu(ids.map(i=>grid.points[i]),ids.map((_,i)=>[i]),1,{bulk_node_ids:['UInt64',ids],...data},{}));
  const mediumOf=(mat,id)=>{
    const p=mat.study,k=p.conductivity*s.viscosity*1e-3/weight,compress=s.fluidCompressibility*1e-9;
    const liquid=consolidation&&compress>0
      ?`<property><name>density</name><type>Linear</type><reference_value>${n(s.fluidDensity)}</reference_value><independent_variable><variable_name>liquid_phase_pressure</variable_name><reference_condition>0</reference_condition><slope>${n(compress)}</slope></independent_variable></property>`
      :constant('density',n(s.fluidDensity));
    return `<medium id="${id}"><phases><phase><type>AqueousLiquid</type><properties>${constant('viscosity',n(s.viscosity*1e-3))}${liquid}</properties></phase>
${consolidation?`<phase><type>Solid</type><properties>${constant('density',n(mat.rho||2650))}</properties></phase>`:''}</phases>
<properties>${constant('permeability',n(k))}${constant('reference_temperature','293.15')}${constant('porosity',n(p.porosity))}
${consolidation?constant('biot_coefficient',n(p.biot)):constant('storage',steady?'0':n(p.storage*1e-6+p.porosity*compress))}</properties></medium>`;
  };
  const zero=Array(dim).fill('0').join(' ');
  parameters.push(parameter('p0',0));
  let process,variables,solver,extraMeshes='';
  if(consolidation){
    m.materials.forEach((mat,k)=>parameters.push(parameter(`E${k}`,mat.E),parameter(`nu${k}`,mat.nu)));
    parameters.push(`<parameter><name>u0</name><type>Constant</type><values>${zero}</values></parameter>`,parameter('zero',0));
    const conditions=[];
    for(let d=0;d<dim;d++){
      const ids=[];
      for(let i=0;i<N;i++)if(m.fixed[i*3+d])ids.push(i);
      grid.parents.forEach(([p,q],i)=>{if(m.fixed[p*3+d]&&m.fixed[q*3+d])ids.push(N+i);});
      if(!ids.length)continue;
      files.push(point(`fix${d}`,ids,{}));meshes.push(`fix${d}`);
      conditions.push(`<boundary_condition><mesh>fix${d}</mesh><type>Dirichlet</type><component>${d}</component><parameter>zero</parameter></boundary_condition>`);
    }
    if(!conditions.length)throw Error('模型没有约束，请先设置固定位置。');
    const forces=quadraticForces(m,grid.mid),sources=[];
    for(let d=0;d<dim;d++){
      const entries=[...forces].filter(([key])=>key.endsWith(`,${d}`)).map(([key,v])=>[Number(key.split(',')[0]),v]);
      if(!entries.length)continue;
      const name=`load${d}`;
      files.push(point(name,entries.map(e=>e[0]),{[name]:['Float64',entries.map(e=>n(e[1]))]}));meshes.push(name);
      parameters.push(`<parameter><name>${name}</name><type>MeshNode</type><mesh>${name}</mesh><field_name>${name}</field_name></parameter>`);
      sources.push(`<source_term><mesh>${name}</mesh><type>Nodal</type><component>${d}</component><parameter>${name}</parameter></source_term>`);
    }
    process=`<process><name>flow</name><type>HYDRO_MECHANICS</type><integration_order>4</integration_order>
${m.materials.map((_,k)=>`<constitutive_relation id="${k}"><type>LinearElasticIsotropic</type><youngs_modulus>E${k}</youngs_modulus><poissons_ratio>nu${k}</poissons_ratio></constitutive_relation>`).join('\n')}
<process_variables><displacement>displacement</displacement><pressure>pressure</pressure></process_variables>
<secondary_variables><secondary_variable internal_name="sigma" output_name="sigma"/><secondary_variable internal_name="velocity" output_name="velocity"/></secondary_variables>
<specific_body_force>${zero}</specific_body_force></process>`;
    variables=`<process_variable><name>displacement</name><components>${dim}</components><order>2</order><initial_condition>u0</initial_condition>
<boundary_conditions>${conditions.join('\n')}</boundary_conditions>${sources.length?`<source_terms>${sources.join('\n')}</source_terms>`:''}</process_variable>
<process_variable><name>pressure</name><components>1</components><order>1</order><initial_condition>p0</initial_condition>${flowConditions.length?`<boundary_conditions>${flowConditions.join('\n')}</boundary_conditions>`:''}</process_variable>`;
    solver='<nonlinear_solver><name>nonlinear</name><type>Newton</type><max_iter>50</max_iter><linear_solver>linear</linear_solver></nonlinear_solver>';
  }else{
    if(!steady){
      parameters.pop();
      parameters.push(`<parameter><name>p0</name><type>Function</type><expression>${n(weight)}*(${n(s.initialHead)}-${dim===3?'z':'y'})</expression></parameter>`);
    }
    process=`<process><name>flow</name><type>LIQUID_FLOW</type><integration_order>2</integration_order>
<process_variables><process_variable>pressure</process_variable></process_variables>
<secondary_variables><secondary_variable internal_name="darcy_velocity" output_name="velocity"/></secondary_variables>
<specific_body_force>${[...Array(dim-1).fill('0'),n(-G)].join(' ')}</specific_body_force></process>`;
    variables=`<process_variable><name>pressure</name><components>1</components><order>1</order><initial_condition>p0</initial_condition><boundary_conditions>${flowConditions.join('\n')}</boundary_conditions></process_variable>`;
    solver='<nonlinear_solver><name>nonlinear</name><type>Picard</type><max_iter>20</max_iter><linear_solver>linear</linear_solver></nonlinear_solver>';
  }
  // The problem is linear, so one Newton step solves it. Once the excess pressure has drained away only
  // round-off is left of it and a relative tolerance can never be met; the absolute ones follow from the loads.
  const size=Math.max(...[0,1,2].map(d=>{let lo=Infinity,hi=-Infinity;for(const p of m.coords){if(p[d]<lo)lo=p[d];if(p[d]>hi)hi=p[d];}return hi-lo;}));
  let force=0,stress=0;
  if(consolidation)for(const v of quadraticForces(m,grid.mid).values())force+=Math.abs(v);
  for(const set of Object.values(s.boundaries.flow||{})){
    if(set.kind==='pressure')stress=Math.max(stress,Math.abs(set.pressure)*1000);
    else if(set.kind==='head')stress=Math.max(stress,weight*Math.abs(set.head));
    else if(set.kind==='flux')stress=Math.max(stress,weight*size*Math.abs(set.flux)/Math.min(...m.materials.map(mat=>mat.study.conductivity)));
  }
  stress=Math.max(stress,force/size**(dim-1))||1;
  const spread=Math.sqrt(grid.points.length),softest=Math.min(...m.materials.map(mat=>mat.E));
  const absolute=[1e-7*stress*spread,...Array(dim).fill(1e-7*stress/softest*size*spread)];
  const criterion=consolidation
    ?`<convergence_criterion><type>PerComponentDeltaX</type><norm_type>NORM2</norm_type><abstols>${absolute.map(n).join(' ')}</abstols><reltols>${Array(dim+1).fill('1e-8').join(' ')}</reltols></convergence_criterion>`
    :'<convergence_criterion><type>DeltaX</type><norm_type>NORM2</norm_type><reltol>1e-8</reltol></convergence_criterion>';
  const direct=grid.points.length<=(dim===2?200000:40000);
  const linear=direct?'<eigen><solver_type>SparseLU</solver_type><scaling>true</scaling></eigen>'
    :'<eigen><solver_type>BiCGSTAB</solver_type><precon_type>ILUT</precon_type><max_iteration_step>10000</max_iteration_step><error_tolerance>1e-12</error_tolerance></eigen>';
  const project=`<?xml version="1.0" encoding="UTF-8"?>
<OpenGeoSysProject>
<meshes>${meshes.map(name=>`<mesh>${name}.vtu</mesh>`).join('')}</meshes>
<processes>${process}</processes>
<media>${m.materials.map(mediumOf).join('\n')}</media>
<time_loop><processes><process ref="flow"><nonlinear_solver>nonlinear</nonlinear_solver>${criterion}
<time_discretization><type>BackwardEuler</type></time_discretization>
<time_stepping><type>FixedTimeStepping</type><t_initial>0</t_initial><t_end>${n(times.at(-1))}</t_end><timesteps>${steps.map(v=>`<pair><repeat>1</repeat><delta_t>${n(v)}</delta_t></pair>`).join('')}</timesteps></time_stepping>
</process></processes>
<output><type>VTK</type><prefix>out</prefix><suffix>_{:timestep}</suffix><data_mode>Ascii</data_mode><compress_output>false</compress_output>
<timesteps>${consolidation?'<pair><repeat>1</repeat><each_steps>1</each_steps></pair>':''}<pair><repeat>${count}</repeat><each_steps>${sub}</each_steps></pair></timesteps>
<variables>${consolidation?'<variable>displacement</variable>':''}<variable>pressure</variable><variable>velocity</variable>${consolidation?'<variable>sigma</variable>':''}</variables>
</output></time_loop>
<parameters>${parameters.join('\n')}</parameters>
<process_variables>${variables}</process_variables>
<nonlinear_solvers>${solver}</nonlinear_solvers>
<linear_solvers><linear_solver><name>linear</name>${linear}</linear_solver></linear_solvers>
</OpenGeoSysProject>
`;
  files.push(fs.writeFile(path.join(work,'case.prj'),project));
  await Promise.all(files);
  await fs.copyFile(path.join(work,'case.prj'),path.join(dir,'case.prj'));

  ctx.progress('solving',0);
  const total=steps.length;
  const {code,log,stopped}=await runTool(PYTHON,['-I',path.join(__dirname,'bridge','run_ogs.py'),RUNTIME,'case.prj','out'],{cwd:work,signal:ctx.signal,timeoutMs:ctx.timeoutMs,
    env:{...process.env,OMP_NUM_THREADS:'4',OGS_ASM_THREADS:'4'},
    onLine:line=>{const v=/Time step #(\d+)/i.exec(line);if(v)ctx.progress('solving',Math.min(1,Number(v[1])/total));}});
  await fs.writeFile(path.join(dir,'solver.log'),log);
  const problem=log.split(/\r?\n/).filter(line=>/critical|error:/i.test(line)&&!/OGS terminated/i.test(line)).at(-1);
  if(!stopped&&/nonlinear solver (?:failed|did not converge)|not converged/i.test(log)&&(code||problem))throw Error('OpenGeoSys 计算失败：方程组没有收敛，请检查材料参数、边界条件和计算时长。');
  if(!stopped&&(code||problem))throw Error(`OpenGeoSys 计算失败：${(problem||`退出码 ${code}`).replace(/^.*?(critical|error):\s*/i,'').slice(0,300)}`);

  ctx.progress('processing',0);
  const found=(await fs.readdir(out)).map(name=>[name,Number(/^out_(\d+)\.vtu$/.exec(name)?.[1])]).filter(([,step])=>step>0).sort((a,b)=>a[1]-b[1]);
  const elapsed=[0];for(const step of steps)elapsed.push(elapsed.at(-1)+step);
  const wanted=new Set(consolidation?times.map((_,i)=>1+i*sub):times.map((_,i)=>(i+1)*sub));
  wanted.add(total);
  let last=null,settlement=0,peakPressure=0;
  for(const [name,step] of found){
    if(!wanted.has(step))continue;
    const data=await readVtu(path.join(out,name)).catch(()=>null);
    if(!data?.pressure)continue;
    const f={pressure:new Float32Array(N)};
    for(let i=0;i<N;i++)f.pressure[i]=data.pressure.values[i];
    if(!consolidation){f.head=new Float32Array(N);for(let i=0;i<N;i++)f.head[i]=f.pressure[i]/weight+m.coords[i][up];}
    const v=data.velocity;
    if(v){
      ['vx','vy','vz'].forEach((key,d)=>{f[key]=new Float32Array(N);if(d<v.width)for(let i=0;i<N;i++)f[key][i]=v.values[i*v.width+d];});
      f.vmag=new Float32Array(N);for(let i=0;i<N;i++)f.vmag[i]=Math.hypot(f.vx[i],f.vy[i],f.vz[i]);
    }
    if(consolidation){
      const u=data.displacement,sigma=data.sigma;
      ['ux','uy','uz'].forEach((key,d)=>{f[key]=new Float32Array(N);if(d<dim)for(let i=0;i<N;i++)f[key][i]=u.values[i*u.width+d];});
      f.umag=new Float32Array(N);for(let i=0;i<N;i++)f.umag[i]=Math.hypot(f.ux[i],f.uy[i],f.uz[i]);
      // OGS order: xx, yy, zz, xy, yz, xz (effective stress).
      if(sigma){['sxx','syy','szz','sxy','syz','sxz'].forEach((key,d)=>{f[key]=new Float32Array(N);if(d<sigma.width)for(let i=0;i<N;i++)f[key][i]=sigma.values[i*sigma.width+d];});
        f.vm=new Float32Array(N);for(let i=0;i<N;i++){const [a,b,c,xy,yz,xz]=['sxx','syy','szz','sxy','syz','sxz'].map(key=>f[key][i]);f.vm[i]=Math.sqrt(Math.max(0,((a-b)**2+(b-c)**2+(c-a)**2)/2+3*(xy*xy+yz*yz+xz*xz)));}}
      for(let i=0;i<N;i++)settlement=Math.max(settlement,-f[dim===3?'uz':'uy'][i]);
    }
    for(const p of f.pressure)peakPressure=Math.max(peakPressure,p);
    if(!Array.prototype.every.call(f.pressure,Number.isFinite))throw Error('OpenGeoSys 结果包含无效数值。');
    last=f;
    await ctx.writeFrame(f,steady?0:Number((elapsed[step]/DAY).toPrecision(8)));
  }
  await fs.rm(work,{recursive:true,force:true});
  if(!last)throw Error(stopped?.message||'OpenGeoSys 没有输出结果。');
  const metrics=[];
  if(consolidation)metrics.push({key:'settlement',label:['最大沉降','Largest settlement'],value:settlement,unit:'m'},
    {key:'pressure',label:['最大超静孔压','Peak excess pressure'],value:peakPressure*1e-3,unit:'kPa'},
    {key:'remaining',label:['最终剩余孔压','Excess pressure left'],value:Math.max(...last.pressure)*1e-3,unit:'kPa'});
  else{
    // Inflow through the boundaries that have a prescribed head, pressure or flux.
    let inflow=0;
    for(const b of m.boundaries){
      if(!s.boundaries.flow[b.id])continue;
      for(const f of b.faces){
        const element=owner.get(faceKey(f));if(element===undefined)continue;
        const normal=outwardNormal(m,f,element),mean=['vx','vy','vz'].map(key=>f.reduce((sum,i)=>sum+last[key][i],0)/f.length);
        inflow+=Math.max(0,-(mean[0]*normal[0]+mean[1]*normal[1]+mean[2]*normal[2]))*faceSize(m,f);
      }
    }
    metrics.push({key:'flow',label:['渗流量','Seepage flow'],value:inflow*DAY,unit:dim===2?'m³/(d·m)':'m³/d'},
      {key:'vmag',label:['最大渗流速度','Peak Darcy velocity'],value:Math.max(...last.vmag),unit:'m/s'},
      {key:'pressure',label:['最大孔隙水压力','Peak pore pressure'],value:Math.max(...last.pressure)*1e-3,unit:'kPa'});
  }
  return {solver:SOLVER,cpuThreads:4,metrics,
    notes:consolidation?[['孔压为加载引起的超静孔隙水压力，应力为有效应力。','Pressure is the excess caused by loading; stresses are effective stresses.']]
      :[['按饱和土计算，不求自由水面；孔压为负的区域实际处于非饱和状态。','The soil is taken as saturated without a free surface; negative pressure marks zones that would be unsaturated.']],
    meta:{elementType:grid.types.cell},
    termination:stopped?{code:stopped.code,message:`${stopped.message.replace(/。$/,'')}，已保留完整的时刻。`}:null};
}

module.exports={run,SOLVER,available:()=>existsSync(path.join(RUNTIME,'bin','ApplicationsLib.dll'))&&existsSync(PYTHON)};
