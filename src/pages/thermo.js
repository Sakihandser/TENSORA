// 2D thermo-mechanical coupling workspace. Geometry, regions, materials,
// mechanical restraints/loads and the TRI3 mesh are shared with the other
// workspaces; analysis type, solver (CalculiX 2.22 or MFEM 4.10), thermal
// boundary conditions, internal heat sources, material thermal/constitutive
// overrides and results are owned here.
let thermoEnabled=false,thermoController=null,thermoProgressState=null,thermoSelectedCurve=null;
const $th=id=>document.getElementById(id);

const THERMO_FORM={
  solver:['thermoSolver','text'],coupling:['thermoCoupling','text'],thermalMode:['thermoThermalMode','text'],
  planeMode:['thermoPlane','number'],elementOrder:['thermoOrder','text'],threads:['thermoThreads','number'],
  finiteStrain:['thermoFinite','check'],includeMechanicalLoads:['thermoMechLoads','check'],
  steadySequence:['thermoSteadySequence','text'],steadyFrames:['thermoSteadyFrames','number'],
  referenceTemp:['thermoRefTemp','number'],initialTemp:['thermoInitTemp','number'],volumetricHeat:['thermoVolHeat','number'],
  endTime:['thermoEndTime','number'],timeStep:['thermoTimeStep','number'],directStepping:['thermoDirect','check'],frames:['thermoFrames','number']
};
const THERMO_LOAD={
  shape:['thermoLoadShape','text'],factor:['thermoLoadFactor','number'],
  frequency:['thermoLoadFrequency','number'],duration:['thermoLoadDuration','number'],rise:['thermoLoadRise','number']
};

// ------------------------------------------------------------ scene state
function normalizeThermoSceneSettings(raw){
  const out={analysis:'steady',form:{},load:{},loadTable:'',boundaries:{},displacements:{},heatSources:{},materials:{},fieldTemp:null};
  if(!raw||typeof raw!=='object')return out;
  if(ThermoSettings.ANALYSIS_IDS.includes(raw.analysis))out.analysis=raw.analysis;
  for(const [k,v] of Object.entries(raw.form||{}))if(THERMO_FORM[k]&&['string','number','boolean'].includes(typeof v))out.form[k]=v;
  for(const [k,v] of Object.entries(raw.load||{}))if(THERMO_LOAD[k]&&['string','number'].includes(typeof v))out.load[k]=v;
  if(typeof raw.loadTable==='string')out.loadTable=raw.loadTable.slice(0,20000);
  for(const [id,b] of Object.entries(raw.boundaries||{})){
    try{const n=ThermoSettings.normalizeBoundary(b);if(n.kind!=='adiabatic')out.boundaries[String(id)]=n;}catch{/* ignore invalid */}
  }
  for(const [id,d] of Object.entries(raw.displacements||{})){
    try{const n=ThermoSettings.normalizeDisplacement(d);if(n)out.displacements[String(id)]=n;}catch{/* ignore invalid */}
  }
  if(raw.fieldTemp&&raw.fieldTemp.kind==='gaussian'){
    try{out.fieldTemp={kind:'gaussian',...ThermoSettings.normalizeGaussian(raw.fieldTemp)};}catch{/* ignore */}
  }
  for(const [id,q] of Object.entries(raw.heatSources||{})){
    if(Number.isFinite(Number(q))&&Number(q)!==0)out.heatSources[String(id)]=Number(q);
  }
  for(const [id,m] of Object.entries(raw.materials||{})){
    if(m&&typeof m==='object')out.materials[String(id)]={...m};
  }
  return out;
}
function thermoState(){
  if(!scene.thermoSettings)scene.thermoSettings=normalizeThermoSceneSettings(null);
  return scene.thermoSettings;
}
function selectedThermoAnalysis(){return document.querySelector('input[name="thermoAnalysis"]:checked')?.value||'steady';}

function readThermoForm(){
  const state=thermoState();
  state.analysis=selectedThermoAnalysis();
  for(const [key,[id,kind]] of Object.entries(THERMO_FORM)){
    const el=$th(id);if(!el)continue;
    state.form[key]=kind==='check'?el.checked:kind==='number'?Number(el.value):el.value;
  }
  for(const [key,[id,kind]] of Object.entries(THERMO_LOAD)){
    const el=$th(id);if(!el)continue;
    state.load[key]=kind==='number'?Number(el.value):el.value;
  }
  state.loadTable=$th('thermoLoadTable').value;
  return state;
}
function restoreThermoForm(){
  const state=thermoState(),d=ThermoSettings.DEFAULTS;
  const radio=document.querySelector(`input[name="thermoAnalysis"][value="${state.analysis}"]`);
  if(radio)radio.checked=true;
  for(const [key,[id,kind]] of Object.entries(THERMO_FORM)){
    const el=$th(id);if(!el)continue;
    const value=state.form[key]??d[key];
    if(kind==='check')el.checked=Boolean(value);else if(value!==undefined)el.value=String(value);
  }
  for(const [key,[id]] of Object.entries(THERMO_LOAD)){
    const el=$th(id);if(!el)continue;
    const value=state.load[key]??d.load[key];
    if(value!==undefined)el.value=String(value);
  }
  $th('thermoLoadTable').value=state.loadTable||$th('thermoLoadTable').defaultValue;
  syncThermoForm();
}

function parseThermoTable(text){
  const rows=String(text||'').split(/\r?\n/).map(l=>l.trim()).filter(Boolean).map(l=>l.split(/[,，\s\t;]+/).map(Number));
  if(rows.some(r=>r.length<2||!r.slice(0,2).every(Number.isFinite)))throw Error('热载荷时程表每行需要“时间, 系数”两个数值。');
  return rows.map(r=>[r[0],r[1]]);
}
function thermoLoad(state=thermoState()){
  const load={...ThermoSettings.DEFAULTS.load,...state.load};
  if(load.shape==='table')load.table=parseThermoTable(state.loadTable||$th('thermoLoadTable').value);
  return ThermoSettings.normalizeLoad(load);
}

