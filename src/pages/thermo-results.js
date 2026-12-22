// 2D thermo-mechanical results: temperature, heat flux (with vector arrows),
// displacement, thermal stress & strain contours on the deformed mesh snapshot,
// transient frame playback, global curves, node probe and JSON/CSV export.
let thermoResult=null,thermoFrame=null,thermoPlayback=null,thermoPlaybackToken=0,thermoTicket=0,thermoProbe=null;
const thermoFrameCache=new ResultFrameCache();
let thermoCamera={zoom:1,panX:0,panY:0,bounds:null},thermoDrag=null,thermoScreenXY=null;

function thermoFieldRange(key){
  return ThermoUI.fieldRange(thermoResult,thermoFrame.index,key,$th('thermoFixedColor').checked);
}
function autoThermoScale(){
  const r=thermoResult;if(!r||!r.fields.includes('umag'))return 0;
  const g=r.geometry;let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(const p of g.nodes){minX=Math.min(minX,p[0]);minY=Math.min(minY,p[1]);maxX=Math.max(maxX,p[0]);maxY=Math.max(maxY,p[1]);}
  const size=Math.max(maxX-minX,maxY-minY,1e-9);
  const peak=Math.max(...r.frames.map(f=>f.stats.umag?.[1]||0),0);
  if(!(peak>0))return 1;
  return Number((0.08*size/peak).toPrecision(2));
}
function syncThermoFrameControls(){
  const r=thermoResult,slider=$th('thermoFrame');
  const has=Boolean(r),many=has&&r.frames.length>1;
  $th('thermoFixedColor').parentElement.hidden=!many;
  if($th('thermoFrameTitle'))$th('thermoFrameTitle').textContent=ThermoUI.frameTitle(r);
  if($th('thermoRangeTitle'))$th('thermoRangeTitle').textContent=ThermoUI.rangeTitle(r);
  if($th('thermoCurveHeading'))$th('thermoCurveHeading').textContent=ThermoUI.curveHeading(r);
  $th('thermoExport').disabled=!has;
  if($th('thermoExportInput'))$th('thermoExportInput').disabled=!has;
  $th('thermoExportCurve').disabled=!has||(!ThermoUI.curves(r).length&&!thermoProbe?.series);
  slider.disabled=!many;
  $th('thermoPrevious').disabled=!many||slider.value==='0';
  $th('thermoNext').disabled=!many||slider.value===slider.max;
  $th('thermoPlay').disabled=!many;
  $th('thermoPlay').textContent=thermoPlayback!==null?'暂停':'播放';
  $th('thermoFrameLabel').textContent=has&&thermoFrame?ThermoUI.frameLabel(r,thermoFrame.index):'';
  const hasDisp=has&&r.fields.includes('umag');
  $th('thermoScale').disabled=!hasDisp;
  $th('thermoAutoScale').disabled=!hasDisp;
  $th('thermoShowUndeformed').disabled=!hasDisp;
  $th('thermoShowFluxArrows').disabled=!has||!r.fields.includes('qx');
  const sendBtn=$th('thermoSendToDynamics');
  if(sendBtn)sendBtn.hidden=!has||!window.tensoraMultiphysics?.isCouplingActive('thermo-dynamics');
}

