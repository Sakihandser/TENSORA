'use strict';
// Pause / continue of solver runs and pause checkpoints (run-control.js).
// run-control wraps child_process.spawn, so it loads before spawn is taken.
const RunControl=require('../run-control');
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawn}=require('node:child_process');

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'tensora-run-control-'));
RunControl.setCheckpointDirectory(path.join(temp,'checkpoints'));
test.after(()=>fs.rmSync(temp,{recursive:true,force:true}));

test('payload key ignores volatile fields and separates modules',()=>{
  const a=RunControl.payloadKey('dynamics',{model:{x:1},savedAt:'2026-01-01',settings:{threads:4,end:1}});
  const b=RunControl.payloadKey('dynamics',{model:{x:1},savedAt:'2026-02-02',settings:{threads:8,end:1}});
  assert.equal(a,b);
  assert.match(a,/^[a-f0-9]{40}$/);
  assert.notEqual(a,RunControl.payloadKey('blast3d',{model:{x:1},settings:{end:1}}));
  assert.notEqual(a,RunControl.payloadKey('dynamics',{model:{x:2},settings:{end:1}}));
});

test('pause freezes the solver process tree and the run clock; continue thaws both',async()=>{
  const controller=new AbortController();
  const run=RunControl.begin({id:'pause-test',module:'test',signal:controller.signal});
  await RunControl.within(run,async()=>{
    let ticks=0;
    const child=spawn(process.execPath,['-e','setInterval(()=>process.stdout.write("."),50)'],{stdio:['ignore','pipe','ignore']});
    child.stdout.on('data',chunk=>{ticks+=chunk.length;});
    try{
      await sleep(500);
      assert.ok(ticks>0,'child is running');
      const paused=await run.pause();
      assert.equal(paused.state,'paused');
      assert.equal(paused.durable,false);
      await sleep(200);
      const frozenTicks=ticks,frozenClock=RunControl.now();
      await sleep(700);
      assert.ok(ticks-frozenTicks<=1,`no output while paused (${ticks-frozenTicks})`);
      assert.equal(RunControl.now(),frozenClock,'run clock stops while paused');
      const resumed=await run.resume();
      assert.equal(resumed.state,'running');
      await sleep(500);
      assert.ok(ticks>frozenTicks+2,'child runs again after continue');
    }finally{
      await run.resume();
      child.kill();
    }
  });
  await RunControl.finish(run);
  assert.equal(RunControl.get('pause-test'),null);
});

test('run timeout does not count paused time',async()=>{
  const run=RunControl.begin({id:'timeout-test',module:'test'});
  let fired=false;
  await RunControl.within(run,async()=>{
    RunControl.setRunTimeout(()=>{fired=true;},400);
    await run.pause();
    await sleep(700);
    assert.equal(fired,false);
    await run.resume();
    await sleep(700);
    assert.equal(fired,true);
  });
  await RunControl.finish(run);
});

test('checkpoint survives only an interrupted paused run, and resolveResume offers it',async()=>{
  const payload={model:'m',settings:{end:1}};
  const work=path.join(temp,'work');fs.mkdirSync(work,{recursive:true});
  const plan=await RunControl.resolveResume('dynamics',payload,'ask');
  assert.equal(plan.conflict,null);

  // Interrupted (connection closed) while paused with a checkpoint: kept.
  let controller=new AbortController();
  let run=RunControl.begin({id:'cp-1',module:'dynamics',key:plan.key,signal:controller.signal});
  await RunControl.within(run,async()=>{
    RunControl.onCheckpoint(async()=>({work,time:0.25,endTime:1,fraction:0.25}));
    const info=await run.pause();
    assert.equal(info.durable,true);
    assert.equal(info.checkpoint.time,0.25);
    // While this run is open, a new request does not see its checkpoint.
    assert.equal((await RunControl.resolveResume('dynamics',payload,'ask')).conflict,null);
    controller.abort();
    assert.equal(RunControl.keepWork(work),true);
  });
  await RunControl.finish(run);
  assert.equal((await RunControl.listCheckpoints()).length,1);
  assert.equal(RunControl.holdsCheckpoint(temp),true);

  const ask=await RunControl.resolveResume('dynamics',payload,'ask');
  assert.equal(ask.conflict.time,0.25);
  assert.equal(ask.conflict.work,undefined,'public record hides the work folder');
  const resume=await RunControl.resolveResume('dynamics',payload,'continue');
  assert.equal(resume.resume.work,path.resolve(work));

  // A continued run that completes removes the checkpoint but not on its own the work folder.
  controller=new AbortController();
  run=RunControl.begin({id:'cp-2',module:'dynamics',key:resume.key,resume:resume.resume,signal:controller.signal});
  assert.equal(run.restart.time,0.25);
  await RunControl.finish(run);
  assert.equal((await RunControl.listCheckpoints()).length,0);

  // An explicit cancel discards the checkpoint even though the request was aborted.
  controller=new AbortController();
  run=RunControl.begin({id:'cp-3',module:'dynamics',key:plan.key,signal:controller.signal});
  await RunControl.within(run,async()=>{
    RunControl.onCheckpoint(async()=>({work,time:0.5,endTime:1,fraction:0.5}));
    await run.pause();
  });
  run.discarded=true;controller.abort();
  await RunControl.finish(run);
  assert.equal((await RunControl.listCheckpoints()).length,0);

  // "fresh" drops a stored checkpoint together with its work folder.
  controller=new AbortController();
  run=RunControl.begin({id:'cp-4',module:'dynamics',key:plan.key,signal:controller.signal});
  await RunControl.within(run,async()=>{
    RunControl.onCheckpoint(async()=>({work,time:0.75,endTime:1,fraction:0.75}));
    await run.pause();
  });
  controller.abort();await RunControl.finish(run);
  assert.equal((await RunControl.listCheckpoints()).length,1);
  await RunControl.resolveResume('dynamics',payload,'fresh');
  assert.equal((await RunControl.listCheckpoints()).length,0);
  assert.equal(fs.existsSync(work),false);
});

