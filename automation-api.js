'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {spawn} = require('node:child_process');
const {setTimeout:delay} = require('node:timers/promises');
const {MODULE_IDS:studyModules} = require('./studies/registry');

// Match the Windows launcher's per-installation state directory.
const installationId = createHash('sha256').update(__dirname.toUpperCase()).digest('hex').slice(0,20).toUpperCase();
const browserPath = /^\/devtools\/browser\/[0-9a-f-]{36}$/i;
const targetId = /^[0-9a-f]+$/i;
const instanceNamePattern = /^[A-Za-z0-9_-]{1,32}$/;
const operations = [
  ['health','GET','/api/health'], ['serverInfo','GET','/api/server-info'],
  ['serviceConfig','GET','/api/service-config'], ['saveServiceConfig','POST','/api/service-config'], ['portState','GET','/api/service-ports/{port}'],
  ['materials','GET','/api/materials'], ['saveMaterials','POST','/api/materials'],
  ['explosives','GET','/api/explosives'], ['saveExplosives','POST','/api/explosives'],
  ['gases','GET','/api/gases'], ['saveGases','POST','/api/gases'],
  ['fluids','GET','/api/fluids'], ['saveFluids','POST','/api/fluids'],
  ['blastMaterials','POST','/api/blast-materials'], ['deformationMaterials','POST','/api/deformation-materials'],
  ['materialBindings','POST','/api/material-bindings'], ['calculationModel','POST','/api/calculation-models'], ['calculationResults','GET','/api/calculation-results'],
  ['cadImport','POST','/api/cad-import'], ['examples','GET','/api/examples'], ['example','GET','/api/examples/{id}'],
  ['solidPreview','POST','/api/solid3d/preview'], ['solidMesh','POST','/api/solid3d/mesh'],
  ['static2d','POST','/api/calculation-runs'], ['static3d','POST','/api/solid3d/solve'],
  ['deformation','POST','/api/deformation-runs'],
  ['blast2d','POST','/api/blast-runs'], ['blast3dStatus','GET','/api/blast3d-status'],
  ['blast3d','POST','/api/blast3d-runs'], ['blast3dSummary','GET','/api/blast3d-runs/{runId}'],
  ['blast3dFrame','GET','/api/blast3d-runs/{runId}/frames/{index}'], ['blast3dProbe','GET','/api/blast3d-runs/{runId}/probe?nodes={nodes}'],
  ['fsiStatus','GET','/api/fsi-status'], ['fsi','POST','/api/fsi-runs'],
  ['fsiSummary','GET','/api/fsi-runs/{runId}'], ['fsiFrame','GET','/api/fsi-runs/{runId}/frames/{index}'],
  ['dynamics','POST','/api/dynamics-runs'], ['solverStatus','GET','/api/dynamics-status'], ['dynamicsMaterials','GET','/api/dynamics-materials'], ['saveDynamicsMaterials','POST','/api/dynamics-materials'],
  ['dynamicsSummary','GET','/api/dynamics-runs/{runId}'], ['dynamicsFrame','GET','/api/dynamics-runs/{runId}/frames/{index}'],
  ['dynamicsProbe','GET','/api/dynamics-runs/{runId}/probe?nodes={nodes}'],
  ['thermoStatus','GET','/api/thermo-status'], ['thermoMaterials','GET','/api/thermo-materials'], ['saveThermoMaterials','POST','/api/thermo-materials'], ['thermo','POST','/api/thermo-runs'],
  ['thermoSummary','GET','/api/thermo-runs/{runId}'], ['thermoFrame','GET','/api/thermo-runs/{runId}/frames/{index}'],
  ['studyMaterials','GET','/api/study-materials'], ['studyMaterialLibrary','GET','/api/study-materials/{module}'], ['saveStudyMaterials','POST','/api/study-materials/{module}'],
  ['studyLinks','GET','/api/study-links'], ['study','POST','/api/studies/{module}/runs'], ['studySummary','GET','/api/studies/{module}/runs/{runId}'],
  ['studyFrame','GET','/api/studies/{module}/runs/{runId}/frames/{index}'], ['studyMask','GET','/api/studies/{module}/runs/{runId}/masks/{index}'],
  ['studyProbe','GET','/api/studies/{module}/runs/{runId}/probe?nodes={nodes}'], ['studyInput','GET','/api/studies/{module}/runs/{runId}/input'],
  ['thermoProbe','GET','/api/thermo-runs/{runId}/probe?nodes={nodes}'], ['thermoInput','GET','/api/thermo-runs/{runId}/input'],
  // Run control for every module listed in runControl.modules.
  ['specialtyRuns','GET','/api/specialty-runs'], ['specialtyPauseAll','POST','/api/specialty-runs/pause'],
  ['specialtyResumeAll','POST','/api/specialty-runs/resume'], ['specialtyRun','GET','/api/specialty-runs/{runId}'],
  ['specialtyPause','POST','/api/specialty-runs/{runId}/pause'], ['specialtyResume','POST','/api/specialty-runs/{runId}/resume'],
  ['specialtyCancel','POST','/api/specialty-runs/{runId}/cancel'], ['specialtyEvents','GET','/api/specialty-runs/{runId}/events'],
  ['specialtyResult','GET','/api/specialty-runs/{runId}/result'],
  ['checkpoints','GET','/api/checkpoints'], ['deleteCheckpoint','DELETE','/api/checkpoints/{key}'],
  ['headlessSession','POST','/api/automation/session'], ['closeHeadlessSession','DELETE','/api/automation/session']
].map(([name,method,path])=>({name,method,path}));
// How callers drive long calculations through the run-control operations.
const runControl = {
  modules: {deformation:'/api/deformation-runs', blast2d:'/api/blast-runs', blast3d:'/api/blast3d-runs', fsi:'/api/fsi-runs', dynamics:'/api/dynamics-runs', thermo:'/api/thermo-runs',
    ...Object.fromEntries(studyModules.map(id=>[id,`/api/studies/${id}/runs`]))},
  modes: {
    wait: 'plain POST; the JSON response arrives when the run ends; header X-Specialty-Run-Id names the run',
    stream: 'Accept: application/x-ndjson; progress / run-state lines, then one result or error line',
    detach: 'X-Tensora-Detach: 1 (or ?detach=1); 202 with runId and links at once, the run keeps going without the connection'
  },
  headers: {
    'X-Tensora-Resume': 'ask (409 with the stored checkpoint) | continue (use it, or start fresh when there is none) | fresh (discard it)',
    'X-Tensora-Run-Label': 'URI-encoded name shown for the run and its checkpoint',
    'X-Tensora-Detach': '1 to start the run in the background'
  },
  states: ['running','pausing','paused','finished','failed','cancelled'],
  finishedRunsKeptMs: 2*60*60*1000
};
// Linear static analyses answer directly: no progress stream, pause or background mode.
const staticModules = {static2d:'/api/calculation-runs', static3d:'/api/solid3d/solve'};
const features = ['run-list','pause','resume','pause-all','cancel','detach','events','result','checkpoints'];
let engine=null, starting=null;
function closeEngine() {
  const hadEngine = Boolean(engine);
  if (engine?.child) {
    const child = engine.child;
    engine = null;
    try { child.kill(); } catch { /* already exited */ }
  }
  return hadEngine;
}
process.once('exit', () => { closeEngine(); });

