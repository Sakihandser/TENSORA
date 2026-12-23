// Layout of the 3D side panel and of the side panels in general.
// 3D: parameters in collapsible groups, explanations behind a "?" button, run controls in a
// bar that stays at the bottom of the panel, playback under the viewport, status in the
// status bar. The controls keep their ids; solid3d.js does not depend on where they sit.
(function(){
  'use strict';
  const {h}=window.StudyUI,$=id=>document.getElementById(id);
  const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
  const write=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));}catch{/* Not kept without storage. */}};

  // ------------------------------------------------------------ groups
  // Titles are compared in Chinese; the page may already be translated.
  const source=el=>[...el.childNodes].map(n=>n.nodeType===3?window.femI18n.sourceText(n):n.textContent).join('').trim();
  const preferences=key=>{const v=read(key,{});return v&&typeof v==='object'&&!Array.isArray(v)?v:{};};
  const OPEN_KEY='tensora.panel-groups.v1',openState=preferences(OPEN_KEY),defaults=new Map();
  // Groups that most calculations leave at their defaults start closed.
  const CLOSED=new Set(['计算资源','迭代与输出','畸变单元删除','时间步控制','多孔起爆','局部网格加密','文件']);
  function group(heading,key){
    const title=source(heading),id=`${key}/${title}`,body=h('div.stage-group-body',{});
    const label=h('span',{});label.append(...heading.childNodes);
    const details=h('details.stage-group',{open:openState[id]??!CLOSED.has(title)},h('summary',{},label),body);
    defaults.set(details,!CLOSED.has(title));
    details.addEventListener('toggle',()=>{openState[id]=details.open;write(OPEN_KEY,openState);});
    heading.replaceWith(details);
    return {details,body};
  }
  const heads=el=>[...el.children].some(c=>c.tagName==='H2');
  function arrange(container,key){
    let current=null,last=null;
    for(const el of [...container.children]){
      if(el.tagName==='H2'){current=group(el,key);last=current.details;continue;}
      if(el.classList.contains('stage-footer'))continue;
      if(heads(el)){
        const own=el.firstElementChild.tagName==='H2';
        arrange(el,key);
        if(own&&last){last.after(el);last=el;continue;}   // a block with its own title follows the open group
      }
      current?.body.append(el);
    }
    // Long explanations open with the "?" of their group.
    for(const details of container.querySelectorAll('.stage-group'))help(details);
  }
  function help(details){
    const summary=details.firstElementChild,body=summary.nextElementSibling;
    if(summary.querySelector('.stage-help-button'))return;
    const notes=[...body.querySelectorAll('p:not([id])')].filter(p=>p.textContent.trim().length>=34&&!p.querySelector('[id]')&&p.closest('.stage-group')===details);
    if(!notes.length)return;
    for(const p of notes)p.classList.add('stage-help');
    const button=h('button.stage-help-button',{type:'button',title:'显示说明','aria-expanded':'false',on:{click:e=>{
      e.preventDefault();const shown=details.classList.toggle('show-help');button.setAttribute('aria-expanded',String(shown));if(shown)details.open=true;}}},'?');
    summary.append(button);
  }
  const before=(id,title)=>{const el=$(id);(el.closest('label')||el).before(h('h2',{},title));};

  // ------------------------------------------------------------ 3D setup stages
  const panel=document.querySelector('.solid3d-panel');
  const stageOf=name=>panel.querySelector(`:scope > [data-solid3d-stage="${name}"]`);
  const RUNS={calculation:['solid3dSolve','solid3dPreflight'],deformation:['solid3dRunDeformation','solid3dDeformationPreflight','solid3dDeformationProgress'],blast:['solid3dRunBlast','solid3dBlastPreflight','solid3dBlastProgress','solid3dBlastProgressText'],
    fsi:['solid3dRunFsi','solid3dFsiPreflight','solid3dFsiProgress','solid3dFsiProgressText'],dynamics:['solid3dRunDynamics','solid3dDynamicsPreflight','solid3dDynProgress','solid3dDynProgressText'],thermo:['solid3dRunThermo','solid3dThermoPreflight','solid3dThermoProgress','solid3dThermoProgressText']};

  // Geometry stage: solids, import and sketch, features, model file.
  const home=stageOf('home'),pick=(...ids)=>h('div.stage-button-grid',{},ids.map(id=>$(id).closest('.solid3d-file')||$(id)));
  const plane=$('solid3dBasePlane').closest('label'),features=$('solid3dShapes');
  home.replaceChildren(h('h2',{},'添加实体'),pick('solid3dAddBox','solid3dAddCylinder','solid3dAddSphere','solid3dAddCone'),plane,
    h('h2',{},'导入与草图'),pick('solid3dStep','solid3dEditSketch'),h('h2',{},'特征列表'),features,pick('solid3dRebuild'),h('h2',{},'文件'),pick('solid3dSaveModel','solid3dLoadModel'));

  before('solid3dLoadInputs','载荷');before('solid3dConditions','已设置的条件');before('solid3dComputeBackend','计算资源');
  before('solid3dDeformationMaterials','材料本构');before('solid3dDeformationThreads','求解设置');
  before('solid3dFsiThreads','计算资源');before('solid3dDynThreads','计算资源');before('solid3dThermoThreads','计算资源');
  before('solid3dDynAnalysis','分析设置');before('solid3dThermoAnalysis','分析设置');before('solid3dDynExplicitLoads','外载荷');before('solid3dDynContact','接触与重力');

  for(const [name,[run,...rest]] of Object.entries(RUNS)){
    const stage=stageOf(name),button=$(run);
    button.classList.add('stage-run');
    const actions=button.closest('.solid3d-actions')||h('div.solid3d-actions',{},button);
    const footer=h('div.stage-footer',{},$(rest[0]),actions,...rest.slice(1).map($));
    // Introduction and links to the pages the stage builds on.
    const intro=[];
    for(const el of [...stage.children]){
      if(el.tagName==='H2'||el.tagName==='LABEL'||el.tagName==='SECTION')break;
      if(el.tagName==='P'&&!/Help$/.test(el.id))intro.push(el);
      if(el.classList.contains('solid3d-actions')&&[...el.children].every(b=>b.dataset.openPage))el.classList.add('stage-links');
    }
    if(intro.length){const about=h('details.stage-about',{},h('summary',{},'模块说明'));intro[0].before(about);about.append(...intro);}
    stage.append(footer);
    arrange(stage,name);
    stage.append(footer);
  }
  arrange(home,'home');
  // The other modules: same bar at the bottom of the panel.
  const study=$('solid3dStudyStage'),studyRun=$('solid3dStudyRun');
  studyRun.classList.add('stage-run');
  study.append(h('div.stage-footer',{},studyRun.closest('.solid3d-actions'),$('solid3dStudyProgress'),$('solid3dStudyRunStatus')));

  // ------------------------------------------------------------ playback under the viewport
  const view=document.querySelector('.solid3d-view');
  const label=id=>$(id).closest('label');
  const timeline=(stage,...items)=>h('div.solid3d-timeline',{hidden:true,data:{solid3dStage:stage}},items);
  $('solid3dMetrics').before(
    timeline('deformation-results',$('solid3dPlayDeformation'),label('solid3dDeformationFrame')),
    timeline('blast-results',$('solid3dPlayBlast'),label('solid3dBlastFrame')),
    timeline('fsi-results',$('solid3dPlayFsi'),$('solid3dFsiFrameRow'),$('solid3dFsiFrameActions'),$('solid3dFsiSpeedRow')),
    timeline('dynamics-results',$('solid3dPlayDynamics'),$('solid3dDynPrevious'),$('solid3dDynNext'),label('solid3dDynFrame'),label('solid3dDynSpeed'),label('solid3dDynLoop'),$('solid3dDynCycle')),
    timeline('thermo-results',$('solid3dPlayThermo'),$('solid3dThermoPrevious'),$('solid3dThermoNext'),label('solid3dThermoFrame'),label('solid3dThermoSpeed'),label('solid3dThermoLoop')));
  for(const el of panel.querySelectorAll('.solid3d-actions'))if(!el.childElementCount)el.remove();
  const statusbar=h('div.solid3d-statusbar',{});
  $('solid3dMetrics').before(statusbar);statusbar.append($('solid3dMetrics'),$('solid3dStatus'));
  $('solid3dInspectorStatus').previousElementSibling.remove();$('solid3dInspectorStatus').hidden=true;
  arrange(document.querySelector('.solid3d-inspector'),'inspector');

  // ------------------------------------------------------------ side panel width
  const WIDTH_KEY='tensora.panel-width.v1',widths=preferences(WIDTH_KEY);
  const LIMITS={shell:{left:[200,460,248],right:[200,460,268]},solid:{left:[270,620,350],right:[190,460,236]}};
  const apply=(kind,side)=>{
    const w=widths[`${kind}-${side}`]||{},value=w.closed?0:w.size||LIMITS[kind][side][2];
    document.documentElement.style.setProperty(`--${kind}-${side}`,`${value}px`);
    document.documentElement.toggleAttribute(`data-${kind}-${side}-closed`,Boolean(w.closed));
    for(const bar of document.querySelectorAll(`[data-splitter="${kind}-${side}"]`)){
      bar.setAttribute('aria-valuenow',value);
      bar.querySelector('button').setAttribute('aria-expanded',String(!w.closed));
    }
    window.dispatchEvent(new Event('resize'));
  };
  function set(kind,side,change){widths[`${kind}-${side}`]={...widths[`${kind}-${side}`],...change};apply(kind,side);write(WIDTH_KEY,widths);}
  function reveal(el){
    const panel=el.closest('.tool-panel,.inspector-panel,.solid3d-panel,.solid3d-inspector');
    if(!panel)return;
    const kind=panel.matches('.solid3d-panel,.solid3d-inspector')?'solid':'shell';
    const side=panel.matches('.tool-panel,.solid3d-panel')?'left':'right';
    if(widths[`${kind}-${side}`]?.closed)set(kind,side,{closed:false});
  }
  function reset(){
    for(const [details,open] of defaults)details.open=open;
    for(const [kind,sides] of Object.entries(LIMITS))for(const [side,[,,size]] of Object.entries(sides))set(kind,side,{closed:false,size});
  }
  window.tensoraPanels={reveal,reset};
  function splitter(host,kind,side){
    const [min,max]=LIMITS[kind][side],sign=side==='left'?1:-1,key=`${kind}-${side}`;
    const label=side==='left'?'左侧栏':'右侧栏';
    const toggle=h('button',{type:'button',title:'收起或展开侧栏','aria-label':label,on:{click:()=>set(kind,side,{closed:!widths[key]?.closed}),pointerdown:e=>e.stopPropagation()}});
    const bar=h(`div.panel-splitter.is-${side}`,{tabIndex:0,role:'separator','aria-label':label,'aria-valuemin':0,'aria-valuemax':max,'aria-orientation':'vertical',title:'拖动调整侧栏宽度，双击恢复',data:{splitter:key}},toggle);
    function translate(){
      const name=window.StudyUI.L(label,side==='left'?'Left sidebar':'Right sidebar');
      bar.setAttribute('aria-label',name);toggle.setAttribute('aria-label',name);
    }
    translate();window.addEventListener('femlanguagechange',translate);
    const size=()=>widths[key]?.closed?0:widths[key]?.size||LIMITS[kind][side][2];
    const move=value=>set(kind,side,value<min*.55?{closed:true}:{closed:false,size:Math.round(Math.max(min,Math.min(max,value)))});
    bar.addEventListener('pointerdown',e=>{
      if(e.button||bar.classList.contains('dragging'))return;
      e.preventDefault();bar.setPointerCapture(e.pointerId);const from=e.clientX,start=size();
      const drag=m=>move(start+sign*(m.clientX-from)),end=()=>{bar.removeEventListener('pointermove',drag);bar.classList.remove('dragging');};
      bar.classList.add('dragging');bar.addEventListener('pointermove',drag);
      bar.addEventListener('lostpointercapture',end,{once:true});
    });
    bar.addEventListener('dblclick',e=>{if(e.target!==toggle)set(kind,side,{closed:false,size:LIMITS[kind][side][2]});});
    bar.addEventListener('keydown',e=>{if(e.target!==bar)return;const step={ArrowLeft:-20,ArrowRight:20}[e.key];if(step){e.preventDefault();move(!size()&&sign*step>0?min:size()+sign*step);}});
    host.append(bar);
  }
  for(const host of document.querySelectorAll('.app-shell'))for(const side of ['left','right'])splitter(host,'shell',side);
  for(const side of ['left','right'])splitter(document.querySelector('.solid3d-page'),'solid',side);
  for(const kind of ['shell','solid'])for(const side of ['left','right'])apply(kind,side);
})();
