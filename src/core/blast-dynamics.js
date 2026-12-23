// Transient orchestration; the native solver owns all dynamics and damage history.
let blastHistory = null;
let blastPlayback = null;
let blastLoadTicket = 0;
let blastRunController = null;
let blastBoundaryControlKey = "";

function updateBlastProgress(progress={}) {
  const bar=document.getElementById("blastProgress"),label=document.getElementById("blastProgressText");
  if(!bar || !label)return;
  bar.hidden=false;label.hidden=false;
  const fraction=Math.max(0,Math.min(1,progress.fraction || 0));
  if(fraction>0 || progress.phase==="complete")bar.value=fraction;else bar.removeAttribute("value");
  const time=seconds=>seconds<60 ? `${Math.ceil(seconds)} 秒` : `${Math.floor(seconds/60)} 分 ${Math.ceil(seconds%60)} 秒`;
  const phase=({preparing:"正在准备模型与初始平衡",prestress:"正在用 MFEM 求初始平衡",starter:"正在检查 OpenCourant 输入",solving:"正在求解",saving:"正在保存结果",partial:"计算提前停止，已保留部分结果",complete:"计算完成"})[progress.phase] || "正在准备网格";
  label.textContent=`${phase} · ${(fraction*100).toFixed(1)}%`+
    (progress.totalSteps ? ` · ${progress.completedSteps ?? progress.totalSteps} / ${progress.totalSteps} 步` : "")+
    (progress.elapsedSeconds!==undefined ? ` · 已用 ${time(progress.elapsedSeconds)}` : "")+
    (Number.isFinite(progress.remainingSeconds) ? ` · 预计剩余 ${time(progress.remainingSeconds)}` : fraction<1 ? " · 正在估算剩余时间…" : "");
}

async function readBlastRunResponse(response) {
  if(!response.ok || !response.headers.get("content-type")?.includes("application/x-ndjson"))return response.json();
  const reader=response.body.getReader(),decoder=new TextDecoder();let pending="",history;
  const consume=line=>{
    if(!line.trim())return;
    const message=JSON.parse(line);
    if(message.type==="error")throw new Error(message.error);
    if(message.type==="progress")updateBlastProgress(message);
    if(message.type==="result")history=message.history;
  };
  try {
    while(true){
      const {value,done}=await reader.read();pending+=decoder.decode(value,{stream:!done});
      let end;while((end=pending.indexOf("\n"))>=0){consume(pending.slice(0,end));pending=pending.slice(end+1);}
      if(done)break;
    }
    consume(pending);
    if(!history)throw new Error("爆破进度连接中断，请重新计算。");
    return history;
  } finally {reader.releaseLock();}
}
const BLAST_FIELDS = {x:["blastX",1],y:["blastY",1],radius:["blastCavityRadius",1],chargeRadius:["blastRadius",1],pressure:["blastPressure",1e6],
  pulse:["blastPulse",.001],duration:["blastDuration",.001],
  damping:["blastDamping",1],frames:["blastFrames",1],
  confineX:["blastConfineX",1e6],confineY:["blastConfineY",1e6],timeLimitSeconds:["blastTimeLimit",1],
  boundary:["blastBoundary",1],loadMode:["blastLoadMode",1],
  sourceMode:["blastSourceMode",1],productEOS:["blastProductEOS",1],productDensity:["blastProductDensity",1],
  detonationVelocity:["blastDetonationVelocity",1],productEnergy:["blastProductEnergy",1e6],productGamma:["blastProductGamma",1],
  jwlA:["blastJwlA",1e9],jwlB:["blastJwlB",1e9],jwlR1:["blastJwlR1",1],jwlR2:["blastJwlR2",1],jwlOmega:["blastJwlOmega",1],
  airDensity:["blastAirDensity",1],airPressure:["blastAirPressure",1e6],airGamma:["blastAirGamma",1],
  rockModel:['blastRockModel',1],
  deleteDistorted:['blastDeleteDistorted',1],minVolumeRatio:['blastMinVolumeRatio',1],maxVolumeRatio:['blastMaxVolumeRatio',1],deleteMinTimeStep:['blastDeleteMinDt',1e-6],
  delay:['blastDelay',1e-3]};
// Extra boreholes being edited (display units: m, ms, MPa); scene.blastSettings.extraCharges keeps SI values.
let blastChargeDrafts=[];
const BLAST_DELETION_KEYS=new Set(['minVolumeRatio','maxVolumeRatio','deleteMinTimeStep']);
const BLAST_GAS_KEYS=new Set(["detonationVelocity","productEOS","productDensity","productEnergy","productGamma","jwlA","jwlB","jwlR1","jwlR2","jwlOmega","airDensity","airPressure","airGamma"]);

