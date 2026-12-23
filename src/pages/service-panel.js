// "Computing service" dialog: address, port, solvers and running tasks of the local
// server, and the start ports saved in calculation-data/service.json.
(function(){
  'use strict';
  const {L,h}=window.StudyUI,$=id=>document.getElementById(id);
  let dialog=null,info=null,config=null,defaults={},failure='',mode='desktop',message='';
  const MODES={desktop:['桌面窗口','Desktop window'],headless:['后台服务','Background service']};
  const SOURCES={cli:['启动参数指定','set on the command line'],env:['环境变量或启动器指定','set by the environment or the launcher'],config:['采用已保存的启动端口','saved start port'],default:['默认端口','default port']};
  const PORT_STATES={current:['当前服务正在使用该端口。','This service is using the port.'],free:['端口可用。','The port is free.'],'in-use':['端口已被其他程序占用。','Another program is using the port.'],
    reserved:['端口被系统保留，无法使用。','The port is reserved by the system.'],blocked:['浏览器禁止访问该端口，请选择其他端口。','Browsers refuse this port. Choose another one.']};
  const SOLVERS={dynamics:['结构动力学','Structural dynamics'],blast3d:['三维爆破','3D blast'],fsi:['流固耦合','Fluid–structure interaction'],thermo:['热力耦合','Thermo-mechanical'],studies:['其他专业模块','Other modules']};

  async function call(url,body){
    const response=await fetch(url,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw Error(window.uiText?.(data.error||'')||`HTTP ${response.status}`);
    return data;
  }
  async function refresh(){
    try{
      const [server,stored]=await Promise.all([call('./api/server-info'),call('./api/service-config')]);
      info=server;config=stored.config;defaults=stored.defaults;failure='';
    }catch(error){info=null;failure=L(`未连接本地计算服务：${error.message}`,`The local computing service is not connected: ${error.message}`);}
    if(dialog?.open)render();
  }
  const duration=seconds=>{const m=Math.floor(seconds/60),hours=Math.floor(m/60);return hours?L(`${hours} 小时 ${m%60} 分`,`${hours} h ${m%60} min`):m?L(`${m} 分`,`${m} min`):L(`${seconds} 秒`,`${seconds} s`);};
  // Availability is reported as a flag, or as one flag per solver.
  const ready=value=>typeof value==='object'&&value?Object.entries(value).filter(([,v])=>typeof v==='boolean'):[['',Boolean(value)]];
  function solverRows(){
    return Object.entries(info.solvers||{}).map(([key,value])=>{
      const missing=ready(value).filter(([,ok])=>!ok).map(([name])=>name).filter(Boolean),ok=ready(value).every(([,v])=>v);
      return h('li',{data:{ready:String(ok)}},h('span',{},L(SOLVERS[key]||[key,key])),h('strong',{},ok?L('就绪','Ready'):L(`缺少组件${missing.length?`：${missing.join('、')}`:''}`,`Missing${missing.length?`: ${missing.join(', ')}`:' components'}`)));
    });
  }
  function draft(){
    return {mode,port:$('servicePort').value.trim()===''?null:Number($('servicePort').value),strictPort:$('serviceStrict').checked,portRange:Number($('serviceRange').value)};
  }
  const say=text=>{message=text;const el=$('serviceMessage');if(el)el.textContent=text;};
  async function check(){
    const {port}=draft(),target=port??defaults[mode];
    try{const {state}=await call(`./api/service-ports/${target}`);say(`${target}：${L(PORT_STATES[state])}`);}
    catch(error){say(error.message);}
  }
  async function save(event){
    event.preventDefault();
    try{
      config=(await call('./api/service-config',draft())).config;message=L('已保存，下次启动时生效。','Saved. It applies at the next start.');render();
    }catch(error){say(error.message);}
  }
  function settingsForm(){
    const stored=config[mode],select=h('select#serviceMode',{on:{change:e=>{mode=e.target.value;message='';render();}}},Object.entries(MODES).map(([key,label])=>new Option(L(label),key)));
    select.value=mode;
    const range=h('input#serviceRange',{type:'number',min:'0',max:'1000',step:'1',value:String(stored.portRange),disabled:stored.strictPort});
    return h('form.service-settings',{on:{submit:save}},h('h3',{},L('启动端口','Start port')),
      h('div.material-form-grid',{},
        h('label.material-field',{},h('span',{},L('服务类型','Service')),select),
        h('label.material-field',{},h('span',{},L('端口','Port')),h('input#servicePort',{type:'number',min:'1024',max:'65535',step:'1',value:stored.port??'',placeholder:L(`自动（默认 ${defaults[mode]}）`,`Automatic (default ${defaults[mode]})`)})),
        h('label.material-field',{},h('span',{},L('端口冲突时顺延尝试的数量','Ports to try after a conflict')),range),
        h('label.service-check',{},h('input#serviceStrict',{type:'checkbox',checked:stored.strictPort,on:{change:e=>{range.disabled=e.target.checked;}}}),L('固定端口，被占用时停止启动','Fixed port: stop when it is in use'))),
      h('p.blast-note',{},L('用于未命名的服务，并在下次启动时生效；启动参数 --port 和环境变量 PORT 优先。','Used by unnamed services at the next start. The --port option and the PORT variable take precedence.')),
      h('div.explosive-actions',{},h('button#serviceCheck',{type:'button',on:{click:check}},L('检查端口','Check port')),h('button#serviceSave.blast-primary',{type:'submit'},L('保存启动设置','Save'))),
      h('output.blast-status#serviceMessage',{role:'status'},message));
  }
  function render(){
    const row=(label,value)=>[h('dt',{},label),h('dd',{},value)],runs=info?.activeRuns;
    dialog.replaceChildren(
      h('div.service-heading',{},h('h2',{},L('计算服务','Computing service')),h('div.explosive-actions',{},h('button',{type:'button',on:{click:refresh}},L('刷新','Refresh')),h('button#serviceClose',{type:'button',on:{click:()=>dialog.close()}},L('关闭','Close')))),
      ...(info?[h('dl.service-facts',{},
        row(L('服务地址','Address'),h('span',{},h('code#serviceAddress',{},info.serviceUrl),' ',h('button',{type:'button',on:{click:async e=>{try{await navigator.clipboard.writeText(info.serviceUrl);e.target.textContent=L('已复制','Copied');}catch{say(info.serviceUrl);}}}},L('复制','Copy')))),
        row(L('端口','Port'),`${info.port}（${L(SOURCES[info.portSource]||SOURCES.default)}${info.portFallbackUsed?L(`；请求的端口 ${info.requestedPort} 不可用，已自动更换`,`; requested port ${info.requestedPort} was not available`):''}）`),
        row(L('服务类型','Service'),`${L(info.headless?MODES.headless:info.desktop?MODES.desktop:['命令行服务','Command-line service'])}${info.instance?` · ${L('实例','instance')} ${info.instance}`:''}`),
        row(L('运行时间','Uptime'),duration(info.uptimeSec)),
        row(L('计算任务','Tasks'),L(`进行中 ${runs.total}，其中后台 ${runs.detached}；已暂停 ${runs.paused}`,`${runs.total} running (${runs.detached} in the background), ${runs.paused} paused`))),
        h('h3',{},L('求解器','Solvers')),h('ul.service-solvers',{},solverRows()),config?settingsForm():null].filter(Boolean)
        :[h('p.blast-status',{role:'alert'},failure||L('正在读取服务状态…','Reading the service state…'))]));
  }
  function open(){message='';render();dialog.showModal();refresh();}

  const button=h('button#serviceButton.service-button',{type:'button',on:{click:open}},h('i',{}),h('span',{},'计算服务'));
  dialog=h('dialog#serviceDialog.service-dialog',{'aria-label':L('计算服务','Computing service'),on:{click:e=>{if(e.target===dialog)dialog.close();}}});
  document.querySelector('.ribbon-options .language-switcher').before(button);
  document.body.append(dialog);
  window.addEventListener('femlanguagechange',()=>{message='';if(dialog.open)render();});
})();