async function localJson(url, method='GET') {
  const response = await fetch(url, {method,signal:AbortSignal.timeout(2500), redirect:'error'});
  const data = await response.json();
  if (!response.ok) throw Error(data.message || `HTTP ${response.status}`);
  return data;
}

async function discovery(request, response, pathname, serverMeta = {}) {
  const servicePort = request.socket.localPort;
  const serviceUrl = `http://127.0.0.1:${servicePort}/`;
  const send = (status, data) => {
    response.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    response.end(JSON.stringify(data));
  };
  const host = request.headers.host;
  // Session creation discloses a control handle. Only native loopback
  // clients can discover it, independently of CORS on the ordinary solver APIs.
  if (![ `127.0.0.1:${servicePort}`, `localhost:${servicePort}` ].includes(host) ||
      request.headers.origin !== undefined || request.headers['sec-fetch-site'] !== undefined) {
    send(403, {error:'local_client_required'}); return;
  }
  const session=pathname.endsWith('/session');
  if (!session && request.method !== 'GET') {
    response.setHeader('Allow','GET'); send(405, {error:'method_not_allowed'}); return;
  }
  if (session && !['POST','DELETE'].includes(request.method)) {
    response.setHeader('Allow','POST, DELETE'); send(405, {error:'method_not_allowed'}); return;
  }
  const profile=process.env.TENSORA_HEADLESS_PROFILE, binary=process.env.TENSORA_HEADLESS_BROWSER;
  const instance=serverMeta.instance || process.env.TENSORA_INSTANCE || (profile ? 'default' : 'desktop');
  const strictPort=serverMeta.strictPort !== undefined ? Boolean(serverMeta.strictPort) : process.env.TENSORA_STRICT_PORT==='1';
  const info = {application:'TENSORA', apiVersion:1, installationId, serviceUrl, port:servicePort, pid:process.pid,
    instance, strictPort,
    ...(serverMeta.requestedPort !== undefined ? {requestedPort: serverMeta.requestedPort, portFallbackUsed: serverMeta.requestedPort !== 0 && servicePort !== serverMeta.requestedPort} : {}),
    ...(serverMeta.maxPortAttempts !== undefined ? {maxPortAttempts: serverMeta.maxPortAttempts} : {}),
    headless:Boolean(profile)};
  if (!session) {
    send(200,{...info,ready:true,engineRunning:Boolean(engine),features,operations,runControl}); return;
  }
  if (request.method === 'DELETE') {
    const hadEngine = closeEngine();
    send(200,{...info,ready:true,closed:hadEngine,engineRunning:false}); return;
  }
  if (!profile || !binary) {
    send(503,{...info,ready:false,error:'headless_engine_unavailable',message:'完整工作区会话需要后台启动器和 Chromium 运行时。'}); return;
  }
  try {
    starting ??= openSession(profile,binary,serviceUrl).finally(()=>{starting=null;});
    send(200,{...info,ready:true,protocol:'cdp',...await starting});
  } catch(error) {
    response.setHeader('Retry-After','1');
    send(503,{...info,ready:false,error:'headless_not_ready',message:error.message});
  }
}

