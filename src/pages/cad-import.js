// Import of CAD drawings (DXF, DWG) into the 2D sketch: choose layers, unit and position,
// check the preview, then create editable curves. The 3D sketch uses the same page.
(function(){
  'use strict';
  const {L,h,fmt}=window.StudyUI,G=window.CadGeometry,$=id=>document.getElementById(id);
  const UNITS={mm:['毫米 mm','Millimetres mm'],cm:['厘米 cm','Centimetres cm'],m:['米 m','Metres m'],in:['英寸 in','Inches in'],ft:['英尺 ft','Feet ft']};
  const USES={auto:['按线型','By line type'],outline:['轮廓','Outline'],construction:['草稿线','Construction'],skip:['不导入','Skip']};
  let dialog=null,data=null,fileName='',options=null,geometry=null,busy=false,controller=null;
  const hasModel=()=>Boolean(scene.curves.length||scene.geometryNodes.length||scene.analysisNodes.length||
    scene.pointLoads.length||scene.distributedLoads.length||scene.bodyLoads?.length||draft);
  const defaults=()=>data.layers.map(l=>!l.visible||/^defpoints$/i.test(l.name)?'skip':l.auxiliary?'construction':'auto');
  const cancel=()=>{controller?.abort();dialog.close();};
  async function open(file){
    if(busy||dialog.open||!file)return;
    if(!/\.(dxf|dwg)$/i.test(file.name))return tensoraNotify(L('请选择 DXF 或 DWG 图纸。','Choose a DXF or DWG drawing.'),{kind:'warning'});
    if(file.size>40_000_000)return tensoraNotify(L('图纸文件须小于 40 MB。','The drawing must be smaller than 40 MB.'),{kind:'warning'});
    busy=true;
    controller=new AbortController();
    const {signal}=controller;
    dialog.replaceChildren(h('div.service-heading',{},h('p',{role:'status'},L(`正在读取 ${file.name}…`,`Reading ${file.name}…`)),
      h('button',{type:'button',on:{click:cancel}},L('取消','Cancel'))));
    dialog.showModal();
    try{
      const response=await fetch('./api/cad-import',{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:file,signal});
      const result=await response.json().catch(()=>({}));
      if(!response.ok)throw Error(window.uiText(result.error||'')||`HTTP ${response.status}`);
      if(signal.aborted)return;
      if(!result.data.curves.length){dialog.close();return tensoraNotify(L('图纸的模型空间中没有可导入的线条。','The model space of the drawing has no lines to import.'),{kind:'warning'});}
      data=result.data;fileName=file.name.replace(/\.[^.]+$/,'');
      options={unit:G.drawingUnit(data)||'mm',origin:'keep',tolerance:null,holes:true,mode:hasModel()?'add':'replace',material:'',
        layers:defaults()};
      const first=G.build(data,{factor:G.UNIT_FACTORS[options.unit],layers:options.layers});
      // Drawings are often far from the origin, which is unhandy in the sketch.
      if(first.bounds&&Math.max(...first.bounds.map(Math.abs))>4*Math.max(...first.size))options.origin='zero';
      render();draw();
    }catch(error){if(signal.aborted)return;dialog.close();tensoraNotify(error instanceof TypeError?L('未连接本地计算服务，无法读取图纸。','The local computing service is not connected.'):error.message,{kind:'error'});}
    finally{busy=false;}
  }

  function update(){
    geometry=G.build(data,{factor:G.UNIT_FACTORS[options.unit],layers:options.layers,origin:options.origin,tolerance:options.tolerance});
    const lines=geometry.curves.filter(c=>!c.construction).length,[w,hgt]=geometry.size;
    $('cadSize').textContent=geometry.curves.length?`${fmt(w)} × ${fmt(hgt)} m`:'—';
    $('cadCount').textContent=L(`${lines} 条轮廓，${geometry.curves.length-lines} 条草稿线`,`${lines} outline curves, ${geometry.curves.length-lines} construction lines`);
    if(document.activeElement!==$('cadTolerance'))$('cadTolerance').value=Number(geometry.tolerance.toPrecision(3));
    const notes=[],skipped=Object.values(data.skipped).reduce((a,b)=>a+b,0),large=Math.max(w,hgt);
    if(geometry.open.length)notes.push(['warning',L(`${geometry.open.length} 个端点未连接（预览中的红点）。未闭合的轮廓不能形成结构区域；可增大端点合并容差，或导入后补线。`,`${geometry.open.length} end points are not connected (red dots). An open outline forms no region; raise the joining tolerance or close it after the import.`)]);
    if(data.units===0)notes.push(['warning',L('图纸没有注明单位，请核对尺寸。','The drawing states no unit. Check the size.')]);
    else if(!G.drawingUnit(data))notes.push(['warning',L('图纸使用不常见的单位，请选择单位并核对尺寸。','The drawing uses an uncommon unit. Choose the unit and check the size.')]);
    if(large>0&&large<1e-3)notes.push(['warning',L('模型小于 1 mm，请核对单位和端点容差。','The model is smaller than 1 mm. Check the unit and tolerance.')]);
    if(geometry.curves.length>3000)notes.push(['warning',L('曲线较多，绘图和划分网格会变慢，建议只保留计算需要的图层。','Many curves slow down drawing and meshing. Keep only the layers needed for the analysis.')]);
    if(geometry.merged+geometry.dropped)notes.push(['info',L(`已清理 ${geometry.merged+geometry.dropped} 条重复、重叠或过短的线。`,`${geometry.merged+geometry.dropped} duplicate, overlapping or very short lines removed.`)]);
    if(skipped)notes.push(['info',L(`已忽略 ${skipped} 个标注、文字、填充等非轮廓对象。`,`${skipped} dimensions, texts, hatches and similar objects ignored.`)]);
    if(data.failed)notes.push(['warning',L(`${data.failed} 个对象无法读取。`,`${data.failed} objects could not be read.`)]);
    if(data.lifted)notes.push(['info',L('部分曲线不在 XY 平面上，已投影到该平面。','Some curves are not in the XY plane and were projected onto it.')]);
    $('cadNotes').replaceChildren(...notes.map(([kind,text])=>h('li',{data:{kind}},text)));
    const empty=!geometry.curves.length;
    $('cadApply').disabled=empty;
    $('cadMessage').textContent=empty?L('没有可导入的曲线，请检查图层与容差。','No curves to import. Check layers and tolerance.'):
      options.mode==='replace'&&hasModel()?L('替换会清除当前模型、网格和载荷。','Replacing clears the current model, mesh and loads.'):'';
    $('cadHoles').disabled=!lines;
    $('cadMaterial').disabled=!lines;
    fit();
  }
  let zoom=1,panX=0,panY=0;
  function fit(){zoom=1;panX=panY=0;draw();}
  function zoomBy(ratio,x=0,y=0){
    const next=Math.min(200,Math.max(1,zoom*ratio));
    panX=x+(panX-x)*next/zoom;panY=y+(panY-y)*next/zoom;
    zoom=next;
    if(zoom===1)return fit();
    draw();
  }
  function preview(){
    const canvas=h('canvas#cadPreview',{'aria-label':L('图纸预览','Drawing preview')});
    canvas.addEventListener('wheel',e=>{
      e.preventDefault();
      const rect=canvas.getBoundingClientRect();
      zoomBy(e.deltaY<0?1.25:.8,e.clientX-rect.left-rect.width/2,e.clientY-rect.top-rect.height/2);
    },{passive:false});
    canvas.addEventListener('pointerdown',e=>{if(!e.button)canvas.setPointerCapture(e.pointerId);});
    canvas.addEventListener('pointermove',e=>{
      if(!canvas.hasPointerCapture(e.pointerId)||zoom===1)return;
      panX+=e.movementX;panY+=e.movementY;draw();
    });
    canvas.addEventListener('dblclick',fit);
    const button=(label,title,click)=>h('button',{type:'button',title,'aria-label':title,on:{click}},label);
    return h('div.cad-canvas',{},canvas,h('div.cad-zoom',{},
      button('−',L('缩小','Zoom out'),()=>zoomBy(.67)),button('+',L('放大','Zoom in'),()=>zoomBy(1.5)),
      button(L('全图','Fit'),L('适应窗口','Fit to window'),fit)));
  }
  function draw(){
    const canvas=$('cadPreview');if(!canvas||!geometry)return;
    const rect=canvas.getBoundingClientRect(),ratio=window.devicePixelRatio||1;if(!rect.width)return;
    canvas.width=rect.width*ratio;canvas.height=rect.height*ratio;
    const c=canvas.getContext('2d');c.setTransform(ratio,0,0,ratio,0,0);c.clearRect(0,0,rect.width,rect.height);
    const b=geometry.bounds;if(!b)return;
    const scale=zoom*Math.min((rect.width-36)/Math.max(b[2]-b[0],1e-12),(rect.height-36)/Math.max(b[3]-b[1],1e-12));
    const at=p=>[panX+rect.width/2+(p[0]-(b[0]+b[2])/2)*scale,panY+rect.height/2-(p[1]-(b[1]+b[3])/2)*scale];
    for(const curve of geometry.curves){
      c.beginPath();curve.samples.forEach((p,i)=>{const q=at(p);if(i)c.lineTo(...q);else c.moveTo(...q);});
      c.strokeStyle=curve.construction?'#93a5b1':'#1d5f6b';c.lineWidth=curve.construction?1:1.6;c.setLineDash(curve.construction?[5,4]:[]);c.stroke();
    }
    c.setLineDash([]);c.fillStyle='#c4422f';
    for(const p of geometry.open){const q=at(p);c.beginPath();c.arc(q[0],q[1],3.5,0,2*Math.PI);c.fill();}
  }

  function select(id,entries,value,change){const el=h(`select#${id}`,{on:{change:e=>{change(e.target.value);update();}}},Object.entries(entries).map(([key,label])=>new Option(L(label),key)));el.value=value;return el;}
  const field=(label,control)=>h('label.material-field',{},h('span',{},label),control);
  function layerControls(){
    const rows=data.layers.map((layer,i)=>h('label',{},h('span',{title:layer.name},layer.name,
      h('small',{},L(`${layer.count} 条${layer.visible?'':' · 已关闭'}`,`${layer.count} curves${layer.visible?'':' · off'}`))),
      select(`cadLayer${i}`,USES,options.layers[i],v=>{options.layers[i]=v;})));
    function bulk(value){
      const initial=defaults();
      rows.forEach((row,i)=>{
        if(!row.hidden)row.querySelector('select').value=options.layers[i]=value||initial[i];
      });
      update();
    }
    const button=(label,value)=>h('button',{type:'button',on:{click:()=>bulk(value)}},label);
    const search=h('input#cadFilter',{type:'search',hidden:rows.length<6,placeholder:L('搜索图层，批量操作只影响匹配项','Filter layers for bulk actions'),
      on:{input:()=>rows.forEach((row,i)=>{row.hidden=!data.layers[i].name.toLowerCase().includes(search.value.trim().toLowerCase());})}});
    return [h('div.cad-layer-heading',{},h('h3',{},L('图层','Layers')),button(L('全部轮廓','Outlines'),'outline'),
      button(L('全部跳过','Skip all'),'skip'),button(L('恢复默认','Reset'),null)),search,h('div.cad-layers',{},rows)];
  }
  function render(){
    const materials=h('select#cadMaterial',{on:{change:e=>{options.material=e.target.value;}}},new Option(L('暂不指定','Not assigned'),''),...materialLibrary.map(m=>new Option(window.uiText(m.name),m.id)));
    materials.value=options.material;
    dialog.replaceChildren(
      h('div.service-heading',{},h('div',{},h('h2',{},L('导入 CAD 图纸','Import CAD drawing')),h('p.blast-note',{},`${fileName} · ${data.kind==='dwg'?'DWG → DXF':'DXF'} ${data.version}`)),
        h('button',{type:'button',on:{click:cancel}},L('取消','Cancel'))),
      h('div.cad-body',{},
        h('div.cad-view',{},preview(),
          h('dl.service-facts',{},h('dt',{},L('轮廓尺寸','Outline size')),h('dd',{},h('strong#cadSize',{})),h('dt',{},L('曲线','Curves')),h('dd#cadCount',{})),
          h('ul.cad-notes#cadNotes',{})),
        h('div.cad-options',{},
          h('div.material-form-grid',{},
            field(L('图纸单位','Drawing unit'),select('cadUnit',UNITS,options.unit,v=>{options.unit=v;options.tolerance=null;})),
            field(L('位置','Position'),select('cadOrigin',{keep:['保留图纸坐标','Keep coordinates'],zero:['左下角移到原点','Move to origin']},options.origin,v=>{options.origin=v;})),
            field(L('端点合并容差 (m)','Joining tolerance (m)'),h('input#cadTolerance',{type:'number',min:'0',step:'any',on:{change:e=>{const v=Number(e.target.value);options.tolerance=v>0?v:null;e.target.blur();update();}}})),
            field(L('结构材料','Material'),materials),
            hasModel()?field(L('导入方式','Import into'),select('cadMode',{add:['添加到当前模型','Add to model'],replace:['替换当前模型','Replace model']},options.mode,v=>{options.mode=v;})):null),
          h('label.service-check',{},h('input#cadHoles',{type:'checkbox',checked:options.holes,on:{change:e=>{options.holes=e.target.checked;}}}),L('内部闭合轮廓按孔洞处理','Treat closed outlines inside another one as holes')),
          layerControls())),
      h('div.explosive-actions.cad-actions',{},h('span.cad-message#cadMessage',{role:'status'}),
        h('button#cadApply.blast-primary',{type:'button',on:{click:apply}},L('导入','Import'))));
    update();
  }

  // Closed outlines inside a new region are holes; an island inside a hole is solid again.
  function nestedRegions(){
    const inner=region=>{const p=region.polygon,a=p[0],b=p[1],n=[a.y-b.y,b.x-a.x],l=Math.hypot(...n)||1,step=Math.min(distance(a,b)*.01,1e-4);
      return {x:(a.x+b.x)/2+n[0]/l*step,y:(a.y+b.y)/2+n[1]/l*step};};
    return scene.regions.filter(region=>{const p=inner(region);return scene.regions.filter(other=>other!==region&&other.area>region.area&&pointInPolygon(p,other.polygon)).length%2===1;});
  }
  // Prepare geometry separately so cancellation, invalid input or an exception
  // cannot leave partially imported curves or erase the user's existing model.
  function prepare(){
    const adding=options.mode==='add';
    const candidate=adding?{...emptyScene(),...structuredClone(editableDrawingScene())}:emptyScene();
    if(!adding)candidate.name=fileName;
    let g=maxNumericId(candidate.geometryNodes,'G'),c=maxNumericId(candidate.curves,'C');
    // Reuse coincident end points so adjacent imports remain connected when edited.
    // Never replace supports or turn existing construction points into boundaries.
    const coord=p=>[roundCoord(p.x),roundCoord(p.y)].join(',');
    const points=new Map(candidate.geometryNodes.filter(n=>!n.construction&&!n.autoGenerated).map(n=>[coord(n),n]));
    const byId=new Map(candidate.geometryNodes.map(n=>[n.id,n]));
    const key=curve=>{
      const [a,b]=curve.geometryNodeIds.map(id=>coord(byId.get(id)));
      const controls=(curve.controls||[]).map(coord);
      return [curve.type,...(a<b?[a,...controls,b]:[b,...controls.reverse(),a])].join('|');
    };
    const existing=new Set(candidate.curves.filter(curve=>!curve.construction).map(key));
    const construction=new Set(candidate.curves.filter(curve=>curve.construction).map(key));
    const auxiliary=new Set(geometry.used);
    for(const curve of geometry.curves)if(!curve.construction){auxiliary.delete(curve.start);auxiliary.delete(curve.end);}
    const ids=geometry.nodes.map((p,i)=>{
      if(!geometry.used.has(i))return null;
      const xy={x:roundCoord(p[0]),y:roundCoord(p[1])},known=points.get(coord(xy));
      if(known)return known.id;
      const node={id:`G${++g}`,construction:auxiliary.has(i),...xy,mechanicalState:'free',previewUx:0,previewUy:0,autoGenerated:false,autoRole:'',intersectionCurveIds:[]};
      candidate.geometryNodes.push(node);byId.set(node.id,node);
      return node.id;
    });
    const count=candidate.curves.length;
    for(const curve of geometry.curves){
      const item={construction:curve.construction,type:curve.type,mechanicalState:'free',geometryNodeIds:[ids[curve.start],ids[curve.end]],
        controls:curve.controls.map(p=>({x:roundCoord(p[0]),y:roundCoord(p[1])}))};
      const signature=key(item);
      if(!existing.has(signature)&&!(item.construction&&construction.has(signature)))candidate.curves.push({...item,id:`C${++c}`});
    }
    const referenced=new Set(candidate.curves.slice(count).flatMap(curve=>curve.geometryNodeIds));
    candidate.geometryNodes=candidate.geometryNodes.filter((node,i)=>i<(adding?scene.geometryNodes.length:0)||referenced.has(node.id));
    candidate.nextIds.geometryNode=g+1;candidate.nextIds.curve=c+1;
    return {candidate,added:candidate.curves.length-count};
  }
  function detect(candidate,signal){
    return new Promise((resolve,reject)=>{
      const worker=new Worker('./src/core/cad-worker.js');
      const stop=()=>{worker.terminate();signal.removeEventListener('abort',abort);};
      const abort=()=>{stop();reject(signal.reason);};
      signal.addEventListener('abort',abort,{once:true});
      worker.onmessage=({data})=>{stop();if(data.error)reject(Error(data.error));else resolve(data);};
      worker.onerror=event=>{stop();reject(Error(event.message));};
      worker.postMessage({scene:{geometryNodes:candidate.geometryNodes,curves:candidate.curves},constants:{
        REGION_SAMPLE_COUNT,REGION_POINT_MERGE_TOLERANCE,REGION_INTERSECTION_TOLERANCE,
        INTERSECTION_NODE_TOLERANCE,MIN_REGION_AREA,MIN_REGION_WIDTH}});
    });
  }
  async function apply(){
    if(busy||!geometry.curves.length)return;
    busy=true;
    const {signal}=controller,original=scene,selection=selected;
    const before=new Set(options.mode==='add'?original.regions.map(r=>r.boundarySignature):[]);
    $('cadApply').disabled=true;
    dialog.querySelector('.cad-options').inert=true;
    $('cadMessage').textContent=L('正在识别区域和孔洞…','Finding regions and holes…');
    try{
      const {candidate,added}=prepare();
      if(!added){
        $('cadMessage').textContent=L('所选曲线已存在于当前模型。','All selected curves are already in the model.');
        $('cadApply').disabled=false;dialog.querySelector('.cad-options').inert=false;
        return;
      }
      const topology=await detect(candidate,signal);
      if(signal.aborted||!dialog.open)return;
      if(scene!==original)throw Error(L('当前模型已变更，请重新导入。','Model changed. Please open the drawing again.'));
      let fresh,holes;
      try{
        scene=candidate;
        rebuildDerivedRegions(topology);
        fresh=scene.regions.filter(r=>!before.has(r.boundarySignature));
        const nested=options.holes?new Set(nestedRegions()):new Set();
        holes=fresh.filter(r=>nested.has(r));
        const material=options.material?materialById(options.material):null;
        for(const region of fresh){
          if(nested.has(region))setRegionKindData(region,REGION_KIND_AIR);
          else if(material){setRegionKindData(region,REGION_KIND_STRUCTURE);setRegionMaterialData(region,material);}
        }
      }finally{scene=original;selected=selection;}
      withDrawingHistory(()=>{
        if(options.mode==='replace')clearScene();
        else{
          candidate.analysisNodes=original.analysisNodes;
          candidate.analysisNodePlacement=original.analysisNodePlacement;
          candidate.mesh=original.mesh;
        }
        scene=candidate;
        if(options.mode==='add'){
          markAnalysisNodePlacementStale('geometryChanged');
          markAnalysisMeshStale('geometryChanged');
        }
        modelName.value=window.uiText(scene.name);
        selected=null;hovered=null;setTool('select');
      });
      const solid=fresh.filter(r=>!isAirRegion(r)).length;
      dialog.close();updatePanel();fitViewToScene();
      if(window.tensoraSolid3dSketchMode){
        window.tensoraSolid3d?.refreshSketchRegions(true);
      }
      tensoraNotify(L(`已导入 ${added} 条曲线，形成 ${solid} 个结构区域${holes.length?`、${holes.length} 个孔洞`:''}。`,`${added} curves imported: ${solid} structural regions${holes.length?`, ${holes.length} holes`:''}.`),{kind:solid?'success':'warning'});
    }catch(error){
      if(signal.aborted)return;
      const message=L('导入失败，请检查图纸或减少图层。','Import failed. Check the drawing or select fewer layers.');
      if(dialog.open){$('cadMessage').textContent=message;$('cadApply').disabled=false;dialog.querySelector('.cad-options').inert=false;}
      else tensoraNotify(error.message,{kind:'error'});
      console.error(error);
    }finally{busy=false;}
  }

  dialog=h('dialog#cadDialog.service-dialog.cad-dialog',{'aria-label':L('导入 CAD 图纸','Import CAD drawing')});
  document.body.append(dialog);
  dialog.addEventListener('cancel',()=>controller?.abort());
  dialog.addEventListener('close',()=>{
    if(dialog.open)return;
    dialog.replaceChildren();data=null;geometry=null;options=null;controller=null;
  });
  const input=$('cadFileInput');
  $('importCad')?.addEventListener('click',()=>input.click());
  input?.addEventListener('change',()=>{const file=input.files?.[0];input.value='';open(file);});
  new ResizeObserver(draw).observe(dialog);
  window.addEventListener('femlanguagechange',()=>{if(dialog.open&&!busy)render();});
  window.tensoraCadImport={open};
})();
