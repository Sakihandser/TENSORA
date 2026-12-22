// Multiphysics coupling registry, smart control-center orchestration,
// cross-module result handoff, boundary-layer analysis and one-tap demo builders.
(function initializeMultiphysicsCouplings(){
  'use strict';

  const COUPLINGS=[
    {
      id:'fsi-thermo',
      modules:['fsi','thermo'],
      shortName:'流-热-固联动',
      name:'流-热-固多物理场联动（共轭传热 / 散热 / 边界层）',
      targetPage:'fsi',
      summary:'SU2 共轭传热（流体温度边界层 + 固体导热散热）+ CalculiX 热-流综合结构应力'
    },
    {
      id:'thermo-dynamics',
      modules:['thermo','dynamics'],
      shortName:'热-振联动',
      name:'热-振多物理场联动（热预应力模态 / 谐响应 / 瞬态）',
      targetPage:'dynamics',
      summary:'CalculiX 非线性热平衡预应力 + 温变刚度 E(T) + 微扰模态频移与热屈曲预警'
    }
  ];

  const lastThermoRuns={2:null,3:null};

  function moduleEnabled(key){
    if(typeof isProfessionalCalculationEnabled==='function')return isProfessionalCalculationEnabled(key);
    if(key==='fsi')return Boolean(document.getElementById('enableFsiModule')?.checked);
    if(key==='thermo')return Boolean(document.getElementById('enableThermoModule')?.checked);
    if(key==='dynamics')return Boolean(document.getElementById('enableDynamicsModule')?.checked);
    if(key==='deformation')return Boolean(document.getElementById('enableDeformationModule')?.checked);
    if(key==='blast')return Boolean(document.getElementById('enableBlastModule')?.checked);
    return false;
  }

  function activeCouplings(){
    return COUPLINGS.filter(c=>c.modules.every(moduleEnabled));
  }

  function isCouplingActive(id){
    const c=COUPLINGS.find(x=>x.id===id);
    return Boolean(c&&c.modules.every(moduleEnabled));
  }

  function syncMultiphysicsUI(){
    const active=activeCouplings();
    const pill=document.getElementById('multiphysicsActivePill');
    const pillText=document.getElementById('multiphysicsActivePillText');
    if(pill&&pillText){
      pill.hidden=!active.length;
      if(active.length===1)pillText.textContent=active[0].shortName;
      else if(active.length>1)pillText.textContent=`${active.length} 项多物理场联动`;
      pill.dataset.targetPage=active[0]?.targetPage||'fsi';
    }
    const list=document.getElementById('mpActiveCouplings');
    if(list){
      list.replaceChildren(...active.map(c=>{
        const btn=document.createElement('button');
        btn.type='button';
        btn.className='mp-active-chip';
        btn.textContent=`🔗 ${c.shortName} · 前往 →`;
        btn.title=c.name;
        btn.addEventListener('click',()=>{
          const menu=document.getElementById('professionalMenu');
          if(menu)menu.open=false;
          if(typeof setPage==='function')setPage(c.targetPage);
        });
        return btn;
      }));
    }
    document.querySelectorAll('[data-mp-scenario]').forEach(btn=>{
      btn.classList.toggle('active',isCouplingActive(btn.dataset.mpScenario));
    });
    window.dispatchEvent(new CustomEvent('tensora-multiphysics-changed',{detail:{active:active.map(c=>c.id)}}));
  }

  function activateScenario(id){
    const menu=document.getElementById('professionalMenu');
    if(menu)menu.open=false;
    if(id==='fsi-thermo'){
      if(typeof setFsiEnabled==='function')setFsiEnabled(true);
      if(typeof setThermoEnabled==='function')setThermoEnabled(true);
      syncMultiphysicsUI();
      // Default FSI mode to CHT/FTSI when launching via the quick scenario button
      const fsiEng=document.getElementById('fsiEngine');
      if(fsiEng&&fsiEng.value!=='cht'&&fsiEng.value!=='ftsi'){
        fsiEng.value='cht';
        fsiEng.dispatchEvent(new Event('change'));
      }
      const s3Eng=document.getElementById('solid3dFsiEngineSelect');
      if(s3Eng&&s3Eng.value!=='cht'&&s3Eng.value!=='ftsi'){
        s3Eng.value='cht';
        s3Eng.dispatchEvent(new Event('change'));
      }
      if(typeof setPage==='function')setPage('fsi');
    }else if(id==='thermo-dynamics'){
      if(typeof setThermoEnabled==='function')setThermoEnabled(true);
      if(typeof setDynamicsEnabled==='function')setDynamicsEnabled(true);
      syncMultiphysicsUI();
      const cb2=document.getElementById('dynThermalEnable');
      if(cb2&&!cb2.checked){cb2.checked=true;cb2.dispatchEvent(new Event('change'));}
      const cb3=document.getElementById('solid3dDynThermalEnable');
      if(cb3&&!cb3.checked){cb3.checked=true;cb3.dispatchEvent(new Event('change'));}
      if(typeof setPage==='function')setPage('dynamics');
    }
  }

  // Compute thermal & velocity boundary-layer thickness along a 2D line profile.
  // Samples are ordered from start -> end with {s, temp, vmag, role}.
  function analyzeBoundaryLayer(samples,fluidK){
    if(!Array.isArray(samples)||samples.length<5)return null;
    const fluidPts=samples.filter(p=>p.role==='fluid'&&Number.isFinite(p.temp));
    if(fluidPts.length<4)return null;
    // Detect which end of the fluid segment touches a solid or has wall velocity ~ 0.
    const solidBefore=samples.some((p,i)=>p.role==='solid'&&samples.slice(i+1).some(q=>q.role==='fluid'));
    const solidAfter=samples.some((p,i)=>p.role==='solid'&&samples.slice(0,i).some(q=>q.role==='fluid'));
    const firstV=fluidPts[0].vmag??Infinity,lastV=fluidPts.at(-1).vmag??Infinity;
    const fromEnd=(solidAfter&&!solidBefore)||(!solidBefore&&!solidAfter&&lastV<firstV);
    const ordered=fromEnd?[...fluidPts].reverse():fluidPts;
    const s0=ordered[0].s;
    const pts=ordered.map(p=>({y:Math.abs(p.s-s0),temp:p.temp,vmag:p.vmag}));
    const Tw=pts[0].temp;
    const Tinf=pts.at(-1).temp;
    const dT=Tw-Tinf;
    let deltaT=null;
    if(Math.abs(dT)>1e-4){
      const target=Tinf+0.01*dT;
      for(let i=1;i<pts.length;i++){
        const prev=(pts[i-1].temp-Tinf)/dT,cur=(pts[i].temp-Tinf)/dT;
        if((prev>=0.01&&cur<=0.01)||(prev<=0.01&&cur>=0.01)){
          const f=Math.abs(prev-cur)>1e-12?(prev-0.01)/(prev-cur):0;
          deltaT=pts[i-1].y+f*(pts[i].y-pts[i-1].y);
          break;
        }
      }
      if(deltaT===null&&Math.abs((pts.at(-1).temp-Tinf)/dT)<=0.05)deltaT=pts.at(-1).y;
      void target;
    }
    const vmax=Math.max(...pts.map(p=>Number.isFinite(p.vmag)?p.vmag:0),0);
    let deltaU=null;
    if(vmax>1e-6){
      const thresh=0.99*vmax;
      for(let i=1;i<pts.length;i++){
        const a=pts[i-1].vmag||0,b=pts[i].vmag||0;
        if(a<thresh&&b>=thresh){
          const f=Math.abs(b-a)>1e-12?(thresh-a)/(b-a):0;
          deltaU=pts[i-1].y+f*(pts[i].y-pts[i-1].y);
          break;
        }
      }
    }
    let wallGrad=null,qw=null,hLocal=null;
    const next=pts.find(p=>p.y>1e-9);
    if(next){
      wallGrad=(next.temp-Tw)/next.y;
      if(fluidK>0){
        qw=-fluidK*wallGrad;
        if(Math.abs(dT)>1e-4)hLocal=Math.abs(qw/dT);
      }
    }
    return {Tw,Tinf,dT,deltaT,deltaU,vmax,wallGrad,qw,hLocal,length:pts.at(-1).y};
  }

  // One-tap 2D CHT/FTSI demo scene: heated 6063-T5 aluminum block cooled in an air channel.
  async function loadChtDemoScene(){
    if(typeof scene==='undefined'||typeof rebuildDerivedRegions!=='function')return;
    if((scene.curves?.length||0)>0&&!window.confirm('加载“发热铝块风冷散热”二维联动示例将替换当前画布模型，是否继续？'))return;
    const is3d=document.getElementById('enableSolid3dModule');
    if(is3d?.checked){is3d.checked=false;is3d.dispatchEvent(new Event('change'));}
    const demo={
      version:6,name:'发热铝块风冷散热（流-热-固联动示例）',staticPlaneMode:0,
      geometryNodes:[
        {id:'G1',x:0,y:0,mechanicalState:'free'},
        {id:'G2',x:0.12,y:0,mechanicalState:'free'},
        {id:'G3',x:0.24,y:0,mechanicalState:'free'},
        {id:'G4',x:0.4,y:0,mechanicalState:'free'},
        {id:'G5',x:0.4,y:0.12,mechanicalState:'free'},
        {id:'G6',x:0,y:0.12,mechanicalState:'free'},
        {id:'G7',x:0.12,y:-0.03,mechanicalState:'static'},
        {id:'G8',x:0.24,y:-0.03,mechanicalState:'static'}
      ],
      curves:[
        {id:'C1',type:'line',geometryNodeIds:['G1','G2'],mechanicalState:'free'},
        {id:'C2',type:'line',geometryNodeIds:['G2','G3'],mechanicalState:'free'},
        {id:'C3',type:'line',geometryNodeIds:['G3','G4'],mechanicalState:'free'},
        {id:'C4',type:'line',geometryNodeIds:['G4','G5'],mechanicalState:'free'},
        {id:'C5',type:'line',geometryNodeIds:['G5','G6'],mechanicalState:'free'},
        {id:'C6',type:'line',geometryNodeIds:['G6','G1'],mechanicalState:'free'},
        {id:'C7',type:'line',geometryNodeIds:['G2','G7'],mechanicalState:'free'},
        {id:'C8',type:'line',geometryNodeIds:['G7','G8'],mechanicalState:'static'},
        {id:'C9',type:'line',geometryNodeIds:['G8','G3'],mechanicalState:'free'}
      ],
      regions:[],pointLoads:[],distributedLoads:[],bodyLoads:[]
    };
    if(typeof normalizeScene==='function')scene=normalizeScene(demo);
    if(typeof clearFsiState==='function')clearFsiState();
    rebuildDerivedRegions();
    const al=(typeof materialLibrary!=='undefined'?materialLibrary:[]).find(m=>m.id==='mat-al-6063-t5'||m.id==='mat-al-6061-t6')||materialLibrary?.[0];
    const fState=typeof fsiState==='function'?fsiState():null;
    if(fState){
      fState.roles={};fState.boundaries={};fState.solidThermalBoundaries={};
      for(const r of scene.regions){
        const pts=r.polygon||r.points||[];
        const cy=pts.length?pts.reduce((s,p)=>s+p.y,0)/pts.length:0;
        if(cy<0){
          if(al&&typeof assignMaterialToRegion==='function')assignMaterialToRegion(r.id,al.id);
          fState.roles[String(r.id)]='solid';
        }else{
          fState.roles[String(r.id)]='fluid';
        }
      }
      const air=(typeof fsiFluids!=='undefined'?fsiFluids:[]).find(f=>f.id==='fluid-air-20c-low-speed')||fsiFluids?.[0];
      if(air)fState.fluidId=air.id;
      fState.boundaries.C6={kind:'inlet',velocity:0.3,temperature:20};
      fState.boundaries.C4={kind:'outlet',pressure:0};
      fState.solidThermalBoundaries.C8={kind:'temperature',temperature:100};
      fState.form={
        ...(fState.form||{}),
        engine:'ftsi',analysis:'steady',plane:'stress',turbulence:'none',
        outerIterations:'30',fluidIterations:'60',solidIterations:'25',
        fluidInitialTemp:'20',solidInitialTemp:'60',referenceTemp:'20',
        flowFirstOrder:'true'
      };
    }
    const nameEl=document.getElementById('modelName');
    if(nameEl)nameEl.value=scene.name;
    if(typeof fitViewToScene==='function')fitViewToScene();
    if(typeof autoGenerateAnalysisMesh==='function')await autoGenerateAnalysisMesh({maxNodes:280,regenerateNodes:true});
    if(typeof updatePanel==='function')updatePanel();
    if(typeof restoreFsiForm==='function')restoreFsiForm();
    if(typeof setPage==='function')setPage('fsi');
    if(typeof renderFsiSetup==='function')renderFsiSetup();
    const st=document.getElementById('fsiStatus');
    if(st)st.textContent='已加载“发热铝块风冷散热”联动示例（流-热-固三场耦合已就绪，可直接点击运行）。';
  }

  // One-tap 2D Thermo-Dynamics demo scene: clamped-clamped heated Q235 steel beam.
  async function loadThermoDynamicsDemoScene(){
    if(typeof scene==='undefined'||typeof rebuildDerivedRegions!=='function')return;
    if((scene.curves?.length||0)>0&&!window.confirm('加载“受热两端固支钢梁”热-振联动示例将替换当前画布模型，是否继续？'))return;
    const is3d=document.getElementById('enableSolid3dModule');
    if(is3d?.checked){is3d.checked=false;is3d.dispatchEvent(new Event('change'));}
    const demo={
      version:6,name:'受热两端固支钢梁（热-振预应力联动示例）',staticPlaneMode:0,
      geometryNodes:[
        {id:'G1',x:0,y:0,mechanicalState:'static'},
        {id:'G2',x:1.0,y:0,mechanicalState:'static'},
        {id:'G3',x:1.0,y:0.04,mechanicalState:'static'},
        {id:'G4',x:0,y:0.04,mechanicalState:'static'}
      ],
      curves:[
        {id:'C1',type:'line',geometryNodeIds:['G1','G2'],mechanicalState:'free'},
        {id:'C2',type:'line',geometryNodeIds:['G2','G3'],mechanicalState:'static'},
        {id:'C3',type:'line',geometryNodeIds:['G3','G4'],mechanicalState:'free'},
        {id:'C4',type:'line',geometryNodeIds:['G4','G1'],mechanicalState:'static'}
      ],
      regions:[],pointLoads:[],distributedLoads:[],bodyLoads:[]
    };
    if(typeof normalizeScene==='function')scene=normalizeScene(demo);
    if(typeof clearDynamicsState==='function')clearDynamicsState();
    rebuildDerivedRegions();
    const steel=(typeof materialLibrary!=='undefined'?materialLibrary:[]).find(m=>m.id==='mat-q235-steel')||materialLibrary?.[0];
    if(steel&&scene.regions[0]&&typeof assignMaterialToRegion==='function')assignMaterialToRegion(scene.regions[0].id,steel.id);
    if(typeof dynamicsState==='function'){
      const ds=dynamicsState();
      ds.analysis='modal';
      ds.form={...(ds.form||{}),planeMode:0,elementOrder:'quadratic',modes:6};
      ds.thermalPrestress={enabled:true,source:'uniform',referenceTemp:20,targetTemp:100,compareCold:true};
    }
    const nameEl=document.getElementById('modelName');
    if(nameEl)nameEl.value=scene.name;
    if(typeof fitViewToScene==='function')fitViewToScene();
    if(typeof autoGenerateAnalysisMesh==='function')await autoGenerateAnalysisMesh({maxNodes:120,regenerateNodes:true});
    if(typeof updatePanel==='function')updatePanel();
    if(typeof restoreDynamicsForm==='function')restoreDynamicsForm();
    if(typeof setPage==='function')setPage('dynamics');
    if(typeof renderDynamicsSetup==='function')renderDynamicsSetup();
    const st=document.getElementById('dynStatus');
    if(st)st.textContent='已加载“受热两端固支钢梁”热-振联动示例（ΔT = +80 °C 热预应力与冷态频移对比已开启，可直接点击运行）。';
  }

  function wireMultiphysicsControls(){
    document.querySelectorAll('[data-mp-scenario]').forEach(btn=>{
      btn.addEventListener('click',()=>activateScenario(btn.dataset.mpScenario));
    });
    const pill=document.getElementById('multiphysicsActivePill');
    if(pill){
      pill.addEventListener('click',()=>{
        const active=activeCouplings();
        if(active.length===1&&typeof setPage==='function')setPage(active[0].targetPage);
        else{const menu=document.getElementById('professionalMenu');if(menu)menu.open=true;}
      });
    }
    const tabs=document.querySelector('.ribbon-tabs');
    if(tabs){
      tabs.addEventListener('wheel',(event)=>{
        if(tabs.scrollWidth>tabs.clientWidth&&Math.abs(event.deltaY)>Math.abs(event.deltaX)){
          tabs.scrollLeft+=event.deltaY;
          event.preventDefault();
        }
      },{passive:false});
    }
    syncMultiphysicsUI();
  }

  window.tensoraMultiphysics={
    COUPLINGS,
    activeCouplings,
    isCouplingActive,
    sync:syncMultiphysicsUI,
    activateScenario,
    analyzeBoundaryLayer,
    loadChtDemoScene,
    loadThermoDynamicsDemoScene,
    wire:wireMultiphysicsControls,
    setLastThermoRun(dim,summary){
      lastThermoRuns[dim===3?3:2]=summary?{
        runId:summary.runId,dimension:dim===3?3:2,nodeCount:summary.nodeCount,
        frames:summary.frames?.length||1,
        referenceTemp:summary.settings?.referenceTemp??20,
        tMin:summary.frames?.at(-1)?.stats?.temp?.[0],
        tMax:summary.frames?.at(-1)?.stats?.temp?.[1]
      }:null;
      window.dispatchEvent(new CustomEvent('tensora-thermo-run-updated',{detail:{dimension:dim===3?3:2,run:lastThermoRuns[dim===3?3:2]}}));
    },
    getLastThermoRun(dim){return lastThermoRuns[dim===3?3:2]||null;}
  };
})();