async function openSession(profile,binary,serviceUrl) {
  const portFile=path.join(profile,'DevToolsActivePort');
  if (!engine) {
    await fs.mkdir(profile,{recursive:true});
    await fs.rm(portFile,{force:true});
    const child=spawn(binary,['--headless=new','--no-first-run','--no-default-browser-check',
      ...(process.env.TENSORA_HEADLESS_WARP==='1'?['--use-gl=angle','--use-angle=d3d11-warp']:[]),
      '--disable-background-networking','--window-size=1600,1000','--remote-debugging-address=127.0.0.1',
      '--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],
      {windowsHide:true,stdio:'ignore'});
    engine={child,target:null};
    const release=()=>{if(engine?.child===child)engine=null;};
    child.once('exit',release); child.once('error',release);
  }
  const deadline=Date.now()+15000;
  const owner=engine;
  while (engine===owner && Date.now()<deadline) {
    const result=await readSession(portFile,serviceUrl,owner);
    if(result)return result;
    await delay(150);
  }
  throw Error(engine?'无头工作区尚未就绪，请稍后重试。':'无头引擎启动失败或已退出。');
}

async function readSession(portFile,serviceUrl,owner) {
  try {
    const lines = (await fs.readFile(portFile,'utf8')).trim().split(/\r?\n/);
    const port = Number(lines[0]);
    if (!Number.isInteger(port) || port<1 || port>65535 || !browserPath.test(lines[1] || '')) throw Error();
    const address = `127.0.0.1:${port}`;
    const [version, targets] = await Promise.all([
      localJson(`http://${address}/json/version`), localJson(`http://${address}/json/list`)
    ]);
    // A previous process may have left its port file behind. Verify both the
    // browser instance and the page belonging to this installation's server.
    if (version.webSocketDebuggerUrl !== `ws://${address}${lines[1]}`) throw Error();
    const pages = targets.filter(t => t.type==='page' && t.title==='TENSORA' && t.url.split(/[?#]/,1)[0]===serviceUrl &&
      targetId.test(t.id) && t.webSocketDebuggerUrl===`ws://${address}/devtools/page/${t.id}`)
      .map(t=>({id:t.id, url:t.url, title:t.title, webSocketUrl:t.webSocketDebuggerUrl}));
    if (!pages.length) {
      // Create the application target after Chromium accepts connections. The
      // initial command-line URL on a cold profile may still be about:blank.
      const pending=targets.find(t=>t.id===owner.target);
      if (!pending || owner.loaded) {
        const target=await localJson(`http://${address}/json/new?${encodeURIComponent(serviceUrl)}`,'PUT');
        owner.target=target.id;
        owner.loaded=false;
      }
      return null;
    }
    owner.loaded=true;
    return {browserUrl:`http://${address}`, browserWebSocketUrl:version.webSocketDebuggerUrl, pages};
  } catch { return null; }
}

// Native clients can discover this installation without guessing the HTTP port.
function stateRoot() {
  return path.join(process.env.LOCALAPPDATA || '', 'FemDesktop', installationId);
}

async function queryPort(port, {requireHeadless=true, verifyInstallation=true}={}) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('桌面服务端口无效。');
  const info = await localJson(`http://127.0.0.1:${port}/api/automation`);
  if (info.application !== 'TENSORA' || info.ready !== true) throw Error('目标端口不是有效的 TENSORA 服务。');
  if (verifyInstallation && info.installationId !== installationId) throw Error('未找到此安装目录的后台服务。');
  if (requireHeadless && !info.headless) throw Error('目标端口运行的不是后台模式服务。');
  return info;
}

async function detect(options={}) {
  if (options.url) {
    const parsed = new URL(options.url);
    if (parsed.protocol !== 'http:') throw Error('仅支持 http:// 本机服务地址。');
    if (!['127.0.0.1','localhost'].includes(parsed.hostname)) throw Error('仅允许连接本机环回地址（127.0.0.1 / localhost）。');
    const port = Number(parsed.port || 80);
    return queryPort(port, {requireHeadless:false, verifyInstallation:false});
  }
  if (options.port != null) {
    return queryPort(options.port, {requireHeadless:false, verifyInstallation:false});
  }
  if (options.all) {
    const root = stateRoot();
    const candidates = [{label:'desktop', file:path.join(root,'port.txt'), requireHeadless:false}];
    const entries = await fs.readdir(root, {withFileTypes:true}).catch(()=>[]);
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name === 'Headless' || entry.name.startsWith('Headless-'))
        candidates.push({label:entry.name, file:path.join(root,entry.name,'port.txt'), requireHeadless:true});
      else if (entry.name.startsWith('Desktop-'))
        candidates.push({label:entry.name, file:path.join(root,entry.name,'port.txt'), requireHeadless:false});
    }
    const instances = [];
    for (const item of candidates) {
      try {
        const port = Number((await fs.readFile(item.file,'utf8')).trim());
        const info = await queryPort(port, {requireHeadless:item.requireHeadless, verifyInstallation:true});
        instances.push({stateFolder:item.label, ...info});
      } catch { /* stopped or stale port.txt */ }
    }
    return {application:'TENSORA', installationId, count:instances.length, instances};
  }
  let portFile;
  const requireHeadless = !options.desktop;
  if (options.desktop) {
    portFile = options.instance ? path.join(stateRoot(), `Desktop-${options.instance}`, 'port.txt') : path.join(stateRoot(), 'port.txt');
  } else if (options.instance) {
    portFile = path.join(stateRoot(), `Headless-${options.instance}`, 'port.txt');
  } else {
    portFile = path.join(stateRoot(), 'Headless', 'port.txt');
  }
  const port = Number((await fs.readFile(portFile,'utf8')).trim());
  return queryPort(port, {requireHeadless, verifyInstallation:true});
}

