'use strict';
// Pause / continue for long calculations.
//
// Every streaming calculation runs inside an AsyncLocalStorage context. The
// child_process.spawn wrapper below records each solver process started in that
// context, so a pause can freeze the whole process tree of exactly that run
// (tensora_process_control.exe -> NtSuspendProcess) and a continue thaws it.
// Nothing in the solver changes: the run continues as if it had never stopped.
//
// Runners whose solver can write a restart file (the OpenCourant Engine)
// register a "checkpointer" while that solver runs. A pause then first asks the
// solver for a restart file and stores a checkpoint record; when TENSORA is
// closed while paused, the next launch can continue from that checkpoint
// (payloadKey() identifies the same model and settings).
//
// This module must be required before any runner so the spawn wrapper is in
// place when the runners destructure child_process.spawn.
const childProcess=require('node:child_process');
const {AsyncLocalStorage}=require('node:async_hooks');
const {createHash}=require('node:crypto');
const fs=require('node:fs/promises');
const {existsSync,readdirSync,readFileSync}=require('node:fs');
const path=require('node:path');

const storage=new AsyncLocalStorage();
const runs=new Map();
const HELPER_CANDIDATES=[
  path.join(__dirname,'TensoraCore','x64','Release','tensora_process_control.exe'),
  path.join(__dirname,'TensoraCore','Release','tensora_process_control.exe')];
let checkpointDirectory=path.join(__dirname,'calculation-data','checkpoints');

const originalSpawn=childProcess.spawn;
if(!originalSpawn.tensoraRunControl){
  const spawn=function(...args){
    const child=originalSpawn.apply(this,args);
    storage.getStore()?.track(child);
    return child;
  };
  spawn.tensoraRunControl=true;
  childProcess.spawn=spawn;
}

// ------------------------------------------------------------ process control
function helperPath(){return HELPER_CANDIDATES.find(file=>existsSync(file))||null;}

function runHelper(command,args){
  return new Promise(resolve=>{
    let child;
    try{child=originalSpawn(command,args,{windowsHide:true,stdio:['ignore','pipe','pipe']});}
    catch{resolve(-1);return;}
    child.stdout.resume();child.stderr.resume();
    child.once('error',()=>resolve(-1));
    child.once('close',code=>resolve(code));
  });
}

// PowerShell fallback when the helper executable has not been built.
const POWERSHELL_CONTROL=`
param([string]$Action,[string]$Ids)
$code=@'
using System;using System.Runtime.InteropServices;
public static class TensoraProcessControl{
  [DllImport("ntdll.dll")] public static extern int NtSuspendProcess(IntPtr h);
  [DllImport("ntdll.dll")] public static extern int NtResumeProcess(IntPtr h);
  [DllImport("kernel32.dll")] public static extern IntPtr OpenProcess(int a,bool i,int p);
  [DllImport("kernel32.dll")] public static extern bool CloseHandle(IntPtr h);
}
'@
Add-Type -TypeDefinition $code
$all=Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId
$queue=[System.Collections.Generic.List[int]]::new()
foreach($id in $Ids.Split(',')){[void]$queue.Add([int]$id)}
for($i=0;$i -lt $queue.Count;$i++){foreach($p in $all){if($p.ParentProcessId -eq $queue[$i] -and -not $queue.Contains([int]$p.ProcessId)){[void]$queue.Add([int]$p.ProcessId)}}}
foreach($id in $queue){$h=[TensoraProcessControl]::OpenProcess(0x0800,$false,$id);if($h -ne [IntPtr]::Zero){if($Action -eq 'suspend'){[void][TensoraProcessControl]::NtSuspendProcess($h)}else{[void][TensoraProcessControl]::NtResumeProcess($h)};[void][TensoraProcessControl]::CloseHandle($h)}}
`;

async function controlProcesses(action,pids){
  const ids=[...new Set(pids)].filter(pid=>Number.isSafeInteger(pid)&&pid>0);
  if(!ids.length)return true;
  if(process.platform!=='win32'){
    for(const pid of ids){try{process.kill(pid,action==='suspend'?'SIGSTOP':'SIGCONT');}catch{/* exited */}}
    return true;
  }
  const helper=helperPath();
  if(helper){const code=await runHelper(helper,[action,...ids.map(String)]);return code===0||code===2;}
  const shell=path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
  const script=Buffer.from(`& {${POWERSHELL_CONTROL}} -Action ${action} -Ids '${ids.join(',')}'`,'utf16le').toString('base64');
  return (await runHelper(shell,['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-EncodedCommand',script]))===0;
}

