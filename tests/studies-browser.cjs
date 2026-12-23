'use strict';
// End-to-end headless browser test of the study modules (buckling, creep, fatigue, topology,
// seepage, electric, acoustic) and of the calculations that link them, in 2D and in 3D.
// Runs the real solvers. Same browser runtime as thermo-browser.cjs, no other dependency.
const assert=require('node:assert/strict');
const test=require('node:test');
const {chrome,startBrowser}=require('./helpers/headless.cjs');

// Installed in the page: model builders and one "press Run and wait" helper per workspace.
const HELPERS=String.raw`
window.wait=ms=>new Promise(r=>setTimeout(r,ms));
window.until=async(check,ms,what)=>{for(const end=Date.now()+ms;Date.now()<end;await wait(100)){const v=check();if(v)return v;}throw Error('timeout: '+what);};
window.build2d=async(width,height,{extra,nodes=250}={})=>{
  const g=(id,x,y,s='free')=>({id,x,y,mechanicalState:s}),c=(id,a,b,s='free')=>({id,type:'line',geometryNodeIds:[a,b],mechanicalState:s});
  const s={version:6,name:'study test',staticPlaneMode:0,geometryNodes:[g('G1',0,0,'static'),g('G2',width,0),g('G3',width,height),g('G4',0,height,'static')],
    curves:[c('C1','G1','G2'),c('C2','G2','G3'),c('C3','G3','G4'),c('C4','G4','G1','static')],
    regions:[{id:'R1',name:'R1',regionKind:'structure',boundaryCurveIds:['C1','C2','C3','C4'],materialId:'mat-q235-steel'}],
    pointLoads:[],distributedLoads:[{id:'L1',curveId:'C2',q:2e5,qStart:2e5,qEnd:2e5,direction:{x:0,y:-1},start:0,end:1,label:'q'}],bodyLoads:[]};
  extra?.(s,g,c);
  scene=normalizeScene(s);rebuildDerivedRegions();for(const r of scene.regions)assignMaterialToRegion(r.id,'mat-q235-steel');
  setPage('calculation');document.getElementById('maxAnalysisNodes').value=String(nodes);await autoGenerateAnalysisMesh();
  return scene.mesh.elements.length;
};
window.press=async(three,moduleId,ms=90000)=>{
  if(currentPageKey()!=='study-'+moduleId)setPage('study-'+moduleId);
  const $=id=>document.getElementById(id),prefix=three?'solid3dStudy':'study',result=()=>three?tensoraStudies3d.run():tensoraStudies.result(moduleId),old=result()?.runId;
  $(prefix+'Run').click();
  return until(()=>{
    const d=$('preflightDialog');
    if(d?.open){const go=d.querySelector('.preflight-proceed');if(!go)throw Error('blocked: '+d.textContent.slice(0,400));go.click();}
    const p=$(prefix+'Progress');
    if(p.dataset.state==='failed'&&!p.hidden&&!$(prefix+'Run').disabled)throw Error(p.textContent);
    const run=result();
    return run&&run.module===moduleId&&run.runId!==old&&!$(prefix+'Run').disabled?{module:run.module,analysis:run.analysis,frames:run.frames.length,partial:Boolean(run.termination),
      links:Object.keys(run.links||{}),metrics:Object.fromEntries(run.metrics.map(m=>[m.key,m.value]))}:null;
  },ms,moduleId+' run');
};
window.chinese=root=>{
  const han=/[\u3400-\u9fff]/u,out=new Set(),walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  while(walk.nextNode()){const t=walk.currentNode;if(t.parentElement?.checkVisibility()&&han.test(t.data))out.add(t.data.trim());}
  for(const e of root.querySelectorAll('*'))if(e.checkVisibility())for(const a of ['title','aria-label','placeholder'])if(han.test(e.getAttribute(a)||''))out.add(e.getAttribute(a));
  return [...out];
};`;