function parseCliArgs(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i++) {
    let arg = argv[i], inline = null;
    const eq = arg.indexOf('=');
    if (arg.startsWith('--') && eq > 2) { inline = arg.slice(eq + 1); arg = arg.slice(0, eq); }
    const next = flag => { if (inline !== null) return inline; if (i + 1 >= argv.length) throw Error(`参数 ${flag} 缺少取值。`); return argv[++i]; };
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--all') options.all = true;
    else if (arg === '--desktop') options.desktop = true;
    else if (arg === '--url-only') options.urlOnly = true;
    else if (arg === '--port-only') options.portOnly = true;
    else if (arg === '--instance') {
      const name = next('--instance');
      if (!instanceNamePattern.test(name)) throw Error(`实例名无效：${name}`);
      options.instance = name;
    } else if (arg === '--port' || arg === '-p') {
      const p = Number(next(arg));
      if (!Number.isInteger(p) || p < 1 || p > 65535) throw Error(`端口无效：${p}`);
      options.port = p;
    } else if (arg === '--url') {
      options.url = next('--url');
    } else if (arg === '--run') {
      const module = next(arg);
      if (!runControl.modules[module] && !staticModules[module]) throw Error(`未知的计算模块：${module}（可用：${[...Object.keys(staticModules), ...Object.keys(runControl.modules)].join('、')}）。`);
      setCommand(options, {action:'run', target:module});
    } else if (arg === '--input' || arg === '--output' || arg === '--label') {
      options[arg.slice(2)] = next(arg);
    } else if (arg === '--detach') {
      options.detach = true;
    } else if (arg === '--runs' || arg === '--checkpoints' || arg === '--status') {
      setCommand(options, {action:arg.slice(2)});
    } else if (['--pause','--resume','--cancel','--result'].includes(arg)) {
      const target = next(arg).toLowerCase();
      const all = target === 'all' && (arg === '--pause' || arg === '--resume');
      if (!all && !runIdPattern.test(target)) throw Error(`计算任务编号无效：${target}`);
      setCommand(options, {action:arg.slice(2), target});
    } else throw Error(`未知参数：${argv[i]}`);
  }
  const running = options.command?.action === 'run';
  if (running && !options.input) throw Error('--run 需要用 --input 指定请求文件（JSON，- 表示标准输入）。');
  if (!running && ['input','label','detach'].some(key => options[key] !== undefined)) throw Error('--input、--label 和 --detach 只用于 --run。');
  if (options.output !== undefined && !running && options.command?.action !== 'result') throw Error('--output 只用于 --run 和 --result。');
  if (running && options.detach && (staticModules[options.command.target] || options.output !== undefined)) throw Error('静力计算和 --output 不能与 --detach 同时使用。');
  if (options.command && (options.all || options.urlOnly || options.portOnly)) throw Error('任务控制命令不能与 --all、--url-only 或 --port-only 同时使用。');
  return options;
}
const runIdPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
function setCommand(options, command) {
  if (options.command) throw Error('一次只能执行一个任务控制命令。');
  options.command = command;
}

