// Helpers shared by the 2D dynamics pages and the 3D dynamics stages: field labels,
// result frame streaming, progress text, mode tables and a small line chart.
(function(root){
  'use strict';
  const FIELD_LABELS={umag:'位移量 |u|',ux:'X 位移 Ux',uy:'Y 位移 Uy',uz:'Z 位移 Uz',vmag:'速度量 |v|',vx:'X 速度 Vx',vy:'Y 速度 Vy',vz:'Z 速度 Vz',
    vm:'von Mises 应力',sxx:'正应力 σxx',syy:'正应力 σyy',szz:'正应力 σzz',sxy:'剪应力 τxy',syz:'剪应力 τyz',sxz:'剪应力 τxz',
    pressure:'压力 p（压为正）',peeq:'等效塑性应变 PEEQ',damage:'本构损伤 D',phx:'X 位移相位',phy:'Y 位移相位',phz:'Z 位移相位'};
  const HARMONIC_LABELS={umag:'位移幅值 |u|',ux:'X 位移幅值',uy:'Y 位移幅值',uz:'Z 位移幅值',vm:'von Mises 应力幅值（周期内峰值）',
    sxx:'σxx 幅值',syy:'σyy 幅值',szz:'σzz 幅值',sxy:'τxy 幅值',syz:'τyz 幅值',sxz:'τxz 幅值'};
  const MODAL_LABELS={umag:'振型位移 |φ|（质量归一化）',ux:'振型 X 分量',uy:'振型 Y 分量',uz:'振型 Z 分量',vm:'振型 von Mises 应力（相对值）'};
  const UNITS={umag:'m',ux:'m',uy:'m',uz:'m',vmag:'m/s',vx:'m/s',vy:'m/s',vz:'m/s',vm:'Pa',sxx:'Pa',syy:'Pa',szz:'Pa',sxy:'Pa',syz:'Pa',sxz:'Pa',
    pressure:'Pa',peeq:'1',damage:'1',phx:'°',phy:'°',phz:'°'};
  for(const [key,label] of Object.entries(HARMONIC_LABELS))if(/^s[xyz]{2}$/.test(key)){
    FIELD_LABELS['ph'+key]=label.replace('幅值','相位');UNITS['ph'+key]='°';
    MODAL_LABELS[key]=label.replace('幅值','振型相对应力');
  }
  function visibleFields(run){
    if(!run)return [];
    return run.dimension===3?run.fields:run.fields.filter(k=>!['uz','vz','phz','syz','sxz','phsyz','phsxz'].includes(k));
  }
  function instantLabel(key){return (FIELD_LABELS[key]||key)+'（瞬时值）';}
  const ANALYSIS_NAMES={modal:'模态分析',harmonic:'谐响应',transient:'瞬态动力学',explicit:'显式碰撞冲击'};
  const PHASES={preparing:'准备模型',solving:'CalculiX 求解',starter:'OpenCourant Starter 检查模型',engine:'OpenCourant Engine 显式求解',
    processing:'读取结果',complete:'计算完成',partial:'计算提前停止，已保留部分结果',failed:'计算失败',cancelled:'计算已取消。'};
  const LOAD_SHAPES={step:'阶跃（突加恒载）',ramp:'线性斜坡后保持',sine:'正弦简谐',halfsine:'半正弦脉冲',pulse:'梯形脉冲',table:'表格（时间, 系数）'};
  const fmt=(v,digits=4)=>Number.isFinite(v)?(Math.abs(v)>=1e-3&&Math.abs(v)<1e5||v===0?String(Number(v.toPrecision(digits))):v.toExponential(digits-1)):'—';

  function fieldLabel(summary,key){
    if(summary?.analysis==='harmonic'&&HARMONIC_LABELS[key])return HARMONIC_LABELS[key];
    if(summary?.analysis==='modal'&&MODAL_LABELS[key])return MODAL_LABELS[key];
    return FIELD_LABELS[key]||key;
  }
  const ranges=new WeakMap();
  function fieldRange(run,index,key,fixed){
    if(!fixed||run.analysis==='modal')return run.frames[index]?.stats[key]||[0,0];
    let map=ranges.get(run);if(!map){map=new Map();ranges.set(run,map);}
    if(!map.has(key)){
      let lo=Infinity,hi=-Infinity;
      for(const frame of run.frames){
        const r=frame.stats[key];if(r){lo=Math.min(lo,r[0]);hi=Math.max(hi,r[1]);}
      }
      map.set(key,Number.isFinite(lo)?[lo,hi]:[0,0]);
    }
    return map.get(key);
  }
  function frameDelay(run,index,next,base,speed){
    const frames=run.frames,span=frames.at(-1).value-frames[0].value;
    const dt=next>index?frames[next].value-frames[index].value:0;
    const relative=dt>0&&span>0?dt*(frames.length-1)/span:1;
    return Math.max(16,relative*base/speed);
  }
  function harmonicDisplacement(amplitude,phaseDegrees,cycleAngle){
    return amplitude*Math.sin(cycleAngle+phaseDegrees*Math.PI/180);
  }
  function initialFrame(run){
    if(!run.frames.length)return -1;
    if(run.completed===false)return run.frames.length-1;
    if(run.analysis==='modal')return Math.max(0,run.frames.findIndex(f=>!f.rigid));
    if(run.analysis==='harmonic')return run.frames.reduce((best,f,i)=>(f.stats.umag?.[1]||0)>(run.frames[best].stats.umag?.[1]||0)?i:best,0);
    return run.frames.length-1;
  }
  function frameLabel(summary,index){
    const f=summary?.frames?.[index];if(!f)return '';
    if(summary.analysis==='modal'){
      const mode=summary.modes?.[f.mode-1];
      if(mode?.buckled)return `模态 ${f.mode} · 热屈曲失稳 (${fmt(f.value,4)} Hz)`;
      return mode?.rigid?`模态 ${f.mode} · 刚体模态`:`模态 ${f.mode} · ${fmt(f.value,5)} Hz`;
    }
    if(summary.analysis==='harmonic')return `f = ${fmt(f.value,5)} Hz`;
    if(summary.analysis==='explicit'&&f.rigidMotion)return `t = ${fmt(f.value,4)} s · 碰撞间刚体近似`;
    if(summary.analysis==='explicit'&&f.deletedCount>0)return `t = ${fmt(f.value,4)} s · 已删除 ${f.deletedCount} 个求解单元`;
    return `t = ${fmt(f.value,4)} s`;
  }
  function axisLabel(summary){return summary?.analysis==='harmonic'?'频率 (Hz)':summary?.analysis==='modal'?'模态阶数':'时间 (s)';}

  async function readStream(response,onProgress){
    if(!response.ok&&!response.headers.get('content-type')?.includes('ndjson')){const body=await response.json().catch(()=>({}));throw Error(body.error||'动力学计算失败');}
    const reader=response.body.getReader(),decoder=new TextDecoder();
    let buffer='',result=null;
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      buffer+=decoder.decode(value,{stream:true});
      const lines=buffer.split('\n');buffer=lines.pop();
      for(const line of lines){
        if(!line.trim())continue;
        const message=JSON.parse(line);
        if(message.type==='progress')onProgress?.(message);
        else if(message.type==='error')throw Error(message.error);
        else if(message.type==='result')result=message.result;
      }
    }
    if(!result)throw Error('计算进度连接中断，请重新计算。');
    return result;
  }
  // Overall progress fraction from a progress message.
  function progressValue(message,analysis){
    const explicit=analysis==='explicit';
    const weight=explicit?{preparing:0,starter:.02,engine:.1,processing:.85,partial:1,complete:1}:{preparing:0,solving:.03,processing:.8,partial:1,complete:1};
    const span=explicit?{engine:.75,processing:.15}:{solving:analysis==='transient'?.77:.05,processing:.2};
    return Math.min(1,(weight[message.phase]??0)+(span[message.phase]||0)*(message.fraction||0));
  }
  function progressText(message,settings){
    const parts=[PHASES[message.phase]||message.phase];
    if(message.time!=null){
      const end=settings?.analysis==='explicit'?settings.explicitEndTime:settings?.endTime;
      parts.push(`t = ${fmt(message.time,4)} s${end?` / ${end} s`:''}`);
    }
    if(message.dt)parts.push(`Δt = ${message.dt.toExponential(2)} s`);
    if(message.cycle)parts.push(`循环 ${message.cycle.toLocaleString()}`);
    parts.push(`已用 ${((message.elapsedMs||0)/1000).toFixed(1)} s`);
    return parts.join(' · ');
  }

  const deletionFrames=new WeakMap();
  function deletionState(summary,index){
    const count=summary.frames[index]?.deletedCount;
    if(!count)return null;
    let first=deletionFrames.get(summary);
    if(!first){
      first=new Int32Array(summary.meta.solverElementCount);
      summary.frames.forEach((frame,i)=>{for(const cell of frame.newlyDeleted||[])first[cell]=i+1;});
      deletionFrames.set(summary,first);
    }
    return {count,first,isDeleted:cell=>first[cell]>0&&first[cell]<=index+1};
  }
  async function loadFrame(summary,index,cache){
    const key=`${summary.runId}:${index}`;
    if(cache){
      const legacy=summary.analysis==='harmonic'&&!summary.fields.includes('phsxx');
      const components=summary.fields.length+(summary.dimension===3?3:0)+(legacy?(summary.dimension===3?6:10):0);
      return cache.load(key,4*components*summary.nodeCount,()=>loadFrame(summary,index,null));
    }
    const legacy=summary.analysis==='harmonic'&&!summary.fields.includes('phsxx');
    const response=await fetch(`./api/dynamics-runs/${summary.runId}/frames/${index}${legacy?'?cycle=1':''}`,{cache:'no-store'});
    if(!response.ok)throw Error('动力学结果帧已清理，请重新计算。');
    const all=new Float32Array(await response.arrayBuffer()),n=summary.nodeCount;
    const names=summary.fields.concat((response.headers.get('X-Dynamics-Cycle-Fields')||'').split(',').filter(Boolean));
    if(all.length!==names.length*n)throw Error('动力学结果帧数据不完整。');
    const fields={};
    names.forEach((name,k)=>{fields[name]=all.subarray(k*n,(k+1)*n);});
    return {index,fields,deletion:deletionState(summary,index)};
  }
  async function loadProbe(summary,nodes){
    const response=await fetch(`./api/dynamics-runs/${summary.runId}/probe?nodes=${nodes.join(',')}`,{cache:'no-store'});
    const body=await response.json();
    if(!response.ok||!body.ok)throw Error(body.error||'测点数据读取失败。');
    return body;
  }

  // Curves offered by a run: built-in histories plus per-frame maxima.
  const curveCache=new WeakMap();
  function curves(summary){
    if(!summary)return [];
    if(curveCache.has(summary))return curveCache.get(summary);
    const x=summary.frames.map(f=>f.value),out=[];
    if(x.length&&summary.analysis==='harmonic'){
      out.push({key:'frf',label:'最大位移幅值–频率（频响曲线）',unit:'m',x,y:summary.frames.map(f=>f.stats.umag?.[1]??NaN),log:true});
      if(summary.fields.includes('vm'))out.push({key:'frfStress',label:'最大 von Mises 应力幅值–频率',unit:'Pa',x,y:summary.frames.map(f=>f.stats.vm?.[1]??NaN),log:true});
    }
    if(x.length&&(summary.analysis==='transient'||summary.analysis==='explicit')){
      out.push({key:'umax',label:'最大位移 |u|–时间',unit:'m',x,y:summary.frames.map(f=>f.stats.umag?.[1]??NaN)});
      if(summary.fields.includes('vm'))out.push({key:'vmmax',label:'最大 von Mises 应力–时间',unit:'Pa',x,y:summary.frames.map(f=>f.stats.vm?.[1]??NaN)});
    }
    if(x.length&&(summary.analysis==='transient'||summary.analysis==='explicit')&&summary.meta?.loadSamples?.length)out.push({key:'load',label:'载荷系数–时间',unit:'1',x:summary.meta.loadSamples.map(p=>p[0]),y:summary.meta.loadSamples.map(p=>p[1])});
    if(summary.analysis==='explicit'){
      const energies=['kinetic','internal','plastic','contact','external','hourglass'].filter(k=>summary.history?.[k]);
      if(energies.length)out.push({key:'energy',label:'能量–时间',unit:'J',multi:energies.map(k=>({label:summary.history[k].label,x:summary.history[k].x,y:summary.history[k].y}))});
      for(const [key,h] of Object.entries(summary.history||{}))if(key.startsWith('wall'))out.push({key,label:`${h.label}–时间`,unit:h.unit,x:h.x,y:h.y});
    }
    if(summary.analysis==='modal'&&summary.modes?.some(m=>m.effectiveMass))out.push({key:'mass',label:'有效质量占比–模态',unit:'%',bars:true,
      multi:['X','Y','Z'].slice(0,summary.dimension===2?2:3).map((axis,d)=>{
        const total=summary.meta?.totalEffectiveMass?.[d]||summary.meta?.mass||1;
        return {label:`${axis} 向`,x:summary.modes.map(m=>m.mode),y:summary.modes.map(m=>(m.effectiveMass?.[d]||0)/total*100)};
      })});
    curveCache.set(summary,out);
    return out;
  }

  const PALETTE=['#007c89','#c2410c','#6d28d9','#1b7f3b','#b42318','#2f4858','#a16207'];
  // Line (or grouped bar) chart. series: [{label,x,y}], options {unit,xLabel,log,bars,marker}.
  // Enough digits to tell neighbouring ticks apart when the range is narrow (103.2 … 104.1).
  const digits=(a,b)=>Math.min(6,Math.max(3,Math.ceil(Math.log10(Math.max(Math.abs(a),Math.abs(b))/(b-a)))+2));
  function drawChart(canvas,series,{unit='',xLabel='',log=false,bars=false,marker=null}={}){
    const box=canvas.getBoundingClientRect();if(!box.width||!box.height)return;
    const dpr=window.devicePixelRatio||1,width=Math.round(box.width*dpr),height=Math.round(box.height*dpr);
    if(canvas.width!==width)canvas.width=width;
    if(canvas.height!==height)canvas.height=height;
    const g=canvas.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);
    g.textAlign='start';g.textBaseline='alphabetic';g.lineWidth=1;
    const w=box.width,h=box.height;g.fillStyle='#fff';g.fillRect(0,0,w,h);
    g.font='11px Segoe UI, Microsoft YaHei';
    // Legend entries wrap into rows above the plot.
    const legend=[];
    if(series.length>1){
      let x=66,y=10;
      for(const s of series){
        const width=22+g.measureText(root.femI18n?.t?.(s.label)??s.label).width+12;
        if(x+width>w-8&&x>66){x=66;y+=16;}
        legend.push({x,y});x+=width;
      }
    }
    const pad={l:66,r:14,t:legend.length?legend.at(-1).y+14:12,b:34};
    let useLog=Boolean(log);
    const bounds=asLog=>{
      let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,count=0;
      for(const s of series){
        const sx=s.x,sy=s.y,n=Math.min(sx.length,sy.length);
        for(let i=0;i<n;i++){
          const xv=sx[i],yv=sy[i];
          if(!Number.isFinite(xv)||!Number.isFinite(yv)||(asLog&&!(yv>0)))continue;
          const yy=asLog?Math.log10(yv):yv;
          if(xv<x0)x0=xv;if(xv>x1)x1=xv;if(yy<y0)y0=yy;if(yy>y1)y1=yy;count++;
        }
      }
      return {x0,x1,y0,y1,count};
    };
    let range=bounds(useLog);
    if(!range.count&&useLog){useLog=false;range=bounds(false);}
    g.font='11px Segoe UI, Microsoft YaHei';g.fillStyle='#7a8996';
    if(!range.count){g.textAlign='center';g.fillText('暂无曲线数据',w/2,h/2);return;}
    let {x0,x1,y0,y1}=range;
    if(bars){x0-=0.5;x1+=0.5;y0=Math.min(0,y0);}
    if(x1===x0){x0-=1;x1+=1;}
    if(y1===y0){const d=Math.abs(y0)||1;y0-=0.1*d;y1+=0.1*d;}
    const yr=y1-y0;y0-=0.05*yr;y1+=0.05*yr;
    const X=v=>pad.l+(v-x0)/(x1-x0)*(w-pad.l-pad.r),Y=v=>h-pad.b-(v-y0)/(y1-y0)*(h-pad.t-pad.b);
    g.strokeStyle='#e5edf2';g.lineWidth=1;g.textAlign='right';g.textBaseline='middle';
    for(let k=0;k<=4;k++){
      const v=y0+(y1-y0)*k/4,py=Y(v);
      g.beginPath();g.moveTo(pad.l,py);g.lineTo(w-pad.r,py);g.stroke();
      g.fillText(useLog?(10**v).toExponential(1):fmt(v,digits(y0,y1)),pad.l-6,py);
    }
    g.textAlign='center';g.textBaseline='top';
    if(bars){const count=Math.round(x1-x0),step=Math.ceil(count/12);for(let k=0;k<count;k+=step)g.fillText(String(Math.round(x0+.5+k)),X(x0+.5+k),h-pad.b+6);}
    else for(let k=0;k<=5;k++){const v=x0+(x1-x0)*k/5;g.fillText(fmt(v,digits(x0,x1)),X(v),h-pad.b+6);}
    g.fillText(xLabel,(pad.l+w-pad.r)/2,h-14);
    g.save();g.translate(12,(pad.t+h-pad.b)/2);g.rotate(-Math.PI/2);g.fillText(unit?`(${unit})`:'',0,0);g.restore();
    g.strokeStyle='#9fb3bf';g.beginPath();g.moveTo(pad.l,pad.t);g.lineTo(pad.l,h-pad.b);g.lineTo(w-pad.r,h-pad.b);g.stroke();
    series.forEach((s,k)=>{
      const color=s.color||PALETTE[k%PALETTE.length];g.strokeStyle=color;g.fillStyle=color;g.lineWidth=1.6;
      if(bars){
        const width=Math.max(2,(X(1)-X(0))*0.8/series.length);
        s.x.forEach((v,i)=>{const y=s.y[i];if(!Number.isFinite(y))return;const left=X(v)-width*series.length/2+k*width;g.fillRect(left,Y(Math.max(0,y)),width-1,Math.abs(Y(y)-Y(0)));});
      }else{
        g.beginPath();let started=false;
        const sx=s.x,sy=s.y,n=Math.min(sx.length,sy.length);
        for(let i=0;i<n;i++){const v=sx[i];let y=sy[i];if(!Number.isFinite(v)||!Number.isFinite(y)||(useLog&&!(y>0))){started=false;continue;}if(useLog)y=Math.log10(y);
          if(started)g.lineTo(X(v),Y(y));else{g.moveTo(X(v),Y(y));started=true;}}
        g.stroke();
      }
      if(legend[k]){g.textAlign='left';g.textBaseline='middle';const {x:lx,y:ly}=legend[k];g.fillRect(lx,ly-1,14,3);g.fillStyle='#476071';g.fillText(s.label,lx+18,ly);}
    });
    if(marker!=null&&Number.isFinite(marker)&&marker>=x0&&marker<=x1){g.strokeStyle='#d9480f';g.setLineDash([4,3]);g.beginPath();g.moveTo(X(marker),pad.t);g.lineTo(X(marker),h-pad.b);g.stroke();g.setLineDash([]);}
    canvas._chartPlot={l:pad.l,r:w-pad.r,t:pad.t,b:h-pad.b,x0,x1};
  }

  function modeRows(summary){
    if(!summary?.modes)return [];
    const dims=summary.dimension===2?2:3;
    const totals=[0,1,2].map(d=>summary.meta?.totalEffectiveMass?.[d]||summary.meta?.mass||0);
    const cumulative=[0,0,0];
    return summary.modes.map(m=>{
      const ratio=[0,1,2].map(d=>totals[d]>0&&m.effectiveMass?m.effectiveMass[d]/totals[d]*100:NaN);
      ratio.forEach((r,d)=>{if(Number.isFinite(r))cumulative[d]+=r;});
      return {
        mode:m.mode,rigid:m.rigid,buckled:Boolean(m.buckled),frequency:m.frequency,period:m.period,
        coldFrequency:m.coldFrequency,frequencyShiftHz:m.frequencyShiftHz,frequencyShiftPct:m.frequencyShiftPct,
        ratio:ratio.slice(0,dims),cumulative:cumulative.slice(0,dims).map((v,d)=>Number.isFinite(ratio[d])?v:NaN)
      };
    });
  }

  function runInfo(summary){
    if(!summary)return '';
    const s=summary.settings,m=summary.meta||{};
    const lines=[`${ANALYSIS_NAMES[summary.analysis]} · ${summary.solver} · ${summary.frames.length} 帧 · CPU 线程 ${summary.cpuThreads??'—'}`,
      `模型：${(m.nodes??summary.nodeCount).toLocaleString()} 节点 · ${(m.elements??0).toLocaleString()} 单元 · 质量 ${fmt(m.mass,4)} kg${summary.dimension===2?'/m':''}`];
    if(m.elementType)lines.push(`求解单元：${m.elementType}${m.quadratic?'（二次单元）':''}${summary.dimension===2?` · ${m.plane==='strain'?'平面应变':'平面应力'}，单层楔形单元 t = ${fmt(m.sectionThickness,3)} m`:''}`);
    if(summary.analysis==='modal'){
      const elastic=(summary.modes||[]).filter(x=>!x.rigid);
      lines.push(`弹性模态 ${elastic.length} 阶${m.rigidModes?` · 约束不足，另含刚体模态 ${(summary.modes||[]).length-elastic.length} 阶`:''}${elastic[0]?` · 基频 ${fmt(elastic[0].frequency,5)} Hz`:''}`);
    }
    const tp=summary.thermalPrestress||m.thermalPrestress;
    if(tp){
      const tRange=Number.isFinite(tp.tempMin)&&Number.isFinite(tp.tempMax)?`${tp.tempMin.toFixed(1)}–${tp.tempMax.toFixed(1)} °C`:'—';
      const vmText=Number.isFinite(tp.prestressVmMax)?` · 峰值热预应力 ${(tp.prestressVmMax/1e6).toPrecision(4)} MPa`:'';
      lines.push(`热-振预应力耦合：参考温度 Tref = ${tp.referenceTemp??20} °C · 结构温度 ${tRange}${vmText}${tp.buckled?' · ⚠ 检测到热屈曲失稳（负特征值）！':''}`);
      const firstShift=(summary.modes||[]).find(x=>!x.rigid&&Number.isFinite(x.frequencyShiftPct));
      if(firstShift)lines.push(`热频移对比（首阶弹性模态）：冷态 ${fmt(firstShift.coldFrequency,5)} Hz → 热态 ${fmt(firstShift.frequency,5)} Hz（${firstShift.frequencyShiftPct>=0?'+':''}${firstShift.frequencyShiftPct.toFixed(2)}%）`);
    }
    if(summary.analysis==='harmonic')lines.push(`扫频 ${s.freqMin}–${s.freqMax} Hz · 模态阻尼比 ζ = ${s.dampingRatio} · 叠加 ${(summary.modes||[]).length} 阶模态`);
    if(summary.analysis==='transient')lines.push(`${s.transientMethod==='direct'?'直接积分':`模态叠加（${(summary.modes||[]).length||s.transientModes} 阶）`} · 时长 ${s.endTime} s · Δt = ${fmt(m.timeStep??s.timeStep,6)} s（${m.steps} 步） · 载荷：${LOAD_SHAPES[s.load?.shape]||''} · 瑞利阻尼 α = ${s.rayleighAlpha}，β = ${s.rayleighBeta}`);
    if(summary.analysis==='explicit'){
      lines.push(`时长 ${s.explicitEndTime} s · 部件 ${m.parts} 个 · 接触对 ${m.contacts} · 刚性墙 ${(m.walls||[]).length} 个${m.cycles?` · ${m.cycles.toLocaleString()} 个循环`:''}`);
      lines.push(`时间步估计 ${fmt(m.timeStepEstimate,3)} s · 最小单元边长 ${fmt(m.minEdge,3)} m · 纵波速 ${fmt(m.waveSpeed,4)} m/s${m.slabThickness?` · 平面应变薄片厚 ${fmt(m.slabThickness,3)} m`:''}`);
      if(m.freeFlightTime>0)lines.push(`接触前自由运动解析推进至 ${fmt(m.freeFlightTime,6)} s，随后采用显式积分`);
      if(m.postImpactEligible===false)lines.push('当前模型或时间步设置需要全程保留碰撞后的变形计算');
      else if(m.rigidIntervals){
        const total=m.rigidIntervals.reduce((sum,[a,b])=>sum+b-a,0);
        lines.push(`碰撞间刚体近似：${m.rigidIntervals.length} 段，累计 ${fmt(total,6)} s`);
      }
      if(m.initialTimeStep>0)lines.push(`参考（起步）时间步 ${fmt(m.initialTimeStep,5)} s`);
      if(m.explicitTimeStep>0)lines.push(`积分时间步上限 ${fmt(m.explicitTimeStep,5)} s`);
      if(m.minStepLimit>0&&m.minStepAction==='delete')lines.push(`最小时间步 ${fmt(m.minStepLimit,3)} s：单元时间步低于此值时删除该单元`);
      if(m.minStepLimit>0&&m.minStepAction==='stop')lines.push(`最小时间步 ${fmt(m.minStepLimit,3)} s：单元时间步低于此值时终止计算`);
      if(m.sampledTimeStepRange)lines.push(`时程采样步长 ${fmt(m.sampledTimeStepRange[0],5)} 至 ${fmt(m.sampledTimeStepRange[1],5)} s`);
      if(m.deleteDistorted){
        const unit=summary.dimension===2?'面积':'体积';
        lines.push(`畸变删除阈值（${unit}比）${m.minVolumeRatio}`);
        if(m.maxVolumeRatio>0)lines.push(`畸变删除上限（${unit}比）${m.maxVolumeRatio}`);
        if(m.maxAspectRatio>0)lines.push(`畸变删除长宽比上限 ${m.maxAspectRatio}（网格初始最大 ${fmt(m.initialAspectRatio,3)}）`);
      }
      else if(m.deleteDistorted===false)lines.push('畸变删除已关闭');
      if(Number.isInteger(m.deletedCount))lines.push(`最后保留帧已删除 ${m.deletedCount} / ${m.solverElementCount} 个求解单元`);
      const reasons=window.ElementDeletion?.describeReasons(m.deletionReasons);
      if(reasons)lines.push(`删除原因（求解器记录）：${reasons}`);
      if(m.minTimeStep>0)lines.push(`质量缩放：最小时间步 ${fmt(m.minTimeStep,3)} s${Number.isFinite(m.addedMassPercent)?`，附加质量 ${fmt(m.addedMassPercent,4)}%`:''}`);
      if(m.addedMassPercent>5)lines.push('注意：附加质量超过 5%，惯性被明显放大，冲击响应失真；请减小最小时间步或加粗网格。');
      if(m.firstCycleStepAtFivePercent>0)lines.push(`首步附加质量为 5% 时的估算步长 ${fmt(m.firstCycleStepAtFivePercent,4)} s（后续会随变形和接触改变）`);
      for(const b of m.bodies||[])if(b.velocity.some(v=>v!==0))lines.push(`部件 ${b.part}：初速度 (${b.velocity.map(v=>fmt(v,4)).join(', ')}) m/s`);
      for(const mat of m.materials||[])lines.push(`材料 ${mat.name}：${mat.label}`);
      if(summary.history?.kinetic){
        const ke=summary.history.kinetic.y,ie=summary.history.internal?.y||[];
        lines.push(`动能 ${fmt(ke[0],4)} → ${fmt(ke.at(-1),4)} J · 内能 ${fmt(ie.at(-1),4)} J${summary.dimension===2?'（单位厚度）':''}`);
      }
    }
    if(summary.termination)lines.push(summary.termination.message);
    lines.push(`计算用时 ${(summary.elapsedMs/1000).toFixed(1)} s · 任务 ${summary.runId}`);
    return lines.filter(Boolean).join('\n');
  }

  // Parts of a mesh (connected pieces) with their node count and centroid.
  function parts(elements,nodes){
    const c=root.DynamicsSettings.components(elements,nodes.length);
    const list=Array.from({length:c.count},(_,k)=>({part:k+1,nodes:0,center:[0,0,0]}));
    nodes.forEach((p,i)=>{const k=c.nodePart[i];if(k<0)return;const e=list[k];e.nodes++;for(let d=0;d<3;d++)e.center[d]+=p[d]||0;});
    for(const e of list)e.center=e.center.map(v=>v/Math.max(1,e.nodes));
    return {list,nodePart:c.nodePart,elementPart:c.elementPart};
  }

  // Explicit stable step estimate of the solver mesh: safety factor × smallest solver
  // edge / largest P-wave speed. 2D uses the slab cells (each TRI3 -> 3 QUAD4 through
  // the edge midpoints and the centroid), 3D the TET4 edges. Materials: elasticModulus
  // in GPa, poissonRatio, density in kg/m³ (base material library units).
  function stableStep({dimension,nodes,elements,materials,scale=0.67,minEdge:knownEdge=0}){
    let minEdge=knownEdge>0?knownEdge:Infinity;
    const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],(a[2]||0)-(b[2]||0));
    if(!(knownEdge>0))for(const e of elements||[]){
      const p=e.map(i=>nodes[i]);if(p.some(x=>!x))continue;
      if(dimension===2&&p.length===3){
        const c=[(p[0][0]+p[1][0]+p[2][0])/3,(p[0][1]+p[1][1]+p[2][1])/3];
        for(let k=0;k<3;k++){const a=p[k],b=p[(k+1)%3],m=[(a[0]+b[0])/2,(a[1]+b[1])/2];minEdge=Math.min(minEdge,dist(a,m),dist(m,c));}
      }else for(let i=0;i<p.length;i++)for(let j=i+1;j<p.length;j++)minEdge=Math.min(minEdge,dist(p[i],p[j]));
    }
    let wave=0;
    for(const m of materials||[]){
      const E=Number(m.elasticModulus)*1e9,nu=Number(m.poissonRatio)||0,rho=Number(m.density);
      if(!(E>0&&rho>0&&nu>-1&&nu<0.5))continue;
      wave=Math.max(wave,Math.sqrt(E*(1-nu)/((1+nu)*(1-2*nu))/rho));
    }
    const step=Number.isFinite(minEdge)&&minEdge>0&&wave>0?scale*minEdge/wave:0;
    return {minEdge:Number.isFinite(minEdge)?minEdge:0,wave,step};
  }
  function stableStepText(estimate){
    if(!(estimate?.step>0))return '生成网格并为各区域分配材料（弹性模量、泊松比、密度）后显示估算的稳定时间步。';
    return `按网格估算的稳定时间步 ≈ ${fmt(estimate.step,3)} s（最小单元尺寸 ${fmt(estimate.minEdge,3)} m，纵波速 ${fmt(estimate.wave,4)} m/s）。最小时间步宜取其 1/10 至 1/100。`;
  }

  root.DynamicsUI={FIELD_LABELS,UNITS,ANALYSIS_NAMES,PHASES,LOAD_SHAPES,fmt,fieldLabel,frameLabel,axisLabel,readStream,progressValue,progressText,
    initialFrame,fieldRange,frameDelay,visibleFields,instantLabel,loadFrame,loadProbe,curves,drawChart,modeRows,runInfo,parts,harmonicDisplacement,stableStep,stableStepText,PALETTE};
})(typeof window!=='undefined'?window:globalThis);
