// Workspace navigation: 2D / 3D switch, file menu, one tab per module with its own setup /
// results / library switch, model progress, start card, shortcuts, dropped files, examples.
// Runs after app.js; the 3D page (a module script) starts later.
(function(){
  'use strict';
  const {L,h}=window.StudyUI,R=window.StudyRegistry,$=id=>document.getElementById(id);
  const toggle3d=$('enableSolid3dModule'),is3d=()=>toggle3d.checked;
  const sketch=()=>!is3d()||Boolean(window.tensoraSolid3dSketchMode);
  const MODULES=['blast','deformation','fsi','dynamics','thermo'];
  const tabs=document.querySelector('.ribbon-tabs'),bar=document.querySelector('.ribbon-bar');
  const pageButton=page=>document.querySelector(`[data-page-tab="${page}"]`);
  const stored=(key,fallback)=>{try{return localStorage.getItem(key)??fallback;}catch{return fallback;}};
  const store=(key,value)=>{try{localStorage.setItem(key,value);}catch{/* Private browsing keeps the choice for this session only. */}};
  const fileTo=(input,file)=>{const data=new DataTransfer();data.items.add(file);input.files=data.files;input.dispatchEvent(new Event('change',{bubbles:true}));};

  // ------------------------------------------------------------ 2D / 3D switch
  function setDimension(spatial){
    if(is3d()===spatial)return;
    toggle3d.checked=spatial;toggle3d.dispatchEvent(new Event('change',{bubbles:true}));
  }
  const dimension=h('div.dimension-switch',{role:'group','aria-label':'建模维度'},
    h('button',{type:'button',data:{dimension:'2d'},on:{click:()=>setDimension(false)}},'二维'),h('button',{type:'button',data:{dimension:'3d'},on:{click:()=>setDimension(true)}},'三维'));
  toggle3d.addEventListener('change',()=>update());

  // ------------------------------------------------------------ file menu
  const picker=h('input#openAnyFile',{type:'file',accept:'.json,.dxf,.dwg,.step,.stp',hidden:true,on:{change:()=>{const file=picker.files?.[0];picker.value='';if(file)openFile(file);}}});
  document.body.append(picker);
  const fileMenu=h('details.ribbon-menu#fileMenu',{},h('summary',{},'文件'));
  const item=(label,keys,run,id)=>h(`button${id?'#'+id:''}`,{type:'button',role:'menuitem',on:{click:()=>{fileMenu.open=false;run();}}},h('span',{},label),keys?h('kbd',{},keys):null);
  function renderFileMenu(){
    fileMenu.querySelector('.ribbon-menu-list')?.remove();
    fileMenu.append(h('div.ribbon-menu-list',{role:'menu'},
      item(L('新建模型','New model'),'',newModel,'menuNew'),
      item(L('打开模型或图纸…','Open model or drawing…'),'Ctrl+O',()=>picker.click(),'menuOpen'),
      item(L('保存模型','Save model'),'Ctrl+S',save,'menuSave'),h('hr',{}),
      !sketch()?item(L('导入 STEP 实体…','Import STEP solids…'),'',()=>{setPage('home');$('solid3dStep').click();},'menuImport')
        :item(L('导入 CAD 图纸 (DXF / DWG)…','Import CAD drawing (DXF / DWG)…'),'',()=>{setPage('home');$('cadFileInput').click();},'menuImport'),
      item(L('示例模型…','Example models…'),'',openExamples,'menuExamples'),h('hr',{}),
      item(L('查找模块','Find module'),'Ctrl+K',openFinder,'menuFind'),
      item(L('恢复默认面板布局','Reset panel layout'),'',()=>window.tensoraPanels.reset(),'menuResetPanels'),
      item(L('快捷键','Keyboard shortcuts'),'F1',openShortcuts,'menuShortcuts')));
  }
  function newModel(){
    if(!sketch())return resetSolid();
    openTicket++;
    setPage('home');
    const previous=drawingUndoStack.at(-1);
    withDrawingHistory(()=>{clearScene();scene.name='未命名模型';modelName.value=window.uiText(scene.name);});
    update();
    const entry=drawingUndoStack.at(-1);
    const actions=entry&&entry!==previous?[[L('撤销','Undo'),()=>{
      if(drawingUndoStack.at(-1)===entry)undoDrawing();
    }]]:[];
    tensoraNotify(L('已新建模型。','New model created.'),{actions});
  }
  function resetSolid(){
    if(!window.confirm(L('新建三维模型会清空当前的实体、网格和载荷，未保存的内容将丢失。是否继续？','A new 3D model clears the current solids, mesh and loads; unsaved work is lost. Continue?')))return;
    openTicket++;setPage('home');
    fileTo($('solid3dLoadModel'),new File([JSON.stringify({version:1,kind:'tensora-solid3d',shapes:[],stepBase64:null,mesh:null,meshSize:.2,conditions:[],restraintGuides:[],volumeMaterials:{},hiddenVolumes:[]})],'new.json',{type:'application/json'}));
  }
  function save(){if(!sketch())$('solid3dSaveModel').click();else $('saveScene').click();}

  // One entry for every file type; the file decides between the 2D and the 3D workspace.
  let openTicket=0;
  async function openFile(file,{page}={}){
    const ticket=++openTicket;
    const name=file.name.toLowerCase();
    if(/\.(step|stp)$/.test(name)){
      if(!await window.tensoraSolid3d.importStep(file,()=>ticket===openTicket))return false;
      window.tensoraSolid3dSketchMode=false;setDimension(true);setPage('home');return true;
    }
    if(/\.(dxf|dwg)$/.test(name)){
      if(is3d()&&!window.tensoraSolid3dSketchMode){
        // In the 3D workspace a drawing becomes a section sketch, ready to be extruded.
        setPage('home');$('solid3dEditSketch').click();
      }else setPage('home');
      window.tensoraCadImport.open(file);return;
    }
    if(!name.endsWith('.json')){tensoraNotify(L('支持的文件：模型 JSON、STEP、DXF、DWG。','Supported files: model JSON, STEP, DXF and DWG.'),{kind:'warning'});return;}
    try{
      if(file.size>window.tensoraSolid3d?.modelByteLimit)throw Error(L('模型文件过大','Model file is too large'));
      const data=JSON.parse(await file.text());
      if(ticket!==openTicket)return false;
      const spatial=data?.kind==='tensora-solid3d';
      if(spatial){
        if(!await window.tensoraSolid3d.loadModelData(data)||ticket!==openTicket)return false;
        window.tensoraSolid3dSketchMode=false;
      }else applySceneData(data);
      setDimension(spatial);setPage(page||'home');
      return true;
    }catch(error){
      if(ticket===openTicket)tensoraNotify(L(`导入失败：${error.message}`,`Import failed: ${error.message}`),{kind:'error'});
      return false;
    }
  }

  // ------------------------------------------------------------ dialogs
  const dialog=h('dialog.service-dialog.nav-dialog#navDialog');document.body.append(dialog);
  dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
  function show(title,...content){
    dialog.replaceChildren(h('div.service-heading',{},h('h2',{},title),h('button',{type:'button',on:{click:()=>dialog.close()}},L('关闭','Close'))),...content);
    if(!dialog.open)dialog.showModal();
  }
  async function openExamples(){
    show(L('示例模型','Example models'),h('p.blast-note',{},L('正在读取…','Loading…')));
    const heading=dialog.firstChild;
    let list;
    try{const r=await fetch('./api/examples');if(!r.ok)throw Error();list=(await r.json()).data;}
    catch{if(!dialog.open||dialog.firstChild!==heading)return;show(L('示例模型','Example models'),h('p.blast-note',{},L('未连接本地计算服务，无法读取示例。','The local computing service is not connected.')));return;}
    if(!dialog.open||dialog.firstChild!==heading)return;
    show(L('示例模型','Example models'),h('p.blast-note',{},L('示例会替换当前模型，请先保存需要保留的内容。','An example replaces the current model. Save your work first.')),
      h('div.example-grid',{},list.map(e=>h('button.example-card',{type:'button',data:{example:e.id},on:{click:()=>loadExample(e)}},
        h('em',{},e.spatial?L('三维','3D'):L('二维','2D')),h('strong',{},L(e.name)),h('small',{},L(e.text))))));
  }
  async function loadExample(e){
    dialog.close();
    const ticket=++openTicket;
    try{
      const r=await fetch(`./api/examples/${e.id}`);if(!r.ok)throw Error(`HTTP ${r.status}`);
      const file=new File([await r.blob()],`${e.id}.json`,{type:'application/json'});
      if(ticket!==openTicket||!await openFile(file))return;
      if(e.module&&!isProfessionalCalculationEnabled(e.module))window.tensoraMultiphysics.setModuleEnabled(e.module,true);
      tensoraNotify(L(`已打开示例“${e.name[0]}”。`,`Example “${e.name[1]}” opened.`),{actions:[[L('前往计算','Go to the analysis'),()=>setPage(e.module||'calculation')]]});
    }catch(error){tensoraNotify(L(`示例打开失败：${error.message}`,`The example could not be opened: ${error.message}`),{kind:'error'});}
  }
  const TOOL_KEYS={v:'select',n:'node',l:'line',a:'arc',b:'cubic',e:'eraser',p:'force',q:'distributed'};
  function openShortcuts(){
    const row=(keys,text)=>[h('dt',{},h('kbd',{},keys)),h('dd',{},text)];
    show(L('快捷键与鼠标操作','Shortcuts and mouse'),h('div.shortcut-columns',{},
      h('section',{},h('h3',{},L('通用','General')),h('dl.service-facts',{},row('Ctrl+K',L('查找模块','Find module')),row('Ctrl+O',L('打开模型或图纸','Open a model or drawing')),row('Ctrl+S',L('保存模型','Save the model')),row('Ctrl+Z',L('撤销（二维绘图）','Undo (2D drawing)')),row('Ctrl+Y',L('重做（二维绘图）','Redo (2D drawing)')),row('F',L('适应窗口','Fit to window')),row('F1',L('显示快捷键','Show shortcuts')))),
      h('section',{},h('h3',{},L('二维绘图工具','2D drawing tools')),h('dl.service-facts',{},row('V',L('选择 / 拖动','Select / drag')),row('N',L('几何节点','Geometry node')),row('L',L('直线','Line')),row('A',L('圆弧','Arc')),row('B',L('三次曲线','Cubic curve')),row('E',L('橡皮擦','Eraser')),row('P',L('点载荷','Point load')),row('Q',L('分布力','Distributed load')),row('Delete',L('删除所选对象','Delete the selection')),row('Esc',L('取消当前操作','Cancel')))),
      h('section',{},h('h3',{},L('鼠标','Mouse')),h('dl.service-facts',{},row(L('滚轮','Wheel'),L('缩放','Zoom')),row(L('右键区域','Right click'),L('二维：设置区域材料','2D: material of a region')),row(L('拖入文件','Drop a file'),L('打开 JSON、STEP、DXF 或 DWG','Open JSON, STEP, DXF or DWG')),row(L('拖动面板边线','Panel edge'),L('调整侧栏宽度，双击恢复','Resize a side panel; double click resets'))))));
  }

  // ------------------------------------------------------------ module bar
  const strip=h('div.context-bar',{'aria-label':'当前模块'}),moduleHost=h('div.context-module'),steps=h('ol.context-steps',{'aria-label':'建模进度'});
  const findButton=h('button.module-find#findModule',{type:'button',on:{click:openFinder}},h('span'),h('kbd',{},'Ctrl K'));
  strip.append(moduleHost,steps,findButton);bar.after(strip);

  // Search across both active and inactive modules without changing the dimension.
  const destinations=[
    ['static',['静力分析','Static analysis'],'静力学 基础'],
    ['deformation',['损伤变形','Damage and deformation'],'断裂 相场 fracture'],
    ['dynamics',['结构动力学','Structural dynamics'],'模态 瞬态 振动 modal'],
    ['thermo',['热力耦合','Thermo-mechanical'],'传热 温度 thermal'],
    ['fsi',['流固耦合','Fluid–structure interaction'],'流体 CFD'],
    ['blast',['爆破模拟','Blast simulation'],''],
    ...R.MODULES.map(m=>[m.id,m.name,m.analyses.flatMap(a=>a.name).join(' ')])
  ];
  function openFinder(){
    const input=h('input.module-query#moduleQuery',{type:'search',autocomplete:'off',placeholder:L('按名称或关键词查找，如 模态、FSI','Search by name or keyword, e.g. modal, FSI'),'aria-label':L('模块名称','Module name')});
    const list=h('div.module-matches',{role:'listbox',id:'moduleMatches'});
    input.setAttribute('role','combobox');input.setAttribute('aria-controls',list.id);input.setAttribute('aria-expanded','true');
    let index=0;
    const select=i=>{
      index=i;
      for(const [j,row] of [...list.children].entries())row.setAttribute('aria-selected',String(i===j));
      const row=list.children[i];
      if(row){input.setAttribute('aria-activedescendant',row.id);row.scrollIntoView({block:'nearest'});}
      else input.removeAttribute('aria-activedescendant');
    };
    const empty=h('p.blast-note',{},L('未找到模块，请换个关键词。','No matches. Try another keyword.'));
    function filter(){
      const terms=input.value.toLowerCase().trim().split(/\s+/);
      const matches=destinations.filter(([id,names,extra])=>terms.every(t=>[id,...names,extra].join(' ').toLowerCase().includes(t)));
      list.replaceChildren(...matches.map(([id,names])=>{
        const enabled=id==='static'||isProfessionalCalculationEnabled(id);
        const pageKey=id==='static'?'calculation':R.MODULE_IDS.includes(id)?'study-'+id:id;
        return h('button.module-option',{id:'find-'+id,type:'button',role:'option',tabIndex:-1,data:{destination:id},on:{click:()=>{
          dialog.close();
          if(!enabled)window.tensoraMultiphysics.setModuleEnabled(id,true);
          setPage(pageKey);
          if(R.MODULE_IDS.includes(id))openStudyMode('setup','Setup');
        }}},h('strong',{},L(names)),h('small',{},enabled?L('打开','Open'):L('启用并打开','Enable and open')));
      }));
      empty.hidden=matches.length>0;select(0);
    }
    input.addEventListener('input',filter);
    input.addEventListener('keydown',e=>{
      const count=list.childElementCount;
      if(e.isComposing||!count)return;
      if(e.key==='Enter'){e.preventDefault();list.children[index].click();}
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();select((index+count+(e.key==='ArrowDown'?1:-1))%count);}
    });
    show(L('查找模块','Find module')+' · '+(is3d()?'3D':'2D'),input,list,empty);
    filter();input.focus();
  }
  // Results and library pages of a module are reached from the module bar.
  const groups=new Map();
  for(const id of MODULES){
    const setup=h('button.context-tab',{type:'button',data:{moduleSetup:id},on:{click:()=>setPage(id)}},'设置');
    const pages=['results','library'].map(page=>pageButton(`${id}-${page}`));
    for(const button of pages)button.classList.add('context-tab');
    groups.set(id,h('div.context-tabs',{hidden:true,data:{moduleGroup:id}},setup,pages));
  }
  const studyTabs=h('div.context-tabs',{hidden:true},...[['setup','Setup','设置'],['results','Results','结果'],['library','Library','材料库']].map(([key,suffix,label])=>h('button.context-tab',{type:'button',data:{studyMode:key},on:{click:()=>openStudyMode(key,suffix)}},label)));
  moduleHost.append(h('strong.context-title',{}),...groups.values(),studyTabs);
  function moduleOf(page){
    if(page.startsWith('study-'))return page.slice(6);
    const base=page.replace(/-(results|library|structure-library)$/,'');
    return MODULES.includes(base)||R.MODULE_IDS.includes(base)?base:null;
  }
  function openStudyMode(key,suffix){
    const id=moduleOf(currentTab());
    if(key==='library')return setPage(`${id}-library`);
    if(currentTab()!==`study-${id}`||$('studyLibraryPage')&&!$('studyLibraryPage').hidden)setPage(`study-${id}`);
    $(`${is3d()?'solid3dStudy':'study'}Mode${suffix}`).click();update();
  }
  let page='home';
  const currentTab=()=>page;

  // ------------------------------------------------------------ progress of the model
  function modelState(){
    if(!sketch()){
      const s=window.tensoraSolid3d?.summary?.();
      if(!s)return null;
      return {geometry:s.volumes?['done',L(`${s.volumes} 个体域`,`${s.volumes} bodies`)]:['todo',L('未建模','Empty')],
        material:!s.volumes?['todo','—']:!s.elements?['todo',L('待划分网格','Mesh first')]:s.unassigned?['warn',L(`${s.unassigned} 个体域未指定`,`${s.unassigned} missing`)]:['done',L('已指定','Assigned')],
        conditions:s.fixed||s.loads?['done',L(`${s.fixed} 约束 · ${s.loads} 载荷`,`${s.fixed} supports · ${s.loads} loads`)]:['todo',L('未设置','None')],
        mesh:s.elements?s.stale?['warn',L('需更新','Outdated')]:['done',L(`${s.elements.toLocaleString()} 单元`,`${s.elements.toLocaleString()} elements`)]:['todo',L('未划分','None')],
        result:s.result?['done',L('已完成','Done')]:['todo',L('待计算','Not run')]};
    }
    const solid=(scene.regions||[]).filter(r=>!isAirRegion(r));
    const fsi=moduleOf(page)==='fsi';
    const noFluid=fsi&&solid.some(r=>fsiRegionRole(r)==='fluid')&&!fsiSelectedFluid();
    const missing=solid.filter(r=>fsi?fsiRegionRole(r)==='solid'&&!materialSnapshotForRegion(r)?.id:!materialSnapshotForRegion(r)?.name).length;
    const fixed=[...scene.geometryNodes,...scene.curves].filter(o=>!o.construction&&normalizeMechanicalState(o.mechanicalState)!=='free').length;
    const loads=scene.pointLoads.length+scene.distributedLoads.length+(scene.bodyLoads||[]).length,elements=scene.mesh?.elements?.length||0;
    const stale=scene.mesh?.metadata?.stale||scene.analysisNodePlacement?.stale;
    return {geometry:solid.length?['done',L(`${solid.length} 个区域`,`${solid.length} regions`)]:scene.curves.some(c=>!c.construction)?['warn',L('轮廓未闭合','Open outline')]:['todo',L('未建模','Empty')],
      material:!solid.length?['todo','—']:noFluid?['warn',L('未选择流体','No fluid')]:missing?['warn',L(`${missing} 个区域未指定`,`${missing} missing`)]:['done',L('已指定','Assigned')],
      conditions:fixed||loads?['done',L(`${fixed} 约束 · ${loads} 载荷`,`${fixed} supports · ${loads} loads`)]:['todo',L('未设置','None')],
      mesh:elements?stale?['warn',L('需更新','Outdated')]:['done',L(`${elements.toLocaleString()} 单元`,`${elements.toLocaleString()} elements`)]:['todo',L('未划分','None')],
      result:(activeResultChannel==='static'?calculationResultData:resultChannels.static?.data)?['done',L('已完成','Done')]:['todo',L('待计算','Not run')]};
  }
  const STEPS=[['geometry','几何','Geometry'],['material','材料','Material'],['conditions','约束与载荷','Supports and loads'],['mesh','网格','Mesh'],['result','结果','Results']];
  function goToStep(key){
    if(key==='result')return setPage('results');
    if(key==='mesh'){setPage('calculation');return attention(is3d()?'solid3dMesh':'calculationAutoMesh');}
    if(!sketch()){
      setPage(key==='geometry'?'home':'calculation');
      if(key!=='geometry')attention(key==='material'?(window.tensoraSolid3d?.summary().elements?'solid3dVolumes':'solid3dMaterial'):'solid3dConstraintSource');
      return;
    }
    if(key==='material'&&moduleOf(page)==='fsi'){
      setPage('fsi');return attention('fsiRoles');
    }
    setPage('home');
    if(key==='material'){
      const region=(scene.regions||[]).find(r=>!isAirRegion(r)&&!materialSnapshotForRegion(r)?.name)||(scene.regions||[]).find(r=>!isAirRegion(r));
      if(region){selectObject('region',region.id);updatePanel();render();attention('regionEditor');}
    }
    if(key==='conditions')attention('loadTools');
  }
  // Opens closed groups around a control, scrolls to it and marks it for a moment.
  function attention(id){
    requestAnimationFrame(()=>{
      const el=$(id);if(!el)return;
      window.tensoraPanels?.reveal(el);
      for(let d=el.closest('details');d;d=d.parentElement?.closest('details'))d.open=true;
      const section=el.closest('.panel-section.is-collapsed');section?.querySelector('.panel-collapse-button')?.click();
      el.scrollIntoView({block:'nearest'});el.classList.add('nav-attention');setTimeout(()=>el.classList.remove('nav-attention'),1600);
    });
  }
  let lastSteps='';
  function renderSteps(){
    const state=modelState(),key=JSON.stringify([state,window.femI18n?.language,page]);
    if(key===lastSteps)return;lastSteps=key;
    const module=moduleOf(page);
    const here=page==='home'?'geometry':page==='calculation'?'mesh':page==='results'?'result':null;
    steps.replaceChildren(...(state?STEPS.filter(([id])=>!module||id!=='result').map(([id,zh,en])=>h('li',{data:{state:state[id][0]}},h('button',{type:'button',data:{step:id},title:`${L(zh,en)}：${state[id][1]}`,...(here===id?{ariaCurrent:'step'}:{}),on:{click:()=>goToStep(id)}},h('i',{}),h('span',{},L(zh,en)),h('small',{},state[id][1])))):[]));
  }

  // ------------------------------------------------------------ tab row
  const more=h('details.ribbon-menu.ribbon-more',{hidden:true},h('summary',{title:'其他已启用的模块'},'更多'),h('div.ribbon-menu-list'));
  tabs.after(more);
  function fitTabs(){
    const list=[...tabs.children].filter(b=>!b.hidden);
    for(const b of list)b.classList.remove('is-overflow');
    more.hidden=true;
    if(tabs.scrollWidth<=tabs.clientWidth+1)return;
    more.hidden=false;
    // Tabs leave from the right; the current one stays.
    const out=[];
    for(let i=list.length-1;i>0&&tabs.scrollWidth>tabs.clientWidth+1;i--)if(!list[i].classList.contains('active')){list[i].classList.add('is-overflow');out.unshift(list[i]);}
    more.querySelector('.ribbon-menu-list').replaceChildren(...out.map(b=>h('button',{type:'button',on:{click:()=>{more.open=false;setPage(b.dataset.pageTab);}}},b.textContent)));
  }
  let frame=0;
  const later=()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;fitTabs();renderSteps();renderEmpty();});};

  function update(next){
    if(next)page=next;
    const findLabel=L('查找模块','Find module');
    findButton.firstChild.textContent=findLabel;findButton.title=findLabel+' (Ctrl+K)';
    const module=moduleOf(page),spatial=is3d();
    dimension.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String((b.dataset.dimension==='3d')===spatial)));
    document.body.dataset.module=module||'';
    moduleHost.hidden=!module;
    if(module){
      const study=R.MODULE_IDS.includes(module);
      moduleHost.querySelector('.context-title').textContent=study?L(R.get(module).name):pageButton(module).textContent;
      for(const [id,group] of groups)group.hidden=id!==module;
      studyTabs.hidden=!study;
      groups.get(module)?.firstChild.classList.toggle('active',page===module);
      if(study){
        const mode=page.endsWith('-library')?'library':$(`${spatial?'solid3dStudy':'study'}ModeResults`).classList.contains('active')?'results':'setup';
        studyTabs.querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.studyMode===mode));
      }
      if(!study)pageButton(module).classList.add('active');
    }
    renderStart();renderEmpty();later();
  }

  // Keep live progress next to the run controls, including on long settings pages.
  $('blastPage').querySelector('header').after(h('section.deformation-progress-panel#blastRunProgress',{},
    $('blastProgress'),$('blastProgressText')));

  // ------------------------------------------------------------ results pages without a result
  const RESULTS={'deformation-results':()=>deformationResult,'fsi-results':()=>fsiResult,'dynamics-results':()=>dynamicsResult,'thermo-results':()=>thermoResult};
  const emptyCard=()=>h('div.empty-result',{hidden:true},h('strong',{},'尚无计算结果'),h('p',{},'完成计算后，云图、曲线和数据在此显示。'),h('button.blast-primary',{type:'button',on:{click:()=>setPage(moduleOf(page)||'calculation')}},'前往设置'));
  const empty3d=emptyCard(),empties=new Map(Object.keys(RESULTS).map(key=>[key,emptyCard()]));
  $('solid3dHeading').after(empty3d);
  for(const [key,card] of empties)document.querySelector(`main[data-page="${key}"] > header`)?.after(card);
  function renderEmpty(){
    const none3d=is3d()&&(page==='results'||Object.hasOwn(RESULTS,page)||page==='blast-results')&&Boolean(window.tensoraSolid3d)&&!window.tensoraSolid3d.hasResult(page);
    empty3d.hidden=!none3d;$('solid3dPage').toggleAttribute('data-empty-result',none3d);
    for(const [key,card] of empties)card.hidden=is3d()||page!==key||Boolean(RESULTS[key]());
  }

  // ------------------------------------------------------------ start card
  let started=false;
  const start=h('section.start-card#startCard',{hidden:true}),start3d=h('section.start-card#startCard3d',{hidden:true});
  $('canvasWrap').append(start);$('solid3dViewport').append(start3d);
  function renderStart(){
    const spatial=!sketch();
    const empty=spatial?!(window.tensoraSolid3d?.summary?.().shapes):!scene.curves.length&&!scene.geometryNodes.length&&!draft&&activeTool==='select'&&!shapeDialog.open;
    start.hidden=started||is3d()||!empty||page!=='home';
    start3d.hidden=started||!spatial||!window.tensoraSolid3d||!empty||page!=='home';
    const card=spatial?start3d:start;
    if(card.hidden||card.dataset.language===String(window.femI18n?.language))return;
    card.dataset.language=String(window.femI18n?.language);
    const option=(title,text,run)=>h('button',{type:'button',on:{click:run}},h('strong',{},title),h('small',{},text));
    card.replaceChildren(h('div.service-heading',{},h('h2',{},L('开始建模','Start a model')),h('button.toast-close',{type:'button','aria-label':L('关闭','Close'),on:{click:()=>{started=true;renderStart();}}},'×')),
      h('div.start-grid',{},...(spatial?[
        option(L('添加盒体','Add a box'),L('从基本实体开始，参数在左侧修改','Begin with a basic solid and edit it on the left'),()=>$('solid3dAddBox').click()),
        option(L('导入 STEP','Import STEP'),L('读取 CAD 软件导出的实体','Read solids exported by CAD software'),()=>$('solid3dStep').click()),
        option(L('草图拉伸','Extrude a sketch'),L('绘制二维截面或导入 DXF 后拉伸','Draw a section or import a DXF, then extrude'),()=>$('solid3dEditSketch').click())]:[
        option(L('绘制图形','Draw a shape'),L('矩形、圆等规则图形，或用左侧曲线工具','Rectangle, circle or the curve tools on the left'),()=>{started=true;renderStart();openShapeEditor('rectangle');}),
        option(L('导入 CAD 图纸','Import a CAD drawing'),L('DXF 或 DWG，可选图层和单位','DXF or DWG with layers and units'),()=>$('cadFileInput').click()),
        option(L('打开模型','Open a model'),L('以前保存的 JSON 模型文件','A saved JSON model'),()=>picker.click())]),
        option(L('示例模型','Examples'),L('可直接计算的典型问题','Typical problems ready to run'),openExamples)),
      h('p.blast-note',{},L('也可以把文件直接拖入窗口。','Files can also be dropped on the window.')));
  }

  // ------------------------------------------------------------ dropped files, keys
  const dropHint=h('div.drop-hint',{hidden:true},h('strong',{},'松开以打开文件'),h('span',{},'模型 JSON · STEP · DXF · DWG'));
  document.body.append(dropHint);
  let dragDepth=0;const hasFiles=e=>[...(e.dataTransfer?.types||[])].includes('Files');
  window.addEventListener('dragenter',e=>{if(!hasFiles(e))return;e.preventDefault();if(!document.querySelector('dialog:modal')){dragDepth++;dropHint.hidden=false;}});
  window.addEventListener('dragover',e=>{if(hasFiles(e))e.preventDefault();});
  window.addEventListener('dragleave',e=>{if(hasFiles(e)&&--dragDepth<=0){dragDepth=0;dropHint.hidden=true;}});
  window.addEventListener('drop',e=>{if(!hasFiles(e))return;e.preventDefault();dragDepth=0;dropHint.hidden=true;const file=e.dataTransfer.files[0];if(file&&!document.querySelector('dialog:modal'))openFile(file);});
  window.addEventListener('keydown',e=>{
    if(e.isComposing||e.defaultPrevented||document.querySelector('dialog:modal'))return;
    if(e.key==='Escape'){
      for(const menu of [fileMenu,more])if(menu.open){menu.open=false;menu.querySelector('summary').focus();}
      return;
    }
    const key=e.key.toLowerCase(),command=e.ctrlKey||e.metaKey;
    if(command&&!e.altKey&&key==='k'){e.preventDefault();fileMenu.open=more.open=false;return openFinder();}
    if(command&&!e.altKey&&key==='s'){e.preventDefault();return save();}
    if(command&&!e.altKey&&key==='o'){e.preventDefault();return picker.click();}
    if(e.key==='F1'){e.preventDefault();return openShortcuts();}
    const target=document.activeElement;
    if(target?.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(target?.tagName))return;
    const drawing=page==='home'&&(!is3d()||window.tensoraSolid3dSketchMode);
    if(command&&!e.altKey&&drawing&&(key==='y'||key==='z'&&e.shiftKey)){e.preventDefault();return redoDrawing();}
    if(command||e.altKey)return;
    if(key==='f'){const fit=$({home:is3d()&&!drawing?'solid3dFit':'fitView',calculation:is3d()?'solid3dFit':'fitCalculationView',results:is3d()?'solid3dFit':'fitResultView'}[page]||(is3d()?'solid3dFit':''));if(fit?.offsetParent)fit.click();return;}
    if(drawing&&TOOL_KEYS[key]&&!shapeDialog.open)setTool(TOOL_KEYS[key]);
  });

  // ------------------------------------------------------------ wiring
  bar.prepend(fileMenu,dimension);
  document.addEventListener('pointerdown',e=>{for(const m of [fileMenu,more])if(m.open&&!m.contains(e.target))m.open=false;});
  fileMenu.addEventListener('toggle',()=>{if(fileMenu.open)renderFileMenu();});
  const wrap=(name,after)=>{const original=window[name];if(typeof original==='function')window[name]=function(...args){const result=original.apply(this,args);after();return result;};};
  wrap('renderFsiSetup',later);
  wrap('updatePanel',()=>{renderStart();later();});wrap('setTool',renderStart);wrap('updateCalculationPanel',later);
  for(const name of ['renderDeformation','renderFsiResults','renderDynamicsResults','renderThermoResults'])wrap(name,renderEmpty);
  const watch=new MutationObserver(()=>update());
  for(const id of ['studyModeResults','solid3dStudyModeResults'])watch.observe($(id),{attributes:true,attributeFilter:['class']});
  new MutationObserver(later).observe(tabs,{subtree:true,attributes:true,attributeFilter:['hidden'],childList:true,characterData:true});
  new MutationObserver(()=>{renderStart();later();}).observe($('solid3dInspectorCounts'),{childList:true,characterData:true,subtree:true});
  new MutationObserver(later).observe($('solid3dStatus'),{childList:true,characterData:true,subtree:true});
  new ResizeObserver(later).observe(tabs);
  window.addEventListener('femlanguagechange',()=>{lastSteps='';if(dialog.open)dialog.close();update();});
  window.tensoraWorkspaceNav={update,openFile,attention,stored,store};
  update(currentPageKey());
})();
