// Multiphysics coupling registry, smart control-center orchestration,
// bidirectional toggle-on/off workflow hubs (top bar, base 2D/3D calculation pages,
// and in-page specialty docks), cross-module handoff, boundary-layer analysis and demos.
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

  const SPECIALTY_MODULES=[
    {key:'fsi',label:'流固耦合',page:'fsi'},
    {key:'thermo',label:'热力耦合',page:'thermo'},
    {key:'dynamics',label:'结构动力学',page:'dynamics'},
    {key:'deformation',label:'损伤变形',page:'deformation'},
    {key:'blast',label:'爆破模拟',page:'blast'},
    {key:'solid3d',label:'三维计算',page:'calculation'}
  ];

  const lastThermoRuns={2:null,3:null};
  let syncingCouplings=false;

  function moduleEnabled(key){
    if(key==='solid3d')return Boolean(document.getElementById('enableSolid3dModule')?.checked);
    if(typeof isProfessionalCalculationEnabled==='function')return isProfessionalCalculationEnabled(key);
    if(key==='fsi')return Boolean(document.getElementById('enableFsiModule')?.checked);
    if(key==='thermo')return Boolean(document.getElementById('enableThermoModule')?.checked);
    if(key==='dynamics')return Boolean(document.getElementById('enableDynamicsModule')?.checked);
    if(key==='deformation')return Boolean(document.getElementById('enableDeformationModule')?.checked);
    if(key==='blast')return Boolean(document.getElementById('enableBlastModule')?.checked);
    return false;
  }

  function setModuleEnabled(key,enabled){
    const next=Boolean(enabled);
    if(key==='fsi'&&typeof setFsiEnabled==='function'){setFsiEnabled(next);return;}
    if(key==='thermo'&&typeof setThermoEnabled==='function'){setThermoEnabled(next);return;}
    if(key==='dynamics'&&typeof setDynamicsEnabled==='function'){setDynamicsEnabled(next);return;}
    if(key==='deformation'&&typeof setDeformationEnabled==='function'){setDeformationEnabled(next);return;}
    if(key==='blast'&&typeof setBlastModuleEnabled==='function'){setBlastModuleEnabled(next);return;}
    if(key==='solid3d'){
      const el=document.getElementById('enableSolid3dModule');
      if(el&&el.checked!==next){el.checked=next;el.dispatchEvent(new Event('change'));}
    }
  }

  function anyPhysicsSpecialtyEnabled(){
    return ['fsi','thermo','dynamics','deformation','blast'].some(moduleEnabled);
  }

  function activeCouplings(){
    return COUPLINGS.filter(c=>c.modules.every(moduleEnabled));
  }

  function isCouplingActive(id){
    const c=COUPLINGS.find(x=>x.id===id);
    return Boolean(c&&c.modules.every(moduleEnabled));
  }

  // Keep specialty coupling controls strictly consistent with enabled modules so
  // disabling Thermo never leaves CHT Step 05 or Thermal Pre-stress stuck open.
  function enforceCouplingConsistency(){
    if(moduleEnabled('thermo'))return;
    const fsiEng=document.getElementById('fsiEngine');
    if(fsiEng&&(fsiEng.value==='cht'||fsiEng.value==='ftsi')){
      fsiEng.value='su2';
      if(typeof fsiState==='function'){const st=fsiState();if(st?.form)st.form.engine='su2';}
      if(typeof syncFsiForm==='function')syncFsiForm();
    }
    const s3FsiEng=document.getElementById('solid3dFsiEngineSelect');
    if(s3FsiEng&&(s3FsiEng.value==='cht'||s3FsiEng.value==='ftsi')){
      s3FsiEng.value='su2';
      s3FsiEng.dispatchEvent(new Event('change'));
    }
    const dynCb=document.getElementById('dynThermalEnable');
    if(dynCb&&dynCb.checked){
      dynCb.checked=false;
      if(typeof dynamicsState==='function'){const ds=dynamicsState();if(ds?.thermalPrestress)ds.thermalPrestress.enabled=false;}
      if(typeof syncDynamicsForm==='function')syncDynamicsForm();
    }
    const s3DynCb=document.getElementById('solid3dDynThermalEnable');
    if(s3DynCb&&s3DynCb.checked){
      s3DynCb.checked=false;
      s3DynCb.dispatchEvent(new Event('change'));
    }
  }

  function setFsiThermalMode(mode){
    const target=mode==='ftsi'?'ftsi':'cht';
    const fsiEng=document.getElementById('fsiEngine');
    if(fsiEng&&fsiEng.value!==target){
      fsiEng.value=target;
      fsiEng.dispatchEvent(new Event('change'));
    }
    const s3Eng=document.getElementById('solid3dFsiEngineSelect');
    if(s3Eng&&s3Eng.value!==target){
      s3Eng.value=target;
      s3Eng.dispatchEvent(new Event('change'));
    }
  }

  function syncBaseCalculationHub(active){
    // Left-sidebar expandable panel on base 2D Calculation page
    const statusBadge=document.getElementById('calcMpCurrentStack');
    if(statusBadge){
      if(active.length)statusBadge.textContent=active.map(c=>c.shortName).join(' · ');
      else{
        const on=SPECIALTY_MODULES.filter(m=>m.key!=='solid3d'&&moduleEnabled(m.key)).map(m=>m.label);
        statusBadge.textContent=on.length?`基础 + ${on.join(' · ')}`:'基础静力学';
      }
      statusBadge.classList.toggle('is-coupled',active.length>0);
    }
    const resetBtn=document.getElementById('calcMpResetBasic');
    if(resetBtn)resetBtn.hidden=!anyPhysicsSpecialtyEnabled();

    const fsiOn=isCouplingActive('fsi-thermo');
    const dynOn=isCouplingActive('thermo-dynamics');
    const fsiSw=document.getElementById('calcToggleFsiThermo');
    if(fsiSw)fsiSw.checked=fsiOn;
    const fsiBody=document.getElementById('calcFsiThermoBody');
    if(fsiBody)fsiBody.hidden=!fsiOn;
    const fsiEng=document.getElementById('fsiEngine')?.value||'cht';
    document.querySelectorAll('[data-calc-fsi-mode]').forEach(btn=>{
      btn.classList.toggle('active',btn.dataset.calcFsiMode===(fsiEng==='ftsi'?'ftsi':'cht'));
    });

    const dynSw=document.getElementById('calcToggleThermoDyn');
    if(dynSw)dynSw.checked=dynOn;
    const dynBody=document.getElementById('calcThermoDynBody');
    if(dynBody)dynBody.hidden=!dynOn;

    document.querySelectorAll('[data-calc-module-toggle]').forEach(input=>{
      const key=input.dataset.calcModuleToggle;
      input.checked=moduleEnabled(key);
      const row=input.closest('.calc-mp-mod-row');
      const openBtn=row?.querySelector('[data-calc-module-open]');
      if(openBtn)openBtn.hidden=!input.checked;
    });

    // Right-inspector next-step workflow hub on base 2D Calculation page
    const hub=document.getElementById('calcWorkflowHub');
    if(hub){
      const elemCount=typeof scene!=='undefined'?(scene.mesh?.elements?.length||0):0;
      const stale=typeof scene!=='undefined'&&Boolean(scene.mesh?.metadata?.stale||scene.analysisNodePlacement?.stale);
      const hint=document.getElementById('calcWorkflowMeshHint');
      if(hint){
        hint.textContent=!elemCount
          ?'先划分网格，再选择基础静力或任意已开启的专业/联动模块计算。'
          :stale
            ?'当前网格已过期，请先重新划分网格再进入专业计算。'
            :`TRI3 网格已就绪（${elemCount} 单元），各专业与多物理场模块可直接共享。`;
      }
      const actions=[];
      for(const c of active){
        actions.push({label:`🔗 ${c.shortName} · 前往设置 →`,page:c.targetPage,primary:true});
      }
      const covered=new Set(active.flatMap(c=>c.modules));
      for(const m of SPECIALTY_MODULES){
        if(m.key==='solid3d'||!moduleEnabled(m.key)||covered.has(m.key))continue;
        actions.push({label:`${m.label} · 前往设置 →`,page:m.page,primary:false});
      }
      if(!actions.length){
        const p=document.createElement('p');
        p.className='calc-wf-empty';
        p.textContent='当前为纯基础静力学模式；可在左侧“专业与多物理场联动”一键开启联动求解。';
        hub.replaceChildren(p);
      }else{
        hub.replaceChildren(...actions.map(item=>{
          const btn=document.createElement('button');
          btn.type='button';
          btn.className=item.primary?'calc-wf-btn is-primary':'calc-wf-btn';
          btn.textContent=item.label;
          btn.addEventListener('click',()=>{if(typeof setPage==='function')setPage(item.page);});
          return btn;
        }));
      }
    }

    // 3D base calculation stage collapsible multiphysics drawer
    const s3Badge=document.getElementById('solid3dCalcMpBadge');
    if(s3Badge){
      s3Badge.textContent=active.length?active.map(c=>c.shortName).join(' · ')
        :(anyPhysicsSpecialtyEnabled()?'已开启专业':'基础');
    }
    document.querySelectorAll('[data-s3-mp-toggle]').forEach(input=>{
      const id=input.dataset.s3MpToggle;
      input.checked=isCouplingActive(id);
      const openBtn=input.closest('.calc-mp-mod-row')?.querySelector('[data-s3-mp-open]');
      if(openBtn)openBtn.hidden=!input.checked;
    });
    document.querySelectorAll('[data-s3-mod-toggle]').forEach(input=>{
      const key=input.dataset.s3ModToggle;
      input.checked=moduleEnabled(key);
      const openBtn=input.closest('.calc-mp-mod-row')?.querySelector('[data-s3-mod-open]');
      if(openBtn)openBtn.hidden=!input.checked;
    });
  }

  function syncMultiphysicsUI(){
    if(syncingCouplings)return;
    syncingCouplings=true;
    try{
      enforceCouplingConsistency();
      const active=activeCouplings();
      const pill=document.getElementById('multiphysicsActivePill');
      const pillText=document.getElementById('multiphysicsActivePillText');
      if(pill&&pillText){
        pill.hidden=!active.length;
        if(active.length===1)pillText.textContent=active[0].shortName;
        else if(active.length>1)pillText.textContent=`${active.length} 项多物理场联动`;
        pill.dataset.targetPage=active[0]?.targetPage||'fsi';
      }
      const resetTop=document.getElementById('mpResetBasic');
      if(resetTop)resetTop.hidden=!anyPhysicsSpecialtyEnabled();

      const list=document.getElementById('mpActiveCouplings');
      if(list){
        list.replaceChildren(...active.map(c=>{
          const wrap=document.createElement('span');
          wrap.className='mp-active-chip-group';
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
          const close=document.createElement('button');
          close.type='button';
          close.className='mp-active-chip-close';
          close.textContent='×';
          close.title=`关闭${c.shortName}`;
          close.setAttribute('aria-label',`关闭${c.shortName}`);
          close.addEventListener('click',(ev)=>{
            ev.stopPropagation();
            deactivateScenario(c.id);
          });
          wrap.append(btn,close);
          return wrap;
        }));
      }
      document.querySelectorAll('[data-mp-scenario]').forEach(btn=>{
        const on=isCouplingActive(btn.dataset.mpScenario);
        btn.classList.toggle('active',on);
        btn.setAttribute('aria-pressed',String(on));
        btn.title=on?'再次点击一键关闭联动':'点击一键开启联动';
        const badge=btn.querySelector('.mp-quick-state');
        if(badge)badge.textContent=on?'已开启':'未开启';
      });
      syncBaseCalculationHub(active);
      window.dispatchEvent(new CustomEvent('tensora-multiphysics-changed',{detail:{active:active.map(c=>c.id)}}));
    }finally{
      syncingCouplings=false;
    }
  }

  function activateScenario(id,{navigate=true,mode=null}={}){
    const menu=document.getElementById('professionalMenu');
    if(menu&&navigate)menu.open=false;
    if(id==='fsi-thermo'){
      setModuleEnabled('fsi',true);
      setModuleEnabled('thermo',true);
      const targetMode=mode||(document.getElementById('fsiEngine')?.value==='ftsi'?'ftsi':'cht');
      setFsiThermalMode(targetMode);
      syncMultiphysicsUI();
      if(navigate&&typeof setPage==='function')setPage('fsi');
    }else if(id==='thermo-dynamics'){
      setModuleEnabled('thermo',true);
      setModuleEnabled('dynamics',true);
      const cb2=document.getElementById('dynThermalEnable');
      if(cb2&&!cb2.checked){cb2.checked=true;cb2.dispatchEvent(new Event('change'));}
      const cb3=document.getElementById('solid3dDynThermalEnable');
      if(cb3&&!cb3.checked){cb3.checked=true;cb3.dispatchEvent(new Event('change'));}
      syncMultiphysicsUI();
      if(navigate&&typeof setPage==='function')setPage('dynamics');
    }
  }

  function deactivateScenario(id,{keepPrimary=null}={}){
    if(id==='fsi-thermo'){
      const keepThermo=isCouplingActive('thermo-dynamics')||keepPrimary==='thermo';
      const keepFsi=keepPrimary==='fsi';
      const fsiEng=document.getElementById('fsiEngine');
      if(fsiEng&&(fsiEng.value==='cht'||fsiEng.value==='ftsi')){
        fsiEng.value='su2';
        fsiEng.dispatchEvent(new Event('change'));
      }
      const s3Eng=document.getElementById('solid3dFsiEngineSelect');
      if(s3Eng&&(s3Eng.value==='cht'||s3Eng.value==='ftsi')){
        s3Eng.value='su2';
        s3Eng.dispatchEvent(new Event('change'));
      }
      if(!keepFsi)setModuleEnabled('fsi',false);
      if(!keepThermo)setModuleEnabled('thermo',false);
      syncMultiphysicsUI();
    }else if(id==='thermo-dynamics'){
      const keepThermo=isCouplingActive('fsi-thermo')||keepPrimary==='thermo';
      const keepDyn=keepPrimary==='dynamics';
      const cb2=document.getElementById('dynThermalEnable');
      if(cb2&&cb2.checked){cb2.checked=false;cb2.dispatchEvent(new Event('change'));}
      const cb3=document.getElementById('solid3dDynThermalEnable');
      if(cb3&&cb3.checked){cb3.checked=false;cb3.dispatchEvent(new Event('change'));}
      if(!keepDyn)setModuleEnabled('dynamics',false);
      if(!keepThermo)setModuleEnabled('thermo',false);
      syncMultiphysicsUI();
    }
  }

  function toggleScenario(id,options={}){
    if(isCouplingActive(id)){
      deactivateScenario(id,options);
      return false;
    }
    activateScenario(id,options);
    return true;
  }

  function resetToBasic(){
    const menu=document.getElementById('professionalMenu');
    if(menu)menu.open=false;
    for(const key of ['fsi','dynamics','thermo','deformation','blast']){
      if(moduleEnabled(key))setModuleEnabled(key,false);
    }
    syncMultiphysicsUI();
  }

  // Compute thermal & velocity boundary-layer thickness along a 2D line profile.
  // Samples are ordered from start -> end with {s, temp, vmag, role}.
  function analyzeBoundaryLayer(samples,fluidK){
    if(!Array.isArray(samples)||samples.length<5)return null;
    const fluidPts=samples.filter(p=>p.role==='fluid'&&Number.isFinite(p.temp));
    if(fluidPts.length<4)return null;
    const solidBefore=samples.some((p,i)=>p.role==='solid'&&samples.slice(i+1).some(q=>q.role==='fluid'));
    const solidAfter=samples.some((p,i)=>p.role==='solid'&&samples.slice(0,i).some(q=>q.role==='fluid'));
    const firstV=fluidPts[0].vmag??Infinity,lastV=fluidPts.at(-1).vmag??Infinity;
    const fromEnd=(solidAfter&&!solidBefore)||(!solidBefore&&!solidAfter&&lastV<firstV);
    const ordered=fromEnd?[...fluidPts].reverse():fluidPts;
    const s0=ordered[0].s;
    const pts=ordered.map(p=>({...p,y:Math.abs(p.s-s0)}));
    const Tw=pts[0].temp;
    const tailCount=Math.max(2,Math.ceil(pts.length*0.15));
    const Tinf=pts.slice(-tailCount).reduce((sum,p)=>sum+p.temp,0)/tailCount;
    const dT=Tw-Tinf;
    let deltaT=null;
    if(Math.abs(dT)>1e-4){
      for(let i=1;i<pts.length;i++){
        const fPrev=Math.abs(pts[i-1].temp-Tw)/Math.abs(dT);
        const fCur=Math.abs(pts[i].temp-Tw)/Math.abs(dT);
        if(fPrev<0.99&&fCur>=0.99){
          const frac=Math.abs(fCur-fPrev)>1e-12?(0.99-fPrev)/(fCur-fPrev):0;
          deltaT=pts[i-1].y+frac*(pts[i].y-pts[i-1].y);
          break;
        }
      }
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
    if(!moduleEnabled('fsi'))setModuleEnabled('fsi',true);
    if(!moduleEnabled('thermo'))setModuleEnabled('thermo',true);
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
    syncMultiphysicsUI();
    const st=document.getElementById('fsiStatus');
    if(st)st.textContent='已加载“发热铝块风冷散热”联动示例（流-热-固三场耦合已就绪，可直接点击运行）。';
  }

  // One-tap 2D Thermo-Dynamics demo scene: clamped-clamped heated Q235 steel beam.
  async function loadThermoDynamicsDemoScene(){
    if(typeof scene==='undefined'||typeof rebuildDerivedRegions!=='function')return;
    if((scene.curves?.length||0)>0&&!window.confirm('加载“受热两端固支钢梁”热-振联动示例将替换当前画布模型，是否继续？'))return;
    if(!moduleEnabled('thermo'))setModuleEnabled('thermo',true);
    if(!moduleEnabled('dynamics'))setModuleEnabled('dynamics',true);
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
    syncMultiphysicsUI();
    const st=document.getElementById('dynStatus');
    if(st)st.textContent='已加载“受热两端固支钢梁”热-振联动示例（ΔT = +80 °C 热预应力与冷态频移对比已开启，可直接点击运行）。';
  }

  function wireMultiphysicsControls(){
    // Top-right Control Center: clicking an active scenario toggles it OFF!
    document.querySelectorAll('[data-mp-scenario]').forEach(btn=>{
      btn.addEventListener('click',()=>toggleScenario(btn.dataset.mpScenario,{navigate:true}));
    });
    document.getElementById('mpResetBasic')?.addEventListener('click',resetToBasic);

    const pill=document.getElementById('multiphysicsActivePill');
    if(pill){
      pill.addEventListener('click',()=>{
        const active=activeCouplings();
        if(active.length===1&&typeof setPage==='function')setPage(active[0].targetPage);
        else{const menu=document.getElementById('professionalMenu');if(menu)menu.open=true;}
      });
    }

    // Base 2D Calculation page: expandable coupling switches & single-module toggles
    document.getElementById('calcToggleFsiThermo')?.addEventListener('change',ev=>{
      if(ev.target.checked)activateScenario('fsi-thermo',{navigate:false});
      else deactivateScenario('fsi-thermo');
    });
    document.getElementById('calcToggleThermoDyn')?.addEventListener('change',ev=>{
      if(ev.target.checked)activateScenario('thermo-dynamics',{navigate:false});
      else deactivateScenario('thermo-dynamics');
    });
    document.querySelectorAll('[data-calc-fsi-mode]').forEach(btn=>{
      btn.addEventListener('click',()=>{
        if(!isCouplingActive('fsi-thermo'))activateScenario('fsi-thermo',{navigate:false,mode:btn.dataset.calcFsiMode});
        else{setFsiThermalMode(btn.dataset.calcFsiMode);syncMultiphysicsUI();}
      });
    });
    document.getElementById('calcLoadChtDemo')?.addEventListener('click',()=>loadChtDemoScene());
    document.getElementById('calcLoadThermoDynDemo')?.addEventListener('click',()=>loadThermoDynamicsDemoScene());
    document.getElementById('calcMpResetBasic')?.addEventListener('click',resetToBasic);
    document.querySelectorAll('[data-calc-module-toggle]').forEach(input=>{
      input.addEventListener('change',()=>{
        setModuleEnabled(input.dataset.calcModuleToggle,input.checked);
        syncMultiphysicsUI();
      });
    });
    document.querySelectorAll('[data-calc-module-open]').forEach(btn=>{
      btn.addEventListener('click',()=>{if(typeof setPage==='function')setPage(btn.dataset.calcModuleOpen);});
    });

    // 3D base Calculation stage drawer
    document.querySelectorAll('[data-s3-mp-toggle]').forEach(input=>{
      input.addEventListener('change',()=>{
        const id=input.dataset.s3MpToggle;
        if(input.checked)activateScenario(id,{navigate:false});
        else deactivateScenario(id);
      });
    });
    document.querySelectorAll('[data-s3-mp-open]').forEach(btn=>{
      btn.addEventListener('click',()=>{if(typeof setPage==='function')setPage(btn.dataset.s3MpOpen);});
    });
    document.querySelectorAll('[data-s3-mod-toggle]').forEach(input=>{
      input.addEventListener('change',()=>{
        setModuleEnabled(input.dataset.s3ModToggle,input.checked);
        syncMultiphysicsUI();
      });
    });
    document.querySelectorAll('[data-s3-mod-open]').forEach(btn=>{
      btn.addEventListener('click',()=>{if(typeof setPage==='function')setPage(btn.dataset.s3ModOpen);});
    });

    // Horizontal mouse-wheel scroll for ribbon tabs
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
    moduleEnabled,
    setModuleEnabled,
    sync:syncMultiphysicsUI,
    activateScenario,
    deactivateScenario,
    toggleScenario,
    resetToBasic,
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