function renderThermoMetrics(){
  const strip=$th('thermoMetricsStrip');
  if(!strip)return;
  const r=thermoResult,frame=thermoFrame;
  if(!r||!frame){strip.hidden=true;strip.replaceChildren();return;}
  const f=r.frames[frame.index],s=f?.stats||{};
  const items=[];
  if(s.temp){
    items.push({label:'温度范围',value:`${ThermoUI.fmt(s.temp[0],4)} ~ ${ThermoUI.fmt(s.temp[1],4)} °C`,
      sub:s.dtemp?`温升 ΔT: ${ThermoUI.fmt(s.dtemp[0],3)} ~ ${ThermoUI.fmt(s.dtemp[1],3)} °C`:ThermoUI.frameLabel(r,frame.index)});
  }
  if(s.qmag){
    items.push({label:'最大热流密度 |q|',value:`${ThermoUI.fmt(s.qmag[1],4)} W/m²`,sub:`最小 ${ThermoUI.fmt(s.qmag[0],3)} W/m²`});
  }
  if(s.umag){
    items.push({label:'最大位移 |u|',value:`${ThermoUI.fmt(s.umag[1],4)} m`,sub:s.eth?`最大热应变 ${ThermoUI.fmt(s.eth[1],3)}`:''});
  }
  if(s.vm){
    items.push({label:'最大 von Mises 热应力',value:`${ThermoUI.fmt(s.vm[1]/1e6,4)} MPa`,sub:`${ThermoUI.fmt(s.vm[1],4)} Pa`});
  }
  if(s.peeq&&(s.peeq[1]>0||r.frames.some(fr=>(fr.stats?.peeq?.[1]||0)>0))){
    items.push({label:'最大等效塑性应变 PEEQ',value:ThermoUI.fmt(s.peeq[1],4),sub:'J2 塑性累积'});
  }
  if(Array.isArray(f?.reactionLoaded)&&f.reactionLoaded.some(v=>Math.abs(v)>1e-9)){
    items.push({label:'加载端合反力 |R|',value:`${ThermoUI.fmt(Math.hypot(...f.reactionLoaded),4)} N`,sub:`Rx ${ThermoUI.fmt(f.reactionLoaded[0],3)} · Ry ${ThermoUI.fmt(f.reactionLoaded[1],3)} N`});
  }
  strip.hidden=!items.length;
  strip.replaceChildren(...items.map(it=>{
    const card=document.createElement('div');card.className='thermo-metric-card';
    const lbl=document.createElement('span');lbl.textContent=it.label;
    const val=document.createElement('strong');val.textContent=it.value;
    card.append(lbl,val);
    if(it.sub){const sm=document.createElement('small');sm.textContent=it.sub;card.append(sm);}
    return card;
  }));
}

function renderThermoStepTable(){
  const card=$th('thermoStepCard'),table=$th('thermoStepTable');
  if(!card||!table)return;
  const r=thermoResult,rows=ThermoUI.stepRows(r);
  card.hidden=!rows.length;
  if(!rows.length){table.tHead.replaceChildren();table.tBodies[0].replaceChildren();return;}
  const hasQ=r.fields.includes('qmag'),hasU=r.fields.includes('umag'),hasVm=r.fields.includes('vm');
  const hasPeeq=r.fields.includes('peeq')&&rows.some(row=>Number.isFinite(row.peeqmax)&&row.peeqmax>0);
  const hasR=rows.some(row=>Number.isFinite(row.rmag));
  const headers=['帧',r.transient?'时间 (s)':'步 / 阶段','Tmin (°C)','Tmax (°C)'];
  if(hasQ)headers.push('最大 |q| (W/m²)');
  if(hasU)headers.push('最大 |u| (m)');
  if(hasVm)headers.push('最大 σ_vm (MPa)');
  if(hasPeeq)headers.push('最大 PEEQ');
  if(hasR)headers.push('合反力 |R| (N)');
  const hr=document.createElement('tr');
  for(const h of headers){const th=document.createElement('th');th.textContent=h;hr.append(th);}
  table.tHead.replaceChildren(hr);
  table.tBodies[0].replaceChildren(...rows.map(row=>{
    const tr=document.createElement('tr');
    tr.dataset.frame=String(row.index);
    const cells=[String(row.index+1),r.transient?ThermoUI.fmt(row.value,4):row.label,ThermoUI.fmt(row.tmin,4),ThermoUI.fmt(row.tmax,4)];
    if(hasQ)cells.push(ThermoUI.fmt(row.qmax,4));
    if(hasU)cells.push(ThermoUI.fmt(row.umax,4));
    if(hasVm)cells.push(Number.isFinite(row.vmmax)?ThermoUI.fmt(row.vmmax/1e6,4):'—');
    if(hasPeeq)cells.push(ThermoUI.fmt(row.peeqmax,4));
    if(hasR)cells.push(ThermoUI.fmt(row.rmag,4));
    for(const text of cells){const td=document.createElement('td');td.textContent=text;tr.append(td);}
    tr.addEventListener('click',()=>{
      stopThermoPlayback();
      showThermoFrame(row.index).catch(err=>{$th('thermoResultStatus').textContent=err.message;});
    });
    return tr;
  }));
  syncThermoStepSelection();
}
function syncThermoStepSelection(){
  const table=$th('thermoStepTable');
  if(!table)return;
  const idx=thermoFrame?.index??-1;
  for(const tr of table.tBodies[0]?.rows||[])tr.classList.toggle('active',Number(tr.dataset.frame)===idx);
}