// ------------------------------------------------------------ geometry & materials
function thermoStructureRegions(){return (scene.regions||[]).filter(r=>!isAirRegion(r));}
function thermoMaterials(){
  const map=new Map();
  for(const r of thermoStructureRegions()){
    const snap=materialSnapshotForRegion(r);
    if(snap?.id&&!map.has(snap.id))map.set(snap.id,{...snap,...(typeof materialById==='function'?materialById(snap.id)||{}:{})});
  }
  return [...map.values()];
}
// Exterior boundary curves of the structure domain.
function thermoBoundaryCurves(){
  const elements=scene.mesh?.elements||[];
  const counts=new Map();
  if(elements.length){
    const owners=new Map();
    for(const el of elements){
      for(const edge of el.edges||[]){
        const key=(edge.nodeIds||[]).map(String).sort().join('|');
        if(!owners.has(key))owners.set(key,{count:0,curveId:edge.curveId});
        const entry=owners.get(key);entry.count++;if(edge.curveId)entry.curveId=edge.curveId;
      }
    }
    for(const {count,curveId} of owners.values()){
      if(!curveId||count!==1)continue;
      counts.set(String(curveId),(counts.get(String(curveId))||0)+1);
    }
  }else{
    const curveRegions=new Map();
    for(const r of thermoStructureRegions()){
      for(const cid of r.boundaryCurveIds||[])curveRegions.set(String(cid),(curveRegions.get(String(cid))||0)+1);
    }
    for(const [cid,n] of curveRegions)if(n===1)counts.set(cid,0);
  }
  return [...counts.entries()].map(([id,edges])=>({id,edges,curve:scene.curves.find(c=>String(c.id)===id)}))
    .filter(e=>e.curve&&!e.curve.construction);
}
function thermoBoundarySetting(id){return thermoState().boundaries[String(id)]||{kind:'adiabatic'};}

// ------------------------------------------------------------ form sync & rendering
function syncThermoForm(){
  const analysis=selectedThermoAnalysis();
  const solver=$th('thermoSolver').value;
  const transient=analysis==='transient'||(analysis==='thermal'&&$th('thermoThermalMode').value==='transient');
  const coupled=analysis!=='thermal';
  const mfem=solver==='mfem';
  document.querySelectorAll('.thermo-analysis-card').forEach(card=>card.classList.toggle('active',card.querySelector('input').checked));
  $th('thermoAnalysisHelp').textContent=ThermoSettings.ANALYSES.find(a=>a.id===analysis)?.help||'';
  $th('thermoSolverHelp').textContent=ThermoSettings.SOLVERS.find(s=>s.id===solver)?.help||'';
  $th('thermoThermalModeRow').hidden=analysis!=='thermal';
  $th('thermoCouplingRow').hidden=!coupled||mfem;
  $th('thermoOrderRow').hidden=mfem;
  $th('thermoPlaneRow').hidden=!coupled;
  $th('thermoFiniteRow').hidden=!coupled||mfem;
  $th('thermoMechLoadsRow').hidden=!coupled;
  const steadyCcx=analysis==='steady'&&!mfem;
  if($th('thermoSteadySequenceRow'))$th('thermoSteadySequenceRow').hidden=!steadyCcx;
  if($th('thermoSteadyFramesRow'))$th('thermoSteadyFramesRow').hidden=!steadyCcx;
  $th('thermoRefTempRow').hidden=!coupled;
  $th('thermoDirectRow').hidden=mfem;
  document.querySelectorAll('.thermo-page [data-thermo-transient]').forEach(el=>{el.hidden=!transient;});
  const shape=$th('thermoLoadShape').value;
  document.querySelectorAll('.thermo-page [data-thermo-load]').forEach(el=>{el.hidden=!el.dataset.thermoLoad.split(' ').includes(shape);});
  $th('startThermo').textContent={steady:'运行稳态热力耦合',transient:'运行瞬态热力耦合',thermal:transient?'运行瞬态传热分析':'运行稳态传热分析'}[analysis];
  const fsiOn=Boolean(window.tensoraMultiphysics?.isCouplingActive('fsi-thermo'));
  const dynOn=Boolean(window.tensoraMultiphysics?.isCouplingActive('thermo-dynamics'));
  const fsiBanner=$th('thermoFsiSynergyBanner');
  if(fsiBanner)fsiBanner.hidden=false;
  const dockFsi=$th('thermoDockFsi');
  if(dockFsi)dockFsi.dataset.coupled=fsiOn?'true':'false';
  if($th('thermoJumpToCht'))$th('thermoJumpToCht').hidden=!fsiOn;
  const tFsi=$th('thermoToggleFsi');
  if(tFsi){tFsi.textContent=fsiOn?'关闭联动':'开启联动';tFsi.classList.toggle('is-active',fsiOn);}
  const dockDyn=$th('thermoDockDyn');
  if(dockDyn)dockDyn.dataset.coupled=dynOn?'true':'false';
  if($th('thermoJumpToDyn'))$th('thermoJumpToDyn').hidden=!dynOn;
  const tDyn=$th('thermoToggleDyn');
  if(tDyn){tDyn.textContent=dynOn?'关闭联动':'开启联动';tDyn.classList.toggle('is-active',dynOn);}
}

