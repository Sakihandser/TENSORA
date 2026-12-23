/*
  本地开发服务器。
  功能：
  1. 提供 index.html、CSS、前端脚本、材料文件等静态资源。
  2. 提供 /api/materials 读写接口，让浏览器页面可以把材料库保存回项目文件夹。
  3. 通过 /api/calculation-runs 使用二进制管道把结构化模型直接交给 C++ 核心并接收结果。
  4. 提供 /api/calculation-models 作为用户主动导出纯文本计算输入的兼容接口。
  5. 启动时同步生成 materials/materials.js，保证直接打开静态文件时也能读取内嵌材料库。

  这里没有使用 Express 等框架，而是采用 Node.js 内置 http 模块。
  算法思路是“路由分发 + 白名单式静态文件路径校验”：先判断是否命中材料 API，
  其余请求再映射到项目目录下的安全文件路径，防止 ../ 这类路径穿越访问项目外文件。
  端口规则、已保存的端口设置和本机访问校验见 service-control.js。
*/
// Must load before the runners: it wraps child_process.spawn to track solver processes per run.
const RunControl = require("./run-control");
const ServiceControl = require("./service-control");
const http = require("node:http");
const { spawn } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs/promises");
const { Readable } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const path = require("node:path");
const { resolveCpuThreads, threadedEnvironment } = require("./cpu-threads");
const { encodeCalculationModelBinary, decodeCalculationResultBinary } = require("./calculation-ipc");
const {runOpenCourantBlast,serveBlastHistory}=require("./blast-runner");
const {runDeformation}=require('./deformation-runner');
// ------------------------------------------------------- specialty calculations
// Every calculation request (deformation, 2D / 3D blast, FSI, dynamics) is
// registered as a run: it can be listed, paused, continued and cancelled through
// /api/specialty-runs whether the caller
//  - streams progress (Accept: application/x-ndjson),
//  - waits for the plain JSON response, or
//  - detaches (X-Tensora-Detach: 1 or ?detach=1): 202 with the run id at once; the
//    run then continues without the connection, /events re-attaches to its progress
//    and /result returns the outcome (kept for SETTLED_KEEP_MS).
const activeSpecialtyRuns=new Map();
const settledSpecialtyRuns=new Map();
const SETTLED_KEEP_MS=2*60*60*1000,SETTLED_KEEP_COUNT=16;
const SINGLE_RUN_MODULES={
  blast3d:'已有三维爆破任务正在计算，请等待其完成或取消。',
  fsi:'已有流固耦合任务正在计算，请等待其完成或取消。',
  dynamics:'已有动力学任务正在计算，请等待其完成或取消。',
  thermo:'已有热力耦合任务正在计算，请等待其完成或取消。'};
const runningByModule={blast3d:0,fsi:0,dynamics:0,thermo:0};

function wantsDetach(request,requestUrl){
  return /^(1|true|yes)$/i.test(String(request.headers['x-tensora-detach']??requestUrl.searchParams.get('detach')??''));
}
function specialtyRunLinks(id){
  const root=`/api/specialty-runs/${id}`;
  return {runId:id,statusUrl:root,eventsUrl:root+'/events',resultUrl:root+'/result',
    pauseUrl:root+'/pause',resumeUrl:root+'/resume',cancelUrl:root+'/cancel'};
}
// Scalar progress fields only (phase, fraction, time, elapsed / remaining time).
function progressSnapshot(message){
  const snapshot={};
  for(const [key,value] of Object.entries(message))
    if(key!=='type'&&(value===null||['number','string','boolean'].includes(typeof value)))snapshot[key]=value;
  return snapshot;
}
function specialtyRunInfo(entry){
  return {...(entry.final||entry.run.info()),mode:entry.mode,...(entry.finishedAt?{finishedAt:entry.finishedAt}:{})};
}
function findSpecialtyRun(id){
  pruneSettledRuns();
  return activeSpecialtyRuns.get(id)||settledSpecialtyRuns.get(id)||null;
}
function pruneSettledRuns(){
  const limit=Date.now()-SETTLED_KEEP_MS;
  for(const [id,entry] of settledSpecialtyRuns)
    if(entry.settledAt<limit||settledSpecialtyRuns.size>SETTLED_KEEP_COUNT)settledSpecialtyRuns.delete(id);
}
function openSpecialtyRun({module,plan,controller,mode,response}){
  const id=randomUUID();
  const entry={id,module,mode,controller,listeners:new Set(),outcome:null,result:undefined,error:null,final:null,finishedAt:null};
  entry.emit=message=>{
    if(message.type==='progress')entry.run.progress=progressSnapshot(message);
    if(message.type==='result'||message.type==='error')entry.outcome=message;
    if(mode==='stream'&&!response.destroyed)response.write(JSON.stringify(message)+'\n');
    for(const listener of [...entry.listeners])listener(message);
  };
  entry.run=RunControl.begin({id,module,key:plan.key,resume:plan.resume,label:plan.label,signal:controller.signal,emit:entry.emit});
  activeSpecialtyRuns.set(id,entry);
  return entry;
}
// Idempotent; readers of a run whose outcome is known await it so they never see
// a half-finished state.
function settleSpecialtyRun(entry){
  entry.settling??=(async()=>{
    await RunControl.finish(entry.run);
    activeSpecialtyRuns.delete(entry.id);
    const state=entry.run.discarded?'cancelled':entry.outcome?.type==='result'?'finished':'failed';
    // After the end only a checkpoint kept for a later continuation is reported.
    const kept=RunControl.keepsCheckpoint(entry.run);
    entry.final={...entry.run.info(),state,durable:kept,...(kept?{}:{checkpoint:null})};
    entry.finishedAt=new Date().toISOString();
    entry.settledAt=Date.now();
    // A monitor attached through /events ends with the outcome line.
    for(const listener of [...entry.listeners])listener(entry.outcome||{type:'error',error:'计算已结束。'});
    if(entry.mode==='detached'){settledSpecialtyRuns.set(entry.id,entry);pruneSettledRuns();}
  })();
  return entry.settling;
}
// Runs one calculation request. `execute(payload,{signal,onProgress})` calls the runner.
async function serveSpecialtyRun(request,response,requestUrl,module,execute,{resultField='result'}={}){
  if(request.method!=='POST'){sendJson(response,405,{ok:false,error:'Method not allowed'});return;}
  const streaming=request.headers.accept==='application/x-ndjson';
  const mode=streaming?'stream':wantsDetach(request,requestUrl)?'detached':'wait';
  const controller=new AbortController();
  // Closing the connection cancels a streaming or waiting run. A detached run has
  // already been answered (writableEnded) and keeps going.
  response.once('close',()=>{if(!response.writableEnded)controller.abort();});
  let entry=null,counted=false;
  try{
    if(SINGLE_RUN_MODULES[module]){
      if(runningByModule[module]>=1)throw Error(SINGLE_RUN_MODULES[module]);
      runningByModule[module]++;counted=true;
    }
    // A conforming damage mesh can exceed the ordinary 50 MB model upload.
    const payload=await readJson(request,256*1024*1024);
    payload.settings??={};
    if([payload.settings,payload.solid??payload.model].some(part=>!part||typeof part!=='object'))throw Error('请求缺少计算模型（model 或 solid）或计算设置（settings）。');
    const plan=await specialtyRunPlan(request,response,module,payload);
    if(!plan)return;
    if(response.destroyed)controller.abort();
    controller.signal.throwIfAborted();
    entry=openSpecialtyRun({module,plan,controller,mode,response});
    response.setHeader('X-Specialty-Run-Id',entry.id);
    if(mode==='stream'){
      response.writeHead(200,{...CORS_HEADERS,'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store'});
      response.flushHeaders();
    }else if(mode==='detached')sendJson(response,202,{ok:true,...specialtyRunLinks(entry.id),...specialtyRunInfo(entry)});
    if(plan.resume)entry.emit({type:'run-state',state:'running',continuedFrom:plan.resume.time});
    const result=await RunControl.within(entry.run,()=>execute(payload,{signal:controller.signal,
      onProgress:progress=>entry.emit({type:'progress',...progress})}));
    entry.result=result;
    entry.emit({type:'result',[resultField]:result});
    if(mode==='stream')response.end();
    else if(mode==='wait'&&!response.destroyed)sendJson(response,200,result);
  }catch(error){
    if(entry){entry.error=error.message;entry.emit({type:'error',error:error.message});}
    if(mode==='detached'&&entry){/* reported by /result and /events */}
    else if(!response.destroyed){
      if(response.headersSent)response.end();
      else sendJson(response,error.statusCode||400,{ok:false,error:error.message});
    }
  }finally{
    if(counted)runningByModule[module]--;
    if(entry)await settleSpecialtyRun(entry);
  }
}
// NDJSON monitor of a run: its state, the latest progress, then live messages up
// to the result or error line.
function streamSpecialtyEvents(response,entry){
  response.writeHead(200,{...CORS_HEADERS,'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store','X-Specialty-Run-Id':entry.id});
  const write=message=>{if(!response.destroyed)response.write(JSON.stringify(message)+'\n');};
  write({type:'run-state',...specialtyRunInfo(entry)});
  if(entry.final){write(entry.outcome||{type:'error',error:entry.error||'计算已结束。'});response.end();return;}
  if(entry.run.progress)write({type:'progress',...entry.run.progress});
  const listener=message=>{
    write(message);
    if(message.type==='result'||message.type==='error'){entry.listeners.delete(listener);response.end();}
  };
  entry.listeners.add(listener);
  response.once('close',()=>entry.listeners.delete(listener));
}
function sendSpecialtyResult(response,entry){
  const info=specialtyRunInfo(entry);
  if(!entry.final){sendJson(response,202,{ok:true,...info});return;}
  sendJson(response,200,{...info,ok:info.state==='finished',
    ...(entry.result!==undefined?{result:entry.result}:{}),...(entry.error?{error:entry.error}:{})});
}
// Header X-Tensora-Resume (ask / continue / fresh) decides whether a stored pause
// checkpoint of the same model and settings is used. On "ask" with a checkpoint the
// request is answered with 409 so the caller can choose.
async function specialtyRunPlan(request,response,module,payload){
  const plan=await RunControl.resolveResume(module,payload,request.headers['x-tensora-resume']);
  if(plan.conflict){sendJson(response,409,{ok:false,code:'checkpoint',checkpoint:plan.conflict});return null;}
  // Model name shown in the list of stored checkpoints (URI-encoded by the page).
  let label='';
  try{label=decodeURIComponent(String(request.headers['x-tensora-run-label']||'')).replace(/[\u0000-\u001f]/g,' ').trim().slice(0,120);}catch{/* malformed */}
  return {...plan,label};
}
const {runMazars}=require('./aster-deformation-runner');
const {runCrackBand}=require('./oofem-fracture-runner');
const {runOpenCourantDeformation}=require('./opencourant-deformation-runner');
const {validateStaticRestraints}=require('./static-restraints');
const {normalizeLibraryCard}=require('./deformation-settings');
const {runFracture}=require('./fracture-runner');
const solid3d=require('./solid3d');
const { SOLID_MODEL_BYTES_LIMIT, solidMeshJson }=require('./src/core/solid3d-mesh-io.js');
const Blast3dCards=require('./blast3d-cards');
const blast3d=require('./blast3d-runner');
const fsi=require('./fsi-runner');
const dynamics=require('./dynamics-runner');
const thermo=require('./thermo-runner');
const studies=require('./studies/runner');
const cadImport=require('./cad-import');
const examples=require('./examples/library');
const studyCards=require('./studies/material-store');
const StudyMaterials=require('./studies/material-library');
const {LIBRARY_IDS:STUDY_LIBRARY_IDS}=require('./studies/registry');
for(const {id,name} of require('./studies/registry').MODULES){
  runningByModule[id]=0;
  SINGLE_RUN_MODULES[id]=`已有“${name[0]}”任务正在计算，请等待其完成或取消。`;
}

