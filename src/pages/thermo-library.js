// Dedicated thermo-mechanical specialty material card library page.
// Records persist in thermals/library.json via /api/thermo-materials and can
// be bound to base materials in Material Bindings or selected directly in
// both 2D and 3D thermo-mechanical setups.
let thermoMaterialLibrary=[];
let thermoLibraryRevision=0;
let thermoLibraryId=null;
let thermoLibraryBusy=false;
let thermoLibraryTempRows=[];
let thermoStorageConnected=false;

const $tl=id=>document.getElementById(id);

function thermoMaterialById(id){
  return id?thermoMaterialLibrary.find(entry=>entry.id===id)||null:null;
}
function linkedThermoMaterial(materialId){
  const id=typeof materialById==='function'?materialById(materialId)?.thermoMaterialId:null;
  return thermoMaterialById(id);
}
function thermoMaterialLinkedNames(cardId){
  if(typeof materialLibrary==='undefined')return [];
  return materialLibrary.filter(m=>m.thermoMaterialIds?.includes(cardId)).map(m=>m.name);
}

window.tensoraThermoMaterials={
  list:()=>thermoMaterialLibrary,
  byId:thermoMaterialById,
  linked:linkedThermoMaterial,
  reload:()=>loadThermoMaterials()
};

function applyThermoMaterialLibrary(payload){
  const norm=ThermoLibrary.normalize(payload);
  thermoMaterialLibrary=norm.materials;
  thermoLibraryRevision=norm.revision;
  window.dispatchEvent(new Event('tensora-thermo-materials-changed'));
}

async function loadThermoMaterials(){
  try{
    const response=await fetch('./api/thermo-materials',{cache:'no-store'});
    if(response.ok){thermoStorageConnected=true;applyThermoMaterialLibrary(await response.json());return;}
  }catch{/* fall through to static JSON / embedded mirror */}
  thermoStorageConnected=false;
  try{
    const response=await fetch('./thermals/library.json',{cache:'no-store'});
    if(response.ok){applyThermoMaterialLibrary(await response.json());return;}
  }catch{/* fall through to embedded mirror */}
  if(window.THERMO_MATERIAL_LIBRARY){
    try{applyThermoMaterialLibrary(window.THERMO_MATERIAL_LIBRARY);}catch{/* ignore */}
  }
}

function updateThermoLibraryStorageBanner(){
  const el=$tl('thermoLibraryStorage');
  if(!el)return;
  el.hidden=thermoStorageConnected;
  el.textContent=thermoStorageConnected?'':'当前为静态只读模式（未连接本地服务 /api/thermo-materials），可浏览全部预设参数但暂无法写回文件。';
  const save=$tl('thermoLibrarySave'),copy=$tl('thermoLibraryCopy'),del=$tl('thermoLibraryDelete');
  if(save)save.disabled=thermoLibraryBusy||!thermoStorageConnected;
  if(copy)copy.disabled=thermoLibraryBusy||!thermoStorageConnected;
  if(del)del.disabled=thermoLibraryBusy||!thermoStorageConnected||!thermoLibraryId;
}

function updateThermoLibraryBoundInfo(){
  const boundEl=$tl('thermoLibraryBoundInfo');
  if(!boundEl)return;
  const names=thermoLibraryId?thermoMaterialLinkedNames(thermoLibraryId):[];
  boundEl.textContent=names.length?`已关联基础材料：${names.join('、')}`:'暂未关联基础材料，可在“材料绑定”页关联，或在热力耦合设置中直接选用。';
}

function thermoLibraryMessage(text){
  const el=$tl('thermoLibraryStatus');
  if(el)el.textContent=text;
}