async function setThermoResult(summary){
  $th('thermoFixedColor').checked=summary.transient;
  gpuMeshRenderer.release(thermoResult);
  stopThermoPlayback();thermoTicket++;thermoFrameCache.clear();thermoProbe=null;thermoResult=summary;thermoFrame=null;
  thermoCamera={zoom:1,panX:0,panY:0,bounds:null};
  const select=$th('thermoField');select.replaceChildren();
  for(const key of ThermoUI.visibleFields(summary)){
    select.add(new Option(`${ThermoUI.fieldLabel(key)}${ThermoUI.UNITS[key]?` (${ThermoUI.UNITS[key]})`:''}`,key));
  }
  select.value=summary.fields.includes('temp')?'temp':(summary.fields[0]||'');
  const curve=$th('thermoCurve');curve.replaceChildren();
  for(const c of ThermoUI.curves(summary))curve.add(new Option(c.label,c.key));
  curve.disabled=!curve.options.length;
  const slider=$th('thermoFrame');slider.max=String(Math.max(0,summary.frames.length-1));
  const start=summary.frames.length-1;
  slider.value=String(Math.max(0,start));
  $th('thermoScale').value=String(autoThermoScale());
  $th('thermoRunInfo').textContent=ThermoUI.runInfo(summary);
  const notice=$th('thermoResultNotice');notice.textContent=summary.termination?.message||'';notice.hidden=!notice.textContent;
  $th('thermoProbeClear').disabled=true;$th('thermoProbeCanvas').hidden=true;
  if($th('thermoProbeValues')){$th('thermoProbeValues').hidden=true;$th('thermoProbeValues').replaceChildren();}
  $th('thermoProbeInfo').textContent='单击云图中的位置选择最近节点，查看该节点的温度、热流或应力数值与变化曲线。';
  renderThermoStepTable();
  window.tensoraMultiphysics?.setLastThermoRun(2,summary);
  if(start>=0)await showThermoFrame(start);
  else{syncThermoFrameControls();renderThermoMetrics();renderThermoResults();renderThermoCurve();}
}

function clearThermoResult(){
  gpuMeshRenderer.release(thermoResult);
  stopThermoPlayback();thermoTicket++;thermoResult=null;thermoFrame=null;thermoProbe=null;thermoFrameCache.clear();
  window.tensoraMultiphysics?.setLastThermoRun(2,null);
  $th('thermoField').replaceChildren();$th('thermoCurve').replaceChildren();$th('thermoRunInfo').textContent='';
  $th('thermoResultNotice').hidden=true;
  if($th('thermoProbeValues')){$th('thermoProbeValues').hidden=true;$th('thermoProbeValues').replaceChildren();}
  renderThermoMetrics();renderThermoStepTable();
  syncThermoFrameControls();renderThermoResults();
}

async function showThermoFrame(index){
  const ticket=++thermoTicket;
  const data=await ThermoUI.loadFrame(thermoResult,index,thermoFrameCache);
  if(ticket!==thermoTicket)return;
  thermoFrame=data;
  $th('thermoFrame').value=String(index);
  syncThermoFrameControls();syncThermoStepSelection();
  renderThermoMetrics();renderThermoResults();renderThermoCurve();renderThermoProbe();
}

