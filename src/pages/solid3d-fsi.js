// 3D fluid–structure interaction stages of the 3D workspace. The setup stage
// assigns volume roles, the fluid and fluid boundary faces on the shared
// tetrahedral mesh and posts them to /api/fsi-runs, where SU2 (and MFEM for
// the one-way path) compute the response. The result stage shows the saved
// frames in the shared viewer.
export const FSI_FIELD_LABELS={pressure:'流体压力 p',vmag:'流速大小 |v|',vx:'流速 X 分量 vx',vy:'流速 Y 分量 vy',vz:'流速 Z 分量 vz',
  vorticity:'涡量大小 |ω|',q:'Q 判据',cp:'压力系数 Cp',density:'流体密度 ρ',temperature:'温度 T',mach:'马赫数 Ma',
  heatFlux:'热流密度 |q|',htc:'界面对流换热系数 h',nusselt:'界面努塞尔数 Nu'};
const FSI_UNITS={pressure:'Pa',vmag:'m/s',vx:'m/s',vy:'m/s',vz:'m/s',vorticity:'1/s',q:'1/s²',cp:'1',density:'kg/m³',temperature:'K',mach:'1',
  dtemp:'°C',heatFlux:'W/m²',qmag:'W/m²',qx:'W/m²',qy:'W/m²',qz:'W/m²',htc:'W/(m²·K)',nusselt:'1',eth:'1',peeq:'1'};
export const fsiFieldUnit=(key,run)=>{
  if(key==='temperature'&&run&&(run.coupling==='fsi-thermo'||run.engine==='cht'||run.engine==='ftsi'))return '°C';
  return FSI_UNITS[key];
};
const KIND_LABELS={inlet:'速度入口',outlet:'压力出口',wall:'无滑移壁面',slip:'滑移壁面 / 对称面',farfield:'远场'};
const KIND_COLORS={inlet:0x1b7f3b,outlet:0xc2410c,wall:0x2f4858,slip:0x7a8f99,farfield:0x6d28d9};
const SOLID_TH_COLORS={temperature:0xc92a2a,heatFlux:0xe8590c};
const SOLID_TH_LABELS={temperature:'固定温度',heatFlux:'表面热流'};
const ROLE_LABELS={solid:'结构',fluid:'流体',void:'不参与计算'};
const STORAGE_KEY='fem.fsi3d.settings.v1';
const FORM={engine:'solid3dFsiEngineSelect',analysis:'solid3dFsiAnalysis',structure:'solid3dFsiStructure',turbulence:'solid3dFsiTurbulence',
  referencePressure:'solid3dFsiReference',outerIterations:'solid3dFsiOuter',fluidIterations:'solid3dFsiFluidIter',solidIterations:'solid3dFsiSolidIter',
  relaxation:'solid3dFsiRelaxation',relaxationFactor:'solid3dFsiRelaxFactor',convergence:'solid3dFsiConvergence',timeStep:'solid3dFsiDt',
  steps:'solid3dFsiSteps',frames:'solid3dFsiFrames',threads:'solid3dFsiThreads'};
const CHT_FORM={fluidInitialTemp:'solid3dFsiFluidInitTemp',solidInitialTemp:'solid3dFsiSolidInitTemp',referenceTemp:'solid3dFsiRefTemp',elementOrder:'solid3dFsiChtOrder'};
const CHT_CHECKS={buoyancy:'solid3dFsiBuoyancy',finiteStrain:'solid3dFsiChtFinite'};
const TEXT_KEYS=new Set(['engine','analysis','structure','turbulence','relaxation','elementOrder']);
const FLOW_NUMERICS=['solid3dFsiFlowCfl','solid3dFsiFlowOrder'];
// OpenCourant SPH engine inputs (saved with the form, read only for engine 'sph').
const SPH_FORM={endTime:'solid3dFsiSphEnd',frames:'solid3dFsiSphFrames',timeStepScale:'solid3dFsiSphDtScale',soundSpeed:'solid3dFsiSphSound',
  massScaling:'solid3dFsiSphMassScaling',minTimeStep:'solid3dFsiSphMinDt'};
const SPH_VECTORS={initialVelocity:['solid3dFsiSphVx','solid3dFsiSphVy','solid3dFsiSphVz'],gravity:['solid3dFsiSphGx','solid3dFsiSphGy','solid3dFsiSphGz']};
const SPH_IDS=[...Object.values(SPH_FORM),...Object.values(SPH_VECTORS).flat()];