function renderThermoLibraryList(){
  const list=$tl('thermoLibraryList');
  if(!list)return;
  list.replaceChildren();
  const countEl=$tl('thermoLibraryCount');
  if(countEl)countEl.textContent=String(thermoMaterialLibrary.length);
  const category=$tl('thermoLibraryCategory')?.value||'all';
  const query=($tl('thermoLibrarySearch')?.value||'').trim().toLowerCase();
  let shown=0;
  for(const item of thermoMaterialLibrary){
    if(category!=='all'&&item.category!==category)continue;
    if(query&&!item.name.toLowerCase().includes(query)&&!item.source.toLowerCase().includes(query)&&!item.notes.toLowerCase().includes(query))continue;
    shown++;
    const button=document.createElement('button');
    button.type='button';
    button.className='blast-library-item thermo-library-item';
    button.classList.toggle('active',item.id===thermoLibraryId);
    button.disabled=thermoLibraryBusy;
    const swatch=document.createElement('i');
    swatch.className='fsi-swatch';
    swatch.style.background=item.color;
    const name=document.createElement('strong');
    name.textContent=item.name;
    const detail=document.createElement('small');
    const boundCount=thermoMaterialLinkedNames(item.id).length;
    detail.textContent=ThermoLibrary.describe(item)+(boundCount?` · 已关联 ${boundCount} 种基础材料`:'');
    button.append(swatch,name,detail);
    button.addEventListener('click',()=>openThermoLibraryRecord(item));
    list.append(button);
  }
  if(!shown){
    const empty=document.createElement('p');
    empty.className='blast-note';
    empty.textContent='没有符合条件的热力材料卡。';
    list.append(empty);
  }
}

function syncThermoLibraryModel(){
  const plastic=$tl('thermoLibraryModel')?.value==='plastic';
  for(const id of ['thermoLibrary-yieldStress','thermoLibrary-tangentModulus','thermoLibrary-inelasticHeatFraction']){
    const el=$tl(id)?.closest('label');
    if(el)el.hidden=!plastic;
  }
  const help=$tl('thermoLibraryModelHelp');
  if(help){
    help.textContent=plastic
      ?'J2 热弹塑性：支持常温及多温度点屈服强度 σy(T)、切线模量 Et(T) 软化与塑性生热（CalculiX 2.22）。'
      :'热弹性：包含导热系数 k(T)、比热容 cp(T)、线膨胀系数 α(T) 与弹性模量 E(T) 随温度变化。';
  }
  renderThermoLibraryTempTable();
  renderThermoLibraryCurve();
}

function formatNum(v,scale=1){
  if(v===null||v===undefined||!Number.isFinite(Number(v)))return '';
  return String(Number((Number(v)/scale).toPrecision(6)));
}

function renderThermoLibraryTempTable(){
  const tbody=$tl('thermoLibraryTempTableBody');
  if(!tbody)return;
  const plastic=$tl('thermoLibraryModel')?.value==='plastic';
  tbody.replaceChildren();
  if(!thermoLibraryTempRows.length){
    const tr=document.createElement('tr');
    const td=document.createElement('td');
    td.colSpan=9;
    td.className='thermo-table-empty';
    td.textContent='当前为常物性（无温变表）。点击“+ 添加温度点”可定义随温度变化的 k(T)、cp(T)、α(T)、E(T) 与 σy(T)。';
    tr.append(td);
    tbody.append(tr);
    return;
  }
  const cols=[
    ['temp',1],['thermalConductivity',1],['specificHeat',1],['thermalExpansion',1e-6],
    ['elasticModulus',1e9],['poissonRatio',1],['yieldStress',1e6],['tangentModulus',1e6]
  ];
  thermoLibraryTempRows.forEach((row,idx)=>{
    const tr=document.createElement('tr');
    for(const [key,scale] of cols){
      const td=document.createElement('td');
      const input=document.createElement('input');
      input.type='number';input.step='any';
      input.value=formatNum(row[key],scale);
      if(!plastic&&(key==='yieldStress'||key==='tangentModulus'))input.disabled=true;
      input.addEventListener('input',()=>{
        const raw=input.value.trim();
        row[key]=raw===''?null:Number(raw)*scale;
        renderThermoLibraryCurve();
      });
      td.append(input);
      tr.append(td);
    }
    const act=document.createElement('td');
    const del=document.createElement('button');
    del.type='button';del.className='thermo-row-del';del.textContent='×';del.title='删除该温度点';
    del.addEventListener('click',()=>{
      thermoLibraryTempRows.splice(idx,1);
      renderThermoLibraryTempTable();
      renderThermoLibraryCurve();
    });
    act.append(del);
    tr.append(act);
    tbody.append(tr);
  });
}

