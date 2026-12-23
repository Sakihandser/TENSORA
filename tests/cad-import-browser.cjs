'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const {chrome,startBrowser}=require('./helpers/headless.cjs');
const plate=fs.readFileSync(path.join(__dirname,'../examples/cad/plate.dxf'),'utf8');

test('CAD dialog, mesh, undo, append, cancel and 3D sketch use the real service',
  {skip:!chrome||process.platform!=='win32',timeout:120000},async t=>{
    const {evaluate,errors}=await startBrowser(t);
    await evaluate(`
      femI18n.setLanguage('zh-CN');
      window.waitCad=async fn=>{for(let i=0;i<600;i++){if(fn())return;await new Promise(r=>setTimeout(r,50));}throw Error(document.body.innerText.slice(-400));};
      window.openPlate=async(shift=0)=>{
        const records=${JSON.stringify(plate)}.trim().split(/\\r?\\n/);
        if(shift)for(let i=0;i<records.length;i+=2)if(['10','11'].includes(records[i]))records[i+1]=String(Number(records[i+1])+shift);
        const file=new File([records.join('\\n')+'\\n'],'圆孔板.dxf');
        const transfer=new DataTransfer();transfer.items.add(file);
        window.dispatchEvent(new DragEvent('drop',{dataTransfer:transfer}));
        await waitCad(()=>document.querySelector('#cadDialog[open] #cadApply'));
      };
      window.applyCad=async()=>{cadApply.click();await waitCad(()=>!cadDialog.open);};
      await openPlate();
    `);
    assert.deepEqual(await evaluate(`
      const initial=[cadUnit.value,cadSize.innerText,cadDialog.scrollWidth<=cadDialog.clientWidth];
      document.querySelectorAll('.cad-layer-heading button')[1].click();
      initial.push(cadApply.disabled);
      document.querySelectorAll('.cad-layer-heading button')[2].click();
      cadMaterial.value='mat-q235-steel';cadMaterial.dispatchEvent(new Event('change'));
      await applyCad();
      return [...initial,scene.curves.length,scene.regions.filter(isAirRegion).length,scene.regions.find(r=>!isAirRegion(r)).materialId];
    `),['mm','0.2 × 0.1 m',true,true,9,1,'mat-q235-steel']);
    assert.deepEqual(await evaluate(`
      undoDrawing();const n=scene.curves.length;redoDrawing();
      setPage('calculation');document.getElementById('maxAnalysisNodes').value=250;
      await autoGenerateAnalysisMesh();
      const elements=scene.mesh.elements;
      setPage('home');
      return [n,scene.curves.length,elements.length>0,elements.every(e=>Math.hypot(e.centroid.x-.1,e.centroid.y-.05)>.0198)];
    `),[0,9,true,true]);
    assert.deepEqual(await evaluate(`
      await openPlate();
      const mode=cadMode.value;
      cadApply.click();
      await waitCad(()=>!cadApply.disabled||!cadDialog.open);
      if(!cadDialog.open||!cadMessage.textContent.includes('已存在'))throw Error('Duplicate import changed the model');
      window.dispatchEvent(new KeyboardEvent('keydown',{key:'z',ctrlKey:true}));
      cadMode.value='replace';cadMode.dispatchEvent(new Event('change'));
      cadApply.click();cadDialog.querySelector('.service-heading button').click();
      await waitCad(()=>!cadDialog.open);
      return [mode,scene.curves.length,!!scene.mesh.elements.length];
    `),['add',9,true]);
    assert.deepEqual(await evaluate(`
      const originalId=scene.regions.find(r=>r.materialId==='mat-q235-steel').id;
      await openPlate(-300);
      await applyCad();
      const oldRegion=scene.regions.find(r=>r.id===originalId);
      return [scene.curves.length,scene.regions.length,oldRegion.materialId,oldRegion.centroid.x,scene.mesh.metadata.stale];
    `),[18,4,'mat-q235-steel',.1,true]);
    assert.deepEqual(await evaluate(`
      document.querySelector('[data-dimension="3d"]').click();
      await openPlate();
      cadMode.value='replace';cadMode.dispatchEvent(new Event('change'));
      await applyCad();
      const selection=solid3dSketchRegion.value;
      solid3dSketchAdd.click();
      const shapes=tensoraSolid3d.snapshot().shapes;
      return [selection,shapes.map(s=>s.operation),document.getElementById('homePage').hidden];
    `),['',['add','cut'],true]);
    assert.deepEqual(errors,[]);
  });