function renderThermoResults(){
  if(currentPageKey()!=='thermo-results')return;
  const canvas=$th('thermoCanvas'),box=canvas.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
  if(!box.width||!box.height)return;
  const width=Math.round(box.width*dpr),height=Math.round(box.height*dpr);
  if(canvas.width!==width)canvas.width=width;
  if(canvas.height!==height)canvas.height=height;
  const g=canvas.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);
  g.fillStyle='#f2f7f9';g.fillRect(0,0,box.width,box.height);
  const legend=$th('thermoLegend');
  const r=thermoResult,frame=thermoFrame;
  if(!r||!frame){legend.replaceChildren();$th('thermoResultStatus').textContent=r?.termination?.message||'请先在热力耦合设置页运行计算。';return;}
  if(r.dimension!==2){legend.replaceChildren();$th('thermoResultStatus').textContent='三维热力耦合结果在三维工作区中显示；请开启“三维计算”。';return;}
  const geo=r.geometry,key=$th('thermoField').value,values=frame.fields[key];
  const ux=frame.fields.ux,uy=frame.fields.uy;
  const scale=ux&&uy?Math.max(0,Number($th('thermoScale').value)||0):0;
  const nNodes=geo.nodes.length;
  const nodePosition=i=>{const p=geo.nodes[i];return [p[0]+(ux?.[i]||0)*scale,p[1]+(uy?.[i]||0)*scale];};

  if(!thermoCamera.bounds){
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    const peak=(r.fields.includes('umag')?Math.max(...r.frames.map(f=>f.stats.umag?.[1]||0),0):0)*scale;
    for(const p of geo.nodes){
      minX=Math.min(minX,p[0]-peak);minY=Math.min(minY,p[1]-peak);
      maxX=Math.max(maxX,p[0]+peak);maxY=Math.max(maxY,p[1]+peak);
    }
    thermoCamera.bounds={minX,minY,maxX,maxY};
  }
  const b=thermoCamera.bounds;
  const k=Math.min((box.width-70)/Math.max(b.maxX-b.minX,1e-9),(box.height-70)/Math.max(b.maxY-b.minY,1e-9))*thermoCamera.zoom;
  const cx=(b.minX+b.maxX)/2,cy=(b.minY+b.maxY)/2;
  const ox=box.width/2+thermoCamera.panX,oy=box.height/2+thermoCamera.panY;
  const P=p=>[ox+(p[0]-cx)*k,oy-(p[1]-cy)*k];
  thermoCamera.project=P;thermoCamera.nodePosition=nodePosition;

  const [min,max]=thermoFieldRange(key);
  const diverging=min<0&&max>0&&!['temp','qmag','umag','vm','emeq','peeq'].includes(key);
  const showMesh=$th('thermoShowMesh').checked;
  const showRef=$th('thermoShowUndeformed').checked&&scale>0;

  const gpu=gpuMeshRenderer.draw(g,{width:box.width,height:box.height,scale:k,offsetX:ox-cx*k,offsetY:oy+cy*k},
    dpr,r,'contour',[frame.index,key,min,max,diverging].join('/'),reuse=>{
      const style=ux&&uy?{ux,uy}:null;
      return buildGpuContour(geo.nodes,geo.triangles,values,()=>style||{ux:new Float32Array(nNodes),uy:new Float32Array(nNodes)},
        v=>contourColor(v,min,max,diverging),null,reuse);
    },{dynamic:true,factor:scale,reference:showRef?[159/255,179/255,191/255,.5]:null,
      stroke:showMesh?[35/255,64/255,82/255,.38]:null,lineWidth:.4});

  if(!gpu){
    if(!thermoScreenXY||thermoScreenXY.length<nNodes*2)thermoScreenXY=new Float64Array(nNodes*2);
    const sxy=thermoScreenXY;
    if(showRef){
      for(let i=0;i<nNodes;i++){const p=geo.nodes[i];sxy[i*2]=ox+(p[0]-cx)*k;sxy[i*2+1]=oy-(p[1]-cy)*k;}
      g.strokeStyle='#9fb3bf80';g.lineWidth=.6;g.beginPath();
      for(const t of geo.triangles){
        const a=t[0]*2,b2=t[1]*2,c=t[2]*2;
        g.moveTo(sxy[a],sxy[a+1]);g.lineTo(sxy[b2],sxy[b2+1]);g.lineTo(sxy[c],sxy[c+1]);g.closePath();
      }
      g.stroke();
    }
    for(let i=0;i<nNodes;i++){const p=nodePosition(i);sxy[i*2]=ox+(p[0]-cx)*k;sxy[i*2+1]=oy-(p[1]-cy)*k;}
    for(const t of geo.triangles){
      const v=(values[t[0]]+values[t[1]]+values[t[2]])/3;
      const a=t[0]*2,b2=t[1]*2,c=t[2]*2;
      g.beginPath();g.moveTo(sxy[a],sxy[a+1]);g.lineTo(sxy[b2],sxy[b2+1]);g.lineTo(sxy[c],sxy[c+1]);g.closePath();
      g.fillStyle=contourCssColor(contourColor(v,min,max,diverging));g.fill();
      if(showMesh){g.strokeStyle='#23405260';g.lineWidth=.4;g.stroke();}else{g.strokeStyle=g.fillStyle;g.lineWidth=.6;g.stroke();}
    }
  }

  // Optional heat flux vector arrows.
  if($th('thermoShowFluxArrows').checked&&frame.fields.qx&&frame.fields.qy){
    const qx=frame.fields.qx,qy=frame.fields.qy,qmax=r.frames[frame.index].stats.qmag?.[1]||0;
    if(qmax>0){
      const stride=Math.max(1,Math.ceil(nNodes/160));
      g.strokeStyle='#1f2937cc';g.fillStyle='#1f2937cc';g.lineWidth=1.2;
      for(let i=0;i<nNodes;i+=stride){
        const vx=qx[i],vy=qy[i],mag=Math.hypot(vx,vy);
        if(mag<1e-6*qmax)continue;
        const [sx,sy]=P(nodePosition(i));
        const len=8+18*(mag/qmax),dx=vx/mag,dy=-vy/mag;
        const ex=sx+dx*len,ey=sy+dy*len;
        g.beginPath();g.moveTo(sx,sy);g.lineTo(ex,ey);g.stroke();
        g.beginPath();g.moveTo(ex,ey);g.lineTo(ex-dx*5-dy*3,ey-dy*5+dx*3);g.lineTo(ex-dx*5+dy*3,ey-dy*5-dx*3);g.closePath();g.fill();
      }
    }
  }

  if(thermoProbe){
    const q=P(nodePosition(thermoProbe.node));
    g.strokeStyle='#111827';g.lineWidth=2.2;g.beginPath();g.arc(q[0],q[1],6,0,2*Math.PI);g.stroke();
  }

  legend.replaceChildren();
  const unit=ThermoUI.UNITS[key]||'';
  const low=document.createElement('span'),ramp=document.createElement('span'),high=document.createElement('span');
  low.textContent=`${ThermoUI.fmt(min,4)} ${unit}`;high.textContent=`${ThermoUI.fmt(max,4)} ${unit}`;
  ramp.className=diverging?'deformation-legend-ramp thermo-diverging':'deformation-legend-ramp thermo-ramp';
  legend.append(low,ramp,high);
  $th('thermoZoomReadout').textContent=`${Math.round(thermoCamera.zoom*100)}%`;
  const stats=r.frames[frame.index].stats;
  $th('thermoResultStatus').textContent=[
    ThermoUI.frameLabel(r,frame.index),
    `${ThermoUI.fieldLabel(key)} ${ThermoUI.fmt(stats[key]?.[0],4)} 至 ${ThermoUI.fmt(stats[key]?.[1],4)} ${unit}`,
    ux?`变形显示 ${Number($th('thermoScale').value)}×`:''
  ].filter(Boolean).join(' · ');
}

