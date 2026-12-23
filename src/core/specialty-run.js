(function(){
  // Streaming specialty runs: cancel, pause / continue, and continuation from a
  // pause checkpoint after TENSORA was closed (server: run-control.js).
  //
  // Status messages are built from whole lines joined with "\n"; i18n.js
  // translates each line on its own (exact text or a DYNAMIC_RULES pattern).
  const ids=new WeakMap();
  const active=[];
  const MODULE_NAMES={blast2d:'二维爆破',blast3d:'三维爆破',dynamics:'结构动力学',fsi:'流固耦合',thermo:'热力耦合',deformation:'损伤变形',
    ...Object.fromEntries((globalThis.StudyRegistry?.MODULES||[]).map(m=>[m.id,m.name[0]]))};
  const urlPath=url=>new URL(url,location.href).pathname;
  const seconds=value=>Number(value).toPrecision(4);
  const percent=value=>(Number(value)*100).toFixed(1);
  const lines=(...parts)=>parts.filter(Boolean).join('\n');

  function megabytes(bytes){
    const value=Number(bytes)/1048576;
    return value>=1024?`${(value/1024).toFixed(1)} GB`:`${value<10?value.toFixed(1):Math.round(value)} MB`;
  }
  function checkpointDetails(checkpoint,{size=false}={}){
    const parts=[];
    if(checkpoint?.module)parts.push(MODULE_NAMES[checkpoint.module]||checkpoint.module);
    if(checkpoint?.savedAt){const date=new Date(checkpoint.savedAt);if(!Number.isNaN(date.getTime()))parts.push(date.toLocaleString());}
    if(Number.isFinite(checkpoint?.fraction))parts.push(`${percent(checkpoint.fraction)}%`);
    if(Number.isFinite(checkpoint?.time))parts.push(`t = ${seconds(checkpoint.time)} s`);
    if(size&&Number.isFinite(checkpoint?.bytes))parts.push(megabytes(checkpoint.bytes));
    return parts.join(' · ');
  }
  function modelLabel(){
    const input=document.getElementById?.('modelName');
    return String(input?.value||'').trim();
  }

  // Continue from the stored checkpoint, start again, or do not run.
  function chooseCheckpoint(checkpoint){
    const dialog=document.getElementById('runCheckpointDialog');
    if(!dialog?.showModal)return Promise.resolve(window.confirm('发现该模型暂停时保存的检查点。是否从检查点继续计算？')?'continue':'fresh');
    const label=document.getElementById('runCheckpointDialogModel');
    if(label){label.textContent=checkpoint?.label||'';label.hidden=!checkpoint?.label;}
    const inexact=document.getElementById('runCheckpointDialogInexact');
    if(inexact)inexact.hidden=checkpoint?.exact!==false;
    document.getElementById('runCheckpointDialogDetails').textContent=checkpointDetails(checkpoint);
    return new Promise(resolve=>{
      const finish=choice=>{dialog.removeEventListener('close',closed);dialog.close();resolve(choice);};
      const closed=()=>resolve('cancel');
      dialog.addEventListener('close',closed,{once:true});
      document.getElementById('runCheckpointContinue').onclick=()=>finish('continue');
      document.getElementById('runCheckpointFresh').onclick=()=>finish('fresh');
      document.getElementById('runCheckpointCancel').onclick=()=>finish('cancel');
      dialog.showModal();
      document.getElementById('runCheckpointContinue').focus?.();
    });
  }

  // ------------------------------------------------------------ run entries
  function entryButtons(entry){
    if(typeof document.querySelectorAll!=='function')return [];
    return [...document.querySelectorAll('button[data-pause-for]')].filter(button=>matches(button,entry));
  }
  function matches(button,entry){
    const key=button.dataset.runKey||null;
    return urlPath(button.dataset.runUrl)===entry.path&&(!key||!entry.key||entry.key===key);
  }
  function refresh(entry){for(const button of entryButtons(entry))button.tensoraSync?.();}

  // Reads the run-state messages of the progress stream without consuming it.
  // Only short run-state lines are kept; result lines (possibly very large) are
  // recognised by their beginning and never buffered.
  const RUN_STATE='{"type":"run-state"',ENDING=['{"type":"result"','{"type":"error"'],HEAD=RUN_STATE.length;
  function observe(response,entry){
    if(!response.body||typeof TransformStream!=='function'||typeof Response!=='function'||typeof TextDecoder!=='function')return response;
    const decoder=new TextDecoder();
    let line='',kind=null;  // kind: null (undecided), 'state', 'skip'
    const scan=text=>{
      let start=0;
      for(;;){
        const end=text.indexOf('\n',start);
        const piece=end<0?text.slice(start):text.slice(start,end);
        if(kind!=='skip'){
          line+=piece;
          if(kind===null&&(line.length>=HEAD||end>=0)){
            if(line.startsWith(RUN_STATE))kind='state';
            else{kind='skip';if(ENDING.some(prefix=>line.startsWith(prefix)))finishEntry(entry);}
          }
        }
        if(end<0)return;
        if(kind==='state')handle(line);
        line='';kind=null;start=end+1;
      }
    };
    const handle=text=>{
      let message;try{message=JSON.parse(text);}catch{return;}
      if(message.type!=='run-state')return;
      if(message.state==='pausing'){
        entry.state='pausing';
        for(const button of entryButtons(entry))report(button,message.writing?'正在暂停：等待求解器写出检查点（重启文件），模型较大时可能需要几十秒…':'正在暂停…');
      }else if(message.state==='paused'){entry.state='paused';entry.durable=Boolean(message.durable);}
      else if(message.state==='running'){
        entry.state='running';
        if(Number.isFinite(message.continuedFrom))for(const button of entryButtons(entry))report(button,`正在从检查点继续计算（t = ${seconds(message.continuedFrom)} s）。`);
      }
      refresh(entry);
    };
    const stream=response.body.pipeThrough(new TransformStream({
      transform(chunk,controller){
        controller.enqueue(chunk);
        scan(decoder.decode(chunk,{stream:true}));
      },
      flush(){scan(decoder.decode()+'\n');finishEntry(entry);}
    }));
    return new Response(stream,{status:response.status,statusText:response.statusText,headers:response.headers});
  }
  function finishEntry(entry){
    if(entry.done)return;
    entry.done=true;entry.state='finished';
    refresh(entry);
    refreshStoredCheckpoints();
  }

  window.fetchSpecialtyRun=async function(controller,url,options={}){
    const {tensoraRunKey,...init}=options;
    const given=init.headers||{};
    const base=Array.isArray(given)?Object.fromEntries(given)
      :typeof given.forEach==='function'?(()=>{const copy={};given.forEach((value,name)=>{copy[name]=value;});return copy;})()
      :{...given};
    const label=modelLabel();
    if(label)base['X-Tensora-Run-Label']=encodeURIComponent(label);
    // 2D and 3D pages share the dynamics / FSI endpoints; 3D requests carry a solid model.
    const key=tensoraRunKey||(typeof init.body==='string'?(init.body.startsWith('{"solid"')?'3d':'2d'):null);
    const send=mode=>fetch(url,{...init,headers:{...base,'X-Tensora-Resume':mode},signal:controller.signal});
    let response=await send('ask');
    if(response.status===409){
      const body=await response.clone().json().catch(()=>null);
      if(body?.code==='checkpoint'){
        const choice=await chooseCheckpoint(body.checkpoint);
        if(choice==='cancel'){controller.abort();throw new DOMException('计算已取消。','AbortError');}
        response=await send(choice);
      }
    }
    const id=response.headers?.get?.('X-Specialty-Run-Id');
    if(!id)return response;
    const entry={id,path:urlPath(url),key,controller,state:'running',durable:false,done:false};
    ids.set(controller,entry);
    active.push(entry);
    if(active.length>20)active.splice(0,active.length-20);
    controller.signal.addEventListener('abort',()=>finishEntry(entry),{once:true});
    refresh(entry);
    refreshStoredCheckpoints();
    return observe(response,entry);
  };

  window.cancelSpecialtyRun=async function(controller,button,report){
    if(!controller)return;
    const entry=ids.get(controller);
    if(!entry){controller.abort();return;}
    if(entry.state==='paused'&&entry.durable&&!window.confirm(lines('取消会结束计算，并删除已保存的检查点，之后只能重新计算。','如果只是想稍后继续，可以直接关闭软件。','确定取消计算吗？')))return;
    button.disabled=true;
    try{
      const response=await fetch(`./api/specialty-runs/${entry.id}/cancel`,{method:'POST',signal:controller.signal});
      if(!response.ok)throw Error(response.statusText);
    }catch(error){
      if(!controller.signal.aborted&&button.disabled){
        button.disabled=false;
        report(error.message);
      }
    }
  };

  // ------------------------------------------------------------ pause buttons
  // <button data-pause-for="cancelX" data-run-url="./api/x-runs" data-run-key="..." data-status="statusId ...">
  function report(button,message){
    for(const id of String(button.dataset.status||'').split(/\s+/).filter(Boolean)){
      const element=document.getElementById(id);
      if(element)element.textContent=message;
    }
  }
  function currentRun(button){
    for(let i=active.length-1;i>=0;i--){
      const entry=active[i];
      if(entry.done||entry.controller.signal.aborted){active.splice(i,1);continue;}
      if(matches(button,entry))return entry;
    }
    return null;
  }
  const TITLES={
    running:'暂停计算：冻结求解器进程，不再占用 CPU。OpenCourant 显式求解阶段还会保存检查点，之后可以关闭软件，下次再继续。',
    pausing:'正在暂停…',
    paused:'继续计算'};
  function showState(button,state){
    button.dataset.state=state;
    button.textContent=state==='paused'?'继续':state==='pausing'?'暂停中…':'暂停';
    button.classList.toggle('run-paused',state==='paused');
    button.title=TITLES[state]||TITLES.running;
  }
  function pausedMessage(info){
    const at=info.checkpoint;
    if(info.written&&at)return lines(
      Number.isFinite(at.fraction)?`已暂停，检查点已保存（t = ${seconds(at.time)} s，进度 ${percent(at.fraction)}%）。`:`已暂停，检查点已保存（t = ${seconds(at.time)} s）。`,
      '现在可以关闭软件或关机。之后打开同一模型、保持计算设置不变，再次点击计算并选择“从检查点继续”。',
      at.exact===false?'注意：准静态（动态松弛）计算从检查点继续时，带软化损伤的结果可能与不间断计算不同。':'',
      '点击“继续”可立即接着计算。');
    const reason=info.note?`本次没有写出新的检查点：${info.note}`:'当前求解器或计算阶段不能保存检查点。';
    if(info.durable&&at)return lines('已暂停（求解器进程已冻结）。',reason,
      `如果现在关闭软件，之后会从较早的检查点继续（t = ${seconds(at.time)} s）。`,
      '点击“继续”可立即接着计算。');
    return lines('已暂停（求解器进程已冻结）。',reason,
      '请保持软件开启（电脑可以睡眠或休眠），之后点击“继续”。关闭软件或关机会丢失本次计算进度。');
  }
  async function toggle(button){
    const entry=currentRun(button);
    if(!entry){report(button,'没有正在进行的计算。');button.tensoraSync?.();return;}
    const pausing=entry.state!=='paused';
    entry.busy=true;
    if(pausing){entry.state='pausing';report(button,'正在暂停…');}
    refresh(entry);
    try{
      const response=await fetch(`./api/specialty-runs/${entry.id}/${pausing?'pause':'resume'}`,{method:'POST'});
      const info=await response.json().catch(()=>({}));
      if(response.status===404){finishEntry(entry);report(button,'计算已经结束。');return;}
      if(!response.ok)throw Error(info.error||response.statusText);
      entry.state=info.state==='paused'?'paused':'running';
      entry.durable=Boolean(info.durable);
      for(const target of entryButtons(entry))report(target,entry.state==='paused'?pausedMessage(info):'已继续计算。');
    }catch(error){
      if(entry.state==='pausing')entry.state='running';
      report(button,error.message);
    }finally{entry.busy=false;refresh(entry);}
  }
  function wirePauseButton(button){
    const cancel=document.getElementById(button.dataset.pauseFor);
    if(!cancel||button.dataset.wired)return;
    button.dataset.wired='1';
    const sync=()=>{
      const running=!cancel.disabled&&!cancel.hidden;
      const entry=running?currentRun(button):null;
      const state=entry?.state==='paused'||entry?.state==='pausing'?entry.state:'running';
      showState(button,state);
      button.disabled=!running||!entry||Boolean(entry.busy)||state==='pausing';
    };
    button.tensoraSync=sync;
    new MutationObserver(sync).observe(cancel,{attributes:true,attributeFilter:['disabled','hidden']});
    sync();
    button.addEventListener('click',()=>toggle(button));
  }

  // Closing or reloading the page ends a running calculation; only a pause with a
  // checkpoint can be continued later.
  function unsafeRuns(){
    return active.filter(entry=>!entry.done&&!entry.controller.signal.aborted&&!(entry.state==='paused'&&entry.durable));
  }
  window.addEventListener?.('beforeunload',event=>{
    if(!unsafeRuns().length)return;
    event.preventDefault();
    event.returnValue='';
  });

  // -------------------------------------------------- stored checkpoints notice
  let noticeRequest=null;
  async function showStoredCheckpoints({open=true}={}){
    let list=[];
    try{const response=await fetch('./api/checkpoints',{cache:'no-store'});if(response.ok)list=(await response.json()).checkpoints||[];}catch{return;}
    const panel=document.getElementById('runCheckpointNotice');
    if(!panel)return;
    // Checkpoints of runs open in this session are handled by their own pause button.
    list=list.filter(checkpoint=>!checkpoint.inUse);
    const items=document.getElementById('runCheckpointNoticeList');
    items.replaceChildren();
    for(const checkpoint of list){
      const row=document.createElement('li'),text=document.createElement('div'),remove=document.createElement('button');
      const name=document.createElement('strong'),details=document.createElement('span');
      name.textContent=checkpoint.label||'未命名模型';
      details.textContent=checkpointDetails(checkpoint,{size:true});
      text.append(name,details);
      remove.type='button';remove.textContent='删除检查点';
      remove.title='删除检查点，释放磁盘空间';
      remove.addEventListener('click',async()=>{
        if(!window.confirm(lines('删除后无法再从这个检查点继续计算。','确定删除吗？')))return;
        remove.disabled=true;
        try{
          const response=await fetch(`./api/checkpoints/${checkpoint.key}`,{method:'DELETE'});
          if(!response.ok){const body=await response.json().catch(()=>({}));throw Error(body.error||response.statusText);}
          row.remove();
          if(!items.children.length)panel.hidden=true;
        }catch(error){remove.disabled=false;window.alert(error.message);}
      });
      row.append(text,remove);items.append(row);
    }
    if(!list.length)panel.hidden=true;
    else if(open)panel.hidden=false;
  }
  // Keeps an open notice current (a continued checkpoint leaves the list).
  function refreshStoredCheckpoints(){
    const panel=document.getElementById?.('runCheckpointNotice');
    if(!panel||panel.hidden||noticeRequest)return;
    noticeRequest=showStoredCheckpoints({open:false}).finally(()=>{noticeRequest=null;});
  }

  function initialize(){
    // Headless harnesses load this file with a minimal document.
    if(typeof document?.querySelectorAll!=='function')return;
    document.querySelectorAll('button[data-pause-for]').forEach(wirePauseButton);
    document.getElementById('runCheckpointNoticeClose')?.addEventListener('click',()=>{document.getElementById('runCheckpointNotice').hidden=true;});
    showStoredCheckpoints();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initialize,{once:true});
  else initialize();
})();
