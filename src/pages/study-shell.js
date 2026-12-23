// Builds the parts of the interface that exist once per study module — ribbon tabs, module
// switches, hub rows and the shared study page — from StudyRegistry. Runs before state.js,
// which collects the tabs and pages. Text is written in Chinese; i18n.js translates it
// through the registry dictionary.
(function(){
  'use strict';
  const R=window.StudyRegistry,UI=window.StudyUI,{h}=UI;

  // One tab per module; settings and results are switched inside the page.
  const tabs=document.querySelector('.ribbon-tabs');
  for(const m of R.MODULES)tabs.append(h('button.ribbon-tab.professional-tab.study-tab',{type:'button',hidden:true,data:{pageTab:`study-${m.id}`,professional:m.id}},m.name[0]));

  // Professional menu: each study joins the column of its category.
  for(const m of R.MODULES)document.querySelector(`[data-module-group="${m.category}"]`)?.append(h('label.mp-switch-row',{},
    h('input',{type:'checkbox',id:`enableStudy-${m.id}`,data:{studySwitch:m.id}}),h('span',{},m.name[0],h('small',{},m.tagline[0]))));
  // Ready-made chains follow the two existing coupling scenarios.
  document.querySelector('.professional-popover .mp-quick-grid')?.append(...R.CHAINS.map(c=>
    h('button.mp-quick-btn',{type:'button',data:{studyChain:c.id}},h('strong',{},c.name[0]),h('small',{},c.text[0]))));

  // 2D and 3D calculation pages: the same switch list.
  const rows=(toggle,open)=>R.MODULES.map(m=>h('div.calc-mp-mod-row',{},
    h('label',{},h('input.mp-toggle-input',{type:'checkbox',data:{[toggle]:m.id}}),h('span',{},m.name[0])),
    h('button.calc-mp-mini-go',{type:'button',hidden:true,data:{[open]:`study-${m.id}`}},'设置 →')));
  document.querySelector('#calcMultiphysicsSection .calc-mp-mod-list')?.append(...rows('calcModuleToggle','calcModuleOpen'));
  document.querySelector('#solid3dCalcMpDrawer .calc-mp-mod-list')?.append(...rows('s3ModToggle','s3ModOpen'));

  // The page itself. `data-page` follows the open module (see tabs.js).
  const actions=(prefix)=>[
    h(`button.blast-primary#${prefix}Run`,{type:'button'},'开始计算'),
    h(`button.run-pause#${prefix}Pause`,{type:'button',disabled:true,data:{pauseFor:`${prefix}Cancel`,runUrl:'./api/studies/buckling/runs',runKey:prefix==='study'?'2d':'3d',status:`${prefix}RunStatus`}},'暂停'),
    h(`button#${prefix}Cancel`,{type:'button',disabled:true},'取消')];
  const modes=prefix=>h('div.mp-mode-switch.study-modes',{role:'tablist'},
    h(`button.mp-mode-btn#${prefix}ModeSetup`,{type:'button',role:'tab'},'设置'),h(`button.mp-mode-btn#${prefix}ModeResults`,{type:'button',role:'tab'},'结果'),h(`button.mp-mode-btn#${prefix}ModeLibrary`,{type:'button',role:'tab'},'材料库'));
  const page=h('main.page-view.blast-page.thermo-page.study-page#studyPage',{hidden:true,data:{page:'study'}},
    h('header.blast-page-heading',{},
      h('div',{},h('span.blast-eyebrow#studyEyebrow',{}),h('h1#studyTitle',{}),h('p#studyTagline',{})),
      h('div.blast-heading-actions',{},modes('study'),...actions('study'))),
    h('section.deformation-progress-panel#studyProgress',{hidden:true}),
    h('p.blast-status#studyRunStatus',{role:'status'}),
    h('div#studySetup',{},
      h('section.preflight-page#studyPreflight',{}),
      h('div.blast-workbench',{},h('div#studyForm',{}),
        h('aside.blast-model-panel',{},h('section.blast-card',{},
          h('div.blast-preview-heading',{},h('h2',{},'模型与边界'),h('span#studyModelName',{})),
          h('canvas#studyPreview',{'aria-label':'模型预览，可点选边界'}),h('div.thermo-preview-legend#studyPreviewLegend',{}),
          h('p.blast-note#studyPreviewHint',{})),
        h('section.blast-card',{},h('h2',{},'网格与求解器'),h('p.blast-note#studyMesh',{data:{specialtyMeshStatus:''}}),
          h('p.blast-note#studySolver',{}),h('div.blast-model-actions',{},h('button#studyToMesh',{type:'button'},'网格设置'),h('button#studyToModel',{type:'button'},'编辑模型')))))),
    h('div#studyResults',{hidden:true}));
  // Material library of the open module, filled by study-library.js.
  const library=h('main.page-view.blast-library-page.thermo-library-page.study-library-page#studyLibraryPage',{hidden:true,data:{page:'study-library'}});
  document.getElementById('solid3dPage')?.before(page,library);

  // 3D stage in the side panel of the 3D workspace.
  const stage=h('div.solid3d-stage.study-stage#solid3dStudyStage',{hidden:true,data:{solid3dStage:'study study-results'}},
    h('p#solid3dStudyTagline',{}),modes('solid3dStudy'),
    h('div.solid3d-actions',{},...actions('solid3dStudy')),
    h('section.deformation-progress-panel#solid3dStudyProgress',{hidden:true}),h('p#solid3dStudyRunStatus',{role:'status'}),
    h('div#solid3dStudySetup',{},h('section#solid3dStudyPreflight',{}),h('div#solid3dStudyForm',{})),
    h('div#solid3dStudyResults',{hidden:true}));
  document.querySelector('#solid3dPage [data-solid3d-stage~="thermo-results"][data-solid3d-stage~="results"]')?.before(stage);
})();