test('checkpoints carry the model label, size and exactness; a live run keeps its work folder',async()=>{
  const payload={model:'labelled'},key=RunControl.payloadKey('deformation',payload);
  const work=path.join(temp,'work-live');fs.mkdirSync(work,{recursive:true});
  fs.writeFileSync(path.join(work,'restart.rst'),Buffer.alloc(2048));
  let controller=new AbortController();
  let run=RunControl.begin({id:'live-1',module:'deformation',key,label:'梁 A',signal:controller.signal});
  await RunControl.within(run,async()=>{
    RunControl.onCheckpoint(async()=>({work,time:0.1,endTime:1,fraction:0.1,exact:false}));
    const info=await run.pause();
    assert.equal(info.written,true);
    assert.equal(info.checkpoint.label,'梁 A');
    assert.equal(info.checkpoint.exact,false);
  });
  controller.abort();await RunControl.finish(run);
  const [listed]=await RunControl.listCheckpoints();
  assert.equal(listed.label,'梁 A');assert.equal(listed.bytes,2048);assert.equal(listed.inUse,false);

  // While a continuation uses the checkpoint, neither "fresh" nor a delete removes its work folder.
  const plan=await RunControl.resolveResume('deformation',payload,'continue');
  controller=new AbortController();
  run=RunControl.begin({id:'live-2',module:'deformation',key,resume:plan.resume,signal:controller.signal});
  assert.equal(run.label,'梁 A');
  assert.equal(RunControl.inUse(key),true);
  assert.equal((await RunControl.listCheckpoints())[0].inUse,true);
  await RunControl.dropCheckpoint(key,{removeWork:true});
  assert.equal(fs.existsSync(work),true);
  await RunControl.finish(run);
  assert.equal(RunControl.inUse(key),false);
});

test('a run of the same request without a checkpoint leaves a stored one alone; a newer checkpoint replaces its work folder',async()=>{
  const payload={model:'owner'},key=RunControl.payloadKey('blast3d',payload);
  const older=path.join(temp,'work-older'),newer=path.join(temp,'work-newer');
  fs.mkdirSync(older,{recursive:true});fs.mkdirSync(newer,{recursive:true});
  let controller=new AbortController();
  let run=RunControl.begin({id:'own-1',module:'blast3d',key,signal:controller.signal});
  await RunControl.within(run,async()=>{RunControl.onCheckpoint(async()=>({work:older,time:0.2,endTime:1,fraction:0.2}));await run.pause();});
  controller.abort();await RunControl.finish(run);
  assert.equal((await RunControl.listCheckpoints()).length,1);

  // An API call of the same request without X-Tensora-Resume runs fresh and completes.
  run=RunControl.begin({id:'own-2',module:'blast3d',key,signal:new AbortController().signal});
  await RunControl.finish(run);
  assert.equal((await RunControl.listCheckpoints()).length,1,'the earlier checkpoint is still offered');

  // Another fresh run pauses and is cut off: its checkpoint replaces the older one and its folder.
  controller=new AbortController();
  run=RunControl.begin({id:'own-3',module:'blast3d',key,signal:controller.signal});
  await RunControl.within(run,async()=>{RunControl.onCheckpoint(async()=>({work:newer,time:0.6,endTime:1,fraction:0.6}));await run.pause();});
  controller.abort();await RunControl.finish(run);
  const list=await RunControl.listCheckpoints();
  assert.equal(list.length,1);assert.equal(list[0].time,0.6);
  assert.equal(fs.existsSync(older),false,'replaced work folder removed');
  assert.equal(fs.existsSync(newer),true);
  await RunControl.dropCheckpoint(key,{removeWork:true});
});