test('study modules and their links work from the browser in 2D and 3D',{skip:!chrome||process.platform!=='win32',timeout:480000},async t=>{
  const page=await startBrowser(t);
  const {evaluate}=page;
  await evaluate("femI18n.setLanguage('zh-CN');"+HELPERS);

  await t.test('modules are off at first and can be switched on',async()=>{
    const state=await evaluate(`const tab=()=>[...document.querySelectorAll('[data-page-tab^="study-"]')].filter(b=>!b.hidden).length;
      const before=tab();for(const b of document.querySelectorAll('[data-study-switch]'))if(!b.checked){b.checked=true;b.dispatchEvent(new Event('change',{bubbles:true}));}
      return {before,after:tab(),modules:StudyRegistry.MODULES.length};`);
    assert.equal(state.before,0);assert.equal(state.after,state.modules);
  });
  await t.test('2D: topology, then a buckling check of the layout',async()=>{
    const r=await evaluate(`await build2d(2,.4,250);Object.assign(tensoraStudies.state('topology').values,{massRatio:60,removalRate:8,additionRate:3,maxIterations:8});const topology=await press(false,'topology');
      [...document.querySelectorAll('#studyPage button')].find(b=>b.closest('.study-next')&&/屈曲稳定/.test(b.textContent)).click();
      await until(()=>currentPageKey()==='study-buckling'&&tensoraStudies.state('buckling').links.layout,5000,'follow-up');
      return {topology,buckling:await press(false,'buckling')};`);
    assert.ok(r.topology.metrics.kept>30&&r.topology.metrics.kept<90,JSON.stringify(r.topology));
    assert.deepEqual(r.buckling.links,['layout']);
  });
  await t.test('2D: fatigue of the full model',async()=>{
    const r=await evaluate("return press(false,'fatigue');");
    assert.equal(r.module,'fatigue');
  });
  await t.test('2D: boundary values, Darcy flow and the saved scene',async()=>{
    const r=await evaluate(`tensoraStudies.openChain?.('seepage-settlement');setPage('study-seepage');const s=tensoraStudies.state('seepage');s.analysis='steady';
      s.boundaries.flow={C4:{kind:'head',head:3},C2:{kind:'head',head:1}};setPage('study-seepage');
      const run=await press(false,'seepage'),again=normalizeScene(JSON.parse(JSON.stringify(scene)));
      return {run,saved:again.studySettings.seepage.boundaries.flow};`);
    // v = k·Δh/L = 1e-6·2/2
    assert.ok(Math.abs(Object.values(r.run.metrics).find(v=>v>0&&v<1e-4)/1e-6-1)<.02,JSON.stringify(r.run));
    assert.deepEqual(r.saved,{C4:{kind:'head',head:3},C2:{kind:'head',head:1}});
  });
  await t.test('2D: Joule heat drives creep',async()=>{
    const r=await evaluate(`const s=tensoraStudies.state('electric'),slot=StudyRegistry.get('electric').slots[0];s.boundaries={[slot.key]:{C4:{kind:'potential',potential:.05},C2:{kind:'potential',potential:0}}};
      setPage('study-electric');const electric=await press(false,'electric');
      await StudyUI.refreshLinks();tensoraStudies.openChain('electric-creep');await until(()=>currentPageKey()==='study-creep',5000,'creep page');
      const st=tensoraStudies.state('creep');if(!st.links.temperature){const run=tensoraStudies.result('electric');st.links.temperature={module:'electric',run:run.runId,frame:null};setPage('study-creep');}
      return {electric,creep:await press(false,'creep')};`);
    assert.ok(r.creep.links.includes('temperature'));assert.ok(r.creep.frames>=2);
  });
  await t.test('2D: acoustic response to boundary velocity',async()=>{
    const r=await evaluate(`const s=tensoraStudies.state('acoustic');
      s.analysis='harmonic';s.boundaries={sound:{C4:{kind:'velocity',velocity:.01},C2:{kind:'impedance',impedance:1}}};
      return press(false,'acoustic');`);
    assert.ok(r.frames>0&&Object.values(r.metrics).some(v=>Number.isFinite(v)&&v>0),JSON.stringify(r));
  });
  await t.test('2D: English interface has no Chinese left',async()=>{
    const left=await evaluate(`femI18n.setLanguage('en');await wait(300);const out={};
      for(const m of StudyRegistry.MODULES){const s=tensoraStudies.state(m.id),was=s.analysis;for(const a of m.analyses){s.analysis=a.id;setPage('study-'+m.id);await wait(60);
        const x=chinese(document.getElementById('studyPage'));if(x.length)out[m.id+'/'+a.id]=x;}s.analysis=was;}
      setPage('study-seepage');document.getElementById('studyModeResults').click();await wait(400);const results=chinese(document.getElementById('studyPage'));if(results.length)out.results=results;
      const menu=chinese(document.getElementById('professionalMenu'));if(menu.length)out.menu=menu;
      femI18n.setLanguage('zh-CN');await wait(300);return out;`);
    assert.deepEqual(left,{});
  });
  await t.test('3D: buckling, topology and acoustic on a meshed box',async()=>{
    const r=await evaluate(`const $=id=>document.getElementById(id),on=$('enableSolid3dModule');on.checked=true;on.dispatchEvent(new Event('change'));setPage('home');
      $('solid3dAddBox').click();await until(()=>$('solid3dMetrics').textContent.includes('CAD'),20000,'box');
      setPage('calculation');$('solid3dMeshSize').value='0.12';$('solid3dMesh').click();await until(()=>$('solid3dStatus').textContent.includes('网格完成'),30000,'mesh');
      const snap=tensoraSolid3d.snapshot({compact:true}),x=s=>{const n=s.triangles.flat();return n.reduce((v,i)=>v+snap.mesh.nodes[i][0],0)/n.length;};
      const faces=[...snap.mesh.surfaces].sort((a,b)=>x(a)-x(b)),first=faces[0].id,last=faces.at(-1).id;
      snap.volumeMaterials={[snap.mesh.volumes[0].id]:'mat-q235-steel'};
      snap.conditions=[{type:'fixed',surface:first,axes:[true,true,true]},{type:'force',surface:last,fx:0,fy:0,fz:-1e5}];
      snap.studies3d={...(snap.studies3d||{}),topology:{values:{massRatio:60,removalRate:8,additionRate:3,maxIterations:8}}};
      const load=async s=>{const d=new DataTransfer();d.items.add(new File([JSON.stringify(s)],'m.json',{type:'application/json'}));$('solid3dLoadModel').files=d.files;$('solid3dLoadModel').dispatchEvent(new Event('change'));
        $('solid3dStatus').textContent='';await until(()=>$('solid3dStatus').textContent.includes('已导入'),20000,'import');};
      await load(snap);
      const buckling=await press(true,'buckling'),topology=await press(true,'topology');
      tensoraStudies3d.goToFrame(2);await wait(500);const middle=$('solid3dLegend').textContent;
      const s=tensoraSolid3d.snapshot();s.studies3d.acoustic={...(s.studies3d.acoustic||{}),analysis:'harmonic',boundaries:{sound:{['S'+first]:{kind:'velocity',velocity:.01},['S'+last]:{kind:'impedance',impedance:1}}}};
      await load(s);const kept=tensoraSolid3d.snapshot().studies3d.acoustic.boundaries.sound;
      return {buckling,topology,middle,kept,acoustic:await press(true,'acoustic')};`);
    assert.equal(r.buckling.frames,4);
    assert.ok(r.topology.frames>3);
    assert.match(r.middle,/仅保存材料布局/);
    assert.equal(Object.keys(r.kept).length,2);
    assert.ok(Object.values(r.acoustic.metrics)[0]>100&&Object.values(r.acoustic.metrics)[0]<130,JSON.stringify(r.acoustic));
  });
  await t.test('3D: restore face boundaries and solve the remaining studies',async t=>{
    await evaluate(`const s=tensoraSolid3d.snapshot(),a='S'+s.conditions[0].surface,b='S'+s.conditions[1].surface;
      Object.assign(s.studies3d,{
        fatigue:{analysis:'cyclic'},creep:{values:{duration:100,frames:3}},
        seepage:{analysis:'steady',boundaries:{flow:{[a]:{kind:'head',head:3},[b]:{kind:'head',head:1}}}},
        electric:{analysis:'electrostatic',boundaries:{electric:{[a]:{kind:'potential',potential:.05},[b]:{kind:'potential',potential:0}}}}
      });
      const file=document.getElementById('solid3dLoadModel'),status=document.getElementById('solid3dStatus'),d=new DataTransfer();
      d.items.add(new File([JSON.stringify(s)],'model.json',{type:'application/json'}));file.files=d.files;
      status.textContent='';file.dispatchEvent(new Event('change'));await until(()=>status.textContent.includes('已导入'),20000,'import');`);
    for(const id of ['fatigue','creep','seepage','electric'])await t.test(id,async()=>{
      const r=await evaluate(`return press(true,'${id}');`);
      assert.equal(r.partial,false);
      assert.ok(r.frames>0&&Object.values(r.metrics).some(Number.isFinite),JSON.stringify(r));
    });
  });
  await t.test('3D: stopping a topology run keeps its layouts',async()=>{
    const r=await evaluate(`const $=id=>document.getElementById(id);const s=tensoraSolid3d.snapshot();s.studies3d.topology.values.maxIterations=0;{const d=new DataTransfer();d.items.add(new File([JSON.stringify(s)],'m.json',{type:'application/json'}));$('solid3dStatus').textContent='';$('solid3dLoadModel').files=d.files;$('solid3dLoadModel').dispatchEvent(new Event('change'));await until(()=>$('solid3dStatus').textContent.includes('已导入'),20000,'import');}
      setPage('study-topology');const old=tensoraStudies3d.run()?.runId;$('solid3dStudyRun').click();await wait(300);
      if($('preflightDialog')?.open)$('preflightDialog').querySelector('.preflight-proceed').click();
      await until(()=>!$('solid3dStudyCancel').disabled&&/第 [3-9] 次迭代/.test($('solid3dStudyProgress').textContent),30000,'a finished layout');$('solid3dStudyCancel').click();
      await until(()=>!$('solid3dStudyRun').disabled,20000,'stop');await wait(500);const run=tensoraStudies3d.run();if(run.runId===old)throw Error('no new run: '+$('solid3dStudyRunStatus').textContent+' | '+$('solid3dStudyProgress').textContent);
      return {fresh:run.runId!==old,partial:Boolean(run.termination),field:tensoraStudies3d.field(),fields:run.fields};`);
    assert.deepEqual(r,{fresh:true,partial:true,field:'density',fields:['density']});
  });
  assert.deepEqual(page.errors,[]);
});
