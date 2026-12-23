'use strict';
const assert=require('node:assert/strict');
const {spawn,execFileSync}=require('node:child_process');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const test=require('node:test');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..');

test('2D and 3D cantilevers through import, preflight, result tables, probes and animation', {timeout:210000},async t=>{
  const work=await fs.mkdtemp(path.join(os.tmpdir(),'tensora-dynamics-browser-'));
  t.after(()=>fs.rm(work,{recursive:true,force:true,maxRetries:3}));
  execFileSync(process.execPath,['examples/classic-models/build-3d.cjs',work,'plateModal3d','plateHarmonic3d'],{cwd:root,windowsHide:true});
  const files=await fs.readdir(work);
  const server=spawn(process.execPath,['server.js'],{cwd:root,windowsHide:true,
    env:{...process.env,PORT:'0',FEM_OPEN_BROWSER:'0',TENSORA_DYNAMICS_RUNS_DIR:path.join(work,'runs')}});
  const closed=new Promise(resolve=>server.once('close',resolve));
  let browser;
  try{
    const url=await new Promise((resolve,reject)=>{
      let log='';
      server.stdout.on('data',chunk=>{log+=chunk;const match=log.match(/http:\/\/127\.0\.0\.1:\d+\//);if(match)resolve(match[0]);});
      server.once('error',reject);server.once('exit',code=>reject(Error('server exit '+code)));
    });
    browser=await chromium.launch({executablePath:process.env.TENSORA_TEST_BROWSER||path.join(root,'browser/chrome-win64/chrome.exe'),
      headless:true,args:['--use-gl=angle','--use-angle=swiftshader']});
    const page=await browser.newPage({viewport:{width:1500,height:1000}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',msg=>{
      if(msg.type()==='error'&&/THREE.WebGLProgram|GL_INVALID_OPERATION/.test(msg.text()))errors.push(msg.text());
    });
    await page.goto(url);
    await page.locator('#professionalMenu summary').click();
    await page.check('#enableDynamicsModule');
    await page.click('[data-page-tab="home"]');
    const beam=require('../examples/classic-models/models-2d.cjs').cantileverModal();
    await page.locator('#fileInput').setInputFiles({name:'beam.json',mimeType:'application/json',
      buffer:Buffer.from(JSON.stringify({...beam.scene,dynamicsSettings:beam.dynamicsSettings}))});
    await page.waitForFunction(name=>window.femSketchApi.getScene().name===name,beam.scene.name);
    await page.click('[data-page-tab="calculation"]');
    await page.fill('#maxAnalysisNodes','350');
    await page.click('#calculationAutoMesh');
    await page.waitForFunction(()=>scene.mesh?.elements?.length>0);
    await page.click('[data-page-tab="dynamics"]');
    await page.locator('label:has(input[name="dynAnalysis"][value="explicit"])').click();
    assert.equal(await page.isChecked('#dynPostImpactRigid'),false);
    await page.check('#dynPostImpactRigid');
    assert.equal(await page.evaluate(()=>buildDynamicsRequest().settings.postImpactRigid),true);
    await page.uncheck('#dynPostImpactRigid');
    await page.locator('label:has(input[name="dynAnalysis"][value="modal"])').click();
    await page.fill('#dynModes','3');
    await page.click('#startDynamics');
    const preflight=page.locator('#preflightDialog[open]');
    if(await preflight.isVisible())await preflight.locator('.preflight-proceed').click();
    await page.locator('[data-page="dynamics-results"]:visible').waitFor();
    assert.equal(await page.locator('#dynModeTable tbody tr').count(),3);
    await page.selectOption('#dynField','sxx');
    await page.click('#dynPlay');
    await page.waitForFunction(()=>dynamicsAnimationPhase>.1);
    await page.click('#dynPlay');
    const point=await page.evaluate(()=>{const p=dynamicsCamera.project(dynamicsCamera.nodePosition(0));return {x:p[0],y:p[1]};});
    await page.locator('#dynCanvas').click({position:point});
    await page.locator('#dynProbeCanvas:visible').waitFor();
    await page.evaluate(()=>{window.showSaveFilePicker=async()=>({createWritable:async()=>({
      write(text){window.probeCsv=text;},close(){},abort(){}
    })});});
    await page.click('#dynExportCurve');
    await page.waitForFunction(()=>Boolean(window.probeCsv));
    const probeCsv=(await page.evaluate(()=>window.probeCsv)).split('# ').at(-1);
    assert.match(probeCsv,/\(Pa\)\n1,/);
    assert.match(probeCsv,/\n2,.*\n3,/);
    // Stop a real direct-integration run through the UI after solver output.
    const pulse=require('../examples/classic-models/models-2d.cjs').beamImpact();
    await page.click('[data-page-tab="home"]');
    await page.locator('#fileInput').setInputFiles({name:'pulse.json',mimeType:'application/json',
      buffer:Buffer.from(JSON.stringify({...pulse.scene,dynamicsSettings:pulse.dynamicsSettings}))});
    await page.waitForFunction(name=>window.femSketchApi.getScene().name===name,pulse.scene.name);
    await page.click('[data-page-tab="calculation"]');await page.fill('#maxAnalysisNodes','350');await page.click('#calculationAutoMesh');
    await page.waitForFunction(()=>scene.mesh?.elements?.length>0);
    await page.click('[data-page-tab="dynamics"]');
    await page.selectOption('#dynTransientMethod','direct');
    await page.fill('#dynTimeStep','.00005');await page.fill('#dynEndTime','.1');await page.fill('#dynFrames','401');
    await page.click('#startDynamics');
    if(await preflight.isVisible())await preflight.locator('.preflight-proceed').click();
    await page.waitForFunction(()=>dynamicsProgressState?.time>.0005,null,{timeout:60000});
    await page.click('#cancelDynamics');
    await page.waitForFunction(()=>dynamicsResult?.termination?.code==='cancelled'&&currentPageKey()==='dynamics-results');
    assert.equal(await page.locator('#dynFrameTitle').innerText(),'时间帧');
    assert.equal(await page.locator('#dynCycle').isVisible(),false);
    const last=Number(await page.locator('#dynFrame').inputValue());assert.ok(last>0);
    await page.click('#dynPrevious');
    await page.waitForFunction(i=>dynamicsFrame.index===i,last-1);
    assert.match(await page.locator('#dynFrameLabel').innerText(),/t = .* s/);
    if(!await page.locator('#professionalMenu').evaluate(el=>el.open))await page.locator('#professionalMenu summary').click();
    await page.check('#enableSolid3dModule');
    for(const analysis of ['modal','harmonic']){
      await page.click('[data-page-tab="home"]');
      const name=files.find(file=>file.includes(analysis==='modal'?'模态':'谐响应'));
      await page.locator('#solid3dLoadModel').setInputFiles(path.join(work,name));
      await page.waitForFunction(expected=>window.tensoraSolid3d?.snapshot({compact:true}).dynamics3d.form.solid3dDynAnalysis===expected&&
        document.querySelector('#solid3dLoadModel').value==='',analysis);   // the import clears the field when it is done
      await page.click('[data-page-tab="dynamics"]');
      await page.selectOption('#solid3dDynAnalysis','explicit');
      assert.equal(await page.isChecked('#solid3dDynPostImpactRigid'),false);
      await page.check('#solid3dDynPostImpactRigid');
      assert.equal(await page.evaluate(()=>tensoraSolid3d.snapshot({compact:true}).dynamics3d.form.solid3dDynPostImpactRigid),true);
      await page.uncheck('#solid3dDynPostImpactRigid');
      await page.selectOption('#solid3dDynAnalysis',analysis);
      if(analysis==='modal')await page.fill('#solid3dDynModes','3');
      else{await page.fill('#solid3dDynFreqPoints','5');await page.fill('#solid3dDynHarmonicModes','6');}
      await page.click('#solid3dRunDynamics');
      const dialog=page.locator('#preflightDialog[open]');
      const results=page.locator('[data-solid3d-stage="dynamics-results"]:visible').first();
      await dialog.or(results).first().waitFor({timeout:45000}).catch(async err=>{
        throw Error(err.message+' '+await page.locator('#solid3dStatus').textContent());
      });
      if(await dialog.isVisible())await dialog.locator('.preflight-proceed').click();
      await results.waitFor({timeout:45000});
      const rows=page.locator('#solid3dDynModeTable tbody tr');
      assert.ok(await rows.count()>0);
      if(analysis==='modal'){
        assert.equal(await rows.count(),3);
        const first=Number(await rows.first().locator('td').nth(1).innerText());
        assert.ok(first>99&&first<106,'first plate frequency '+first);
        await rows.nth(1).click();
        await page.waitForFunction(()=>document.querySelector('#solid3dDynFrame').value==='1');
        assert.equal(await rows.nth(1).getAttribute('class'),'active');
      }else{
        await page.selectOption('#solid3dDisplay','syy');
        // Observe the actual mesh passed to Three.js, including both harmonic
        // phase components. A stationary amplitude plot uses only target zero.
        await page.evaluate(async()=>{
          const {Mesh,Vector3}=await import('./src/vendor/three/three.module.js');
          const previous=Mesh.prototype.onBeforeRender;
          Mesh.prototype.onBeforeRender=function(...args){
            previous.apply(this,args);
            const weights=this.morphTargetInfluences;
            if(weights?.length!==3||weights[0]!==0||!weights[1]||!weights[2]||this.userData.cycleColors?.uniforms.cycleKind.value!==1)return;
            const [amplitude,inPhase,quadrature]=this.geometry.morphAttributes.position;
            for(let i=0;i<amplitude.count;i++){
              if(Math.abs(quadrature.getZ(i))<1e-15)continue;
              const expected=this.geometry.attributes.position.getZ(i)+weights[1]*inPhase.getZ(i)+weights[2]*quadrature.getZ(i);
              if(Math.abs(this.getVertexPosition(i,new Vector3()).z-expected)<1e-7){
                window.animatedWithPhase=true;Mesh.prototype.onBeforeRender=previous;break;
              }
            }
          };
        });
        await page.click('#solid3dPlayDynamics');
        await page.waitForFunction(()=>document.querySelector('#solid3dPlayDynamics').textContent==='暂停');
        await page.waitForFunction(()=>window.animatedWithPhase);
        await page.click('#solid3dPlayDynamics');
        assert.equal(await page.locator('#solid3dPlayDynamics').innerText(),'播放周期');
        const frequency=await page.locator('#solid3dDynFrame').inputValue();
        await page.click('#solid3dDynPhaseNext');
        assert.equal(await page.locator('#solid3dDynFrame').inputValue(),frequency);
        assert.match(await page.locator('#solid3dDynPhaseValue').innerText(),/° · Δt/);
        assert.match(await page.locator('#solid3dLegend').innerText(),/瞬时值/);
        await page.click('#solid3dDynAmplitude');
        assert.match(await page.locator('#solid3dLegend').innerText(),/幅值/);
      }
    }
    assert.deepEqual(errors,[]);
  }finally{
    await browser?.close();
    server.kill();await closed;
  }
});
