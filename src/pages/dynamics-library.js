// Dedicated structural dynamics specialty material card library page.
// Records persist in dynamics/library.json via /api/dynamics-materials and can
// be bound to base materials in Material Bindings or selected directly in
// both 2D and 3D structural dynamics setups.
let dynamicsMaterialLibrary=[];
let dynamicsLibraryRevision=0;
let dynamicsLibraryId=null;
let dynamicsLibraryBusy=false;
let dynamicsStorageConnected=false;

const $dl=id=>document.getElementById(id);

function dynamicsMaterialById(id){
  return id?dynamicsMaterialLibrary.find(entry=>entry.id===id)||null:null;
}
function linkedDynamicsMaterial(materialId){
  const id=typeof materialById==='function'?materialById(materialId)?.dynamicsMaterialId:null;
  return dynamicsMaterialById(id);
}
function dynamicsMaterialLinkedNames(cardId){
  if(typeof materialLibrary==='undefined')return [];
  return materialLibrary.filter(m=>m.dynamicsMaterialIds?.includes(cardId)).map(m=>m.name);
}

window.tensoraDynamicsMaterials={
  list:()=>dynamicsMaterialLibrary,
  byId:dynamicsMaterialById,
  linked:linkedDynamicsMaterial,
  reload:()=>loadDynamicsMaterials()
};

function applyDynamicsMaterialLibrary(payload){
  const norm=DynamicsLibrary.normalize(payload);
  dynamicsMaterialLibrary=norm.materials;
  dynamicsLibraryRevision=norm.revision;
  window.dispatchEvent(new Event('tensora-dynamics-materials-changed'));
}

async function loadDynamicsMaterials(){
  try{
    const response=await fetch('./api/dynamics-materials',{cache:'no-store'});
    if(response.ok){dynamicsStorageConnected=true;applyDynamicsMaterialLibrary(await response.json());return;}
  }catch{/* fall through to static JSON / embedded mirror */}
  dynamicsStorageConnected=false;
  try{
    const response=await fetch('./dynamics/library.json',{cache:'no-store'});
    if(response.ok){applyDynamicsMaterialLibrary(await response.json());return;}
  }catch{/* fall through to embedded mirror */}
  if(window.DYNAMICS_MATERIAL_LIBRARY){
    try{applyDynamicsMaterialLibrary(window.DYNAMICS_MATERIAL_LIBRARY);}catch{/* ignore */}
  }
}

function updateDynamicsLibraryStorageBanner(){
  const el=$dl('dynamicsLibraryStorage');
  if(!el)return;
  el.hidden=dynamicsStorageConnected;
  el.textContent=dynamicsStorageConnected?'':'当前为静态只读模式（未连接本地服务 /api/dynamics-materials），可浏览全部预设参数但暂无法写回文件。';
  const save=$dl('dynamicsLibrarySave'),copy=$dl('dynamicsLibraryCopy'),del=$dl('dynamicsLibraryDelete');
  if(save)save.disabled=dynamicsLibraryBusy||!dynamicsStorageConnected;
  if(copy)copy.disabled=dynamicsLibraryBusy||!dynamicsStorageConnected;
  if(del)del.disabled=dynamicsLibraryBusy||!dynamicsStorageConnected||!dynamicsLibraryId;
}

function updateDynamicsLibraryBoundInfo(){
  const boundEl=$dl('dynamicsLibraryBoundInfo');
  if(!boundEl)return;
  const names=dynamicsLibraryId?dynamicsMaterialLinkedNames(dynamicsLibraryId):[];
  boundEl.textContent=names.length?`已关联基础材料：${names.join('、')}`:'暂未关联基础材料，可在“材料绑定”页关联，或在结构动力学设置中直接选用。';
}

function dynamicsLibraryMessage(text){
  const el=$dl('dynamicsLibraryStatus');
  if(el)el.textContent=text;
}

function dynFormatNum(v,scale=1){
  if(v===null||v===undefined||!Number.isFinite(Number(v)))return '';
  return String(Number((Number(v)/scale).toPrecision(6)));
}