function renderThermoLibraryCurve(){
  const canvas=$tl('thermoLibraryCurveCanvas');
  if(!canvas)return;
  const rect=canvas.getBoundingClientRect();
  if(!rect.width||!rect.height)return;
  const dpr=window.devicePixelRatio||1,w=rect.width,h=rect.height;
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  const ctx=canvas.getContext('2d');
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.fillStyle='#f8fbfc';ctx.fillRect(0,0,w,h);

  const valid=thermoLibraryTempRows
    .filter(r=>Number.isFinite(Number(r.temp)))
    .map(r=>({...r,temp:Number(r.temp)}))
    .sort((a,b)=>a.temp-b.temp);
  if(valid.length<2){
    ctx.fillStyle='#64748b';ctx.font='12px "Microsoft YaHei",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText('添加至少 2 个温度点后可实时预览温变趋势曲线（归一化相对常温比值）',w/2,h/2);
    return;
  }

  const seriesSpec=[
    {key:'thermalConductivity',label:'k(T)/k₀',color:'#d97706'},
    {key:'specificHeat',label:'cp(T)/cp₀',color:'#7c3aed'},
    {key:'elasticModulus',label:'E(T)/E₀',color:'#1f4e79'},
    {key:'yieldStress',label:'σy(T)/σy₀',color:'#c0392b'},
    {key:'thermalExpansion',label:'α(T)/α₀',color:'#0f766e'}
  ];
  const plastic=$tl('thermoLibraryModel')?.value==='plastic';
  const series=[];
  let ymin=0,ymax=1.2;
  for(const sp of seriesSpec){
    if(sp.key==='yieldStress'&&!plastic)continue;
    const pts=valid.filter(r=>Number.isFinite(r[sp.key])&&Math.abs(r[sp.key])>0).map(r=>[r.temp,r[sp.key]]);
    if(pts.length<2)continue;
    const base=pts[0][1];
    const normPts=pts.map(([t,v])=>{const r=v/base;if(r>ymax)ymax=r;if(r<ymin)ymin=r;return [t,r];});
    series.push({...sp,pts:normPts});
  }
  if(!series.length){
    ctx.fillStyle='#64748b';ctx.font='12px "Microsoft YaHei",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText('请在温变表中填写至少 2 个温度点的有效物性值以预览趋势曲线',w/2,h/2);
    return;
  }

  const pad={l:42,r:16,t:24,b:28},pw=w-pad.l-pad.r,ph=h-pad.t-pad.b;
  const tmin=valid[0].temp,tmax=Math.max(valid.at(-1).temp,tmin+1);
  ymax=Math.ceil(ymax*5)/5;
  ymin=ymin<0?Math.floor(ymin*5)/5:0;
  const spanY=Math.max(ymax-ymin,0.2);
  const xOf=t=>pad.l+(t-tmin)/(tmax-tmin)*pw;
  const yOf=v=>pad.t+ph-Math.max(0,Math.min(1,(v-ymin)/spanY))*ph;

  // Grid + reference y=1 line
  ctx.strokeStyle='#e2e8f0';ctx.lineWidth=1;
  for(let k=0;k<=4;k++){
    const v=ymin+spanY*k/4,py=yOf(v);
    ctx.beginPath();ctx.moveTo(pad.l,py);ctx.lineTo(w-pad.r,py);ctx.stroke();
    ctx.fillStyle='#64748b';ctx.font='10.5px Segoe UI,sans-serif';ctx.textAlign='right';ctx.textBaseline='middle';
    ctx.fillText(v.toFixed(1),pad.l-6,py);
  }
  const py1=yOf(1);
  ctx.strokeStyle='#94a3b8';ctx.setLineDash([4,3]);
  ctx.beginPath();ctx.moveTo(pad.l,py1);ctx.lineTo(w-pad.r,py1);ctx.stroke();ctx.setLineDash([]);
  ctx.strokeStyle='#334155';ctx.lineWidth=1.2;
  ctx.beginPath();ctx.moveTo(pad.l,pad.t);ctx.lineTo(pad.l,pad.t+ph);ctx.lineTo(w-pad.r,pad.t+ph);ctx.stroke();

  // X ticks
  ctx.fillStyle='#64748b';ctx.font='10.5px Segoe UI,sans-serif';ctx.textAlign='center';ctx.textBaseline='top';
  for(let k=0;k<=4;k++){
    const t=tmin+(tmax-tmin)*k/4;
    ctx.fillText(`${Math.round(t)}°C`,xOf(t),pad.t+ph+6);
  }

  // Draw curves + legend
  let lx=pad.l+4;
  for(const s of series){
    ctx.strokeStyle=s.color;ctx.lineWidth=2;
    ctx.beginPath();
    s.pts.forEach(([t,v],i)=>{const x=xOf(t),y=yOf(v);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);});
    ctx.stroke();
    ctx.fillStyle=s.color;
    for(const [t,v] of s.pts){ctx.beginPath();ctx.arc(xOf(t),yOf(v),2.8,0,Math.PI*2);ctx.fill();}
    ctx.fillRect(lx,8,12,3);
    ctx.fillStyle='#1e293b';ctx.font='600 11px Segoe UI,Microsoft YaHei,sans-serif';ctx.textAlign='left';ctx.textBaseline='middle';
    ctx.fillText(s.label,lx+16,9.5);
    lx+=ctx.measureText(s.label).width+30;
  }
}

