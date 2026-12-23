// Result panel of the study modules, shared by the 2D page and the 3D stage: key figures,
// notes, follow-up calculations, frame playback, curves and exports. The workspace that
// owns the panel supplies the drawing (options.draw) and, in 2D, the picture itself.
(function(root){
  'use strict';
  const UI=root.StudyUI,R=root.StudyRegistry,{L,h,fmt}=UI;

  // options: {dimension, size():model size, draw(), follow(chain,summary), viewer:node|null,
  //   extra():nodes shown after the curve, empty:[zh,en], frameShown()}
  function createResults(options){
    const wide=options.dimension===2,cache=new ResultFrameCache(),host=h(`div.study-results${wide?'':'.narrow'}`);
    let summary=null,frame=null,field='',scale=0,fixed=true,ticket=0,timer=null,token=0,curveKey='',nodes={};
    const view={mesh:false,outline:true,loop:true,speed:1};
    let message='';

    const many=()=>Boolean(summary)&&summary.frames.length>1;
    const range=()=>summary&&frame?UI.fieldRange(summary,frame.index,field,fixed):[0,0];
    const report=text=>{message=text;if(nodes.status)nodes.status.textContent=text;};
    const guard=fn=>async(...args)=>{try{await fn(...args);}catch(error){report(error.message);}};

    async function go(index){
      if(!summary)return;
      const mine=++ticket,run=summary,data=await UI.loadFrame(run,index,cache);
      if(mine!==ticket)return;
      frame=data;message='';
      sync();options.frameShown?.();options.draw();
    }
    // Shows a run; returns once its first picture is ready.
    async function set(next){
      stop();ticket++;cache.clear();
      summary=next?UI.adopt(next):null;frame=null;message='';
      if(summary){
        field=UI.defaultField(summary);
        // Modes and iterations are read one by one; time histories share one colour scale.
        fixed=!['buckling','topology'].includes(summary.module);
        scale=UI.autoScale(summary,options.size());
        curveKey=UI.curves(summary)[0]?.key||'';
      }
      render();
      if(summary?.frames.length)await go(Math.min(summary.openFrame??summary.frames.length-1,summary.frames.length-1));
      else options.draw();
    }

    function stop(){
      token++;
      if(timer!==null){clearTimeout(timer);ticket++;}
      timer=null;syncButtons();
    }
    function play(){
      if(!many())return;
      if(timer!==null){stop();return;}
      const mine=++token,last=summary.frames.length-1;
      let next=frame&&frame.index<last?frame.index:0;
      const step=async()=>{
        if(mine!==token)return;
        try{await go(next);}catch(error){if(mine===token){stop();report(error.message);}return;}
        if(mine!==token)return;
        if(next===last&&!view.loop){stop();return;}
        next=(next+1)%(last+1);
        timer=setTimeout(step,(summary.frames.length>20?180:450)/view.speed);
      };
      timer=setTimeout(step,0);syncButtons();
    }

    function drawCurve(){
      if(!nodes.curve?.isConnected||!summary)return;
      const curve=UI.curves(summary).find(c=>c.key===curveKey);
      if(!curve)return;
      root.DynamicsUI.drawChart(nodes.curve,[{label:curve.label,x:curve.x,y:curve.y}],{unit:curve.unit,xLabel:curve.xLabel,bars:curve.bars,
        marker:curve.bars?null:summary.frames[frame?.index??0]?.value});
    }
    function pickFrame(event){
      const curve=UI.curves(summary).find(c=>c.key===curveKey),plot=event.currentTarget._chartPlot;
      if(!curve||!plot)return;
      const box=event.currentTarget.getBoundingClientRect(),x=plot.x0+(event.clientX-box.left-plot.l)/((plot.r-plot.l)||1)*(plot.x1-plot.x0);
      let best=0;
      curve.x.forEach((v,i)=>{if(Math.abs(v-x)<Math.abs(curve.x[best]-x))best=i;});
      stop();return go(best);
    }

    function syncButtons(){
      if(!nodes.slider)return;
      const index=frame?.index??0,last=(summary?.frames.length||1)-1;
      nodes.slider.value=String(index);nodes.previous.disabled=index<=0;nodes.next.disabled=index>=last;
      nodes.play.textContent=timer!==null?L('暂停','Pause'):L('播放','Play');
    }
    function sync(){
      syncButtons();
      if(nodes.frameLabel)nodes.frameLabel.textContent=frame?UI.frameLabel(summary,frame.index):'';
      if(nodes.status)nodes.status.textContent=message||statusText();
      if(nodes.table)for(const row of nodes.table.tBodies[0].rows)row.classList.toggle('active',Number(row.dataset.frame)===frame?.index);
      drawCurve();
    }
    function statusText(){
      if(!summary||!frame)return '';
      if(!UI.hasData(summary,frame.index,field))return `${UI.frameLabel(summary,frame.index)} · ${UI.missingText()}`;
      const [lo,hi]=UI.fieldRange(summary,frame.index,field,false),unit=UI.fieldUnit(field);
      return [UI.frameLabel(summary,frame.index),`${UI.fieldLabel(field)} ${fmt(lo)} ~ ${fmt(hi)} ${unit}`.trim(),
        UI.hasDisplacement(summary)?`${summary.normalizedShape?L('振型显示倍率','Mode shape scale'):L('变形显示倍率','Deformation scale')} ${fmt(scale)}×`:''].filter(Boolean).join(' · ');
    }

    function toolbar(){
      const row=[];
      if(wide){
        const select=h('select',{id:'studyField',on:{change:e=>{field=e.target.value;sync();options.draw();}}},summary.fields.map(key=>new Option(UI.fieldTitle(key),key)));
        select.value=field;
        row.push(h('label.study-field',{},h('span',{},L('结果量','Quantity')),select));
      }
      if(UI.hasDisplacement(summary)){
        nodes.scale=h('input',{type:'number',min:'0',step:'any',value:String(scale),on:{change:e=>{scale=Math.max(0,Number(e.target.value)||0);sync();options.draw(true);}}});
        row.push(h('label.study-field',{},h('span',{},L('变形放大','Deformation scale')),nodes.scale),
          h('button',{type:'button',on:{click:()=>{scale=UI.autoScale(summary,options.size());nodes.scale.value=String(scale);sync();options.draw(true);}}},L('自动','Auto')));
      }
      if(wide)row.push(h('div.study-view-options',{},
        toggle(L('网格线','Mesh lines'),()=>view.mesh,v=>{view.mesh=v;options.draw();}),
        UI.hasDisplacement(summary)?toggle(L('未变形轮廓','Undeformed outline'),()=>view.outline,v=>{view.outline=v;options.draw();}):null,
        options.viewActions?.()));
      return h('div.study-toolbar',{},row);
    }
    function playback(){
      if(!many())return null;
      const label=L(R.get(summary.module).frameWord);
      nodes.slider=h('input',{type:'range',min:'0',max:String(summary.frames.length-1),'aria-label':label,on:{input:guard(e=>{const index=Number(e.target.value);stop();return go(index);})}});
      nodes.previous=h('button',{type:'button',title:L('上一帧','Previous frame'),on:{click:guard(()=>{stop();return go(frame.index-1);})}},'‹');
      nodes.next=h('button',{type:'button',title:L('下一帧','Next frame'),on:{click:guard(()=>{stop();return go(frame.index+1);})}},'›');
      nodes.play=h('button',{type:'button',on:{click:play}},L('播放','Play'));
      nodes.frameLabel=h('output',{});
      const speed=h('select',{'aria-label':L('播放速度','Playback speed'),on:{change:e=>{view.speed=Number(e.target.value);}}},[.5,1,2,4].map(v=>new Option(`${v}×`,String(v))));
      speed.value=String(view.speed);
      return h('div.study-playback',{},nodes.previous,nodes.play,nodes.next,h('label.study-slider',{},nodes.slider),nodes.frameLabel,speed,
        toggle(L('统一色标','Shared colour scale'),()=>fixed,v=>{fixed=v;options.draw();}));
    }
    function toggle(label,get,put){
      return h('label.study-toggle',{},h('input',{type:'checkbox',checked:get(),on:{change:e=>put(e.target.checked)}}),label);
    }

    function curveCard(){
      const list=UI.curves(summary);
      if(!list.length)return null;
      const select=h('select',{'aria-label':L('曲线','Curve'),on:{change:e=>{curveKey=e.target.value;drawCurve();}}},list.map(c=>new Option(c.label,c.key)));
      select.value=curveKey;
      nodes.curve=h('canvas.thermo-curve-canvas.clickable',{title:L('单击曲线跳到对应时刻','Click the curve to open that frame'),on:{click:guard(pickFrame)}});
      return h('section.blast-card.study-card',{},h('h2',{},h('span',{},L('变化曲线','History'))),list.length>1?select:null,nodes.curve);
    }
    // Table of the buckling factors or sound levels: one row per frame.
    function frameTable(){
      if(!many()||!['buckling','acoustic'].includes(summary.module))return null;
      const key=summary.module==='acoustic'?'spl':null;
      const head=summary.module==='buckling'?[L('阶数','Mode'),L('载荷系数','Load factor')]:[L('频率 (Hz)','Frequency (Hz)'),L('最大声压级 (dB)','Peak level (dB)')];
      nodes.table=h('table.dyn-mode-table.thermo-step-table',{},h('thead',{},h('tr',{},head.map(t=>h('th',{},t)))),
        h('tbody',{},summary.frames.map((f,i)=>h('tr',{data:{frame:String(i)},on:{click:guard(()=>{stop();return go(i);})}},
          (key?[fmt(f.value),fmt(f.stats[key]?.[1])]:[String(i+1),fmt(f.value)]).map(t=>h('td',{},t))))));
      return h('section.blast-card.study-card',{},h('h2',{},h('span',{},summary.module==='buckling'?L('各阶屈曲系数','Buckling factors'):L('各频率声压级','Level at each frequency'))),h('div.dyn-table-wrap',{},nodes.table));
    }
    function infoCard(){
      const button=(text,fn)=>h('button',{type:'button',on:{click:guard(async()=>{if(await fn())report(L('文件已保存。','File saved.'));})}},text);
      return h('section.blast-card.study-card',{},h('h2',{},h('span',{},L('计算信息与导出','Run information and export'))),
        h('p.fsi-preline.study-info',{},UI.runInfo(summary)),
        h('div.study-buttons',{},
          button(L('全部结果 JSON','All results (JSON)'),()=>UI.exportResult(summary)),
          UI.curves(summary).length?button(L('当前曲线 CSV','This curve (CSV)'),()=>UI.exportCurve(summary,UI.curves(summary).find(c=>c.key===curveKey))):null,
          button(L('求解器输入文件','Solver input file'),()=>UI.exportInput(summary))));
    }

    function render(){
      nodes={};
      if(!summary){host.replaceChildren(h('section.blast-card.study-empty',{},h('p',{},L(options.empty))));return host;}
      const notes=UI.notes(summary);
      nodes.status=h('p.study-status',{role:'status'});
      const display=[toolbar(),playback(),options.viewer||null,nodes.status];
      host.replaceChildren(...[
        h('div.thermo-metrics-strip',{},UI.metricCards(summary)),
        notes.length?h('ul.study-notes',{},notes.map(n=>h('li',{},n))):null,
        UI.nextSteps(summary.module,summary,options.follow),
        h('section.blast-card.study-card.study-display',{},display),
        h('div.study-result-cards',{},options.extra?.()||null,frameTable(),curveCard(),infoCard())].filter(Boolean));
      sync();
      if(nodes.curve)requestAnimationFrame(drawCurve);
      return host;
    }

    return {node:host,render,set,go:guard(go),stop,play,drawCurve,report,range,sync,
      summary:()=>summary,frame:()=>frame,field:()=>field,scale:()=>UI.hasDisplacement(summary||{fields:[]})?scale:0,view,
      setField(key){if(summary?.fields.includes(key)){field=key;sync();}},
      fixed:()=>fixed,playing:()=>timer!==null,step(delta){if(many()&&frame){const i=frame.index+delta;if(i>=0&&i<summary.frames.length){stop();return guard(go)(i);}}}};
  }

  // Runs one calculation at a time for a workspace and reports its progress.
  // options: {button, cancel, pause, panel, request(moduleId):{url part body}, before(), finished(summary), status(text)}
  function createRunner(options){
    let controller=null,progress=null,moduleId=null;
    const {panel}=options;
    const bar=h('progress',{max:1,value:0}),phase=h('strong',{}),percent=h('span',{}),detail=h('p',{}),error=h('p.deformation-error',{role:'alert'});
    panel.append(h('div.deformation-progress-heading',{},phase,percent),bar,detail,error);
    function render(){
      panel.hidden=!progress||progress.phase==='complete';      // the results take over
      options.button.disabled=Boolean(controller);options.cancel.disabled=!controller;
      if(!progress)return;
      const value=UI.progressValue(progress);
      panel.dataset.state=progress.phase;bar.value=value;
      phase.textContent=`${UI.moduleName(moduleId)} · ${L(UI.PHASES[progress.phase]||[progress.phase,progress.phase])}`;
      percent.textContent=['failed','cancelled'].includes(progress.phase)?'':`${(value*100).toFixed(0)}%`;
      detail.textContent=UI.progressText(progress);
      error.textContent=progress.error?root.uiText?.(progress.error)??progress.error:'';
    }
    async function run(id){
      if(controller)return;
      const mine=new AbortController();controller=mine;moduleId=id;
      progress={phase:'preparing',fraction:0,elapsedMs:0};
      options.pause.dataset.runUrl=`./api/studies/${id}/runs`;
      render();
      try{
        const body=await options.request(id);
        mine.signal.throwIfAborted();
        const response=await root.fetchSpecialtyRun(mine,`./api/studies/${id}/runs`,{method:'POST',
          headers:{'Content-Type':'application/json','Accept':'application/x-ndjson'},body:JSON.stringify(body)});
        const result=await UI.readStream(response,message=>{progress={...progress,...message};render();});
        if(mine.signal.aborted)throw new DOMException('计算已取消。','AbortError');
        progress={...progress,phase:result.completed?'complete':'partial',fraction:1,elapsedMs:result.elapsedMs,error:result.termination?.message||''};
        controller=null;render();
        UI.refreshLinks();
        await options.finished(id,result);
      }catch(problem){
        const cancelled=UI.isCancel(mine,problem);
        progress={...progress,phase:cancelled?'cancelled':'failed',error:cancelled?'':problem.message};
      }finally{
        controller=null;render();
        // "Resumed" and the like only concern a calculation that is still running.
        for(const id of String(options.pause.dataset.status||'').split(/\s+/).filter(Boolean)){const line=document.getElementById(id);if(line)line.textContent='';}
      }
    }
    options.cancel.addEventListener('click',()=>root.cancelSpecialtyRun(controller,options.cancel,text=>{error.textContent=text;}));
    return {run,render,running:()=>Boolean(controller),module:()=>controller?moduleId:null,abort(){controller?.abort();},clear(){controller?.abort();progress=null;render();}};
  }

  Object.assign(UI,{createResults,createRunner});
})(typeof window!=='undefined'?window:globalThis);
