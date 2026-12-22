// Fluid material library page. Records live in fluids/library.json and are
// shared by 2D/3D FSI and Conjugate Heat Transfer (CHT / FTSI) workspaces.
let fsiLibraryId=null,fsiLibraryBusy=false;
const FSI_LIBRARY_FIELDS=[
  ['density','密度 ρ (kg/m³)','all'],
  ['viscosity','动力黏度 μ (Pa·s)','all'],
  ['specificHeat','定压比热容 cp (J/(kg·K))','optional'],
  ['thermalConductivity','导热系数 k (W/(m·K))','optional'],
  ['thermalExpansion','热膨胀系数 β (1/K，可选)','optional'],
  ['prandtlTurbulent','湍流普朗特数 Pr_t（默认 0.85）','optional'],
  ['molecularWeight','摩尔质量 M (g/mol，变密度自然对流)','optional'],
  ['gamma','比热比 γ','idealgas'],
  ['gasConstant','气体常数 R (J/(kg·K))','idealgas'],
  ['temperature','参考温度 T (K)','idealgas'],
  ['bulkModulus','体积模量 K (Pa，可留空)','optional'],
  ['soundSpeed','声速 c (m/s，可留空)','optional']
];
const $fl=id=>document.getElementById(id);
function fsiLibraryMessage(text){$fl('fsiLibraryStatus').textContent=text;}
function fsiLibraryFormatMetric(v,digits=4){
  if(v===null||v===undefined||!Number.isFinite(Number(v)))return '—';
  const n=Number(v),a=Math.abs(n);
  if(a!==0&&(a<1e-3||a>=1e5))return n.toExponential(2);
  return String(Number(n.toPrecision(digits)));
}
function renderFsiLibraryComputed(){
  const strip=$fl('fsiLibraryComputed');
  if(!strip)return;
  const raw={
    model:$fl('fsiLibraryModel')?.value||'incompressible',
    category:$fl('fsiLibraryCategoryField')?.value||'water',
    density:Number($fl('fsiLibrary-density')?.value),
    viscosity:Number($fl('fsiLibrary-viscosity')?.value),
    specificHeat:$fl('fsiLibrary-specificHeat')?.value===''?null:Number($fl('fsiLibrary-specificHeat')?.value),
    thermalConductivity:$fl('fsiLibrary-thermalConductivity')?.value===''?null:Number($fl('fsiLibrary-thermalConductivity')?.value),
    thermalExpansion:$fl('fsiLibrary-thermalExpansion')?.value===''?null:Number($fl('fsiLibrary-thermalExpansion')?.value),
    prandtlTurbulent:$fl('fsiLibrary-prandtlTurbulent')?.value===''?null:Number($fl('fsiLibrary-prandtlTurbulent')?.value),
    molecularWeight:$fl('fsiLibrary-molecularWeight')?.value===''?null:Number($fl('fsiLibrary-molecularWeight')?.value),
    gamma:$fl('fsiLibrary-gamma')?.value===''?null:Number($fl('fsiLibrary-gamma')?.value),
    gasConstant:$fl('fsiLibrary-gasConstant')?.value===''?null:Number($fl('fsiLibrary-gasConstant')?.value),
    temperature:$fl('fsiLibrary-temperature')?.value===''?null:Number($fl('fsiLibrary-temperature')?.value)
  };
  const tp=FluidLibrary.thermalProps(raw);
  const items=[
    {label:'运动黏度 ν',value:tp?.nu!=null?`${fsiLibraryFormatMetric(tp.nu,3)} m²/s`:'—'},
    {label:'热扩散率 α',value:tp?.alpha!=null?`${fsiLibraryFormatMetric(tp.alpha,3)} m²/s`:'—'},
    {label:'普朗特数 Pr',value:tp?.prandtl!=null?fsiLibraryFormatMetric(tp.prandtl,3):'—'},
    {label:'流-热共轭就绪',value:tp?.hasThermal?'✓ 已含完整热物性':'待补全 cp 与 k'}
  ];
  strip.replaceChildren(...items.map(it=>{
    const box=document.createElement('div');box.className='dyn-computed-item';
    const lbl=document.createElement('span');lbl.textContent=it.label;
    const val=document.createElement('strong');val.textContent=it.value;
    box.append(lbl,val);return box;
  }));
  const hint=$fl('fsiLibraryRegimeHint');
  if(hint)hint.textContent=tp?.regime||'填写比热容 cp 与导热系数 k 后，自动计算热扩散率 α 与普朗特数 Pr，供流-热共轭传热使用。';
}
function renderFsiLibraryList(){
  const list=$fl('fsiLibraryList');if(!list)return;
  list.replaceChildren();
  $fl('fsiLibraryCount').textContent=String(fsiFluids.length);
  const filter=$fl('fsiLibraryCategory')?.value||'all';
  const query=($fl('fsiLibrarySearch')?.value||'').trim().toLowerCase();
  let shown=0;
  for(const fluid of fsiFluids){
    if(filter!=='all'&&fluid.category!==filter)continue;
    if(query&&!fluid.name.toLowerCase().includes(query)&&!(fluid.notes||'').toLowerCase().includes(query)&&!(fluid.source||'').toLowerCase().includes(query))continue;
    shown++;
    const button=document.createElement('button');button.type='button';button.className='blast-library-item fsi-library-item';
    button.classList.toggle('active',fluid.id===fsiLibraryId);button.disabled=fsiLibraryBusy;
    const swatch=document.createElement('i');swatch.className='fsi-swatch';swatch.style.background=fluid.color;
    const name=document.createElement('strong');name.textContent=fluid.name;
    const tp=FluidLibrary.thermalProps(fluid);
    const detail=document.createElement('small');
    const parts=[fluid.model==='idealgas'?'理想气体':'不可压缩',`ρ ${fluid.density}`,`μ ${Number(fluid.viscosity).toExponential(2)}`];
    if(tp?.prandtl>0)parts.push(`Pr ${Number(tp.prandtl.toPrecision(3))}`);
    if(tp?.hasThermal)parts.push('流-热✓');
    detail.textContent=parts.join(' · ');
    button.append(swatch,name,detail);
    button.addEventListener('click',()=>openFsiLibraryRecord(fluid));
    list.append(button);
  }
  if(!shown){
    const empty=document.createElement('p');empty.className='blast-note';empty.textContent='没有符合条件的流体材料。';
    list.append(empty);
  }
}
function syncFsiLibraryModel(){
  const gas=$fl('fsiLibraryModel').value==='idealgas';
  for(const [key,,scope] of FSI_LIBRARY_FIELDS){
    const el=$fl(`fsiLibrary-${key}`);
    if(el)el.closest('label').hidden=scope==='idealgas'&&!gas;
  }
  $fl('fsiLibraryModelHelp').textContent=gas
    ?'理想气体：SU2 按可压缩 Navier–Stokes（无黏时为 Euler）方程求解，状态方程 p = ρRT；参考压力在流固耦合设置中给定，流-热共轭自动采用理想气体能量方程。'
    :'不可压缩：SU2 按常密度不可压缩 Navier–Stokes 方程求解；开启流-热共轭传热时使用 cp 与 k 求解流体能量方程与温度边界层，气体类也可开启变密度浮力自然对流。';
  renderFsiLibraryComputed();
}
function openFsiLibraryRecord(record){
  fsiLibraryId=record?.id||null;
  const r=record||{name:'',category:'water',model:'incompressible',density:1000,viscosity:0.001,specificHeat:4184,thermalConductivity:0.6,prandtlTurbulent:0.85,color:'#5aa9d6',notes:'',source:'用户输入'};
  $fl('fsiLibraryTitle').textContent=record?record.name:'新建流体';
  $fl('fsiLibraryName').value=r.name;
  $fl('fsiLibraryCategoryField').value=FluidLibrary.CATEGORIES.includes(r.category)?r.category:'water';
  $fl('fsiLibraryModel').value=r.model;
  for(const [key] of FSI_LIBRARY_FIELDS){
    const el=$fl(`fsiLibrary-${key}`);
    if(!el)continue;
    el.value=r[key]??(key==='gamma'?1.4:key==='gasConstant'?287.058:key==='temperature'?293.15:key==='prandtlTurbulent'?0.85:'');
  }
  $fl('fsiLibraryColor').value=r.color||'#5aa9d6';
  $fl('fsiLibrarySource').value=r.source||'';
  $fl('fsiLibraryNotes').value=r.notes||'';
  $fl('fsiLibraryDelete').disabled=!record;
  fsiLibraryMessage('');syncFsiLibraryModel();renderFsiLibraryList();
  if(typeof refreshPreflight==='function')refreshPreflight('fsi-library');
}
function readFsiLibraryDraft(copy){
  const raw={id:!copy&&fsiLibraryId?fsiLibraryId:`fluid-${crypto.randomUUID()}`,name:$fl('fsiLibraryName').value,
    category:$fl('fsiLibraryCategoryField').value,model:$fl('fsiLibraryModel').value,color:$fl('fsiLibraryColor').value,
    source:$fl('fsiLibrarySource').value,notes:$fl('fsiLibraryNotes').value};
  for(const [key,,scope] of FSI_LIBRARY_FIELDS){
    const input=$fl(`fsiLibrary-${key}`);
    if(!input)continue;
    const value=input.value.trim();
    if(scope==='idealgas'&&raw.model!=='idealgas')continue;
    raw[key]=value===''?null:Number(value);
  }
  try{return FluidLibrary.entry(raw);}
  catch(error){
    const field=String(error.message).match(/parameter: (\w+)/)?.[1];
    const label=FSI_LIBRARY_FIELDS.find(([key])=>key===field)?.[1];
    throw Error(label?`“${label}”输入无效。`:'请填写流体名称和有效参数。');
  }
}
async function persistFsiLibrary(fluids){
  const response=await fetch('/api/fluids',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({version:1,revision:fsiFluidRevision,fluids})});
  const body=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(response.status===409?'流体材料库已在其他窗口修改，请重新读取后再保存。':(body.error||'保存流体材料库失败。'));
  fsiFluids=body.fluids;fsiFluidRevision=body.revision;
  renderFsiFluidSelect();window.dispatchEvent(new Event('tensora-fsi-fluids-changed'));
}
async function withFsiLibraryBusy(action){
  fsiLibraryBusy=true;
  const controls=[...$fl('fsiLibraryPage').querySelectorAll('input,select,textarea,button')];
  const previous=controls.map(control=>control.disabled);controls.forEach(control=>{control.disabled=true;});
  try{return await action();}finally{fsiLibraryBusy=false;controls.forEach((control,i)=>{control.disabled=previous[i];});renderFsiLibraryList();}
}
async function saveFsiLibraryDraft(copy){
  if(fsiLibraryBusy)return;
  try{
    const record=readFsiLibraryDraft(copy);
    await withFsiLibraryBusy(()=>persistFsiLibrary([...fsiFluids.filter(f=>f.id!==record.id),record]));
    openFsiLibraryRecord(fsiFluids.find(f=>f.id===record.id));fsiLibraryMessage('流体已保存到流体材料库。');
  }catch(error){fsiLibraryMessage(error.message);}
}
async function deleteFsiLibraryDraft(){
  if(!fsiLibraryId||fsiLibraryBusy)return;
  if(!window.confirm('删除所选流体？已保存的计算结果不受影响。'))return;
  try{
    const id=fsiLibraryId;
    await withFsiLibraryBusy(()=>persistFsiLibrary(fsiFluids.filter(f=>f.id!==id)));
    if(fsiState().fluidId===id)fsiState().fluidId=null;
    openFsiLibraryRecord(fsiFluids[0]||null);fsiLibraryMessage('已删除所选流体。');
  }catch(error){fsiLibraryMessage(error.message);}
}
function renderFsiLibrary(){
  if(!fsiLibraryId||!fsiFluids.some(f=>f.id===fsiLibraryId))openFsiLibraryRecord(fsiFluids.find(f=>f.id===fsiState().fluidId)||fsiFluids[0]||null);
  else renderFsiLibraryList();
}
function initializeFsiLibrary(){
  $fl('fsiLibraryNew').addEventListener('click',()=>openFsiLibraryRecord(null));
  $fl('fsiLibraryReload').addEventListener('click',async()=>{await loadFsiFluids();renderFsiLibrary();fsiLibraryMessage('流体材料库已重新读取。');});
  $fl('fsiLibraryCategory').addEventListener('change',renderFsiLibraryList);
  $fl('fsiLibrarySearch')?.addEventListener('input',renderFsiLibraryList);
  $fl('fsiLibraryModel').addEventListener('change',()=>{
    syncFsiLibraryModel();
    if($fl('fsiLibraryModel').value==='idealgas')$fl('fsiLibraryCategoryField').value='gas';
  });
  for(const [key] of FSI_LIBRARY_FIELDS){
    $fl(`fsiLibrary-${key}`)?.addEventListener('input',renderFsiLibraryComputed);
  }
  $fl('fsiLibraryForm').addEventListener('submit',event=>{event.preventDefault();saveFsiLibraryDraft(false);});
  $fl('fsiLibraryCopy').addEventListener('click',()=>saveFsiLibraryDraft(true));
  $fl('fsiLibraryDelete').addEventListener('click',deleteFsiLibraryDraft);
  $fl('fsiLibraryApply').addEventListener('click',()=>{
    if(!fsiLibraryId){fsiLibraryMessage('请先保存流体，再应用到流固耦合设置。');return;}
    fsiState().fluidId=fsiLibraryId;
    window.dispatchEvent(new CustomEvent('tensora-fsi-fluid-selected',{detail:{id:fsiLibraryId}}));
    renderFsiFluidSelect();setPage('fsi');
  });
}