export function createFsiPanel(ctx){
  const $=id=>document.getElementById(id);
  let roles={},faces={},solidThFaces={},solidCards={},fluids=[],fluidId=null,embeddedFluid=null,run=null,frame=null,frameIndex=-1,request=null,playback=null,playbackToken=0,loadTicket=0;
  const cache=new ResultFrameCache();
  let recording=false;
  const isThermalMode=(eng=$('solid3dFsiEngineSelect')?.value)=>eng==='cht'||eng==='ftsi';

  // ------------------------------------------------------------ settings
  // Volumes keep the role the user chose; otherwise a volume with a material is a
  // structure and one without a material is fluid (decided when asked, not frozen).
  const roleOf=id=>roles[String(id)]||(ctx.volumeMaterial(String(id))?'solid':'fluid');
  const allRoles=()=>Object.fromEntries((ctx.getMesh()?.volumes||[]).map(v=>[String(v.id),roleOf(v.id)]));
  function resolveSolidThermalMaterials(){
    const out={},mesh=ctx.getMesh();
    const thermoMats=ctx.getThermoSettings?.()?.materials||{};
    const seen=new Set();
    for(const v of mesh?.volumes||[]){
      if(roleOf(v.id)!=='solid')continue;
      const matId=ctx.volumeMaterial(String(v.id));
      if(!matId||seen.has(matId))continue;
      seen.add(matId);
      if(thermoMats[matId]){out[matId]={...thermoMats[matId]};continue;}
      const linked=window.tensoraThermoMaterials?.linked?.(matId);
      if(linked&&window.ThermoLibrary)out[matId]=window.ThermoLibrary.toMaterialOverride(linked,{useTempTable:true});
    }
    return out;
  }
  // Base materials of the structural volumes.
  const structureMaterials=()=>[...new Set((ctx.getMesh()?.volumes||[]).filter(v=>roleOf(v.id)==='solid').map(v=>ctx.volumeMaterial(String(v.id))).filter(Boolean))]
    .map(id=>(typeof materialById==='function'&&materialById(id))||{id,name:id});
  function renderStructureCards(){
    window.FsiMaterials.render($('solid3dFsiStructureCards'),structureMaterials(),solidCards,{structure:$('solid3dFsiEngineSelect').value==='su2'?$('solid3dFsiStructure').value:'other',changed:renderStructureCards});
  }
  for(const name of ['tensora-study-materials-changed','femlanguagechange'])window.addEventListener(name,()=>{renderStructureCards();if(run)updateResultControls();});
  for(const id of ['solid3dFsiStructure','solid3dFsiEngineSelect'])$(id).addEventListener('change',renderStructureCards);
  function readSettings(){
    const settings={};
    const eng=$('solid3dFsiEngineSelect').value;
    if(eng==='sph'){
      settings.engine='sph';settings.threads=Number($('solid3dFsiThreads').value);
      for(const [key,id] of Object.entries(SPH_FORM))settings[key]=key==='massScaling'?$(id).value:Number($(id).value);
      for(const [key,ids] of Object.entries(SPH_VECTORS))settings[key]=ids.map(id=>Number($(id).value));
    }else{
      for(const [key,id] of Object.entries(FORM))settings[key]=TEXT_KEYS.has(key)?$(id).value:Number($(id).value);
      if(settings.analysis==='steady'){
        if($(FLOW_NUMERICS[0]).value!=='')settings.flowCfl=$(FLOW_NUMERICS[0]).valueAsNumber;
        if($(FLOW_NUMERICS[1]).value==='first')settings.flowFirstOrder=true;
      }
      if(isThermalMode(eng)){
        for(const [key,id] of Object.entries(CHT_FORM)){const el=$(id);if(el)settings[key]=TEXT_KEYS.has(key)?el.value:Number(el.value);}
        for(const [key,id] of Object.entries(CHT_CHECKS)){const el=$(id);if(el)settings[key]=Boolean(el.checked);}
        settings.solidThermalBoundaries={};
        for(const [id,b] of Object.entries(solidThFaces))settings.solidThermalBoundaries[`S${id}`]={...b};
        settings.solidThermalMaterials=resolveSolidThermalMaterials();
      }
    }
    settings.volumeRoles=allRoles();
    settings.solidCards=window.FsiMaterials.request(structureMaterials(),solidCards);
    settings.boundaries={};
    for(const [id,b] of Object.entries(faces))settings.boundaries[`S${id}`]={...b};
    return settings;
  }
  const FORM_IDS=[...Object.values(FORM),...Object.values(CHT_FORM),...Object.values(CHT_CHECKS),...SPH_IDS,...FLOW_NUMERICS];
  function snapshot(){
    return {
      form:Object.fromEntries(FORM_IDS.filter(id=>$(id)).map(id=>[id,$(id).type==='checkbox'?$(id).checked:$(id).value])),
      roles,faces,solidThFaces,solidCards,fluidId,...(embeddedFluid?{fluid:embeddedFluid}:{})
    };
  }
  function restore(data){
    if(!data||typeof data!=='object')return;
    $(FLOW_NUMERICS[0]).value='';
    $(FLOW_NUMERICS[1]).value='second';
    for(const [id,value] of Object.entries(data.form||{})){
      if(!FORM_IDS.includes(id)||!$(id))continue;
      if($(id).type==='checkbox')$(id).checked=Boolean(value);
      else if(typeof value==='string'||typeof value==='number')$(id).value=String(value);
    }
    roles=data.roles&&typeof data.roles==='object'?{...data.roles}:{};
    faces={};
    for(const [id,b] of Object.entries(data.faces||{}))if(b&&KIND_LABELS[b.kind])faces[String(id)]={...b};
    solidThFaces={};
    for(const [id,b] of Object.entries(data.solidThFaces||{}))if(b&&SOLID_TH_LABELS[b.kind])solidThFaces[String(id)]={...b};
    solidCards=window.FsiMaterials.normalizeChoices(data.solidCards);
    if(typeof data.fluidId==='string')fluidId=data.fluidId;
    embeddedFluid=data.fluid?window.FluidLibrary.entry(data.fluid):null;
    syncForm();renderLists();
  }
  function persist(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify({form:snapshot().form,fluidId}));}catch{/* storage unavailable */}}

  // ------------------------------------------------------------ view
  function syncForm(){
    const thermoOn=Boolean(window.tensoraMultiphysics?.moduleEnabled('thermo'));
    const engEl=$('solid3dFsiEngineSelect');
    if((engEl.value==='cht'||engEl.value==='ftsi')&&!thermoOn)engEl.value='su2';
    const eng=engEl.value;
    const sph=eng==='sph',oneway=eng==='oneway',cht=eng==='cht',ftsi=eng==='ftsi',thermal=cht||ftsi;
    const coupled=Boolean(window.tensoraMultiphysics?.isCouplingActive('fsi-thermo'));
    const mpBanner=$('solid3dFsiMpBanner');
    if(mpBanner){
      mpBanner.hidden=false;
      mpBanner.dataset.coupled=coupled?'true':'false';
      if($('solid3dFsiMpTitle'))$('solid3dFsiMpTitle').textContent=coupled?'三维流-热-固多物理场联动已开启':'可联动热力耦合（三维共轭传热）';
      const btn=$('solid3dFsiToggleThermal');
      if(btn){btn.textContent=coupled?'关闭三维流-热联动':'开启三维流-热联动';btn.classList.toggle('is-active',coupled);}
    }
    $('solid3dFsiSphBlock').hidden=!sph;$('solid3dFsiSu2Block').hidden=sph;
    const chtBlock=$('solid3dFsiChtBlock');if(chtBlock)chtBlock.hidden=!(thermal&&thermoOn);
    for(const id of ['solid3dFsiRefTempRow','solid3dFsiChtOrderRow','solid3dFsiChtFiniteRow']){const el=$(id);if(el)el.hidden=!ftsi;}
    const solidThKind=$('solid3dFsiSolidThKind')?.value||'temperature';
    if($('solid3dFsiSolidThValLabel'))$('solid3dFsiSolidThValLabel').textContent=solidThKind==='heatFlux'?'表面热流密度 (W/m²)':'固定温度 (°C)';
    $('solid3dFsiSphMinDtRow').hidden=$('solid3dFsiSphMassScaling').value!=='custom';
    if(oneway){$('solid3dFsiAnalysis').value='steady';$('solid3dFsiStructure').value='linear';}
    if(thermal)$('solid3dFsiStructure').value='linear';
    $('solid3dFsiAnalysis').disabled=oneway;$('solid3dFsiStructure').disabled=oneway||thermal;
    const transient=$('solid3dFsiAnalysis').value==='transient';
    for(const id of FLOW_NUMERICS)$(id).parentElement.hidden=transient;
    for(const id of ['solid3dFsiDtRow','solid3dFsiStepsRow','solid3dFsiFramesRow'])$(id).hidden=!transient;
    $('solid3dFsiOuterRow').hidden=oneway;$('solid3dFsiSolidRow').hidden=oneway;
    for(const id of ['solid3dFsiRelaxRow','solid3dFsiRelaxFactorRow'])$(id).hidden=oneway||thermal;
    const kind=$('solid3dFsiKind').value;
    $('solid3dFsiVelocityRow').hidden=!['inlet','farfield'].includes(kind);
    const inTempRow=$('solid3dFsiInletTempRow');
    if(inTempRow)inTempRow.hidden=!thermal||!['inlet','farfield','wall'].includes(kind);
    $('solid3dFsiPressureRow').hidden=kind!=='outlet';
    $('solid3dFsiDirectionRow').hidden=kind!=='farfield';
    const fluid=selectedFluid();
    $('solid3dFsiReferenceRow').hidden=fluid?.model!=='idealgas';
    $('solid3dRunFsi').textContent=sph?'运行 SPH 显式流固耦合':cht?'运行三维共轭传热':ftsi?'运行三维流-热-固三场':'运行三维流固耦合';
  }
  function availableFluids(){return window.FluidLibrary.forModel(fluids,embeddedFluid);}
  function selectedFluid(){const available=availableFluids();return available.find(f=>f.id===fluidId)||available[0]||null;}
  async function refreshFluids(){
    try{const response=await fetch('/api/fluids',{cache:'no-store'});if(!response.ok)throw Error();fluids=(await response.json()).fluids||[];}
    catch{fluids=[];}
    const select=$('solid3dFsiFluid'),fluid=selectedFluid();
    select.replaceChildren(...availableFluids().map(f=>new Option(f.name,f.id)));
    if(fluid)select.value=fluid.id;
    $('solid3dFsiFluidInfo').textContent=fluid?window.FluidLibrary.describe(fluid):'流体材料库为空，请先在“流体材料库”中添加流体。';
    syncForm();
  }
  function renderLists(){
    const mesh=ctx.getMesh();
    renderStructureCards();
    const host=$('solid3dFsiRoles');host.replaceChildren();
    if(!mesh){const p=document.createElement('p');p.textContent='请先在“计算”页生成四面体网格。';host.append(p);}
    else for(const volume of mesh.volumes){
      const id=String(volume.id);
      const label=document.createElement('label');
      const material=ctx.materialName(id);
      label.textContent=`体域 ${id}${material?` · ${material}`:''}`;
      const select=document.createElement('select');
      for(const [value,text] of Object.entries(ROLE_LABELS))select.add(new Option(text,value));
      select.value=roleOf(id);
      select.addEventListener('change',()=>{roles[id]=select.value;ctx.draw();});
      label.append(select);host.append(label);
    }
    if(mesh){
      const surfaces=new Set(mesh.surfaces.map(s=>String(s.id)));
      for(const id of Object.keys(faces))if(!surfaces.has(id))delete faces[id];
      for(const id of Object.keys(solidThFaces))if(!surfaces.has(id))delete solidThFaces[id];
      for(const id of Object.keys(roles))if(!mesh.volumes.some(v=>String(v.id)===id))delete roles[id];
    }
    const list=$('solid3dFsiBoundaryList');list.replaceChildren();
    const entries=Object.entries(faces);
    if(!entries.length){const item=document.createElement('li');item.textContent='尚未指定流体边界（未指定的流体外表面按无滑移壁面处理）。';list.append(item);}
    for(const [id,b] of entries){
      const item=document.createElement('li');
      item.textContent=`面 ${id} → ${KIND_LABELS[b.kind]}`+(b.kind==='outlet'?`，${b.pressure} Pa`:['inlet','farfield'].includes(b.kind)?`，${b.velocity} m/s`:'')
        +(b.kind==='farfield'?`，方向 (${b.direction.map(v=>Number(v.toFixed(3))).join(', ')})`:'')
        +(b.temperature!=null?`，T = ${b.temperature} °C`:'');
      list.append(item);
    }
    const thList=$('solid3dFsiSolidThList');
    if(thList){
      thList.replaceChildren();
      const thEntries=Object.entries(solidThFaces);
      if(!thEntries.length){
        const item=document.createElement('li');item.textContent='尚未指定固体外表面热边界（默认绝热）。';thList.append(item);
      }
      for(const [id,b] of thEntries){
        const item=document.createElement('li');
        item.textContent=`面 ${id} → 固体${SOLID_TH_LABELS[b.kind]}（${b.kind==='heatFlux'?`${b.heatFlux} W/m²`:`${b.temperature} °C`}）`;
        thList.append(item);
      }
    }
  }
  async function refreshStatus(){
    try{
      const state=await (await fetch('/api/fsi-status',{cache:'no-store'})).json();
      $('solid3dFsiEngine').textContent=`SU2 8.6 多区流固 / 共轭传热${state.su2?'':'（未找到运行时）'} · MFEM${state.mfem?'':'（缺失）'} · CalculiX${state.calculix===false?'（缺失）':''}`;
    }catch{/* keep the static description */}
  }
  function faceColor(surfaceId){
    const b=faces[String(surfaceId)];if(b)return KIND_COLORS[b.kind];
    const sb=isThermalMode()?solidThFaces[String(surfaceId)]:null;
    return sb?SOLID_TH_COLORS[sb.kind]:null;
  }
  function volumeTint(volumeId){const role=roleOf(volumeId);return role==='fluid'?0x8fc9e3:role==='void'?0xcfd8dc:null;}
  function show(){refreshStatus();refreshFluids();renderLists();syncForm();updateResultControls();}

  // ------------------------------------------------------------ run
  async function runFsi(button){
    if(request)return;
    const solid=ctx.solidPayload();
    const fluid=selectedFluid();
    if(!fluid)throw Error('请先在流体材料库中添加并选择流体。');
    const settings=readSettings();
    if(!Object.values(allRoles()).includes('fluid'))throw Error('请至少把一个体域设为“流体”。');
    if(!Object.values(allRoles()).includes('solid'))throw Error('请至少把一个体域设为“结构”。');
    persist();
    const controller=new AbortController(),progress=$('solid3dFsiProgress'),text=$('solid3dFsiProgressText');
    request=controller;button.disabled=true;$('solid3dCancelFsi').disabled=false;
    progress.value=0;progress.hidden=false;text.textContent='';
    const phases={preparing:'准备模型',su2:'SU2 求解',mfem:'MFEM 结构求解',calculix:'CalculiX 热力结构求解',starter:'OpenCourant Starter 检查模型',engine:'OpenCourant Engine 显式求解',processing:'读取结果',complete:'完成'};
    const sph=settings.engine==='sph';
    ctx.status(settings.engine==='cht'?'正在提交三维共轭传热计算…':settings.engine==='ftsi'?'正在提交三维流-热-固三场耦合计算…':'正在提交三维流固耦合计算…');
    try{
      const response=await window.fetchSpecialtyRun(controller,'./api/fsi-runs',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/x-ndjson'},
        body:JSON.stringify({solid,settings,fluid})});
      if(!response.ok&&!response.headers.get('content-type')?.includes('ndjson')){const body=await response.json().catch(()=>({}));throw Error(body.error||'三维流固耦合计算失败');}
      const reader=response.body.getReader(),decoder=new TextDecoder();
      let buffer='',result=null;
      for(;;){
        const {value,done}=await reader.read();
        if(done)break;
        buffer+=decoder.decode(value,{stream:true});
        const lines=buffer.split('\n');buffer=lines.pop();
        for(const line of lines){
          if(!line.trim())continue;
          const message=JSON.parse(line);
          if(message.type==='progress'){
            const weight={preparing:0,su2:.03,mfem:.85,calculix:.76,starter:.02,engine:.05,processing:.92,partial:1,complete:1}[message.phase]??0;
            const span={su2:settings.engine==='oneway'?.82:settings.engine==='ftsi'?.73:.89,mfem:.05,calculix:.16,engine:.85,processing:.08}[message.phase]||0;
            progress.value=Math.min(1,weight+span*(message.fraction||0));
            const parts=[phases[message.phase]||message.phase];
            if(sph&&message.time!=null)parts.push(`t = ${message.time.toPrecision(4)} s / ${settings.endTime} s`);
            if(sph&&message.dt)parts.push(`Δt = ${message.dt.toExponential(2)} s`);
            if(message.timeIter!=null&&settings.analysis==='transient')parts.push(`时间步 ${message.timeIter+1} / ${settings.steps}`);
            if(message.outer!=null&&(settings.engine==='su2'||isThermalMode(settings.engine)))parts.push(`耦合迭代 ${message.outer+1}`);
            if(message.inner!=null)parts.push(`流场迭代 ${message.inner+1}`);
            parts.push(`已用 ${(message.elapsedMs/1000).toFixed(1)} s`);
            text.textContent=parts.join(' · ');
          }else if(message.type==='error')throw Error(message.error);
          else if(message.type==='result')result=message.result;
        }
      }
      if(!result)throw Error('三维流固耦合计算没有返回结果。');
      await setRun(result);
      ctx.status(result.termination?.message||(result.engine==='sph'?'SPH 显式流固耦合计算完成。'
        :result.engine==='cht'?'三维共轭传热计算完成。':result.engine==='ftsi'?'三维流-热-固三场耦合计算完成。'
        :result.engine==='oneway'?'三维单向流固耦合计算完成。':result.meta?.converged===false?'三维流固耦合达到迭代上限（未达到收敛判据）。':'三维流固耦合计算完成。'));
      ctx.setPage('fsi-results');
    }catch(error){
      if(controller.signal.aborted||error.message==='计算已取消。')ctx.status('三维流固耦合计算已取消。');else throw error;
    }finally{request=null;button.disabled=false;$('solid3dCancelFsi').disabled=true;progress.hidden=true;}
  }

  // ------------------------------------------------------------ results
  async function setRun(summary){
    stopPlayback();cache.clear();run=summary;frame=null;frameIndex=-1;
    $('solid3dFsiScale').value='1';
    const slider=$('solid3dFsiFrame');slider.max=String(summary.frames.length-1);slider.value=slider.max;
    updateResultControls();
    await showFrame(summary.frames.length-1);
  }
  async function loadFrame(index,summary=run){
    if(summary===run){
      const meshFloats=summary.nodeCount*(summary.fields.length+3);
      const particleFloats=(summary.particleCount||0)*((summary.particleFields?.length||0)+3);
      return cache.load(index,4*(meshFloats+particleFloats),()=>readFrame(index,summary));
    }
    return readFrame(index,summary);
  }
  async function readFrame(index,summary){
    const response=await fetch(`./api/fsi-runs/${summary.runId}/frames/${index}`,{cache:'no-store'});
    if(!response.ok)throw Error('流固耦合结果帧已清理，请重新计算。');
    const all=new Float32Array(await response.arrayBuffer()),n=summary.nodeCount;
    const expected=summary.fields.length*n+(summary.engine==='sph'?summary.particleFields.length*summary.particleCount:0);
    if(all.length!==expected)throw Error('流固耦合结果帧数据不完整。');
    const nodeFields={},flowGeometry={};
    summary.fields.forEach((key,k)=>{
      const target=key.startsWith('flowU')?flowGeometry:nodeFields;
      target[key]=all.subarray(k*n,(k+1)*n);
    });
    // SPH runs append one block per particle field after the mesh fields.
    let particles=null;
    if(summary.engine==='sph'){
      const P=summary.particleCount,base=summary.fields.length*n,values={};
      summary.particleFields.forEach((key,k)=>{values[key]=all.subarray(base+k*P,base+(k+1)*P);});
      const positions=new Float32Array(P*3);
      for(let i=0;i<P;i++){positions[i*3]=values.px[i];positions[i*3+1]=values.py[i];positions[i*3+2]=values.pz[i];}
      particles={count:P,positions,values};
    }
    const displacementVector=new Float32Array(n*3);
    for(let i=0;i<n;i++)for(let d=0;d<3;d++){const v=nodeFields[['ux','uy','uz'][d]]?.[i];displacementVector[i*3+d]=Number.isFinite(v)?v:0;}
    const stats=summary.frames[index].stats;
    const data={index,nodeFields,flowGeometry,displacementVector,particles,maxVelocity:stats.vmag?.[1]||0,maxDisplacement:stats.umag?.[1]||0,maxVonMises:stats.vm?.[1]||0,time:summary.frames[index].time};
    return data;
  }
  async function showFrame(index){
    const ticket=++loadTicket;
    const data=await loadFrame(index);
    if(ticket!==loadTicket)return;
    frame=data;frameIndex=index;$('solid3dFsiFrame').value=String(index);
    const f=run.frames[index],th=f.thermal||run.thermal;
    $('solid3dFsiSummary').textContent=[run.frames.length>1?`帧 ${index+1} / ${run.frames.length}`:'',f.time!=null?`t = ${f.time.toPrecision(5)} s`:'',
      th&&Number.isFinite(th.solidTmax)?`固体峰值温度 ${th.solidTmax.toFixed(1)} °C`:'',
      th&&Number.isFinite(th.interfaceHeatRate)?`界面散热 ${th.interfaceHeatRate.toPrecision(4)} W`:'',
      th&&Number.isFinite(th.meanHtc)?`平均 h ${th.meanHtc.toPrecision(4)} W/(m²·K)`:'',
      f.stats.umag?.[1]>0?`最大位移 ${f.stats.umag[1].toExponential(3)} m`:'',f.stats.vm?`最大 von Mises ${f.stats.vm[1].toExponential(3)} Pa`:'',
      f.stats.vmag?`最大流速 ${f.stats.vmag[1].toExponential(3)} m/s`:'',f.stats.pressure?`压力 ${f.stats.pressure[0].toExponential(3)} 至 ${f.stats.pressure[1].toExponential(3)} Pa`:''].filter(Boolean).join(' · ');
    ctx.draw();
    updateFrameActions();
  }
  function stopPlayback(){playbackToken++;if(playback!==null)loadTicket++;clearTimeout(playback);playback=null;$('solid3dPlayFsi').textContent='播放 / 暂停';}
  function play(){
    if(playback!==null){stopPlayback();return;}
    const token=++playbackToken,slider=$('solid3dFsiFrame');
    let next=slider.value===slider.max?0:Number(slider.value);
    $('solid3dPlayFsi').textContent='暂停';
    const step=async()=>{
      if(token!==playbackToken)return;
      try{await showFrame(next);}catch(error){
        if(token===playbackToken){ctx.status(error.message);stopPlayback();}
        return;
      }
      if(token!==playbackToken)return;
      if(next===Number(slider.max)&&!$('solid3dFsiLoop').checked){stopPlayback();return;}
      next=(next+1)%(Number(slider.max)+1);
      playback=setTimeout(step,Math.max(40,200/Number($('solid3dFsiSpeed').value)));
    };
    playback=setTimeout(step,0);
  }
  function updateResultControls(){
    const available=Boolean(run);
    updateFrameActions();
    $('solid3dExportFsi').disabled=!available;
    $('solid3dFsiExportVtk').disabled=!available;
    if(!available)$('solid3dFsiSummary').textContent='请在三维流固耦合设置页运行计算。';
    const m=run?.meta,s=run?.settings;
    if(run?.engine==='sph'){
      $('solid3dFsiRunInfo').textContent=[
        `${run.solver} · ${s.endTime} s · ${run.frames.length} 帧`,
        `流体：${m.fluid.name} · ${m.particles.toLocaleString()} 个 SPH 粒子 · 粒子间距 ${m.spacing.toExponential(3)} m · 流体质量 ${m.fluidMass.toPrecision(4)} kg`,
        `数值声速 ${m.soundSpeed.toPrecision(4)} m/s（真实声速 ${m.physicalSoundSpeed.toPrecision(4)} m/s）· 特征流速 ${m.characteristicSpeed.toPrecision(3)} m/s`,
        `结构四面体 ${m.structureTets.toLocaleString()} · 约束节点 ${m.restrainedNodes.toLocaleString()} · 接触面段 ${m.structureSegments.toLocaleString()} · 刚性壁三角面 ${m.wallTriangles.toLocaleString()}`,
        `时间步估计：流体粒子 ${m.particleTimeStep.toExponential(2)} s · 结构 ${m.structureTimeStep.toExponential(2)} s`,
        m.minTimeStep>0?`质量缩放：最小时间步 ${m.minTimeStep.toExponential(2)} s，增加质量 ${(m.engine?.addedMass??0).toExponential(3)} kg（结构质量 ${m.structureMass.toExponential(3)} kg），重力只作用于流体`:'未使用质量缩放',
        m.inertiaFactor>1.1?`注意：质量缩放使最细结构单元的惯性放大约 ${m.inertiaFactor.toPrecision(3)} 倍，结构动力响应失真，结果只适合准静态评估。可加粗结构网格、选用更软的结构材料或关闭质量缩放（计算更慢）。`:'',
        m.engine?`OpenCourant ${m.engine.cycles.toLocaleString()} 个循环 · 能量误差 ${m.engine.energyError}`:'',
        ...window.FsiMaterials.strengthLines(run),
        `材料：${m.materials.map(x=>`${x.name}（E ${(x.E/1e9).toPrecision(4)} GPa，ν ${x.nu}，ρ ${x.density} kg/m³）`).join('；')}`,
        run.completed?'':run.termination?.message||'',
        `计算用时 ${(run.elapsedMs/1000).toFixed(1)} s · 任务 ${run.runId}`].filter(Boolean).join('\n');
      return;
    }
    const th=run?.thermal;
    $('solid3dFsiRunInfo').textContent=m?[
      `${run.solver} · ${s.analysis==='transient'?`瞬态（Δt = ${s.timeStep} s，${s.steps} 步）`:'稳态'}`,
      th?`流体：${m.fluid.name}（cp=${m.fluid.specificHeat??'—'} J/(kg·K)，k=${m.fluid.thermalConductivity??'—'} W/(m·K)，Pr=${m.fluid.prandtl?m.fluid.prandtl.toFixed(2):'—'}）`
        :`流体：${m.fluid.name}（${m.compressible?'可压缩理想气体':'不可压缩'}）· 结构：${s.structure==='neohookean'?'Neo-Hookean 大变形':'线弹性小变形'}`,
      `流体四面体 ${m.fluidCells.toLocaleString()} · 结构四面体 ${m.solidCells.toLocaleString()} · 流固界面 ${m.interfaceFaces.toLocaleString()} 个三角面`,
      th?`散热汇总：固体 ${th.solidTmin?.toFixed?.(1)??'—'}–${th.solidTmax?.toFixed?.(1)??'—'} °C · 界面散热 ${Number.isFinite(th.interfaceHeatRate)?th.interfaceHeatRate.toPrecision(4):'—'} W · 平均 h = ${Number.isFinite(th.meanHtc)?th.meanHtc.toPrecision(4):'—'} W/(m²·K) · Nu = ${Number.isFinite(th.meanNusselt)?th.meanNusselt.toPrecision(4):'—'}`:'',
      ...window.FsiMaterials.strengthLines(run),
      run.termination?.message,
      run.mfem?`MFEM PCG ${run.mfem.iterations} 次迭代 · 界面载荷合力 (${run.mfem.resultant.map(v=>v.toExponential(3)).join(', ')}) N`:(!run.termination&&s.analysis==='steady'?(m.converged?'界面残差达到收敛判据。':'达到耦合迭代上限，未达到收敛判据。'):''),
      `计算用时 ${(run.elapsedMs/1000).toFixed(1)} s · 任务 ${run.runId}`
    ].filter(Boolean).join('\n'):'';
  }
  function updateFrameActions(){
    const multiple=run?.frames.length>1,slider=$('solid3dFsiFrame');
    for(const id of ['solid3dFsiFrameRow','solid3dFsiFrameActions','solid3dFsiSpeedRow','solid3dFsiVideoRow'])$(id).hidden=!multiple;
    slider.disabled=$('solid3dPlayFsi').disabled=!multiple||recording;
    $('solid3dFsiPrevious').disabled=slider.disabled||slider.value==='0';
    $('solid3dFsiNext').disabled=slider.disabled||slider.value===slider.max;
    $('solid3dFsiExportVideo').disabled=slider.disabled||!FsiVideo.supported(ctx.canvas);
  }
  async function exportVideo(){
    if(recording)return;
    const expected=run,slider=$('solid3dFsiFrame'),restore=Number(slider.value);
    stopPlayback();recording=true;updateFrameActions();
    let saved=false;
    try{
      saved=await FsiVideo.save({canvas:ctx.canvas,frameCount:run.frames.length,fps:Number($('solid3dFsiVideoFps').value),
        caption:index=>`${$('solid3dDisplay').selectedOptions[0]?.textContent||''} · t = ${ResultProbe.formatValue(expected.frames[index].time)} s`,
        async renderFrame(index,capture){
          if(run!==expected)throw Error('结果已切换，视频导出中止。');
          slider.value=String(index);
          await showFrame(index);
          await ctx.captureFsiVideoFrame(capture);
        },
        progress:(index,count)=>ctx.status(`正在导出视频 ${index} / ${count}`)
      });
    }finally{
      recording=false;
      if(run===expected){slider.value=String(restore);await showFrame(restore);}
      updateFrameActions();
    }
    if(saved)ctx.status('已导出 WebM 视频。');
  }
  async function exportRun(){
    if(!run)throw Error('暂无三维流固耦合结果。');
    const handle=await window.chooseExportFile(window.uiText('TENSORA-三维流固耦合结果.json'),'application/json','.json');
    if(!handle)return;
    await window.writeExportFile(handle,async writer=>{
      await writer.write(`{"summary":${JSON.stringify(run)},"frames":[`);
      for(let i=0;i<run.frames.length;i++){
        const data=await loadFrame(i);
        const fields=Object.fromEntries(Object.entries({...data.nodeFields,...data.flowGeometry}).map(([k,v])=>[k,Array.from(v,x=>Number.isFinite(x)?x:null)]));
        const particles=data.particles?Object.fromEntries(Object.entries(data.particles.values).map(([k,v])=>[k,Array.from(v,x=>Number.isFinite(x)?x:null)])):undefined;
        await writer.write((i?',':'')+JSON.stringify({time:data.time,fields,particles}));
      }
      await writer.write(']}');
    });
    ctx.status('三维流固耦合结果已导出。');
  }

  // ------------------------------------------------------------ events
  const guard=fn=>async event=>{try{await fn(event);}catch(error){ctx.status(error.message);}};
  for(const id of [...Object.values(FORM),...Object.values(CHT_FORM),...Object.values(CHT_CHECKS),...FLOW_NUMERICS])$(id)?.addEventListener('change',()=>{syncForm();persist();ctx.draw();});
  for(const id of SPH_IDS)$(id).addEventListener('change',()=>{syncForm();persist();});
  $('solid3dFsiKind').addEventListener('change',syncForm);
  $('solid3dFsiSolidThKind')?.addEventListener('change',syncForm);
  $('solid3dFsiFluid').addEventListener('change',event=>{fluidId=event.target.value;refreshFluids();persist();});
  $('solid3dFsiAssign').addEventListener('click',guard(()=>{
    const face=ctx.selectedFace();if(face==null)throw Error('请先在视窗中点选流体外表面。');
    const kind=$('solid3dFsiKind').value,entry={kind};
    if(kind==='inlet'||kind==='farfield'){entry.velocity=Number($('solid3dFsiVelocity').value);if(!(entry.velocity>=0))throw Error('流速输入无效。');}
    if(kind==='outlet'){entry.pressure=Number($('solid3dFsiPressure').value);if(!Number.isFinite(entry.pressure))throw Error('出口压力输入无效。');}
    if(kind==='farfield'){
      entry.direction=['X','Y','Z'].map(a=>Number($('solid3dFsiDir'+a).value));
      if(!entry.direction.every(Number.isFinite)||!(Math.hypot(...entry.direction)>0))throw Error('来流方向不能为零向量。');
    }
    if(isThermalMode()&&['inlet','farfield','wall'].includes(kind)){
      const rawT=$('solid3dFsiInletTemp')?.value?.trim()??'';
      if(rawT!==''&&Number.isFinite(Number(rawT))){
        entry.temperature=Number(rawT);
        if(kind==='wall')entry.thermalKind='temperature';
      }
    }
    faces[String(face)]=entry;renderLists();ctx.draw();
  }));
  $('solid3dFsiAssignSolidTh')?.addEventListener('click',guard(()=>{
    const face=ctx.selectedFace();if(face==null)throw Error('请先在视窗中点选固体外表面。');
    const kind=$('solid3dFsiSolidThKind').value;
    const val=Number($('solid3dFsiSolidThVal').value);
    if(!Number.isFinite(val))throw Error('固体热边界数值无效。');
    solidThFaces[String(face)]=kind==='heatFlux'?{kind:'heatFlux',heatFlux:val}:{kind:'temperature',temperature:val};
    renderLists();ctx.draw();
  }));
  $('solid3dFsiClearSolidTh')?.addEventListener('click',()=>{const face=ctx.selectedFace();if(face!=null){delete solidThFaces[String(face)];renderLists();ctx.draw();}});
  $('solid3dFsiClearFace').addEventListener('click',()=>{const face=ctx.selectedFace();if(face!=null){delete faces[String(face)];renderLists();ctx.draw();}});
  $('solid3dFsiClearAll').addEventListener('click',()=>{faces={};solidThFaces={};renderLists();ctx.draw();});
  $('solid3dFsiToggleThermal')?.addEventListener('click',()=>{
    if(window.tensoraMultiphysics?.isCouplingActive('fsi-thermo'))window.tensoraMultiphysics.deactivateScenario('fsi-thermo',{keepPrimary:'fsi'});
    else window.tensoraMultiphysics?.activateScenario('fsi-thermo',{navigate:false});
    syncForm();
  });
  $('solid3dFsiEngineSelect')?.addEventListener('change',()=>{
    const v=$('solid3dFsiEngineSelect').value;
    if((v==='cht'||v==='ftsi')&&!window.tensoraMultiphysics?.moduleEnabled('thermo'))window.tensoraMultiphysics?.setModuleEnabled('thermo',true);
  });
  window.addEventListener('tensora-multiphysics-changed',()=>{syncForm();});
  $('solid3dRunFsi').addEventListener('click',guard(event=>runFsi(event.target)));
  $('solid3dCancelFsi').addEventListener('click',e=>window.cancelSpecialtyRun(request,e.currentTarget,ctx.status));
  $('solid3dFsiFrame').addEventListener('input',guard(()=>{stopPlayback();return showFrame(Number($('solid3dFsiFrame').value));}));
  $('solid3dPlayFsi').addEventListener('click',play);
  for(const [name,step] of [['Previous',-1],['Next',1]])$('solid3dFsi'+name).addEventListener('click',guard(()=>{
    stopPlayback();const slider=$('solid3dFsiFrame');slider.stepUp(step);return showFrame(Number(slider.value));
  }));
  $('solid3dFsiExportVideo').addEventListener('click',guard(exportVideo));
  $('solid3dExportFsi').addEventListener('click',guard(exportRun));
  $('solid3dFsiExportVtk').addEventListener('click',guard(async()=>{
    const {nodes,tets,tetVolumes}=ctx.getMesh(),summary=run,roles=summary.settings.volumeRoles;
    if(await FsiExport.saveSeries({run:summary,nodes,cells:tets,role:i=>roles[String(tetVolumes[i])],loadFrame:i=>loadFrame(i,summary)})){
      ctx.status('已导出。解压后在 ParaView 中打开 fsi.pvd。');
    }
  }));
  window.addEventListener('tensora-fsi-fluids-changed',()=>{if(!$('solid3dPage').hidden)refreshFluids();});
  window.addEventListener('tensora-fsi-fluid-selected',event=>{fluidId=event.detail?.id||fluidId;refreshFluids();persist();});
  try{const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'null');if(saved)restore(saved);}catch{/* ignore */}
  syncForm();

  return {
    show,faceColor,volumeTint,snapshot,restore,stopPlayback,
    // Inputs for the pre-run check panel.
    context(){
      let settings=null;try{settings=readSettings();}catch{/* incomplete field */}
      return {settings,fluid:selectedFluid(),roles:allRoles(),faces:{...faces}};
    },
    frame:()=>frame,hasRun:()=>Boolean(run),run:()=>run,loadFrame,
    goToFrame(index){
      if(recording)return;
      stopPlayback();$('solid3dFsiFrame').value=String(index);
      showFrame(index).catch(error=>ctx.status(error.message));
    },
    fields:()=>run?(run.engine==='sph'?[...run.fields,'pressure','density']:run.fields):[],
    particles:()=>frame?.particles||null,
    // SPH runs: fluid and cavity volumes are represented by the particles, not by their initial surfaces.
    sphHiddenVolumes:()=>run?.engine==='sph'?new Set(Object.entries(run.settings.volumeRoles||{}).filter(([,r])=>r!=='solid').map(([v])=>v)):null,
    meshChanged(){
      request?.abort();stopPlayback();++loadTicket;run=null;frame=null;cache.clear();roles={};
      const slider=$('solid3dFsiFrame');slider.max=slider.value='0';
      renderLists();updateResultControls();
    },
    abort(){request?.abort();stopPlayback();}
  };
}