function renderThermoBoundaries(){
  const host=$th('thermoBoundaries');host.replaceChildren();
  const curves=thermoBoundaryCurves();
  if(!curves.length){
    const p=document.createElement('p');p.className='blast-note';
    p.textContent='请先在结构绘制页绘制闭合结构区域（未指定热边界的外边默认绝热）。';
    host.append(p);return;
  }
  const mfem=$th('thermoSolver').value==='mfem';
  const defaultEmissivity=()=>{
    for(const mat of thermoMaterials()){
      const {chosen}=resolveThermoMaterialCard(mat,thermoState().materials[mat.id],mfem);
      if(chosen?.card?.emissivity)return chosen.card.emissivity;
    }
    return 0.8;
  };
  for(const {id,edges,curve} of curves){
    const b=thermoBoundarySetting(id);
    const row=document.createElement('div');row.className='thermo-boundary-row';row.dataset.curve=id;
    row.classList.toggle('active',thermoSelectedCurve===id);
    const title=document.createElement('button');title.type='button';title.className='thermo-boundary-name';
    const dot=document.createElement('i');dot.className='thermo-swatch';dot.style.background=ThermoUI.KIND_COLORS[b.kind];
    title.append(dot,`${id}${edges?` · ${edges} 段`:''}`);
    title.addEventListener('click',()=>{thermoSelectedCurve=thermoSelectedCurve===id?null:id;renderThermoSetup();});

    const kind=document.createElement('select');kind.setAttribute('aria-label','热边界类型');
    for(const item of ThermoSettings.BOUNDARY_KINDS){
      const opt=new Option(item.name,item.id);
      if(mfem&&item.id==='radiation')opt.disabled=true;
      kind.add(opt);
    }
    kind.value=b.kind;

    const makeField=()=>{
      const f=document.createElement('label');f.className='thermo-boundary-field';
      const lbl=document.createElement('span'),inp=document.createElement('input');
      inp.type='number';inp.step='any';f.append(lbl,inp);
      return {field:f,lbl,inp};
    };
    const f1=makeField(),f2=makeField(),f3=makeField(),f4=makeField(),f5=makeField();
    const fieldsWrap=document.createElement('div');fieldsWrap.className='thermo-boundary-fields';
    fieldsWrap.append(f1.field,f2.field,f3.field,f4.field,f5.field);

    const curveMid=()=>{
      try{
        const pts=sampleCurve(curve);
        const m=pts[Math.floor(pts.length/2)];
        if(m&&Number.isFinite(m.x)&&Number.isFinite(m.y))return [Number(m.x.toPrecision(4)),Number(m.y.toPrecision(4))];
      }catch{/* ignore */}
      return [0,0];
    };

    const sync=()=>{
      const k=kind.value,cur=thermoBoundarySetting(id);
      dot.style.background=ThermoUI.KIND_COLORS[k];
      f1.field.hidden=k==='adiabatic';
      f2.field.hidden=!['convection','radiation','gaussianTemp'].includes(k);
      f3.field.hidden=k!=='gaussianTemp';
      f4.field.hidden=k!=='gaussianTemp';
      f5.field.hidden=k!=='gaussianTemp';
      row.classList.toggle('thermo-boundary-wide',k==='gaussianTemp');
      if(k==='temperature'){f1.lbl.textContent='温度 T (°C)';f1.inp.value=String(cur.temperature??100);}
      else if(k==='gaussianTemp'){
        const [mx,my]=curveMid();
        f1.lbl.textContent='基准 T₀ (°C)';f1.inp.value=String(cur.baseTemp??Number($th('thermoInitTemp').value||20));
        f2.lbl.textContent='峰值温升 ΔT (°C)';f2.inp.value=String(cur.deltaTemp??380);
        f3.lbl.textContent='热源半径 r₀ (m)';f3.inp.value=String(cur.radius??0.015);
        f4.lbl.textContent='中心 X (m)';f4.inp.value=String(cur.centerX??mx);
        f5.lbl.textContent='中心 Y (m)';f5.inp.value=String(cur.centerY??my);
      }else if(k==='convection'){
        f1.lbl.textContent='换热系数 h (W/(m²·K))';f1.inp.value=String(cur.coefficient??25);
        f2.lbl.textContent='环境温度 T∞ (°C)';f2.inp.value=String(cur.ambient??20);
      }else if(k==='heatFlux'){f1.lbl.textContent='热流密度 q (W/m²)';f1.inp.value=String(cur.flux??1000);}
      else if(k==='radiation'){
        f1.lbl.textContent='发射率 ε (0–1)';f1.inp.value=String(cur.emissivity??defaultEmissivity());
        f2.lbl.textContent='环境温度 T∞ (°C)';f2.inp.value=String(cur.ambient??20);
      }
    };
    const save=()=>{
      const k=kind.value;
      if(k==='adiabatic'){delete thermoState().boundaries[id];}
      else if(k==='temperature'){thermoState().boundaries[id]={kind:k,temperature:Number(f1.inp.value)};}
      else if(k==='gaussianTemp'){
        thermoState().boundaries[id]={
          kind:k,baseTemp:Number(f1.inp.value),deltaTemp:Number(f2.inp.value),
          radius:Number(f3.inp.value),centerX:Number(f4.inp.value),centerY:Number(f5.inp.value),axis:'xy'
        };
      }
      else if(k==='convection'){thermoState().boundaries[id]={kind:k,coefficient:Number(f1.inp.value),ambient:Number(f2.inp.value)};}
      else if(k==='heatFlux'){thermoState().boundaries[id]={kind:k,flux:Number(f1.inp.value)};}
      else if(k==='radiation'){thermoState().boundaries[id]={kind:k,emissivity:Number(f1.inp.value),ambient:Number(f2.inp.value)};}
      renderThermoPreview();
      if(typeof refreshPreflight==='function')refreshPreflight('thermo');
    };
    kind.addEventListener('change',()=>{
      if(kind.value==='adiabatic')delete thermoState().boundaries[id];
      else thermoState().boundaries[id]={kind:kind.value};
      sync();save();
    });
    for(const f of [f1,f2,f3,f4,f5])f.inp.addEventListener('change',save);
    row.append(title,kind,fieldsWrap);host.append(row);sync();
  }
}