function renderThermoCurve(){
  const r=thermoResult,canvas=$th('thermoCurveCanvas');
  if(!r||currentPageKey()!=='thermo-results')return;
  const curve=ThermoUI.curves(r).find(c=>c.key===$th('thermoCurve').value);
  const marker=r.frames[thermoFrame?.index??0]?.value;
  if(!curve){DynamicsUI.drawChart(canvas,[]);return;}
  DynamicsUI.drawChart(canvas,curve.multi||[{label:curve.label,x:curve.x,y:curve.y}],{
    unit:curve.unit,xLabel:ThermoUI.axisLabel(r),marker
  });
}

function renderThermoProbe(){
  const r=thermoResult,canvas=$th('thermoProbeCanvas'),valsHost=$th('thermoProbeValues');
  if(!r||!thermoProbe||currentPageKey()!=='thermo-results')return;
  const key=$th('thermoField').value,p=r.geometry.nodes[thermoProbe.node];
  const nodeLabel=r.geometry.nodeNo?.[thermoProbe.node]??thermoProbe.node+1;
  const curVal=thermoFrame?.fields[key]?.[thermoProbe.node];
  $th('thermoProbeInfo').textContent=`节点 ${nodeLabel} · (${ThermoUI.fmt(p[0],5)}, ${ThermoUI.fmt(p[1],5)}) m · ${ThermoUI.fieldLabel(key)} = ${ThermoUI.fmt(curVal,5)} ${ThermoUI.UNITS[key]||''}`;
  if(valsHost&&thermoFrame?.fields){
    const summaryKeys=['temp','dtemp','qmag','umag','vm','eth','peeq'].filter(k=>thermoFrame.fields[k]);
    valsHost.hidden=!summaryKeys.length;
    valsHost.replaceChildren(...summaryKeys.map(k=>{
      const pill=document.createElement('div');pill.className='thermo-probe-pill';
      const lbl=document.createElement('span');lbl.textContent=ThermoUI.fieldLabel(k);
      const val=document.createElement('strong');
      const v=thermoFrame.fields[k][thermoProbe.node];
      val.textContent=k==='vm'?`${ThermoUI.fmt(v/1e6,4)} MPa`:`${ThermoUI.fmt(v,4)}${ThermoUI.UNITS[k]?' '+ThermoUI.UNITS[k]:''}`;
      pill.append(lbl,val);return pill;
    }));
  }
  if(!thermoProbe.series||r.frames.length<2){canvas.hidden=true;return;}
  const values=thermoProbe.series.values[key];if(!values){canvas.hidden=true;return;}
  canvas.hidden=false;
  const frameIndex=thermoFrame?.index??0;
  DynamicsUI.drawChart(canvas,[{label:ThermoUI.fieldLabel(key),x:thermoProbe.series.axis,y:values.map(v=>v[0])}],{
    unit:ThermoUI.UNITS[key]||'',xLabel:ThermoUI.axisLabel(r),marker:r.frames[frameIndex]?.value
  });
}

