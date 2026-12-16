// Helpers shared by the 2D thermo-mechanical pages and the 3D thermo stages:
// field labels, units, NDJSON stream reader, frame/probe loaders, curves and run summary.
(function(root){
  'use strict';
  const FIELD_LABELS={
    temp:'温度 T',dtemp:'温升 ΔT',qmag:'热流密度幅值 |q|',qx:'热流密度 X 分量 qx',qy:'热流密度 Y 分量 qy',qz:'热流密度 Z 分量 qz',
    umag:'位移量 |u|',ux:'X 位移 Ux',uy:'Y 位移 Uy',uz:'Z 位移 Uz',
    vm:'von Mises 热应力',sxx:'正应力 σxx',syy:'正应力 σyy',szz:'正应力 σzz',sxy:'剪应力 τxy',syz:'剪应力 τyz',sxz:'剪应力 τxz',
    eth:'热应变 εth',emeq:'等效机械应变 εme',peeq:'等效塑性应变 PEEQ'
  };
  const UNITS={
    temp:'°C',dtemp:'°C',qmag:'W/m²',qx:'W/m²',qy:'W/m²',qz:'W/m²',
    umag:'m',ux:'m',uy:'m',uz:'m',
    vm:'Pa',sxx:'Pa',syy:'Pa',szz:'Pa',sxy:'Pa',syz:'Pa',sxz:'Pa',
    eth:'1',emeq:'1',peeq:'1'
  };
  const ANALYSIS_NAMES={steady:'稳态热力耦合',transient:'瞬态热力耦合',thermal:'纯传热分析'};
  const KIND_LABELS={adiabatic:'绝热边界',temperature:'固定温度',gaussianTemp:'局部高斯温度场',convection:'对流换热',heatFlux:'表面热流',radiation:'表面辐射'};
  const KIND_COLORS={adiabatic:'#7a8f99',temperature:'#c2410c',gaussianTemp:'#dc2626',convection:'#007c89',heatFlux:'#b45309',radiation:'#7c3aed'};
  const PHASES={
    preparing:'准备模型',solving:'求解器计算中',processing:'读取结果',
    complete:'计算完成',partial:'计算提前停止，已保留部分结果',failed:'计算失败',cancelled:'计算已取消。'
  };
  const LOAD_SHAPES={step:'阶跃（恒定）',ramp:'线性斜坡后保持',sine:'正弦变化',pulse:'梯形脉冲',table:'表格（时间, 系数）'};
  const fmt=(v,digits=4)=>Number.isFinite(v)?(Math.abs(v)>=1e-3&&Math.abs(v)<1e5||v===0?String(Number(v.toPrecision(digits))):v.toExponential(digits-1)):'—';

  function visibleFields(run){
    if(!run)return [];
    return run.dimension===3?run.fields:run.fields.filter(k=>!['qz','uz','syz','sxz'].includes(k));
  }
  function fieldLabel(key){return FIELD_LABELS[key]||key;}

  const ranges=new WeakMap();
  function fieldRange(run,index,key,fixed){
    if(!fixed||run.frames.length<=1)return run.frames[index]?.stats[key]||[0,0];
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
  function frameLabel(summary,index){
    const f=summary?.frames?.[index];if(!f)return '';
    if(!summary.transient){
      if(summary.frames.length<=1)return '稳态结果';
      if(f.stage==='thermal')return '热平衡阶段';
      return `载荷系数 ${fmt(f.value,3)}`;
    }
    return `t = ${fmt(f.value,4)} s`;
  }
  function axisLabel(summary){return summary?.transient?'时间 (s)':(summary?.frames?.length>1?'载荷系数':'稳态步');}
  function frameTitle(summary){return summary?.transient?'时间帧':(summary?.frames?.length>1?'载荷步':'稳态步');}
  function rangeTitle(summary){return summary?.transient?'全过程统一色标':'多步统一色标';}
  function curveHeading(summary){return summary?.transient?'瞬态演化曲线':(summary?.frames?.length>1?'加载响应曲线':'响应曲线');}
  function frameDelay(run,index,next,base,speed){
    const frames=run?.frames||[];
    if(frames.length<2)return Math.max(16,base/(speed||1));
    const span=frames.at(-1).value-frames[0].value;
    const dt=next>index?frames[next].value-frames[index].value:0;
    const relative=dt>0&&span>0?dt*(frames.length-1)/span:1;
    return Math.max(16,Math.min(1200,relative*base/(speed||1)));
  }
  function stepRows(summary){
    if(!summary?.frames?.length)return [];
    return summary.frames.map((f,index)=>{
      const s=f.stats||{};
      const rMag=Array.isArray(f.reactionLoaded)&&f.reactionLoaded.some(v=>Math.abs(v)>1e-9)?Math.hypot(...f.reactionLoaded):NaN;
      return {
        index,label:frameLabel(summary,index),value:f.value,stage:f.stage||null,
        tmin:s.temp?.[0]??NaN,tmax:s.temp?.[1]??NaN,
        qmax:s.qmag?.[1]??NaN,umax:s.umag?.[1]??NaN,
        vmmax:s.vm?.[1]??NaN,peeqmax:s.peeq?.[1]??NaN,rmag:rMag
      };
    });
  }
  function nearestFrameForClick(canvas,event,summary){
    const plot=canvas?._chartPlot;
    if(!plot||!summary?.frames?.length||summary.frames.length<2)return -1;
    const box=canvas.getBoundingClientRect();
    const x=event.clientX-box.left,y=event.clientY-box.top;
    if(x<plot.l||x>plot.r||y<plot.t||y>plot.b||!(plot.r>plot.l))return -1;
    const target=plot.x0+(x-plot.l)/(plot.r-plot.l)*(plot.x1-plot.x0);
    let best=0,dist=Infinity;
    summary.frames.forEach((f,i)=>{const d=Math.abs(f.value-target);if(d<dist){dist=d;best=i;}});
    return best;
  }

  async function readStream(response,onProgress){
    if(!response.ok&&!response.headers.get('content-type')?.includes('ndjson')){
      const body=await response.json().catch(()=>({}));
      throw Error(body.error||'热力耦合计算失败');
    }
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

  function progressValue(message,settingsOrTransient){
    const multi=typeof settingsOrTransient==='object'&&settingsOrTransient
      ?(Boolean(root.ThermoSettings?.isTransient?.(settingsOrTransient))||Number(settingsOrTransient.steadyFrames)>1||settingsOrTransient.steadySequence==='thermal-first')
      :Boolean(settingsOrTransient);
    const weight={preparing:0,solving:.04,processing:.82,partial:1,complete:1};
    const span={solving:multi?.78:.1,processing:.18};
    return Math.min(1,(weight[message.phase]??0)+(span[message.phase]||0)*(message.fraction||0));
  }
  function progressText(message,settings){
    const parts=[PHASES[message.phase]||message.phase];
    const isTr=Boolean(root.ThermoSettings?.isTransient?.(settings||{}));
    if(message.time!=null){
      if(isTr&&settings?.endTime)parts.push(`t = ${fmt(message.time,4)} s / ${settings.endTime} s`);
      else if(!isTr&&(Number(settings?.steadyFrames)>1||settings?.steadySequence==='thermal-first')){
        const total=settings?.steadySequence==='thermal-first'?2:1;
        parts.push(`进度 ${fmt(message.time,3)} / ${total}`);
      }
    }
    parts.push(`已用 ${((message.elapsedMs||0)/1000).toFixed(1)} s`);
    return parts.join(' · ');
  }

  async function loadFrame(summary,index,cache){
    const key=`${summary.runId}:${index}`;
    if(cache){
      const components=summary.fields.length+(summary.dimension===3?3:0);
      return cache.load(key,4*components*summary.nodeCount,()=>loadFrame(summary,index,null));
    }
    const response=await fetch(`./api/thermo-runs/${summary.runId}/frames/${index}`,{cache:'no-store'});
    if(!response.ok)throw Error('热力耦合结果帧已清理，请重新计算。');
    const all=new Float32Array(await response.arrayBuffer()),n=summary.nodeCount;
    if(all.length!==summary.fields.length*n)throw Error('热力耦合结果帧数据不完整。');
    const fields={};
    summary.fields.forEach((name,k)=>{fields[name]=all.subarray(k*n,(k+1)*n);});
    return {index,fields};
  }
  async function loadProbe(summary,nodes){
    const response=await fetch(`./api/thermo-runs/${summary.runId}/probe?nodes=${nodes.join(',')}`,{cache:'no-store'});
    const body=await response.json();
    if(!response.ok||!body.ok)throw Error(body.error||'测点数据读取失败。');
    return body;
  }

  const curveCache=new WeakMap();
  function curves(summary){
    if(!summary)return [];
    if(curveCache.has(summary))return curveCache.get(summary);
    const out=[];
    if(summary.frames.length>1){
      const isTr=Boolean(summary.transient);
      const xSuffix=isTr?'时间':'载荷系数';
      const x=summary.frames.map(f=>f.value);
      // Reaction force curve for displacement-controlled / steady incremental runs.
      const hasLoadedReaction=summary.frames.some(f=>Array.isArray(f.reactionLoaded)&&f.reactionLoaded.some(v=>Math.abs(v)>1e-9));
      if(hasLoadedReaction){
        const rMag=summary.frames.map(f=>Array.isArray(f.reactionLoaded)?Math.hypot(...f.reactionLoaded):0);
        const rx=summary.frames.map(f=>Array.isArray(f.reactionLoaded)?f.reactionLoaded[0]:0);
        const ry=summary.frames.map(f=>Array.isArray(f.reactionLoaded)?f.reactionLoaded[1]:0);
        const multi=[{label:'合反力 |R|',x,y:rMag,color:'#c2410c'}];
        if(rx.some(v=>Math.abs(v)>1e-9))multi.push({label:'X 反力 Rx',x,y:rx,color:'#1f4e79'});
        if(ry.some(v=>Math.abs(v)>1e-9))multi.push({label:'Y 反力 Ry',x,y:ry,color:'#0f766e'});
        if(summary.dimension===3){
          const rz=summary.frames.map(f=>Array.isArray(f.reactionLoaded)?f.reactionLoaded[2]:0);
          if(rz.some(v=>Math.abs(v)>1e-9))multi.push({label:'Z 反力 Rz',x,y:rz,color:'#7c3aed'});
        }
        out.push({key:'reaction',label:`加载端支反力–${xSuffix}`,unit:'N',multi});
      }
      out.push({
        key:'temp',label:`最高 / 最低温度–${xSuffix}`,unit:'°C',
        multi:[
          {label:'最高温度 Tmax',x,y:summary.frames.map(f=>f.stats.temp?.[1]??NaN),color:'#c2410c'},
          {label:'最低温度 Tmin',x,y:summary.frames.map(f=>f.stats.temp?.[0]??NaN),color:'#2f6fb3'}
        ]
      });
      if(summary.fields.includes('qmag')){
        out.push({key:'qmax',label:`最大热流密度 |q|–${xSuffix}`,unit:'W/m²',x,y:summary.frames.map(f=>f.stats.qmag?.[1]??NaN)});
      }
      if(summary.fields.includes('umag')){
        out.push({key:'umax',label:`最大位移 |u|–${xSuffix}`,unit:'m',x,y:summary.frames.map(f=>f.stats.umag?.[1]??NaN)});
      }
      if(summary.fields.includes('vm')){
        out.push({key:'vmmax',label:`最大 von Mises 热应力–${xSuffix}`,unit:'Pa',x,y:summary.frames.map(f=>f.stats.vm?.[1]??NaN)});
      }
      if(summary.fields.includes('peeq')){
        out.push({key:'peeqmax',label:`最大等效塑性应变 PEEQ–${xSuffix}`,unit:'1',x,y:summary.frames.map(f=>f.stats.peeq?.[1]??NaN)});
      }
      if(isTr&&summary.meta?.loadSamples?.length){
        out.push({key:'load',label:'热载荷系数–时间',unit:'1',x:summary.meta.loadSamples.map(p=>p[0]),y:summary.meta.loadSamples.map(p=>p[1])});
      }
    }
    curveCache.set(summary,out);
    return out;
  }

  async function exportCurveCsv(summary,curveKey,probeFieldKey,probe){
    if(!summary)throw Error('没有可导出的曲线。');
    const curve=curves(summary).find(c=>c.key===curveKey)||curves(summary)[0];
    const series=curve?(curve.multi||[curve]).map(s=>({...s,unit:curve.unit})):[];
    if(probe?.series&&probeFieldKey&&probe.series.values?.[probeFieldKey]){
      const node=summary.geometry?.nodeNo?.[probe.node]??probe.node+1;
      series.push({
        label:`节点 ${node} ${fieldLabel(probeFieldKey)}`,unit:UNITS[probeFieldKey]||'',
        x:probe.series.axis,y:probe.series.values[probeFieldKey].map(v=>v[0])
      });
    }
    if(!series.length)throw Error('没有可导出的曲线。');
    const t=typeof root.uiText==='function'?root.uiText:(s=>s);
    const lines=[];
    for(const s of series){
      lines.push(`# ${t(s.label)}`,`${t(axisLabel(summary))},${t(s.label)}${s.unit?' ('+s.unit+')':''}`);
      s.x.forEach((x,i)=>lines.push(`${x},${s.y[i]}`));
      lines.push('');
    }
    const defaultName=summary.dimension===3?t('TENSORA-三维热力耦合曲线.csv'):t('TENSORA-热力耦合曲线.csv');
    const handle=await root.chooseExportFile(defaultName,'text/csv','.csv');
    if(!handle)return false;
    await root.writeExportFile(handle,writer=>writer.write('\ufeff'+lines.join('\n')));
    return true;
  }

  async function exportInput(summary){
    if(!summary?.runId)throw Error('没有可导出的求解器输入文件。');
    const response=await fetch(`./api/thermo-runs/${summary.runId}/input`,{cache:'no-store'});
    if(!response.ok){
      const body=await response.json().catch(()=>({}));
      throw Error(body.error||'求解器输入文件已清理或不存在。');
    }
    const content=await response.text();
    const disp=response.headers.get('content-disposition')||'';
    const match=disp.match(/filename="([^"]+)"/i);
    const filename=match?match[1]:(summary.solverId==='mfem'?'thermo.dat':'job.inp');
    const ext=filename.endsWith('.dat')?'.dat':'.inp';
    const handle=await root.chooseExportFile(`TENSORA-${summary.runId}-${filename}`,'text/plain',ext);
    if(!handle)return false;
    await root.writeExportFile(handle,writer=>writer.write(content));
    return filename;
  }

  function runInfo(summary){
    if(!summary)return '';
    const s=summary.settings,m=summary.meta||{};
    const modeLabel=summary.analysis==='thermal'?(summary.transient?'瞬态传热':'稳态传热'):ANALYSIS_NAMES[summary.analysis];
    const couplingLabel=m.coupling==='coupled'?'全耦合':m.coupling==='uncoupled'?'顺序弱耦合':m.coupling==='sequential'?'顺序线弹性耦合':'纯传热';
    const lines=[
      `${modeLabel}（${couplingLabel}） · ${summary.solver} · ${summary.frames.length} 帧 · CPU 线程 ${summary.cpuThreads??'—'}`,
      `模型：${(m.nodes??summary.nodeCount).toLocaleString()} 节点 · ${(m.elements??0).toLocaleString()} 单元 · 体积 ${fmt(m.volume,4)} m${summary.dimension===2?'²/m':'³'}`,
      `求解单元：${m.elementType||'—'}${m.quadratic?'（二次单元）':''}${summary.dimension===2?` · ${m.plane==='strain'?'平面应变':'平面应力'}${m.sectionThickness?`，单层楔形 t = ${fmt(m.sectionThickness,3)} m`:''}`:''}`,
      `参考温度 ${s.referenceTemp} °C · 初始温度 ${s.initialTemp} °C${s.volumetricHeat?` · 全局体热源 ${fmt(s.volumetricHeat,4)} W/m³`:''}`
    ];
    if(summary.transient){
      lines.push(`时长 ${s.endTime} s · 步长 Δt = ${fmt(m.timeStep??s.timeStep,4)} s${s.directStepping?'（固定步长）':'（自适应步长）'} · 热载荷：${LOAD_SHAPES[s.load?.shape]||''}`);
    }
    const bcParts=[];
    if(m.fixedTempNodes)bcParts.push(`固定温度节点 ${m.fixedTempNodes}`);
    if(m.filmFaces)bcParts.push(`对流面 ${m.filmFaces}`);
    if(m.fluxFaces)bcParts.push(`热流面 ${m.fluxFaces}`);
    if(m.radiationFaces)bcParts.push(`辐射面 ${m.radiationFaces}`);
    if(m.bodyHeatElements)bcParts.push(`内热源单元 ${m.bodyHeatElements}`);
    if(bcParts.length)lines.push(`热边界与热源：${bcParts.join(' · ')}`);
    if(m.finiteStrain)lines.push('已启用几何非线性（大变形 NLGEOM）');
    for(const mat of m.materials||[]){
      const extra=mat.model==='plastic'?`，J2 塑性 σy = ${fmt(mat.yieldStress/1e6,4)} MPa${mat.inelasticHeatFraction>0?`，塑性生热 β = ${mat.inelasticHeatFraction}`:''}`:'，线弹性';
      lines.push(`材料 ${mat.name}：k = ${fmt(mat.k,4)} W/(m·K)，cp = ${fmt(mat.cp,4)} J/(kg·K)，α = ${fmt(mat.alpha*1e6,4)}×10⁻⁶/K${summary.analysis!=='thermal'?extra:''}`);
    }
    const last=summary.frames.at(-1)?.stats;
    if(last?.temp)lines.push(`终态温度 ${fmt(last.temp[0],5)} 至 ${fmt(last.temp[1],5)} °C${last.vm?` · 最大 von Mises ${fmt(last.vm[1],4)} Pa`:''}${last.umag?` · 最大位移 ${fmt(last.umag[1],4)} m`:''}`);
    if(summary.termination)lines.push(summary.termination.message);
    lines.push(`计算用时 ${(summary.elapsedMs/1000).toFixed(1)} s · 任务 ${summary.runId}`);
    return lines.filter(Boolean).join('\n');
  }

  root.ThermoUI={
    FIELD_LABELS,UNITS,ANALYSIS_NAMES,KIND_LABELS,KIND_COLORS,PHASES,LOAD_SHAPES,
    fmt,visibleFields,fieldLabel,fieldRange,frameLabel,axisLabel,frameTitle,rangeTitle,curveHeading,
    frameDelay,stepRows,nearestFrameForClick,exportCurveCsv,readStream,
    progressValue,progressText,loadFrame,loadProbe,curves,exportInput,runInfo
  };
})(typeof window!=='undefined'?window:globalThis);