function openThermoLibraryRecord(record){
  thermoLibraryId=record?.id||null;
  const r=record||{
    name:'',category:'metal',color:'#5b7b9a',source:'用户输入',notes:'',
    card:{model:'elastic',thermalConductivity:50,specificHeat:460,thermalExpansion:12e-6,emissivity:0.7,maxTemp:600,density:7850,elasticModulus:200e9,poissonRatio:0.3,yieldStress:235e6,tangentModulus:1e9,inelasticHeatFraction:0.9,tempTable:[]}
  };
  const c=r.card;
  $tl('thermoLibraryTitle').textContent=record?record.name:'新建热力材料';
  $tl('thermoLibraryName').value=r.name;
  $tl('thermoLibraryCategoryField').value=r.category;
  $tl('thermoLibraryModel').value=c.model||'elastic';
  $tl('thermoLibraryColor').value=r.color||'#5b7b9a';
  $tl('thermoLibrary-thermalConductivity').value=formatNum(c.thermalConductivity,1);
  $tl('thermoLibrary-specificHeat').value=formatNum(c.specificHeat,1);
  $tl('thermoLibrary-thermalExpansion').value=formatNum(c.thermalExpansion,1e-6);
  $tl('thermoLibrary-emissivity').value=formatNum(c.emissivity??0.7,1);
  $tl('thermoLibrary-maxTemp').value=formatNum(c.maxTemp,1);
  $tl('thermoLibrary-density').value=formatNum(c.density,1);
  $tl('thermoLibrary-elasticModulus').value=formatNum(c.elasticModulus,1e9);
  $tl('thermoLibrary-poissonRatio').value=formatNum(c.poissonRatio,1);
  $tl('thermoLibrary-yieldStress').value=formatNum(c.yieldStress??235e6,1e6);
  $tl('thermoLibrary-tangentModulus').value=formatNum(c.tangentModulus??0,1e6);
  $tl('thermoLibrary-inelasticHeatFraction').value=formatNum(c.inelasticHeatFraction??0.9,1);
  $tl('thermoLibrarySource').value=r.source||'';
  $tl('thermoLibraryNotes').value=r.notes||'';
  thermoLibraryTempRows=(c.tempTable||[]).map(row=>({...row}));
  updateThermoLibraryBoundInfo();
  updateThermoLibraryStorageBanner();
  thermoLibraryMessage('');
  syncThermoLibraryModel();
  renderThermoLibraryList();
}