// ------------------------------------------------------------------ run state
class Run{
  constructor({id,module,key,signal,emit,resume,label}){
    // `restart` is the checkpoint record this run continues from (null for a fresh run).
    Object.assign(this,{id,module,key:key||null,signal:signal||null,emit:emit||null,restart:resume||null,
      label:String(label||resume?.label||'').slice(0,120)});
    this.children=new Set();
    this.started=Date.now();
    this.progress=null;
    this.state='running';
    this.pausedMs=0;
    this.pausedAt=0;
    this.checkpointers=[];
    this.checkpoint=resume||null;
    this.discarded=false;
    this.queue=Promise.resolve();
    // An aborted run must be able to finish its clean-up, so thaw it first.
    this.signal?.addEventListener('abort',()=>{if(this.state==='paused')this.resume().catch(()=>{});},{once:true});
  }
  track(child){
    if(!child?.pid||this.state==='finished')return;
    this.children.add(child);
    const drop=()=>this.children.delete(child);
    child.once('exit',drop);child.once('error',drop);
    // Post-processing may start a converter while the run is paused.
    if(this.state==='paused')controlProcesses('suspend',[child.pid]);
  }
  pids(){return [...this.children].filter(child=>child.exitCode===null&&child.signalCode===null).map(child=>child.pid);}
  now(){return (this.state==='paused'?this.pausedAt:Date.now())-this.pausedMs;}
  serial(task){const next=this.queue.then(task,task);this.queue=next.catch(()=>{});return next;}
  info(){
    return {id:this.id,module:this.module,label:this.label,state:this.state,
      startedAt:new Date(this.started).toISOString(),
      // Calculation time without paused intervals.
      elapsedMs:Math.max(0,Math.round(this.now()-this.started)),progress:this.progress,
      durable:Boolean(this.checkpoint&&this.state!=='running'),checkpoint:publicCheckpoint(this.checkpoint),
      canCheckpoint:Boolean(this.key&&this.checkpointers.length)};
  }
  pause(){
    return this.serial(async()=>{
      if(this.state!=='running')return {...this.info(),note:null,written:false};
      this.state='pausing';
      const checkpointer=this.key?this.checkpointers.at(-1):null;
      this.emit?.({type:'run-state',state:'pausing',writing:Boolean(checkpointer)});
      let note=null,written=false;
      if(checkpointer){
        try{
          const data=await checkpointer.write();
          // The run may have ended (finished, cancelled) while the solver wrote the file.
          if(data&&this.state==='pausing'&&!this.signal?.aborted){this.checkpoint=await saveCheckpoint(this,data);written=true;}
        }catch(error){note=error.message;}
      }
      // Without a solver checkpoint now, an earlier one of this run (if any) stays valid:
      // the solver restarts from that earlier point.
      if(this.state!=='pausing')return {...this.info(),note,written};
      // Cancelled or disconnected meanwhile: the runner is shutting down and must not be frozen.
      if(this.signal?.aborted){this.state='running';return {...this.info(),note,written};}
      this.pausedAt=Date.now();
      this.state='paused';
      await controlProcesses('suspend',this.pids());
      const info={...this.info(),note,written};
      this.emit?.({type:'run-state',...info});
      return info;
    });
  }
  resume(){
    return this.serial(async()=>{
      if(this.state!=='paused')return this.info();
      await controlProcesses('resume',this.pids());
      this.pausedMs+=Date.now()-this.pausedAt;
      this.state='running';
      const info=this.info();
      this.emit?.({type:'run-state',...info});
      return info;
    });
  }
}

function publicCheckpoint(record){
  if(!record)return null;
  const {key,module,savedAt,time,endTime,fraction,label,bytes,exact}=record;
  return {key,module,savedAt,time,endTime,fraction,label:label||'',exact:exact!==false,...(Number.isFinite(bytes)?{bytes}:{})};
}

// Ends process trees at once (Windows helper, synchronous). Returns false when the
// helper is unavailable so the caller can fall back to taskkill.
function terminateTrees(pids){
  const ids=[...new Set(pids)].filter(pid=>Number.isSafeInteger(pid)&&pid>0);
  if(!ids.length)return true;
  const helper=process.platform==='win32'?helperPath():null;
  if(!helper)return false;
  try{
    const result=childProcess.spawnSync(helper,['terminate',...ids.map(String)],{windowsHide:true,stdio:'ignore',timeout:5000});
    return result.status===0||result.status===2;
  }catch{return false;}
}