function renderDynamicsLibraryList(){
  const list=$dl('dynamicsLibraryList');
  if(!list)return;
  list.replaceChildren();
  const countEl=$dl('dynamicsLibraryCount');
  if(countEl)countEl.textContent=String(dynamicsMaterialLibrary.length);
  const category=$dl('dynamicsLibraryCategory')?.value||'all';
  const query=($dl('dynamicsLibrarySearch')?.value||'').trim().toLowerCase();
  let shown=0;
  for(const item of dynamicsMaterialLibrary){
    if(category!=='all'&&item.category!==category)continue;
    if(query&&!item.name.toLowerCase().includes(query)&&!item.source.toLowerCase().includes(query)&&!item.notes.toLowerCase().includes(query))continue;
    shown++;
    const button=document.createElement('button');
    button.type='button';
    button.className='blast-library-item dyn-library-item';
    button.classList.toggle('active',item.id===dynamicsLibraryId);
    button.disabled=dynamicsLibraryBusy;
    const swatch=document.createElement('i');
    swatch.className='fsi-swatch';
    swatch.style.background=item.color;
    const name=document.createElement('strong');
    name.textContent=item.name;
    const detail=document.createElement('small');
    const boundCount=dynamicsMaterialLinkedNames(item.id).length;
    detail.textContent=DynamicsLibrary.describe(item)+(boundCount?` · 已关联 ${boundCount} 种基础材料`:'');
    button.append(swatch,name,detail);
    button.addEventListener('click',()=>openDynamicsLibraryRecord(item));
    list.append(button);
  }
  if(!shown){
    const empty=document.createElement('p');
    empty.className='blast-note';
    empty.textContent='没有符合条件的动力学材料卡。';
    list.append(empty);
  }
}

function previewDynamicsCard(){
  const num=(id,scale=1)=>{
    const el=$dl(id);if(!el)return null;
    const raw=el.value.trim();
    if(raw==='')return null;
    const v=Number(raw);
    return Number.isFinite(v)?v*scale:null;
  };
  const model=$dl('dynamicsLibraryModel')?.value||'elastic';
  const card={
    model,
    dampingRatio:num('dynamicsLibrary-dampingRatio',1)??0,
    refFreq1:num('dynamicsLibrary-refFreq1',1)??10,
    refFreq2:num('dynamicsLibrary-refFreq2',1)??200,
    friction:num('dynamicsLibrary-friction',1),
    density:num('dynamicsLibrary-density',1),
    elasticModulus:num('dynamicsLibrary-elasticModulus',1e9),
    poissonRatio:num('dynamicsLibrary-poissonRatio',1)
  };
  if(model==='plastic'){
    card.yieldStress=num('dynamicsLibrary-yieldStress',1e6)??235e6;
    card.tangentModulus=num('dynamicsLibrary-tangentModulus',1e6)??0;
    card.failureStrain=num('dynamicsLibrary-failureStrain',1)??0;
  }else if(model==='jc'){
    card.yieldStress=num('dynamicsLibrary-yieldStress',1e6)??235e6;
    card.hardeningCoeff=num('dynamicsLibrary-hardeningCoeff',1e6)??380e6;
    card.hardeningExp=num('dynamicsLibrary-hardeningExp',1)??0.35;
    card.rateCoeff=num('dynamicsLibrary-rateCoeff',1)??0.02;
    card.refStrainRate=num('dynamicsLibrary-refStrainRate',1)??1;
    card.thermalExp=num('dynamicsLibrary-thermalExp',1)??1;
    card.refTemp=num('dynamicsLibrary-refTemp',1)??293;
    card.meltTemp=num('dynamicsLibrary-meltTemp',1)??1793;
    card.volSpecificHeat=num('dynamicsLibrary-volSpecificHeat',1e6)??0;
    card.failureStrain=num('dynamicsLibrary-failureStrain',1)??0;
  }
  return card;
}

function renderDynamicsComputedAndCurves(){
  const card=previewDynamicsCard();
  const comp=$dl('dynamicsLibraryComputed');
  if(comp){
    const r=DynamicsLibrary.rayleigh(card);
    const ws=DynamicsLibrary.waveSpeeds(card);
    const fmt=v=>window.DynamicsUI?DynamicsUI.fmt(v,4):(Number.isFinite(v)?String(Number(v.toPrecision(4))):'—');
    const items=[
      {label:'瑞利质量阻尼 α',value:`${fmt(r.alpha)} 1/s`},
      {label:'瑞利刚度阻尼 β',value:`${fmt(r.beta)} s`},
      {label:'纵波速 cP',value:ws?`${Math.round(ws.cP)} m/s`:'—'},
      {label:'横波速 cS',value:ws?`${Math.round(ws.cS)} m/s`:'—'},
      {label:'声阻抗 ZP',value:ws?`${fmt(ws.impedance/1e6)} MRayl`:'—'}
    ];
    comp.replaceChildren(...items.map(it=>{
      const box=document.createElement('div');box.className='dyn-computed-item';
      const s=document.createElement('span');s.textContent=it.label;
      const b=document.createElement('strong');b.textContent=it.value;
      box.append(s,b);return box;
    }));
  }
  renderDynamicsDampingCurve(card);
  renderDynamicsStressCurve(card);
}