function readThermoLibraryDraft(copy){
  const numField=(id,scale=1)=>{
    const raw=$tl(id).value.trim();
    return raw===''?null:Number(raw)*scale;
  };
  const model=$tl('thermoLibraryModel').value;
  const card={
    model,
    thermalConductivity:numField('thermoLibrary-thermalConductivity',1),
    specificHeat:numField('thermoLibrary-specificHeat',1),
    thermalExpansion:numField('thermoLibrary-thermalExpansion',1e-6),
    emissivity:numField('thermoLibrary-emissivity',1),
    maxTemp:numField('thermoLibrary-maxTemp',1),
    density:numField('thermoLibrary-density',1),
    elasticModulus:numField('thermoLibrary-elasticModulus',1e9),
    poissonRatio:numField('thermoLibrary-poissonRatio',1),
    tempTable:thermoLibraryTempRows.filter(r=>r.temp!==null&&r.temp!==undefined&&r.temp!=='').map(r=>{
      const out={temp:r.temp};
      for(const k of ['thermalConductivity','specificHeat','thermalExpansion','elasticModulus','poissonRatio']){
        if(r[k]!==null&&r[k]!==undefined&&r[k]!=='')out[k]=r[k];
      }
      if(model==='plastic'){
        for(const k of ['yieldStress','tangentModulus']){
          if(r[k]!==null&&r[k]!==undefined&&r[k]!=='')out[k]=r[k];
        }
      }
      return out;
    })
  };
  if(model==='plastic'){
    card.yieldStress=numField('thermoLibrary-yieldStress',1e6);
    card.tangentModulus=numField('thermoLibrary-tangentModulus',1e6);
    card.inelasticHeatFraction=numField('thermoLibrary-inelasticHeatFraction',1);
  }
  return ThermoLibrary.entry({
    id:!copy&&thermoLibraryId?thermoLibraryId:`thermo-${crypto.randomUUID().slice(0,12)}`,
    name:$tl('thermoLibraryName').value,
    category:$tl('thermoLibraryCategoryField').value,
    color:$tl('thermoLibraryColor').value,
    source:$tl('thermoLibrarySource').value,
    notes:$tl('thermoLibraryNotes').value,
    card
  });
}

async function persistThermoLibrary(materials){
  const response=await fetch('./api/thermo-materials',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({version:1,revision:thermoLibraryRevision,materials})
  });
  const body=await response.json().catch(()=>({}));
  if(!response.ok){
    throw Error(response.status===409?'热力材料库已在其他窗口修改，请重新读取后再保存。':(body.error||'保存热力材料库失败。'));
  }
  applyThermoMaterialLibrary(body);
  if(typeof loadMaterialLibrary==='function')await loadMaterialLibrary().catch(()=>{});
}

async function withThermoLibraryBusy(action){
  thermoLibraryBusy=true;
  const page=$tl('thermoLibraryPage');
  const controls=page?[...page.querySelectorAll('input,select,textarea,button')]:[];
  const previous=controls.map(c=>c.disabled);
  controls.forEach(c=>{c.disabled=true;});
  try{return await action();}
  finally{
    thermoLibraryBusy=false;
    controls.forEach((c,i)=>{c.disabled=previous[i];});
    updateThermoLibraryStorageBanner();
    renderThermoLibraryList();
  }
}

async function saveThermoLibraryDraft(copy){
  if(thermoLibraryBusy)return;
  try{
    const record=readThermoLibraryDraft(copy);
    const next=[...thermoMaterialLibrary.filter(m=>m.id!==record.id),record];
    await withThermoLibraryBusy(()=>persistThermoLibrary(next));
    openThermoLibraryRecord(thermoMaterialById(record.id));
    thermoLibraryMessage('热力材料卡已保存到 thermals/library.json。');
  }catch(error){thermoLibraryMessage(error.message);}
}