// Submits one calculation from a request file and follows it to the end. Progress
// goes to stderr (one JSON line per whole percent), the result to stdout or --output.
async function submitRun(serviceUrl, module, {input, detach = false, label = ''}, onProgress = () => {}) {
  let text;
  if (input === '-') { const parts = []; for await (const part of process.stdin) parts.push(part); text = Buffer.concat(parts).toString('utf8'); }
  else text = await fs.readFile(input, 'utf8');
  text = text.replace(/^\uFEFF/, '');
  try { JSON.parse(text); } catch { throw Error(`请求文件不是有效的 JSON：${input}`); }
  const direct = staticModules[module];
  const response = await fetch(new URL(direct || runControl.modules[module], serviceUrl), {method:'POST', body:text, redirect:'error', headers:{
    'Content-Type':'application/json', ...(direct ? {} : detach ? {'X-Tensora-Detach':'1'} : {Accept:'application/x-ndjson'}),
    ...(label ? {'X-Tensora-Run-Label':encodeURIComponent(label)} : {})}});
  if (direct || detach || !response.ok) {
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Error(data.error || data.stderr || `HTTP ${response.status}`);
    return data;
  }
  let pending = '', outcome = null, percent = -1;
  const decoder = new TextDecoder();
  const consume = line => {
    if (!line.trim()) return;
    const message = JSON.parse(line);
    if (message.type === 'result' || message.type === 'error') outcome = message;
    else if (message.type === 'progress') {
      const now = Math.floor((message.fraction || 0) * 100);
      if (now !== percent || message.phase !== consume.phase) { percent = now; consume.phase = message.phase; onProgress({phase:message.phase, percent:now, elapsedMs:message.elapsedMs}); }
    }
  };
  for await (const chunk of response.body) {
    const lines = (pending + decoder.decode(chunk, {stream:true})).split('\n');
    pending = lines.pop();
    lines.forEach(consume);
  }
  consume(pending + decoder.decode());
  if (!outcome) throw Error('计算进度连接中断。');
  if (outcome.type === 'error') throw Error(outcome.error);
  return outcome.result ?? outcome.history;
}