function renderThermoHeatSources(){
  const host=$th('thermoHeatSources');host.replaceChildren();
  const regions=thermoStructureRegions(),state=thermoState();
  if(!regions.length){
    const p=document.createElement('p');p.className='blast-note';p.textContent='绘制闭合区域后可按区域覆盖体热源强度。';host.append(p);return;
  }
  for(const region of regions){
    const row=document.createElement('label');row.className='thermo-region-row';
    const span=document.createElement('span');
    const dot=document.createElement('i');dot.className='thermo-swatch';dot.style.background=region.materialColor||region.fillColor||'#cfe3ea';
    const mat=materialSnapshotForRegion(region);
    span.append(dot,`${region.id}${mat?.name?` · ${mat.name}`:''}`);
    const input=document.createElement('input');input.type='number';input.step='any';input.placeholder='沿用全局体热源';
    const saved=state.heatSources[String(region.id)];
    if(saved!=null&&saved!==0)input.value=String(saved);
    input.addEventListener('change',()=>{
      const raw=input.value.trim();
      if(raw===''||Number(raw)===0)delete state.heatSources[String(region.id)];
      else state.heatSources[String(region.id)]=Number(raw);
      if(typeof refreshPreflight==='function')refreshPreflight('thermo');
    });
    row.append(span,input);host.append(row);
  }
}

function resolveThermoMaterialCard(mat,override,mfem){
  const linked=typeof linkedThermoMaterial==='function'?linkedThermoMaterial(mat.id):null;
  const manualBase=override?.cardId==='__base__';
  const chosenId=manualBase?null:(override?.cardId||linked?.id||null);
  const chosen=chosenId&&typeof thermoMaterialById==='function'?thermoMaterialById(chosenId):null;
  const useTemp=!mfem&&override?.useTempTable!==false;
  const fromLib=chosen&&typeof ThermoLibrary!=='undefined'?ThermoLibrary.toMaterialOverride(chosen,{useTempTable:useTemp}):null;
  const merged={...(fromLib||{}),...(override||{})};
  if(manualBase){delete merged.cardId;delete merged.cardName;delete merged.tempTable;}
  if(mfem){
    merged.model='elastic';
    delete merged.yieldStress;delete merged.tangentModulus;delete merged.inelasticHeatFraction;delete merged.tempTable;
  }else if(override?.useTempTable===false){
    delete merged.tempTable;
  }
  return {linked,chosen,manualBase,useTemp,merged};
}

function buildResolvedThermoMaterials(mats,rawOverrides,mfem){
  const out={};
  for(const mat of mats){
    const {merged}=resolveThermoMaterialCard(mat,rawOverrides?.[mat.id],mfem);
    if(Object.keys(merged).length){
      const clean={...merged};
      delete clean.useTempTable;
      out[mat.id]=clean;
    }
  }
  return out;
}

