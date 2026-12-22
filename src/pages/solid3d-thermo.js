// 3D thermo-mechanical coupling stages of the 3D workspace. The setup stage
// assigns thermal boundary conditions to CAD surfaces (fixed temperature,
// convection, surface heat flux, radiation), per-volume heat sources, material
// thermal/constitutive properties and solver parameters, and posts them to
// /api/thermo-runs (CalculiX 2.22 or MFEM 4.10). The result stage displays
// temperature, heat flux, displacement, thermal stress & strain in the shared
// 3D viewer with section cuts, point probes, playback and curves.
export const THERMO_FIELD_LABELS={
  temp:'温度 T',dtemp:'温升 ΔT',qmag:'热流密度幅值 |q|',qx:'热流密度 X 分量 qx',qy:'热流密度 Y 分量 qy',qz:'热流密度 Z 分量 qz',
  eth:'热应变 εth',emeq:'等效机械应变 εme'
};
const KIND_COLORS={temperature:0xc2410c,gaussianTemp:0xdc2626,convection:0x007c89,heatFlux:0xb45309,radiation:0x7c3aed};
const STORAGE_KEY='fem.thermo3d.settings.v1';
const FORM={
  analysis:'solid3dThermoAnalysis',solver:'solid3dThermoSolver',coupling:'solid3dThermoCoupling',
  thermalMode:'solid3dThermoThermalMode',elementOrder:'solid3dThermoOrder',threads:'solid3dThermoThreads',
  steadySequence:'solid3dThermoSteadySequence',steadyFrames:'solid3dThermoSteadyFrames',
  referenceTemp:'solid3dThermoRefTemp',initialTemp:'solid3dThermoInitTemp',volumetricHeat:'solid3dThermoVolHeat',
  endTime:'solid3dThermoEndTime',timeStep:'solid3dThermoTimeStep',frames:'solid3dThermoFrames'
};
const CHECKS={
  finiteStrain:'solid3dThermoFinite',includeMechanicalLoads:'solid3dThermoMechLoads',directStepping:'solid3dThermoDirect'
};
const LOAD={
  shape:'solid3dThermoLoadShape',factor:'solid3dThermoLoadFactor',
  frequency:'solid3dThermoLoadFrequency',duration:'solid3dThermoLoadDuration',rise:'solid3dThermoLoadRise'
};
const TEXT=new Set(['analysis','solver','coupling','thermalMode','elementOrder','steadySequence','shape']);