// ------------------------------------------------------------- process exit
// Solver processes of open runs end with TENSORA. A paused run's processes are
// frozen and would otherwise stay in memory indefinitely (the desktop launcher's
// job object covers the EXE, not a server started from a console).
function terminateRunProcesses(){
  const pids=[];
  for(const run of runs.values())pids.push(...run.pids());
  if(!pids.length)return;
  if(terminateTrees(pids))return;
  for(const run of runs.values())for(const child of run.children){
    try{if(process.platform!=='win32')process.kill(child.pid,'SIGCONT');child.kill('SIGKILL');}catch{/* exited */}
  }
}
process.once('exit',terminateRunProcesses);
for(const signal of ['SIGINT','SIGTERM','SIGHUP','SIGBREAK']){
  try{
    process.on(signal,()=>{
      terminateRunProcesses();
      // Keep the default "exit on signal" when nobody else handles it.
      if(process.listenerCount(signal)<=1)process.exit(128+({SIGINT:2,SIGTERM:15,SIGHUP:1,SIGBREAK:21}[signal]));
    });
  }catch{/* signal not supported on this platform */}
}

function begin(options){
  const run=new Run(options);
  runs.set(run.id,run);
  return run;
}
function within(run,task){return run?storage.run(run,task):task();}
function get(id){return runs.get(id)||null;}
function current(){return storage.getStore()||null;}

// Ends a run. The checkpoint survives only when the run was cut off (TENSORA
// closed, page reloaded) while paused with a checkpoint; a finished, failed or
// explicitly cancelled run removes it. A run that neither continued from nor
// wrote a checkpoint leaves a stored one (of an earlier session) alone.
async function finish(run){
  if(!run)return;
  if(run.state==='paused')await run.resume().catch(()=>{});
  run.state='finished';
  runs.delete(run.id);
  if(run.key&&run.checkpoint&&!keepsCheckpoint(run))await dropCheckpoint(run.key).catch(()=>{});
}
function list(){return [...runs.values()];}
function keepsCheckpoint(run){return Boolean(run?.checkpoint&&run.signal?.aborted&&!run.discarded);}

// The runner's work folder must stay on disk for a later continuation.
function keepWork(work){
  const run=current();
  return Boolean(run&&keepsCheckpoint(run)&&path.resolve(run.checkpoint.work)===path.resolve(work));
}

// Registers the restart-file writer of the solver that is running now.
function onCheckpoint(write){
  const run=current();
  if(!run)return ()=>{};
  const entry={write};
  run.checkpointers.push(entry);
  return ()=>{const index=run.checkpointers.indexOf(entry);if(index>=0)run.checkpointers.splice(index,1);};
}

// ------------------------------------------------------------ pause-aware time
// Calculation time that excludes paused intervals (falls back to Date.now()).
function now(){return storage.getStore()?.now()??Date.now();}

// setTimeout that does not count paused time. Returns {clear()}.
function setRunTimeout(callback,ms){
  const run=storage.getStore();
  const cap=value=>Math.min(Math.max(0,value),2**31-1);
  if(!run){const timer=setTimeout(callback,cap(ms));return {clear:()=>clearTimeout(timer)};}
  const due=run.now()+ms;
  let cleared=false,timer=null;
  const check=()=>{
    if(cleared)return;
    const left=due-run.now();
    if(left<=0)callback();
    else timer=setTimeout(check,cap(Math.max(left,250)));
  };
  timer=setTimeout(check,cap(ms));
  return {clear(){cleared=true;clearTimeout(timer);}};
}

// -------------------------------------------------------------- checkpoints
const VOLATILE_KEYS=new Set(['generatedAt','savedAt','updatedAt','createdAt','threads']);
// Identifies a calculation request: the same module, model and settings give the same key.
function payloadKey(module,payload){
  const text=JSON.stringify(payload??null,(key,value)=>VOLATILE_KEYS.has(key)?undefined:value);
  return createHash('sha256').update(String(module)).update('\0').update(text).digest('hex').slice(0,40);
}
const KEY=/^[a-f0-9]{40}$/;
const recordFile=key=>path.join(checkpointDirectory,`${key}.json`);