function renderThermoMaterials(){
  const host=$th('thermoMaterials');host.replaceChildren();
  const state=thermoState(),mats=thermoMaterials();
  if(!mats.length){
    const p=document.createElement('p');p.className='blast-note';p.textContent='请先在结构绘制页为区域分配材料。';host.append(p);return;
  }
  const coupled=selectedThermoAnalysis()!=='thermal';
  const mfem=$th('thermoSolver').value==='mfem';
  const twoWayTransient=selectedThermoAnalysis()==='transient'&&!mfem&&$th('thermoCoupling').value==='coupled';
  const libCards=typeof thermoMaterialLibrary!=='undefined'?thermoMaterialLibrary:[];
  for(const mat of mats){
    const override=state.materials[mat.id]||{};
    const {linked,chosen,manualBase,useTemp,merged}=resolveThermoMaterialCard(mat,override,mfem);
    const box=document.createElement('div');box.className='deformation-material-card';
    const title=document.createElement('h3');
    title.textContent=`${mat.name} · E ${ThermoUI.fmt(Number(mat.elasticModulus),4)} GPa · ν ${mat.poissonRatio??'—'} · ρ ${mat.density??'—'} kg/m³`;

    // Specialty thermo library card selector + temperature-table toggle
    const picker=document.createElement('div');picker.className='thermo-card-picker';
    const cardSelect=document.createElement('select');
    cardSelect.add(new Option(linked?`自动使用关联热力材料卡（${linked.name}）`:'自动（未关联热力材料卡）',''));
    cardSelect.add(new Option('仅用基础材料默认热物性','__base__'));
    if(typeof ThermoLibrary!=='undefined'){
      for(const cat of ThermoLibrary.CATEGORIES){
        const items=libCards.filter(c=>c.category===cat.id);
        if(!items.length)continue;
        const grp=document.createElement('optgroup');grp.label=cat.name;
        for(const item of items)grp.append(new Option(item.name,item.id));
        cardSelect.append(grp);
      }
    }
    cardSelect.value=manualBase?'__base__':(override.cardId||'');
    const pickerLbl=document.createElement('label');
    pickerLbl.append('热力材料卡',cardSelect);
    picker.append(pickerLbl);

    const hasLibTable=Boolean(chosen?.card?.tempTable?.length>=2);
    if(hasLibTable){
      const tLbl=document.createElement('label');
      const tBox=document.createElement('input');tBox.type='checkbox';
      tBox.checked=useTemp;tBox.disabled=mfem;
      tBox.addEventListener('change',()=>{
        const c=state.materials[mat.id]||(state.materials[mat.id]={});
        c.useTempTable=tBox.checked;
        if(tBox.checked&&chosen?.card?.tempTable?.length>=2)c.tempTable=chosen.card.tempTable.map(row=>({...row}));
        renderThermoMaterials();
        if(typeof refreshPreflight==='function')refreshPreflight('thermo');
      });
      tLbl.append(tBox,`启用温变曲线（${chosen.card.tempTable.length} 点，${chosen.card.tempTable[0].temp}–${chosen.card.tempTable.at(-1).temp} °C）`);
      picker.append(tLbl);
    }
    if(chosen){
      const badge=document.createElement('span');badge.className='thermo-card-badge';
      badge.textContent=`ε=${chosen.card.emissivity}${chosen.card.maxTemp!=null?` · Tmax=${chosen.card.maxTemp} °C`:''}`;
      picker.append(badge);
    }
    cardSelect.addEventListener('change',()=>{
      const val=cardSelect.value;
      if(!val){delete state.materials[mat.id];}
      else if(val==='__base__'){state.materials[mat.id]={cardId:'__base__',model:'elastic'};}
      else{
        const picked=thermoMaterialById(val);
        state.materials[mat.id]=picked?{...ThermoLibrary.toMaterialOverride(picked,{useTempTable:!mfem}),useTempTable:true}:{cardId:val};
      }
      renderThermoMaterials();
      if(typeof refreshPreflight==='function')refreshPreflight('thermo');
    });

    const grid=document.createElement('div');grid.className='blast-form-grid';
    const makeNum=(label,val,min,step,onChange)=>{
      const f=document.createElement('label');f.className='number-field';
      const s=document.createElement('span');s.textContent=label;
      const inp=document.createElement('input');inp.type='number';if(min!=null)inp.min=String(min);inp.step=step||'any';
      inp.value=val!=null&&Number.isFinite(Number(val))?String(val):'';
      inp.addEventListener('change',()=>onChange(inp.value));
      f.append(s,inp);return {field:f,input:inp};
    };

    const kVal=merged.thermalConductivity??mat.thermalConductivity;
    const cpVal=merged.specificHeat??mat.specificHeat;
    const alphaPpm=merged.thermalExpansion!=null?Number((merged.thermalExpansion*1e6).toPrecision(6)):mat.thermalExpansion;

    const ensure=()=>{
      if(!state.materials[mat.id])state.materials[mat.id]=chosen?{...ThermoLibrary.toMaterialOverride(chosen,{useTempTable:useTemp}),useTempTable:useTemp}:{model:'elastic'};
      return state.materials[mat.id];
    };
    // Strip a property column from tempTable when the user manually overrides its scalar input,
    // so CalculiX honours the scalar override instead of silently reverting to the table column.
    const stripTempCol=(cardObj,...keys)=>{
      if(!Array.isArray(cardObj.tempTable)||!cardObj.tempTable.length)return;
      cardObj.tempTable=cardObj.tempTable.map(row=>{const r={...row};for(const k of keys)delete r[k];return r;});
      const anyLeft=cardObj.tempTable.some(r=>Object.keys(r).some(k=>k!=='temp'&&r[k]!=null));
      if(!anyLeft)delete cardObj.tempTable;
    };
    const hasTableCol=key=>Boolean(useTemp&&Array.isArray(merged.tempTable)&&merged.tempTable.filter(r=>r[key]!=null).length>=2);
    const refresh=()=>{if(typeof refreshPreflight==='function')refreshPreflight('thermo');};

    const kCtrl=makeNum(hasTableCol('thermalConductivity')?'导热系数 k (温变生效)':'导热系数 k (W/(m·K))',kVal,0,'any',v=>{const c=ensure();if(v==='')delete c.thermalConductivity;else{c.thermalConductivity=Number(v);stripTempCol(c,'thermalConductivity');}renderThermoMaterials();refresh();});
    const cpCtrl=makeNum(hasTableCol('specificHeat')?'比热容 cp (温变生效)':'比热容 cp (J/(kg·K))',cpVal,0,'any',v=>{const c=ensure();if(v==='')delete c.specificHeat;else{c.specificHeat=Number(v);stripTempCol(c,'specificHeat');}renderThermoMaterials();refresh();});
    const alphaCtrl=makeNum(hasTableCol('thermalExpansion')?'线膨胀 α (温变生效)':'线膨胀系数 α (10⁻⁶/K)',alphaPpm,null,'any',v=>{const c=ensure();if(v==='')delete c.thermalExpansion;else{c.thermalExpansion=Number(v)*1e-6;stripTempCol(c,'thermalExpansion');}renderThermoMaterials();refresh();});
    grid.append(kCtrl.field,cpCtrl.field,alphaCtrl.field);

    if(coupled){
      const modelSel=document.createElement('select');
      modelSel.add(new Option('线弹性热膨胀','elastic'));
      const optPl=new Option('J2 双线性弹塑性（CalculiX）','plastic');
      if(mfem)optPl.disabled=true;
      modelSel.add(optPl);
      modelSel.value=mfem?'elastic':(merged.model==='plastic'?'plastic':'elastic');
      const modelField=document.createElement('label');modelField.className='blast-select-field';
      const ms=document.createElement('span');ms.textContent='力学本构';modelField.append(ms,modelSel);

      const syCtrl=makeNum(hasTableCol('yieldStress')?'屈服 σy (MPa · 温变)':'屈服应力 σy (MPa)',merged.yieldStress!=null?merged.yieldStress/1e6:(Number(mat.yieldStrength)||235),0,'any',v=>{const c=ensure();c.yieldStress=(Number(v)||0)*1e6;stripTempCol(c,'yieldStress');renderThermoMaterials();refresh();});
      const etCtrl=makeNum(hasTableCol('tangentModulus')?'切线 Et (MPa · 温变)':'切线模量 Et (MPa)',merged.tangentModulus!=null?merged.tangentModulus/1e6:Math.max(1,(Number(mat.elasticModulus)||200)*10),0,'any',v=>{const c=ensure();c.tangentModulus=(Number(v)||0)*1e6;stripTempCol(c,'tangentModulus');renderThermoMaterials();refresh();});
      const ihfCtrl=makeNum('塑性生热系数 β (0–1)',merged.inelasticHeatFraction??0,0,'any',v=>{ensure().inelasticHeatFraction=Math.max(0,Math.min(1,Number(v)||0));refresh();});

      const syncMat=(writeBack=false)=>{
        const plastic=modelSel.value==='plastic'&&!mfem;
        if(writeBack){
          const c=ensure();c.model=plastic?'plastic':'elastic';
          if(plastic){
            c.yieldStress=(Number(syCtrl.input.value)||235)*1e6;
            c.tangentModulus=(Number(etCtrl.input.value)||0)*1e6;
            c.inelasticHeatFraction=Math.max(0,Math.min(1,Number(ihfCtrl.input.value)||0));
          }
        }
        syCtrl.field.hidden=!plastic;
        etCtrl.field.hidden=!plastic;
        ihfCtrl.field.hidden=!plastic||!twoWayTransient;
      };
      modelSel.addEventListener('change',()=>{syncMat(true);refresh();});
      grid.append(modelField,syCtrl.field,etCtrl.field,ihfCtrl.field);
      syncMat(false);
    }
    box.append(title,picker,grid);host.append(box);
  }
}

