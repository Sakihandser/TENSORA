'use strict';
// Uses an isolated local service, a fresh browser profile and the bundled example library.
const assert=require('node:assert/strict');
const test=require('node:test');
const {chrome,startBrowser}=require('./helpers/headless.cjs');

test('workspace navigation and model replacement',{skip:!chrome||process.platform!=='win32',timeout:300000},async t=>{
  const {evaluate,errors}=await startBrowser(t);
  await evaluate(`
    femI18n.setLanguage('zh-CN');
    window.pauseUi=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    window.pressUi=selector=>{
      const el=document.querySelector(selector);
      if(!el?.checkVisibility({visibilityProperty:true})||el.disabled)throw Error('Unavailable control: '+selector+' on '+currentPageKey());
      el.click();
    };
    window.waitUi=async fn=>{
      for(let i=0;i<300;i++){if(fn())return;await new Promise(resolve=>setTimeout(resolve,100));}
      throw Error('Timeout on '+currentPageKey()+': '+String(fn));
    };
    window.exampleUi=async id=>{
      pressUi('#fileMenu summary');await waitUi(()=>document.getElementById('menuExamples'));
      pressUi('#menuExamples');await waitUi(()=>document.querySelector('[data-example="'+id+'"]'));
      pressUi('[data-example="'+id+'"]');
    };
  `);
  await t.test('new example cannot display the last static solution',async()=>{
    const state=await evaluate(`
      await exampleUi('simple-beam');await waitUi(()=>scene.mesh?.elements?.length);
      pressUi('[data-page-tab="calculation"]');await pauseUi();
      pressUi('[data-calculation-tool="start-calculation"]');
      await waitUi(()=>calculationResultData||document.querySelector('#preflightDialog[open]'));
      if(!calculationResultData)pressUi('.preflight-proceed');
      await waitUi(()=>calculationResultData?.elements?.length);
      const first=scene.name;
      pressUi('[data-page-tab="results"]');await pauseUi();
      await exampleUi('hole-plate');await waitUi(()=>scene.name!==first);
      pressUi('[data-page-tab="results"]');await pauseUi();
      return [scene.name,!!calculationResultData,!!resultChannels.static?.data,document.querySelector('[data-step="result"]').parentElement.dataset.state];`);
    assert.deepEqual(state,['圆孔板应力集中',false,false,'todo']);
  });
  await t.test('model type can appear late in JSON and invalid imports leave the model intact',async()=>{
    const state=await evaluate(`
      const file=data=>new File([JSON.stringify(data)],'model.json');
      const data=await (await fetch('./api/examples/cantilever-3d')).json();
      const ok=await tensoraWorkspaceNav.openFile(file({padding:'x'.repeat(5000),...data}));
      const n=tensoraSolid3d.summary().elements;
      const failed=await tensoraWorkspaceNav.openFile(file({...data,mesh:{}}));
      return [ok,n>0,failed,tensoraSolid3d.summary().elements===n,document.getElementById('enableSolid3dModule').checked];`);
    assert.deepEqual(state,[true,true,false,true,true]);
  });
  await t.test('collapsed panel reopens on locate, arrow key and layout reset',async()=>{
    const state=await evaluate(`
      const root=document.documentElement,closed=()=>root.hasAttribute('data-solid-left-closed');
      const bar=document.querySelector('[data-splitter="solid-left"]');
      bar.querySelector('button').click();const a=closed();
      pressUi('[data-step="mesh"]');await pauseUi();const b=closed();
      bar.querySelector('button').click();bar.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}));const c=closed();
      bar.querySelector('button').click();pressUi('#fileMenu summary');await pauseUi();pressUi('#menuResetPanels');
      return [a,b,c,closed(),tensoraSolid3d.summary().elements>0];`);
    assert.deepEqual(state,[true,false,false,false,true]);
  });
  for(const dim of ['2d','3d'])await t.test(dim+' module search, results, library and setup',async()=>{
    const count=await evaluate(`
      pressUi('[data-dimension="${dim}"]');await pauseUi();
      let count=0;
      for(const id of ['static','blast','deformation','fsi','dynamics','thermo',...StudyRegistry.MODULE_IDS]){
        pressUi('#findModule');
        const input=document.getElementById('moduleQuery');
        input.value=id==='dynamics'?'模态':id;
        input.dispatchEvent(new Event('input'));
        if(id==='dynamics')input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));
        else pressUi('#find-'+id);
        await pauseUi();
        const study=StudyRegistry.MODULE_IDS.includes(id);
        const setup=id==='static'?'calculation':study?'study-'+id:id;
        const check=key=>{if(currentPageKey()!==key)throw Error(id+' expected '+key+' got '+currentPageKey());};
        check(setup);
        if(id!=='static')for(const mode of ['results','library','setup']){
          const selector=study?'[data-study-mode="'+mode+'"]':mode==='setup'?'[data-module-setup="'+id+'"]':'[data-page-tab="'+id+'-'+mode+'"]';
          pressUi(selector);await pauseUi();
          check(mode==='setup'||study&&mode==='results'?setup:id+'-'+mode);
          if(!document.querySelector(selector).classList.contains('active'))throw Error(id+' inactive '+mode);
        }
        count++;
      }
      return count;`);
    assert.equal(count,13);
  });
  await t.test('STEP import and mesh generation refresh the active preflight panel',async()=>{
    const stp=require('node:fs').readFileSync(require('node:path').join(__dirname,'fixtures/gmsh-as1-tu-203.stp'),'base64');
    const state=await evaluate(`
      const file=new File([Uint8Array.from(atob('${stp}'),c=>c.charCodeAt(0))],'assembly.stp');
      const ok=await tensoraWorkspaceNav.openFile(file);
      pressUi('[data-step="mesh"]');await pauseUi();
      const panel=document.getElementById('solid3dPreflight'),before=panel.innerText;
      document.getElementById('solid3dMeshSize').value='0.01';pressUi('#solid3dMesh');
      await waitUi(()=>tensoraSolid3d.summary().elements>0);
      return [ok,tensoraSolid3d.summary().elements>100,before,panel.innerText];`);
    assert.ok(state[0]&&state[1]);
    assert.match(state[2],/生成四面体网格/);
    assert.doesNotMatch(state[3],/生成四面体网格/);
  });
  assert.deepEqual(errors,[]);
});