// 项目根目录、材料库文件位置，以及用户可选生成的计算 TXT 目录。
const ROOT = __dirname;
const drawingRecoveryStore = require("./drawing-recovery-store").createDrawingRecoveryStore(process.env.TENSORA_RECOVERY_DIR || path.join(ROOT,"calculation-data","recovery"));
const explosiveStore=require("./explosive-store").createExplosiveStore(path.join(ROOT,"explosives"));
const gasStore=require("./explosive-store").createParameterStore(path.join(ROOT,"gases"),require("./gas-library").normalize);
const fluidStore=require("./explosive-store").createParameterStore(path.join(ROOT,"fluids"),require("./fluid-library").normalize);
const THERMALS_DIR=path.join(ROOT,"thermals");
const thermoStore=require("./explosive-store").createParameterStore(THERMALS_DIR,require("./thermo-library").normalize);
async function writeThermoLibraryJs(payload){
  const header="/* 自动生成的热力耦合材料库镜像文件，数据来源 thermals/library.json */\n";
  await writeMaterialFile(path.join(THERMALS_DIR,"library.js"),`${header}window.THERMO_MATERIAL_LIBRARY = ${JSON.stringify(payload,null,2)};\n`);
}
const DYNAMICS_DIR=path.join(ROOT,"dynamics");
const dynamicsStore=require("./explosive-store").createParameterStore(DYNAMICS_DIR,require("./dynamics-library").normalize);
async function writeDynamicsLibraryJs(payload){
  const header="/* 自动生成的结构动力学材料库镜像文件，数据来源 dynamics/library.json */\n";
  await writeMaterialFile(path.join(DYNAMICS_DIR,"library.js"),`${header}window.DYNAMICS_MATERIAL_LIBRARY = ${JSON.stringify(payload,null,2)};\n`);
}
const MATERIALS_DIR = path.join(ROOT, "materials");
const MATERIALS_JSON = path.join(MATERIALS_DIR, "materials.json");
const MATERIALS_JS = path.join(MATERIALS_DIR, "materials.js");
const CALCULATION_DATA_DIR = path.join(ROOT, "calculation-data");
const CALCULATION_INPUT_TXT = path.join(CALCULATION_DATA_DIR, "calculation-input.txt");
const CALCULATION_RESULT_TXT = path.join(CALCULATION_DATA_DIR, "calculation-result.txt");
const CALCULATION_CORE_DIR = path.join(ROOT, "TensoraCore");
const CALCULATION_CORE_EXECUTABLE_CANDIDATES = [
  path.join(CALCULATION_CORE_DIR, "x64", "Release", "TensoraCore.exe"),
  path.join(CALCULATION_CORE_DIR, "Release", "TensoraCore.exe"),
  path.join(CALCULATION_CORE_DIR, "x64", "Debug", "TensoraCore.exe"),
  path.join(CALCULATION_CORE_DIR, "Debug", "TensoraCore.exe"),
];
const REQUEST_BODY_LIMIT_BYTES = 50_000_000;
const CALCULATION_RUN_TIMEOUT_MS = 120_000;
const ADAPTIVE_RUN_TIMEOUT_MS = 10_000;
const CALCULATION_BINARY_RESULT_LIMIT_BYTES = 100_000_000;
const LOCAL_HOST = "127.0.0.1";
const HEADLESS_SERVICE = Boolean(process.env.TENSORA_HEADLESS_PROFILE);
// The allowed page origin itself is named per request (see handleRequest); without it these have no effect.
const CORS_HEADERS = {
  "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,X-Tensora-Detach,X-Tensora-Resume,X-Tensora-Run-Label",
  "Access-Control-Expose-Headers": "X-Specialty-Run-Id,X-Dynamics-Cycle-Fields",
};

const INSTANCE_NAME_RE = /^[A-Za-z0-9_-]{1,32}$/;
// 解析命令行与环境变量端口控制参数：CLI > 环境变量 > 默认值。
function parseServerCliArgs(argv = [], env = process.env) {
  const opts = { port: null, strictPort: false, maxPortAttempts: null, openBrowser: null, portFile: null, instance: null, allowedOrigins: null, showHelp: false };
  for (let i = 0; i < argv.length; i++) {
    let arg = argv[i], inline = null;
    const eq = arg.indexOf("=");
    if (arg.startsWith("--") && eq > 2) { inline = arg.slice(eq + 1); arg = arg.slice(0, eq); }
    const next = (flag) => {
      if (inline !== null) return inline;
      if (i + 1 >= argv.length) throw new Error(`参数 ${flag} 缺少取值`);
      return argv[++i];
    };
    if (arg === "--help" || arg === "-h") opts.showHelp = true;
    else if (arg === "--strict-port") opts.strictPort = true;
    else if (arg === "--no-open") opts.openBrowser = false;
    else if (arg === "--port" || arg === "-p") {
      const raw = next(arg), p = Number(raw);
      if (!Number.isInteger(p) || p < 0 || p > 65535) throw new Error(`端口无效：${raw}（允许 0–65535）`);
      if (ServiceControl.isUnsafePort(p)) throw new Error(`浏览器禁止访问端口 ${p}，请选择其他端口。`);
      opts.port = p;
    } else if (arg === "--port-range" || arg === "--max-port-attempts") {
      const raw = next(arg), n = Number(raw);
      if (!Number.isInteger(n) || n < 0 || n > 1000) throw new Error(`端口尝试范围无效：${raw}（允许 0–1000）`);
      opts.maxPortAttempts = n;
    } else if (arg === "--port-file") {
      const raw = next(arg).trim();
      if (!raw) throw new Error("参数 --port-file 不能为空");
      opts.portFile = raw;
    } else if (arg === "--instance") {
      const raw = next(arg).trim();
      if (!INSTANCE_NAME_RE.test(raw)) throw new Error(`实例名无效：${raw}（仅允许 1–32 位字母、数字、-、_）`);
      opts.instance = raw;
    } else if (arg === "--allow-origin") {
      opts.allowedOrigins = [...(opts.allowedOrigins || []), ...ServiceControl.parseOrigins(next(arg))];
    } else {
      throw new Error(`未知服务参数：${argv[i]}`);
    }
  }
  const envStrict = env.TENSORA_STRICT_PORT === "1" || /^(true|yes)$/i.test(String(env.TENSORA_STRICT_PORT || "").trim());
  const rawEnvPort = env.PORT !== undefined ? String(env.PORT).trim() : "";
  let envPort = null;
  if (rawEnvPort !== "") {
    const p = Number(rawEnvPort);
    if (Number.isInteger(p) && p >= 0 && p <= 65535 && !ServiceControl.isUnsafePort(p)) envPort = p;
    else if (opts.port === null && envStrict) throw new Error(`环境变量 PORT 无效：${rawEnvPort}（允许 0–65535）`);
    else if (opts.port === null) console.warn(`警告：环境变量 PORT="${rawEnvPort}" 无效，已回退到默认端口 5173。`);
  }
  const portSource = opts.port !== null ? "cli" : envPort !== null ? "env" : "default";
  const resolvedPort = opts.port !== null ? opts.port : (envPort !== null ? envPort : 5173);
  const rawEnvAttempts = env.TENSORA_PORT_ATTEMPTS !== undefined ? String(env.TENSORA_PORT_ATTEMPTS).trim() : "";
  const envNumber = rawEnvAttempts !== "" ? Number(rawEnvAttempts) : null;
  const envAttempts = Number.isInteger(envNumber) && envNumber >= 0 && envNumber <= 1000 ? envNumber : null;
  const resolvedAttempts = opts.maxPortAttempts ?? envAttempts ?? 20;
  const resolvedStrict = opts.strictPort || envStrict;
  const resolvedOpen = opts.openBrowser !== null ? opts.openBrowser : env.FEM_OPEN_BROWSER !== "0";
  const resolvedPortFile = opts.portFile || (String(env.TENSORA_PORT_FILE || "").trim() || null);
  const resolvedInstance = opts.instance || (String(env.TENSORA_INSTANCE || "").trim() || null);
  return {
    port: resolvedPort,
    portSource,
    attemptsGiven: opts.maxPortAttempts !== null || envAttempts !== null,
    strictPort: resolvedStrict,
    maxPortAttempts: resolvedStrict ? 0 : resolvedAttempts,
    openBrowser: resolvedOpen,
    portFile: resolvedPortFile,
    instance: resolvedInstance,
    allowedOrigins: opts.allowedOrigins || ServiceControl.parseOrigins(env.TENSORA_ALLOW_ORIGIN),
    showHelp: opts.showHelp,
  };
}

// Start port saved from the service page (used when no port is given explicitly).
const SERVICE_CONFIG = path.join(ROOT, "calculation-data", "service.json");
let SERVER_CLI;
try {
  SERVER_CLI = require.main === module
    ? ServiceControl.applyConfig(parseServerCliArgs(process.argv.slice(2), process.env), ServiceControl.readConfigSync(SERVICE_CONFIG), {headless: HEADLESS_SERVICE})
    : parseServerCliArgs([], process.env);
} catch (error) {
  console.error(`启动参数错误：${error.message}`);
  console.error("运行 node server.js --help 查看支持的端口控制参数。");
  process.exit(2);
}
const DEFAULT_PORT = SERVER_CLI.port;
const STRICT_PORT = SERVER_CLI.strictPort;
const MAX_PORT_ATTEMPTS = SERVER_CLI.maxPortAttempts;
const PORT_FILE = SERVER_CLI.portFile;
const SERVER_INSTANCE = SERVER_CLI.instance || (HEADLESS_SERVICE ? "default" : "desktop");
const DESKTOP_MODE = process.env.FEM_DESKTOP === "1";
const SHOULD_OPEN_BROWSER = SERVER_CLI.openBrowser;
const SERVER_STARTED_AT = Date.now();
let actualBoundPort = null;
let activeHttpServer = null;
let wrotePortFile = null;
let lastCalculationBundle = null;

// 静态文件 MIME 类型映射。浏览器依赖这些类型正确解析 HTML/CSS/JS/JSON。
const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
};