export function createThermoPanel(ctx){
  const $=id=>document.getElementById(id);
  const UI=window.ThermoUI,TS=window.ThermoSettings;
  let faces={},heatSources={},cards={},run=null,frame=null,request=null,playback=null,playbackToken=0,loadTicket=0;
  const cache=new ResultFrameCache();

  function materials(){
    const mesh=ctx.getMesh(),ids=new Set();
    for(const v of mesh?.volumes||[]){const id=ctx.volumeMaterial(String(v.id));if(id)ids.add(String(id));}
    return [...ids].map(id=>ctx.material(id)).filter(Boolean);
  }

  // ------------------------------------------------------------ settings
  function rawSettings(){
    const s={};
    for(const [k,id] of Object.entries(FORM)){const el=$(id);if(el)s[k]=TEXT.has(k)?el.value:Number(el.value);}
    for(const [k,id] of Object.entries(CHECKS)){const el=$(id);if(el)s[k]=el.checked;}
    const isTr=s.analysis==='transient'||(s.analysis==='thermal'&&s.thermalMode==='transient');
    if(isTr){
      const load={};
      for(const [k,id] of Object.entries(LOAD)){const el=$(id);if(el)load[k]=TEXT.has(k)?el.value:Number(el.value);}
      if(load.shape==='table'){
        const rows=$('solid3dThermoLoadTable').value.split(/\r?\n/).map(l=>l.trim()).filter(Boolean).map(l=>l.split(/[,，\s;]+/).map(Number));
        if(rows.length>=2&&rows.every(r=>r.length>=2&&r.slice(0,2).every(Number.isFinite)))load.table=rows.map(r=>[r[0],r[1]]);
      }
      s.load=load;
    }
    s.boundaries={};
    for(const [id,b] of Object.entries(faces))s.boundaries[`S${id}`]={...b};
    s.heatSources={};
    for(const [id,q] of Object.entries(heatSources))if(Number.isFinite(Number(q))&&Number(q)!==0)s.heatSources[id]=Number(q);
    s.materials={};
    const mfem=s.solver==='mfem';
    for(const mat of materials()){
      const resolved=resolveMatCard(mat,cards[mat.id],mfem).merged;
      if(Object.keys(resolved).length){
        const clean={...resolved};
        delete clean.useTempTable;
        s.materials[mat.id]=clean;
      }
    }
    return s;
  }

  function readSettings(){
    const s=rawSettings();
    const isTr=s.analysis==='transient'||(s.analysis==='thermal'&&s.thermalMode==='transient');
    if(isTr&&s.load?.shape==='table'){
      const rows=$('solid3dThermoLoadTable').value.split(/\r?\n/).map(l=>l.trim()).filter(Boolean).map(l=>l.split(/[,，\s;]+/).map(Number));
      if(rows.some(r=>r.length<2||!r.slice(0,2).every(Number.isFinite)))throw Error('热载荷时程表每行需要“时间, 系数”两个数值。');
      s.load.table=rows.map(r=>[r[0],r[1]]);
    }
    return TS.normalize(s);
  }

  function resolveMatCard(mat,override,mfem){
    const lib=window.tensoraThermoMaterials;
    const linked=lib?lib.linked(mat.id):null;
    const manualBase=override?.cardId==='__base__';
    const chosenId=manualBase?null:(override?.cardId||linked?.id||null);
    const chosen=chosenId&&lib?lib.byId(chosenId):null;
    const useTemp=!mfem&&override?.useTempTable!==false;
    const fromLib=chosen&&window.ThermoLibrary?window.ThermoLibrary.toMaterialOverride(chosen,{useTempTable:useTemp}):null;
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

  const FORM_IDS=[...Object.values(FORM),...Object.values(CHECKS),...Object.values(LOAD),'solid3dThermoLoadTable'];
  function snapshot(){
    return {
      form:Object.fromEntries(FORM_IDS.map(id=>[id,$(id).type==='checkbox'?$(id).checked:$(id).value])),
      faces,heatSources,cards
    };
  }
  function restore(data){
    if(!data||typeof data!=='object')return;
    for(const [id,value] of Object.entries(data.form||{})){
      if(!FORM_IDS.includes(id))continue;
      if($(id).type==='checkbox')$(id).checked=Boolean(value);
      else if(typeof value==='string'||typeof value==='number')$(id).value=String(value);
    }
    faces={};
    for(const [id,b] of Object.entries(data.faces||{})){
      try{const n=TS.normalizeBoundary(b);if(n.kind!=='adiabatic')faces[String(id)]=n;}catch{/* skip */}
    }
    heatSources={};
    for(const [id,q] of Object.entries(data.heatSources||{})){
      if(Number.isFinite(Number(q))&&Number(q)!==0)heatSources[String(id)]=Number(q);
    }
    cards={};
    for(const [id,c] of Object.entries(data.cards||{}))if(c&&typeof c==='object')cards[String(id)]={...c};
    syncForm();renderLists();
  }
  function persist(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify({form:snapshot().form}));}catch{/* storage unavailable */}}

  // ------------------------------------------------------------ view
  function syncForm(){
    const analysis=$('solid3dThermoAnalysis').value;
    const solver=$('solid3dThermoSolver').value;
    const transient=analysis==='transient'||(analysis==='thermal'&&$('solid3dThermoThermalMode').value==='transient');
    const coupled=analysis!=='thermal';
    const mfem=solver==='mfem';
    $('solid3dThermoHelp').textContent=TS.ANALYSES.find(a=>a.id===analysis)?.help||'';
    $('solid3dThermoThermalModeRow').hidden=analysis!=='thermal';
    $('solid3dThermoCouplingRow').hidden=!coupled||mfem;
    $('solid3dThermoOrderRow').hidden=mfem;
    $('solid3dThermoFiniteRow').hidden=!coupled||mfem;
    $('solid3dThermoMechLoadsRow').hidden=!coupled;
    const steadyCcx=analysis==='steady'&&!mfem;
    if($('solid3dThermoSteadySequenceRow'))$('solid3dThermoSteadySequenceRow').hidden=!steadyCcx;
    if($('solid3dThermoSteadyFramesRow'))$('solid3dThermoSteadyFramesRow').hidden=!steadyCcx;
    $('solid3dThermoRefTempRow').hidden=!coupled;
    $('solid3dThermoDirectRow').hidden=mfem;
    for(const el of document.querySelectorAll('#solid3dPage [data-thermo3-transient]'))el.hidden=!transient;
    const shape=$('solid3dThermoLoadShape').value;
    for(const el of document.querySelectorAll('#solid3dPage [data-thermo3-load]'))el.hidden=!el.dataset.thermo3Load.split(' ').includes(shape);
    const kind=$('solid3dThermoBcKind').value;
    $('solid3dThermoBcTempRow').hidden=kind!=='temperature';
    if($('solid3dThermoBcGaussianWrap'))$('solid3dThermoBcGaussianWrap').hidden=kind!=='gaussianTemp';
    $('solid3dThermoBcCoeffRow').hidden=kind!=='convection';
    $('solid3dThermoBcFluxRow').hidden=kind!=='heatFlux';
    $('solid3dThermoBcEmissivityRow').hidden=kind!=='radiation';
    $('solid3dThermoBcAmbientRow').hidden=!['convection','radiation'].includes(kind);
    const radOpt=$('solid3dThermoBcKind').querySelector('option[value="radiation"]');
    if(radOpt)radOpt.disabled=mfem;
    $('solid3dRunThermo').textContent={steady:'运行三维稳态热力耦合',transient:'运行三维瞬态热力耦合',thermal:transient?'运行三维瞬态传热':'运行三维稳态传热'}[analysis];
    const fsiOn=Boolean(window.tensoraMultiphysics?.isCouplingActive('fsi-thermo'));
    const dynOn=Boolean(window.tensoraMultiphysics?.isCouplingActive('thermo-dynamics'));
    const fsiHint=$('solid3dThermoFsiHint');
    if(fsiHint){
      fsiHint.hidden=false;
      fsiHint.dataset.coupled=(fsiOn||dynOn)?'true':'false';
      const bFsi=$('solid3dThermoToggleFsi'),gFsi=$('solid3dThermoGoFsi');
      if(bFsi){bFsi.textContent=fsiOn?'关闭三维流-热':'开启三维流-热';bFsi.classList.toggle('is-active',fsiOn);}
      if(gFsi)gFsi.hidden=!fsiOn;
      const bDyn=$('solid3dThermoToggleDyn'),gDyn=$('solid3dThermoGoDyn');
      if(bDyn){bDyn.textContent=dynOn?'关闭三维热-振':'开启三维热-振';bDyn.classList.toggle('is-active',dynOn);}
      if(gDyn)gDyn.hidden=!dynOn;
    }
  }

  const numInput=(val,onChange,min=null)=>{
    const el=document.createElement('input');el.type='number';el.step='any';
    if(min!=null)el.min=String(min);
    el.value=val!=null&&Number.isFinite(Number(val))?String(val):'';
    el.addEventListener('change',()=>onChange(el.value));return el;
  };
  const wrapField=(label,el)=>{const l=document.createElement('label');l.textContent=label;l.append(el);return l;};

  function renderLists(){
    const mesh=ctx.getMesh();
    if(mesh){
      const surfIds=new Set(mesh.surfaces.map(s=>String(s.id)));
      for(const id of Object.keys(faces))if(!surfIds.has(id))delete faces[id];
      const volIds=new Set(mesh.volumes.map(v=>String(v.id)));
      for(const id of Object.keys(heatSources))if(!volIds.has(id))delete heatSources[id];
    }
    // Boundary face list
    const list=$('solid3dThermoBoundaryList');list.replaceChildren();
    const entries=Object.entries(faces);
    if(!entries.length){
      const li=document.createElement('li');
      li.textContent='尚未指定热边界（未指定的外表面默认绝热）。';
      list.append(li);
    }
    for(const [id,b] of entries){
      const li=document.createElement('li');
      const desc=b.kind==='temperature'?`${b.temperature} °C`
        :b.kind==='gaussianTemp'?`T₀=${b.baseTemp} °C，ΔT=${b.deltaTemp} °C，r₀=${b.radius} m`
        :b.kind==='convection'?`h = ${b.coefficient} W/(m²·K)，T∞ = ${b.ambient} °C`
        :b.kind==='heatFlux'?`q = ${b.flux} W/m²`
        :`ε = ${b.emissivity}，T∞ = ${b.ambient} °C`;
      li.textContent=`面 ${id} → ${UI.KIND_LABELS[b.kind]}（${desc}）`;
      list.append(li);
    }

    // Per-volume heat source list
    const vHost=$('solid3dThermoHeatSources');vHost.replaceChildren();
    if(!mesh){
      const li=document.createElement('li');li.textContent='请先在“计算”页生成四面体网格。';vHost.append(li);
    }else for(const v of mesh.volumes){
      const id=String(v.id),matName=ctx.materialName(id);
      const li=document.createElement('li');
      const inp=numInput(heatSources[id],val=>{
        if(val===''||Number(val)===0)delete heatSources[id];else heatSources[id]=Number(val);
      });
      inp.placeholder='沿用全局体热源';
      li.append(wrapField(`体域 ${id}${matName?` · ${matName}`:''} (W/m³)`,inp));
      vHost.append(li);
    }

    // Material thermal + constitutive cards
    const mHost=$('solid3dThermoMaterials');mHost.replaceChildren();
    const mats=materials();
    const coupled=$('solid3dThermoAnalysis').value!=='thermal';
    const mfem=$('solid3dThermoSolver').value==='mfem';
    const twoWay=$('solid3dThermoAnalysis').value==='transient'&&!mfem&&$('solid3dThermoCoupling').value==='coupled';
    if(!mats.length){
      const li=document.createElement('li');li.textContent='生成网格并为体域分配材料后显示。';mHost.append(li);
    }
    const libCards=window.tensoraThermoMaterials?window.tensoraThermoMaterials.list():[];
    for(const mat of mats){
      const li=document.createElement('li');
      const title=document.createElement('strong');
      title.textContent=`${mat.name} · E ${UI.fmt(Number(mat.elasticModulus),4)} GPa · ρ ${mat.density||'—'} kg/m³`;
      const override=cards[mat.id]||{};
      const {linked,chosen,manualBase,useTemp,merged}=resolveMatCard(mat,override,mfem);
      const ensure=()=>{
        if(!cards[mat.id])cards[mat.id]=chosen&&window.ThermoLibrary?{...window.ThermoLibrary.toMaterialOverride(chosen,{useTempTable:useTemp}),useTempTable:useTemp}:{model:'elastic'};
        return cards[mat.id];
      };
      const stripTempCol=(cardObj,...keys)=>{
        if(!Array.isArray(cardObj.tempTable)||!cardObj.tempTable.length)return;
        cardObj.tempTable=cardObj.tempTable.map(row=>{const r={...row};for(const k of keys)delete r[k];return r;});
        if(!cardObj.tempTable.some(r=>Object.keys(r).some(k=>k!=='temp'&&r[k]!=null)))delete cardObj.tempTable;
      };
      const hasTableCol=key=>Boolean(useTemp&&Array.isArray(merged.tempTable)&&merged.tempTable.filter(r=>r[key]!=null).length>=2);
      const cardSelect=document.createElement('select');
      cardSelect.add(new Option(linked?`自动使用关联卡（${linked.name}）`:'自动（未关联热力材料卡）',''));
      cardSelect.add(new Option('仅用基础材料默认热物性','__base__'));
      if(window.ThermoLibrary){
        for(const cat of window.ThermoLibrary.CATEGORIES){
          const items=libCards.filter(c=>c.category===cat.id);
          if(!items.length)continue;
          const grp=document.createElement('optgroup');grp.label=cat.name;
          for(const item of items)grp.append(new Option(item.name,item.id));
          cardSelect.append(grp);
        }
      }
      cardSelect.value=manualBase?'__base__':(override.cardId||'');
      cardSelect.addEventListener('change',()=>{
        const val=cardSelect.value;
        if(!val)delete cards[mat.id];
        else if(val==='__base__')cards[mat.id]={cardId:'__base__',model:'elastic'};
        else{
          const picked=window.tensoraThermoMaterials?.byId(val);
          cards[mat.id]=picked&&window.ThermoLibrary?{...window.ThermoLibrary.toMaterialOverride(picked,{useTempTable:!mfem}),useTempTable:true}:{cardId:val};
        }
        renderLists();
      });
      const row1=document.createElement('div');row1.className='solid3d-section-coordinates';
      row1.append(
        wrapField(hasTableCol('thermalConductivity')?'k (温变生效)':'k (W/(m·K))',numInput(merged.thermalConductivity??mat.thermalConductivity,v=>{const c=ensure();if(v==='')delete c.thermalConductivity;else{c.thermalConductivity=Number(v);stripTempCol(c,'thermalConductivity');}renderLists();},0)),
        wrapField(hasTableCol('specificHeat')?'cp (温变生效)':'cp (J/(kg·K))',numInput(merged.specificHeat??mat.specificHeat,v=>{const c=ensure();if(v==='')delete c.specificHeat;else{c.specificHeat=Number(v);stripTempCol(c,'specificHeat');}renderLists();},0)),
        wrapField(hasTableCol('thermalExpansion')?'α (温变生效)':'α (10⁻⁶/K)',numInput(merged.thermalExpansion!=null?Number((merged.thermalExpansion*1e6).toPrecision(6)):mat.thermalExpansion,v=>{const c=ensure();if(v==='')delete c.thermalExpansion;else{c.thermalExpansion=Number(v)*1e-6;stripTempCol(c,'thermalExpansion');}renderLists();}))
      );
      li.append(title,wrapField('热力材料卡',cardSelect));
      if(chosen?.card?.tempTable?.length>=2){
        const tLbl=document.createElement('label');tLbl.className='solid3d-checkbox';
        const tBox=document.createElement('input');tBox.type='checkbox';tBox.checked=useTemp;tBox.disabled=mfem;
        tBox.addEventListener('change',()=>{
          const c=cards[mat.id]||(cards[mat.id]={});
          c.useTempTable=tBox.checked;
          if(tBox.checked)c.tempTable=chosen.card.tempTable.map(row=>({...row}));
          renderLists();
        });
        tLbl.append(tBox,`启用温变曲线（${chosen.card.tempTable.length} 点，${chosen.card.tempTable[0].temp}–${chosen.card.tempTable.at(-1).temp} °C）`);
        li.append(tLbl);
      }
      li.append(row1);
      if(coupled){
        const sel=document.createElement('select');
        sel.add(new Option('线弹性热膨胀','elastic'));
        const optP=new Option('J2 双线性弹塑性（CalculiX）','plastic');
        if(mfem)optP.disabled=true;
        sel.add(optP);
        sel.value=mfem?'elastic':(merged.model==='plastic'?'plastic':'elastic');
        const vals={
          sy:merged.yieldStress!=null?merged.yieldStress/1e6:(Number(mat.yieldStrength)||235),
          et:merged.tangentModulus!=null?merged.tangentModulus/1e6:Math.max(1,(Number(mat.elasticModulus)||200)*10),
          ihf:merged.inelasticHeatFraction??0
        };
        const row2=document.createElement('div');row2.className='solid3d-section-coordinates';
        const save=(writeBack=false,stripKey=null)=>{
          const plastic=sel.value==='plastic'&&!mfem;
          if(writeBack){
            const c=ensure();c.model=plastic?'plastic':'elastic';
            if(plastic){
              c.yieldStress=vals.sy*1e6;c.tangentModulus=vals.et*1e6;c.inelasticHeatFraction=vals.ihf;
              if(stripKey)stripTempCol(c,stripKey);
            }
          }
          row2.hidden=!plastic;
        };
        const ihfField=wrapField('塑性生热 β',numInput(vals.ihf,v=>{vals.ihf=Math.max(0,Math.min(1,Number(v)||0));save(true);},0));
        ihfField.hidden=!twoWay;
        row2.append(
          wrapField(hasTableCol('yieldStress')?'σy (MPa · 温变)':'σy (MPa)',numInput(vals.sy,v=>{vals.sy=Number(v)||0;save(true,'yieldStress');renderLists();},0)),
          wrapField(hasTableCol('tangentModulus')?'Et (MPa · 温变)':'Et (MPa)',numInput(vals.et,v=>{vals.et=Number(v)||0;save(true,'tangentModulus');renderLists();},0)),
          ihfField
        );
        sel.addEventListener('change',()=>save(true));save(false);
        li.append(wrapField('力学本构',sel),row2);
      }
      mHost.append(li);
    }
  }

  async function refreshStatus(){
    try{
      const state=await (await fetch('./api/thermo-status',{cache:'no-store'})).json();
      $('solid3dThermoEngine').textContent=`CalculiX 2.22${state.calculix?'（就绪）':'（未找到求解器）'} · MFEM 4.10${state.mfem?'（就绪）':'（未找到求解器）'}`;
    }catch{/* keep static */}
  }
  function faceColor(surfaceId){const b=faces[String(surfaceId)];return b?KIND_COLORS[b.kind]??null:null;}
  function show(){refreshStatus();syncForm();renderLists();updateResultControls();}

  // ------------------------------------------------------------ run
  async function runThermo(button){
    if(request)return;
    const solid=ctx.solidPayload();
    const settings=readSettings();
    persist();
    const controller=new AbortController(),progress=$('solid3dThermoProgress'),text=$('solid3dThermoProgressText');
    request=controller;button.disabled=true;$('solid3dCancelThermo').disabled=false;
    progress.value=0;progress.hidden=false;text.textContent='';
    ctx.status('正在提交三维热力耦合计算…');
    try{
      const response=await window.fetchSpecialtyRun(controller,'./api/thermo-runs',{
        method:'POST',headers:{'Content-Type':'application/json','Accept':'application/x-ndjson'},
        body:JSON.stringify({solid,settings})
      });
      const result=await UI.readStream(response,message=>{
        progress.value=UI.progressValue(message,settings);
        text.textContent=UI.progressText(message,settings);
      });
      if(controller.signal.aborted)return;
      await setRun(result);
      ctx.status(result.termination?.message||`${UI.ANALYSIS_NAMES[result.analysis]}完成 · ${result.solver} · ${result.frames.length} 帧 · 用时 ${(result.elapsedMs/1000).toFixed(1)} s`);
      ctx.setPage('thermo-results');
    }catch(error){
      if(controller.signal.aborted||error.message==='计算已取消。')ctx.status('已停止计算，尚无完整结果帧。');else throw error;
    }finally{request=null;button.disabled=false;$('solid3dCancelThermo').disabled=true;progress.hidden=true;}
  }

  // ------------------------------------------------------------ results
  function autoScale(summary=run){
    if(!summary||!summary.fields.includes('umag'))return 0;
    const mesh=ctx.getMesh();if(!mesh)return 1;
    const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    for(const p of mesh.nodes)for(let d=0;d<3;d++){lo[d]=Math.min(lo[d],p[d]);hi[d]=Math.max(hi[d],p[d]);}
    const size=Math.max(...hi.map((v,d)=>v-lo[d]),1e-9);
    const peak=Math.max(...summary.frames.map(f=>f.stats.umag?.[1]||0),0);
    return peak>0?Number((0.08*size/peak).toPrecision(2)):1;
  }
  async function setRun(summary){
    $('solid3dThermoFixedColor').checked=summary.transient;
    stopPlayback();loadTicket++;cache.clear();run=summary;frame=null;
    $('solid3dThermoScale').value=String(autoScale(summary));
    const slider=$('solid3dThermoFrame');slider.max=String(Math.max(0,summary.frames.length-1));
    const start=summary.frames.length-1;
    slider.value=String(Math.max(0,start));
    const curve=$('solid3dThermoCurveSelect');curve.replaceChildren();
    for(const c of UI.curves(summary))curve.add(new Option(c.label,c.key));
    renderStepTable();
    window.tensoraMultiphysics?.setLastThermoRun(3,summary);
    updateResultControls();
    if(start>=0)await showFrame(start);
    else{$('solid3dThermoSummary').textContent=summary.termination?.message||'';ctx.draw();}
  }
  function renderStepTable(){
    const wrap=$('solid3dThermoStepsWrap'),table=$('solid3dThermoStepTable');
    if(!wrap||!table)return;
    const rows=UI.stepRows(run);
    wrap.hidden=rows.length<2;
    if(rows.length<2){table.tHead.replaceChildren();table.tBodies[0].replaceChildren();return;}
    const hasVm=run.fields.includes('vm'),hasU=run.fields.includes('umag');
    const headers=['帧',run.transient?'时间 (s)':'步 / 阶段','Tmin (°C)','Tmax (°C)'];
    if(hasVm)headers.push('σ_vm (MPa)');
    else if(hasU)headers.push('|u| (m)');
    const hr=document.createElement('tr');
    for(const h of headers){const th=document.createElement('th');th.textContent=h;hr.append(th);}
    table.tHead.replaceChildren(hr);
    table.tBodies[0].replaceChildren(...rows.map(row=>{
      const tr=document.createElement('tr');tr.dataset.frame=String(row.index);
      const cells=[String(row.index+1),run.transient?UI.fmt(row.value,4):row.label,UI.fmt(row.tmin,4),UI.fmt(row.tmax,4)];
      if(hasVm)cells.push(Number.isFinite(row.vmmax)?UI.fmt(row.vmmax/1e6,4):'—');
      else if(hasU)cells.push(UI.fmt(row.umax,4));
      for(const text of cells){const td=document.createElement('td');td.textContent=text;tr.append(td);}
      tr.addEventListener('click',()=>{stopPlayback();showFrame(row.index).catch(err=>ctx.status(err.message));});
      return tr;
    }));
  }
  function syncStepSelection(){
    const table=$('solid3dThermoStepTable');
    if(!table)return;
    const idx=frame?.index??-1;
    for(const tr of table.tBodies[0]?.rows||[])tr.classList.toggle('active',Number(tr.dataset.frame)===idx);
  }
  async function loadFrame(summary,index){
    const data=await UI.loadFrame(summary,index,cache);
    if(data.nodeFields)return data;
    const n=summary.nodeCount,displacementVector=new Float32Array(n*3);
    if(data.fields.ux){
      for(let i=0;i<n;i++){
        displacementVector[i*3]=data.fields.ux[i]||0;
        displacementVector[i*3+1]=data.fields.uy?.[i]||0;
        displacementVector[i*3+2]=data.fields.uz?.[i]||0;
      }
    }
    const stats=summary.frames[index].stats;
    Object.assign(data,{
      nodeFields:data.fields,displacementVector,
      maxDisplacement:stats.umag?.[1]||0,maxVonMises:stats.vm?.[1]||0,
      time:summary.frames[index].value
    });
    return data;
  }
  async function showFrame(index){
    const ticket=++loadTicket;
    const data=await loadFrame(run,index);
    if(ticket!==loadTicket)return;
    frame=data;
    $('solid3dThermoFrame').value=String(index);
    const f=run.frames[index];
    $('solid3dThermoSummary').textContent=[
      UI.frameLabel(run,index),
      f.stats.temp?`温度 ${UI.fmt(f.stats.temp[0],4)} 至 ${UI.fmt(f.stats.temp[1],4)} °C`:'',
      f.stats.vm?`最大 von Mises ${UI.fmt(f.stats.vm[1],4)} Pa`:'',
      f.stats.umag?`最大位移 ${UI.fmt(f.stats.umag[1],4)} m`:'',
      run.completed===false?run.termination?.message:''
    ].filter(Boolean).join(' · ');
    updateFrameButtons();syncStepSelection();drawCurve();ctx.draw();
  }
  function drawCurve(){
    const canvas=$('solid3dThermoCurve');
    if(!run||canvas.closest('[hidden]'))return;
    const list=UI.curves(run);
    $('solid3dThermoCurveWrap').hidden=!list.length;
    if(!list.length)return;
    const curve=list.find(c=>c.key===$('solid3dThermoCurveSelect').value)||list[0];
    const index=Number($('solid3dThermoFrame').value);
    window.DynamicsUI.drawChart(canvas,curve.multi||[{label:curve.label,x:curve.x,y:curve.y}],{
      unit:curve.unit,xLabel:UI.axisLabel(run),marker:run.frames[index]?.value
    });
  }
  function updateFrameButtons(){
    const slider=$('solid3dThermoFrame'),many=Boolean(run)&&run.frames.length>1;
    slider.disabled=!many;
    $('solid3dThermoFixedColor').parentElement.hidden=!many;
    if($('solid3dThermoFrameTitle'))$('solid3dThermoFrameTitle').textContent=UI.frameTitle(run);
    if($('solid3dThermoRangeTitle'))$('solid3dThermoRangeTitle').textContent=UI.rangeTitle(run);
    $('solid3dThermoPrevious').disabled=!many||slider.value==='0';
    $('solid3dThermoNext').disabled=!many||slider.value===slider.max;
    $('solid3dPlayThermo').disabled=!many;
    $('solid3dPlayThermo').textContent=playback!==null?'暂停':'播放 / 暂停';
  }
  function updateResultControls(){
    const has=Boolean(run);
    $('solid3dExportThermo').disabled=!has;
    if($('solid3dExportThermoInput'))$('solid3dExportThermoInput').disabled=!has;
    if($('solid3dExportThermoCurve'))$('solid3dExportThermoCurve').disabled=!has||!UI.curves(run).length;
    if(!has)$('solid3dThermoSummary').textContent='请在三维热力耦合设置页运行计算。';
    $('solid3dThermoRunInfo').textContent=UI.runInfo(run);
    $('solid3dThermoCurveWrap').hidden=!has||!UI.curves(run).length;
    const sendBtn=$('solid3dThermoSendToDynamics');
    if(sendBtn)sendBtn.hidden=!has||!window.tensoraMultiphysics?.isCouplingActive('thermo-dynamics');
    updateFrameButtons();
  }
  function stopPlayback(){
    playbackToken++;
    if(playback!==null){clearTimeout(playback);loadTicket++;}
    playback=null;updateFrameButtons();
  }
  function play(){
    if(!run||run.frames.length<2)return;
    if(playback!==null){stopPlayback();return;}
    const token=++playbackToken,slider=$('solid3dThermoFrame');
    let next=slider.value===slider.max?0:Number(slider.value);
    const step=async()=>{
      if(token!==playbackToken)return;
      try{await showFrame(next);}catch(error){if(token===playbackToken){ctx.status(error.message);stopPlayback();}return;}
      if(token!==playbackToken||playback===null)return;
      if(next===Number(slider.max)&&!$('solid3dThermoLoop').checked){stopPlayback();return;}
      const prev=next;
      next=(next+1)%(Number(slider.max)+1);
      playback=setTimeout(step,UI.frameDelay(run,prev,next,180,Number($('solid3dThermoSpeed').value)||1));
    };
    playback=setTimeout(step,0);updateFrameButtons();
  }
  function displayScale(){
    if(!run?.fields?.includes('umag'))return 0;
    const scale=Number($('solid3dThermoScale').value);
    return Number.isFinite(scale)&&scale>=0?scale:0;
  }
  async function exportRun(){
    const summary=run;
    if(!summary)throw Error('还没有三维热力耦合结果。');
    const handle=await window.chooseExportFile(window.uiText('TENSORA-三维热力耦合结果.json'),'application/json','.json');
    if(!handle)return;
    await window.writeExportFile(handle,async writer=>{
      await writer.write(`{"summary":${JSON.stringify(summary)},"frames":[`);
      for(let i=0;i<summary.frames.length;i++){
        const data=await UI.loadFrame(summary,i,null);
        const fields=Object.fromEntries(Object.entries(data.fields).map(([k,v])=>[k,Array.from(v,x=>Number.isFinite(x)?x:null)]));
        await writer.write((i?',':'')+JSON.stringify({value:summary.frames[i].value,label:UI.frameLabel(summary,i),fields}));
      }
      await writer.write(']}');
    });
    ctx.status('三维热力耦合结果已导出。');
  }

  // ------------------------------------------------------------ events
  const guard=fn=>async event=>{try{await fn(event);}catch(error){ctx.status(error.message);}};
  for(const id of [...FORM_IDS,'solid3dThermoBcKind']){
    $(id)?.addEventListener('change',()=>{
      if(id==='solid3dThermoBcKind'&&$('solid3dThermoBcKind').value==='radiation'){
        const mfem=$('solid3dThermoSolver').value==='mfem';
        for(const mat of materials()){
          const {chosen}=resolveMatCard(mat,cards[mat.id],mfem);
          if(chosen?.card?.emissivity){$('solid3dThermoBcEmissivity').value=String(chosen.card.emissivity);break;}
        }
      }
      syncForm();renderLists();
    });
  }
  $('solid3dThermoAssignFace').addEventListener('click',guard(()=>{
    const id=ctx.selectedFace();
    if(id==null)throw Error('请先在视窗中点选一个外表面。');
    const kind=$('solid3dThermoBcKind').value;
    let raw={kind};
    if(kind==='temperature')raw.temperature=Number($('solid3dThermoBcTemp').value);
    else if(kind==='gaussianTemp'){
      raw={
        kind,
        baseTemp:Number($('solid3dThermoBcGaussBase').value),
        deltaTemp:Number($('solid3dThermoBcGaussDelta').value),
        radius:Number($('solid3dThermoBcGaussRadius').value),
        centerX:Number($('solid3dThermoBcGaussX').value),
        centerY:Number($('solid3dThermoBcGaussY').value),
        centerZ:Number($('solid3dThermoBcGaussZ').value),
        axis:$('solid3dThermoBcGaussAxis').value
      };
    }
    else if(kind==='convection'){raw.coefficient=Number($('solid3dThermoBcCoeff').value);raw.ambient=Number($('solid3dThermoBcAmbient').value);}
    else if(kind==='heatFlux')raw.flux=Number($('solid3dThermoBcFlux').value);
    else if(kind==='radiation'){raw.emissivity=Number($('solid3dThermoBcEmissivity').value);raw.ambient=Number($('solid3dThermoBcAmbient').value);}
    const bc=TS.normalizeBoundary(raw);
    if(bc.kind==='adiabatic')delete faces[String(id)];else faces[String(id)]=bc;
    renderLists();ctx.draw();
    ctx.status(`已将面 ${id} 设为${UI.KIND_LABELS[bc.kind]}。`);
  }));
  $('solid3dThermoClearFace').addEventListener('click',guard(()=>{
    const id=ctx.selectedFace();
    if(id==null)throw Error('请先在视窗中点选一个面。');
    delete faces[String(id)];renderLists();ctx.draw();ctx.status(`已清除面 ${id} 的热边界。`);
  }));
  $('solid3dThermoClearAll').addEventListener('click',()=>{faces={};renderLists();ctx.draw();ctx.status('已清除全部热边界（默认绝热）。');});
  $('solid3dRunThermo').addEventListener('click',guard(event=>runThermo(event.currentTarget)));
  $('solid3dCancelThermo').addEventListener('click',e=>window.cancelSpecialtyRun(request,e.currentTarget,ctx.status));
  $('solid3dThermoFrame').addEventListener('input',guard(()=>{stopPlayback();return showFrame(Number($('solid3dThermoFrame').value));}));
  for(const [id,step] of [['solid3dThermoPrevious',-1],['solid3dThermoNext',1]]){
    $(id).addEventListener('click',guard(()=>{stopPlayback();const s=$('solid3dThermoFrame');s.stepUp(step);return showFrame(Number(s.value));}));
  }
  $('solid3dPlayThermo').addEventListener('click',play);
  $('solid3dThermoScale').addEventListener('change',()=>ctx.draw());
  $('solid3dThermoAutoScale').addEventListener('click',()=>{$('solid3dThermoScale').value=String(autoScale());ctx.draw();});
  $('solid3dThermoFixedColor').addEventListener('change',()=>ctx.draw());
  $('solid3dThermoCurveSelect').addEventListener('change',drawCurve);
  $('solid3dThermoCurve')?.addEventListener('click',guard(e=>{
    const idx=UI.nearestFrameForClick(e.currentTarget,e,run);
    if(idx>=0){stopPlayback();return showFrame(idx);}
  }));
  $('solid3dExportThermo').addEventListener('click',guard(exportRun));
  $('solid3dExportThermoInput')?.addEventListener('click',guard(async()=>{
    const name=await UI.exportInput(run);
    if(name)ctx.status(`求解器输入文件已导出：${name}`);
  }));
  $('solid3dExportThermoCurve')?.addEventListener('click',guard(async()=>{
    const ok=await UI.exportCurveCsv(run,$('solid3dThermoCurveSelect').value,null,null);
    if(ok)ctx.status('三维热力耦合曲线 CSV 已导出。');
  }));
  $('solid3dThermoSendToDynamics')?.addEventListener('click',()=>{
    if(!run?.runId)return;
    window.tensoraMultiphysics?.setLastThermoRun(3,run);
    ctx.sendToDynamics?.(run);
    ctx.setPage('dynamics');
  });
  $('solid3dThermoToggleFsi')?.addEventListener('click',()=>{
    if(window.tensoraMultiphysics?.isCouplingActive('fsi-thermo'))window.tensoraMultiphysics.deactivateScenario('fsi-thermo',{keepPrimary:'thermo'});
    else window.tensoraMultiphysics?.activateScenario('fsi-thermo',{navigate:false});
    syncForm();
  });
  $('solid3dThermoToggleDyn')?.addEventListener('click',()=>{
    if(window.tensoraMultiphysics?.isCouplingActive('thermo-dynamics'))window.tensoraMultiphysics.deactivateScenario('thermo-dynamics',{keepPrimary:'thermo'});
    else window.tensoraMultiphysics?.activateScenario('thermo-dynamics',{navigate:false});
    syncForm();
  });
  window.addEventListener('tensora-multiphysics-changed',()=>{syncForm();updateResultControls();});
  window.addEventListener('tensora-thermo-materials-changed',()=>renderLists());

  try{const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'null');if(saved)restore(saved);}catch{/* ignore */}
  syncForm();

  return {
    show,snapshot,restore,rawSettings,readSettings,faceColor,
    run:()=>run,frame:()=>frame,hasRun:()=>Boolean(run),fields:()=>run?.fields||[],
    currentIndex:()=>frame?.index??-1,displayScale,drawCurve,
    goToFrame:index=>{stopPlayback();return showFrame(index);},
    stopPlayback,abort:()=>{request?.abort();stopPlayback();},
    meshChanged:()=>{run=null;frame=null;cache.clear();faces={};heatSources={};window.tensoraMultiphysics?.setLastThermoRun(3,null);stopPlayback();renderStepTable();renderLists();updateResultControls();},
    context:()=>({faces,heatSources,cards,materials:materials()})
  };
}