// Plane strain and the ideal-gas gap gas are fixed by the OpenCourant 2D chain and have no control.
function readBlastControlValues() {
  const settings={planeMode:1,airEOS:0};
  const gasMode=Number(document.getElementById("blastSourceMode").value)===1;
  const jwl=Number(document.getElementById("blastProductEOS").value)===1;
  const deletionOff=Number(document.getElementById("blastDeleteDistorted").value)!==1;
  for(const [key,[id,scale]] of Object.entries(BLAST_FIELDS)) {
    const inactive=(BLAST_GAS_KEYS.has(key) && !gasMode) || (gasMode && ["pressure","pulse"].includes(key)) ||
      (!jwl && (key.startsWith("jwl") || key==="detonationVelocity")) || (jwl && key==="productGamma") ||
      (deletionOff && BLAST_DELETION_KEYS.has(key));
    const value=document.getElementById(id).value;
    settings[key]=value.trim()==="" ? (key==="radius" ? scene.blastSettings?.radius ?? BlastSettings.defaults.radius : NaN) : Number(value)*scale;
    // Keep valid inactive values for scene save and switching models.
    if(inactive && !Number.isFinite(settings[key]))settings[key]=BlastSettings.defaults[key];
  }
  // All boreholes detonate together in gas mode.
  if(gasMode)settings.delay=0;
  settings.extraCharges=blastChargeDrafts.map(draft=>blastChargeFromDraft(draft,gasMode));
  return settings;
}
function blastChargeFromDraft(draft,gasMode){
  const number=value=>String(value??"").trim()==="" ? NaN : Number(value);
  const charge={x:number(draft.x),y:number(draft.y),chargeRadius:number(draft.chargeRadius),delay:gasMode ? 0 : number(draft.delay)*1e-3};
  if(Number.isFinite(draft.radius))charge.radius=draft.radius;
  if(!gasMode){charge.pressure=number(draft.pressure)*1e6;charge.pulse=number(draft.pulse)*1e-3;}
  else if(draft.explosiveId){
    const record=typeof explosiveLibraryPayload!=="undefined" ? explosiveLibraryPayload.explosives.find(e=>e.id===draft.explosiveId) : null;
    if(record){charge.explosive={...record.settings};charge.explosiveName=record.name;charge.explosiveId=record.id;}
  }
  return charge;
}
function blastChargeDraft(charge={},settings=scene.blastSettings||{}){
  const fmt=value=>Number.isFinite(value) ? String(Number(value.toPrecision(10))) : "";
  return {x:fmt(charge.x),y:fmt(charge.y),chargeRadius:fmt(charge.chargeRadius),radius:Number.isFinite(charge.radius)?charge.radius:undefined,
    delay:fmt((charge.delay??0)*1e3),pressure:fmt((charge.pressure??settings.pressure??BlastSettings.defaults.pressure)/1e6),
    pulse:fmt((charge.pulse??settings.pulse??BlastSettings.defaults.pulse)*1e3),explosiveId:charge.explosiveId||""};
}
// One editable row per extra borehole.
function renderBlastExtraCharges() {
  const host=document.getElementById("blastExtraCharges");if(!host)return;
  host.replaceChildren();
  const gasMode=Number(document.getElementById("blastSourceMode").value)===1;
  const changed=()=>{try{scene.blastSettings=readBlastControls();}catch{/* the compatibility panel reports the error */}
    if(typeof syncBlastCompatibility==="function")syncBlastCompatibility();render();};
  if(!blastChargeDrafts.length){const p=document.createElement("p");p.className="blast-note";p.textContent="当前只有炮孔 1（单孔起爆）。";host.append(p);}
  blastChargeDrafts.forEach((draft,index)=>{
    const card=document.createElement("div");card.className="blast-extra-charge";
    const head=document.createElement("div");head.className="blast-extra-charge-head";
    const title=document.createElement("strong");title.textContent=`炮孔 ${index+2}`+(Number.isFinite(draft.radius)?`（孔径 r = ${blastCavityNumber(draft.radius)} m）`:"");
    const remove=document.createElement("button");remove.type="button";remove.textContent="删除";
    remove.addEventListener("click",()=>{blastChargeDrafts.splice(index,1);renderBlastExtraCharges();changed();});
    head.append(title,remove);
    const grid=document.createElement("div");grid.className="blast-form-grid";
    const field=(label,key)=>{
      const wrap=document.createElement("label");wrap.className="number-field";
      const span=document.createElement("span");span.textContent=label;
      const input=document.createElement("input");input.type="number";input.step="any";input.value=draft[key];
      input.addEventListener("change",()=>{draft[key]=input.value;if(key==="x"||key==="y")draft.radius=undefined;changed();});
      wrap.append(span,input);return wrap;
    };
    grid.append(field("中心 X (m)","x"),field("中心 Y (m)","y"),field("装药半径 (m)","chargeRadius"));
    if(gasMode){
      const wrap=document.createElement("label");wrap.className="blast-select-field";
      const span=document.createElement("span");span.textContent="炸药";
      const select=document.createElement("select");
      const same=document.createElement("option");same.value="";same.textContent="与炮孔 1 相同";select.append(same);
      for(const record of (typeof explosiveLibraryPayload!=="undefined" ? explosiveLibraryPayload.explosives : [])){
        const option=document.createElement("option");option.value=record.id;option.textContent=record.name;select.append(option);
      }
      select.value=draft.explosiveId||"";
      select.addEventListener("change",()=>{draft.explosiveId=select.value;changed();});
      wrap.append(span,select);grid.append(wrap);
    }else grid.append(field("峰值压力 (MPa)","pressure"),field("脉冲时长 (ms)","pulse"),field("起爆延时 (ms)","delay"));
    card.append(head,grid);host.append(card);
  });
}
function addBlastCharge() {
  const settings=scene.blastSettings||BlastSettings.defaults;
  blastChargeDrafts.push(blastChargeDraft({x:(settings.x||0)+4*(settings.radius||.1),y:settings.y||0,chargeRadius:settings.chargeRadius||.1},settings));
  renderBlastExtraCharges();
}
// Every circular hole of the current mesh other than borehole 1 becomes a charged borehole
// (coupled charge: charge radius = hole radius, no delay).
function detectBlastCharges() {
  const status=document.getElementById("blastChargesStatus");
  try{
    if(!blastMeshCanBeReused())throw new Error(blastCavityText("请先在基础计算页生成或更新有效网格；均匀网格和自适应网格均可使用。"));
    const model=calculationInputPayloadToDirectModel(buildCalculationInputExport({adaptive:false}));
    const primary=readBlastControlValues();
    const cavities=BlastCavity.analyze(model).cavities.filter(c=>Math.hypot(c.x-primary.x,c.y-primary.y)>Math.max(c.radius*.03,1e-10));
    if(!cavities.length)throw new Error("网格中除炮孔 1 外没有其他圆孔。");
    const known=blastChargeDrafts.map(d=>[Number(d.x),Number(d.y)]);
    let added=0;
    for(const cavity of cavities){
      if(known.some(([x,y])=>Math.hypot(x-cavity.x,y-cavity.y)<=Math.max(cavity.radius*.03,1e-10)))continue;
      blastChargeDrafts.push(blastChargeDraft({x:cavity.x,y:cavity.y,radius:cavity.radius,chargeRadius:cavity.radius}));added++;
    }
    status.textContent=`已添加 ${added} 个炮孔（共 ${blastChargeDrafts.length+1} 个装药炮孔）。如需保留空孔，请删除对应炮孔。`;
    renderBlastExtraCharges();
    scene.blastSettings=readBlastControls();render();
  }catch(error){status.textContent=blastErrorText(error.message);}
}
// Hole radius of every extra borehole from the mesh (centre within 3 % of a circular hole).
function resolveBlastExtraCharges(model,settings) {
  const cavities=BlastCavity.analyze(model).cavities;
  const extraCharges=settings.extraCharges.map((charge,index)=>{
    const hits=cavities.filter(c=>Math.hypot(c.x-charge.x,c.y-charge.y)<=Math.max(c.radius*.03,1e-10));
    if(hits.length!==1)throw new Error(`炮孔 ${index+2}：在中心 (${blastCavityNumber(charge.x)}, ${blastCavityNumber(charge.y)}) 处没有找到唯一的闭合圆形孔壁。请修正中心坐标或使用“把网格中的其余圆孔全部设为装药炮孔”。`);
    if(charge.chargeRadius>hits[0].radius*(1+1e-8))throw new Error(`炮孔 ${index+2}：装药半径大于实际炮孔半径。`);
    blastChargeDrafts[index].radius=hits[0].radius;
    return {...charge,radius:hits[0].radius};
  });
  return BlastSettings.normalize({...settings,extraCharges});
}
function readBlastControls(){return BlastSettings.normalize(readBlastControlValues());}
function restoreBlastControls() {
  if(typeof blastRockDrafts!=='undefined'){blastRockDrafts.clear();blastRockControlKey='';}
  const settings=BlastSettings.migrate(scene.blastSettings || {});
  for(const [key,[id,scale]] of Object.entries(BLAST_FIELDS)) document.getElementById(id).value=String(settings[key]/scale);
  blastChargeDrafts=(settings.extraCharges||[]).map(charge=>blastChargeDraft(charge,settings));
  const chargesStatus=document.getElementById("blastChargesStatus");if(chargesStatus)chargesStatus.textContent="";
  document.getElementById("blastCavityRadius").value="";
  const cavityChoice=document.getElementById("blastCavityChoice");
  if(cavityChoice) {cavityChoice.hidden=true;cavityChoice.replaceChildren();}
  const cavityStatus=document.getElementById("blastCavityStatus");if(cavityStatus)cavityStatus.textContent="";
  blastBoundaryControlKey="";
  syncBlastBoundaryControls();
  syncBlastSourceControls();
  syncBlastDeletionControls();
  if(typeof syncBlastRockControls==="function")syncBlastRockControls(true);
  if(typeof syncExplosiveLibrarySelection==="function")syncExplosiveLibrarySelection();
  if(typeof syncGasLibrarySelection==="function")syncGasLibrarySelection();
}
function syncBlastSourceControls() {
  const gasMode=Number(document.getElementById("blastSourceMode").value)===1;
  const eos=Number(document.getElementById("blastProductEOS").value)===1?'jwl':'ideal';
  document.querySelectorAll("[data-blast-source-mode]").forEach(element=>{element.hidden=(element.dataset.blastSourceMode==="gas")!==gasMode;});
  document.querySelectorAll("[data-product-eos]").forEach(element=>{element.hidden=!element.dataset.productEos.split(' ').includes(eos);});
  if(typeof syncGasEOSControls==='function')syncGasEOSControls();
  renderBlastExtraCharges();
  if(typeof syncBlastCompatibility==='function')syncBlastCompatibility();
}
function syncBlastDeletionControls() {
  const off=Number(document.getElementById("blastDeleteDistorted").value)!==1;
  for(const key of BLAST_DELETION_KEYS)document.getElementById(BLAST_FIELDS[key][0]).disabled=off;
}
function syncBlastBoundaryControls() {
  const container=document.getElementById("blastBoundaryOverrides");if(!container)return;
  const curves=scene.curves.filter(curve=>!curve.construction),modes=scene.blastBoundaryModes || {};
  const key=JSON.stringify([curves.map(c=>[c.id,c.geometryNodeIds]),modes]);if(key===blastBoundaryControlKey)return;
  blastBoundaryControlKey=key;container.replaceChildren();
  for(const curve of curves) {
    const label=document.createElement("label");label.className="blast-boundary-row";
    const text=document.createElement("span");text.textContent=curve.id;
    const select=document.createElement("select");select.setAttribute("aria-label",`Boundary ${curve.id}`);
    for(const [value,name] of [[-1,"随全局设置"],[0,"沿用原约束（反射）"],[1,"自由面（反射）"],[2,"吸收（近似无反射）"],[3,"固定边界（反射）"]]){
      const option=document.createElement("option");option.value=String(value);option.textContent=name;select.append(option);
    }
    select.value=String(modes[curve.id] ?? -1);
    select.addEventListener("change",()=>{
      scene.blastBoundaryModes ||= {};
      if(select.value==="-1")delete scene.blastBoundaryModes[curve.id];else scene.blastBoundaryModes[curve.id]=Number(select.value);
      blastBoundaryControlKey="";renderCalculationView();
    });
    label.append(text,select);container.append(label);
  }
}
function blastBoundaryEdges(payload,model) {
  const counts=new Map(),byId=new Map(payload.nodes.map(node=>[String(node.id),node.number]));
  for(const e of model.elements)for(let j=0;j<3;j++) {
    const a=e.nodeNumbers[j],b=e.nodeNumbers[(j+1)%3],key=[a,b].sort((a,b)=>a-b).join(":");counts.set(key,(counts.get(key)||0)+1);
  }
  const edges=new Map();
  for(const e of payload.elements)for(const edge of e.edges || []) {
    const mode=scene.blastBoundaryModes?.[edge.curveId];if(mode===undefined || !edge.boundary)continue;
    const [a,b]=(edge.nodeIds || []).map(id=>byId.get(String(id)));if(!a || !b)continue;
    const key=[a,b].sort((a,b)=>a-b).join(":");if(counts.get(key)===1)edges.set(key,{node1:a,node2:b,mode});
  }
  return [...edges.values()];
}
function clearBlastHistory() {
  if(blastHistory && typeof gpuMeshRenderer!=="undefined")gpuMeshRenderer.release(blastHistory.model);
  blastHistory?.displayController?.abort();
  if(blastPlayback!==null) cancelAnimationFrame(blastPlayback);
  blastPlayback=null; blastHistory=null;
  blastLoadTicket++;
  if (typeof tntCurrentFrame !== "undefined") tntCurrentFrame=null;
  const timeline=document.getElementById("blastTimeline");
  if(timeline) timeline.hidden=true;
  if(!blastRunController){
    for(const id of ['blastProgress','blastProgressText']){
      const el=document.getElementById(id);
      if(el)el.hidden=true;
    }
  }
  if(typeof resetBlastResultWorkspace === "function") resetBlastResultWorkspace();
}
function initializeBlastControls() {
  populateBlastRockModelOptions();
  if(typeof populateGasEOSOptions==='function')populateGasEOSOptions();
  restoreBlastControls();
  if(typeof initializeBlastCompatibility==='function')initializeBlastCompatibility();
  initializeBlastFractureControls();
  for(const id of ["blastSourceMode","blastProductEOS"])document.getElementById(id).addEventListener("change",syncBlastSourceControls);
  document.getElementById("blastDeleteDistorted").addEventListener("change",syncBlastDeletionControls);
  document.getElementById("addBlastCharge").addEventListener("click",addBlastCharge);
  document.getElementById("detectBlastCharges").addEventListener("click",detectBlastCharges);
  document.getElementById("identifyBlastCavity").addEventListener("click",identifyBlastCavity);
  for(const id of ["blastX","blastY","blastRadius"])document.getElementById(id).addEventListener("input",()=>{
    document.getElementById("blastCavityStatus").textContent="";
    document.getElementById("blastCavityChoice").hidden=true;
  });
  document.getElementById("blastCavityChoice").addEventListener("change",event=>{
    if(!event.target.value)return;
    try {
      if(!blastMeshCanBeReused())throw new Error(blastCavityText("网格已变化，请重新识别炮孔。"));
      const model=calculationInputPayloadToDirectModel(buildCalculationInputExport({adaptive:false}));
      const cavity=BlastCavity.analyze(model).cavities.find(item=>item.key===event.target.value);
      if(!cavity)throw new Error(blastCavityText("网格已变化，请重新识别炮孔。"));
      applyDetectedBlastCavity(cavity);
    } catch(error) {document.getElementById("blastCavityStatus").textContent=blastErrorText(error.message);}
  });
  document.getElementById("startBlast").addEventListener("click",()=>(typeof runWithPreflight==="function"?runWithPreflight("blast",startBlastWorkflow):startBlastWorkflow()).catch(console.error));
  document.getElementById("cancelBlast")?.addEventListener("click",e=>window.cancelSpecialtyRun(blastRunController,e.currentTarget,message=>{document.getElementById("blastStatus").textContent=message;}));
  document.getElementById("blastFrame").addEventListener("input",event=>selectBlastFrame(Number(event.target.value)));
  document.getElementById("blastPlay").addEventListener("click",toggleBlastPlayback);
  document.getElementById("blastDownload").addEventListener("click",()=>{
    if(!blastHistory)return;
    const button=document.getElementById('blastDownload'),history=blastHistory,index=Number(document.getElementById('blastFrame').value);
    resultExportAction(button,async()=>{
      const handle=await chooseExportFile('blast-results.zip','application/zip','.zip');
      if(!handle)return;
      setResultStatus('正在生成结果表格与云图…');
      if(history.downloadUrl){
        await writeExportFile(handle,async writable=>{
          const response=await fetch(history.downloadUrl.replace(/\/download$/, '/report')+'?frame='+index);
          if(!response.ok)throw new Error('HTTP '+response.status);
          const reader=response.body.getReader();
          try {
            while(true){const {done,value}=await reader.read();if(done)break;await writable.write(value);}
          } finally {await reader.cancel();reader.releaseLock();}
        });
      } else {
        await writeExportChunks(handle,ResultExport.archive(ResultExport.blastDocuments(history.model,history,i=>fetchBlastFrame(history,i),index)));
      }
      setResultStatus('结果包已生成，解压后打开 index.html 查看表格和云图。');
    });
  });
}
function blastModelSignature(model) { return JSON.stringify([model.nodes,model.elements,model.materials,model.elementNodeLoads]); }
function blastGeometrySignature() { return JSON.stringify([scene.geometryNodes,scene.curves,scene.regions,scene.pointLoads,scene.distributedLoads,scene.bodyLoads,scene.blastBoundaryModes]); }

