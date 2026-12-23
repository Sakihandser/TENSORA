// 2D workspace of the study modules (buckling, creep, fatigue, topology, seepage,
// electromagnetics, acoustics). One page serves all of them: the form comes from
// StudyRegistry, results from the shared panel in study-results.js.
(function(){
  'use strict';
  const R=window.StudyRegistry,UI=window.StudyUI,{L,h,fmt}=UI,$=id=>document.getElementById(id);
  const STORAGE='fem.studies.enabled';
  const enabled=new Set(),results=new Map(),picked=new Set();
  let moduleId=null,mode='setup',form=null,panel=null,runner=null,shownRun=null;
  let camera={zoom:1,x:0,y:0,bounds:null},drag=null,probe=null,advancedOpen=false;

  const is3d=()=>Boolean($('enableSolid3dModule')?.checked);
  const pageModule=page=>page?.startsWith('study-')?page.slice(6):null;
  const visible=()=>Boolean(pageModule(currentPageKey()))&&!is3d();

  // ------------------------------------------------------------ model of the drawing
  function state(id=moduleId){
    scene.studySettings??={};
    return scene.studySettings[id]??=UI.emptyState(id);
  }
  const mesh=()=>({dimension:2,nodeCount:meshNodeCount()});
  function meshNodeCount(){
    if(!scene.mesh?.elements?.length)return 0;
    return new Set(scene.mesh.elements.flatMap(e=>(e.analysisNodeIds||e.nodeIds||[]).map(String))).size;
  }
  const regionLabel=region=>region.name===`结构 ${region.id}`?L(region.name,`Region ${region.id}`):region.name||region.id;
  const regions=()=>thermoStructureRegions().map(r=>({id:String(r.id),label:regionLabel(r),color:r.materialColor||r.fillColor}));
  const boundaries=()=>thermoBoundaryCurves().map(b=>({id:b.id,label:b.id}));
  const materials=()=>thermoMaterials().map(m=>({...m,color:m.color||m.fillColor}));

  const request=id=>UI.request(id,state(id),boundaries().map(b=>b.id),materials());

  // Request body: the exported mesh with boundary edges and region ids.
  function buildRequest(id){
    if(!scene.mesh?.elements?.length)throw Error('请先在基础计算页划分网格。');
    const payload=buildCalculationInputExport(),model=calculationInputPayloadToDirectModel(payload);
    model.materials.forEach((m,i)=>{
      const source=payload.materials[i],library=materialById(source.id);
      m.id=source.id;
      for(const key of ['thermalConductivity','specificHeat','thermalExpansion'])m[key]=library?.[key]??source[key]??null;
    });
    const index=new Map(payload.nodes.map((n,i)=>[String(n.id),i])),edges=new Map(),elementRegions=[];
    for(const el of scene.mesh.elements){
      const nodes=(el.analysisNodeIds||el.nodeIds||[]).map(n=>index.get(String(n)));
      if(nodes.length!==3||nodes.some(n=>n===undefined))continue;
      elementRegions.push(String(el.structureRegionId||el.regionId||''));
      for(const edge of el.edges||[]){
        const a=index.get(String(edge.nodeIds?.[0])),b=index.get(String(edge.nodeIds?.[1]));
        if(a===undefined||b===undefined||a===b)continue;
        const key=a<b?`${a}|${b}`:`${b}|${a}`,entry=edges.get(key)||{count:0,nodes:[a,b]};
        entry.count++;if(edge.curveId)entry.curve=String(edge.curveId);
        edges.set(key,entry);
      }
    }
    const faces=new Map();
    for(const {count,nodes,curve} of edges.values())if(count===1&&curve)faces.set(curve,[...(faces.get(curve)||[]),nodes]);
    model.boundaries=[...faces].map(([bid,f])=>({id:bid,faces:f}));
    model.elementRegions=elementRegions;
    return {model,settings:request(id)};
  }

  // ------------------------------------------------------------ checks before a run
  function collect(id=moduleId){
    const {regions:list,materials:used,unassigned}=preflightRegions2d(),sizes=preflightMeshSizes2d(),out=[];
    const m=R.get(id),now=UI.current(id,state(id)),matches=when=>Object.entries(when).every(([k,v])=>v.includes(now[k]));
    if(!list.length)out.push({level:'error',code:'study-region',zh:'模型没有结构区域，请先绘制闭合轮廓。',en:'The model has no structure region. Draw a closed outline first.',target:{page:'home'}});
    if(unassigned)out.push({level:'error',code:'study-material',zh:`${unassigned} 个区域未指定材料。`,en:`${unassigned} region(s) have no material.`,target:{page:'home'}});
    if(list.length&&!scene.mesh?.elements?.length)out.push({level:'error',code:'study-mesh',zh:'尚未划分网格，请先生成网格。',en:'The model has no mesh. Generate one first.',target:{page:'calculation',focus:'calculationAutoMesh'}});
    if(m.mechanical||(m.mechanicalWhen&&matches(m.mechanicalWhen)))for(const mat of used)out.push(...CalcRules.checkMaterial(mat,{uses:['stiffness']}));
    out.push(...R.check(id,request(id),{dimension:2,hasLoads:preflightLoads2d()>0,hasSupports:preflightRestraints2d().any,
      materials:materials(),regions:list.map(r=>String(r.id)),meshSize:sizes.maxEdge}).map(f=>({...f,target:f.target||{'study-support':{page:'home'},'study-load':{page:'home'},'study-wavelength':{page:'calculation',focus:'calculationAutoMesh'}}[f.code]||null})));
    return out;
  }
  function refreshChecks(){
    if(!visible()||mode!=='setup')return;
    let findings;
    try{findings=collect();}catch(error){findings=[{level:'warning',code:'preflight.internal',zh:`检查未完成：${error.message}`,en:`Check not completed: ${error.message}`}];}
    Preflight.render($('studyPreflight'),findings);
  }

  // ------------------------------------------------------------ setup view
  function buildForm(){
    picked.clear();
    form=UI.createForm({id:moduleId,state:state(),dimension:2,boundaries,regions,materials,picked,mesh,openLibrary:(id,card)=>window.tensoraStudyMaterials.edit(id,card),
      advancedOpen:()=>advancedOpen,setAdvancedOpen:v=>{advancedOpen=v;},
      pickHint:['在预览图或列表中选择边界，再指定边界类型','Select boundaries in the preview or the list, then assign a type'],
      emptyBoundaries:['绘制闭合区域后，这里会列出外边界。','Outer boundaries appear here after a closed region is drawn.'],
      changed(kind){
        if(kind==='structure')form.render();
        refreshChecks();renderPreview();
      },
      open:openSource});
    $('studyForm').replaceChildren(form.render());
  }
  // Opens the module whose result is missing, already set to an analysis that provides it.
  function openSource(source,linkKey){
    window.tensoraMultiphysics?.setModuleEnabled(source,true);
    if(source==='electric')state('electric').analysis='joule';
    if(source==='dynamics'&&linkKey==='stress'&&typeof dynamicsState==='function'){
      const ds=dynamicsState();if(!['transient','explicit'].includes(ds.analysis)){ds.analysis='transient';restoreDynamicsForm?.();}
    }
    setPage(source==='thermo'||source==='dynamics'?source:`study-${source}`);
  }

  function renderHeader(){
    const m=R.get(moduleId),analysis=m.analyses.find(a=>a.id===state().analysis);
    $('studyEyebrow').textContent=m.category==='structure'?L('专业计算 / 结构校核','Specialty / Structure'):L('专业计算 / 场与介质','Specialty / Fields and media');
    $('studyTitle').replaceChildren(h('i.study-title-dot',{style:{background:m.color}}),L(m.name));
    $('studyTagline').textContent=L(m.tagline);
    $('studySolver').textContent=`${L('求解器：','Solver: ')}${analysis.solver||m.solver}${solvers.get(moduleId)===false?L('（未找到，请恢复 third_party 目录）',' (missing; restore the third_party folder)'):''}`;
    for(const key of ['setup','results']){
      const button=$(key==='setup'?'studyModeSetup':'studyModeResults');
      button.classList.toggle('active',mode===key);button.setAttribute('aria-selected',String(mode===key));
    }
    canvas.title=L('滚轮缩放，拖动平移，单击读数，双击复位','Scroll to zoom, drag to pan, click to read, double-click to reset');
    $('studySetup').hidden=mode!=='setup';$('studyResults').hidden=mode!=='results';
  }
  const solvers=new Map();
  async function refreshSolvers(){
    try{
      const info=await (await fetch('./api/server-info',{cache:'no-store'})).json();
      for(const [id,ok] of Object.entries(info.solvers?.studies||{}))solvers.set(id,ok);
      if(visible())renderHeader();
    }catch{/* the run itself reports a missing solver */}
  }

  function setMode(next){
    if(mode!==next&&next!=='results')panel.stop();
    mode=next;
    renderHeader();
    if(mode==='setup'){buildForm();requestAnimationFrame(renderPreview);refreshChecks();UI.refreshLinks().then(()=>{if(visible()&&mode==='setup'&&UI.activeLinks(moduleId,state()).length)form.render();});}
    else showRun();
  }
  function showRun(){
    const run=results.get(moduleId)||null;
    if(shownRun!==run||panel.summary()?.module!==moduleId){
      shownRun=run;camera={zoom:1,x:0,y:0,bounds:null};probe=null;
      panel.set(run).catch(error=>panel.report(error.message));
    }else{panel.render();draw();}
  }

  // Called by setPage when a study tab opens.
  function show(page){
    const next=pageModule(page);
    if(!next)return;
    if(next!==moduleId){moduleId=next;mode=results.has(next)&&mode==='results'?'results':'setup';}
    $('studyModelName').textContent=scene.name||L('未命名模型','Untitled model');
    renderSpecialtyMeshStatus?.();
    setMode(mode);
  }

  // ------------------------------------------------------------ preview and picking
  let projection=null;
  function prepareCanvas(canvas){
    const box=canvas.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
    if(!box.width||!box.height)return null;
    const width=Math.round(box.width*dpr),height=Math.round(box.height*dpr);
    if(canvas.width!==width)canvas.width=width;
    if(canvas.height!==height)canvas.height=height;
    const g=canvas.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);
    g.fillStyle='#f2f7f9';g.fillRect(0,0,box.width,box.height);
    return {g,w:box.width,h:box.height,dpr};
  }
  const path=(g,points,project)=>{g.beginPath();points.forEach((p,i)=>{const q=project(p);if(i)g.lineTo(q.x,q.y);else g.moveTo(q.x,q.y);});};
  function renderPreview(){
    if(!visible()||mode!=='setup'||!form)return;
    const surface=prepareCanvas($('studyPreview'));if(!surface)return;
    const {g,w,h:height}=surface,curves=scene.curves.filter(c=>!c.construction).map(curve=>({id:String(curve.id),points:sampleCurve(curve)}));
    const all=curves.flatMap(c=>c.points),slot=form.slot(),legend=$('studyPreviewLegend');
    legend.replaceChildren();projection=null;
    if(!all.length){
      g.fillStyle='#718494';g.font='13px Microsoft YaHei';g.textAlign='center';
      g.fillText(L('请先在结构绘制页创建模型','Create a model on the Structure page first'),w/2,height/2);
      $('studyPreviewHint').textContent='';return;
    }
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    for(const p of all){minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);}
    const scale=Math.min((w-52)/Math.max(maxX-minX,1e-9),(height-44)/Math.max(maxY-minY,1e-9));
    const project=p=>({x:w/2+(p.x-(minX+maxX)/2)*scale,y:height/2-(p.y-(minY+maxY)/2)*scale});
    const outer=new Set(boundaries().map(b=>b.id));
    projection={project,curves,outer};
    for(const region of [...scene.regions].sort((a,b)=>b.area-a.area)){
      if(!region.polygon?.length)continue;
      path(g,region.polygon,project);g.closePath();
      g.fillStyle=isAirRegion(region)?'#f2f7f9':region.materialColor||region.fillColor||'#d7e6ec';g.fill();
    }
    g.lineCap='round';
    for(const {id,points} of curves){
      const kind=slot&&outer.has(id)?form.kindOf(id):null,on=picked.has(id);
      if(on){path(g,points,project);g.strokeStyle='#f59e0b66';g.lineWidth=11;g.stroke();}
      path(g,points,project);
      g.strokeStyle=kind?kind.color:'#5f7986';g.lineWidth=kind&&kind.id!=='none'?4:1.6;g.stroke();
      if(slot&&outer.has(id)){const q=project(points[Math.floor(points.length/2)]);g.fillStyle='#294451';g.font='11px Segoe UI';g.textAlign='left';g.fillText(id,q.x+5,q.y-5);}
    }
    if(!slot)drawModelLoads(g,project,scale);
    // Region names, when the module has settings per region.
    if((R.get(moduleId).region||[]).some(f=>R.visible(f,UI.current(moduleId,state()))))for(const region of thermoStructureRegions()){
      const points=region.polygon||[];if(!points.length)continue;
      const q=project({x:points.reduce((s,p)=>s+p.x,0)/points.length,y:points.reduce((s,p)=>s+p.y,0)/points.length}),label=regionLabel(region);
      g.font='600 12px Segoe UI, Microsoft YaHei';g.textAlign='center';g.textBaseline='middle';g.lineWidth=3;g.strokeStyle='#fff';g.strokeText(label,q.x,q.y);g.fillStyle='#1d3542';g.fillText(label,q.x,q.y);g.textBaseline='alphabetic';
    }
    if(slot)legend.append(...slot.kinds.filter(k=>R.visible(k,UI.current(moduleId,state()))).map(k=>h('span',{},h('i.thermo-swatch',{style:{background:k.color}}),L(k.name))));
    $('studyPreviewHint').textContent=slot?L('单击边界选中，按住 Ctrl 可多选。','Click a boundary to select it; hold Ctrl for several.')
      :L('载荷和约束取自结构绘制页。','Loads and supports come from the Structure page.');
  }
  // Supports and loads drawn on the Structure page, for modules that use them.
  function drawModelLoads(g,project,scale){
    const arrow=(to,dx,dy)=>{
      const n=Math.hypot(dx,dy)||1,ux=dx/n,uy=-dy/n,x=to.x-ux*24,y=to.y-uy*24;
      g.beginPath();g.moveTo(x,y);g.lineTo(to.x,to.y);g.moveTo(to.x-ux*7-uy*4,to.y-uy*7+ux*4);g.lineTo(to.x,to.y);g.lineTo(to.x-ux*7+uy*4,to.y-uy*7-ux*4);g.stroke();
    };
    const used=new Set();
    for(const curve of scene.curves)if(!curve.construction&&curve.mechanicalState==='static'){
      path(g,sampleCurve(curve),project);g.strokeStyle='#2454b8';g.lineWidth=5;g.stroke();used.add('support');
    }
    g.fillStyle='#2454b8';
    for(const node of scene.geometryNodes)if(node.mechanicalState==='static'){const q=project(node);g.fillRect(q.x-3.5,q.y-3.5,7,7);used.add('support');}
    g.strokeStyle='#d27813';g.lineWidth=1.6;
    for(const load of scene.distributedLoads){
      const curve=scene.curves.find(c=>c.id===load.curveId);if(!curve)continue;
      const a=load.start??0,b=load.end??1;
      for(let i=0;i<=4;i++)arrow(project(pointOnCurve(curve,a+(b-a)*i/4)),load.direction.x,load.direction.y);
      used.add('load');
    }
    for(const load of scene.pointLoads){arrow(project(load.anchor),load.fx,load.fy);used.add('load');}
    if(scene.bodyLoads?.length)used.add('body');
    const text={support:['固定位置','Supports'],load:['载荷','Loads'],body:['含体力','Body forces included']},color={support:'#2454b8',load:'#d27813',body:'#8a5a00'};
    $('studyPreviewLegend').append(...[...used].map(key=>h('span',{},h('i.thermo-swatch',{style:{background:color[key]}}),L(text[key]))));
  }
  function pickBoundary(event){
    if(!projection||!form.slot())return;
    const box=event.currentTarget.getBoundingClientRect(),x=event.clientX-box.left,y=event.clientY-box.top;
    let best=null,distance=12;
    for(const {id,points} of projection.curves){
      if(!projection.outer.has(id))continue;
      for(let i=1;i<points.length;i++){
        const a=projection.project(points[i-1]),b=projection.project(points[i]),dx=b.x-a.x,dy=b.y-a.y;
        const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/((dx*dx+dy*dy)||1))),d=Math.hypot(x-a.x-t*dx,y-a.y-t*dy);
        if(d<distance){distance=d;best=id;}
      }
    }
    if(best)form.togglePick(best,event.ctrlKey||event.metaKey||event.shiftKey);
    else if(picked.size){picked.clear();form.render();renderPreview();}
  }

  // ------------------------------------------------------------ result picture
  const canvas=h('canvas#studyCanvas',{'aria-label':'结果云图'}),legend=h('div.deformation-legend#studyLegend'),probeHost=h('section.blast-card.study-card');
  const viewer=h('div.study-viewer',{},canvas,legend);
  function modelSize(){
    const nodes=panel.summary()?.geometry?.nodes||results.get(moduleId)?.geometry?.nodes||[];
    let a=Infinity,b=Infinity,c=-Infinity,d=-Infinity;
    for(const p of nodes){a=Math.min(a,p[0]);b=Math.min(b,p[1]);c=Math.max(c,p[0]);d=Math.max(d,p[1]);}
    return nodes.length?Math.max(c-a,d-b):0;
  }
  // Colour of an element: NaN marks removed or undefined parts.
  function draw(refit=false){
    if(!visible()||mode!=='results')return;
    const run=panel.summary(),frame=panel.frame();
    if(!run||!frame||!canvas.isConnected)return;
    const surface=prepareCanvas(canvas);if(!surface)return;
    const {g,w,h:height,dpr}=surface,geometry=run.geometry,key=panel.field(),values=frame.fields[key],{ux,uy}=frame.fields,scale=ux?panel.scale():0;
    if(refit)camera.bounds=null;
    if(!camera.bounds){
      const peak=ux?Math.max(0,...run.frames.map(f=>f.stats.umag?.[1]||0))*scale:0,b=[Infinity,Infinity,-Infinity,-Infinity];
      for(const p of geometry.nodes){b[0]=Math.min(b[0],p[0]-peak);b[1]=Math.min(b[1],p[1]-peak);b[2]=Math.max(b[2],p[0]+peak);b[3]=Math.max(b[3],p[1]+peak);}
      camera.bounds=b;
    }
    const b=camera.bounds,k=Math.min((w-60)/Math.max(b[2]-b[0],1e-12),(height-60)/Math.max(b[3]-b[1],1e-12))*camera.zoom;
    const ox=w/2+camera.x-(b[0]+b[2])/2*k,oy=height/2+camera.y+(b[1]+b[3])/2*k;
    const position=i=>{const p=geometry.nodes[i];return [ox+(p[0]+(ux?.[i]||0)*scale)*k,oy-(p[1]+(uy?.[i]||0)*scale)*k];};
    camera.position=position;
    const [min,max]=panel.range(),diverging=UI.isDiverging(key,[min,max]),reversed=UI.isReversed(key),color=v=>contourColor(reversed?min+max-v:v,min,max,diverging);
    const removed=c=>frame.mask&&!frame.mask[c],showOutline=panel.view.outline&&scale>0;
    const zero=ux?null:new Float32Array(geometry.nodes.length),style={ux:ux||zero,uy:uy||zero};
    const drawn=gpuMeshRenderer.draw(g,{width:w,height,scale:k,offsetX:ox,offsetY:oy},dpr,run,'contour',[frame.index,key,min,max,diverging].join('/'),
      reuse=>buildGpuContour(geometry.nodes,geometry.triangles,values,c=>removed(c)?null:style,color,null,reuse),
      {dynamic:true,factor:scale,reference:showOutline?[159/255,179/255,191/255,.5]:null,stroke:panel.view.mesh?[35/255,64/255,82/255,.38]:null,lineWidth:.4});
    if(!drawn)geometry.triangles.forEach((t,c)=>{
      if(removed(c))return;
      g.beginPath();t.forEach((i,n)=>{const q=position(i);if(n)g.lineTo(...q);else g.moveTo(...q);});g.closePath();
      g.fillStyle=contourCssColor(color((values[t[0]]+values[t[1]]+values[t[2]])/3));g.fill();
      g.strokeStyle=panel.view.mesh?'#23405260':g.fillStyle;g.lineWidth=.5;g.stroke();
    });
    const vectors=arrowField(run);
    if(vectors&&panel.view.arrows!==false)drawArrows(g,run,frame,vectors,position);
    const mark=(node,colour)=>{const q=position(node);g.strokeStyle='#fff';g.lineWidth=4;g.beginPath();g.arc(q[0],q[1],7,0,7);g.stroke();g.strokeStyle=colour;g.lineWidth=2;g.stroke();};
    if(run.hotSpot!=null)mark(run.hotSpot,'#b42318');
    if(probe)mark(probe.node,'#111827');
    const unit=UI.fieldUnit(key),logLife=key==='life';
    const show=v=>logLife?`10^${fmt(v,3)}`:`${fmt(v)} ${unit}`.trim();
    if(!UI.hasData(run,frame.index,key))legend.replaceChildren(h('span',{},UI.missingText()));
    else legend.replaceChildren(...[h('span',{},show(min)),h(`span.deformation-legend-ramp${diverging?'.thermo-diverging':'.thermo-ramp'}${reversed?'.study-reversed':''}`),h('span',{},show(max)),
      run.hotSpot!=null?h('span.study-hot',{},L('○ 最危险位置','○ Critical point')):null].filter(Boolean));
    renderProbe();
  }
  const arrowField=run=>run.fields.includes('vx')&&run.fields.includes('vy')?['vx','vy','vmag']:null;
  // Seepage direction; arrows are spaced evenly on the screen.
  function drawArrows(g,run,frame,[x,y,size],position){
    const peak=run.frames[frame.index].stats[size]?.[1]||0;if(!(peak>0))return;
    const used=new Set(),step=34;
    g.strokeStyle=g.fillStyle='#1f2937cc';g.lineWidth=1.2;
    for(let i=0;i<run.geometry.nodes.length;i++){
      const vx=frame.fields[x][i],vy=frame.fields[y][i],speed=Math.hypot(vx,vy);
      if(!(speed>peak*1e-4))continue;
      const [sx,sy]=position(i),cell=`${Math.floor(sx/step)},${Math.floor(sy/step)}`;
      if(used.has(cell))continue;
      used.add(cell);
      const length=9+15*Math.sqrt(speed/peak),dx=vx/speed,dy=-vy/speed,ex=sx+dx*length,ey=sy+dy*length;
      g.beginPath();g.moveTo(sx,sy);g.lineTo(ex,ey);g.stroke();
      g.beginPath();g.moveTo(ex,ey);g.lineTo(ex-dx*5-dy*3,ey-dy*5+dx*3);g.lineTo(ex-dx*5+dy*3,ey-dy*5-dx*3);g.closePath();g.fill();
    }
  }

  let probeView='';
  function renderProbe(){
    const run=panel.summary(),frame=panel.frame();
    const view=[run?.runId,frame?.index,panel.field(),probe?.node,Boolean(probe?.series),L('zh','en')].join('|');
    if(view===probeView&&probeHost.firstChild)return;      // panning and zooming change nothing here
    probeView=view;
    const title=h('h2',{},h('span',{},L('测点','Probe')));
    if(!probe||!run||!frame){probeHost.replaceChildren(title,h('p.blast-note',{},L('单击云图读取该位置的数值。','Click the picture to read the values at that point.')));return;}
    const p=run.geometry.nodes[probe.node],key=panel.field(),series=probe.series?.values[key];
    const chart=series&&run.frames.length>1?h('canvas.thermo-curve-canvas'):null,axis=UI.axis(run);
    probeHost.replaceChildren(...[title,h('p.blast-note',{},L(`节点 ${run.geometry.nodeNo?.[probe.node]??probe.node+1} · (${fmt(p[0],5)}, ${fmt(p[1],5)}) m`,`Node ${run.geometry.nodeNo?.[probe.node]??probe.node+1} · (${fmt(p[0],5)}, ${fmt(p[1],5)}) m`)),
      h('div.thermo-probe-values',{},run.fields.map(f=>h('div.thermo-probe-pill',{},h('span',{},UI.fieldLabel(f)),h('strong',{},`${fmt(frame.fields[f][probe.node])} ${UI.fieldUnit(f)}`.trim())))),
      chart,h('div.study-buttons',{},h('button',{type:'button',on:{click:()=>{probe=null;draw();}}},L('清除测点','Clear probe')))].filter(Boolean));
    if(chart)DynamicsUI.drawChart(chart,[{label:UI.fieldLabel(key),x:probe.series.axis,y:series.map(v=>v[0])}],{unit:UI.fieldUnit(key),xLabel:axis.title,marker:run.frames[frame.index].value});
  }
  async function pickProbe(event){
    const run=panel.summary();if(!run||!camera.position)return;
    const box=canvas.getBoundingClientRect(),x=event.clientX-box.left,y=event.clientY-box.top;
    let best=-1,distance=400;
    run.geometry.nodes.forEach((_,i)=>{const q=camera.position(i),d=(q[0]-x)**2+(q[1]-y)**2;if(d<distance){distance=d;best=i;}});
    if(best<0)return;
    const mine=probe={node:best,series:null};
    draw();
    if(run.frames.length>1)try{
      const series=await UI.loadProbe(run,[best]);
      if(probe===mine){mine.series=series;renderProbe();}
    }catch(error){if(probe===mine)panel.report(error.message);}
  }
  function zoom(factor,point){
    const old=camera.zoom;camera.zoom=Math.min(200,Math.max(.05,old*factor));
    if(point){const f=camera.zoom/old,box=canvas.getBoundingClientRect();camera.x=(camera.x-(point.x-box.width/2))*f+point.x-box.width/2;camera.y=(camera.y-(point.y-box.height/2))*f+point.y-box.height/2;}
    draw();
  }
  const fit=()=>{camera={zoom:1,x:0,y:0,bounds:null};draw();};
  function wireCanvas(){
    const at=e=>{const b=canvas.getBoundingClientRect();return {x:e.clientX-b.left,y:e.clientY-b.top};};
    canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0012),at(e));},{passive:false});
    canvas.addEventListener('pointerdown',e=>{if(e.button>1)return;drag={id:e.pointerId,...at(e),moved:0};canvas.setPointerCapture(e.pointerId);});
    canvas.addEventListener('pointermove',e=>{
      if(drag?.id!==e.pointerId)return;
      const p=at(e),dx=p.x-drag.x,dy=p.y-drag.y;
      camera.x+=dx;camera.y+=dy;drag.moved+=Math.abs(dx)+Math.abs(dy);drag.x=p.x;drag.y=p.y;
      canvas.classList.add('dragging');draw();
    });
    const end=e=>{const last=drag;drag=null;canvas.classList.remove('dragging');if(last&&last.moved<4&&e.type==='pointerup')pickProbe(e);};
    canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);
    canvas.addEventListener('dblclick',fit);
  }

  // ------------------------------------------------------------ running
  async function run(){
    if(runner.running())return;
    const id=moduleId,findings=collect(id);
    Preflight.render($('studyPreflight'),findings);
    if(!await Preflight.gate(findings,`study-${id}`)||runner.running())return;
    $('studyRunStatus').textContent='';
    await runner.run(id);
  }
  // Applies a chain: switch the modules on, choose the analysis and take over the link.
  function applyChain(chain,source=null){
    const coupling=window.tensoraMultiphysics;
    for(const id of chain.link?[chain.from,chain.to]:[chain.to])coupling?.setModuleEnabled(id,true);
    const target=state(chain.to);
    const {analysis,...values}=chain.set;
    target.analysis=analysis;Object.assign(target.values,values);
    if(chain.link&&source)target.links[chain.link]={module:source.module||chain.from,run:source.runId||source.run,frame:null};
  }
  // From a finished result: go to the next module with the link already set.
  function follow(chain,summary){
    applyChain(chain,{module:chain.from,runId:summary.runId});
    mode='setup';
    setPage(`study-${chain.to}`);
  }
  // The thermo and dynamics result pages offer the same follow-ups as the study results.
  const offers=new Map();
  function offer(module,dimension,summary){
    const anchor=$({thermo2:'thermoResultNotice',dynamics2:'dynResultNotice',thermo3:'solid3dThermoSummary',dynamics3:'solid3dDynSummary'}[module+dimension]);
    if(!anchor)return;
    const key=module+dimension;
    offers.get(key)?.node?.remove();
    const node=summary?UI.nextSteps(module,summary,dimension===3?(chain,run)=>window.tensoraStudies3d?.follow(chain,run):follow):null;
    offers.set(key,{module,dimension,summary,node});
    if(node)anchor.after(node);
  }
  // From the linkage centre: use the newest fitting result, or start with the source module.
  async function openChain(id){
    const chain=R.CHAINS.find(c=>c.id===id);
    if(is3d()){window.tensoraStudies3d?.openChain(chain);return;}
    await UI.refreshLinks();
    const source=chain.link?UI.latestRun(chain.link,chain.from,mesh()):null;
    applyChain(chain,source);
    mode='setup';
    if(chain.link&&!source&&chain.from!==chain.to){openSource(chain.from,chain.link);return;}
    setPage(`study-${chain.to}`);
  }

  // ------------------------------------------------------------ module switches
  function setEnabled(id,on){
    if(on)enabled.add(id);else enabled.delete(id);
    const input=$(`enableStudy-${id}`);if(input)input.checked=on;
    document.querySelectorAll(`[data-professional="${id}"]`).forEach(el=>{el.hidden=!on;});
    try{localStorage.setItem(STORAGE,JSON.stringify([...enabled]));}catch{/* storage unavailable */}
    if(typeof updateProfessionalSummary==='function')updateProfessionalSummary();
    if(!on){
      if(runner?.module()===id)runner.abort();
      window.tensoraStudies3d?.disabled(id);
      if([`study-${id}`,`${id}-library`].includes(currentPageKey()))setPage('calculation');
    }
  }
  function clear(){
    runner?.clear();results.clear();shownRun=null;probe=null;
    if(panel?.summary()){gpuMeshRenderer.release(panel.summary());panel.set(null);}
    if(visible())show(currentPageKey());
  }

  function initialize(){
    panel=UI.createResults({dimension:2,size:modelSize,draw,viewer,extra:()=>probeHost,
      empty:['暂无计算结果，请在“设置”中运行计算。','No results. Run the calculation under Setup.'],
      follow,viewActions:()=>[
        arrowField(panel.summary())?h('label.study-toggle',{},h('input',{type:'checkbox',checked:panel.view.arrows!==false,on:{change:e=>{panel.view.arrows=e.target.checked;draw();}}}),L('流向箭头','Flow arrows')):null,
        h('button',{type:'button',on:{click:()=>zoom(1.25)}},L('放大','Zoom in')),h('button',{type:'button',on:{click:()=>zoom(.8)}},L('缩小','Zoom out')),h('button',{type:'button',on:{click:fit}},L('适应窗口','Fit'))]});
    $('studyResults').append(panel.node);wireCanvas();
    runner=UI.createRunner({button:$('studyRun'),cancel:$('studyCancel'),pause:$('studyPause'),panel:$('studyProgress'),
      async request(id){
        if(scene.analysisNodePlacement||scene.mesh?.metadata?.stale)await ensureCalculationMeshReadyForExport({adaptive:false});
        return buildRequest(id);
      },
      async finished(id,summary){
        const old=results.get(id);if(old)gpuMeshRenderer.release(old);
        results.set(id,summary);
        if(!is3d()&&pageModule(currentPageKey())===id)setMode('results');
      }});
    runner.render();
    $('studyRun').addEventListener('click',run);
    $('studyModeSetup').addEventListener('click',()=>setMode('setup'));
    $('studyModeResults').addEventListener('click',()=>setMode('results'));
    $('studyModeLibrary').addEventListener('click',()=>setPage(`${moduleId}-library`));
    // Cards were edited or bound elsewhere: show the new values.
    window.addEventListener('tensora-study-materials-changed',()=>{if(visible()&&mode==='setup'&&form){form.render();refreshChecks();}});
    $('studyPreview').addEventListener('click',pickBoundary);
    $('studyToMesh').addEventListener('click',()=>setPage('calculation'));
    $('studyToModel').addEventListener('click',()=>setPage('home'));
    for(const input of document.querySelectorAll('[data-study-switch]'))input.addEventListener('change',()=>setEnabled(input.dataset.studySwitch,input.checked));
    for(const button of document.querySelectorAll('[data-study-chain]'))button.addEventListener('click',()=>{const menu=$('professionalMenu');if(menu)menu.open=false;openChain(button.dataset.studyChain);});
    let saved=[];try{saved=JSON.parse(localStorage.getItem(STORAGE)||'[]');}catch{/* storage unavailable */}
    for(const id of R.MODULE_IDS)setEnabled(id,Array.isArray(saved)&&saved.includes(id));
    window.addEventListener('femlanguagechange',()=>{for(const o of [...offers.values()])offer(o.module,o.dimension,o.summary);});
    window.addEventListener('resize',()=>{if(visible()){renderPreview();draw();panel.drawCurve();}});
    window.addEventListener('femlanguagechange',()=>{if(visible())setMode(mode);runner.render();});
    window.addEventListener('keydown',event=>{
      if(!visible()||mode!=='results'||/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(document.activeElement?.tagName||''))return;
      if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();panel.step(event.key==='ArrowRight'?1:-1);}
      else if(event.key===' '){event.preventDefault();panel.play();}
    });
    refreshSolvers();
  }

  // Chooses the view that the next visit of a module page opens with.
  function prepare(id,next){moduleId=id;mode=next;}
  window.tensoraStudies={initialize,show,prepare,clear,setEnabled,isEnabled:id=>enabled.has(id),anyEnabled:()=>enabled.size>0,enabledNames:()=>R.MODULES.filter(m=>enabled.has(m.id)).map(m=>m.name[0]),
    leave:()=>panel?.stop(),redraw:draw,openChain,follow,offer,state,mode:()=>mode,result:id=>results.get(id)||null};
})();