// Run-control commands of the CLI. Exit code of --result: 0 finished, 2 still running, 1 failed or cancelled.
async function runCommand(serviceUrl, {action, target}) {
  const call = async (method, pathname, timeoutMs = 15000) => {
    const response = await fetch(new URL(pathname, serviceUrl), {method, signal:AbortSignal.timeout(timeoutMs), redirect:'error'});
    const text = await response.text();
    const data = text ? JSON.parse(text) : {ok:response.ok};
    if (!response.ok) throw Error(data.error || `HTTP ${response.status}`);
    return {status:response.status, data};
  };
  const root = '/api/specialty-runs';
  // Pausing waits for the solver's restart file, which can take a while for large models.
  if (action === 'status') return {output:(await call('GET', '/api/server-info')).data};
  if (action === 'runs') return {output:(await call('GET', root)).data};
  if (action === 'checkpoints') return {output:(await call('GET', '/api/checkpoints')).data};
  if (action === 'pause' || action === 'resume')
    return {output:(await call('POST', target === 'all' ? `${root}/${action}` : `${root}/${target}/${action}`, 600000)).data};
  if (action === 'cancel') { await call('POST', `${root}/${target}/cancel`); return {output:{ok:true, runId:target, cancelled:true}}; }
  const {status, data} = await call('GET', `${root}/${target}/result`);
  return {output:data, exitCode:status === 202 ? 2 : data.ok ? 0 : 1};
}

if (require.main === module) {
  (async () => {
    const options = parseCliArgs(process.argv.slice(2));
    if (options.help) {
      console.log([
        '用法: node automation-api.js [选项]',
        '  （无参数）             发现本安装目录默认后台实例（Headless/port.txt）并输出 JSON',
        '  --instance <名称>      发现指定命名实例（配合 TENSORA.exe --instance <名称>）',
        '  --desktop              发现桌面窗口模式实例',
        '  --port <N> / -p <N>    直接探测本机指定端口上的 TENSORA 服务',
        '  --url <URL>            直接探测指定本机服务 URL',
        '  --all                  扫描并列出本安装目录所有在线的桌面与后台实例',
        '  --url-only             仅输出服务根地址（便于脚本赋值）',
        '  --port-only            仅输出端口号',
        '  --status               输出服务状态：端口来源、运行时间、各求解器是否就绪、正在进行的任务数',
        '提交计算（可与 --instance / --desktop / --port / --url 组合）：',
        '  --run <模块> --input <请求.json> [--output <结果.json>] [--label <名称>] [--detach]',
        '                         请求内容与对应 HTTP 接口相同；进度写到标准错误，结果写到标准输出或 --output；',
        '                         --detach 立即返回任务号，计算留在后台。',
        `                         模块：${[...Object.keys(staticModules), ...Object.keys(runControl.modules)].join(' ')}`,
        '计算任务控制（可与 --instance / --desktop / --port / --url 组合）：',
        '  --runs                 列出正在进行和最近在后台完成的计算任务',
        '  --pause <任务号|all>   暂停一个或全部计算（能写检查点的求解器会先写检查点）',
        '  --resume <任务号|all>  继续一个或全部已暂停的计算',
        '  --cancel <任务号>      取消计算并丢弃其暂停检查点',
        '  --result <任务号>      读取后台计算的结果（退出码 0 完成、2 仍在计算、1 失败或已取消）',
        '  --checkpoints          列出关闭软件后保留的暂停检查点'
      ].join('\n'));
      return;
    }
    const info = await detect(options);
    if (options.command?.action === 'run') {
      let result;
      try { result = await submitRun(info.serviceUrl, options.command.target, options, progress => console.error(JSON.stringify(progress))); }
      catch (error) { console.error(JSON.stringify({ready:true,error:'run_failed',message:error.message})); process.exitCode = 1; return; }
      if (options.output !== undefined) {
        await fs.writeFile(options.output, JSON.stringify(result));
        console.log(JSON.stringify({ok:true, module:options.command.target, output:path.resolve(options.output), runId:result?.runId, completed:result?.completed !== false}));
      } else console.log(JSON.stringify(result));
      if (result?.completed === false) process.exitCode = 1;
      return;
    }
    if (options.command) {
      const {output, exitCode = 0} = await runCommand(info.serviceUrl, options.command);
      if (options.output !== undefined && exitCode === 0) {
        await fs.writeFile(options.output, JSON.stringify(output.result ?? output));
        console.log(JSON.stringify({ok:true, runId:options.command.target, output:path.resolve(options.output)}));
        return;
      }
      console.log(JSON.stringify(output));
      process.exitCode = exitCode;
      return;
    }
    if (options.urlOnly && info.serviceUrl) console.log(info.serviceUrl);
    else if (options.portOnly && info.port) console.log(String(info.port));
    else console.log(JSON.stringify(info));
  })().catch(error => {
    console.error(JSON.stringify({ready:false,error:'discovery_failed',message:error.message}));
    process.exitCode = 1;
  });
}
module.exports = {discovery, detect, parseCliArgs, runCommand, submitRun, closeEngine, operations, runControl, features};