// Keep complete source messages in the DOM so language changes can restore them.
function blastCavityText(text) { return text; }
function blastErrorText(error) { return typeof window!=="undefined" && window.femI18n ? window.femI18n.sourceMessage(error) : error; }
function blastCavityNumber(value) { return Number(value.toPrecision(6)).toString(); }
function blastCavityDescription(cavity) {
  return `x = ${blastCavityNumber(cavity.x)}, y = ${blastCavityNumber(cavity.y)}, r = ${blastCavityNumber(cavity.radius)} m` +
    (cavity.edgeCount ? ` / ${blastCavityText("孔壁边数")} = ${cavity.edgeCount}` : "");
}
function blastCavityProblem(inspection, settings) {
  if (!inspection.holeCount) return blastCavityText("当前实体网格没有闭合内孔。请将炮孔设为外部空气区域，并更新网格。");
  if (!inspection.cavities.length) return blastCavityText("网格内孔未识别为圆孔。请检查孔壁形状，确认圆孔中心、半径与网格一致。");
  const nearest = [...inspection.cavities].sort((a, b) => Math.hypot(a.x - settings.x, a.y - settings.y) - Math.hypot(b.x - settings.x, b.y - settings.y))[0];
  return blastCavityText("炮孔参数与网格孔壁不匹配。") + "\n" + blastCavityText("当前参数：") + blastCavityDescription(settings) +
    "\n" + blastCavityText("最近圆孔：") + blastCavityDescription(nearest) + "\n" +
    blastCavityText(nearest.edgeCount < 6 ? "孔壁至少需要 6 条网格边，请细化网格。" : "请使用“识别并填入炮孔”，或手动修正中心与半径后运行；无需仅因参数不匹配而重划网格。");
}
function validateBlastCavity(model, settings) {
  const inspection = BlastCavity.analyze(model, settings);
  if (!inspection.match) throw new Error(blastCavityProblem(inspection, settings));
  return inspection;
}
function resolveBlastCavitySettings(model, settings) {
  const inspection=BlastCavity.analyze(model);
  const candidates=inspection.cavities.filter(cavity=>Math.hypot(cavity.x-settings.x,cavity.y-settings.y)<=Math.max(cavity.radius*.03,1e-10));
  if(!candidates.length)throw new Error(blastCavityText("未在装药中心找到闭合圆形孔壁。请修正中心或识别实际炮孔；装药半径可以小于炮孔半径。"));
  if(candidates.length!==1)throw new Error(blastCavityText("装药中心对应多个圆形孔壁，请先明确实际炮孔。"));
  const wall=candidates[0];
  const resolved={...settings,radius:wall.radius};
  validateBlastCavity(model,resolved);
  if(settings.chargeRadius>wall.radius*(1+1e-8))throw new Error(blastCavityText("装药半径大于实际炮孔半径，请减小装药半径。"));
  return {settings:resolved,edgeCount:wall.edgeCount};
}
function blastMeshCanBeReused() {
  return Boolean(scene.mesh?.elements?.length && scene.analysisNodes?.length &&
    !scene.mesh.metadata?.stale && !scene.analysisNodePlacement?.stale &&
    Number(scene.mesh.metadata?.version) === ANALYSIS_MESH_VERSION &&
    Number(scene.analysisNodePlacement?.version) === ANALYSIS_NODE_PLACEMENT_VERSION);
}
function blastMeshReuseMessage() {
  if (!scene.mesh?.elements?.length) return "尚未生成网格；请在基础计算页划分网格。";
  if (!blastMeshCanBeReused()) return "当前网格已过期，运行时将更新网格。";
  if(scene.mesh.metadata?.blastDamage)return "当前损伤细化网格可复用；运行时按当前强度与断裂能复查。";
  return scene.mesh.metadata?.adaptive ? "当前自适应网格可直接用于爆破，无需重新划分。" : "当前普通网格可直接用于爆破，无需重新划分。";
}
function identifyBlastCavity() {
  const status = document.getElementById("blastCavityStatus"), selector = document.getElementById("blastCavityChoice");
  try {
    if (calculationWorkflowRunning) throw new Error(blastCavityText("请等待当前计算结束后识别炮孔。"));
    if (!blastMeshCanBeReused()) throw new Error(blastCavityText("请先在基础计算页生成或更新有效网格；均匀网格和自适应网格均可使用。"));
    const model = calculationInputPayloadToDirectModel(buildCalculationInputExport({adaptive:false}));
    const inspection = BlastCavity.analyze(model);
    if (!inspection.cavities.length) throw new Error(blastCavityProblem(inspection, readBlastControls()));
    selector.replaceChildren();
    const placeholder = document.createElement("option"); placeholder.value = ""; placeholder.textContent = blastCavityText("请选择要起爆的圆孔"); selector.append(placeholder);
    for (const cavity of inspection.cavities) {
      const option = document.createElement("option"); option.value = cavity.key; option.textContent = blastCavityDescription(cavity); selector.append(option);
    }
    selector.hidden = inspection.cavities.length === 1;
    if (inspection.cavities.length === 1) applyDetectedBlastCavity(inspection.cavities[0]);
    else status.textContent = blastCavityText("发现多个圆孔，请选择要起爆的圆孔；不会自动替换为其他孔。");
  } catch (error) { status.textContent = blastErrorText(error.message); }
}
function applyDetectedBlastCavity(cavity) {
  document.getElementById("blastX").value = String(cavity.x);
  document.getElementById("blastY").value = String(cavity.y);
  document.getElementById("blastCavityRadius").value = blastCavityNumber(cavity.radius);
  scene.blastSettings = {...scene.blastSettings, x:cavity.x, y:cavity.y, radius:cavity.radius,chargeRadius:Number(document.getElementById("blastRadius").value)};
  document.getElementById("blastCavityStatus").textContent = blastCavityText("已从当前网格填入炮孔：") + blastCavityDescription(cavity) +
    (cavity.edgeCount < 6 ? "\n" + blastCavityText("孔壁至少需要 6 条网格边，请细化网格。") : "");
  render();
}
// Resolve the same material bindings at submission and at completion.
function buildBlastRunModel(settings) {
  const payload=buildCalculationInputExport({adaptive:false});
  const model=calculationInputPayloadToDirectModel(payload);
  // A linked blast-library card (RHT, CDPM2, HJC, …) replaces the legacy 2D card.
  model.materials.forEach((material,index)=>{
    const linked=typeof linkedBlastMaterialCard==='function'?linkedBlastMaterialCard(payload.materials[index]?.id):null;
    if(linked)material.blastCard=Blast3dCards.validate(linked.card,material.name);
    else BlastMaterials.validate(material,settings);
  });
  return {payload,model};
}
async function startBlastWorkflow() {
  if(typeof isProfessionalCalculationEnabled === "function" && !isProfessionalCalculationEnabled("blast"))return;
  if(calculationWorkflowRunning)return;
  const button=document.getElementById("startBlast"), status=document.getElementById("blastStatus");
  calculationWorkflowRunning=true;button.disabled=true;
  blastRunController=new AbortController();document.getElementById("cancelBlast").disabled=false;
  try {
    updateBlastProgress();
    let settings=readBlastControls();
    if(typeof syncBlastCompatibility==='function'){
      const report=syncBlastCompatibility();if(report.errors.length)throw new Error(report.errors.join('\n'));
    }
    if(typeof saveBlastRockCards==='function')await saveBlastRockCards(settings);
    status.textContent="正在运行爆破模拟…";
    await ensureCalculationMeshReadyForExport({adaptive:false});
    blastRunController.signal.throwIfAborted();
    const {payload,model}=buildBlastRunModel(settings);
    try {
      const resolved=resolveBlastCavitySettings(model,settings);settings=resolveBlastExtraCharges(model,resolved.settings);renderBlastExtraCharges();
      document.getElementById("blastCavityRadius").value=blastCavityNumber(settings.radius);
      document.getElementById("blastCavityStatus").textContent=blastCavityText("已识别实际孔壁；装药半径保持不变。孔壁边数：")+resolved.edgeCount;
    } catch(error) { document.getElementById("blastCavityStatus").textContent=blastErrorText(error.message); throw error; }
    scene.blastSettings=settings;
    if(typeof renderBlastSetup==="function")renderBlastSetup();
    model.blastBoundaryEdges=blastBoundaryEdges(payload,model);
    const signature=blastModelSignature(model);
    const geometrySignature=blastGeometrySignature();
    blastRunController.signal.throwIfAborted();
    const response=await window.fetchSpecialtyRun(blastRunController,"./api/blast-runs",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/x-ndjson"},body:JSON.stringify({model,settings})});
    const history=await readBlastRunResponse(response);
    if(!response.ok || !history.ok)throw new Error(history.error || "Blast simulation failed.");
    const {model:current}=buildBlastRunModel(settings);
    if(blastModelSignature(current)!==signature || blastGeometrySignature()!==geometrySignature)throw new Error("模型在计算期间发生变化，请重新计算。");
    clearBlastHistory();blastHistory={...history,settings,model,frameCache:new Map(),pendingFrames:new Map()};
    if(typeof activateResultWorkspace === "function") setPage("blast-results");
    document.getElementById("blastTimeline").hidden=false;
    const slider=document.getElementById("blastFrame");slider.max=String(history.frames.length-1);
    const us=value=>(value*1e6).toPrecision(4);
    status.textContent=`${history.completed===false?'已保留部分结果':'完成'} / ${history.steps} 步 / Δt 中位数 ${us(history.dt)} μs，最小 ${us(history.dtMin??history.dt)} μs`;
    // OpenCourant reports early termination (element inversion) and card mappings.
    if(history.termination?.message)status.textContent+=`\n${history.termination.message}`;
    if(history.warnings?.length)status.textContent+=`\n${history.warnings.join('\n')}`;
    if(history.holes?.length>1){
      const ms=t=>(t*1e3).toPrecision(3);
      status.textContent+=`\n多孔起爆：${history.holes.length} 个装药炮孔`+history.holes.map(h=>`\n炮孔 ${h.hole} (${blastCavityNumber(h.x)}, ${blastCavityNumber(h.y)}) m`+
        (h.peakPressure!=null?`：峰值 ${(h.peakPressure/1e6).toPrecision(4)} MPa，脉冲 ${ms(h.pulse)} ms`:`：${h.explosive||h.products}`)+(h.delay>0?`，延时 ${ms(h.delay)} ms`:"")).join("");
    }
    if(history.elementDeletion){
      const reasons=typeof ElementDeletion!=='undefined'?ElementDeletion.describeReasons(history.elementDeletion.reasons):'';
      status.textContent+=`\n畸变单元删除：已删除 ${history.elementDeletion.deletedCells} 个岩体子单元${reasons?`（${reasons}）`:''}，删除区域在损伤云图中显示为 1。`;
    }
    if(!await selectBlastFrame(history.completed===false?history.frames.length-1:0))throw new Error("爆破历史不可用，请重新计算。");
    setPage(typeof activateResultWorkspace === "function" ? "blast-results" : "results");setResultView("tnt");
    return blastHistory;
  } catch(error) { status.textContent=error.name==="AbortError" ? "爆破计算已取消。" : blastErrorText(error.message);document.getElementById("blastProgressText").textContent=status.textContent;document.getElementById("blastProgress").hidden=true;throw error; }
  finally { calculationWorkflowRunning=false;button.disabled=false;blastRunController=null;document.getElementById("cancelBlast").disabled=true;if(typeof syncBlastCompatibility==='function')syncBlastCompatibility(); }
}
function blastFrameResult(model, frame, baseline = null) {
  return {modelName:model.modelName,units:{stress:"Pa",strain:"1",displacement:"m"},
    nodeDisplacements:model.nodes.map((node,i)=>({nodeNo:node.nodeNo,ux:frame.u[2*i],uy:frame.u[2*i+1],magnitude:Math.hypot(frame.u[2*i],frame.u[2*i+1])})),
    elementResults:model.elements.map((element,i)=>{
      const [ex,ey,gxy,sx,sy,txy,damage]=frame.elements[i];
      const sz=frame.elements[i][7]??0;
      const initial=baseline?.elements[i],dx=sx-(initial?.[3] || 0),dy=sy-(initial?.[4] || 0),dxy=txy-(initial?.[5] || 0);
      const dz=sz-(initial?.[7]||0);
      return {elementNo:element.elementNo,strainXx:ex,strainYy:ey,strainXy:gxy/2,strainYx:gxy/2,
        stressXx:sx,stressYy:sy,stressXy:txy,stressYx:txy,damage,
        ...(frame.elements[i].length>7?{stressZz:sz,plasticStrain:frame.elements[i][8]??0}:{}),
        equivalentStress:Math.sqrt(Math.max(0,sx*sx+sy*sy+sz*sz-sx*sy-sy*sz-sz*sx+3*txy*txy)),
        dynamicEquivalentStress:Math.sqrt(Math.max(0,dx*dx+dy*dy+dz*dz-dx*dy-dy*dz-dz*dx+3*dxy*dxy)),
        equivalentStrain:Math.sqrt(Math.max(0,ex*ex-ex*ey+ey*ey+.75*gxy*gxy)),
        safetyCode:0,safetyText:"Transient frame"};
    })};
}

// Transient topology stays fixed. Update numeric fields without rebuilding maps,
// node connectivity, bounds, or allocating several copies of every element.
function updateBlastFrameData(history,frame,baseline) {
  let data=history.resultData;
  if(!data) {
    data=buildCalculationResultData(history.model,blastFrameResult(history.model,frame,baseline),{blastFrame:true});
    history.resultData=data;
  } else {
    data={...data};history.resultData=data;
    for(let i=0;i<data.nodes.length;i++) {
      const n=data.nodes[i];n.ux=frame.u[2*i];n.uy=frame.u[2*i+1];n.displacementMagnitude=Math.hypot(n.ux,n.uy);
    }
    const keys=["stressXx","stressXy","stressYy","strainXx","strainXy","strainYy","displacementMagnitude","equivalentStress","equivalentStrain"];
    const ranges=Object.fromEntries(keys.map(k=>[k,{min:Infinity,max:-Infinity}]));
    data.maxDisplacement=0;data.maxStress=0;data.maxStrain=0;
    for(const n of data.nodes)data.maxDisplacement=Math.max(data.maxDisplacement,n.displacementMagnitude);
    for(let i=0;i<data.elements.length;i++) {
      const e=data.elements[i],[ex,ey,gxy,sx,sy,txy,damage]=frame.elements[i],initial=baseline.elements[i];
      const dx=sx-initial[3],dy=sy-initial[4],dxy=txy-initial[5];
      e.strainXx=ex;e.strainYy=ey;e.strainXy=e.strainYx=gxy/2;
      e.stressXx=sx;e.stressYy=sy;e.stressXy=e.stressYx=txy;e.damage=damage;
      const sz=frame.elements[i][7]??0;
      if(frame.elements[i].length>7){e.stressZz=sz;e.plasticStrain=frame.elements[i][8]??0;}
      e.equivalentStress=Math.sqrt(Math.max(0,sx*sx+sy*sy+sz*sz-sx*sy-sy*sz-sz*sx+3*txy*txy));
      const dz=sz-(initial[7]??0);e.dynamicEquivalentStress=Math.sqrt(Math.max(0,dx*dx+dy*dy+dz*dz-dx*dy-dy*dz-dz*dx+3*dxy*dxy));
      e.equivalentStrain=Math.sqrt(Math.max(0,ex*ex-ex*ey+ey*ey+.75*gxy*gxy));
      e.displacementMagnitude=Math.max(e.nodes[0].displacementMagnitude,e.nodes[1].displacementMagnitude,e.nodes[2].displacementMagnitude);
      data.maxStress=Math.max(data.maxStress,e.equivalentStress);data.maxStrain=Math.max(data.maxStrain,e.equivalentStrain);
      for(const k of keys){ranges[k].min=Math.min(ranges[k].min,e[k]);ranges[k].max=Math.max(ranges[k].max,e[k]);}
    }
    data.ranges=ranges;
    // Avoid retaining the first frame's duplicate numeric records.
    data.result=null;
  }
  data.gpuOwner=history.model;data.frameRevision=(history.frameRevision || 0)+1;history.frameRevision=data.frameRevision;
  return data;
}
async function fetchBlastFrame(history,index,signal) {
  if(history.frames[index].u)return history.frames[index];
  history.frameCache ||= new Map();history.pendingFrames ||= new Map();
  if(history.frameCache.has(index)){const frame=history.frameCache.get(index);history.frameCache.delete(index);history.frameCache.set(index,frame);return frame;}
  const existing=history.pendingFrames.get(index);
  if(existing && !existing.signal?.aborted)return existing.promise;
  const pending=(async()=>{
    const response=await fetch(history.frameBaseUrl+index,{cache:"no-store",signal});
    if(!response.ok)throw new Error("爆破历史不可用，请重新计算。");
    const frame=BlastFrameCodec.decode(await response.arrayBuffer(),history);
    history.frameCache.set(index,frame);
    while(history.frameCache.size>3){const oldest=[...history.frameCache.keys()].find(key=>key!==0 && key!==index);if(oldest===undefined)break;history.frameCache.delete(oldest);}
    return frame;
  })();
  const entry={promise:pending,signal};history.pendingFrames.set(index,entry);
  try{return await pending;}finally{if(history.pendingFrames.get(index)===entry)history.pendingFrames.delete(index);}
}
async function selectBlastFrame(index) {
  if(!blastHistory)return;
  const history=blastHistory,ticket=++blastLoadTicket;
  history.displayController?.abort();history.displayController=new AbortController();
  const i=Math.max(0,Math.min(history.frames.length-1,Math.round(index)));
  let frame,baseline;
  if(!history.frames[i].u && !history.frameCache?.has(i))setResultStatus("正在读取爆破帧…");
  try {[frame,baseline]=await Promise.all([fetchBlastFrame(history,i,i===0 ? undefined : history.displayController.signal),fetchBlastFrame(history,0)]);}
  catch(error){if(history===blastHistory && ticket===blastLoadTicket)setResultStatus(blastErrorText(error.message));return;}
  if(history!==blastHistory || ticket!==blastLoadTicket)return;
  if(typeof activeResultChannel !== "undefined" && activeResultChannel !== "blast")return;
  if (typeof tntCurrentFrame !== "undefined") tntCurrentFrame=frame;
  // Preserve viewport and scale while scrubbing; build fresh frame data for renderer cache invalidation.
  const factor=resultDeformationScale?.value;
  calculationResultData=updateBlastFrameData(history,frame,baseline);
  resetResultDeformationScale(calculationResultData);
  if(factor!==undefined) setResultDeformationScale(Number(factor));
  if(!history.fitted){fitResultViewToData(false);history.fitted=true;}
  renderResultView();
  document.getElementById("blastFrame").value=String(i);
  document.getElementById("blastTime").textContent=`t = ${(frame.time*1000).toFixed(5)} ms / p = ${(frame.pressure/1e6).toFixed(3)} MPa`;
  let damaged=0;for(const e of frame.elements)if(e[6]>.01)damaged++;
  document.getElementById("blastDiagnostics").textContent=`K = ${frame.kineticEnergy.toPrecision(4)} J / U = ${frame.strainEnergy.toPrecision(4)} J / U₀ = ${(history.preloadEnergy || 0).toPrecision(4)} J / W = ${frame.externalWork.toPrecision(4)} J / D = ${(frame.dissipatedEnergy || 0).toPrecision(4)} J / d > 0.01: ${damaged}`;
  if(history.sourceMode===1)
    document.getElementById("blastDiagnostics").textContent+=`\n气体 U = ${frame.gasInternalEnergy.toPrecision(4)} J / K = ${frame.gasKineticEnergy.toPrecision(4)} J / Wwall = ${frame.gasWallWork.toPrecision(4)} J`;
  if(history.termination?.message)document.getElementById("blastDiagnostics").textContent+=`\n${history.termination.message}`;
  document.getElementById("blastDiagnostics").textContent+=resultCtx.canvas.dataset.renderBackend==="webgl" ? "\n渲染：WebGL（GPU）" : "\n渲染：Canvas 2D（WebGL 不可用）";
  setResultStatus(`t = ${(frame.time*1000).toFixed(5)} ms`);
  if (typeof updateTntTimeline === "function") updateTntTimeline();
  // Fetch the next frame while this frame is displayed. Keep the same bounded cache.
  if(blastPlayback!==null)fetchBlastFrame(history,(i+1)%history.frames.length).catch(()=>{});
  return frame;
}
function toggleBlastPlayback() {
  if(blastPlayback!==null) {cancelAnimationFrame(blastPlayback);blastPlayback=null;return;}
  if(!blastHistory)return;
  let previous=0,loading=false;
  const tick=now=>{
    if(!blastHistory || !["results","blast-results"].includes(currentPageKey())) {blastPlayback=null;return;}
    if(now-previous>=100 && !loading) {
      previous=now;
      const next=(Number(document.getElementById("blastFrame").value)+1)%blastHistory.frames.length;
      loading=true;selectBlastFrame(next).finally(()=>{loading=false;});
    }
    blastPlayback=requestAnimationFrame(tick);
  };
  blastPlayback=requestAnimationFrame(tick);
}
function drawBlastDamage() {
  if(!calculationResultData.runInfo?.blastFrame) {
    resultCtx.fillStyle="#334155";
    resultCtx.fillText("暂无爆破损伤结果。",24,36);
    return;
  }
  const color=element=>resultColorForScalar(element.damage || 0,{min:0,max:1});
  if(drawGpuResultMesh("blast-damage",element=>gpuScalarColor(element.damage || 0,{min:0,max:1},.9)))return;
  for(const element of calculationResultData.elements) drawResultElement(element.nodes,color(element),"rgba(30,41,59,.12)");
}
