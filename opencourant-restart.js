'use strict';
// Checkpoints and continuation runs for the OpenCourant Engine (the explicit
// solver of 2D/3D blast, explicit dynamics, SPH fluid–structure interaction and
// OpenCourant deformation).
//
// Pause: TENSORA writes "<root>_<run>.ctl" containing /RFILE. The Engine reads
// the control file every 10 cycles, writes the restart file
// "<root>_<run>_0001.rst" and replaces the control file with its current state
// (cycle and time). That restart file is copied aside as the checkpoint.
//
// Continue after TENSORA was closed: run <run+1> of the Engine reads the
// checkpoint restart file (OpenCourant restart convention: run N reads the file
// of run N-1). Its deck is the original Engine deck with the new run number and
// the first animation at the next requested frame time, so frame numbering
// and frame times match an uninterrupted run. Each run writes its own time
// history file <root>T<run>; timeHistoryCsv() joins them.
const fs=require('node:fs/promises');
const path=require('node:path');
const RunControl=require('./run-control');

const STATE='tensora-restart.json';
const CHECKPOINT_FILE='tensora-checkpoint.rst';  // name used by the first version (state without `file`)
const STABLE_MS=1500;
const pad=n=>String(n).padStart(4,'0');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const literal=text=>text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const stat=file=>fs.stat(file).catch(()=>null);

async function readState(work){
  try{return JSON.parse(await fs.readFile(path.join(work,STATE),'utf8'));}catch{return null;}
}
async function writeState(work,state){
  const file=path.join(work,STATE);
  await fs.writeFile(file+'.tmp',JSON.stringify(state));
  await fs.rename(file+'.tmp',file);
}

function animationStep(deck){
  const match=deck.match(/^\/ANIM\/DT[ \t]*\r?\n[ \t]*(\S+)[ \t]+(\S+)/m);
  return match?Number(match[2]):0;
}

// Engine deck of continuation run `run`: new run number, animations restart on the frame grid.
function restartDeck(deck,run,firstAnimation){
  let text=deck.replace(/^\/RUN\/([^/\r\n]+)\/1[ \t]*$/m,(line,name)=>`/RUN/${name}/${run}`);
  if(text===deck)throw Error('OpenCourant Engine 卡片缺少 /RUN 行，无法从检查点继续。');
  text=text.replace(/^(\/ANIM\/DT[ \t]*\r?\n[ \t]*)\S+/m,(line,head)=>head+firstAnimation.toPrecision(15).replace(/\.?0+(e|$)/,'$1'));
  return text;
}

// Writes the Engine input and returns {run,input}. With `resume` (a checkpoint
// record of this work folder) it prepares the continuation run instead of run 1.
async function prepareEngine(work,root,deck,resume,next){
  if(next){
    const state=await readState(work),{run,start,cyclesBefore,firstAnimation}=next;
    const input=`${root}_${pad(run)}.rad`;
    await fs.writeFile(path.join(work,input),restartDeck(deck,run,firstAnimation));
    state.runs.push({run,start,cyclesBefore});
    await writeState(work,state);
    return {run,input,start,cyclesBefore};
  }
  if(!resume){
    await fs.writeFile(path.join(work,`${root}_0001.rad`),deck);
    await writeState(work,{root,runs:[{run:1,start:0,cyclesBefore:0}]});
    return {run:1,input:`${root}_0001.rad`,start:0,cyclesBefore:0};
  }
  const state=await readState(work),checkpoint=state?.checkpoint;
  const saved=path.join(work,checkpoint?.file||CHECKPOINT_FILE);
  if(!checkpoint||state.root!==root||!(await stat(saved)))throw Error('检查点文件不完整，无法继续计算。请选择“重新计算”。');
  const run=checkpoint.run+1,step=animationStep(deck);
  // Frames up to the checkpoint time stay; later ones (written before the pause took
  // effect) are computed again by the continuation run.
  const keep=step>0?Math.floor(checkpoint.time/step+1e-6)+1:Infinity;
  const animation=new RegExp(`^${literal(root)}A(\\d{3,})$`),runFile=new RegExp(`^${literal(root)}_(\\d{4})(?:[._]|$)`),
    history=new RegExp(`^${literal(root)}T(\\d{2,})(?:\\.csv)?$`);
  for(const name of await fs.readdir(work)){
    const a=name.match(animation),r=name.match(runFile),h=name.match(history);
    if((a&&Number(a[1])>keep)||(r&&Number(r[1])>checkpoint.run)||(h&&Number(h[1])>checkpoint.run))
      await fs.rm(path.join(work,name),{force:true,recursive:true});
  }
  await fs.copyFile(saved,path.join(work,`${root}_${pad(checkpoint.run)}_0001.rst`));
  const previous=state.runs.filter(entry=>entry.run<=checkpoint.run);
  const cyclesBefore=(previous.at(-1)?.cyclesBefore||0)+(checkpoint.cycle||0);
  state.runs=[...previous,{run,start:checkpoint.time,cyclesBefore}];
  await writeState(work,state);
  const input=`${root}_${pad(run)}.rad`;
  await fs.writeFile(path.join(work,input),restartDeck(deck,run,step>0?keep*step:0));
  return {run,input,start:checkpoint.time,cyclesBefore};
}