function renderThermoPreview(){
  const canvas=$th('thermoPreview');if(!canvas||currentPageKey()!=='thermo')return;
  const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;
  const dpr=window.devicePixelRatio||1,w=rect.width,h=rect.height;
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  const g=canvas.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);
  g.fillStyle='#f2f7f9';g.fillRect(0,0,w,h);
  const curves=scene.curves.filter(c=>!c.construction).map(curve=>({curve,points:sampleCurve(curve)}));
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(const {points} of curves)for(const p of points){minX=Math.min(minX,p.x);minY=Math.min(minY,p.y);maxX=Math.max(maxX,p.x);maxY=Math.max(maxY,p.y);}
  if(!Number.isFinite(minX)){
    g.fillStyle='#718494';g.font='13px Microsoft YaHei';g.textAlign='center';
    g.fillText('请先在结构绘制页创建或导入模型',w/2,h/2);canvas._thermoProject=null;return;
  }
  const scale=Math.min((w-44)/Math.max(maxX-minX,1e-9),(h-44)/Math.max(maxY-minY,1e-9));
  const project=p=>({x:w/2+(p.x-(minX+maxX)/2)*scale,y:h/2-(p.y-(minY+maxY)/2)*scale});
  canvas._thermoProject={project,curves};
  for(const region of [...scene.regions].sort((a,b)=>b.area-a.area)){
    if(!region.polygon?.length)continue;
    g.beginPath();region.polygon.forEach((p,i)=>{const q=project(p);if(i)g.lineTo(q.x,q.y);else g.moveTo(q.x,q.y);});g.closePath();
    g.fillStyle=isAirRegion(region)?'#f2f7f9':(region.materialColor||region.fillColor||'#d7e6ec');
    g.fill();
  }
  const bdrSet=new Map(thermoBoundaryCurves().map(b=>[b.id,thermoBoundarySetting(b.id).kind]));
  for(const {curve,points} of curves){
    const kind=bdrSet.get(String(curve.id));
    g.strokeStyle=kind?ThermoUI.KIND_COLORS[kind]:'#8aa1ad';
    g.lineWidth=String(curve.id)===thermoSelectedCurve?4.5:(kind&&kind!=='adiabatic'?3:1.5);
    g.beginPath();points.forEach((p,i)=>{const q=project(p);if(i)g.lineTo(q.x,q.y);else g.moveTo(q.x,q.y);});g.stroke();
    if(kind){
      const m=project(points[Math.floor(points.length/2)]);
      g.fillStyle=ThermoUI.KIND_COLORS[kind];g.font='11px Segoe UI';g.fillText(curve.id,m.x+4,m.y-4);
    }
  }
  const legend=$th('thermoPreviewLegend');legend.replaceChildren();
  for(const item of ThermoSettings.BOUNDARY_KINDS){
    const span=document.createElement('span');
    const dot=document.createElement('i');dot.className='thermo-swatch';dot.style.background=ThermoUI.KIND_COLORS[item.id];
    span.append(dot,item.name);legend.append(span);
  }
}

function pickThermoCurve(event){
  const canvas=$th('thermoPreview'),data=canvas._thermoProject;if(!data)return;
  const rect=canvas.getBoundingClientRect(),x=event.clientX-rect.left,y=event.clientY-rect.top;
  const candidates=new Set(thermoBoundaryCurves().map(b=>b.id));
  let best=null,bestDist=12;
  for(const {curve,points} of data.curves){
    if(!candidates.has(String(curve.id)))continue;
    for(let i=1;i<points.length;i++){
      const a=data.project(points[i-1]),b=data.project(points[i]);
      const dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/((dx*dx+dy*dy)||1)));
      const d=Math.hypot(x-a.x-t*dx,y-a.y-t*dy);
      if(d<bestDist){bestDist=d;best=String(curve.id);}
    }
  }
  thermoSelectedCurve=best;renderThermoSetup();
  if(best)document.querySelector(`.thermo-boundary-row[data-curve="${CSS.escape(best)}"] select`)?.focus();
}

