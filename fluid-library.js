// Fluid material library for fluid–structure interaction and conjugate heat
// transfer (CHT / FTSI) workspaces. Records store mechanical & thermal property
// sets passed to SU2 (density, viscosity, cp, k, thermal expansion, Pr_t, and
// ideal-gas constants).
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.FluidLibrary=factory();
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  const MODELS=["incompressible","idealgas"];
  const CATEGORY_DEFS=[
    {id:"water",name:"水与水溶液",color:"#5aa9d6"},
    {id:"gas",name:"气体与蒸汽",color:"#cfe8f3"},
    {id:"thermal_oil",name:"导热油与液压润滑油",color:"#c58b3a"},
    {id:"coolant",name:"电子散热与特种冷却液",color:"#59a993"},
    {id:"liquid_metal",name:"液态金属传热工质",color:"#8c97a3"},
    {id:"liquid",name:"通用液体",color:"#7fb8d8"}
  ];
  const CATEGORIES=CATEGORY_DEFS.map(c=>c.id);
  // Field: [unit label, min, max, required for]
  const FIELDS={
    density:["kg/m³",1e-6,1e6,"all"],
    viscosity:["Pa·s",0,1e6,"all"],
    specificHeat:["J/(kg·K)",1,1e6,"optional"],
    thermalConductivity:["W/(m·K)",1e-6,1e5,"optional"],
    thermalExpansion:["1/K",0,1,"optional"],
    prandtlTurbulent:["1",0.1,10,"optional"],
    molecularWeight:["g/mol",1,1000,"optional"],
    bulkModulus:["Pa",1,1e13,"optional"],
    soundSpeed:["m/s",1,1e5,"optional"],
    gamma:["1",1.0001,3,"idealgas"],
    gasConstant:["J/(kg·K)",1,1e6,"idealgas"],
    temperature:["K",1,1e5,"idealgas"]
  };
  function number(raw,key,required){
    const value=raw[key];
    if(value===null||value===undefined||value===""){
      if(required)throw new Error(`Invalid fluid parameter: ${key}`);
      return null;
    }
    const v=Number(value),[,min,max]=FIELDS[key];
    if(!Number.isFinite(v)||v<min||v>max)throw new Error(`Invalid fluid parameter: ${key}`);
    return v;
  }
  function categoryDef(id){
    return CATEGORY_DEFS.find(c=>c.id===id)||CATEGORY_DEFS[CATEGORY_DEFS.length-1];
  }
  function entry(raw){
    if(!raw||typeof raw!=="object")throw new Error("Invalid fluid record.");
    const id=String(raw.id||""),name=String(raw.name||"").trim();
    if(!/^[a-zA-Z0-9_-]{1,100}$/.test(id)||!name||name.length>160)throw new Error("Invalid fluid ID/name.");
    const model=MODELS.includes(raw.model)?raw.model:"incompressible";
    const category=CATEGORIES.includes(raw.category)?raw.category:(model==="idealgas"?"gas":"liquid");
    const gas=model==="idealgas";
    const defaultColor=categoryDef(category).color;
    const color=/^#[0-9a-fA-F]{6}$/.test(String(raw.color||""))?String(raw.color):defaultColor;
    return {
      id,name,category,model,
      density:number(raw,"density",true),
      viscosity:number(raw,"viscosity",true),
      specificHeat:number(raw,"specificHeat",false),
      thermalConductivity:number(raw,"thermalConductivity",false),
      thermalExpansion:number(raw,"thermalExpansion",false),
      prandtlTurbulent:number(raw,"prandtlTurbulent",false),
      molecularWeight:number(raw,"molecularWeight",false),
      bulkModulus:number(raw,"bulkModulus",false),
      soundSpeed:number(raw,"soundSpeed",false),
      gamma:gas?number(raw,"gamma",true):null,
      gasConstant:gas?number(raw,"gasConstant",true):null,
      temperature:gas?number(raw,"temperature",true):null,
      color,
      notes:String(raw.notes||"").slice(0,12000),
      source:String(raw.source||"").slice(0,2000)
    };
  }
  function normalize(payload){
    if(!payload||!Array.isArray(payload.fluids)||payload.fluids.length>500||!Number.isInteger(payload.revision)||payload.revision<0)throw new Error("Invalid fluid library.");
    const fluids=payload.fluids.map(entry);
    if(new Set(fluids.map(e=>e.id)).size!==fluids.length)throw new Error("Duplicate fluid IDs.");
    return {version:1,revision:payload.revision,fluids};
  }
  // Derived thermo-fluid properties (kinematic viscosity, thermal diffusivity, Prandtl number).
  function thermalProps(f){
    if(!f)return null;
    const rho=Number(f.density),mu=Number(f.viscosity);
    const gas=f.model==="idealgas"||f.category==="gas";
    let cp=f.specificHeat!=null&&Number(f.specificHeat)>0?Number(f.specificHeat):null;
    if(cp===null&&f.gamma>1&&f.gasConstant>0)cp=(f.gamma*f.gasConstant)/(f.gamma-1);
    const k=f.thermalConductivity!=null&&Number(f.thermalConductivity)>0?Number(f.thermalConductivity):null;
    const nu=rho>0&&mu>=0?mu/rho:null;
    const alpha=rho>0&&cp>0&&k>0?k/(rho*cp):null;
    const prandtl=cp>0&&k>0&&mu>=0?(mu*cp)/k:null;
    const prandtlTurbulent=f.prandtlTurbulent!=null&&Number(f.prandtlTurbulent)>0?Number(f.prandtlTurbulent):0.85;
    const thermalExpansion=f.thermalExpansion!=null&&Number(f.thermalExpansion)>=0
      ?Number(f.thermalExpansion):(gas&&f.temperature>0?1/f.temperature:null);
    const molecularWeight=f.molecularWeight!=null&&Number(f.molecularWeight)>0
      ?Number(f.molecularWeight):(f.gasConstant>0?8314.462618/f.gasConstant:(gas?28.96:null));
    const hasThermal=Boolean(cp>0&&k>0);
    let regime="";
    if(prandtl!==null&&prandtl>0){
      if(prandtl<0.1)regime="液态金属区（Pr ≪ 1，热边界层远厚于速度边界层）";
      else if(prandtl<2)regime="气体区（Pr ≈ 1，热边界层与速度边界层厚度相当）";
      else if(prandtl<20)regime="水 / 冷却液区（热边界层薄于速度边界层，高比热散热）";
      else regime="高黏油品区（Pr ≫ 1，热边界层很薄，建议近壁加密）";
    }
    return {cp,k,nu,alpha,prandtl,prandtlTurbulent,thermalExpansion,molecularWeight,hasThermal,gas,regime};
  }
  // One-line summary of the stored properties for lists and run reports.
  function describe(f){
    const parts=[f.model==="idealgas"?"理想气体（可压缩）":"不可压缩",`ρ ${f.density} kg/m³`,`μ ${Number(f.viscosity).toExponential(3)} Pa·s`];
    const tp=thermalProps(f);
    if(tp?.cp)parts.push(`cp ${Math.round(tp.cp)} J/(kg·K)`);
    if(tp?.k)parts.push(`k ${Number(tp.k.toPrecision(4))} W/(m·K)`);
    if(tp?.prandtl>0)parts.push(`Pr ${Number(tp.prandtl.toPrecision(3))}`);
    if(f.model==="idealgas")parts.push(`γ ${f.gamma}`,`R ${f.gasConstant} J/(kg·K)`,`T ${f.temperature} K`);
    return parts.join(" · ");
  }
  function forModel(records,fluid){
    return fluid?[fluid,...records.filter(record=>record.id!==fluid.id)]:records;
  }
  return {MODELS,CATEGORIES,CATEGORY_DEFS,FIELDS,categoryDef,entry,normalize,thermalProps,describe,forModel};
});