async function deleteThermoLibraryDraft(){
  if(!thermoLibraryId||thermoLibraryBusy)return;
  const names=thermoMaterialLinkedNames(thermoLibraryId);
  const prompt=names.length
    ?`删除所选热力材料卡？以下基础材料的关联将被解除：${names.join('、')}`
    :'删除所选热力材料卡？已保存的计算结果不受影响。';
  if(!window.confirm(prompt))return;
  try{
    const id=thermoLibraryId;
    await withThermoLibraryBusy(()=>persistThermoLibrary(thermoMaterialLibrary.filter(m=>m.id!==id)));
    openThermoLibraryRecord(thermoMaterialLibrary[0]||null);
    thermoLibraryMessage('已删除所选热力材料卡。');
  }catch(error){thermoLibraryMessage(error.message);}
}

function renderThermoLibrary(){
  if(!$tl('thermoLibraryPage'))return;
  updateThermoLibraryStorageBanner();
  if(!thermoLibraryId||!thermoMaterialById(thermoLibraryId)){
    openThermoLibraryRecord(thermoMaterialLibrary[0]||null);
  }else{
    updateThermoLibraryBoundInfo();
    renderThermoLibraryList();
    renderThermoLibraryCurve();
  }
}

function initializeThermoLibrary(){
  if(!$tl('thermoLibraryPage'))return;
  loadThermoMaterials().then(()=>{
    if(currentPageKey()==='thermo-library')renderThermoLibrary();
    if(typeof renderThermoSetup==='function'&&currentPageKey()==='thermo')renderThermoSetup();
    if(typeof renderMaterialBindings==='function'&&currentPageKey()==='material-bindings')renderMaterialBindings();
  });
  $tl('thermoLibraryNew').addEventListener('click',()=>openThermoLibraryRecord(null));
  $tl('thermoLibraryReload').addEventListener('click',async()=>{
    await loadThermoMaterials();
    renderThermoLibrary();
    thermoLibraryMessage('热力材料库已重新读取。');
  });
  $tl('thermoLibraryCategory').addEventListener('change',renderThermoLibraryList);
  $tl('thermoLibrarySearch').addEventListener('input',renderThermoLibraryList);
  $tl('thermoLibraryModel').addEventListener('change',syncThermoLibraryModel);
  $tl('thermoLibraryAddRow').addEventListener('click',()=>{
    const last=thermoLibraryTempRows.at(-1);
    const nextTemp=last&&Number.isFinite(Number(last.temp))?Number(last.temp)+100:(thermoLibraryTempRows.length?200:20);
    thermoLibraryTempRows.push({
      temp:nextTemp,
      thermalConductivity:last?.thermalConductivity??(Number($tl('thermoLibrary-thermalConductivity').value)||null),
      specificHeat:last?.specificHeat??(Number($tl('thermoLibrary-specificHeat').value)||null),
      thermalExpansion:last?.thermalExpansion??((Number($tl('thermoLibrary-thermalExpansion').value)||0)*1e-6||null),
      elasticModulus:last?.elasticModulus??((Number($tl('thermoLibrary-elasticModulus').value)||0)*1e9||null),
      poissonRatio:last?.poissonRatio??(Number($tl('thermoLibrary-poissonRatio').value)||null),
      yieldStress:last?.yieldStress??((Number($tl('thermoLibrary-yieldStress').value)||0)*1e6||null),
      tangentModulus:last?.tangentModulus??((Number($tl('thermoLibrary-tangentModulus').value)||0)*1e6)
    });
    renderThermoLibraryTempTable();
    renderThermoLibraryCurve();
  });
  $tl('thermoLibraryClearRows').addEventListener('click',()=>{
    thermoLibraryTempRows=[];
    renderThermoLibraryTempTable();
    renderThermoLibraryCurve();
  });
  $tl('thermoLibraryForm').addEventListener('submit',event=>{event.preventDefault();saveThermoLibraryDraft(false);});
  $tl('thermoLibraryCopy').addEventListener('click',()=>saveThermoLibraryDraft(true));
  $tl('thermoLibraryDelete').addEventListener('click',deleteThermoLibraryDraft);
  window.addEventListener('resize',()=>{if(currentPageKey()==='thermo-library')renderThermoLibraryCurve();});
}