function renderDynamicsDampingCurve(card){
  const canvas=$dl('dynamicsLibraryDampingCanvas');
  if(!canvas)return;
  const rect=canvas.getBoundingClientRect();
  if(!rect.width||!rect.height)return;
  const dpr=window.devicePixelRatio||1,w=rect.width,h=rect.height;
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  const ctx=canvas.getContext('2d');
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.fillStyle='#f8fbfc';ctx.fillRect(0,0,w,h);
  const r=DynamicsLibrary.rayleigh(card);
  if(!(r.zeta>0&&r.f1>0&&r.f2>r.f1)){
    ctx.fillStyle='#64748b';ctx.font='12px "Microsoft YaHei",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText('输入正的模态阻尼比 ζ 与参考频带 (f₁ < f₂) 以预览瑞利阻尼曲线',w/2,h/2);
    return;
  }
  const fMin=Math.max(0.1,r.f1*0.4),fMax=r.f2*1.8,nPts=80;
  const pts=[];let zMax=r.zeta*1.6;
  for(let i=0;i<=nPts;i++){
    const f=fMin+(fMax-fMin)*i/nPts;
    const z=DynamicsLibrary.rayleighZetaAt(card,f)*100;
    pts.push([f,z]);
    if(i>=Math.floor(nPts*0.08)&&z>zMax)zMax=Math.min(z*1.1,r.zeta*300);
  }
  zMax=Math.max(zMax,r.zeta*100*1.4,1);
  const pad={l:46,r:14,t:24,b:28},pw=w-pad.l-pad.r,ph=h-pad.t-pad.b;
  const xOf=f=>pad.l+(f-fMin)/(fMax-fMin)*pw;
  const yOf=z=>pad.t+ph-Math.max(0,Math.min(1,z/zMax))*ph;

  ctx.strokeStyle='#e2e8f0';ctx.lineWidth=1;
  for(let k=0;k<=4;k++){
    const v=zMax*k/4,py=yOf(v);
    ctx.beginPath();ctx.moveTo(pad.l,py);ctx.lineTo(w-pad.r,py);ctx.stroke();
    ctx.fillStyle='#64748b';ctx.font='10.5px Segoe UI,sans-serif';ctx.textAlign='right';ctx.textBaseline='middle';
    ctx.fillText(`${v.toFixed(1)}%`,pad.l-5,py);
  }
  ctx.strokeStyle='#334155';ctx.lineWidth=1.2;
  ctx.beginPath();ctx.moveTo(pad.l,pad.t);ctx.lineTo(pad.l,pad.t+ph);ctx.lineTo(w-pad.r,pad.t+ph);ctx.stroke();
  ctx.fillStyle='#64748b';ctx.font='10.5px Segoe UI,sans-serif';ctx.textAlign='center';ctx.textBaseline='top';
  for(let k=0;k<=4;k++){
    const f=fMin+(fMax-fMin)*k/4;
    ctx.fillText(`${Math.round(f)} Hz`,xOf(f),pad.t+ph+6);
  }
  // Target zeta dashed line
  const pyTarget=yOf(r.zeta*100);
  ctx.strokeStyle='#c2410c';ctx.setLineDash([4,3]);ctx.lineWidth=1.2;
  ctx.beginPath();ctx.moveTo(pad.l,pyTarget);ctx.lineTo(w-pad.r,pyTarget);ctx.stroke();ctx.setLineDash([]);
  // Rayleigh curve
  ctx.strokeStyle='#007c89';ctx.lineWidth=2;ctx.beginPath();
  pts.forEach(([f,z],i)=>{const x=xOf(f),y=yOf(z);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);});
  ctx.stroke();
  // Anchor dots at f1, f2
  ctx.fillStyle='#c2410c';
  for(const fa of [r.f1,r.f2]){
    ctx.beginPath();ctx.arc(xOf(fa),pyTarget,3.5,0,Math.PI*2);ctx.fill();
  }
  ctx.fillStyle='#1e293b';ctx.font='600 11px Segoe UI,Microsoft YaHei,sans-serif';ctx.textAlign='left';ctx.textBaseline='middle';
  ctx.fillText(`瑞利阻尼比 ζ(f)  ·  目标 ζ = ${(r.zeta*100).toFixed(2)}%（f₁=${r.f1} Hz, f₂=${r.f2} Hz）`,pad.l+4,10);
}