async function pickThermoProbe(event){
  const r=thermoResult;if(!r||!thermoCamera.nodePosition)return;
  const box=$th('thermoCanvas').getBoundingClientRect(),s=[event.clientX-box.left,event.clientY-box.top];
  let best=-1,distance=Infinity;
  r.geometry.nodes.forEach((_,i)=>{
    const q=thermoCamera.project(thermoCamera.nodePosition(i)),d=(q[0]-s[0])**2+(q[1]-s[1])**2;
    if(d<distance){distance=d;best=i;}
  });
  if(best<0||distance>400)return;
  const selected={node:best,series:null};
  thermoProbe=selected;renderThermoResults();renderThermoProbe();
  $th('thermoProbeClear').disabled=false;
  if(r.frames.length>1){
    try{
      selected.series=await ThermoUI.loadProbe(r,[best]);
      if(thermoProbe!==selected||thermoResult!==r)return;
      syncThermoFrameControls();renderThermoProbe();
    }catch(error){if(thermoProbe===selected)$th('thermoProbeInfo').textContent=error.message;}
  }
}

function stopThermoPlayback(){
  thermoPlaybackToken++;
  if(thermoPlayback!==null){clearTimeout(thermoPlayback);thermoTicket++;}
  thermoPlayback=null;
  if(thermoResult)syncThermoFrameControls();
}
function playThermo(){
  const r=thermoResult;if(!r||r.frames.length<2)return;
  if(thermoPlayback!==null){stopThermoPlayback();return;}
  const token=++thermoPlaybackToken,slider=$th('thermoFrame');
  let next=slider.value===slider.max?0:Number(slider.value);
  const step=async()=>{
    if(token!==thermoPlaybackToken)return;
    try{await showThermoFrame(next);}catch(error){if(token===thermoPlaybackToken){$th('thermoResultStatus').textContent=error.message;stopThermoPlayback();}return;}
    if(token!==thermoPlaybackToken||thermoPlayback===null)return;
    if(currentPageKey()!=='thermo-results'){stopThermoPlayback();return;}
    if(next===Number(slider.max)&&!$th('thermoLoop').checked){stopThermoPlayback();return;}
    const prev=next;
    next=(next+1)%(Number(slider.max)+1);
    const speed=Number($th('thermoSpeed').value)||1;
    thermoPlayback=setTimeout(step,ThermoUI.frameDelay(r,prev,next,180,speed));
  };
  thermoPlayback=setTimeout(step,0);syncThermoFrameControls();
}