// 启动前保证材料目录和材料 JSON 存在，并把 JSON 同步写成可被 <script> 加载的 JS 文件。
async function ensureMaterialFiles() {
  await fs.mkdir(MATERIALS_DIR, { recursive: true });
  await fs.mkdir(CALCULATION_DATA_DIR, { recursive: true });
  let payload;
  try {
    payload = await readMaterialPayload();
  } catch (error) {
    // Only a missing or damaged file is replaced; a file that merely cannot be opened is left alone.
    if (error.code && error.code !== "ENOENT") throw error;
    if (error.code !== "ENOENT") {
      const kept = `${MATERIALS_JSON}.damaged-${new Date().toISOString().replace(/[:.]/g, "-")}`;
      await fs.copyFile(MATERIALS_JSON, kept);
      console.warn(`材料库文件无法读取（${error.message}）。原文件已保留为 ${path.relative(ROOT, kept)}，材料库从镜像文件恢复。`);
    }
    payload = await writeMaterialPayload(await readMaterialMirror().catch(() => ({ materials: [] })));
  }
  await writeMaterialScript(payload);
  await thermoStore.read().then(writeThermoLibraryJs).catch(()=>{});
  await dynamicsStore.read().then(writeDynamicsLibraryJs).catch(()=>{});
  await studyCards.writeMirror().catch(()=>{});
}

// materials.js holds the same data as materials.json, wrapped in one assignment.
async function readMaterialMirror() {
  const text = await fs.readFile(MATERIALS_JS, "utf8");
  return normalizeMaterialPayload(JSON.parse(text.slice(text.indexOf("=") + 1, text.lastIndexOf(";"))));
}

// 用户主动导出或开启“额外生成计算 TXT”时，覆盖写入兼容格式输入文件。
async function writeCalculationModelText(text) {
  if (!String(text || "").trim()) throw new Error("计算输入文本为空，未写入文件。");
  await fs.mkdir(CALCULATION_DATA_DIR, { recursive: true });
  const normalized = String(text || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const content = normalized.endsWith("\n") ? normalized : `${normalized}\n`;
  await fs.writeFile(CALCULATION_INPUT_TXT, content, "utf8");
  return {
    ok: true,
    savedAt: new Date().toISOString(),
    directory: "calculation-data",
    filename: "calculation-input.txt",
    path: path.relative(ROOT, CALCULATION_INPUT_TXT).replace(/\\/g, "/"),
    bytes: Buffer.byteLength(content, "utf8"),
  };
}

// 查找已编译好的 C++ 计算核心。正式计算优先使用 Release，未编译时才回退到 Debug。
async function findCalculationCoreExecutable() {
  for (const candidate of CALCULATION_CORE_EXECUTABLE_CANDIDATES) {
    try {
      await fs.access(candidate);
      return candidate;
    } catch (error) {
      // 继续尝试下一个候选路径。
    }
  }
  throw new Error("未找到已编译的 C++ 计算核心 exe，请先在 Visual Studio 中编译计算核心项目。");
}

// 通过 stdin/stdout 二进制管道运行 C++ 核心；TXT 只在用户明确开启时额外生成。
async function runCalculationCore(model, options = {}) {
  const executable = await findCalculationCoreExecutable();
  if (!model || !Array.isArray(model.nodes) || !Array.isArray(model.elements)) {
    throw new Error("计算请求缺少结构化节点或单元数据。");
  }
  const generateTextFiles = options.generateTextFiles === true;
  const threads = resolveCpuThreads(options.threads);
  const adaptiveTimeoutMs = Number(options.timeLimitMs ?? ADAPTIVE_RUN_TIMEOUT_MS);
  if (options.adaptive === true && (!Number.isInteger(adaptiveTimeoutMs) || adaptiveTimeoutMs < 100 || adaptiveTimeoutMs > 2147483000)) {
    throw new Error("自适应单轮最长耗时必须为 0.1–2147483 秒。");
  }
  validateStaticRestraints(model.nodes, model.elements);
  let inputFile = null;
  if (generateTextFiles) {
    if (!String(options.inputText || "").trim()) {
      throw new Error("已开启额外计算 TXT，但请求中没有可导出的输入文本。");
    }
    inputFile = await writeCalculationModelText(options.inputText);
    await fs.rm(CALCULATION_RESULT_TXT, { force: true });
  }

  const binaryInput = encodeCalculationModelBinary(model);
  let execution;
  try {
    execution = await executeCalculationCoreBinary(
      executable,
      binaryInput,
      generateTextFiles ? ["--binary-ipc", "--write-text"] : ["--binary-ipc"],
      options.useGpuAcceleration === true,
      options.adaptive === true ? adaptiveTimeoutMs : CALCULATION_RUN_TIMEOUT_MS,
      options.threads ? threads : undefined,
    );
  } catch (error) {
    return {
      ok: false,
      executable: path.relative(ROOT, executable).replace(/\\/g, "/"),
      stderr: error.stderr || error.message,
      exitCode: error.code ?? 1,
      timedOut: error.code === "ETIMEDOUT",
    };
  }

  if (execution.exitCode !== 0) {
    return {
      ok: false,
      executable: path.relative(ROOT, executable).replace(/\\/g, "/"),
      stderr: execution.stderr || `C++ 计算核心退出，代码 ${execution.exitCode}。`,
      exitCode: execution.exitCode,
    };
  }

  const ranAt = new Date().toISOString();
  let resultData;
  try {
    resultData = decodeCalculationResultBinary(execution.stdout, {
      modelName: model.modelName,
      generatedAt: ranAt,
      units: { displacement: model.units?.length || "model", strain: "1", stress: model.units?.elasticModulus || "Pa" },
    });
  } catch (error) {
    return {
      ok: false,
      executable: path.relative(ROOT, executable).replace(/\\/g, "/"),
      stderr: `${execution.stderr || ""}\n${error.message}`.trim(),
      exitCode: 1,
    };
  }

  const resultStats = generateTextFiles ? await fs.stat(CALCULATION_RESULT_TXT).catch(() => null) : null;
  if (generateTextFiles && !resultStats) {
    return {
      ok: false,
      executable: path.relative(ROOT, executable).replace(/\\/g, "/"),
      stderr: execution.stderr || "已请求生成 TXT，但 C++ 未生成 calculation-result.txt。",
      exitCode: 1,
    };
  }

  const response = {
    ok: true,
    ranAt,
    executable: path.relative(ROOT, executable).replace(/\\/g, "/"),
    transport: "binary-pipe",
    textFilesGenerated: generateTextFiles,
    input: generateTextFiles ? inputFile : { generated: false, transport: "binary-pipe", bytes: binaryInput.length },
    result: generateTextFiles
      ? {
          generated: true,
          directory: "calculation-data",
          filename: "calculation-result.txt",
          path: path.relative(ROOT, CALCULATION_RESULT_TXT).replace(/\\/g, "/"),
          bytes: resultStats.size,
        }
      : { generated: false, transport: "binary-pipe", bytes: execution.stdout.length },
    stderr: execution.stderr || "",
    resultData,
  };
  lastCalculationBundle = {
    ok: true,
    source: "binary-pipe-memory",
    input: response.input,
    result: response.result,
    inputData: model,
    resultData,
    ranAt,
  };
  return response;
}

// 2D blast runs on the bundled OpenCourant (+ MFEM equilibrium) solvers.
async function runBlastCore(model, inputSettings = {}, options = {}) {
  return runOpenCourantBlast(model, inputSettings, options);
}

function executeCalculationCoreBinary(executable, binaryInput, args, useGpuAcceleration = false, timeoutMs = CALCULATION_RUN_TIMEOUT_MS, threads) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, {
      cwd: ROOT,
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
      // Per-request selection overrides inherited environment without changing
      // process.env or affecting another simultaneous calculation request.
      env: {
        ...(threads === undefined ? process.env : {...threadedEnvironment(threads), FEM_THREADS:String(threads)}),
        FEM_COMPUTE: useGpuAcceleration ? "gpu" : "cpu",
      },
    });
    const stdoutChunks = [];
    const stderrChunks = [];
    let stdoutBytes = 0;
    let settled = false;
    const finishReject = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    };
    const timer = setTimeout(() => {
      child.kill();
      const error = new Error(`C++ 计算超过 ${timeoutMs} ms，已终止。`);
      error.code = "ETIMEDOUT";
      error.stderr = Buffer.concat(stderrChunks).toString("utf8");
      finishReject(error);
    }, timeoutMs);

    child.on("error", finishReject);
    child.stdout.on("data", (chunk) => {
      stdoutBytes += chunk.length;
      if (stdoutBytes > CALCULATION_BINARY_RESULT_LIMIT_BYTES) {
        child.kill();
        finishReject(new Error("C++ 二进制计算结果超过允许大小。"));
        return;
      }
      stdoutChunks.push(chunk);
    });
    child.stderr.on("data", (chunk) => stderrChunks.push(chunk));
    child.on("close", (exitCode) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        exitCode: exitCode ?? 1,
        stdout: Buffer.concat(stdoutChunks),
        stderr: Buffer.concat(stderrChunks).toString("utf8"),
      });
    });
    child.stdin.on("error", (error) => {
      if (error.code !== "EPIPE") finishReject(error);
    });
    child.stdin.end(binaryInput);
  });
}

// 优先返回本次二进制计算保存在内存中的结构化数据；没有本次结果时兼容读取旧 TXT。
async function readCalculationResultBundle() {
  if (lastCalculationBundle) {
    return lastCalculationBundle;
  }
  const [inputStats, resultStats] = await Promise.all([
    fs.stat(CALCULATION_INPUT_TXT).catch(() => null),
    fs.stat(CALCULATION_RESULT_TXT).catch(() => null),
  ]);
  if (!inputStats) {
    const error = new Error("未找到 calculation-data/calculation-input.txt。");
    error.statusCode = 404;
    throw error;
  }
  if (!resultStats) {
    const error = new Error("未找到 calculation-data/calculation-result.txt，请先完成计算。");
    error.statusCode = 404;
    throw error;
  }
  const [inputText, resultText] = await Promise.all([
    fs.readFile(CALCULATION_INPUT_TXT, "utf8"),
    fs.readFile(CALCULATION_RESULT_TXT, "utf8"),
  ]);
  return {
    ok: true,
    source: "api",
    input: {
      filename: "calculation-input.txt",
      path: path.relative(ROOT, CALCULATION_INPUT_TXT).replace(/\\/g, "/"),
      bytes: inputStats.size,
    },
    result: {
      filename: "calculation-result.txt",
      path: path.relative(ROOT, CALCULATION_RESULT_TXT).replace(/\\/g, "/"),
      bytes: resultStats.size,
    },
    inputText,
    resultText,
  };
}

// 读取材料 JSON 并进行一次归一化，避免手工编辑后的字段类型污染前端。
async function readMaterialPayload() {
  const text = await fs.readFile(MATERIALS_JSON, "utf8");
  const payload = JSON.parse(text);
  return normalizeMaterialPayload(payload);
}

// 写入材料 JSON；同一份规范化结果也同步生成 materials.js，保持两种读取方式一致。
async function writeMaterialPayload(payload) {
  const normalized = normalizeMaterialPayload(payload);
  await writeMaterialFile(MATERIALS_JSON, `${JSON.stringify(normalized, null, 2)}\n`);
  await writeMaterialScript(normalized);
  return normalized;
}

async function writeMaterialFile(target,text){
  const temporary=`${target}.${randomUUID()}.tmp`;
  try{
    await fs.writeFile(temporary,text,'utf8');
    await fs.rename(temporary,target);
  }finally{
    await fs.rm(temporary,{force:true});
  }
}