// Copies the restart file aside under a new name, then points the state at it,
// then removes the previous copy: an interruption at any step leaves a
// consistent checkpoint (old or new).
async function keepCheckpoint(work,root,run,restart,reached){
  const state=await readState(work)||{root,runs:[{run:1,start:0,cyclesBefore:0}]};
  const serial=(state.checkpoint?.serial||0)+1,file=`tensora-checkpoint-${serial}.rst`;
  await fs.copyFile(restart,path.join(work,file+'.tmp'));
  await fs.rename(path.join(work,file+'.tmp'),path.join(work,file));
  const previous=state.checkpoint?.file||(state.checkpoint?CHECKPOINT_FILE:null);
  state.checkpoint={run,...reached,serial,file};
  await writeState(work,state);
  if(previous&&previous!==file)await fs.rm(path.join(work,previous),{force:true}).catch(()=>{});
  return reached;
}

// Asks the running Engine for a restart file and keeps a copy as the checkpoint.
function writeCheckpoint(work,root,run,{isRunning=()=>true,timeoutMs=180000}={}){
  return async()=>{
    const control=path.join(work,`${root}_${pad(run)}.ctl`),restart=path.join(work,`${root}_${pad(run)}_0001.rst`);
    const before=(await stat(restart))?.mtimeMs||0;
    await fs.writeFile(control,'/RFILE\n');
    const deadline=Date.now()+timeoutMs;
    let reached=null,last=null;
    while(Date.now()<deadline){
      await sleep(100);
      if(!reached){
        const text=await fs.readFile(control,'latin1').catch(()=>'');
        if(text&&!text.trimStart().startsWith('/')){
          const time=Number(text.match(/^\s*TIME\s+=\s*([-+0-9.Ee]+)/m)?.[1]);
          const cycle=Number(text.match(/^\s*CYCLE\s+=\s*(\d+)/m)?.[1]);
          if(Number.isFinite(time))reached={time,cycle:Number.isFinite(cycle)?cycle:0};
        }
      }
      const current=await stat(restart);
      if(reached&&current&&current.mtimeMs>before&&current.size>0){
        // The file is complete once its size and time stay unchanged for a while
        // (large restart files are written in several buffered chunks).
        if(last&&last.size===current.size&&last.mtimeMs===current.mtimeMs){
          if(Date.now()-last.since>=STABLE_MS)return await keepCheckpoint(work,root,run,restart,reached);
        }else last={size:current.size,mtimeMs:current.mtimeMs,since:Date.now()};
      }
      if(!isRunning())break;
    }
    await fs.rm(control,{force:true}).catch(()=>{});
    throw Error('OpenCourant 引擎在规定时间内没有写出重启文件。');
  };
}

// Runs the Engine (fresh or continued) with pause checkpoints enabled.
// `execute` is blast3d-runner's execute(); `args` are the arguments after "-i <deck>".
async function runEngine({work,root,deck,resume,next,execute,command,args=[],options,checkpoint={}}){
  const prepared=await prepareEngine(work,root,deck,resume,next);
  let running=true;
  const write=writeCheckpoint(work,root,prepared.run,{isRunning:()=>running});
  const release=RunControl.onCheckpoint(async()=>{
    const reached=await write();
    // Keep solver-local time in the restart state and report model time to the UI.
    const time=reached.time+(checkpoint.timeOffset||0);
    const fraction=checkpoint.endTime>0?Math.min(1,time/checkpoint.endTime):null;
    return {work,...checkpoint,...reached,time,fraction,root};
  });
  try{
    const outcome=await execute(command,['-i',prepared.input,...args],options);
    return {...prepared,...(typeof outcome==='object'&&outcome?outcome:{code:outcome})};
  }finally{running=false;release();}
}

// Listing text of all Engine runs in order (the last run decides NORMAL TERMINATION).
async function engineListing(work,root){
  const state=await readState(work);
  const runs=state?.runs?.length?state.runs:[{run:1}];
  const parts=[];
  for(const entry of runs)parts.push(await fs.readFile(path.join(work,`${root}_${pad(entry.run)}.out`),'latin1').catch(()=>''));
  return {text:parts.join('\n'),last:parts.at(-1)||'',lastRun:runs.at(-1).run,cyclesBefore:runs.at(-1).cyclesBefore||0,
    lastOut:`${root}_${pad(runs.at(-1).run)}.out`};
}

// th_to_csv of every run's time history, joined at the restart times.
async function timeHistoryCsv(work,root,convert){
  const state=await readState(work);
  const runs=state?.runs?.length?state.runs:[{run:1,start:0}];
  let head=null;const rows=[];
  for(let i=0;i<runs.length;i++){
    const name=`${root}T${String(runs[i].run).padStart(2,'0')}`;
    if(!(await stat(path.join(work,name))))continue;
    await convert(name);
    const text=await fs.readFile(path.join(work,name+'.csv'),'latin1').catch(()=>null);
    if(!text)continue;
    const lines=text.split(/\r?\n/);
    head??=lines[0];
    const end=i+1<runs.length?runs[i+1].start:Infinity;
    const tolerance=Number.isFinite(end)?1e-9*Math.max(Math.abs(end),1e-30):0;
    for(const line of lines.slice(1)){
      if(!line.trim())continue;
      const time=Number(line.split(',')[0]);
      if(Number.isFinite(time)&&time>=end-tolerance)continue;
      rows.push(line);
    }
  }
  return head===null?null:[head,...rows].join('\n')+'\n';
}

module.exports={prepareEngine,writeCheckpoint,runEngine,engineListing,timeHistoryCsv,restartDeck,animationStep,readState,STATE,CHECKPOINT_FILE};