function renderDynamicsStressCurve(card){
  const canvas=$dl('dynamicsLibraryStressCanvas');
  if(!canvas)return;
  const rect=canvas.getBoundingClientRect();
  if(!rect.width||!rect.height)return;
  const dpr=window.devicePixelRatio||1,w=rect.width,h=rect.height;
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  const ctx=canvas.getContext('2d');
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.fillStyle='#f8fbfc';ctx.fillRect(0,0,w,h);
  if(card.model==='elastic'){
    const ws=DynamicsLibrary.waveSpeeds(card);
    ctx.fillStyle='#476071';ctx.font='12px "Microsoft YaHei",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(ws
      ?`线弹性本构（无塑性屈服） · cP = ${Math.round(ws.cP)} m/s · cS = ${Math.round(ws.cS)} m/s`
      :'线弹性本构（无塑性屈服曲线）；切换为双线性弹塑性或 Johnson–Cook 可预览动态硬化曲线',w/2,h/2);
    return;
  }
  const epsMax=card.failureStrain>0?Math.min(0.6,Math.max(0.05,card.failureStrain)):0.3;
  const rates=card.model==='jc'
    ?[{rate:Math.max(card.refStrainRate||1,1),label:'准静态 ε̇₀',color:'#1f4e79'},
      {rate:100,label:'10² /s',color:'#0f766e'},
      {rate:1000,label:'10³ /s',color:'#c2410c'}]
    :[{rate:1,label:'双线性硬化 σ(εp)',color:'#007c89'}];
  const nPts=50;let sMax=0;
  const series=rates.map(r=>{
    const pts=[];
    for(let i=0;i<=nPts;i++){
      const e=epsMax*i/nPts;
      const s=(DynamicsLibrary.flowStress(card,e,r.rate)||0)/1e6;
      if(s>sMax)sMax=s;
      pts.push([e,s]);
    }
    return {...r,pts};
  });
  sMax=Math.max(sMax*1.12,10);
  const pad={l:52,r:14,t:24,b:28},pw=w-pad.l-pad.r,ph=h-pad.t-pad.b;
  const xOf=e=>pad.l+(e/epsMax)*pw;
  const yOf=s=>pad.t+ph-Math.max(0,Math.min(1,s/sMax))*ph;

  ctx.strokeStyle='#e2e8f0';ctx.lineWidth=1;
  for(let k=0;k<=4;k++){
    const v=sMax*k/4,py=yOf(v);
    ctx.beginPath();ctx.moveTo(pad.l,py);ctx.lineTo(w-pad.r,py);ctx.stroke();
    ctx.fillStyle='#64748b';ctx.font='10.5px Segoe UI,sans-serif';ctx.textAlign='right';ctx.textBaseline='middle';
    ctx.fillText(`${Math.round(v)}`,pad.l-5,py);
  }
  ctx.strokeStyle='#334155';ctx.lineWidth=1.2;
  ctx.beginPath();ctx.moveTo(pad.l,pad.t);ctx.lineTo(pad.l,pad.t+ph);ctx.lineTo(w-pad.r,pad.t+ph);ctx.stroke();
  ctx.fillStyle='#64748b';ctx.font='10.5px Segoe UI,sans-serif';ctx.textAlign='center';ctx.textBaseline='top';
  for(let k=0;k<=4;k++){
    const e=epsMax*k/4;
    ctx.fillText(e.toFixed(2),xOf(e),pad.t+ph+6);
  }
  ctx.save();ctx.translate(12,pad.t+ph/2);ctx.rotate(-Math.PI/2);ctx.textAlign='center';ctx.fillText('σ (MPa)',0,0);ctx.restore();
  let lx=pad.l+4;
  for(const s of series){
    ctx.strokeStyle=s.color;ctx.lineWidth=2;ctx.beginPath();
    s.pts.forEach(([e,v],i)=>{const x=xOf(e),y=yOf(v);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);});
    ctx.stroke();
    ctx.fillStyle=s.color;ctx.fillRect(lx,8,12,3);
    ctx.fillStyle='#1e293b';ctx.font='600 11px Segoe UI,Microsoft YaHei,sans-serif';ctx.textAlign='left';ctx.textBaseline='middle';
    ctx.fillText(s.label,lx+16,9.5);
    lx+=ctx.measureText(s.label).width+28;
  }
}

