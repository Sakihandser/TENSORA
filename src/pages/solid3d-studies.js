// 3D stage of the study modules. It uses the same generated form, runner and result panel
// as the 2D page; surfaces are picked in the viewport and results are drawn by the shared
// 3D viewer (section planes, probes and element removal included).
export function createStudyPanel(ctx){
  const R=window.StudyRegistry,UI=window.StudyUI,{L,h}=UI,$=id=>document.getElementById(id);
  const states={},results=new Map(),frames=new WeakMap(),picked=new Set();
  let moduleId=null,mode='setup',form=null,advancedOpen=false,shownRun=null;

  const state=(id=moduleId)=>states[id]??=UI.emptyState(id);
  const mesh=()=>({dimension:3,nodeCount:ctx.getMesh()?.nodes.length||0});
  const boundaries=()=>(ctx.getMesh()?.surfaces||[]).map(s=>({id:`S${s.id}`,label:L(`面 ${s.id}`,`Face ${s.id}`)}));
  const regions=()=>(ctx.getMesh()?.volumes||[]).map(v=>{
    const material=ctx.material(ctx.volumeMaterial(String(v.id)));
    return {id:String(v.id),label:`${L('体域','Volume')} ${v.id}${material?` · ${material.name}`:''}`,color:material?.color};
  });
  function materials(){
    const ids=new Set((ctx.getMesh()?.volumes||[]).map(v=>ctx.volumeMaterial(String(v.id))).filter(Boolean).map(String));
    return [...ids].map(id=>ctx.material(id)).filter(Boolean);
  }
  const request=id=>UI.request(id,state(id),boundaries().map(b=>b.id),materials());

  // ------------------------------------------------------------ setup
  function buildForm(){
    picked.clear();
    form=UI.createForm({id:moduleId,state:state(),dimension:3,boundaries,regions,materials,picked,mesh,openLibrary:(id,card)=>window.tensoraStudyMaterials.edit(id,card),
      advancedOpen:()=>advancedOpen,setAdvancedOpen:v=>{advancedOpen=v;},
      pickHint:['在三维视图中选择表面，再指定边界类型；按住 Ctrl 可多选','Select surfaces in the 3D view, then assign a type; hold Ctrl for several'],
      emptyBoundaries:['生成四面体网格后，这里会列出表面。','Surfaces appear here once the tetrahedral mesh exists.'],
      changed(kind){if(kind==='structure')form.render();ctx.draw();ctx.changed();},open:openSource});
    $('solid3dStudyForm').replaceChildren(form.render());
  }
  function openSource(source,linkKey){
    window.tensoraMultiphysics?.setModuleEnabled(source,true);
    if(source==='electric')state('electric').analysis='joule';
    if(source==='dynamics'&&linkKey==='stress'){
      const select=$('solid3dDynAnalysis');
      if(select&&!['transient','explicit'].includes(select.value)){select.value='transient';select.dispatchEvent(new Event('change',{bubbles:true}));}
    }
    ctx.setPage(source==='thermo'||source==='dynamics'?source:`study-${source}`);
  }
  function facePicked(surface,add){
    if(!form||mode!=='setup'||!form.slot())return false;
    form.togglePick(`S${surface}`,add);
    return true;
  }
  function faceColor(surface){
    const id=`S${surface}`;
    if(picked.has(id))return 0xffbd5a;
    const kind=form?.slot()&&form.kindOf(id);
    return kind&&kind.id!=='none'?parseInt(kind.color.slice(1),16):null;
  }

  // ------------------------------------------------------------ results
  // Adds what the 3D viewer needs to a loaded frame; the frame object itself is reused.
  function frame(){
    const data=panel.frame(),run=panel.summary();
    if(!data||!run)return null;
    let view=frames.get(data);
    if(!view){
      const n=run.nodeCount,{ux,uy,uz}=data.fields,displacementVector=new Float32Array(n*3);
      if(ux)for(let i=0;i<n;i++){displacementVector[i*3]=ux[i]||0;displacementVector[i*3+1]=uy[i]||0;displacementVector[i*3+2]=uz?.[i]||0;}
      const removed=data.mask?data.mask.reduce((sum,keep)=>sum+(keep?0:1),0):0;
      view={index:data.index,nodeFields:data.fields,displacementVector,maxDisplacement:run.frames[data.index].stats.umag?.[1]||0,maxVonMises:0,
        ...(removed?{deletion:{first:data.mask,count:removed,key:`${run.runId}:${data.index}`,isDeleted:i=>!data.mask[i]}}:{})};
      frames.set(data,view);
    }
    return view;
  }
  function modelSize(){
    const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    for(const p of ctx.getMesh()?.nodes||[])for(let d=0;d<3;d++){lo[d]=Math.min(lo[d],p[d]);hi[d]=Math.max(hi[d],p[d]);}
    return Number.isFinite(lo[0])?Math.max(...hi.map((v,d)=>v-lo[d])):0;
  }
  const panel=UI.createResults({dimension:3,size:modelSize,draw:()=>ctx.draw(),
    empty:['暂无计算结果，请在“设置”中运行计算。','No results. Run the calculation under Setup.'],
    follow});
  $('solid3dStudyResults').append(panel.node);

  const runner=UI.createRunner({button:$('solid3dStudyRun'),cancel:$('solid3dStudyCancel'),pause:$('solid3dStudyPause'),panel:$('solid3dStudyProgress'),
    request:async id=>({solid:ctx.solidPayload(),settings:request(id)}),
    async finished(id,summary){
      if(summary.nodeCount!==ctx.getMesh()?.nodes.length)return;     // the mesh changed while solving
      results.set(id,summary);
      if(ctx.visiblePage()===`study-${id}`)await setMode('results');
    }});
  runner.render();
  $('solid3dStudyRun').addEventListener('click',()=>{$('solid3dStudyRunStatus').textContent='';runner.run(moduleId);});
  $('solid3dStudyModeSetup').addEventListener('click',()=>setMode('setup'));
  $('solid3dStudyModeResults').addEventListener('click',()=>setMode('results'));
  $('solid3dStudyModeLibrary').addEventListener('click',()=>ctx.setPage(`${moduleId}-library`));
  window.addEventListener('tensora-study-materials-changed',()=>{if(form&&mode==='setup'&&ctx.visiblePage()?.startsWith('study-')){form.render();ctx.changed();}});

  // Both views belong to the same page: switching re-enters it so the viewer follows.
  function setMode(next){mode=next;ctx.enter(`study-${moduleId}`);}
  // Prepares the panel for a page and returns the viewer stage it needs.
  function open(page){
    const next=page.slice(6);
    if(next!==moduleId){if(mode==='results'&&!results.has(next))mode='setup';moduleId=next;}
    $('solid3dStudyTagline').textContent=L(R.get(moduleId).tagline);
    for(const key of ['setup','results']){
      const button=$(key==='setup'?'solid3dStudyModeSetup':'solid3dStudyModeResults');
      button.classList.toggle('active',mode===key);button.setAttribute('aria-selected',String(mode===key));
    }
    $('solid3dStudySetup').hidden=mode!=='setup';$('solid3dStudyResults').hidden=mode!=='results';
    if(mode==='setup'){
      buildForm();
      UI.refreshLinks().then(()=>{if(mode==='setup'&&ctx.visiblePage()===`study-${moduleId}`&&UI.activeLinks(moduleId,state()).length)form.render();});
    }
    return mode==='results'?'study-results':'study';
  }
  // Shows the stored run of the open module; called after the viewer switched its stage.
  async function showRun(){
    const run=results.get(moduleId)||null;
    if(shownRun!==run){shownRun=run;await panel.set(run).catch(error=>panel.report(error.message));}
    else{panel.render();ctx.draw();}
  }

  // ------------------------------------------------------------ chains
  function applyChain(chain,source){
    for(const id of chain.link?[chain.from,chain.to]:[chain.to])window.tensoraMultiphysics?.setModuleEnabled(id,true);
    const target=state(chain.to),{analysis,...values}=chain.set;
    target.analysis=analysis;Object.assign(target.values,values);
    if(chain.link&&source)target.links[chain.link]={module:source.module,run:source.runId||source.run,frame:null};
  }
  function follow(chain,summary){applyChain(chain,{module:chain.from,runId:summary.runId});mode='setup';ctx.setPage(`study-${chain.to}`);}
  async function openChain(chain){
    await UI.refreshLinks();
    const source=chain.link?UI.latestRun(chain.link,chain.from,mesh()):null;
    applyChain(chain,source);mode='setup';
    if(chain.link&&!source&&chain.from!==chain.to){openSource(chain.from,chain.link);return;}
    ctx.setPage(`study-${chain.to}`);
  }

  function preflight({hasLoads,hasSupports,meshSize}){
    const m=R.get(moduleId),now=UI.current(moduleId,state());
    const mechanical=m.mechanical||Boolean(m.mechanicalWhen&&Object.entries(m.mechanicalWhen).every(([k,v])=>v.includes(now[k])));
    const findings=R.check(moduleId,request(moduleId),{dimension:3,hasLoads,hasSupports,meshSize,materials:materials(),regions:regions().map(r=>r.id)})
      .map(f=>({...f,target:f.target||(['study-support','study-load','study-wavelength'].includes(f.code)?{page:'calculation'}:null)}));
    return {mechanical,findings};
  }

  window.addEventListener('femlanguagechange',()=>{if(ctx.visiblePage()?.startsWith('study-'))ctx.enter(ctx.visiblePage());runner.render();});
  const api={open,prepare(id,next){moduleId=id;mode=next;},showRun,openChain,follow,facePicked,faceColor,preflight,mode:()=>mode,name:()=>moduleId?L(R.get(moduleId).name):'',
    run:()=>panel.summary(),frame,currentIndex:()=>panel.frame()?.index??-1,goToFrame:index=>panel.go(index),
    field:()=>panel.field(),setField:key=>panel.setField(key),displayScale:()=>panel.scale(),range:()=>panel.range(),fixed:()=>panel.fixed(),
    stopPlayback:()=>panel.stop(),disabled(id){if(runner.module()===id)runner.abort();},
    snapshot:()=>structuredClone(states),
    restore(data){for(const id of Object.keys(states))delete states[id];Object.assign(states,UI.normalizeAll(data));if(form&&mode==='setup')buildForm();},
    meshChanged(){runner.abort();results.clear();shownRun=null;panel.set(null);if(form&&mode==='setup'&&ctx.visiblePage()?.startsWith('study-'))buildForm();}};
  window.tensoraStudies3d=api;
  return api;
}
