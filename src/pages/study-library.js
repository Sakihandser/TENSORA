// Material libraries of the study modules (buckling, creep, fatigue, topology, seepage,
// electromagnetics, acoustics). One page serves all of them: its form is generated from the
// `material` and `card` fields of StudyRegistry. Data: studies/materials/<module>/library.json.
(function(){
  'use strict';
  const R=window.StudyRegistry,M=window.StudyMaterials,{L,h}=window.StudyUI,$=id=>document.getElementById(id);
  const libraries={},selected={},openLibrary=id=>typeof setPage==='function'&&setPage(R.libraryPage(id));
  let connected=false,moduleId=null,draft=null,busy=false,category='all',query='',message='';

  // ------------------------------------------------------------ data
  const list=id=>libraries[id]?.materials||[];
  const byId=(id,cardId)=>list(id).find(card=>card.id===cardId)||null;
  const bindable=id=>M.bindable(id,list(id));
  const base=materialId=>typeof materialById==='function'?materialById(materialId):null;
  // Card bound to a base material and switched on for calculation.
  const active=(id,materialId)=>byId(id,base(materialId)?.[M.bindingKeys(id).active]);
  const owners=(id,cardId)=>(typeof materialLibrary==='undefined'?[]:materialLibrary).filter(m=>m[M.bindingKeys(id).list]?.includes(cardId));
  const english=()=>window.femI18n?.language==='en';
  const cardName=card=>english()&&card.nameEn||card.name,cardNotes=card=>english()&&card.notesEn||card.notes,cardSource=card=>english()&&card.sourceEn||card.source;
  const describe=(id,card,options={})=>M.describe(id,card,{language:english()?1:0,...options});
  const categoryName=(id,key)=>{const c=R.get(id).categories.find(entry=>entry[0]===key);return c?L(c[1],c[2]):key;};

  function adopt(id,raw){
    libraries[id]=M.normalize(id,raw);
    // Card names keep their English in the library, so lists elsewhere are translated too.
    window.femI18n?.extend?.(Object.fromEntries(libraries[id].materials.filter(c=>c.nameEn).map(c=>[c.name,c.nameEn])));
  }
  const announce=id=>window.dispatchEvent(new CustomEvent('tensora-study-materials-changed',{detail:{module:id}}));
  async function load(){
    let source=window.STUDY_MATERIAL_LIBRARIES||{};
    connected=false;
    try{
      const response=await fetch('./api/study-materials',{cache:'no-store'});
      if(response.ok){source=(await response.json()).libraries;connected=true;}
    }catch{/* page opened without the server: read-only copy */}
    for(const id of R.LIBRARY_IDS)try{adopt(id,source[id]);}catch(error){console.warn('Study material library',id,error);libraries[id]??=M.normalize(id,null);}
    announce(null);
  }

  // ------------------------------------------------------------ list
  const visible=()=>$('studyLibraryPage')?.hidden===false;
  const status=text=>{message=text;const el=$('studyLibraryStatus');if(el)el.textContent=text;};
  function renderList(){
    const host=$('studyLibraryList');if(!host)return;
    const all=list(moduleId),words=query.trim().toLowerCase();
    const shown=all.filter(c=>(category==='all'||c.category===category)&&(!words||[c.name,c.nameEn,c.source,c.sourceEn,c.notes,c.notesEn].some(t=>String(t||'').toLowerCase().includes(words))));
    $('studyLibraryCount').textContent=shown.length===all.length?String(all.length):`${shown.length}/${all.length}`;
    host.replaceChildren(...shown.map(card=>{
      const bound=owners(moduleId,card.id).length;
      return h(`button.blast-library-item.thermo-library-item${card.id===selected[moduleId]?'.active':''}`,{type:'button',disabled:busy,data:{cardId:card.id},on:{click:()=>open(card)}},
        h('i.fsi-swatch',{style:{background:card.color}}),h('strong',{},cardName(card)),
        h('small',{},describe(moduleId,card),bound?L(` · 已绑定 ${bound} 种基础材料`,` · bound to ${bound} base material(s)`):''));
    }));
    if(!shown.length)host.append(h('p.blast-note',{},all.length?L('没有符合条件的材料卡。','No matching material cards.'):L('该专业材料库暂无材料卡。','This library has no material cards.')));
  }

  // ------------------------------------------------------------ editor
  const blankCard=()=>({id:null,name:'',category:R.get(moduleId).categories[0][0],color:R.get(moduleId).color,basis:'user',source:'',sourceUrl:'',notes:'',values:{}});
  function open(card,note=''){
    selected[moduleId]=card?.id||null;
    draft=structuredClone(card||blankCard());
    // Texts are edited in the interface language; untouched ones keep both languages.
    draft.shown={name:card?cardName(card):'',notes:card?cardNotes(card):'',source:card?cardSource(card):''};
    renderEditor();renderList();status(note);
  }
  const textField=(label,props,{wide=false,area=false}={})=>h(`label.material-field${wide?'.wide':''}`,{},h('span',{},label),area?h('textarea',{rows:'4',...props}):h('input',{type:'text',...props}));
  function numberField(field){
    const label=L(field.label)+(field.unit?` (${field.unit==='次'?L('次','cycles'):field.unit})`:'');
    return h('label.material-field',{},h('span',{},label),h('input',{type:'number',step:'any',id:`studyCard-${field.key}`,value:draft.values[field.key]??'',placeholder:L('未给定','Not given'),
      on:{input:e=>{if(e.target.value.trim()==='')delete draft.values[field.key];else draft.values[field.key]=Number(e.target.value);}}}));
  }
  function renderEditor(){
    const m=R.get(moduleId),fields=R.cardFields(moduleId,draft.category),study=new Set((m.material||[]).map(f=>f.key));
    const main=fields.filter(f=>study.has(f.key)||(m.unboundCategories||[]).includes(draft.category)),extra=fields.filter(f=>!main.includes(f));
    const card=draft.id?byId(moduleId,draft.id):null,bound=card?owners(moduleId,card.id):[],locked=!connected||busy;
    const unbound=(m.unboundCategories||[]).includes(draft.category);
    $('studyLibraryForm').replaceChildren(...[
      h('div.form-heading',{},h('div',{},h('span',{},L(`${m.name[0]}专业材料卡`,`${m.name[1]} material card`)),h('h2',{},card?cardName(card):L('新建材料卡','New material card'))),
        h('div.blast-heading-actions',{},h('button',{type:'button',on:{click:()=>{if(!unbound&&typeof materialBindingState!=='undefined')materialBindingState.library=moduleId;setPage('material-bindings');}}},L('管理材料绑定 →','Material bindings →')),
          h('button',{type:'button',on:{click:back}},L('返回计算设置','Back to setup')))),
      connected?null:h('p.blast-note',{},L('当前未连接本地服务，材料库为只读。','The local service is not connected; the library is read-only.')),
      h('p.thermo-bound-info',{},unbound?L('传声介质在计算参数中直接选用，无需绑定基础材料。','Acoustic media are selected in the calculation settings and need no binding.')
        :bound.length?`${L('已绑定基础材料：','Bound base materials: ')}${bound.map(b=>window.uiText?.(b.name)??b.name).join(L('、',', '))}`:L('尚未绑定基础材料；可在“材料绑定”页建立绑定，或在计算设置中直接选用。','Not bound to a base material yet. Bind it on the Material bindings page or select it in the calculation setup.')),
      h('div.material-form-grid',{},
        textField(L('材料名称','Material name'),{id:'studyCardName',value:draft.shown.name,maxLength:160,required:true,on:{input:e=>{draft.shown.name=e.target.value;}}},{wide:true}),
        h('label.material-field',{},h('span',{},L('材料类别','Category')),(()=>{
          const select=h('select',{id:'studyCardCategory',on:{change:e=>{draft.category=e.target.value;renderEditor();}}},m.categories.map(c=>new Option(L(c[1],c[2]),c[0])));
          select.value=draft.category;return select;})()),
        h('label.material-field',{},h('span',{},L('显示颜色','Colour')),h('input',{type:'color',value:draft.color,on:{input:e=>{draft.color=e.target.value;}}}))),
      h('h3.study-library-heading',{},L('专业计算参数','Module parameters')),h('div.material-form-grid',{},main.map(numberField)),
      extra.length?h('h3.study-library-heading',{},L('配套基本参数与适用范围','Basic properties and valid range')):null,
      extra.length?h('p.blast-note',{},L('弹性模量、泊松比和密度在计算时优先于基础材料数值；未给定的项沿用基础材料。','Elastic modulus, Poisson ratio and density take precedence over the base material; items not given use the base material.')):null,
      extra.length?h('div.material-form-grid',{},extra.map(numberField)):null,
      h('h3.study-library-heading',{},L('数据来源','Data source')),
      h('div.material-form-grid',{},
        h('label.material-field',{},h('span',{},L('数据类别','Data type')),(()=>{
          const select=h('select',{on:{change:e=>{draft.basis=e.target.value;}}},Object.entries(M.BASES).map(([key,text])=>new Option(L(text),key)));
          select.value=draft.basis;return select;})()),
        textField(L('来源网址','Source link'),{type:'url',value:draft.sourceUrl||'',maxLength:400,on:{input:e=>{draft.sourceUrl=e.target.value;}}}),
        textField(L('文献或标准','Reference or standard'),{value:draft.shown.source,maxLength:2000,on:{input:e=>{draft.shown.source=e.target.value;}}},{wide:true}),
        textField(L('说明','Notes'),{value:draft.shown.notes,maxLength:4000,on:{input:e=>{draft.shown.notes=e.target.value;}}},{wide:true,area:true})),
      draft.sourceUrl?h('p.blast-note',{},h('a',{href:draft.sourceUrl,target:'_blank',rel:'noopener noreferrer'},L('打开来源网页 ↗','Open the source page ↗'))):null,
      h('div.form-actions.blast-library-actions',{},
        h('button.primary-action#studyLibrarySave',{type:'submit',disabled:locked},L('保存材料卡','Save card')),
        h('button#studyLibraryCopy',{type:'button',disabled:locked,on:{click:()=>save(true)}},L('另存为新材料卡','Save as new card')),
        h('button#studyLibraryDelete',{type:'button',disabled:locked||!card,on:{click:remove}},L('删除材料卡','Delete card'))),
      h('output.blast-status#studyLibraryStatus',{role:'status'},message)].filter(Boolean));
  }
  function readDraft(copy){
    const card=draft.id?byId(moduleId,draft.id):null,{shown,...record}=draft;
    const text=(key,value)=>{
      if(card&&value===shown0(card,key)){record[key]=card[key];record[`${key}En`]=card[`${key}En`];}
      else{record[key]=value;delete record[`${key}En`];}
    };
    text('name',shown.name.trim());text('notes',shown.notes);text('source',shown.source);
    if(copy||!record.id)record.id=`${moduleId}-${crypto.randomUUID().slice(0,12)}`;
    if(copy&&card&&record.name===card.name){record.name+='（副本）';delete record.nameEn;}
    // Values that the category does not have are not kept.
    record.updatedAt=new Date().toISOString();
    return M.entry(moduleId,record);
  }
  const shown0=(card,key)=>({name:cardName,notes:cardNotes,source:cardSource})[key](card);

  // ------------------------------------------------------------ saving
  async function persist(id,materials){
    busy=true;renderList();
    try{
      const response=await fetch(`./api/study-materials/${id}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:libraries[id].revision,materials})});
      const body=await response.json().catch(()=>({}));
      if(!response.ok)throw Error(response.status===409?L('材料库已在其他窗口修改，请重新读取后再保存。','The library was changed in another window. Reload it, then save again.'):window.uiText?.(body.error||'')||L('材料库保存失败。','The library could not be saved.'));
      adopt(id,body);
      if(typeof loadMaterialLibrary==='function')await loadMaterialLibrary().catch(()=>{});
      announce(id);
    }finally{busy=false;}
  }
  async function save(copy=false){
    if(busy)return;
    const id=moduleId;
    try{
      const record=readDraft(copy),known=list(id).some(c=>c.id===record.id);
      await persist(id,known?list(id).map(c=>c.id===record.id?record:c):[...list(id),record]);
      if(moduleId===id)open(byId(id,record.id),L('材料卡已保存。','The card was saved.'));
    }catch(error){renderList();status(window.uiText?.(error.message)??error.message);}
  }
  async function remove(){
    const id=moduleId,card=byId(id,draft?.id);if(!card||busy)return;
    const names=owners(id,card.id).map(m=>m.name);
    if(!window.confirm(names.length?L(`删除材料卡“${card.name}”？以下基础材料的绑定将同时解除：${names.join('、')}`,`Delete the card "${cardName(card)}"? Its bindings are removed from: ${names.join(', ')}`):L(`删除材料卡“${card.name}”？已保存的计算结果不受影响。`,`Delete the card "${cardName(card)}"? Saved results are not affected.`)))return;
    try{
      await persist(id,list(id).filter(c=>c.id!==card.id));
      if(moduleId===id)open(list(id)[0]||null,L('材料卡已删除。','The card was deleted.'));
    }catch(error){renderList();status(error.message);}
  }

  // ------------------------------------------------------------ page
  const is3d=()=>Boolean($('enableSolid3dModule')?.checked);
  function back(mode='setup'){
    if(!R.MODULE_IDS.includes(moduleId)){setPage(mode==='results'?`${moduleId}-results`:moduleId);return;}
    (is3d()?window.tensoraStudies3d:window.tensoraStudies)?.prepare(moduleId,mode==='results'?'results':'setup');
    setPage(`study-${moduleId}`);
  }
  function build(){
    const page=$('studyLibraryPage'),m=R.get(moduleId),mode=(key,label)=>h(`button.mp-mode-btn${key==='library'?'.active':''}`,{type:'button',role:'tab','aria-selected':String(key==='library'),on:{click:()=>{if(key!=='library')back(key);}}},label);
    const filter=h('select#studyLibraryCategory',{on:{change:e=>{category=e.target.value;renderList();}}},new Option(L('全部类别','All categories'),'all'),m.categories.map(c=>new Option(L(c[1],c[2]),c[0])));
    filter.value=category;
    page.replaceChildren(
      h('aside.material-library-panel',{'aria-label':L('材料卡列表','Material cards')},
        h('div.mp-mode-switch.study-modes',{role:'tablist'},mode('setup',L('设置','Setup')),mode('results',L('结果','Results')),mode('library',L('材料库','Materials'))),
        h('div.library-heading',{},h('div',{},h('span',{},L('专业材料库','Specialty library')),h('h2',{},L(`${m.name[0]}材料库`,`${m.name[1]} materials`))),h('strong#studyLibraryCount',{},'0')),
        h('label.material-field',{},h('span',{},L('材料类别','Category')),filter),
        h('label.material-field',{},h('span',{},L('搜索材料','Search')),h('input#studyLibrarySearch',{type:'search',value:query,placeholder:L('按名称、来源或说明筛选','Filter by name, source or notes'),on:{input:e=>{query=e.target.value;renderList();}}})),
        h('div.material-list#studyLibraryList',{}),
        h('button#studyLibraryNew',{type:'button',on:{click:()=>open(null)}},L('新建材料卡','New material card')),
        h('button',{type:'button',on:{click:async()=>{await load();show(moduleId);status(L('材料库已重新读取。','The library was reloaded.'));}}},L('重新读取材料库','Reload library'))),
      h('section.material-editor-panel',{'aria-label':L('材料卡参数','Card parameters')},h('form.material-form#studyLibraryForm',{on:{submit:e=>{e.preventDefault();save(false);}}})));
  }
  function show(id){
    if(id!==moduleId){category='all';query='';}
    moduleId=id;build();
    open(byId(id,selected[id])||list(id)[0]||null);
  }
  // Opens the library of a module at one card.
  function edit(id,cardId=null){if(cardId)selected[id]=cardId;openLibrary(id);}

  window.addEventListener('femlanguagechange',()=>{if(visible())show(moduleId);});
  const ready=load().then(()=>{
    if(visible())show(moduleId);
    if(typeof currentPageKey==='function'&&currentPageKey()==='material-bindings'&&typeof renderMaterialBindings==='function')renderMaterialBindings();
  });
  window.tensoraStudyMaterials={ready,list,byId,bindable,active,describe,cardName,cardNotes,cardSource,categoryName,library:id=>libraries[id]||null,connected:()=>connected,reload:load,show,edit};
})();