function syncDynamicsLibraryModel(){
  const model=$dl('dynamicsLibraryModel')?.value||'elastic';
  const showPlastic=model==='plastic',showJc=model==='jc';
  for(const el of document.querySelectorAll('#dynamicsLibraryPage [data-dyn-lib-model]')){
    const allowed=el.dataset.dynLibModel.split(' ');
    el.hidden=!allowed.includes(model);
  }
  const help=$dl('dynamicsLibraryModelHelp');
  if(help){
    help.textContent=showJc
      ?'Johnson–Cook 冲击弹塑性：σ = (A + B·εpⁿ)(1 + C·ln ε̇*)(1 − T*ᵐ)，显式碰撞直接调用 OpenCourant /MAT/PLAS_JOHNS（LAW2）。'
      :showPlastic
      ?'双线性弹塑性：由屈服应力 σy、切线模量 Et 与失效应变 εp,f 控制，适用于一般金属与抗冲击塑材碰撞仿真。'
      :'线弹性：主要用于模态分析、谐响应与线弹性瞬态时程计算，提供规范模态阻尼比 ζ 与瑞利阻尼参考频带。';
  }
  renderDynamicsComputedAndCurves();
}

function openDynamicsLibraryRecord(record){
  dynamicsLibraryId=record?.id||null;
  const r=record||{
    name:'',category:'steel',color:'#4f6f8f',source:'用户输入',notes:'',
    card:{
      model:'jc',dampingRatio:0.02,refFreq1:10,refFreq2:200,friction:0.2,
      density:7850,elasticModulus:200e9,poissonRatio:0.29,
      yieldStress:235e6,tangentModulus:1e9,hardeningCoeff:380e6,hardeningExp:0.36,
      rateCoeff:0.02,refStrainRate:1,thermalExp:1,refTemp:293,meltTemp:1793,volSpecificHeat:3.69e6,failureStrain:0.4
    }
  };
  const c=r.card;
  $dl('dynamicsLibraryTitle').textContent=record?record.name:'新建动力学材料';
  $dl('dynamicsLibraryName').value=r.name;
  $dl('dynamicsLibraryCategoryField').value=r.category;
  $dl('dynamicsLibraryModel').value=c.model||'elastic';
  $dl('dynamicsLibraryColor').value=r.color||'#4f6f8f';
  $dl('dynamicsLibrary-dampingRatio').value=dynFormatNum(c.dampingRatio??0.02,1);
  $dl('dynamicsLibrary-refFreq1').value=dynFormatNum(c.refFreq1??10,1);
  $dl('dynamicsLibrary-refFreq2').value=dynFormatNum(c.refFreq2??200,1);
  $dl('dynamicsLibrary-friction').value=dynFormatNum(c.friction,1);
  $dl('dynamicsLibrary-density').value=dynFormatNum(c.density,1);
  $dl('dynamicsLibrary-elasticModulus').value=dynFormatNum(c.elasticModulus,1e9);
  $dl('dynamicsLibrary-poissonRatio').value=dynFormatNum(c.poissonRatio,1);
  $dl('dynamicsLibrary-yieldStress').value=dynFormatNum(c.yieldStress??235e6,1e6);
  $dl('dynamicsLibrary-tangentModulus').value=dynFormatNum(c.tangentModulus??1e9,1e6);
  $dl('dynamicsLibrary-hardeningCoeff').value=dynFormatNum(c.hardeningCoeff??380e6,1e6);
  $dl('dynamicsLibrary-hardeningExp').value=dynFormatNum(c.hardeningExp??0.35,1);
  $dl('dynamicsLibrary-rateCoeff').value=dynFormatNum(c.rateCoeff??0.02,1);
  $dl('dynamicsLibrary-refStrainRate').value=dynFormatNum(c.refStrainRate??1,1);
  $dl('dynamicsLibrary-thermalExp').value=dynFormatNum(c.thermalExp??1,1);
  $dl('dynamicsLibrary-refTemp').value=dynFormatNum(c.refTemp??293,1);
  $dl('dynamicsLibrary-meltTemp').value=dynFormatNum(c.meltTemp??1793,1);
  $dl('dynamicsLibrary-volSpecificHeat').value=dynFormatNum(c.volSpecificHeat??3.69e6,1e6);
  $dl('dynamicsLibrary-failureStrain').value=dynFormatNum(c.failureStrain??0,1);
  $dl('dynamicsLibrarySource').value=r.source||'';
  $dl('dynamicsLibraryNotes').value=r.notes||'';
  updateDynamicsLibraryBoundInfo();
  updateDynamicsLibraryStorageBanner();
  dynamicsLibraryMessage('');
  syncDynamicsLibraryModel();
  renderDynamicsLibraryList();
}

