'use strict';
// End-to-end headless browser test for the 2D and 3D thermo-mechanical workspace
// using the bundled Chromium runtime (browser/chrome-win64/chrome.exe) via CDP
// over Node's built-in WebSocket (zero external test dependencies).
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const fs=require('node:fs');
const fsp=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {setTimeout:delay}=require('node:timers/promises');
const test=require('node:test');

const root=path.resolve(__dirname,'..');
const browserCandidates=[
  process.env.TENSORA_TEST_BROWSER,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  path.join(root,'browser','chrome-win64','chrome.exe')
].filter(Boolean);
const chromeExe=browserCandidates.find(p=>fs.existsSync(p))||'';

function killTree(pid){
  if(!pid)return;
  if(process.platform==='win32'){
    try{require('node:child_process').execFileSync(path.join(process.env.SystemRoot||'C:\\Windows','System32','taskkill.exe'),['/F','/T','/PID',String(pid)],{windowsHide:true,stdio:'ignore'});}catch{}
  }else{
    try{process.kill(pid,'SIGKILL');}catch{}
  }
}

async function openCdpPage(url,profileDir){
  const child=spawn(chromeExe,[
    '--headless=new','--no-first-run','--no-default-browser-check','--no-proxy-server',
    '--use-gl=angle','--use-angle=swiftshader',
    '--disable-background-networking','--window-size=1500,1000',
    '--remote-debugging-address=127.0.0.1','--remote-debugging-port=0',
    `--user-data-dir=${profileDir}`,'about:blank'
  ],{windowsHide:true,stdio:'ignore'});
  const portFile=path.join(profileDir,'DevToolsActivePort');
  let port=null;
  for(let i=0;i<100;i++){
    try{
      const txt=await fsp.readFile(portFile,'utf8');
      const p=Number(txt.trim().split(/\r?\n/)[0]);
      if(Number.isInteger(p)&&p>0){port=p;break;}
    }catch{/* waiting */}
    await delay(100);
  }
  assert.ok(port,'Headless Chromium/Edge did not open DevToolsActivePort');
  let target=null;
  for(let i=0;i<80;i++){
    try{
      const list=await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target=list.find(t=>t.type==='page');
      if(target)break;
    }catch{/* waiting */}
    await delay(100);
  }
  assert.ok(target,'Headless page target not found');

  const ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
  let seq=0;
  const pending=new Map(),errors=[];
  ws.onmessage=ev=>{
    const msg=JSON.parse(ev.data);
    if(msg.id&&pending.has(msg.id)){
      const {resolve,reject}=pending.get(msg.id);pending.delete(msg.id);
      if(msg.error)reject(Error(msg.error.message));else resolve(msg.result);
    }else if(msg.method==='Runtime.exceptionThrown'){
      const d=msg.params.exceptionDetails;
      errors.push(`${d?.url||''}:${d?.lineNumber||0} ${d?.exception?.description||d?.text||'Runtime error'}`);
    }else if(msg.method==='Page.javascriptDialogOpening'){
      errors.push(`JS dialog (${msg.params.type}): ${msg.params.message}`);
      ws.send(JSON.stringify({id:++seq,method:'Page.handleJavaScriptDialog',params:{accept:false}}));
    }else if(msg.method==='Network.responseReceived'&&msg.params.response.status>=400){
      errors.push(`HTTP ${msg.params.response.status} ${msg.params.response.url}`);
    }
  };
  const send=(method,params={})=>new Promise((resolve,reject)=>{
    const id=++seq;
    const hint=params.expression?` [${params.expression.replace(/\s+/g,' ').slice(0,100)}]`:'';
    const timer=setTimeout(()=>{pending.delete(id);reject(Error(`CDP timeout: ${method}${hint} errors=${JSON.stringify(errors)}`));},20000);
    pending.set(id,{
      resolve:v=>{clearTimeout(timer);resolve(v);},
      reject:e=>{clearTimeout(timer);reject(e);}
    });
    ws.send(JSON.stringify({id,method,params}));
  });
  ws.onclose=()=>{
    for(const {reject} of pending.values())reject(Error('CDP WebSocket closed'));
    pending.clear();
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Network.enable');
  await send('Page.navigate',{url});

  const evaluate=async expression=>{
    const res=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
    if(res.exceptionDetails)throw Error(res.exceptionDetails.exception?.description||res.exceptionDetails.text||'Eval error');
    return res.result?.value;
  };
  const waitFor=async(fnExpr,timeoutMs=25000)=>{
    const end=Date.now()+timeoutMs;
    while(Date.now()<end){
      const ok=await evaluate(`Boolean((${fnExpr})())`);
      if(ok)return;
      await delay(120);
    }
    const diag=await evaluate(`(() => ({
      page: typeof currentPageKey === 'function' ? currentPageKey() : null,
      preflightOpen: Boolean(document.getElementById('preflightDialog')?.open),
      preflightText: document.getElementById('preflightDialog')?.textContent?.slice(0,200) || '',
      thermoStatus: document.getElementById('thermoStatus')?.textContent || '',
      solid3dStatus: document.getElementById('solid3dStatus')?.textContent || '',
      solid3dMetrics: document.getElementById('solid3dMetrics')?.textContent || '',
      solid3dThermoStatus: document.getElementById('solid3dThermoStatus')?.textContent || '',
      solid3dThermoSummary: document.getElementById('solid3dThermoSummary')?.textContent || '',
      thermoResult: typeof thermoResult !== 'undefined' && thermoResult ? thermoResult.solver : null
    }))()`).catch(()=>null);
    throw Error(`Timed out waiting for: ${fnExpr}\ndiag=${JSON.stringify(diag)}\nerrors=${JSON.stringify(errors)}`);
  };
  const close=async()=>{
    try{ws.close();}catch{}
    killTree(child.pid);
    await Promise.race([new Promise(resolve=>child.once('exit',resolve)),delay(2000)]);
  };
  return {evaluate,waitFor,errors,close};
}

test('2D and 3D thermo-mechanical UI end-to-end with CalculiX 2.22, MFEM 4.10 and EN/ZH toggle',
  {skip:!fs.existsSync(chromeExe),timeout:180000},async t=>{
  const work=await fsp.mkdtemp(path.join(os.tmpdir(),'tensora-thermo-ui-'));
  let cdp;
  t.after(async()=>{
    try { await cdp?.close(); }
    finally { await fsp.rm(work,{recursive:true,force:true,maxRetries:3}).catch(()=>{}); }
  });
  const server=spawn(process.execPath,['server.js'],{
    cwd:root,windowsHide:true,
    env:{...process.env,PORT:'0',FEM_OPEN_BROWSER:'0',TENSORA_RECOVERY_DIR:path.join(work,'recovery'),TENSORA_THERMO_RUNS_DIR:path.join(work,'runs')}
  });
  const serverClosed=new Promise(resolve=>server.once('close',resolve));
  t.after(async()=>{killTree(server.pid);await Promise.race([serverClosed,delay(2000)]);});
  const url=await new Promise((resolve,reject)=>{
    let out='';
    server.stdout.on('data',c=>{out+=c;const m=out.match(/http:\/\/127\.0\.0\.1:\d+\//);if(m)resolve(m[0]);});
    server.once('error',reject);server.once('exit',code=>reject(Error('server exit '+code)));
  });

  cdp=await openCdpPage(url,path.join(work,'profile'));

  await cdp.waitFor('() => typeof window.femSketchApi !== "undefined" && materialLibrary.length > 0',15000);

  // Enable Thermo-mechanical specialty module and verify tabs (including Thermo Library) appear.
  const enabled=await cdp.evaluate(`(() => {
    document.getElementById('enableThermoModule').checked = true;
    document.getElementById('enableThermoModule').dispatchEvent(new Event('change'));
    return {
      summary: document.getElementById('professionalSummary').textContent,
      tabHidden: document.querySelector('[data-page-tab="thermo"]').hidden,
      libTabHidden: document.querySelector('[data-page-tab="thermo-library"]').hidden
    };
  })()`);
  assert.match(enabled.summary,/热力耦合/);
  assert.equal(enabled.tabHidden,false);
  assert.equal(enabled.libTabHidden,false);

  // Open Thermo Material Library page, verify 21 presets load, filter by category, and verify Material Bindings lists thermo library!
  await cdp.waitFor('() => typeof thermoMaterialLibrary !== "undefined" && thermoMaterialLibrary.length >= 20',15000);
  const libCheck=await cdp.evaluate(`(() => {
    setPage('thermo-library');
    renderThermoLibrary();
    const total = document.querySelectorAll('#thermoLibraryList .thermo-library-item').length;
    document.getElementById('thermoLibraryCategory').value = 'ceramic';
    document.getElementById('thermoLibraryCategory').dispatchEvent(new Event('change'));
    const ceramicCount = document.querySelectorAll('#thermoLibraryList .thermo-library-item').length;
    document.getElementById('thermoLibraryCategory').value = 'all';
    document.getElementById('thermoLibraryCategory').dispatchEvent(new Event('change'));
    const tempRows = document.querySelectorAll('#thermoLibraryTempTableBody tr').length;
    setPage('material-bindings');
    document.getElementById('materialBindingsLibrary').value = 'thermo';
    document.getElementById('materialBindingsLibrary').dispatchEvent(new Event('change'));
    const boundBase = document.querySelectorAll('#materialBindingsBaseList .mb-branch').length;
    return { total, ceramicCount, tempRows, boundBase };
  })()`);
  assert.ok(libCheck.total>=20,`thermo library items=${libCheck.total}`);
  assert.equal(libCheck.ceramicCount,4,`ceramic items=${libCheck.ceramicCount}`);
  assert.ok(libCheck.tempRows>=2,`tempTable rows=${libCheck.tempRows}`);
  assert.ok(libCheck.boundBase>=15,`pre-bound thermo branches=${libCheck.boundBase}`);

  // Create a 2D 1m x 0.2m Q235 steel bar, fix left edge, generate TRI3 mesh.
  const meshInfo=await cdp.evaluate(`(async () => {
    const beam = {
      version: 6, name: 'Thermal Bar 2D', staticPlaneMode: 0,
      geometryNodes: [
        {id:'G1',x:0,y:0,mechanicalState:'static'},
        {id:'G2',x:1,y:0,mechanicalState:'free'},
        {id:'G3',x:1,y:0.2,mechanicalState:'free'},
        {id:'G4',x:0,y:0.2,mechanicalState:'static'}
      ],
      curves: [
        {id:'C1',type:'line',geometryNodeIds:['G1','G2'],mechanicalState:'free'},
        {id:'C2',type:'line',geometryNodeIds:['G2','G3'],mechanicalState:'free'},
        {id:'C3',type:'line',geometryNodeIds:['G3','G4'],mechanicalState:'free'},
        {id:'C4',type:'line',geometryNodeIds:['G4','G1'],mechanicalState:'static'}
      ],
      regions: [{id:'R1',name:'R1',regionKind:'structure',boundaryCurveIds:['C1','C2','C3','C4'],materialId:'mat-q235-steel'}],
      pointLoads: [], distributedLoads: [], bodyLoads: []
    };
    scene = normalizeScene(beam);
    rebuildDerivedRegions();
    assignMaterialToRegion('R1', 'mat-q235-steel');
    setPage('calculation');
    document.getElementById('maxAnalysisNodes').value = '160';
    await autoGenerateAnalysisMesh();
    return { nodes: scene.analysisNodes.length, elements: scene.mesh.elements.length };
  })()`);
  assert.ok(meshInfo.elements>20,`2D mesh elements=${meshInfo.elements}`);

  // Configure thermal BCs (C4 fixed 120 C, C2 convection h=50 Tinf=20 C) and run MFEM 4.10!
  await cdp.evaluate(`(() => {
    setPage('thermo');
    thermoState().boundaries = {
      C4: { kind: 'temperature', temperature: 120 },
      C2: { kind: 'convection', coefficient: 50, ambient: 20 }
    };
    document.getElementById('thermoSolver').value = 'mfem';
    document.getElementById('thermoSolver').dispatchEvent(new Event('change'));
    renderThermoSetup();
    document.getElementById('startThermo').click();
  })()`);
  await cdp.waitFor('() => currentPageKey() === "thermo-results" && thermoResult && thermoFrame');
  const res2dMfem=await cdp.evaluate(`(() => ({
    solver: thermoResult.solver,
    tmin: thermoResult.frames[0].stats.temp[0],
    tmax: thermoResult.frames[0].stats.temp[1],
    umax: thermoResult.frames[0].stats.umag[1],
    fieldVal: document.getElementById('thermoField').value
  }))()`);
  assert.equal(res2dMfem.solver,'MFEM 4.10');
  assert.equal(res2dMfem.fieldVal,'temp');
  assert.ok(Math.abs(res2dMfem.tmax-120)<0.2,`MFEM Tmax=${res2dMfem.tmax}`);
  assert.ok(res2dMfem.tmin>65&&res2dMfem.tmin<75,`MFEM Tmin=${res2dMfem.tmin}`);
  assert.ok(res2dMfem.umax>5e-4,`MFEM thermal expansion umax=${res2dMfem.umax}`);

  // Switch solver to CalculiX 2.22, verify scalar override clears tempTable column cleanly,
  // run steady multi-increment (steadyFrames=3) and verify reaction/evolution curves & export input button!
  const overrideCheck=await cdp.evaluate(`(() => {
    setPage('thermo');
    document.getElementById('thermoSolver').value = 'calculix';
    document.getElementById('thermoSolver').dispatchEvent(new Event('change'));
    document.getElementById('thermoSteadyFrames').value = '3';
    document.getElementById('thermoSteadyFrames').dispatchEvent(new Event('change'));
    // Test manual scalar override of k on auto-linked Q235 card strips thermalConductivity from tempTable!
    const kInput = document.querySelector('#thermoMaterials input[type="number"]');
    kInput.value = '60';
    kInput.dispatchEvent(new Event('change'));
    const matState = thermoState().materials['mat-q235-steel'];
    const kStripped = matState && matState.thermalConductivity === 60 && !matState.tempTable.some(r => r.thermalConductivity != null);
    // Reset material override back to auto-linked card before running CalculiX comparison.
    delete thermoState().materials['mat-q235-steel'];
    renderThermoMaterials();
    document.getElementById('startThermo').click();
    return { kStripped };
  })()`);
  assert.equal(overrideCheck.kStripped,true,'Manual scalar k override should strip k column from tempTable');
  await cdp.waitFor('() => currentPageKey() === "thermo-results" && thermoResult?.solver === "CalculiX 2.22" && thermoFrame');
  const res2dCcx=await cdp.evaluate(`(async () => {
    document.getElementById('thermoShowFluxArrows').checked = true;
    renderThermoResults();
    const kpiCount = document.querySelectorAll('#thermoMetricsStrip .thermo-metric-card').length;
    const stepRows = document.querySelectorAll('#thermoStepTable tbody tr').length;
    const frameTitle = document.getElementById('thermoFrameTitle').textContent;
    const curveHeading = document.getElementById('thermoCurveHeading').textContent;
    // Click row 0 in step table and confirm frame jumps to 0 and activates row 0!
    document.querySelector('#thermoStepTable tbody tr').click();
    await new Promise(r => setTimeout(r, 120));
    const jumpedIndex = thermoFrame.index;
    const row0Active = document.querySelector('#thermoStepTable tbody tr').classList.contains('active');
    // Pick node 0 probe directly and confirm multi-field probe pills appear!
    const p0 = thermoCamera.project(thermoCamera.nodePosition(0));
    const rect = document.getElementById('thermoCanvas').getBoundingClientRect();
    await pickThermoProbe({ clientX: rect.left + p0[0], clientY: rect.top + p0[1] });
    const probePills = document.querySelectorAll('#thermoProbeValues .thermo-probe-pill').length;
    return {
      solver: thermoResult.solver,
      frames: thermoResult.frames.length,
      curveCount: document.getElementById('thermoCurve').options.length,
      exportInpDisabled: document.getElementById('thermoExportInput').disabled,
      kpiCount, stepRows, frameTitle, curveHeading, jumpedIndex, row0Active, probePills,
      tmin: thermoResult.frames.at(-1).stats.temp[0],
      tmax: thermoResult.frames.at(-1).stats.temp[1],
      umax: thermoResult.frames.at(-1).stats.umag[1]
    };
  })()`);
  assert.ok(res2dCcx.frames>=2,`steadyFrames=3 should produce multiple frames, got ${res2dCcx.frames}`);
  assert.ok(res2dCcx.curveCount>=3,`multi-frame steady should populate curves, got ${res2dCcx.curveCount}`);
  assert.equal(res2dCcx.exportInpDisabled,false,'Export solver input button should be enabled');
  assert.ok(res2dCcx.kpiCount>=3,`KPI cards=${res2dCcx.kpiCount}`);
  assert.equal(res2dCcx.stepRows,res2dCcx.frames,`step table rows=${res2dCcx.stepRows}`);
  assert.equal(res2dCcx.frameTitle,'载荷步');
  assert.equal(res2dCcx.curveHeading,'加载响应曲线');
  assert.equal(res2dCcx.jumpedIndex,0,'Clicking row 0 in step table should jump to frame 0');
  assert.equal(res2dCcx.row0Active,true,'Row 0 should have .active class');
  assert.ok(res2dCcx.probePills>=4,`Multi-field probe pills=${res2dCcx.probePills}`);
  assert.ok(Math.abs(res2dCcx.tmin-res2dMfem.tmin)<1.5,`CalculiX vs MFEM Tmin: ${res2dCcx.tmin} vs ${res2dMfem.tmin}`);
  assert.ok(Math.abs(res2dCcx.umax-res2dMfem.umax)/res2dCcx.umax<0.05,`CalculiX vs MFEM umax: ${res2dCcx.umax} vs ${res2dMfem.umax}`);

  // Switch to English UI on thermo-library and thermo-results and confirm zero untranslated Chinese in key labels.
  const enCheck=await cdp.evaluate(`(async () => {
    window.femI18n.setLanguage('en');
    const tab = document.querySelector('[data-page-tab="thermo"]').textContent;
    const resTab = document.querySelector('[data-page-tab="thermo-results"]').textContent;
    const inpBtn = document.getElementById('thermoExportInput').textContent;
    setPage('thermo-library');
    renderThermoLibrary();
    await new Promise(r => setTimeout(r, 30));
    const firstCardDetail = document.querySelector('#thermoLibraryList .thermo-library-item small')?.textContent || '';
    const modelHelp = document.getElementById('thermoLibraryModelHelp')?.textContent || '';
    return { tab, resTab, inpBtn, firstCardDetail, modelHelp };
  })()`);
  assert.equal(enCheck.tab,'Thermo-mechanical');
  assert.equal(enCheck.resTab,'Results');
  assert.equal(enCheck.inpBtn,'Export solver input');
  assert.doesNotMatch(enCheck.firstCardDetail,/[\u3400-\u9fff]/u,enCheck.firstCardDetail);
  assert.doesNotMatch(enCheck.modelHelp,/[\u3400-\u9fff]/u,enCheck.modelHelp);
  await cdp.evaluate(`window.femI18n.setLanguage('zh-CN');`);

  // Switch to 3D mode, build a 1 x 0.2 x 0.2 box, mesh with Gmsh, fix one face, assign thermal BCs and solve with CalculiX!
  await cdp.evaluate(`(() => {
    document.getElementById('enableSolid3dModule').checked = true;
    document.getElementById('enableSolid3dModule').dispatchEvent(new Event('change'));
    setPage('home');
    document.getElementById('solid3dAddBox').click();
  })()`);
  await cdp.waitFor('() => document.getElementById("solid3dMetrics").textContent.includes("CAD 几何")');
  await cdp.evaluate(`(() => {
    setPage('calculation');
    document.getElementById('solid3dMeshSize').value = '0.25';
    document.getElementById('solid3dMesh').click();
  })()`);
  await cdp.waitFor('() => document.getElementById("solid3dStatus").textContent.includes("网格完成")',25000);
  // Assign material, fix first surface, assign thermal BCs on two faces and run 3D thermo-mechanical!
  await cdp.evaluate(`(() => {
    const snap = window.tensoraSolid3d.snapshot({compact:true});
    const surfs = snap.mesh.surfaces;
    // Pick two distinct faces: surface 1 (fixed + 120 C), surface 2 (convection h=50, Tinf=20 C).
    // Apply mechanical restraint via UI condition button after clicking? Easier: restore thermo3d & fix via solid3dLoadModel!
    snap.volumeMaterials = { [snap.mesh.volumes[0].id]: 'mat-q235-steel' };
    snap.conditions = [{ type: 'fixed', surface: surfs[0].id, axes: [true, true, true] }];
    snap.thermo3d = {
      form: { solid3dThermoAnalysis: 'steady', solid3dThermoSolver: 'calculix', solid3dThermoOrder: 'linear', solid3dThermoSteadyFrames: '3' },
      faces: {
        [String(surfs[0].id)]: { kind: 'gaussianTemp', baseTemp: 20, deltaTemp: 100, centerX: 0, centerY: 0.1, centerZ: 0.1, radius: 1, axis: 'xyz' },
        [String(surfs[1].id)]: { kind: 'convection', coefficient: 50, ambient: 20 }
      },
      heatSources: {},
      cards: {}
    };
    const file = new File([JSON.stringify(snap)], 'box3d.json', { type: 'application/json' });
    const dt = new DataTransfer(); dt.items.add(file);
    const input = document.getElementById('solid3dLoadModel');
    input.files = dt.files;
    input.dispatchEvent(new Event('change'));
  })()`);
  await cdp.waitFor('() => document.getElementById("solid3dStatus").textContent.includes("已导入")');
  await cdp.evaluate(`(() => {
    setPage('thermo');
    document.getElementById('solid3dRunThermo').click();
  })()`);
  await cdp.waitFor('() => !document.querySelector(\'[data-solid3d-stage="thermo-results"]\').hidden && document.getElementById("solid3dThermoSummary").textContent.includes("温度")',25000);
  const res3d=await cdp.evaluate(`(() => ({
    summary: document.getElementById('solid3dThermoSummary').textContent,
    display: document.getElementById('solid3dDisplay').value,
    legend: document.getElementById('solid3dLegend').textContent,
    exportInpDisabled: document.getElementById('solid3dExportThermoInput').disabled,
    exportCurveDisabled: document.getElementById('solid3dExportThermoCurve').disabled,
    stepRows3d: document.querySelectorAll('#solid3dThermoStepTable tbody tr').length,
    bdrText: document.getElementById('solid3dThermoBoundaryList').textContent
  }))()`);
  assert.equal(res3d.display,'temp');
  assert.equal(res3d.exportInpDisabled,false,'3D Export solver input button should be enabled');
  assert.equal(res3d.exportCurveDisabled,false,'3D Export curve CSV button should be enabled');
  assert.ok(res3d.stepRows3d>=2,`3D step table rows=${res3d.stepRows3d}`);
  assert.match(res3d.bdrText,/局部高斯温度场/);
  assert.doesNotMatch(res3d.bdrText,/undefined/);
  assert.match(res3d.summary,/温度/);
  assert.match(res3d.legend,/°C/);
  assert.deepEqual(cdp.errors,[],'No uncaught browser errors');
});
