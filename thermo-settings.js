(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.ThermoSettings=api;
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';

  const ANALYSES=[
    {id:'steady',name:'稳态热力耦合',
      help:'求解稳态温度场及其引起的热膨胀、位移与热应力（可叠加外载荷，CalculiX 支持弹塑性与大变形）。'},
    {id:'transient',name:'瞬态热力耦合',
      help:'沿时间推进求解瞬态导热与结构热应力演化，支持随时间变化的热载荷与逐帧回放。'},
    {id:'thermal',name:'纯传热分析',
      help:'仅求解稳态或瞬态温度场与热流密度，不要求施加结构位移约束。'}
  ];
  const ANALYSIS_IDS=ANALYSES.map(a=>a.id);

  const SOLVERS=[
    {id:'calculix',name:'CalculiX 2.22',
      help:'支持全耦合 / 顺序弱耦合、稳态 / 瞬态、线性 / 二次单元、对流 / 热流 / 辐射换热、J2 弹塑性（含塑性生热）与大变形。'},
    {id:'mfem',name:'MFEM 4.10',
      help:'调用随包 MFEM 4.10 有限元库求解线性 H1 稳态 / 瞬态传热与顺序线弹性热力耦合（固定温度、对流换热、热流密度与体热源）。'}
  ];
  const SOLVER_IDS=SOLVERS.map(s=>s.id);

  const BOUNDARY_KINDS=[
    {id:'adiabatic',name:'绝热边界'},
    {id:'temperature',name:'固定温度'},
    {id:'gaussianTemp',name:'局部高斯温度场'},
    {id:'convection',name:'对流换热'},
    {id:'heatFlux',name:'表面热流'},
    {id:'radiation',name:'表面辐射'}
  ];
  const BOUNDARY_KIND_IDS=BOUNDARY_KINDS.map(k=>k.id);

  const GAUSSIAN_AXES=['xy','xz','yz','xyz'];
  const STEADY_SEQUENCES=['simultaneous','thermal-first'];
  const LOAD_SHAPES=['step','ramp','sine','pulse','table'];
  const LIMITS={nodes:200000,elements:600000,frames:200,steps:10000};

  const DEFAULTS={
    analysis:'steady',
    solver:'calculix',
    coupling:'coupled',        // 'coupled' | 'uncoupled' (CalculiX)
    thermalMode:'steady',      // 'steady' | 'transient' (for analysis==='thermal')
    planeMode:0,               // 0 plane stress, 1 plane strain (2D)
    elementOrder:'quadratic',  // 'quadratic' | 'linear' (CalculiX; MFEM uses linear)
    finiteStrain:false,
    includeMechanicalLoads:true,
    referenceTemp:20,          // stress-free reference temperature (°C)
    initialTemp:20,            // initial temperature (°C)
    volumetricHeat:0,          // global internal heat generation (W/m³)
    steadyFrames:1,            // 1 = final state only; >1 = quasi-static incremental curve
    steadySequence:'simultaneous', // 'simultaneous' | 'thermal-first'
    fieldTemp:null,            // optional domain-wide Gaussian prescribed T(x,y) (e.g. 2D thin plate)
    endTime:100,               // transient end time (s)
    timeStep:5,                // initial or fixed time step (s)
    directStepping:false,      // CalculiX DIRECT vs adaptive
    frames:21,                 // saved frames for transient
    threads:0,
    load:{shape:'step',factor:1,frequency:0.05,duration:20,rise:10,table:[[0,0],[1,1]]},
    boundaries:{},
    displacements:{},          // boundaryId -> {ux, uy, uz} (m; null = free)
    heatSources:{},
    materials:{}
  };

  const finite=v=>Number.isFinite(Number(v));
  const num=(v,fallback)=>v===undefined||v===null||v===''?fallback:Number(v);
  function range(value,name,lo,hi,{integer=false,openLo=false}={}){
    const n=Number(value);
    if(!Number.isFinite(n)||(integer&&!Number.isInteger(n))||(openLo?!(n>lo):n<lo)||n>hi){
      throw Error(`${name}须在 ${lo} 至 ${hi} 之间。`);
    }
    return n;
  }

  function isTransient(s){
    return s.analysis==='transient'||(s.analysis==='thermal'&&s.thermalMode==='transient');
  }

  function normalizeLoad(raw={}){
    const d=DEFAULTS.load,shape=LOAD_SHAPES.includes(raw.shape)?raw.shape:d.shape;
    const factor=range(num(raw.factor,d.factor),'载荷系数',-1e6,1e6);
    const out={shape,factor};
    if(shape==='ramp')out.rise=range(num(raw.rise,d.rise),'上升时间',0,1e9,{openLo:true});
    if(shape==='sine')out.frequency=range(num(raw.frequency,d.frequency),'热载荷频率',0,1e6,{openLo:true});
    if(shape==='pulse'){
      out.duration=range(num(raw.duration,d.duration),'持续时间',0,1e9,{openLo:true});
      out.rise=range(num(raw.rise,Math.min(d.rise,out.duration/4)),'上升时间',0,out.duration/2);
    }
    if(shape==='table'){
      const rows=Array.isArray(raw.table)?raw.table:[];
      if(rows.length<2||rows.length>2000)throw Error('热载荷时程表需要 2–2000 个“时间, 系数”点。');
      out.table=rows.map((p,i)=>{
        const t=Number(p?.[0]),v=Number(p?.[1]);
        if(!Number.isFinite(t)||!Number.isFinite(v)||t<0)throw Error('热载荷时程表包含无效数值。');
        if(i>0&&t<=Number(rows[i-1][0]))throw Error('热载荷时程表的时间须严格递增。');
        return [t,v];
      });
    }
    return out;
  }

  function loadSamples(load,endTime){
    const s=normalizeLoad(load),T=Number(endTime);
    if(!(T>0))throw Error('计算时长必须大于零。');
    if(s.shape==='step')return [[0,s.factor],[T,s.factor]];
    if(s.shape==='ramp'){
      const r=Math.min(s.rise,T);
      return r<T?[[0,0],[r,s.factor],[T,s.factor]]:[[0,0],[T,s.factor*T/s.rise]];
    }
    if(s.shape==='pulse'){
      const dur=s.duration,r=Math.min(s.rise,dur/2);
      const pts=[[0,0]];
      if(r>0)pts.push([r,s.factor]);else pts[0]=[0,s.factor];
      if(dur-r>r)pts.push([dur-r,s.factor]);
      pts.push([dur,0]);
      if(T>dur)pts.push([T,0]);
      return pts.filter(p=>p[0]<=T*(1+1e-9));
    }
    if(s.shape==='sine'){
      const count=Math.min(400,Math.max(40,Math.ceil(s.frequency*T*24)));
      return Array.from({length:count+1},(_,i)=>{const t=T*i/count;return [t,s.factor*Math.sin(2*Math.PI*s.frequency*t)];});
    }
    const pts=s.table.map(p=>[p[0],p[1]]);
    if(pts[0][0]>0)pts.unshift([0,pts[0][1]]);
    if(pts.at(-1)[0]<T)pts.push([T,pts.at(-1)[1]]);
    return pts;
  }

  function normalizeGaussian(raw={}){
    const axis=GAUSSIAN_AXES.includes(raw.axis)?raw.axis:'xy';
    const baseTemp=range(num(raw.baseTemp,20),'基准温度',-273.14,1e5);
    const deltaTemp=range(num(raw.deltaTemp,380),'温升幅值',-1e5,1e5);
    if(baseTemp+deltaTemp<=-273.14)throw Error('高斯温度场最低温度不能低于绝对零度。');
    return {
      baseTemp,
      deltaTemp,
      centerX:range(num(raw.centerX,0),'热源中心 X',-1e6,1e6),
      centerY:range(num(raw.centerY,0),'热源中心 Y',-1e6,1e6),
      centerZ:range(num(raw.centerZ,0),'热源中心 Z',-1e6,1e6),
      radius:range(num(raw.radius,0.015),'热源半径',0,1e6,{openLo:true}),
      axis
    };
  }

  function evalGaussianTemp(g,x,y,z=0){
    const dx=x-g.centerX,dy=y-g.centerY,dz=z-(g.centerZ||0);
    const r2=g.axis==='xyz'?dx*dx+dy*dy+dz*dz
      :g.axis==='xz'?dx*dx+dz*dz
      :g.axis==='yz'?dy*dy+dz*dz
      :dx*dx+dy*dy;
    return g.baseTemp+g.deltaTemp*Math.exp(-r2/(g.radius*g.radius));
  }

  function normalizeBoundary(raw){
    if(!raw||typeof raw!=='object')return {kind:'adiabatic'};
    const kind=BOUNDARY_KIND_IDS.includes(raw.kind)?raw.kind:'adiabatic';
    if(kind==='adiabatic')return {kind};
    if(kind==='temperature'){
      return {kind,temperature:range(num(raw.temperature,100),'固定温度',-273.14,1e5)};
    }
    if(kind==='gaussianTemp'){
      return {kind,...normalizeGaussian(raw)};
    }
    if(kind==='convection'){
      return {
        kind,
        coefficient:range(num(raw.coefficient,25),'对流换热系数',0,1e7,{openLo:true}),
        ambient:range(num(raw.ambient,20),'环境温度',-273.14,1e5)
      };
    }
    if(kind==='heatFlux'){
      return {kind,flux:range(num(raw.flux,1000),'表面热流密度',-1e10,1e10)};
    }
    if(kind==='radiation'){
      return {
        kind,
        emissivity:range(num(raw.emissivity,0.8),'表面发射率',0,1,{openLo:true}),
        ambient:range(num(raw.ambient,20),'环境温度',-273.14,1e5)
      };
    }
    return {kind:'adiabatic'};
  }

  function normalizeDisplacement(raw){
    if(!raw||typeof raw!=='object')return null;
    const out={};
    let any=false;
    for(const k of ['ux','uy','uz']){
      if(raw[k]===null||raw[k]===undefined||raw[k]==='')continue;
      out[k]=range(raw[k],`边界位移 ${k}`, -1e4, 1e4);
      any=true;
    }
    return any?out:null;
  }

  function normalizeMaterialCard(raw){
    if(!raw||typeof raw!=='object')return {};
    const out={};
    if(raw.cardId)out.cardId=String(raw.cardId).trim().slice(0,120);
    if(raw.cardName)out.cardName=String(raw.cardName).trim().slice(0,160);
    if(raw.thermalConductivity!=null&&raw.thermalConductivity!==''){
      out.thermalConductivity=range(raw.thermalConductivity,'导热系数',0,1e6,{openLo:true});
    }
    if(raw.specificHeat!=null&&raw.specificHeat!==''){
      out.specificHeat=range(raw.specificHeat,'比热容',0,1e6,{openLo:true});
    }
    if(raw.thermalExpansion!=null&&raw.thermalExpansion!==''){
      // Normalized settings store thermalExpansion in SI (1/K).
      out.thermalExpansion=range(raw.thermalExpansion,'线膨胀系数',-1e-2,1e-2);
    }
    if(raw.emissivity!=null&&raw.emissivity!==''){
      out.emissivity=range(raw.emissivity,'表面发射率',0.01,1);
    }
    if(raw.maxTemp!=null&&raw.maxTemp!==''){
      out.maxTemp=range(raw.maxTemp,'最高适用温度',-273.14,1e5);
    }
    const model=raw.model==='plastic'?'plastic':'elastic';
    out.model=model;
    if(model==='plastic'){
      out.yieldStress=range(num(raw.yieldStress,235e6),'屈服应力',0,1e12,{openLo:true});
      out.tangentModulus=range(num(raw.tangentModulus,1e9),'切线模量',0,1e12);
      out.inelasticHeatFraction=range(num(raw.inelasticHeatFraction,0),'塑性生热系数',0,1);
    }
    if(Array.isArray(raw.tempTable)&&raw.tempTable.length){
      if(raw.tempTable.length<2||raw.tempTable.length>50)throw Error('温变材料表需要 2–50 个温度点。');
      const rows=raw.tempTable.map(row=>{
        const entry={temp:range(row?.temp,'温变表温度',-273.14,1e5)};
        if(row?.thermalConductivity!=null&&row.thermalConductivity!=='')entry.thermalConductivity=range(row.thermalConductivity,'温变导热系数',0,1e6,{openLo:true});
        if(row?.specificHeat!=null&&row.specificHeat!=='')entry.specificHeat=range(row.specificHeat,'温变比热容',0,1e6,{openLo:true});
        if(row?.thermalExpansion!=null&&row.thermalExpansion!=='')entry.thermalExpansion=range(row.thermalExpansion,'温变线膨胀系数',-1e-2,1e-2);
        if(row?.elasticModulus!=null&&row.elasticModulus!=='')entry.elasticModulus=range(row.elasticModulus,'温变弹性模量',0,1e14,{openLo:true});
        if(row?.poissonRatio!=null&&row.poissonRatio!=='')entry.poissonRatio=range(row.poissonRatio,'温变泊松比',-0.999,0.4999);
        if(row?.yieldStress!=null&&row.yieldStress!=='')entry.yieldStress=range(row.yieldStress,'温变屈服应力',0,1e12,{openLo:true});
        if(row?.tangentModulus!=null&&row.tangentModulus!=='')entry.tangentModulus=range(row.tangentModulus,'温变切线模量',0,1e12);
        return entry;
      }).sort((a,b)=>a.temp-b.temp);
      for(let i=1;i<rows.length;i++){
        if(rows[i].temp<=rows[i-1].temp)throw Error('温变材料表的温度点不能重复。');
      }
      out.tempTable=rows;
    }
    return out;
  }

  function normalize(raw={}){
    const d=DEFAULTS;
    const analysis=ANALYSIS_IDS.includes(raw.analysis)?raw.analysis:d.analysis;
    const solver=SOLVER_IDS.includes(raw.solver)?raw.solver:d.solver;
    const coupling=raw.coupling==='uncoupled'?'uncoupled':'coupled';
    const thermalMode=raw.thermalMode==='transient'?'transient':'steady';
    const planeMode=Number(raw.planeMode)===1?1:0;
    const elementOrder=solver==='mfem'?'linear':(raw.elementOrder==='linear'?'linear':'quadratic');
    const finiteStrain=solver==='calculix'&&analysis!=='thermal'&&Boolean(raw.finiteStrain);
    const includeMechanicalLoads=raw.includeMechanicalLoads!==false;
    const referenceTemp=range(num(raw.referenceTemp,d.referenceTemp),'参考温度',-273.14,1e5);
    const initialTemp=range(num(raw.initialTemp,d.initialTemp),'初始温度',-273.14,1e5);
    const volumetricHeat=range(num(raw.volumetricHeat,d.volumetricHeat),'体热源强度',-1e12,1e12);
    const steadyFrames=range(num(raw.steadyFrames,d.steadyFrames),'稳态增量帧数',1,100,{integer:true});
    const steadySequence=STEADY_SEQUENCES.includes(raw.steadySequence)?raw.steadySequence:d.steadySequence;
    const fieldTemp=raw.fieldTemp&&raw.fieldTemp.kind==='gaussian'?{kind:'gaussian',...normalizeGaussian(raw.fieldTemp)}:null;
    const threads=range(num(raw.threads,d.threads),'CPU 线程数',0,64,{integer:true});
    const out={
      analysis,solver,coupling,thermalMode,planeMode,elementOrder,finiteStrain,includeMechanicalLoads,
      referenceTemp,initialTemp,volumetricHeat,steadyFrames,steadySequence,fieldTemp,threads,
      boundaries:{},displacements:{},heatSources:{},materials:{}
    };
    if(isTransient(out)){
      out.endTime=range(num(raw.endTime,d.endTime),'计算时长',0,1e9,{openLo:true});
      out.timeStep=range(num(raw.timeStep,d.timeStep),'时间步长',0,out.endTime,{openLo:true});
      if(Math.ceil(out.endTime/out.timeStep)>LIMITS.steps)throw Error(`时间步总数不能超过 ${LIMITS.steps} 步，请增大时间步长。`);
      out.directStepping=solver==='mfem'?true:Boolean(raw.directStepping);
      out.frames=range(num(raw.frames,d.frames),'保存帧数',2,LIMITS.frames,{integer:true});
      out.load=normalizeLoad(raw.load||d.load);
    }else{
      out.endTime=num(raw.endTime,d.endTime);
      out.timeStep=num(raw.timeStep,d.timeStep);
      out.directStepping=Boolean(raw.directStepping);
      out.frames=num(raw.frames,d.frames);
    }
    for(const [id,b] of Object.entries(raw.boundaries||{})){
      const entry=normalizeBoundary(b);
      if(entry.kind!=='adiabatic')out.boundaries[String(id)]=entry;
    }
    for(const [id,disp] of Object.entries(raw.displacements||{})){
      const entry=normalizeDisplacement(disp);
      if(entry)out.displacements[String(id)]=entry;
    }
    for(const [id,q] of Object.entries(raw.heatSources||{})){
      if(q===null||q===undefined||q==='')continue;
      const val=range(q,'区域体热源',-1e12,1e12);
      if(val!==0)out.heatSources[String(id)]=val;
    }
    for(const [id,card] of Object.entries(raw.materials||{})){
      if(card&&typeof card==='object')out.materials[String(id)]=normalizeMaterialCard(card);
    }
    if(solver==='mfem'){
      if(Object.values(out.boundaries).some(b=>b.kind==='radiation'))throw Error('MFEM 4.10 路径暂不支持表面辐射换热，请切换为 CalculiX 2.22。');
      if(Object.values(out.materials).some(m=>m.model==='plastic'))throw Error('MFEM 4.10 路径仅支持线弹性热力耦合，弹塑性计算请切换为 CalculiX 2.22。');
      if(Object.values(out.materials).some(m=>Array.isArray(m.tempTable)&&m.tempTable.length))throw Error('MFEM 4.10 路径暂不支持温变材料参数表，请切换为 CalculiX 2.22。');
    }
    return out;
  }

  return {ANALYSES,ANALYSIS_IDS,SOLVERS,SOLVER_IDS,BOUNDARY_KINDS,BOUNDARY_KIND_IDS,GAUSSIAN_AXES,STEADY_SEQUENCES,LOAD_SHAPES,LIMITS,DEFAULTS,
    isTransient,normalizeLoad,loadSamples,normalizeGaussian,evalGaussianTemp,normalizeBoundary,normalizeDisplacement,normalizeMaterialCard,normalize};
});
