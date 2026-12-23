'use strict';
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const fs=require('node:fs');
const fsp=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {setTimeout:delay}=require('node:timers/promises');
const test=require('node:test');

const DL=require('../dynamics-library');
const DS=require('../dynamics-settings');
const BC=require('../blast3d-cards');
const {runDynamics,available:dynamicsAvailable}=require('../dynamics-runner');
const {planeModel}=require('./helpers/dynamics-models');
const root=path.resolve(__dirname,'..');

const browserCandidates=[
  process.env.TENSORA_TEST_BROWSER,
  path.join(root,'browser','chrome-win64','chrome.exe'),
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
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

test('dynamics-library schema validation, physics formulas and OpenCourant LAW2 conversion',()=>{
  // Invalid inputs rejected
  assert.throws(()=>DL.normalizeCard({dampingRatio:1.0,refFreq1:10,refFreq2:200}),/模态阻尼比/);
  assert.throws(()=>DL.normalizeCard({dampingRatio:0.02,refFreq1:200,refFreq2:100}),/必须大于/);
  assert.throws(()=>DL.normalizeCard({model:'jc',dampingRatio:0.02,refFreq1:10,refFreq2:200,hardeningExp:1.5}),/硬化指数/);
  assert.throws(()=>DL.normalizeCard({model:'jc',dampingRatio:0.02,refFreq1:10,refFreq2:200,refTemp:500,meltTemp:400}),/熔化温度/);
  assert.throws(()=>DL.normalizeCard({model:'plastic',dampingRatio:0.02,refFreq1:10,refFreq2:200,elasticModulus:100e9,tangentModulus:120e9}),/必须小于/);

  const jc=DL.entry({
    id:'test-jc',name:'Test Steel',category:'steel',
    card:{
      model:'jc',dampingRatio:0.02,refFreq1:5,refFreq2:100,friction:0.2,
      density:7850,elasticModulus:200e9,poissonRatio:0.29,
      yieldStress:235e6,hardeningCoeff:380e6,hardeningExp:0.36,rateCoeff:0.022,
      refStrainRate:1,thermalExp:1,refTemp:293,meltTemp:1795,volSpecificHeat:3.69e6,failureStrain:0.45
    }
  });
  const r=DL.rayleigh(jc);
  assert.ok(Math.abs(DL.rayleighZetaAt(jc,5)-0.02)<1e-12);
  assert.ok(Math.abs(DL.rayleighZetaAt(jc,100)-0.02)<1e-12);
  const ws=DL.waveSpeeds(jc);
  assert.ok(ws.cP>5000&&ws.cS>3000&&ws.cP>ws.cS);
  const s1=DL.flowStress(jc,0.1,1),s1000=DL.flowStress(jc,0.1,1000);
  assert.ok(s1000>s1,'Johnson-Cook flow stress must increase with strain rate');

  const ec=DS.normalizeCard(DL.toExplicitCard(jc));
  assert.equal(ec.model,'linked');
  const validated=BC.validate(ec.card,jc.name);
  assert.equal(validated.model,'jc');
  assert.equal(validated.a,235e6);
  assert.equal(validated.C,0.022);
});

test('bundled dynamics/library.json has 35 valid presets, synced library.js mirror and 1-to-1 bindings across all 4 specialty libraries',()=>{
  const json=JSON.parse(fs.readFileSync(path.join(root,'dynamics','library.json'),'utf8'));
  const norm=DL.normalize(json);
  assert.equal(norm.materials.length,35);
  for(const m of norm.materials){
    const ec=DS.normalizeCard(DL.toExplicitCard(m));
    if(ec.model==='linked')BC.validate(ec.card,m.name);
  }
  const jsText=fs.readFileSync(path.join(root,'dynamics','library.js'),'utf8');
  assert.match(jsText,/window\.DYNAMICS_MATERIAL_LIBRARY\s*=/);

  const thermoJson=JSON.parse(fs.readFileSync(path.join(root,'thermals','library.json'),'utf8'));
  const validDynIds=new Set(norm.materials.map(m=>m.id));
  const validThermoIds=new Set(thermoJson.materials.map(m=>m.id));
  const base=JSON.parse(fs.readFileSync(path.join(root,'materials','materials.json'),'utf8'));
  const validDefIds=new Set(base.deformationMaterials.map(m=>m.id));
  const validBlastIds=new Set(base.blastMaterials.map(m=>m.id));
  for(const [field,valid] of [
    ['deformationMaterialId',validDefIds],
    ['blastMaterialId',validBlastIds],
    ['thermoMaterialId',validThermoIds],
    ['dynamicsMaterialId',validDynIds]
  ]){
    const active=base.materials.map(m=>m[field]);
    assert.ok(active.every(id=>id&&valid.has(id)),`Every base material must have a valid ${field}`);
    assert.equal(new Set(active).size,base.materials.length,`Every base material should have a dedicated 1-to-1 ${field}`);
  }
});

test('OpenCourant explicit impact runs natively with a Johnson-Cook card from dynamics/library.json',{timeout:90000},async t=>{
  if(!dynamicsAvailable().opencourant){t.skip('OpenCourant not available');return;}
  const lib=DL.normalize(JSON.parse(fs.readFileSync(path.join(root,'dynamics','library.json'),'utf8')));
  const q235=lib.materials.find(m=>m.id==='dyn-q235-steel');
  assert.ok(q235);
  const runsDirectory=await fsp.mkdtemp(path.join(os.tmpdir(),'tensora-dynlib-oc-'));
  t.after(()=>fsp.rm(runsDirectory,{recursive:true,force:true,maxRetries:3}).catch(()=>{}));

  // Small 2D impact block striking a rigid wall at 40 m/s using Q235 JC LAW2 from dynamics/library.json
  const L=0.1,H=0.05;
  const model=planeModel([{n:[4,2],size:[L,H]}],{id:'mat-q235-steel',name:'Q235',E:200e9,nu:0.26,rho:7850});
  const settings={
    analysis:'explicit',planeMode:1,threads:2,
    explicitEndTime:0.00015,explicitFrames:6,timeStepScale:0.67,friction:0.2,
    contact:false,selfContact:false,explicitLoads:false,
    bodies:{1:{velocity:[40,0,0]}},
    walls:[{point:[L+0.0005,0,0],normal:[-1,0,0],friction:0.2}],
    cards:{'mat-q235-steel':DL.toExplicitCard(q235)}
  };
  const res=await runDynamics({model,settings},{runsDirectory});
  assert.equal(res.analysis,'explicit');
  assert.ok(res.frames.length>=3,`frames=${res.frames.length}`);
  assert.match(res.meta.materials[0].label,/Q235|JC/);
  const maxVm=Math.max(...res.frames.map(f=>f.stats.vm?.[1]||0));
  assert.ok(maxVm>50e6,`Expected significant impact stress with Q235 JC LAW2, got ${maxVm} Pa`);
});

test('dynamics material library API and headless browser UI E2E (2D setup, damping fill, JC card, bindings & EN/ZH)',
  {skip:!fs.existsSync(chromeExe),timeout:120000},async t=>{
  const work=await fsp.mkdtemp(path.join(os.tmpdir(),'tensora-dynlib-ui-'));
  // Node runs after hooks in registration order. Close the browser before
  // removing its profile, otherwise Windows can keep retrying locked files.
  let browserProcess, socket;
  t.after(async()=>{
    socket?.close();
    if(browserProcess?.exitCode===null)killTree(browserProcess.pid);
    await delay(300);
    await fsp.rm(work,{recursive:true,force:true,maxRetries:3}).catch(()=>{});
  });
  const server=spawn(process.execPath,['server.js'],{
    cwd:root,windowsHide:true,
    env:{...process.env,PORT:'0',FEM_OPEN_BROWSER:'0',TENSORA_RECOVERY_DIR:path.join(work,'recovery')}
  });
  const serverClosed=new Promise(resolve=>server.once('close',resolve));
  t.after(async()=>{killTree(server.pid);await Promise.race([serverClosed,delay(2000)]);});
  const url=await new Promise((resolve,reject)=>{
    let out='';
    server.stdout.on('data',c=>{out+=c;const m=out.match(/http:\/\/127\.0\.0\.1:\d+\//);if(m)resolve(m[0]);});
    server.once('error',reject);server.once('exit',code=>reject(Error('server exit '+code)));
  });

  // Verify GET /api/dynamics-materials returns all 35 presets
  const apiRes=await (await fetch(new URL('/api/dynamics-materials',url))).json();
  assert.equal(apiRes.materials.length,35);

  // Launch headless Chromium/Edge via CDP
  const profileDir=path.join(work,'profile');
  browserProcess=spawn(chromeExe,[
    '--headless=new','--no-first-run','--no-default-browser-check','--no-proxy-server',
    '--use-gl=angle','--use-angle=swiftshader',
    '--disable-background-networking','--window-size=1500,1000',
    '--remote-debugging-address=127.0.0.1','--remote-debugging-port=0',
    `--user-data-dir=${profileDir}`,url
  ],{windowsHide:true,stdio:'ignore'});
  const portFile=path.join(profileDir,'DevToolsActivePort');
  let port=null;
  for(let i=0;i<100;i++){
    try{const p=Number((await fsp.readFile(portFile,'utf8')).trim().split(/\r?\n/)[0]);if(p>0){port=p;break;}}catch{}
    await delay(100);
  }
  assert.ok(port,'DevToolsActivePort not opened');
  let target=null;
  for(let i=0;i<80;i++){
    try{
      const list=await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target=list.find(x=>x.type==='page'&&x.url.startsWith(url));
      if(target)break;
    }catch{}
    await delay(100);
  }
  assert.ok(target,'CDP page target not found');
  const ws=socket=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
  let seq=0;const pending=new Map(),errors=[];
  ws.onmessage=ev=>{
    const msg=JSON.parse(ev.data);
    if(msg.id&&pending.has(msg.id)){
      const {resolve,reject}=pending.get(msg.id);pending.delete(msg.id);
      if(msg.error)reject(Error(msg.error.message));else resolve(msg.result);
    }else if(msg.method==='Runtime.exceptionThrown'){
      const d=msg.params.exceptionDetails;
      errors.push(`${d?.url||''}:${d?.lineNumber||0} ${d?.exception?.description||d?.text}`);
    }else if(msg.method==='Network.responseReceived'&&msg.params.response.status>=400){
      errors.push(`HTTP ${msg.params.response.status} ${msg.params.response.url}`);
    }
  };
  const send=(method,params={})=>new Promise((resolve,reject)=>{
    const id=++seq;
    const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method));},15000);
    pending.set(id,{resolve:v=>{clearTimeout(timer);resolve(v);},reject:e=>{clearTimeout(timer);reject(e);}});
    ws.send(JSON.stringify({id,method,params}));
  });

  await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
  const evaluate=async expr=>{
    const r=await send('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true});
    if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
    return r.result?.value;
  };
  if(await evaluate('location.href')==='about:blank')await send('Page.navigate',{url});
  let ready=false;
  for(let i=0;i<150;i++){
    ready=await evaluate('typeof dynamicsMaterialLibrary !== "undefined" && dynamicsMaterialLibrary.length === 35 && materialLibrary.length > 0');
    if(ready)break;
    await delay(100);
  }

  assert.ok(ready,`Dynamics workspace failed to load at ${await evaluate('location.href')} ${errors.join(' ')}`);
  // Enable Dynamics and verify the library in its module bar.
  const libCheck=await evaluate(`(async () => {
    document.getElementById('enableDynamicsModule').checked = true;
    document.getElementById('enableDynamicsModule').dispatchEvent(new Event('change'));
    const tabHidden = document.querySelector('[data-page-tab="dynamics-library"]').hidden;
    setPage('dynamics-library');
    renderDynamicsLibrary();
    await new Promise(r => setTimeout(r, 30));
    const total = document.querySelectorAll('#dynamicsLibraryList .dyn-library-item').length;
    document.getElementById('dynamicsLibraryCategory').value = 'steel';
    document.getElementById('dynamicsLibraryCategory').dispatchEvent(new Event('change'));
    const steelCount = document.querySelectorAll('#dynamicsLibraryList .dyn-library-item').length;
    document.getElementById('dynamicsLibraryCategory').value = 'all';
    document.getElementById('dynamicsLibraryCategory').dispatchEvent(new Event('change'));
    const computedCount = document.querySelectorAll('#dynamicsLibraryComputed .dyn-computed-item').length;
    const dampW = document.getElementById('dynamicsLibraryDampingCanvas').width;
    const stressW = document.getElementById('dynamicsLibraryStressCanvas').width;
    // Check Material Bindings has dynamics library with 25 pre-bound branches
    setPage('material-bindings');
    document.getElementById('materialBindingsLibrary').value = 'dynamics';
    document.getElementById('materialBindingsLibrary').dispatchEvent(new Event('change'));
    const boundBranches = document.querySelectorAll('#materialBindingsBaseList .mb-branch').length;
    return { tabHidden, total, steelCount, computedCount, dampW, stressW, boundBranches };
  })()`);
  assert.equal(libCheck.tabHidden,false);
  assert.equal(libCheck.total,35);
  assert.equal(libCheck.steelCount,9);
  assert.equal(libCheck.computedCount,5);
  assert.ok(libCheck.dampW>0&&libCheck.stressW>0,'Both Rayleigh & Stress preview canvases must render');
  assert.ok(libCheck.boundBranches>=25,`Expected >= 25 pre-bound dynamics branches, got ${libCheck.boundBranches}`);

  // Create a 2D Q235 bar, test Harmonic & Transient damping apply from bound card, and verify Explicit JC card export!
  const dynSetupCheck=await evaluate(`(async () => {
    const beam = {
      version: 6, name: 'DynLib Bar', staticPlaneMode: 0,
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
      regions: [{id:'R1',name:'R1',regionKind:'structure',boundaryCurveIds:['C1','C2','C3','C4'],materialId:'mat-c30-concrete'}],
      pointLoads: [], distributedLoads: [], bodyLoads: []
    };
    scene = normalizeScene(beam);
    rebuildDerivedRegions();
    assignMaterialToRegion('R1', 'mat-c30-concrete');
    setPage('calculation');
    document.getElementById('maxAnalysisNodes').value = '120';
    await autoGenerateAnalysisMesh();
    setPage('dynamics');
    renderDynamicsSetup();
    // Apply harmonic damping from bound C30 card (zeta = 0.05)
    document.querySelector('input[name="dynAnalysis"][value="harmonic"]').click();
    document.getElementById('dynApplyHarmonicDamping').click();
    const harmonicZeta = Number(document.getElementById('dynDamping').value);
    // Apply transient Rayleigh damping from bound C30 card (zeta = 0.05, f1 = 1, f2 = 25)
    document.querySelector('input[name="dynAnalysis"][value="transient"]').click();
    document.getElementById('dynApplyTransientDamping').click();
    const alpha = Number(document.getElementById('dynAlpha').value);
    const beta = Number(document.getElementById('dynBeta').value);
    // Switch to explicit and pick Q235 JC card from library dropdown!
    document.querySelector('input[name="dynAnalysis"][value="explicit"]').click();
    const matSel = document.querySelector('#dynMaterials select');
    matSel.value = 'dynlib:dyn-q235-steel';
    matSel.dispatchEvent(new Event('change'));
    const req = buildDynamicsRequest();
    return { harmonicZeta, alpha, beta, explicitCard: req.settings.cards['mat-c30-concrete'] };
  })()`);
  assert.equal(dynSetupCheck.harmonicZeta,0.05);
  assert.ok(dynSetupCheck.alpha>0.5&&dynSetupCheck.beta>0.0005,`alpha=${dynSetupCheck.alpha}, beta=${dynSetupCheck.beta}`);
  assert.equal(dynSetupCheck.explicitCard.model,'linked');
  assert.equal(dynSetupCheck.explicitCard.card.model,'jc');
  assert.equal(dynSetupCheck.explicitCard.card.a,235e6);

  // Switch to English on dynamics-library and confirm zero untranslated Chinese in key labels
  const enCheck=await evaluate(`(async () => {
    window.femI18n.setLanguage('en');
    setPage('dynamics-library');
    renderDynamicsLibrary();
    await new Promise(r => setTimeout(r, 40));
    const tab = document.querySelector('[data-page-tab="dynamics-library"]').textContent;
    const modelHelp = document.getElementById('dynamicsLibraryModelHelp').textContent;
    const compText = document.getElementById('dynamicsLibraryComputed').textContent;
    const firstDetail = document.querySelector('#dynamicsLibraryList .dyn-library-item small')?.textContent || '';
    window.femI18n.setLanguage('zh-CN');
    return { tab, modelHelp, compText, firstDetail };
  })()`);
  assert.equal(enCheck.tab,'Materials');
  assert.doesNotMatch(enCheck.modelHelp,/[\u3400-\u9fff]/u,enCheck.modelHelp);
  assert.doesNotMatch(enCheck.compText,/[\u3400-\u9fff]/u,enCheck.compText);
  assert.doesNotMatch(enCheck.firstDetail,/[\u3400-\u9fff]/u,enCheck.firstDetail);
  assert.deepEqual(errors,[],'No uncaught browser errors');
});