test('run info reports label, start time, pause-free elapsed time and the latest progress',async()=>{
  const run=RunControl.begin({id:'info',module:'dynamics',label:'板'});
  run.progress={phase:'engine',fraction:0.5};
  await sleep(120);
  await run.pause();
  const paused=run.info();
  await sleep(300);
  const later=run.info();
  assert.equal(later.label,'板');
  assert.equal(later.state,'paused');
  assert.deepEqual(later.progress,{phase:'engine',fraction:0.5});
  assert.ok(Date.parse(later.startedAt)<=Date.now());
  assert.ok(paused.elapsedMs>=100);
  assert.equal(later.elapsedMs,paused.elapsedMs,'elapsed time stops while paused');
  await RunControl.finish(run);
  assert.equal(RunControl.list().includes(run),false);
});

test('a disconnect during the checkpoint write leaves the run unfrozen',async()=>{
  const controller=new AbortController(),work=path.join(temp,'work-abort');fs.mkdirSync(work,{recursive:true});
  const run=RunControl.begin({id:'abort-pausing',module:'dynamics',key:RunControl.payloadKey('dynamics',{abort:true}),signal:controller.signal});
  await RunControl.within(run,async()=>{
    let release;
    RunControl.onCheckpoint(()=>new Promise(resolve=>{release=()=>resolve({work,time:1,endTime:2,fraction:0.5});}));
    const pausing=run.pause();
    await sleep(50);
    controller.abort();release();
    const info=await pausing;
    assert.equal(info.state,'running');
    assert.equal(info.written,false);
  });
  await RunControl.finish(run);
});

test('a pause that finishes after the run ended stores no checkpoint',async()=>{
  const controller=new AbortController(),work=path.join(temp,'work-late');fs.mkdirSync(work,{recursive:true});
  const run=RunControl.begin({id:'late',module:'dynamics',key:RunControl.payloadKey('dynamics',{late:true}),signal:controller.signal});
  let release;
  await RunControl.within(run,async()=>{
    RunControl.onCheckpoint(()=>new Promise(resolve=>{release=()=>resolve({work,time:1,endTime:2,fraction:0.5});}));
    const pausing=run.pause();
    await sleep(50);
    controller.abort();                 // TENSORA closed while the solver was writing
    await RunControl.finish(run);
    release();
    const info=await pausing;
    assert.equal(info.written,false);
  });
  assert.equal((await RunControl.listCheckpoints()).length,0);
});

test('OpenCourant continuation trims later frames and switches checkpoint files safely',async()=>{
  const Restart=require('../opencourant-restart');
  const work=path.join(temp,'oc');fs.mkdirSync(work,{recursive:true});
  const deck='/RUN/model/1\n0.01\n/ANIM/DT\n0 0.001\n/TFILE/0\n1e-5\n/END\n';
  assert.equal(Restart.animationStep(deck),0.001);
  assert.match(Restart.restartDeck(deck,3,0.004),/^\/RUN\/model\/3$/m);
  assert.match(Restart.restartDeck(deck,3,0.004),/\/ANIM\/DT\n0\.004 0\.001/);
  assert.throws(()=>Restart.restartDeck('/BEGIN\n',2,0),/RUN/);
  const fresh=await Restart.prepareEngine(work,'model',deck,null);
  assert.equal(fresh.run,1);
  // Frames 0..6 written, the checkpoint at t = 0.0042 keeps frames 1..5 (t <= 0.004).
  for(let i=1;i<=7;i++)fs.writeFileSync(path.join(work,`modelA${String(i).padStart(3,'0')}`),'');
  fs.writeFileSync(path.join(work,'modelT01'),'');
  fs.writeFileSync(path.join(work,'model_0001_0001.rst'),'restart-1');
  const state=await Restart.readState(work);
  // Legacy checkpoint file name (state without `file`).
  fs.writeFileSync(path.join(work,Restart.CHECKPOINT_FILE),'checkpoint');
  state.checkpoint={run:1,time:0.0042,cycle:420};
  fs.writeFileSync(path.join(work,Restart.STATE),JSON.stringify(state));
  const continued=await Restart.prepareEngine(work,'model',deck,{work});
  assert.deepEqual([continued.run,continued.start,continued.cyclesBefore],[2,0.0042,420]);
  const names=fs.readdirSync(work);
  assert.deepEqual(names.filter(n=>/^modelA/.test(n)).sort(),['modelA001','modelA002','modelA003','modelA004','modelA005']);
  assert.equal(fs.readFileSync(path.join(work,'model_0001_0001.rst'),'utf8'),'checkpoint');
  assert.match(fs.readFileSync(path.join(work,'model_0002.rad'),'utf8'),/\/RUN\/model\/2\n[\s\S]*\/ANIM\/DT\n0\.005 0\.001/);
  // A missing checkpoint file is reported instead of continuing from nothing.
  fs.rmSync(path.join(work,Restart.CHECKPOINT_FILE));
  await assert.rejects(Restart.prepareEngine(work,'model',deck,{work}),/检查点文件不完整/);
});