// Update one logical library at a time, while preserving edits to the other.
let materialWrite=Promise.resolve();
function updateMaterialPayload(update){
  const saved=materialWrite.then(async()=>writeMaterialPayload(update(await readMaterialPayload())));
  materialWrite=saved.catch(()=>{});
  return saved;
}

// 把材料 JSON 包装为 window.PROJECT_MATERIAL_LIBRARY，供没有 API 的静态打开方式兜底使用。
async function writeMaterialScript(payload) {
  const header = [
    "/*",
    "  自动生成的材料库镜像文件。",
    "  数据来源是 materials/materials.json；server.js 每次保存材料库时会重写本文件。",
    "  前端在无法访问 /api/materials 时，通过这个全局变量读取项目内置材料。",
    "*/",
    "",
  ].join("\n");
  await writeMaterialFile(MATERIALS_JS, `${header}window.PROJECT_MATERIAL_LIBRARY = ${JSON.stringify(payload, null, 2)};\n`);
}

// 材料载荷归一化算法：兼容数组或 { materials } 两种格式，并过滤掉没有名称的空记录。
function normalizeMaterialPayload(payload) {
  return {
    version: 1,
    updatedAt: String(payload?.updatedAt || new Date().toISOString()),
    materials: materialRows(payload).map(normalizeMaterial).filter((material) => material.name),
    deformationMaterials: Array.isArray(payload?.deformationMaterials) ? payload.deformationMaterials.map(normalizeLibraryCard) : [],
    blastMaterials: Array.isArray(payload?.blastMaterials) ? payload.blastMaterials.map(Blast3dCards.normalizeLibraryCard) : [],
  };
}

function materialRows(payload){
  return Array.isArray(payload)?payload:Array.isArray(payload?.materials)?payload.materials:[];
}

// 单条材料记录归一化：字符串去空格，数值转 number/null，颜色限定为十六进制。
const BASE_MATERIAL_CATEGORIES = new Set(["steel", "nonferrous", "concrete", "rock", "ceramic", "polymer", "heatsink"]);
function inferBaseMaterialCategory(raw) {
  if (BASE_MATERIAL_CATEGORIES.has(raw?.category)) return raw.category;
  const label = String(raw?.name || "");
  if (/散热|导热|AlN|氮化铝|FR-?4|硅片|单晶硅|石墨|TIM/i.test(label)) return "heatsink";
  if (/钢|铸铁|球墨|steel|iron/i.test(label)) return "steel";
  if (/铝|铜|黄铜|钛|镁|镍|合金|alumin|copper|brass|titan/i.test(label)) return "nonferrous";
  if (/混凝土|砂浆|水泥|石膏|concrete|mortar|gypsum/i.test(label)) return "concrete";
  if (/岩|花岗|砂岩|大理|灰岩|granite|sandstone|marble|limestone/i.test(label)) return "rock";
  if (/陶瓷|玻璃|石英|氧化铝|碳化硅|ceramic|glass|silica/i.test(label)) return "ceramic";
  if (/橡胶|塑料|高分子|聚|环氧|气凝胶|隔热|rubber|polymer|peek/i.test(label)) return "polymer";
  return "steel";
}
function normalizeMaterial(raw = {}, index = 0) {
  const now = new Date().toISOString();
  return {
    id: String(raw.id || `mat-${index + 1}`),
    name: String(raw.name || "").trim(),
    category: inferBaseMaterialCategory(raw),
    elasticModulus: nullableNumber(raw.elasticModulus),
    poissonRatio: nullableNumber(raw.poissonRatio),
    density: nullableNumber(raw.density),
    yieldStrength: nullableNumber(raw.yieldStrength),
    tensileStrength: nullableNumber(raw.tensileStrength),
    compressiveStrength: nullableNumber(raw.compressiveStrength),
    strengthCriterion: raw.strengthCriterion == null ? (Number(raw.yieldStrength)>0 ? 4 : 1) : Number(raw.strengthCriterion),
    fractureEnergy: nullableNumber(raw.fractureEnergy),
    thermalConductivity: nullableNumber(raw.thermalConductivity),
    specificHeat: nullableNumber(raw.specificHeat),
    thermalExpansion: nullableNumber(raw.thermalExpansion),
    blastConstitutive: require('./blast-materials').normalize(raw.blastConstitutive),
    deformationMaterialId: String(raw.deformationMaterialId??'').trim() || null,
    deformationMaterialIds: bindingIds(raw.deformationMaterialIds,raw.deformationMaterialId),
    blastMaterialId: String(raw.blastMaterialId??'').trim() || null,
    blastMaterialIds: bindingIds(raw.blastMaterialIds,raw.blastMaterialId),
    thermoMaterialId: String(raw.thermoMaterialId??'').trim() || null,
    thermoMaterialIds: bindingIds(raw.thermoMaterialIds,raw.thermoMaterialId),
    dynamicsMaterialId: String(raw.dynamicsMaterialId??'').trim() || null,
    dynamicsMaterialIds: bindingIds(raw.dynamicsMaterialIds,raw.dynamicsMaterialId),
    ...studyBindings(raw),
    color: normalizeColor(raw.color),
    sourceUrl: String(raw.sourceUrl || "").trim(),
    sourceUrls: Array.isArray(raw.sourceUrls) ? raw.sourceUrls.map((url) => String(url).trim()).filter(Boolean) : [],
    notes: String(raw.notes || "").trim(),
    createdAt: String(raw.createdAt || now),
    updatedAt: String(raw.updatedAt || now),
  };
}

// A base material can be bound to several cards of one specialty library (the
// same material under different constitutive laws); `active` is the card used
// for calculation and is always one of the bindings.
function bindingIds(list,active){
  const ids=Array.isArray(list)?list.map(id=>String(id??'').trim()).filter(Boolean):[];
  const current=String(active??'').trim();
  if(current&&!ids.includes(current))ids.unshift(current);
  return [...new Set(ids)];
}

// Bindings to the libraries of the study modules (<module>MaterialId / <module>MaterialIds).
function studyBindings(raw){
  const out={};
  for(const id of STUDY_LIBRARY_IDS){
    const {active,list}=StudyMaterials.bindingKeys(id);
    out[active]=String(raw[active]??'').trim()||null;
    out[list]=bindingIds(raw[list],raw[active]);
  }
  return out;
}

const MATERIAL_BINDING_LIBRARIES={
  deformation:{cards:'deformationMaterials',list:'deformationMaterialIds',active:'deformationMaterialId',missing:'找不到所选损伤变形材料卡。'},
  blast:{cards:'blastMaterials',list:'blastMaterialIds',active:'blastMaterialId',missing:'找不到所选爆破材料卡。'},
  thermo:{cards:'thermoMaterials',list:'thermoMaterialIds',active:'thermoMaterialId',missing:'找不到所选热力耦合材料卡。'},
  dynamics:{cards:'dynamicsMaterials',list:'dynamicsMaterialIds',active:'dynamicsMaterialId',missing:'找不到所选结构动力学材料卡。'},
  ...Object.fromEntries(require('./studies/registry').LIBRARIES.map(({id,name})=>[id,{cards:`${id}Materials`,...StudyMaterials.bindingKeys(id),missing:`找不到所选${name[0]}材料卡。`}])),
};

// bind / unbind / activate / deactivate one base-material ↔ specialty-card pair.
function applyMaterialBinding(current,{library,materialId,cardId,action}){
  const spec=MATERIAL_BINDING_LIBRARIES[library];
  if(!spec)throw Error('不支持的专业材料库。');
  const material=current.materials.find(entry=>entry.id===materialId);
  if(!material)throw Error('找不到所选基础材料。');
  const id=String(cardId??'').trim();
  const ids=bindingIds(material[spec.list],material[spec.active]);
  if(action==='deactivate'){
    if(!id||material[spec.active]===id)material[spec.active]=null;
  }else{
    if(!id)throw Error('请选择专业材料卡。');
    if(action==='unbind'){
      material[spec.list]=ids.filter(entry=>entry!==id);
      if(material[spec.active]===id)material[spec.active]=null;
    }else if(action==='bind'||action==='activate'){
      const cards=Array.isArray(current[spec.cards])?current[spec.cards]:[];
      if(!ids.includes(id)&&!cards.some(card=>card.id===id))throw Error(spec.missing);
      material[spec.list]=bindingIds([...ids,id]);
      if(action==='activate'||!material[spec.active])material[spec.active]=id;
    }else throw Error('未知的绑定操作。');
  }
  material[spec.list]=bindingIds(material[spec.list]??ids,material[spec.active]);
  material.updatedAt=new Date().toISOString();
  return {...current,updatedAt:material.updatedAt};
}

// 可空数值解析：允许空值保留为 null，非空值去掉逗号后转数字，并抑制浮点噪声。
function nullableNumber(value) {
  if (value === "" || value === null || value === undefined) return null;
  const number = Number(String(value).replace(/,/g, ""));
  return Number.isFinite(number) ? Math.round(number * 1000000) / 1000000 : null;
}

// 颜色字段校验：只接受 #RRGGBB，其余输入回退到默认青色。
function normalizeColor(color) {
  const value = String(color || "").trim();
  return /^#[0-9a-f]{6}$/i.test(value) ? value : "#007c89";
}

