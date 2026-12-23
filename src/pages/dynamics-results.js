// 2D structural dynamics results: contour of the selected field on the deformed
// mesh snapshot, mode-shape animation, frame playback, mode table, curves and a
// node probe. Frames are streamed from /api/dynamics-runs/<run>/frames/<k>.
let dynamicsResult=null,dynamicsFrame=null,dynamicsPlayback=null,dynamicsPlaybackToken=0,dynamicsTicket=0,dynamicsProbe=null,dynamicsAnimationPhase=0;
let dynamicsCycleControls;
const dynamicsFrameCache=new ResultFrameCache();
let dynamicsCamera={zoom:1,panX:0,panY:0,bounds:null},dynamicsDrag=null,dynamicsScreenXY=null;

function dynamicsFieldRange(key){
  return DynamicsUI.fieldRange(dynamicsResult,dynamicsFrame.index,key,$dyn('dynFixedColor').checked);
}
function autoDynamicsScale(){
  const r=dynamicsResult;if(!r)return 1;
  if(r.analysis==='explicit')return 1;
  const g=r.geometry;let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(const p of g.nodes){minX=Math.min(minX,p[0]);minY=Math.min(minY,p[1]);maxX=Math.max(maxX,p[0]);maxY=Math.max(maxY,p[1]);}
  const size=Math.max(maxX-minX,maxY-minY,1e-9);
  const peak=r.analysis==='modal'?Math.max(...r.frames.filter((_,i)=>!r.modes?.[i]?.rigid).map(f=>f.stats.umag?.[1]||0),0)
    :Math.max(...r.frames.map(f=>f.stats.umag?.[1]||0),0);
  if(!(peak>0))return 1;
  const scale=0.1*size/peak;
  return Number(scale.toPrecision(2));
}
function syncDynamicsFrameControls(){
  const r=dynamicsResult,slider=$dyn('dynFrame');
  const has=Boolean(r);
  $dyn('dynFixedColor').parentElement.hidden=!has||r.analysis==='modal';
  $dyn('dynRangeTitle').textContent=r?.analysis==='harmonic'?'扫频统一色标':'全过程统一色标';
  $dyn('dynExport').disabled=!has;
  $dyn('dynExportCurve').disabled=!has||(!r.frames.length&&!DynamicsUI.curves(r).length);
  slider.disabled=!has||r.frames.length<2;
  $dyn('dynPrevious').disabled=slider.disabled||slider.value==='0';
  $dyn('dynNext').disabled=slider.disabled||slider.value===slider.max;
  const [title,back,next,play]=DynamicsCycle.navigation(r?.analysis);
  $dyn('dynPrevious').textContent=back;$dyn('dynNext').textContent=next;
  $dyn('dynPlay').disabled=!r?.frames.length||(!['modal','harmonic'].includes(r.analysis)&&r.frames.length<2);
  dynamicsCycleControls?.sync(r,dynamicsFrame?.index,$dyn('dynField').value,dynamicsFrame?.fields);
  $dyn('dynPlay').textContent=dynamicsPlayback!==null?'暂停':play;
  $dyn('dynFrameTitle').textContent=title;
  $dyn('dynFrameLabel').textContent=has&&dynamicsFrame?DynamicsUI.frameLabel(r,dynamicsFrame.index):'';
}
async function setDynamicsResult(summary){
  $dyn('dynFixedColor').checked=['explicit','transient'].includes(summary.analysis);
  dynamicsCycleControls.angle=null;
  gpuMeshRenderer.release(dynamicsResult);
  stopDynamicsPlayback();dynamicsTicket++;dynamicsFrameCache.clear();dynamicsProbe=null;dynamicsResult=summary;dynamicsFrame=null;
  dynamicsCamera={zoom:1,panX:0,panY:0,bounds:null};
  const select=$dyn('dynField');select.replaceChildren();
  for(const key of DynamicsUI.visibleFields(summary))select.add(new Option(`${DynamicsUI.fieldLabel(summary,key)}${DynamicsUI.UNITS[key]?` (${DynamicsUI.UNITS[key]})`:''}`,key));
  select.value=summary.analysis==='explicit'&&summary.fields.includes('vm')?'vm':'umag';
  const curve=$dyn('dynCurve');curve.replaceChildren();
  for(const c of DynamicsUI.curves(summary))curve.add(new Option(c.label,c.key));
  curve.disabled=!curve.options.length;
  const slider=$dyn('dynFrame');slider.max=String(Math.max(0,summary.frames.length-1));
  const start=DynamicsUI.initialFrame(summary);
  slider.value=String(start);
  $dyn('dynScale').value=String(autoDynamicsScale());
  renderDynamicsThermalMetrics();
  renderDynamicsModeTable();
  $dyn('dynRunInfo').textContent=DynamicsUI.runInfo(summary);
  window.tensoraStudies?.offer('dynamics',2,summary);
  const notice=$dyn('dynResultNotice');notice.textContent=summary.termination?.message||'';notice.hidden=!notice.textContent;
  $dyn('dynProbeClear').disabled=true;$dyn('dynProbeCanvas').hidden=true;
  $dyn('dynProbeInfo').textContent='单击云图中的位置选择最近节点，显示该节点所选结果场随时间、频率或模态的变化。';
  if(start>=0)await showDynamicsFrame(start);
  else{syncDynamicsFrameControls();renderDynamicsResults();renderDynamicsCurve();}
}
function clearDynamicsResult(){
  gpuMeshRenderer.release(dynamicsResult);
  stopDynamicsPlayback();dynamicsTicket++;dynamicsResult=null;dynamicsFrame=null;dynamicsProbe=null;dynamicsFrameCache.clear();
  $dyn('dynField').replaceChildren();$dyn('dynCurve').replaceChildren();$dyn('dynRunInfo').textContent='';
  $dyn('dynModeCard').hidden=true;$dyn('dynResultNotice').hidden=true;window.tensoraStudies?.offer('dynamics',2,null);
  renderDynamicsThermalMetrics();
  syncDynamicsFrameControls();renderDynamicsResults();
}
function renderDynamicsThermalMetrics(){
  const host=$dyn('dynThermalMetricsStrip');if(!host)return;
  const r=dynamicsResult,tp=r?.thermalPrestress||r?.meta?.thermalPrestress;
  if(!tp){host.hidden=true;host.replaceChildren();return;}
  const cards=[
    ['热预应力温度范围',`${Number.isFinite(tp.tempMin)?tp.tempMin.toFixed(1):'—'} – ${Number.isFinite(tp.tempMax)?tp.tempMax.toFixed(1):'—'} °C`,
      `参考温度 Tref = ${tp.referenceTemp??20} °C`],
    ['峰值热预应力 σvm',Number.isFinite(tp.prestressVmMax)?`${(tp.prestressVmMax/1e6).toPrecision(4)} MPa`:'—','非线性热平衡预应力场']
  ];
  const firstEl=(r.modes||[]).find(m=>!m.rigid);
  if(firstEl){
    if(firstEl.buckled||tp.buckled){
      cards.push(['热稳定性状态','⚠ 检测到热屈曲失稳','负特征值 / 压应力超过临界屈曲载荷']);
    }else if(Number.isFinite(firstEl.frequencyShiftPct)){
      const sign=firstEl.frequencyShiftPct>=0?'+':'';
      cards.push(['首阶固有频率热频移',`${sign}${firstEl.frequencyShiftPct.toFixed(2)}% (${sign}${firstEl.frequencyShiftHz.toFixed(2)} Hz)`,
        `冷态 ${DynamicsUI.fmt(firstEl.coldFrequency,5)} → 热态 ${DynamicsUI.fmt(firstEl.frequency,5)} Hz`]);
    }else{
      cards.push(['热态基频 f₁',`${DynamicsUI.fmt(firstEl.frequency,5)} Hz`,'含几何刚度与温变 E(T)']);
    }
  }
  host.hidden=false;
  host.replaceChildren(...cards.map(([lbl,val,sub])=>{
    const card=document.createElement('div');card.className='thermo-metric-card';
    const sp=document.createElement('span');sp.textContent=lbl;
    const st=document.createElement('strong');st.textContent=val;
    if(lbl==='热稳定性状态')st.style.color='#c92a2a';
    card.append(sp,st);
    if(sub){const sm=document.createElement('small');sm.textContent=sub;card.append(sm);}
    return card;
  }));
}
async function showDynamicsFrame(index){
  const ticket=++dynamicsTicket;
  const data=await DynamicsUI.loadFrame(dynamicsResult,index,dynamicsFrameCache);
  if(ticket!==dynamicsTicket)return;
  dynamicsFrame=data;
  $dyn('dynFrame').value=String(index);
  document.querySelectorAll('#dynModeTable tbody tr').forEach(row=>row.classList.toggle('active',dynamicsResult.analysis==='modal'&&Number(row.dataset.index)===index));
  syncDynamicsFrameControls();
  renderDynamicsResults();renderDynamicsCurve();renderDynamicsProbe();
}
function renderDynamicsModeTable(){
  const r=dynamicsResult,card=$dyn('dynModeCard'),table=$dyn('dynModeTable');
  card.hidden=!r?.modes?.length;table.replaceChildren();
  if(card.hidden)return;
  card.querySelector('h2').textContent=r.analysis==='modal'?'模态与有效质量':'求解使用的模态基底';
  card.querySelector('.blast-note').hidden=r.analysis!=='modal';
  const axes=r.dimension===2?['X','Y']:['X','Y','Z'];
  const rows=DynamicsUI.modeRows(r);
  const hasCold=rows.some(m=>Number.isFinite(m.coldFrequency));
  const head=document.createElement('thead'),row=document.createElement('tr');
  const headers=['阶次','频率 (Hz)',...(hasCold?['冷态基准 (Hz)','热频移 Δf']:[]),'周期 (s)',...axes.map(a=>`${a} 向质量占比`),...axes.map(a=>`${a} 向累计`)];
  for(const text of headers){const th=document.createElement('th');th.textContent=text;row.append(th);}
  head.append(row);
  const body=document.createElement('tbody');
  rows.forEach(m=>{
    const index=r.analysis==='modal'?r.frames.findIndex(f=>f.mode===m.mode):-1;
    const tr=document.createElement('tr');tr.dataset.index=String(index);
    if(m.rigid)tr.className='rigid';
    if(m.buckled)tr.classList.add('mp-buckled-row');
    const freqText=m.buckled?`热屈曲 (${DynamicsUI.fmt(m.frequency,4)})`:m.rigid?'刚体模态':DynamicsUI.fmt(m.frequency,6);
    const shiftText=m.buckled?'失稳':Number.isFinite(m.frequencyShiftPct)?`${m.frequencyShiftPct>=0?'+':''}${m.frequencyShiftPct.toFixed(2)}%`:'—';
    const cells=[String(m.mode),freqText,...(hasCold?[Number.isFinite(m.coldFrequency)?DynamicsUI.fmt(m.coldFrequency,6):'—',shiftText]:[]),
      m.period?DynamicsUI.fmt(m.period,4):'—',
      ...m.ratio.map(v=>Number.isFinite(v)?`${v.toFixed(2)}%`:'—'),...m.cumulative.map(v=>Number.isFinite(v)?v.toFixed(1)+'%':'—')];
    cells.forEach((text,ci)=>{
      const td=document.createElement('td');td.textContent=text;
      if(hasCold&&ci===3&&Number.isFinite(m.frequencyShiftPct))td.className=m.frequencyShiftPct<0?'mp-shift-down':'mp-shift-up';
      tr.append(td);
    });
    if(index>=0)tr.addEventListener('click',()=>{stopDynamicsPlayback();showDynamicsFrame(index).catch(e=>{$dyn('dynResultStatus').textContent=e.message;});});
    body.append(tr);
  });
  table.append(head,body);
}
function dynamicsDisplayScale(){
  const scale=Number($dyn('dynScale').value);
  if(!Number.isFinite(scale)||scale<0)return 0;
  return dynamicsPlayback!==null&&dynamicsResult?.analysis==='modal'?scale*Math.sin(dynamicsAnimationPhase):scale;
}
function renderDynamicsResults(animationTick=false){
  if(currentPageKey()!=='dynamics-results')return;
  const canvas=$dyn('dynCanvas'),box=canvas.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
  if(!box.width||!box.height)return;
  const width=Math.round(box.width*dpr),height=Math.round(box.height*dpr);
  if(canvas.width!==width)canvas.width=width;
  if(canvas.height!==height)canvas.height=height;
  const g=canvas.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.fillStyle='#f2f7f9';g.fillRect(0,0,box.width,box.height);
  const legend=$dyn('dynLegend');
  const r=dynamicsResult,frame=dynamicsFrame;
  if(!r||!frame){legend.replaceChildren();$dyn('dynResultStatus').textContent=r?.termination?.message||'请先在结构动力学设置页运行计算。';return;}
  if(r.dimension!==2){legend.replaceChildren();$dyn('dynResultStatus').textContent='三维动力学结果在三维工作区中显示；请开启“三维计算”。';return;}
  const geo=r.geometry,key=$dyn('dynField').value,values=frame.fields[key];
  const ux=frame.fields.ux,uy=frame.fields.uy,scale=dynamicsDisplayScale();
  const angle=r.analysis==='harmonic'?dynamicsCycleControls.angle:null,phase=angle!=null;
  if(r.analysis==='harmonic')dynamicsCycleControls.sync(r,frame.index,key,frame.fields);
  DynamicsCycle.syncSelector($dyn('dynField'),r,frame.fields,phase);
  const phx=phase?frame.fields.phx:null,phy=phase?frame.fields.phy:null;
  // Harmonic animation uses the displacement phase: u(t) = |u| sin(ωt + φ).
  const nNodes=geo.nodes.length;
  const nodePosition=i=>{
    const p=geo.nodes[i],ax=ux[i]||0,ay=uy[i]||0;
    const dx=phase?scale*DynamicsUI.harmonicDisplacement(ax,phx?.[i]||0,angle):ax*scale;
    const dy=phase?scale*DynamicsUI.harmonicDisplacement(ay,phy?.[i]||0,angle):ay*scale;
    return [p[0]+dx,p[1]+dy];
  };
  if(!dynamicsCamera.bounds){
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    let maxDisp=0;
    for(const fr of r.frames){const u=fr.stats.umag?.[1]||0;if(u>maxDisp)maxDisp=u;}
    const peak=maxDisp*Math.abs(Number($dyn('dynScale').value)||0);
    for(const p of geo.nodes){minX=Math.min(minX,p[0]-peak);minY=Math.min(minY,p[1]-peak);maxX=Math.max(maxX,p[0]+peak);maxY=Math.max(maxY,p[1]+peak);}
    dynamicsCamera.bounds={minX,minY,maxX,maxY};
  }
  const b=dynamicsCamera.bounds;
  const k=Math.min((box.width-70)/Math.max(b.maxX-b.minX,1e-9),(box.height-70)/Math.max(b.maxY-b.minY,1e-9))*dynamicsCamera.zoom;
  const cx=(b.minX+b.maxX)/2,cy=(b.minY+b.maxY)/2;
  const ox=box.width/2+dynamicsCamera.panX,oy=box.height/2+dynamicsCamera.panY;
  const P=p=>[ox+(p[0]-cx)*k,oy-(p[1]-cy)*k];
  dynamicsCamera.inverse=s=>[(s[0]-ox)/k+cx,-(s[1]-oy)/k+cy];
  dynamicsCamera.project=P;dynamicsCamera.nodePosition=nodePosition;
  let [min,max]=dynamicsFieldRange(key);
  const cycleField=phase?DynamicsCycle.coefficients(frame,key,max):null;
  if(cycleField)min=cycleField.kind===1?-max:0;
  const mesh=$dyn('dynShowMesh').checked, reference=$dyn('dynShowUndeformed').checked;
  const harmonic=r.analysis==='harmonic';
  const removed=ti=>frame.deletion?.isDeleted(Math.floor(ti/(geo.trianglesPerCell||1)));
  const gpu=gpuMeshRenderer.draw(g,{width:box.width,height:box.height,scale:k,offsetX:ox-cx*k,offsetY:oy+cy*k},
    dpr,r,'contour',[frame.index,key,min,max,cycleField?.kind].join('/'),reuse=>{
      const style={ux,uy};
      return buildGpuContour(geo.nodes,geo.triangles,values,ti=>removed(ti)?null:style,v=>contourColor(v,min,max,true),
        harmonic?[frame.fields.phx,frame.fields.phy]:null,reuse,cycleField);
    },{dynamic:true,phases:harmonic,cycle:angle,scalarKind:cycleField?.kind,factor:scale,
      reference:reference?[159/255,179/255,191/255,.5]:null,stroke:mesh?[35/255,64/255,82/255,.38]:null,lineWidth:.4});
  if(!gpu)drawCanvasMesh();
  function drawCanvasMesh(){
    if(!dynamicsScreenXY||dynamicsScreenXY.length<nNodes*2)dynamicsScreenXY=new Float64Array(nNodes*2);
    const sxy=dynamicsScreenXY;
    if(reference&&scale!==0){
      for(let i=0;i<nNodes;i++){const p=geo.nodes[i];sxy[i*2]=ox+(p[0]-cx)*k;sxy[i*2+1]=oy-(p[1]-cy)*k;}
      g.strokeStyle='#9fb3bf80';g.lineWidth=.6;
      g.beginPath();
      for(let ti=0;ti<geo.triangles.length;ti++){
        if(removed(ti))continue;
        const t=geo.triangles[ti],a=t[0]*2,b2=t[1]*2,c=t[2]*2;
        g.moveTo(sxy[a],sxy[a+1]);g.lineTo(sxy[b2],sxy[b2+1]);g.lineTo(sxy[c],sxy[c+1]);g.closePath();
      }
      g.stroke();
    }
    for(let i=0;i<nNodes;i++){const p=nodePosition(i);sxy[i*2]=ox+(p[0]-cx)*k;sxy[i*2+1]=oy-(p[1]-cy)*k;}
    const sin=Math.sin(angle||0),cos=Math.cos(angle||0);
    const at=i=>cycleField?DynamicsCycle.value(cycleField,i,sin,cos):values[i];
    for(let ti=0;ti<geo.triangles.length;ti++){
      if(removed(ti))continue;
      const t=geo.triangles[ti],i0=t[0],i1=t[1],i2=t[2];
      const v=(at(i0)+at(i1)+at(i2))/3;
      const a=i0*2,b2=i1*2,c=i2*2;
      g.beginPath();g.moveTo(sxy[a],sxy[a+1]);g.lineTo(sxy[b2],sxy[b2+1]);g.lineTo(sxy[c],sxy[c+1]);g.closePath();
      g.fillStyle=contourCssColor(contourColor(v,min,max,true));g.fill();
      if(mesh){g.strokeStyle='#23405260';g.lineWidth=.4;g.stroke();}else{g.strokeStyle=g.fillStyle;g.lineWidth=.6;g.stroke();}
    }
  }
  // Rigid walls of explicit runs.
  for(const wall of r.meta?.walls||[]){
    const tx=-wall.normal[1],ty=wall.normal[0],c=P(wall.point),span=Math.max(box.width,box.height)*2;
    g.strokeStyle='#2f4858';g.lineWidth=3;g.beginPath();g.moveTo(c[0]-tx*span,c[1]+ty*span);g.lineTo(c[0]+tx*span,c[1]-ty*span);g.stroke();
  }
  if(dynamicsProbe&&Number.isFinite(ux[dynamicsProbe.node])){const q=P(nodePosition(dynamicsProbe.node));g.strokeStyle='#d9480f';g.lineWidth=2;g.beginPath();g.arc(q[0],q[1],6,0,2*Math.PI);g.stroke();}
  if(animationTick===true)return;
  legend.replaceChildren();
  const unit=DynamicsUI.UNITS[key]||'';
  const low=document.createElement('span'),ramp=document.createElement('span'),high=document.createElement('span');
  low.textContent=`${DynamicsUI.fmt(min,4)} ${unit}`;high.textContent=`${DynamicsUI.fmt(max,4)} ${unit}`;
  ramp.className=min<0&&max>0?'deformation-legend-ramp dyn-diverging':'deformation-legend-ramp dyn-ramp';
  legend.append(low,ramp,high);
  $dyn('dynZoomReadout').textContent=`${Math.round(dynamicsCamera.zoom*100)}%`;
  const stats=r.frames[frame.index].stats;
  const fieldLabel=cycleField?DynamicsUI.instantLabel(key):DynamicsUI.fieldLabel(r,key);
  $dyn('dynResultStatus').textContent=[DynamicsUI.frameLabel(r,frame.index),`${fieldLabel} ${cycleField?'周期色标 ':''}${DynamicsUI.fmt(cycleField?min:stats[key]?.[0],4)} 至 ${DynamicsUI.fmt(cycleField?max:stats[key]?.[1],4)} ${unit}`,
    `变形显示 ${Number($dyn('dynScale').value)}×`].join(' · ');
}
function renderDynamicsCurve(){
  const r=dynamicsResult,canvas=$dyn('dynCurveCanvas');
  if(!r||currentPageKey()!=='dynamics-results')return;
  const curve=DynamicsUI.curves(r).find(c=>c.key===$dyn('dynCurve').value);
  const marker=r.analysis==='modal'?r.frames[dynamicsFrame?.index??0]?.mode:r.frames[dynamicsFrame?.index??0]?.value;
  if(!curve){DynamicsUI.drawChart(canvas,[]);return;}
  DynamicsUI.drawChart(canvas,curve.multi||[{label:curve.label,x:curve.x,y:curve.y}],{unit:curve.unit,xLabel:curve.bars?'模态阶数':DynamicsUI.axisLabel(r),log:curve.log,bars:curve.bars,marker});
}
function renderDynamicsProbe(){
  const r=dynamicsResult,canvas=$dyn('dynProbeCanvas');
  if(!r||!dynamicsProbe?.series||currentPageKey()!=='dynamics-results')return;
  const key=$dyn('dynField').value,values=dynamicsProbe.series.values[key];
  if(!values)return;
  const x=r.analysis==='modal'?r.frames.map(f=>f.mode):dynamicsProbe.series.axis;
  canvas.hidden=false;
  const frameIndex=dynamicsFrame?.index??0;
  DynamicsUI.drawChart(canvas,[{label:DynamicsUI.fieldLabel(r,key),x,y:values.map(v=>v[0])}],{unit:DynamicsUI.UNITS[key]||'',xLabel:DynamicsUI.axisLabel(r),
    log:r.analysis==='harmonic'&&!key.startsWith('ph')&&values.every(v=>v[0]>=0)&&values.some(v=>v[0]>0),marker:r.analysis==='modal'?r.frames[frameIndex]?.mode:r.frames[frameIndex]?.value});
  const p=r.geometry.nodes[dynamicsProbe.node];
  $dyn('dynProbeInfo').textContent=`节点 ${r.geometry.nodeNo?.[dynamicsProbe.node]??dynamicsProbe.node+1} · (${DynamicsUI.fmt(p[0],5)}, ${DynamicsUI.fmt(p[1],5)}) m · ${DynamicsUI.fieldLabel(r,key)}`;
}
async function pickDynamicsProbe(event){
  const r=dynamicsResult;if(!r||!dynamicsCamera.nodePosition)return;
  const box=$dyn('dynCanvas').getBoundingClientRect(),s=[event.clientX-box.left,event.clientY-box.top];
  let best=-1,distance=Infinity;
  r.geometry.nodes.forEach((_,i)=>{
    if(!Number.isFinite(dynamicsFrame?.fields.ux[i]))return;
    const q=dynamicsCamera.project(dynamicsCamera.nodePosition(i)),d=(q[0]-s[0])**2+(q[1]-s[1])**2;
    if(d<distance){distance=d;best=i;}
  });
  if(best<0||distance>400)return;
  const selected={node:best,series:null};
  dynamicsProbe=selected;renderDynamicsResults();
  try{
    selected.series=await DynamicsUI.loadProbe(r,[best]);
    if(dynamicsProbe!==selected||dynamicsResult!==r)return;
    $dyn('dynProbeClear').disabled=false;renderDynamicsProbe();
  }catch(error){if(dynamicsProbe===selected)$dyn('dynProbeInfo').textContent=error.message;}
}
function stopDynamicsPlayback(){
  dynamicsPlaybackToken++;
  if(dynamicsPlayback!==null){
    if(dynamicsPlayback.kind==='raf')cancelAnimationFrame(dynamicsPlayback.id);
    else{clearTimeout(dynamicsPlayback.id);dynamicsTicket++;}
  }
  dynamicsPlayback=null;dynamicsAnimationPhase=0;
  if(dynamicsResult)syncDynamicsFrameControls();
}
function playDynamics(){
  const r=dynamicsResult;if(!r)return;
  if(dynamicsPlayback!==null){stopDynamicsPlayback();renderDynamicsResults();return;}
  const token=++dynamicsPlaybackToken;
  const speed=()=>Number($dyn('dynSpeed').value)||1;
  if(r.analysis==='modal'||r.analysis==='harmonic'){
    // One oscillation per 1.6 s at 1×.
    let last=performance.now();
    dynamicsAnimationPhase=r.analysis==='harmonic'?(dynamicsCycleControls.angle||0)%(2*Math.PI):0;
    if(r.analysis==='harmonic'){dynamicsCycleControls.angle=dynamicsAnimationPhase;renderDynamicsResults();}
    const tick=now=>{
      if(token!==dynamicsPlaybackToken)return;
      if(currentPageKey()!=='dynamics-results'){stopDynamicsPlayback();return;}
      const dt=Math.min(0.1,Math.max(0,(now-last)/1000));last=now;
      dynamicsAnimationPhase+=dt*2*Math.PI/1.6*speed();
      if(dynamicsAnimationPhase>=2*Math.PI&&!$dyn('dynLoop').checked){
        if(r.analysis==='harmonic')dynamicsCycleControls.angle=2*Math.PI;
        stopDynamicsPlayback();renderDynamicsResults();return;
      }
      dynamicsAnimationPhase%=2*Math.PI;
      if(r.analysis==='harmonic')dynamicsCycleControls.angle=dynamicsAnimationPhase;
      renderDynamicsResults(true);
      dynamicsPlayback={kind:'raf',id:requestAnimationFrame(tick)};
    };
    dynamicsPlayback={kind:'raf',id:requestAnimationFrame(tick)};syncDynamicsFrameControls();return;
  }
  const slider=$dyn('dynFrame');
  let next=slider.value===slider.max?0:Number(slider.value);
  const step=async()=>{
    if(token!==dynamicsPlaybackToken)return;
    try{await showDynamicsFrame(next);}catch(error){if(token===dynamicsPlaybackToken){$dyn('dynResultStatus').textContent=error.message;stopDynamicsPlayback();}return;}
    if(token!==dynamicsPlaybackToken||dynamicsPlayback===null)return;
    if(currentPageKey()!=='dynamics-results'){stopDynamicsPlayback();return;}
    if(next===Number(slider.max)&&!$dyn('dynLoop').checked){stopDynamicsPlayback();return;}
    const index=next;next=(next+1)%(Number(slider.max)+1);
    dynamicsPlayback={kind:'timer',id:setTimeout(step,DynamicsUI.frameDelay(r,index,next,160,speed()))};
  };
  dynamicsPlayback={kind:'timer',id:setTimeout(step,0)};syncDynamicsFrameControls();
}
async function exportDynamicsResult(){
  const r=dynamicsResult;if(!r)return;
  const handle=await chooseExportFile(uiText('TENSORA-动力学结果.json'),'application/json','.json');
  if(!handle)return;
  await writeExportFile(handle,async writer=>{
    await writer.write(`{"summary":${JSON.stringify(r)},"frames":[`);
    for(let i=0;i<r.frames.length;i++){
      const data=await DynamicsUI.loadFrame(r,i,null);
      const fields=Object.fromEntries(Object.entries(data.fields).map(([k,v])=>[k,Array.from(v,x=>Number.isFinite(x)?x:null)]));
      await writer.write((i?',':'')+JSON.stringify({value:r.frames[i].value,label:DynamicsUI.frameLabel(r,i),fields}));
    }
    await writer.write(']}');
  });
  $dyn('dynResultStatus').textContent='动力学结果已导出。';
}
async function exportDynamicsCurve(){
  const r=dynamicsResult;if(!r)return;
  const curve=DynamicsUI.curves(r).find(c=>c.key===$dyn('dynCurve').value);
  const series=curve?(curve.multi||[curve]).map(s=>({...s,unit:curve.unit})):[];
  if(dynamicsProbe?.series){
    const key=$dyn('dynField').value,node=r.geometry.nodeNo?.[dynamicsProbe.node]??dynamicsProbe.node+1;
    series.push({label:`节点 ${node} ${DynamicsUI.fieldLabel(r,key)}`,unit:DynamicsUI.UNITS[key],
      x:r.analysis==='modal'?r.frames.map(f=>f.mode):dynamicsProbe.series.axis,y:dynamicsProbe.series.values[key].map(v=>v[0])});
  }
  if(!series.length)throw Error('没有可导出的曲线。');
  const lines=[];
  for(const s of series){lines.push(`# ${uiText(s.label)}`,`${uiText(DynamicsUI.axisLabel(r))},${uiText(s.label)}${s.unit?' ('+s.unit+')':''}`);s.x.forEach((x,i)=>lines.push(`${x},${s.y[i]}`));lines.push('');}
  const handle=await chooseExportFile(uiText('TENSORA-动力学曲线.csv'),'text/csv','.csv');
  if(!handle)return;
  await writeExportFile(handle,writer=>writer.write('﻿'+lines.join('\n')));
}
function zoomDynamicsView(factor,point){
  const old=dynamicsCamera.zoom;dynamicsCamera.zoom=Math.min(200,Math.max(.05,old*factor));
  if(point){const box=$dyn('dynCanvas').getBoundingClientRect(),f=dynamicsCamera.zoom/old;
    dynamicsCamera.panX=(dynamicsCamera.panX-(point.x-box.width/2))*f+(point.x-box.width/2);
    dynamicsCamera.panY=(dynamicsCamera.panY-(point.y-box.height/2))*f+(point.y-box.height/2);}
  renderDynamicsResults();
}
function initializeDynamicsResults(){
  dynamicsCycleControls=DynamicsCycle.createControls('dyn',stopDynamicsPlayback,renderDynamicsResults);
  const guard=fn=>async(...args)=>{try{await fn(...args);}catch(error){$dyn('dynResultStatus').textContent=error.message;}};
  $dyn('dynFrame').addEventListener('input',guard(()=>{stopDynamicsPlayback();return showDynamicsFrame(Number($dyn('dynFrame').value));}));
  for(const [id,step] of [['dynPrevious',-1],['dynNext',1]])$dyn(id).addEventListener('click',guard(()=>{stopDynamicsPlayback();const s=$dyn('dynFrame');s.stepUp(step);return showDynamicsFrame(Number(s.value));}));
  $dyn('dynPlay').addEventListener('click',playDynamics);
  $dyn('dynField').addEventListener('change',()=>{renderDynamicsResults();renderDynamicsProbe();});
  for(const id of ['dynShowMesh','dynShowUndeformed','dynFixedColor'])$dyn(id).addEventListener('change',renderDynamicsResults);
  $dyn('dynScale').addEventListener('change',()=>{dynamicsCamera.bounds=null;renderDynamicsResults();});
  $dyn('dynAutoScale').addEventListener('click',()=>{$dyn('dynScale').value=String(autoDynamicsScale());dynamicsCamera.bounds=null;renderDynamicsResults();});
  $dyn('dynCurve').addEventListener('change',renderDynamicsCurve);
  $dyn('dynExport').addEventListener('click',guard(exportDynamicsResult));
  $dyn('dynExportCurve').addEventListener('click',guard(exportDynamicsCurve));
  $dyn('dynProbeClear').addEventListener('click',()=>{dynamicsProbe=null;$dyn('dynProbeCanvas').hidden=true;$dyn('dynProbeClear').disabled=true;
    $dyn('dynProbeInfo').textContent='单击云图中的位置选择最近节点，显示该节点所选结果场随时间、频率或模态的变化。';renderDynamicsResults();});
  const canvas=$dyn('dynCanvas'),point=e=>{const b=canvas.getBoundingClientRect();return {x:e.clientX-b.left,y:e.clientY-b.top};};
  canvas.addEventListener('wheel',e=>{if(!dynamicsResult)return;e.preventDefault();zoomDynamicsView(Math.exp(-e.deltaY*.0012),point(e));},{passive:false});
  canvas.addEventListener('pointerdown',e=>{if(!dynamicsResult||![0,1].includes(e.button))return;dynamicsDrag={id:e.pointerId,...point(e),moved:0};canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{if(dynamicsDrag?.id!==e.pointerId)return;const p=point(e);dynamicsCamera.panX+=p.x-dynamicsDrag.x;dynamicsCamera.panY+=p.y-dynamicsDrag.y;
    dynamicsDrag.moved+=Math.abs(p.x-dynamicsDrag.x)+Math.abs(p.y-dynamicsDrag.y);dynamicsDrag.x=p.x;dynamicsDrag.y=p.y;canvas.classList.add('dragging');renderDynamicsResults();});
  canvas.addEventListener('pointerup',e=>{const drag=dynamicsDrag;dynamicsDrag=null;canvas.classList.remove('dragging');if(drag&&drag.moved<4)pickDynamicsProbe(e);});
  canvas.addEventListener('pointercancel',()=>{dynamicsDrag=null;canvas.classList.remove('dragging');});
  canvas.addEventListener('dblclick',()=>{dynamicsCamera={zoom:1,panX:0,panY:0,bounds:null};renderDynamicsResults();});
  $dyn('dynFit').addEventListener('click',()=>{dynamicsCamera={zoom:1,panX:0,panY:0,bounds:null};renderDynamicsResults();});
  $dyn('dynZoomIn').addEventListener('click',()=>zoomDynamicsView(1.25));
  $dyn('dynZoomOut').addEventListener('click',()=>zoomDynamicsView(.8));
  window.addEventListener('resize',()=>{if(currentPageKey()==='dynamics-results'){renderDynamicsResults();renderDynamicsCurve();renderDynamicsProbe();}});
  window.addEventListener('tensora-dynamics-disabled',stopDynamicsPlayback);
  syncDynamicsFrameControls();
}