async function exportThermoResult(){
  const r=thermoResult;if(!r)return;
  const handle=await chooseExportFile(uiText('TENSORA-热力耦合结果.json'),'application/json','.json');
  if(!handle)return;
  await writeExportFile(handle,async writer=>{
    await writer.write(`{"summary":${JSON.stringify(r)},"frames":[`);
    for(let i=0;i<r.frames.length;i++){
      const data=await ThermoUI.loadFrame(r,i,null);
      const fields=Object.fromEntries(Object.entries(data.fields).map(([k,v])=>[k,Array.from(v,x=>Number.isFinite(x)?x:null)]));
      await writer.write((i?',':'')+JSON.stringify({value:r.frames[i].value,label:ThermoUI.frameLabel(r,i),fields}));
    }
    await writer.write(']}');
  });
  $th('thermoResultStatus').textContent='热力耦合结果已导出。';
}

async function exportThermoCurve(){
  const ok=await ThermoUI.exportCurveCsv(thermoResult,$th('thermoCurve').value,$th('thermoField').value,thermoProbe);
  if(ok)$th('thermoResultStatus').textContent='热力耦合曲线 CSV 已导出。';
}

function zoomThermoView(factor,point){
  const old=thermoCamera.zoom;thermoCamera.zoom=Math.min(200,Math.max(.05,old*factor));
  if(point){
    const box=$th('thermoCanvas').getBoundingClientRect(),f=thermoCamera.zoom/old;
    thermoCamera.panX=(thermoCamera.panX-(point.x-box.width/2))*f+(point.x-box.width/2);
    thermoCamera.panY=(thermoCamera.panY-(point.y-box.height/2))*f+(point.y-box.height/2);
  }
  renderThermoResults();
}