function renderThermoLoadPreview(){
  const canvas=$th('thermoLoadPreview');
  if(!canvas||!canvas.getBoundingClientRect().width)return;
  try{
    const load=thermoLoad(readThermoForm());
    const end=Number($th('thermoEndTime').value);
    if(!(end>0))throw Error();
    const samples=ThermoSettings.loadSamples(load,end);
    DynamicsUI.drawChart(canvas,[{label:'g(t)',x:samples.map(p=>p[0]),y:samples.map(p=>p[1])}],{xLabel:'时间 (s)',unit:'1'});
  }catch{const g=canvas.getContext('2d');g.clearRect(0,0,canvas.width,canvas.height);}
}

async function refreshThermoStatus(){
  try{
    const state=await (await fetch('./api/thermo-status',{cache:'no-store'})).json();
    $th('thermoEngineStatus').textContent=`CalculiX 2.22${state.calculix?'（就绪）':'（未找到求解器）'} · MFEM 4.10${state.mfem?'（就绪）':'（未找到求解器）'}`;
  }catch{/* keep static text */}
}

function renderThermoSetup(){
  if(currentPageKey()!=='thermo')return;
  syncThermoForm();
  $th('thermoModelName').textContent=scene.name||'未命名模型';
  $th('thermoNodeCount').textContent=(scene.analysisNodes?.length||0).toLocaleString();
  $th('thermoElementCount').textContent=(scene.mesh?.elements?.length||0).toLocaleString();
  renderThermoBoundaries();
  renderThermoHeatSources();
  renderThermoMaterials();
  refreshThermoStatus();
  if(typeof renderSpecialtyMeshStatus==='function')renderSpecialtyMeshStatus();
  requestAnimationFrame(()=>{renderThermoPreview();renderThermoLoadPreview();});
}

// ------------------------------------------------------------ run
function buildThermoRequest(){
  if(!scene.mesh?.elements?.length)throw Error('请先在基础计算页划分网格。');
  const state=readThermoForm();
  const payload=buildCalculationInputExport(),model=calculationInputPayloadToDirectModel(payload);
  // Carry base material ids & thermal properties onto model.materials.
  model.materials.forEach((m,i)=>{
    const src=payload.materials[i];
    m.id=src.id;
    const lib=typeof materialById==='function'?materialById(src.id):null;
    m.thermalConductivity=lib?.thermalConductivity??src.thermalConductivity??null;
    m.specificHeat=lib?.specificHeat??src.specificHeat??null;
    m.thermalExpansion=lib?.thermalExpansion??src.thermalExpansion??null;
  });
  // Map exterior boundary curves and region ids onto the exported 0-based mesh indices.
  const exportIndex=new Map(payload.nodes.map((n,i)=>[String(n.id),i]));
  const bdrEdges=new Map();
  const edgeOwners=new Map();
  const elementRegions=[];
  for(const el of scene.mesh.elements){
    const refs=(el.analysisNodeIds||el.nodeIds||[]).map(id=>exportIndex.get(String(id)));
    if(refs.length!==3||refs.some(i=>i===undefined))continue;
    elementRegions.push(String(el.structureRegionId||el.regionId||''));
    for(const edge of el.edges||[]){
      const a=exportIndex.get(String(edge.nodeIds?.[0])),b=exportIndex.get(String(edge.nodeIds?.[1]));
      if(a===undefined||b===undefined||a===b)continue;
      const key=a<b?`${a}|${b}`:`${b}|${a}`;
      if(!edgeOwners.has(key))edgeOwners.set(key,{count:0,a,b,curveId:edge.curveId});
      const entry=edgeOwners.get(key);entry.count++;if(edge.curveId)entry.curveId=edge.curveId;
    }
  }
  for(const {count,a,b,curveId} of edgeOwners.values()){
    if(count!==1||!curveId)continue;
    const id=String(curveId);
    if(!bdrEdges.has(id))bdrEdges.set(id,[]);
    bdrEdges.get(id).push([a,b]);
  }
  model.boundaries=[...bdrEdges.entries()].map(([id,faces])=>({id,faces}));
  model.elementRegions=elementRegions;

  const isTr=state.analysis==='transient'||(state.analysis==='thermal'&&state.form.thermalMode==='transient');
  const mfem=state.form.solver==='mfem';
  const resolvedMaterials=buildResolvedThermoMaterials(thermoMaterials(),state.materials,mfem);
  const settings={
    analysis:state.analysis,...state.form,
    load:isTr?thermoLoad(state):undefined,
    boundaries:state.boundaries,
    displacements:state.displacements||{},
    fieldTemp:state.fieldTemp||null,
    heatSources:state.heatSources,
    materials:resolvedMaterials
  };
  return {model,settings:ThermoSettings.normalize(settings)};
}

function renderThermoProgress(){
  const p=thermoProgressState,host=$th('thermoProgressPanel');
  if(!p){host.hidden=true;return;}
  host.hidden=false;host.dataset.state=p.phase;
  const value=p.phase==='complete'?1:ThermoUI.progressValue(p,p.settings||{});
  $th('thermoProgress').value=value;
  $th('thermoProgressPercent').textContent=`${(value*100).toFixed(1)}%`;
  $th('thermoProgressPhase').textContent=ThermoUI.PHASES[p.phase]||p.phase;
  $th('thermoProgressDetails').textContent=ThermoUI.progressText(p,p.settings);
  $th('thermoProgressError').textContent=p.error||'';
}