function readDynamicsLibraryDraft(copy){
  const num=(id,scale=1)=>{
    const raw=$dl(id).value.trim();
    return raw===''?null:Number(raw)*scale;
  };
  const model=$dl('dynamicsLibraryModel').value;
  const card={
    model,
    dampingRatio:num('dynamicsLibrary-dampingRatio',1),
    refFreq1:num('dynamicsLibrary-refFreq1',1),
    refFreq2:num('dynamicsLibrary-refFreq2',1),
    friction:num('dynamicsLibrary-friction',1),
    density:num('dynamicsLibrary-density',1),
    elasticModulus:num('dynamicsLibrary-elasticModulus',1e9),
    poissonRatio:num('dynamicsLibrary-poissonRatio',1)
  };
  if(model==='plastic'){
    card.yieldStress=num('dynamicsLibrary-yieldStress',1e6);
    card.tangentModulus=num('dynamicsLibrary-tangentModulus',1e6);
    card.failureStrain=num('dynamicsLibrary-failureStrain',1);
  }else if(model==='jc'){
    card.yieldStress=num('dynamicsLibrary-yieldStress',1e6);
    card.hardeningCoeff=num('dynamicsLibrary-hardeningCoeff',1e6);
    card.hardeningExp=num('dynamicsLibrary-hardeningExp',1);
    card.rateCoeff=num('dynamicsLibrary-rateCoeff',1);
    card.refStrainRate=num('dynamicsLibrary-refStrainRate',1);
    card.thermalExp=num('dynamicsLibrary-thermalExp',1);
    card.refTemp=num('dynamicsLibrary-refTemp',1);
    card.meltTemp=num('dynamicsLibrary-meltTemp',1);
    card.volSpecificHeat=num('dynamicsLibrary-volSpecificHeat',1e6);
    card.failureStrain=num('dynamicsLibrary-failureStrain',1);
  }
  return DynamicsLibrary.entry({
    id:!copy&&dynamicsLibraryId?dynamicsLibraryId:`dyn-${crypto.randomUUID().slice(0,12)}`,
    name:$dl('dynamicsLibraryName').value,
    category:$dl('dynamicsLibraryCategoryField').value,
    color:$dl('dynamicsLibraryColor').value,
    source:$dl('dynamicsLibrarySource').value,
    notes:$dl('dynamicsLibraryNotes').value,
    card
  });
}

async function persistDynamicsLibrary(materials){
  const response=await fetch('./api/dynamics-materials',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({version:1,revision:dynamicsLibraryRevision,materials})
  });
  const body=await response.json().catch(()=>({}));
  if(!response.ok){
    throw Error(response.status===409?'动力学材料库已在其他窗口修改，请重新读取后再保存。':(body.error||'保存动力学材料库失败。'));
  }
  applyDynamicsMaterialLibrary(body);
  if(typeof loadMaterialLibrary==='function')await loadMaterialLibrary().catch(()=>{});
}

async function withDynamicsLibraryBusy(action){
  dynamicsLibraryBusy=true;
  const page=$dl('dynamicsLibraryPage');
  const controls=page?[...page.querySelectorAll('input,select,textarea,button')]:[];
  const previous=controls.map(c=>c.disabled);
  controls.forEach(c=>{c.disabled=true;});
  try{return await action();}
  finally{
    dynamicsLibraryBusy=false;
    controls.forEach((c,i)=>{c.disabled=previous[i];});
    updateDynamicsLibraryStorageBanner();
    renderDynamicsLibraryList();
  }
}