// 统一 JSON 响应格式，禁用缓存，让前端总能看到最新材料库。
function sendJson(response, statusCode, payload, {serialized=false}={}) {
  response.writeHead(statusCode, {
    ...CORS_HEADERS,
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(serialized?payload:JSON.stringify(payload));
}

function sendNoContent(response) {
  response.writeHead(204, CORS_HEADERS);
  response.end();
}

async function sendSolidMesh(response, mesh) {
  response.writeHead(200, {...CORS_HEADERS, 'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store'});
  function* chunks() {
    yield '{"ok":true,"data":';
    yield* solidMeshJson(mesh);
    yield '}';
  }
  await pipeline(Readable.from(chunks()), response);
}

// 流式读取 POST 请求体；超过限制立即中断，避免异常大请求占用内存。
async function readRequestBody(request, limitBytes) {
  return (await readRequestBytes(request, limitBytes)).toString("utf8");
}
async function readRequestBytes(request, limitBytes = REQUEST_BODY_LIMIT_BYTES) {
  // The announced length is checked first, so the answer reaches the client before it sends everything.
  if (Number(request.headers["content-length"]) > limitBytes) throw requestTooLarge(limitBytes);
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    chunks.push(chunk);
    size += chunk.length;
    if (size > limitBytes) {
      throw requestTooLarge(limitBytes);
    }
  }
  return Buffer.concat(chunks);
}
function requestTooLarge(limitBytes) {
  return Object.assign(new Error(`请求内容超过 ${Math.floor(limitBytes / 1e6)} MB 上限。`), { statusCode: 413 });
}
// Request body that has to be one JSON object.
async function readJson(request, limitBytes) {
  const text = await readRequestBody(request, limitBytes);
  let payload;
  try { payload = JSON.parse(text); } catch { throw new Error("请求内容不是有效的 JSON。"); }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("请求内容须为 JSON 对象。");
  return payload;
}

// 将 URL 路径映射到项目内文件，并用 path.relative 检查是否越过 ROOT。
function safeFilePath(requestPath) {
  let pathname;
  try {
    pathname = decodeURIComponent(String(requestPath || "/").split("?")[0]);
  } catch {
    return null;
  }
  const relativePath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  const filePath = path.normalize(path.join(ROOT, relativePath));
  const relativeFromRoot = path.relative(ROOT, filePath);
  if (relativeFromRoot.startsWith("..") || path.isAbsolute(relativeFromRoot)) {
    return null;
  }
  // Version-control and tool folders (.git and the like) are not part of the application.
  if (relativeFromRoot.split(path.sep).some((part) => part.startsWith("."))) return null;
  return filePath;
}

// 静态资源服务：通过安全路径读取文件，并根据扩展名返回合适 Content-Type。
async function serveStatic(request, response) {
  if (!["GET", "HEAD"].includes(request.method)) {
    response.setHeader("Allow", "GET, HEAD");
    sendJson(response, 405, { ok: false, error: "Method not allowed" });
    return;
  }
  const filePath = safeFilePath(request.url || "/");
  if (!filePath) {
    response.writeHead(403, { ...CORS_HEADERS, "Content-Type": "text/plain; charset=utf-8" });
    response.end("Forbidden");
    return;
  }
  try {
    const data = await fs.readFile(filePath);
    response.writeHead(200, {
      ...CORS_HEADERS,
      "Content-Type": MIME_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    response.end(data);
  } catch (error) {
    response.writeHead(404, { ...CORS_HEADERS, "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
  }
}

// 路由分发入口：材料 API 优先处理，其余请求全部交给静态文件服务。
async function handleRequest(request, response) {
  response.setHeader("X-Content-Type-Options", "nosniff");
  const access = ServiceControl.checkAccess(request, SERVER_CLI.allowedOrigins);
  if (!access.allowed) {
    sendJson(response, 403, { ok: false, error: "local_client_required", message: "服务只接受本机程序和本软件页面的访问。" });
    return;
  }
  if (access.origin) {
    response.setHeader("Access-Control-Allow-Origin", access.origin);
    response.setHeader("Access-Control-Allow-Private-Network", "true");
    response.setHeader("Vary", "Origin");
  }
  let requestUrl;
  try {
    requestUrl = new URL(request.url || "/", "http://localhost");
  } catch {
    sendJson(response, 400, { ok: false, error: "Invalid request URL" });
    return;
  }
  if(requestUrl.pathname==='/api/automation'||requestUrl.pathname==='/api/automation/session'){
    await require('./automation-api').discovery(request,response,requestUrl.pathname,{
      strictPort: STRICT_PORT,
      maxPortAttempts: MAX_PORT_ATTEMPTS,
      requestedPort: DEFAULT_PORT,
      instance: SERVER_INSTANCE,
      portFile: PORT_FILE,
    });
    return;
  }
  if (request.method === "OPTIONS") {
    sendNoContent(response);
    return;
  }
  if (requestUrl.pathname === "/api/health") {
    if (request.method !== "GET") { sendJson(response, 405, { ok: false, error: "Method not allowed" }); return; }
    const port = actualBoundPort ?? request.socket.localPort;
    sendJson(response, 200, { ok: true, application: "TENSORA", pid: process.pid, port, uptimeSec: Math.round((Date.now() - SERVER_STARTED_AT) / 1000) });
    return;
  }
  if (requestUrl.pathname === "/api/server-info") {
    if (request.method !== "GET") { sendJson(response, 405, { ok: false, error: "Method not allowed" }); return; }
    const port = actualBoundPort ?? request.socket.localPort;
    sendJson(response, 200, {
      ok: true, application: "TENSORA", pid: process.pid, host: LOCAL_HOST, port,
      requestedPort: DEFAULT_PORT,
      portFallbackUsed: DEFAULT_PORT !== 0 && port !== DEFAULT_PORT,
      portSource: SERVER_CLI.portSource,
      serviceUrl: `http://${LOCAL_HOST}:${port}/`,
      headless: HEADLESS_SERVICE, desktop: DESKTOP_MODE,
      instance: SERVER_INSTANCE,
      strictPort: STRICT_PORT, maxPortAttempts: MAX_PORT_ATTEMPTS,
      ...(PORT_FILE ? { portFile: PORT_FILE } : {}),
      uptimeSec: Math.round((Date.now() - SERVER_STARTED_AT) / 1000),
      activeRuns: { ...runningByModule, total: activeSpecialtyRuns.size,
        streaming: [...activeSpecialtyRuns.values()].filter(entry=>entry.mode==='stream').length,
        detached: [...activeSpecialtyRuns.values()].filter(entry=>entry.mode==='detached').length,
        paused: RunControl.list().filter(run=>run.state==='paused').length },
      solvers: { dynamics: dynamics.available(), blast3d: blast3d.available(), fsi: fsi.available(), thermo: thermo.available(), studies: studies.available() },
      cadImport: cadImport.status(),
    });
    return;
  }
  // Start port of the desktop window and the headless service (applies at the next start).
  if (requestUrl.pathname === "/api/service-config") {
    try {
      if (request.method === "GET") sendJson(response, 200, { ok: true, config: ServiceControl.readConfigSync(SERVICE_CONFIG), defaults: ServiceControl.DEFAULT_PORTS });
      else if (request.method === "POST") {
        const { mode, ...settings } = await readJson(request);
        sendJson(response, 200, { ok: true, config: await ServiceControl.saveConfig(SERVICE_CONFIG, mode, settings), defaults: ServiceControl.DEFAULT_PORTS });
      } else sendJson(response, 405, { ok: false, error: "Method not allowed" });
    } catch (error) { sendJson(response, error.statusCode || 400, { ok: false, error: error.message }); }
    return;
  }
  const portCheck = requestUrl.pathname.match(/^\/api\/service-ports\/(\d{1,5})$/);
  if (portCheck) {
    if (request.method !== "GET") { sendJson(response, 405, { ok: false, error: "Method not allowed" }); return; }
    const port = Number(portCheck[1]);
    if (port < 1024 || port > 65535) { sendJson(response, 400, { ok: false, error: "端口须为 1024–65535 的整数。" }); return; }
    sendJson(response, 200, { ok: true, port, state: port === actualBoundPort ? "current" : await ServiceControl.probePort(port, LOCAL_HOST) });
    return;
  }
  // CAD drawing (DXF or DWG, sent as the raw file) for the 2D sketch.
  if (requestUrl.pathname === "/api/cad-import") {
    if (request.method !== "POST") { sendJson(response, 405, { ok: false, error: "Method not allowed" }); return; }
    const controller = new AbortController();
    response.on("close", () => { if (!response.writableEnded) controller.abort(); });
    try { sendJson(response, 200, { ok: true, data: await cadImport.readDrawing(await readRequestBytes(request, cadImport.FILE_LIMIT), { signal: controller.signal }) }); }
    catch (error) { sendJson(response, error.statusCode || 400, { ok: false, error: error.message }); }
    return;
  }
  const example = requestUrl.pathname.match(/^\/api\/examples(?:\/([a-z0-9-]+))?$/);
  if (example) {
    if (request.method !== "GET") { sendJson(response, 405, { ok: false, error: "Method not allowed" }); return; }
    try { sendJson(response, 200, example[1] ? await examples.read(example[1]) : { ok: true, data: examples.list() }); }
    catch (error) { sendJson(response, error.statusCode || 500, { ok: false, error: error.message }); }
    return;
  }
  if(requestUrl.pathname === "/api/drawing-recovery") {
    try {
      if(request.method === "GET") sendJson(response,200,{...await drawingRecoveryStore.read(), workspaceId:require("node:crypto").createHash("sha256").update(ROOT).digest("hex").slice(0,16)});
      else if(request.method === "POST") sendJson(response,200,await drawingRecoveryStore.save(await readJson(request, 8*1024*1024)));
      else sendJson(response,405,{error:"Method not allowed"});
    } catch(error) { sendJson(response,error.statusCode||400,{error:error.message}); }
    return;
  }
  if (requestUrl.pathname.startsWith('/api/solid3d/')) {
    const route=requestUrl.pathname;
    if(!['/api/solid3d/preview','/api/solid3d/mesh','/api/solid3d/solve'].includes(route)){
      sendJson(response,404,{ok:false,error:'未找到三维接口'});
      return;
    }
    if(request.method!=='POST'){sendJson(response,405,{ok:false,error:'Method not allowed'});return;}
    try {
      const body=await readRequestBody(request,route.endsWith('/solve')?SOLID_MODEL_BYTES_LIMIT:100_000_000);
      if(route.endsWith('/solve')){
        const binary=request.headers.accept==='application/octet-stream';
        const result=await solid3d.solveSolidRequest(body,{binary});
        if(binary){
          response.writeHead(200,{...CORS_HEADERS,'Content-Type':'application/octet-stream','Cache-Control':'no-store',
            'Content-Length':result.reduce((sum,part)=>sum+part.byteLength,0)});
          await pipeline(Readable.from(result.map(part=>Buffer.from(part.buffer,part.byteOffset,part.byteLength))),response);
        }else sendJson(response,200,result,{serialized:true});
      }else{
        let payload;try{payload=JSON.parse(body);}catch{throw Error('请求内容不是有效的 JSON。');}
        if(!payload||typeof payload!=='object'||Array.isArray(payload))throw Error('请求内容须为 JSON 对象。');
        const controller=new AbortController();
        const cancel=()=>controller.abort();
        response.once('close',cancel);
        if(response.destroyed)cancel();
        try{
          const preview=route.endsWith('/preview');
          const build=preview?solid3d.previewSolid:solid3d.meshSolid;
          const data=await build(payload,{signal:controller.signal});
          if(!response.destroyed){
            if(preview)sendJson(response,200,{ok:true,data});
            else await sendSolidMesh(response,data);
          }
        }finally{response.off('close',cancel);}
      }
    } catch(error){if(!response.headersSent&&!response.destroyed)sendJson(response,error.statusCode||400,{ok:false,error:error.message});}
    return;
  }
  if(requestUrl.pathname==="/api/dynamics-materials"){
    try{
      if(request.method==="GET"){
        sendJson(response,200,await dynamicsStore.read());
      }else if(request.method==="POST"){
        const saved=await dynamicsStore.save(await readJson(request));
        await writeDynamicsLibraryJs(saved).catch(()=>{});
        const validIds=new Set(saved.materials.map(m=>m.id));
        await updateMaterialPayload(current=>{
          let changed=false;
          for(const mat of current.materials){
            const prevIds=mat.dynamicsMaterialIds||[];
            const nextIds=prevIds.filter(id=>validIds.has(id));
            const nextActive=mat.dynamicsMaterialId&&validIds.has(mat.dynamicsMaterialId)?mat.dynamicsMaterialId:null;
            if(nextIds.length!==prevIds.length||nextActive!==mat.dynamicsMaterialId){
              mat.dynamicsMaterialIds=nextIds;mat.dynamicsMaterialId=nextActive;changed=true;
            }
          }
          return changed?{...current,updatedAt:new Date().toISOString()}:current;
        }).catch(()=>{});
        sendJson(response,200,saved);
      }else sendJson(response,405,{error:"Method not allowed"});
    }catch(error){sendJson(response,error.statusCode || 400,{error:error.message});}
    return;
  }
  if(requestUrl.pathname==="/api/thermo-materials"){
    try{
      if(request.method==="GET"){
        sendJson(response,200,await thermoStore.read());
      }else if(request.method==="POST"){
        const saved=await thermoStore.save(await readJson(request));
        await writeThermoLibraryJs(saved).catch(()=>{});
        // Prune dangling thermoMaterialId/Ids from base materials if cards were deleted.
        const validIds=new Set(saved.materials.map(m=>m.id));
        await updateMaterialPayload(current=>{
          let changed=false;
          for(const mat of current.materials){
            const prevIds=mat.thermoMaterialIds||[];
            const nextIds=prevIds.filter(id=>validIds.has(id));
            const nextActive=mat.thermoMaterialId&&validIds.has(mat.thermoMaterialId)?mat.thermoMaterialId:null;
            if(nextIds.length!==prevIds.length||nextActive!==mat.thermoMaterialId){
              mat.thermoMaterialIds=nextIds;mat.thermoMaterialId=nextActive;changed=true;
            }
          }
          return changed?{...current,updatedAt:new Date().toISOString()}:current;
        }).catch(()=>{});
        sendJson(response,200,saved);
      }else sendJson(response,405,{error:"Method not allowed"});
    }catch(error){sendJson(response,error.statusCode || 400,{error:error.message});}
    return;
  }
  // Material libraries of the study modules: all of them at once, or one to read and save.
  if(requestUrl.pathname==='/api/study-materials'){
    if(request.method!=='GET'){sendJson(response,405,{error:'Method not allowed'});return;}
    try{sendJson(response,200,{libraries:await studyCards.readAll()});}catch(error){sendJson(response,500,{error:error.message});}
    return;
  }
  const studyLibrary=requestUrl.pathname.match(/^\/api\/study-materials\/([a-z]+)$/)?.[1];
  if(studyLibrary){
    try{
      if(!STUDY_LIBRARY_IDS.includes(studyLibrary)){sendJson(response,404,{error:'未知的专业模块。'});return;}
      if(request.method==='GET')sendJson(response,200,await studyCards.read(studyLibrary));
      else if(request.method==='POST'){
        const saved=await studyCards.save(studyLibrary,await readJson(request));
        // Bindings to deleted cards are dropped.
        const {active,list}=StudyMaterials.bindingKeys(studyLibrary),valid=new Set(StudyMaterials.bindable(studyLibrary,saved.materials).map(card=>card.id));
        if((await readMaterialPayload()).materials.some(m=>(m[list]||[]).some(id=>!valid.has(id))))await updateMaterialPayload(current=>{
          for(const m of current.materials){
            m[list]=(m[list]||[]).filter(id=>valid.has(id));
            if(!valid.has(m[active]))m[active]=null;
          }
          return {...current,updatedAt:new Date().toISOString()};
        });
        sendJson(response,200,saved);
      }else sendJson(response,405,{error:'Method not allowed'});
    }catch(error){sendJson(response,error.statusCode||400,{error:error.message});}
    return;
  }
  if(requestUrl.pathname==="/api/explosives" || requestUrl.pathname==="/api/gases" || requestUrl.pathname==="/api/fluids"){
    const parameterStore=requestUrl.pathname==="/api/gases" ? gasStore : requestUrl.pathname==="/api/fluids" ? fluidStore : explosiveStore;
    try{
      if(request.method==="GET")sendJson(response,200,await parameterStore.read());
      else if(request.method==="POST")sendJson(response,200,await parameterStore.save(await readJson(request)));
      else sendJson(response,405,{error:"Method not allowed"});
    }catch(error){sendJson(response,error.statusCode || 400,{error:error.message});}
    return;
  }
  if (requestUrl.pathname === "/api/materials" && request.method === "GET") {
    const payload = await readMaterialPayload();
    sendJson(response, 200, payload);
    return;
  }
  if (requestUrl.pathname === "/api/materials" && request.method === "POST") {
    try {
      const body = await readRequestBody(request);
      const incoming=JSON.parse(body || "{}");
      // A request without a list must not empty the library.
      if(!Array.isArray(incoming)&&!Array.isArray(incoming?.materials))throw Error('请求缺少材料列表（materials），材料库未改动。');
      const payload = await updateMaterialPayload(current=>{
        const previous=new Map(current.materials.map(m=>[m.id,m]));
        const keep=(m,key)=>Object.hasOwn(m,key)?m:{...m,[key]:previous.get(String(m.id))?.[key]};
        const materials=materialRows(incoming).map(m=>['deformationMaterialId','deformationMaterialIds','blastMaterialId','blastMaterialIds','thermoMaterialId','thermoMaterialIds','dynamicsMaterialId','dynamicsMaterialIds',...StudyMaterials.BINDING_KEYS].reduce(keep,m));
        return {...current,materials,updatedAt:new Date().toISOString()};
      });
      sendJson(response, 200, payload);
    } catch (error) {
      sendJson(response,error.statusCode||400,{error:error.message});
    }
    return;
  }
  if (requestUrl.pathname === "/api/materials") {
    sendJson(response, 405, { error: "Method not allowed" });
    return;
  }
  if(requestUrl.pathname==='/api/deformation-materials'){
    if(request.method!=='POST'){sendJson(response,405,{error:'Method not allowed'});return;}
    try{
      const body=await readJson(request),record=body.remove?null:normalizeLibraryCard(body);
      const payload=await updateMaterialPayload(current=>{
        const cards=current.deformationMaterials;
        if(!record){
          const id=String(body.remove);
          current.deformationMaterials=cards.filter(card=>card.id!==id);
          for(const material of current.materials){
            if(material.deformationMaterialId===id)material.deformationMaterialId=null;
            material.deformationMaterialIds=(material.deformationMaterialIds||[]).filter(entry=>entry!==id);
          }
          return {...current,updatedAt:new Date().toISOString()};
        }
        const index=cards.findIndex(card=>card.id===record.id);
        if(index<0)cards.push(record);else cards[index]=record;
        return {...current,updatedAt:new Date().toISOString()};
      });
      sendJson(response,200,payload);
    }catch(error){sendJson(response,error.statusCode||400,{error:error.message});}
    return;
  }
  // 3D blast rock material cards (stored with the base materials, like deformation cards).
  if(requestUrl.pathname==='/api/blast-materials'){
    if(request.method!=='POST'){sendJson(response,405,{error:'Method not allowed'});return;}
    try{
      const body=await readJson(request);
      const payload=await updateMaterialPayload(current=>{
        const cards=current.blastMaterials;
        if(body.remove){
          const id=String(body.remove);
          current.blastMaterials=cards.filter(card=>card.id!==id);
          for(const material of current.materials){
            if(material.blastMaterialId===id)material.blastMaterialId=null;
            material.blastMaterialIds=(material.blastMaterialIds||[]).filter(entry=>entry!==id);
          }
        }else{
          const record=Blast3dCards.normalizeLibraryCard({...body,updatedAt:new Date().toISOString()});
          const index=cards.findIndex(card=>card.id===record.id);
          if(index<0)cards.push(record);else cards[index]=record;
        }
        return {...current,updatedAt:new Date().toISOString()};
      });
      sendJson(response,200,payload);
    }catch(error){sendJson(response,error.statusCode||400,{error:error.message});}
    return;
  }
  if(requestUrl.pathname==='/api/blast-material-links'){
    if(request.method!=='POST'){sendJson(response,405,{error:'Method not allowed'});return;}
    try{
      const {materialId,cardId}=await readJson(request);
      // Legacy single-link form: choosing a card binds and activates it; "none" only deactivates.
      const payload=await updateMaterialPayload(current=>applyMaterialBinding(current,{library:'blast',materialId,cardId,action:cardId===null?'deactivate':'activate'}));
      sendJson(response,200,payload);
    }catch(error){sendJson(response,error.statusCode||400,{error:error.message});}
    return;
  }
  if(requestUrl.pathname==='/api/deformation-material-links'){
    if(request.method!=='POST'){sendJson(response,405,{error:'Method not allowed'});return;}
    try{
      const {materialId,cardId}=await readJson(request);
      const payload=await updateMaterialPayload(current=>applyMaterialBinding(current,{library:'deformation',materialId,cardId,action:cardId===null?'deactivate':'activate'}));
      sendJson(response,200,payload);
    }catch(error){sendJson(response,error.statusCode||400,{error:error.message});}
    return;
  }
  // Many-to-one bindings between base materials and specialty cards.
  if(requestUrl.pathname==='/api/material-bindings'){
    if(request.method!=='POST'){sendJson(response,405,{error:'Method not allowed'});return;}
    try{
      const body=await readJson(request);
      const operations=Array.isArray(body.operations)?body.operations:[body];
      let thermoCards=null,dynamicsCards=null;
      if(operations.some(op=>op?.library==='thermo')){
        try{thermoCards=(await thermoStore.read()).materials;}catch{thermoCards=[];}
      }
      if(operations.some(op=>op?.library==='dynamics')){
        try{dynamicsCards=(await dynamicsStore.read()).materials;}catch{dynamicsCards=[];}
      }
      const studyLibraries={};
      for(const id of new Set(operations.map(op=>op?.library).filter(id=>STUDY_LIBRARY_IDS.includes(id))))
        studyLibraries[`${id}Materials`]=StudyMaterials.bindable(id,(await studyCards.read(id)).materials);
      const payload=await updateMaterialPayload(current=>{
        let enriched={...current,...studyLibraries};
        if(thermoCards)enriched.thermoMaterials=thermoCards;
        if(dynamicsCards)enriched.dynamicsMaterials=dynamicsCards;
        const next=operations.reduce(applyMaterialBinding,enriched);
        delete next.thermoMaterials;
        delete next.dynamicsMaterials;
        for(const key of Object.keys(studyLibraries))delete next[key];
        return next;
      });
      sendJson(response,200,payload);
    }catch(error){sendJson(response,error.statusCode||400,{error:error.message});}
    return;
  }
  if (requestUrl.pathname === "/api/calculation-models" && request.method === "POST") {
    try {
      const body = await readRequestBody(request);
      const saved = await writeCalculationModelText(calculationTextFromRequestBody(body, request.headers["content-type"]));
      sendJson(response, 200, saved);
    } catch (error) {
      sendJson(response,error.statusCode||400,{error:error.message});
    }
    return;
  }
  if (requestUrl.pathname === "/api/calculation-models") {
    sendJson(response, 405, { error: "Method not allowed" });
    return;
  }
  // All open runs, or pause / continue of every open run at once (e.g. before
  // taking the computer away).
  const specialtyAll=requestUrl.pathname.match(/^\/api\/specialty-runs(?:\/(pause|resume))?\/?$/);
  if(specialtyAll){
    if(!specialtyAll[1]){
      if(request.method!=='GET'){sendJson(response,405,{ok:false,error:'Method not allowed'});return;}
      pruneSettledRuns();
      sendJson(response,200,{ok:true,runs:[...activeSpecialtyRuns.values()].map(entry=>({...specialtyRunLinks(entry.id),...specialtyRunInfo(entry)})),
        finished:[...settledSpecialtyRuns.values()].map(entry=>({...specialtyRunLinks(entry.id),...specialtyRunInfo(entry)}))});
      return;
    }
    if(request.method!=='POST'){sendJson(response,405,{ok:false,error:'Method not allowed'});return;}
    const entries=[...activeSpecialtyRuns.values()];
    const results=await Promise.all(entries.map(async entry=>{
      try{return {...(await (specialtyAll[1]==='pause'?entry.run.pause():entry.run.resume())),mode:entry.mode};}
      catch(error){return {...specialtyRunInfo(entry),error:error.message};}
    }));
    sendJson(response,200,{ok:results.every(item=>!item.error),runs:results});
    return;
  }
  const specialtyRoute=requestUrl.pathname.match(/^\/api\/specialty-runs\/([a-f0-9-]{36})(?:\/(pause|resume|cancel|events|result))?$/);
  if(specialtyRoute){
    const [,id,action]=specialtyRoute;
    const method=['pause','resume','cancel'].includes(action)?'POST':'GET';
    if(request.method!==method){response.setHeader('Allow',method);sendJson(response,405,{ok:false,error:'Method not allowed'});return;}
    const entry=findSpecialtyRun(id);
    if(action==='cancel'){
      // An explicit cancel also discards the run's pause checkpoint.
      if(entry&&!entry.final){entry.run.discarded=true;entry.controller.abort(Error('计算已取消。'));}
      sendNoContent(response);
      return;
    }
    if(!entry){sendJson(response,404,{ok:false,error:'计算任务已结束或不存在。'});return;}
    if(entry.outcome&&!entry.final)await settleSpecialtyRun(entry);
    if(action==='events'){streamSpecialtyEvents(response,entry);return;}
    if(action==='result'){sendSpecialtyResult(response,entry);return;}
    if(!action){sendJson(response,200,{ok:true,...specialtyRunLinks(id),...specialtyRunInfo(entry)});return;}
    // Pause / continue freezes or thaws all solver processes of the run.
    if(entry.final){sendJson(response,409,{ok:false,error:'计算任务已结束。',...specialtyRunInfo(entry)});return;}
    try{sendJson(response,200,{ok:true,...(await (action==='pause'?entry.run.pause():entry.run.resume())),mode:entry.mode});}
    catch(error){sendJson(response,500,{ok:false,error:error.message});}
    return;
  }
  // Pause checkpoints kept after TENSORA was closed while a calculation was paused.
  if(requestUrl.pathname==='/api/checkpoints'){
    if(request.method!=='GET'){sendJson(response,405,{ok:false,error:'Method not allowed'});return;}
    sendJson(response,200,{ok:true,checkpoints:await RunControl.listCheckpoints()});
    return;
  }
  const checkpointEntry=requestUrl.pathname.match(/^\/api\/checkpoints\/([a-f0-9]{40})$/);
  if(checkpointEntry){
    if(request.method!=='DELETE'){sendJson(response,405,{ok:false,error:'Method not allowed'});return;}
    if(RunControl.inUse(checkpointEntry[1])){sendJson(response,409,{ok:false,error:'该检查点正被一个计算使用，请先结束该计算。'});return;}
    await RunControl.dropCheckpoint(checkpointEntry[1],{removeWork:true});
    sendNoContent(response);
    return;
  }
  if (requestUrl.pathname === '/api/deformation-runs') {
    await serveSpecialtyRun(request,response,requestUrl,'deformation',(payload,options)=>{
      if(payload.solid&&payload.settings?.solver==='phast')throw Error('三维损伤变形使用 CalculiX。PhAST 相场断裂适用于二维平面应变。');
      if(payload.settings?.solver==='aster'&&!payload.solid)throw Error('Mazars 材料须在三维损伤变形中使用 Code_Aster。');
      if(payload.settings?.solver==='oofem'&&!payload.solid)throw Error('裂带材料须在三维损伤变形中使用 OOFEM。');
      const runs={aster:runMazars,phast:runFracture,oofem:runCrackBand,opencourant:runOpenCourantDeformation};
      const run=Object.hasOwn(runs,payload.settings?.solver)?runs[payload.settings.solver]:runDeformation;
      const model=payload.solid?solid3d.deformationModelFromSolid(payload.solid.mesh,payload.solid.settings):payload.model;
      return run(model,payload.settings,options);
    });
    return;
  }
  if (requestUrl.pathname === "/api/blast-runs") {
    await serveSpecialtyRun(request,response,requestUrl,'blast2d',
      (payload,options)=>runBlastCore(payload.model,payload.settings,{lazy:true,...options}),{resultField:'history'});
    return;
  }
  if (requestUrl.pathname === "/api/blast3d-status" && request.method === "GET") {
    sendJson(response,200,blast3d.available());
    return;
  }
  if (requestUrl.pathname === "/api/blast3d-runs") {
    await serveSpecialtyRun(request,response,requestUrl,'blast3d',(payload,options)=>blast3d.runBlast3d(payload,options));
    return;
  }
  const blast3dProbe=requestUrl.pathname.match(/^\/api\/blast3d-runs\/(run-[A-Za-z0-9_-]+)\/probe$/);
  if (blast3dProbe && request.method === "GET") {
    try{sendJson(response,200,await blast3d.readProbe(blast3dProbe[1],requestUrl.searchParams.get('nodes')));}
    catch(error){sendJson(response,error.code==='ENOENT'?404:400,{ok:false,error:error.code==='ENOENT'?'三维爆破结果已清理或不存在，请重新计算。':error.message});}
    return;
  }
  const blast3dFrame=requestUrl.pathname.match(/^\/api\/blast3d-runs\/(run-[A-Za-z0-9_-]+)(?:\/frames\/(\d+))?$/);
  if (blast3dFrame && request.method === "GET") {
    try{
      if(blast3dFrame[2]===undefined){sendJson(response,200,await blast3d.readSummary(blast3dFrame[1]));return;}
      const data=await blast3d.readFrame(blast3dFrame[1],Number(blast3dFrame[2]));
      response.writeHead(200,{...CORS_HEADERS,'Content-Type':'application/octet-stream','Cache-Control':'no-store','Content-Length':data.length});
      response.end(data);
    }catch(error){sendJson(response,404,{ok:false,error:'三维爆破结果已清理或不存在，请重新计算。'});}
    return;
  }
  // Fluid–structure interaction: SU2 multizone coupling or SU2 flow + MFEM structure.
  if (requestUrl.pathname === "/api/fsi-status" && request.method === "GET") {
    sendJson(response,200,fsi.available());
    return;
  }
  if (requestUrl.pathname === "/api/fsi-runs") {
    await serveSpecialtyRun(request,response,requestUrl,'fsi',(payload,options)=>fsi.runFsi(payload,options));
    return;
  }
  const fsiFrame=requestUrl.pathname.match(/^\/api\/fsi-runs\/(run-[A-Za-z0-9_-]+)(?:\/frames\/(\d+))?$/);
  if (fsiFrame && request.method === "GET") {
    try{
      if(fsiFrame[2]===undefined){sendJson(response,200,await fsi.readSummary(fsiFrame[1]));return;}
      const data=await fsi.readFrame(fsiFrame[1],Number(fsiFrame[2]));
      response.writeHead(200,{...CORS_HEADERS,'Content-Type':'application/octet-stream','Cache-Control':'no-store','Content-Length':data.length});
      response.end(data);
    }catch(error){sendJson(response,404,{ok:false,error:'流固耦合结果已清理或不存在，请重新计算。'});}
    return;
  }
  // Structural dynamics: CalculiX (modal / harmonic / implicit transient) and OpenCourant (explicit impact).
  if (requestUrl.pathname === "/api/dynamics-status" && request.method === "GET") {
    sendJson(response,200,dynamics.available());
    return;
  }
  if (requestUrl.pathname === "/api/dynamics-runs") {
    await serveSpecialtyRun(request,response,requestUrl,'dynamics',(payload,options)=>dynamics.runDynamics(payload,options));
    return;
  }
  const dynamicsProbe=requestUrl.pathname.match(/^\/api\/dynamics-runs\/(run-[A-Za-z0-9_-]+)\/probe$/);
  if (dynamicsProbe && request.method === "GET") {
    try{sendJson(response,200,await dynamics.readProbe(dynamicsProbe[1],requestUrl.searchParams.get('nodes')));}
    catch(error){sendJson(response,error.code==='ENOENT'?404:400,{ok:false,error:error.code==='ENOENT'?'动力学结果已清理或不存在，请重新计算。':error.message});}
    return;
  }
  const dynamicsFrame=requestUrl.pathname.match(/^\/api\/dynamics-runs\/(run-[A-Za-z0-9_-]+)(?:\/frames\/(\d+))?$/);
  if (dynamicsFrame && request.method === "GET") {
    try{
      if(dynamicsFrame[2]===undefined){sendJson(response,200,await dynamics.readSummary(dynamicsFrame[1]));return;}
      const index=Number(dynamicsFrame[2]);
      let data=await dynamics.readFrame(dynamicsFrame[1],index);
      const extra=requestUrl.searchParams.has('cycle')?await dynamics.readLegacyCycle(dynamicsFrame[1],index):null;
      if(extra)data=Buffer.concat([data,extra.bytes]);
      response.writeHead(200,{...CORS_HEADERS,...(extra?{'X-Dynamics-Cycle-Fields':extra.keys.join(',')}:{}),'Content-Type':'application/octet-stream','Cache-Control':'no-store','Content-Length':data.length});
      response.end(data);
    }catch(error){sendJson(response,404,{ok:false,error:'动力学结果已清理或不存在，请重新计算。'});}
    return;
  }
  // Study modules (buckling, creep, fatigue, topology, seepage, electric, acoustic).
  if (requestUrl.pathname === "/api/study-links" && request.method === "GET") {
    sendJson(response,200,{ok:true,runs:await studies.listLinks()});
    return;
  }
  const study=requestUrl.pathname.match(/^\/api\/studies\/([a-z]+)\/runs(?:\/(run-[A-Za-z0-9_-]+)(?:\/(input|probe|(frames|masks)\/(\d+)))?)?$/);
  if (study && studies.MODULE_IDS.includes(study[1])) {
    const [,id,run,part,kind,index]=study;
    if(!run){await serveSpecialtyRun(request,response,requestUrl,id,(payload,options)=>studies.run(id,payload,options));return;}
    if(request.method!=="GET"){sendJson(response,405,{ok:false,error:"Method not allowed"});return;}
    try{
      if(!part)sendJson(response,200,await studies.readSummary(id,run));
      else if(part==='probe')sendJson(response,200,await studies.readProbe(id,run,requestUrl.searchParams.get('nodes')));
      else if(part==='input'){
        const {filename,content}=await studies.readInput(id,run);
        response.writeHead(200,{...CORS_HEADERS,'Content-Type':'text/plain; charset=utf-8','Content-Disposition':`attachment; filename="${filename}"`,'Cache-Control':'no-store'});
        response.end(content);
      }else{
        const data=await (kind==='masks'?studies.readMask:studies.readFrame)(id,run,Number(index));
        response.writeHead(200,{...CORS_HEADERS,'Content-Type':'application/octet-stream','Cache-Control':'no-store','Content-Length':data.length});
        response.end(data);
      }
    }catch(error){sendJson(response,error.code==='ENOENT'?404:400,{ok:false,error:error.code==='ENOENT'?'该结果已清理或不存在，请重新计算。':error.message});}
    return;
  }
  // Thermo-mechanical coupling: CalculiX 2.22 and MFEM 4.10.
  if (requestUrl.pathname === "/api/thermo-status" && request.method === "GET") {
    sendJson(response,200,thermo.available());
    return;
  }
  if (requestUrl.pathname === "/api/thermo-runs") {
    await serveSpecialtyRun(request,response,requestUrl,'thermo',(payload,options)=>thermo.runThermo(payload,options));
    return;
  }
  const thermoInput=requestUrl.pathname.match(/^\/api\/thermo-runs\/(run-[A-Za-z0-9_-]+)\/input$/);
  if (thermoInput && request.method === "GET") {
    try{
      const {filename,content}=await thermo.readInput(thermoInput[1]);
      response.writeHead(200,{...CORS_HEADERS,'Content-Type':'text/plain; charset=utf-8','Content-Disposition':`attachment; filename="${filename}"`,'Cache-Control':'no-store'});
      response.end(content);
    }catch(error){sendJson(response,error.code==='ENOENT'?404:400,{ok:false,error:error.message});}
    return;
  }
  const thermoProbe=requestUrl.pathname.match(/^\/api\/thermo-runs\/(run-[A-Za-z0-9_-]+)\/probe$/);
  if (thermoProbe && request.method === "GET") {
    try{sendJson(response,200,await thermo.readProbe(thermoProbe[1],requestUrl.searchParams.get('nodes')));}
    catch(error){sendJson(response,error.code==='ENOENT'?404:400,{ok:false,error:error.code==='ENOENT'?'热力耦合结果已清理或不存在，请重新计算。':error.message});}
    return;
  }
  const thermoFrame=requestUrl.pathname.match(/^\/api\/thermo-runs\/(run-[A-Za-z0-9_-]+)(?:\/frames\/(\d+))?$/);
  if (thermoFrame && request.method === "GET") {
    try{
      if(thermoFrame[2]===undefined){sendJson(response,200,await thermo.readSummary(thermoFrame[1]));return;}
      const data=await thermo.readFrame(thermoFrame[1],Number(thermoFrame[2]));
      response.writeHead(200,{...CORS_HEADERS,'Content-Type':'application/octet-stream','Cache-Control':'no-store','Content-Length':data.length});
      response.end(data);
    }catch(error){sendJson(response,404,{ok:false,error:'热力耦合结果已清理或不存在，请重新计算。'});}
    return;
  }
  if (request.method === "GET" && await serveBlastHistory(requestUrl, response)) return;
  if (requestUrl.pathname === "/api/calculation-runs" && request.method === "POST") {
    try {
      const body = await readRequestBody(request);
      const payload = JSON.parse(body || "{}") || {};
      if (payload.model?.nodes?.length === 0 || payload.model?.elements?.length === 0) throw new Error("计算模型没有节点或单元，请先划分网格。");
      const result = await runCalculationCore(payload.model, {
        useGpuAcceleration: payload.useGpuAcceleration === true,
        threads: payload.threads,
        adaptive: payload.adaptive === true,
        timeLimitMs: payload.timeLimitMs,
        generateTextFiles: payload.generateTextFiles === true,
        inputText: payload.inputText || "",
      });
      sendJson(response, result.ok ? 200 : 500, result);
    } catch (error) {
      sendJson(response,error.statusCode||400,{ok: false, error:error.message});
    }
    return;
  }
  if (requestUrl.pathname === "/api/calculation-runs") {
    sendJson(response, 405, { error: "Method not allowed" });
    return;
  }
  if (requestUrl.pathname === "/api/calculation-results" && request.method === "GET") {
    try {
      sendJson(response, 200, await readCalculationResultBundle());
    } catch (error) {
      sendJson(response, error.statusCode || 500, { ok: false, error: error.message });
    }
    return;
  }
  if (requestUrl.pathname === "/api/calculation-results") {
    sendJson(response, 405, { error: "Method not allowed" });
    return;
  }
  if (requestUrl.pathname.startsWith("/api/")) {
    sendJson(response, 404, { ok: false, error: `没有接口 ${request.method} ${requestUrl.pathname}` });
    return;
  }
  await serveStatic(request, response);
}

function calculationTextFromRequestBody(body, contentType = "") {
  if (!String(contentType).toLowerCase().includes("application/json")) {
    return body;
  }
  const payload = JSON.parse(body || "{}");
  return typeof payload === "string" ? payload : String(payload?.content || payload?.text || "");
}

// 双击启动时自动打开浏览器。URL 必须等 listen 成功后再生成，才能拿到真实端口。
function openBrowser(url) {
  if (!SHOULD_OPEN_BROWSER) return;
  const isWindows = process.platform === "win32";
  const command = isWindows ? process.env.ComSpec || "cmd.exe" : process.platform === "darwin" ? "open" : "xdg-open";
  const args = isWindows ? ["/c", "start", "", url] : [url];
  try {
    const child = spawn(command, args, {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    });
    child.unref();
  } catch (error) {
    console.warn(`浏览器自动打开失败，请手动访问：${url}`);
    console.warn(error.message);
  }
}

function cleanupPortFileSync() {
  if (!wrotePortFile) return;
  const target = wrotePortFile;
  wrotePortFile = null;
  try { require("node:fs").rmSync(target, { force: true }); } catch { /* ignore */ }
}

function gracefulShutdown(server, exitCode = 0) {
  if (gracefulShutdown._stopping) return;
  gracefulShutdown._stopping = true;
  cleanupPortFileSync();
  try { require("./automation-api").closeEngine?.(); } catch { /* ignore */ }
  const done = () => process.exit(exitCode);
  if (server) {
    try {
      server.close(done);
      server.closeAllConnections();
    } catch {
      done();
    }
    setTimeout(done, 1500).unref();
  } else {
    done();
  }
}

// 启动 HTTP 服务；如果端口被占用或被系统保留且未启用严格端口模式，最多向后顺延尝试 MAX_PORT_ATTEMPTS 个端口。
async function startServer(port, attempt = 0) {
  if (attempt === 0) await ensureMaterialFiles();
  const server = http.createServer((request, response) => {
    handleRequest(request, response).catch((error) => {
      if (response.destroyed || response.writableEnded) return;
      if (response.headersSent) { response.end(); return; }
      sendJson(response, 500, { error: error.message });
    });
  });
  server.on("error", (error) => {
    if (error.code === "EADDRINUSE" || error.code === "EACCES") {
      if (port !== 0 && !STRICT_PORT) {
        // After the configured range the system assigns any free port, so the program still starts.
        const next = attempt < MAX_PORT_ATTEMPTS ? ServiceControl.nextPort(port) ?? 0 : 0;
        startServer(next, attempt + 1).catch((failure) => { console.error(failure); process.exit(1); });
        return;
      }
      const kind = error.code === "EACCES" ? "无权限监听或处于系统保留端口范围" : "已被占用";
      const reason = STRICT_PORT
        ? `端口 ${port} ${kind}（已启用严格端口模式 --strict-port）。`
        : `端口 ${port} ${kind}（已尝试 ${attempt + 1} 个连续端口）。`;
      console.error(reason);
      process.exit(1);
    }
    console.error(`HTTP 服务启动失败：${error.message}`);
    process.exit(1);
  });
  server.listen(port, LOCAL_HOST, async () => {
    const actualPort = server.address().port;
    if (port === 0 && ServiceControl.isUnsafePort(actualPort)) {
      server.close(() => startServer(0, attempt + 1).catch((failure) => { console.error(failure); process.exit(1); }));
      return;
    }
    actualBoundPort = actualPort;
    activeHttpServer = server;
    if (DESKTOP_MODE) bindDesktopOwner(server);
    if (PORT_FILE) {
      try {
        const target = path.resolve(PORT_FILE);
        await fs.mkdir(path.dirname(target), { recursive: true });
        await writeMaterialFile(target, `${actualPort}\n`);
        wrotePortFile = target;
      } catch (err) {
        console.warn(`写入端口文件失败（${PORT_FILE}）：${err.message}`);
      }
    }
    const url = `http://${LOCAL_HOST}:${actualPort}/`;
    if (DESKTOP_MODE) console.log("FEM_DESKTOP_READY " + JSON.stringify({ url, port: actualPort, pid: process.pid }));
    console.log(`二维有限元程序已启动：${url}`);
    console.log("材料库文件：materials/materials.json");
    console.log("计算模型数据目录：calculation-data");
    console.log(SHOULD_OPEN_BROWSER ? "浏览器会自动打开；如果没有弹出页面，请复制上面的地址访问。" : "已禁用自动打开浏览器；请复制上面的地址访问。");
    openBrowser(url);
  });
}

function bindDesktopOwner(server) {
  const stop = () => gracefulShutdown(server, 0);
  process.stdin.resume();
  process.stdin.once("end", stop);
  process.stdin.once("error", stop);
  process.stdin.once("data", stop);
}

// 程序入口：从默认或指定端口启动，启动失败时打印错误并退出。
if (require.main === module) {
  process.once("exit", cleanupPortFileSync);
  for (const sig of ["SIGINT", "SIGTERM", "SIGBREAK"]) {
    try {
      process.on(sig, () => gracefulShutdown(activeHttpServer, 0));
    } catch { /* signal unsupported on platform */ }
  }
  if (SERVER_CLI.showHelp) {
    console.log([
      "用法: node server.js [选项]",
      "  --port <N>, -p <N>          监听端口（0 为系统自动分配，默认 5173）",
      "  --strict-port               端口被占用时直接失败退出，不自动顺延",
      "  --port-range <N>            端口冲突时最多向后顺延尝试 N 个端口（0–1000，默认 20），仍无可用端口时由系统分配",
      "  --port-file <路径>          监听成功后将实际端口号原子写入该文件，退出时自动清理",
      "  --instance <名称>           设置实例标识（1–32 位字母/数字/-/_）",
      "  --allow-origin <来源>       允许其他网页来源调用接口（如 http://localhost:3000，逗号分隔；file 表示本地 HTML 文件）",
      "  --no-open                   启动后不自动打开系统浏览器",
      "环境变量: PORT, TENSORA_STRICT_PORT=1, TENSORA_PORT_ATTEMPTS=<N>, TENSORA_PORT_FILE=<路径>, TENSORA_INSTANCE=<名称>, TENSORA_ALLOW_ORIGIN=<来源>, FEM_OPEN_BROWSER=0",
      "未用参数或 PORT 指定端口时，采用“计算服务”面板保存的启动端口（calculation-data/service.json）。",
    ].join("\n"));
  } else {
    startServer(DEFAULT_PORT).catch((error) => {
      console.error(error);
      process.exit(1);
    });
  }
}

module.exports = { runCalculationCore, executeCalculationCoreBinary, runBlastCore, applyMaterialBinding, normalizeMaterialPayload, parseServerCliArgs, handleRequest };