async function runThermo2d(){
  if(thermoController)return;
  if(typeof runWithPreflight==='function'){let allowed=false;await runWithPreflight('thermo',()=>{allowed=true;});if(!allowed||thermoController)return;}
  const status=$th('thermoStatus'),controller=new AbortController();thermoController=controller;
  $th('startThermo').disabled=true;$th('cancelThermo').disabled=false;
  try{
    if(scene.analysisNodePlacement||scene.mesh?.metadata?.stale){
      await ensureCalculationMeshReadyForExport({adaptive:false});
      controller.signal.throwIfAborted();
    }
    const request=buildThermoRequest();
    thermoProgressState={phase:'preparing',fraction:0,elapsedMs:0,settings:request.settings};renderThermoProgress();
    status.textContent='正在提交热力耦合计算…';
    const response=await window.fetchSpecialtyRun(controller,'./api/thermo-runs',{
      method:'POST',headers:{'Content-Type':'application/json','Accept':'application/x-ndjson'},
      body:JSON.stringify(request)
    });
    const result=await ThermoUI.readStream(response,message=>{thermoProgressState={...thermoProgressState,...message};renderThermoProgress();});
    if(controller.signal.aborted)return;
    thermoProgressState={...thermoProgressState,phase:result.completed?'complete':'partial',fraction:1,error:result.termination?.message||''};
    renderThermoProgress();
    await setThermoResult(result);
    status.textContent=result.termination?.message||`${ThermoUI.ANALYSIS_NAMES[result.analysis]}完成 · ${result.solver} · ${result.frames.length} 帧 · 用时 ${(result.elapsedMs/1000).toFixed(1)} s`;
    setPage('thermo-results');
  }catch(error){
    const cancelled=controller.signal.aborted||['计算已取消。','已停止计算，尚无完整结果帧。'].includes(error.message);
    thermoProgressState={...(thermoProgressState||{}),phase:cancelled?'cancelled':'failed',error:cancelled?'':error.message};
    renderThermoProgress();
    status.textContent=cancelled?'已停止计算，尚无完整结果帧。':error.message;
  }finally{thermoController=null;$th('startThermo').disabled=false;$th('cancelThermo').disabled=true;}
}

// ------------------------------------------------------------ module toggle
function setThermoEnabled(enabled){
  thermoEnabled=Boolean(enabled);
  $th('enableThermoModule').checked=thermoEnabled;
  document.querySelectorAll('[data-professional="thermo"]').forEach(el=>{el.hidden=!thermoEnabled;});
  if(typeof updateProfessionalSummary==='function')updateProfessionalSummary();
  window.tensoraMultiphysics?.sync();
  try{localStorage.setItem('fem.thermo.enabled',String(thermoEnabled));}catch{/* storage unavailable */}
  if(!thermoEnabled){
    thermoController?.abort();
    window.dispatchEvent(new Event('tensora-thermo-disabled'));
    if(['thermo','thermo-results','thermo-library'].includes(currentPageKey()))setPage('calculation');
  }
}
function clearThermoState(){
  thermoController?.abort();thermoProgressState=null;renderThermoProgress();thermoSelectedCurve=null;
  if(typeof clearThermoResult==='function')clearThermoResult();
  restoreThermoForm();
}
function initializeThermo(){
  let enabled=false;try{enabled=localStorage.getItem('fem.thermo.enabled')==='true';}catch{/* storage unavailable */}
  setThermoEnabled(enabled);
  $th('enableThermoModule').addEventListener('change',event=>setThermoEnabled(event.target.checked));
  const changed=()=>{readThermoForm();syncThermoForm();renderThermoMaterials();renderThermoBoundaries();renderThermoPreview();renderThermoLoadPreview();
    $th('thermoStatus').textContent='参数已更新，运行后生效。';if(typeof refreshPreflight==='function')refreshPreflight('thermo');};
  document.querySelectorAll('input[name="thermoAnalysis"]').forEach(input=>input.addEventListener('change',changed));
  for(const [id] of [...Object.values(THERMO_FORM),...Object.values(THERMO_LOAD)])$th(id)?.addEventListener('change',changed);
  $th('thermoLoadTable').addEventListener('change',changed);
  $th('thermoPreview').addEventListener('click',pickThermoCurve);
  $th('thermoResetBoundaries').addEventListener('click',()=>{thermoState().boundaries={};renderThermoSetup();if(typeof refreshPreflight==='function')refreshPreflight('thermo');});
  $th('startThermo').addEventListener('click',runThermo2d);
  $th('cancelThermo').addEventListener('click',e=>window.cancelSpecialtyRun(thermoController,e.currentTarget,message=>{$th('thermoStatus').textContent=message;}));
  $th('thermoJumpToCht')?.addEventListener('click',()=>{window.tensoraMultiphysics?.activateScenario('fsi-thermo',{navigate:true});});
  $th('thermoToggleFsi')?.addEventListener('click',()=>{
    if(window.tensoraMultiphysics?.isCouplingActive('fsi-thermo'))window.tensoraMultiphysics.deactivateScenario('fsi-thermo',{keepPrimary:'thermo'});
    else window.tensoraMultiphysics?.activateScenario('fsi-thermo',{navigate:false});
  });
  $th('thermoJumpToDyn')?.addEventListener('click',()=>{window.tensoraMultiphysics?.activateScenario('thermo-dynamics',{navigate:true});});
  $th('thermoToggleDyn')?.addEventListener('click',()=>{
    if(window.tensoraMultiphysics?.isCouplingActive('thermo-dynamics'))window.tensoraMultiphysics.deactivateScenario('thermo-dynamics',{keepPrimary:'thermo'});
    else window.tensoraMultiphysics?.activateScenario('thermo-dynamics',{navigate:false});
  });
  window.addEventListener('tensora-multiphysics-changed',()=>{syncThermoForm();});
  window.addEventListener('resize',()=>{if(currentPageKey()==='thermo'){renderThermoPreview();renderThermoLoadPreview();}});
  window.addEventListener('tensora-thermo-materials-changed',()=>{if(currentPageKey()==='thermo')renderThermoMaterials();});
  restoreThermoForm();
}