async function saveDynamicsLibraryDraft(copy){
  if(dynamicsLibraryBusy)return;
  try{
    const record=readDynamicsLibraryDraft(copy);
    const next=[...dynamicsMaterialLibrary.filter(m=>m.id!==record.id),record];
    await withDynamicsLibraryBusy(()=>persistDynamicsLibrary(next));
    openDynamicsLibraryRecord(dynamicsMaterialById(record.id));
    dynamicsLibraryMessage('动力学材料卡已保存到 dynamics/library.json。');
  }catch(error){dynamicsLibraryMessage(error.message);}
}

async function deleteDynamicsLibraryDraft(){
  if(!dynamicsLibraryId||dynamicsLibraryBusy)return;
  const names=dynamicsMaterialLinkedNames(dynamicsLibraryId);
  const prompt=names.length
    ?`删除所选动力学材料卡？以下基础材料的关联将被解除：${names.join('、')}`
    :'删除所选动力学材料卡？已保存的计算结果不受影响。';
  if(!window.confirm(prompt))return;
  try{
    const id=dynamicsLibraryId;
    await withDynamicsLibraryBusy(()=>persistDynamicsLibrary(dynamicsMaterialLibrary.filter(m=>m.id!==id)));
    openDynamicsLibraryRecord(dynamicsMaterialLibrary[0]||null);
    dynamicsLibraryMessage('已删除所选动力学材料卡。');
  }catch(error){dynamicsLibraryMessage(error.message);}
}

function renderDynamicsLibrary(){
  if(!$dl('dynamicsLibraryPage'))return;
  updateDynamicsLibraryStorageBanner();
  if(!dynamicsLibraryId||!dynamicsMaterialById(dynamicsLibraryId)){
    openDynamicsLibraryRecord(dynamicsMaterialLibrary[0]||null);
  }else{
    updateDynamicsLibraryBoundInfo();
    renderDynamicsLibraryList();
    renderDynamicsComputedAndCurves();
  }
}

function initializeDynamicsLibrary(){
  if(!$dl('dynamicsLibraryPage'))return;
  loadDynamicsMaterials().then(()=>{
    if(currentPageKey()==='dynamics-library')renderDynamicsLibrary();
    if(typeof renderDynamicsSetup==='function'&&currentPageKey()==='dynamics')renderDynamicsSetup();
    if(typeof renderMaterialBindings==='function'&&currentPageKey()==='material-bindings')renderMaterialBindings();
  });
  $dl('dynamicsLibraryNew').addEventListener('click',()=>openDynamicsLibraryRecord(null));
  $dl('dynamicsLibraryReload').addEventListener('click',async()=>{
    await loadDynamicsMaterials();
    renderDynamicsLibrary();
    dynamicsLibraryMessage('动力学材料库已重新读取。');
  });
  $dl('dynamicsLibraryCategory').addEventListener('change',renderDynamicsLibraryList);
  $dl('dynamicsLibrarySearch').addEventListener('input',renderDynamicsLibraryList);
  $dl('dynamicsLibraryModel').addEventListener('change',syncDynamicsLibraryModel);
  for(const id of [
    'dynamicsLibrary-dampingRatio','dynamicsLibrary-refFreq1','dynamicsLibrary-refFreq2',
    'dynamicsLibrary-density','dynamicsLibrary-elasticModulus','dynamicsLibrary-poissonRatio',
    'dynamicsLibrary-yieldStress','dynamicsLibrary-tangentModulus','dynamicsLibrary-hardeningCoeff',
    'dynamicsLibrary-hardeningExp','dynamicsLibrary-rateCoeff','dynamicsLibrary-refStrainRate',
    'dynamicsLibrary-failureStrain'
  ]){
    $dl(id)?.addEventListener('input',renderDynamicsComputedAndCurves);
  }
  $dl('dynamicsLibraryForm').addEventListener('submit',event=>{event.preventDefault();saveDynamicsLibraryDraft(false);});
  $dl('dynamicsLibraryCopy').addEventListener('click',()=>saveDynamicsLibraryDraft(true));
  $dl('dynamicsLibraryDelete').addEventListener('click',deleteDynamicsLibraryDraft);
  window.addEventListener('resize',()=>{if(currentPageKey()==='dynamics-library')renderDynamicsComputedAndCurves();});
}