function initializeThermoResults(){
  const guard=fn=>async(...args)=>{try{await fn(...args);}catch(error){$th('thermoResultStatus').textContent=error.message;}};
  $th('thermoFrame').addEventListener('input',guard(()=>{stopThermoPlayback();return showThermoFrame(Number($th('thermoFrame').value));}));
  for(const [id,step] of [['thermoPrevious',-1],['thermoNext',1]]){
    $th(id).addEventListener('click',guard(()=>{stopThermoPlayback();const s=$th('thermoFrame');s.stepUp(step);return showThermoFrame(Number(s.value));}));
  }
  $th('thermoPlay').addEventListener('click',playThermo);
  $th('thermoField').addEventListener('change',()=>{renderThermoResults();renderThermoProbe();});
  for(const id of ['thermoShowMesh','thermoShowUndeformed','thermoShowFluxArrows','thermoFixedColor']){
    $th(id).addEventListener('change',renderThermoResults);
  }
  $th('thermoScale').addEventListener('change',()=>{thermoCamera.bounds=null;renderThermoResults();});
  $th('thermoAutoScale').addEventListener('click',()=>{$th('thermoScale').value=String(autoThermoScale());thermoCamera.bounds=null;renderThermoResults();});
  $th('thermoCurve').addEventListener('change',renderThermoCurve);
  $th('thermoExport').addEventListener('click',guard(exportThermoResult));
  $th('thermoExportInput')?.addEventListener('click',guard(async()=>{
    const name=await ThermoUI.exportInput(thermoResult);
    if(name)$th('thermoResultStatus').textContent=`求解器输入文件已导出：${name}`;
  }));
  $th('thermoExportCurve').addEventListener('click',guard(exportThermoCurve));
  $th('thermoProbeClear').addEventListener('click',()=>{
    thermoProbe=null;$th('thermoProbeCanvas').hidden=true;$th('thermoProbeClear').disabled=true;
    if($th('thermoProbeValues')){$th('thermoProbeValues').hidden=true;$th('thermoProbeValues').replaceChildren();}
    $th('thermoProbeInfo').textContent='单击云图中的位置选择最近节点，查看该节点的温度、热流或应力数值与变化曲线。';
    syncThermoFrameControls();renderThermoResults();
  });
  for(const cid of ['thermoCurveCanvas','thermoProbeCanvas']){
    $th(cid)?.addEventListener('click',guard(e=>{
      const idx=ThermoUI.nearestFrameForClick(e.currentTarget,e,thermoResult);
      if(idx>=0){stopThermoPlayback();return showThermoFrame(idx);}
    }));
  }
  window.addEventListener('keydown',e=>{
    if(currentPageKey()!=='thermo-results'||!thermoResult||thermoResult.frames.length<2)return;
    const tag=document.activeElement?.tagName;
    if(tag==='INPUT'||tag==='SELECT'||tag==='TEXTAREA'||tag==='BUTTON')return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();stopThermoPlayback();
      const s=$th('thermoFrame');s.stepUp(e.key==='ArrowRight'?1:-1);
      showThermoFrame(Number(s.value)).catch(err=>{$th('thermoResultStatus').textContent=err.message;});
    }else if(e.key===' '){
      e.preventDefault();playThermo();
    }
  });
  const canvas=$th('thermoCanvas'),point=e=>{const b=canvas.getBoundingClientRect();return {x:e.clientX-b.left,y:e.clientY-b.top};};
  canvas.addEventListener('wheel',e=>{if(!thermoResult)return;e.preventDefault();zoomThermoView(Math.exp(-e.deltaY*.0012),point(e));},{passive:false});
  canvas.addEventListener('pointerdown',e=>{if(!thermoResult||![0,1].includes(e.button))return;thermoDrag={id:e.pointerId,...point(e),moved:0};canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{
    if(thermoDrag?.id!==e.pointerId)return;
    const p=point(e);thermoCamera.panX+=p.x-thermoDrag.x;thermoCamera.panY+=p.y-thermoDrag.y;
    thermoDrag.moved+=Math.abs(p.x-thermoDrag.x)+Math.abs(p.y-thermoDrag.y);thermoDrag.x=p.x;thermoDrag.y=p.y;
    canvas.classList.add('dragging');renderThermoResults();
  });
  canvas.addEventListener('pointerup',e=>{const drag=thermoDrag;thermoDrag=null;canvas.classList.remove('dragging');if(drag&&drag.moved<4)pickThermoProbe(e);});
  canvas.addEventListener('pointercancel',()=>{thermoDrag=null;canvas.classList.remove('dragging');});
  canvas.addEventListener('dblclick',()=>{thermoCamera={zoom:1,panX:0,panY:0,bounds:null};renderThermoResults();});
  $th('thermoFit').addEventListener('click',()=>{thermoCamera={zoom:1,panX:0,panY:0,bounds:null};renderThermoResults();});
  $th('thermoZoomIn').addEventListener('click',()=>zoomThermoView(1.25));
  $th('thermoZoomOut').addEventListener('click',()=>zoomThermoView(.8));
  window.addEventListener('resize',()=>{if(currentPageKey()==='thermo-results'){renderThermoResults();renderThermoCurve();renderThermoProbe();}});
  $th('thermoSendToDynamics')?.addEventListener('click',()=>{
    if(!thermoResult?.runId)return;
    window.tensoraMultiphysics?.setLastThermoRun(2,thermoResult);
    if(typeof dynamicsState==='function'){
      const ds=dynamicsState();
      if(ds.analysis==='explicit')ds.analysis='modal';
      ds.thermalPrestress={
        ...(ds.thermalPrestress||{}),
        enabled:true,source:'thermo-run',
        referenceTemp:thermoResult.settings?.referenceTemp??20,
        compareCold:true
      };
    }
    if(typeof restoreDynamicsForm==='function')restoreDynamicsForm();
    if(typeof setPage==='function')setPage('dynamics');
    const st=document.getElementById('dynStatus');
    if(st)st.textContent=`已导入二维热力耦合温度场（任务 ${thermoResult.runId}），可直接点击运行热预应力动力学。`;
  });
  window.addEventListener('tensora-multiphysics-changed',syncThermoFrameControls);
  window.addEventListener('tensora-thermo-disabled',stopThermoPlayback);
  syncThermoFrameControls();
}