async function saveCheckpoint(run,data){
  if(!data?.work)throw Error('检查点缺少作业目录。');
  const record={version:1,key:run.key,module:run.module,label:run.label,savedAt:new Date().toISOString(),...data,work:path.resolve(data.work)};
  const previous=await readCheckpoint(run.key);
  await fs.mkdir(checkpointDirectory,{recursive:true});
  const file=recordFile(run.key),temp=file+'.tmp';
  await fs.writeFile(temp,JSON.stringify(record,null,1));
  await fs.rename(temp,file);
  // A checkpoint of an earlier session for the same request is replaced: its work
  // folder would otherwise stay on disk with nothing referring to it.
  if(previous?.work&&path.resolve(previous.work)!==record.work&&!workOpen(previous.work))
    await fs.rm(previous.work,{recursive:true,force:true,maxRetries:3}).catch(()=>{});
  return record;
}
function workOpen(work){
  const target=path.resolve(work);
  for(const run of runs.values()){
    for(const record of [run.restart,run.checkpoint])if(record?.work&&path.resolve(record.work)===target)return true;
  }
  return false;
}

async function readCheckpoint(key){
  if(!KEY.test(String(key)))return null;
  try{return JSON.parse(await fs.readFile(recordFile(key),'utf8'));}catch{return null;}
}

// True while a run of this request is open in this session (it owns the checkpoint and its work folder).
function inUse(key){
  for(const run of runs.values())if(run.key===key&&run.state!=='finished')return true;
  return false;
}

async function findCheckpoint(key){
  const record=await readCheckpoint(key);
  if(!record)return null;
  if(!record.work||!existsSync(record.work)){await dropCheckpoint(key);return null;}
  if(inUse(key))return null;
  return record;
}

// The work folder of a run that is still open is never removed here.
async function dropCheckpoint(key,{removeWork=false}={}){
  const record=await readCheckpoint(key);
  await fs.rm(recordFile(key),{force:true}).catch(()=>{});
  if(removeWork&&record?.work&&!inUse(key))await fs.rm(record.work,{recursive:true,force:true,maxRetries:3}).catch(()=>{});
  return record;
}

async function directorySize(directory){
  let total=0;
  const pending=[directory];
  while(pending.length){
    const current=pending.pop();
    let entries=[];
    try{entries=await fs.readdir(current,{withFileTypes:true});}catch{continue;}
    for(const entry of entries){
      const file=path.join(current,entry.name);
      // Runtime links point at the bundled solver and are not part of the checkpoint.
      if(entry.isSymbolicLink())continue;
      if(entry.isDirectory())pending.push(file);
      else if(entry.isFile())total+=(await fs.stat(file).catch(()=>null))?.size||0;
    }
  }
  return total;
}

async function listCheckpoints(){
  let names=[];
  try{names=await fs.readdir(checkpointDirectory);}catch{return [];}
  const list=[];
  for(const name of names){
    const key=name.replace(/\.json$/,'');
    if(!KEY.test(key))continue;
    const record=await readCheckpoint(key);
    if(!record?.work||!existsSync(record.work))continue;
    list.push({...publicCheckpoint({...record,bytes:await directorySize(record.work)}),inUse:inUse(key)});
  }
  return list.sort((a,b)=>String(b.savedAt).localeCompare(String(a.savedAt)));
}

// True when `directory` contains the work folder of a stored checkpoint
// (result-folder pruning must leave those alone).
function holdsCheckpoint(directory){
  let names=[];
  try{names=readdirSync(checkpointDirectory);}catch{return false;}
  const root=path.resolve(directory)+path.sep;
  for(const name of names){
    if(!name.endsWith('.json'))continue;
    try{
      const work=path.resolve(JSON.parse(readFileSync(path.join(checkpointDirectory,name),'utf8')).work)+path.sep;
      if(work.startsWith(root))return true;
    }catch{/* unreadable record */}
  }
  return false;
}

// Request header X-Tensora-Resume: "ask" (report a stored checkpoint with 409),
// "continue" (use it; a fresh run when there is none), "fresh" (discard it).
// Without the header checkpoints are ignored.
async function resolveResume(module,payload,header){
  const key=payloadKey(module,payload);
  const mode=String(header||'').toLowerCase();
  if(mode==='fresh'){await dropCheckpoint(key,{removeWork:true});return {key,resume:null,conflict:null};}
  if(mode!=='ask'&&mode!=='continue')return {key,resume:null,conflict:null};
  const record=await findCheckpoint(key);
  if(!record)return {key,resume:null,conflict:null};
  if(mode==='ask')return {key,resume:null,conflict:publicCheckpoint(record)};
  return {key,resume:record,conflict:null};
}

function setCheckpointDirectory(directory){checkpointDirectory=directory;}

module.exports={begin,within,get,list,current,finish,keepsCheckpoint,keepWork,onCheckpoint,now,setRunTimeout,payloadKey,
  findCheckpoint,dropCheckpoint,inUse,terminateTrees,listCheckpoints,holdsCheckpoint,resolveResume,setCheckpointDirectory,controlProcesses,helperPath};
