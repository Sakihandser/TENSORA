'use strict';
// Run control through the HTTP port for API callers: detached runs, run listing,
// pause / continue of all runs, event re-attach, results and the CLI commands.
// run-control wraps child_process.spawn, so it loads before the server and runners.
const RunControl=require('../run-control');
const test=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');

const temp=fs.mkdtempSync(path.join(os.tmpdir(),'tensora-runs-api-'));
RunControl.setCheckpointDirectory(path.join(temp,'checkpoints'));
const {handleRequest}=require('../server');
const {removeRun}=require('../blast-runner');
const {blastRing}=require('./helpers/blast-ring');
const {parseCliArgs,runCommand}=require('../automation-api');

const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let base='';
const server=http.createServer((request,response)=>handleRequest(request,response).catch(error=>{
  if(!response.headersSent)response.writeHead(500);response.end(error.message);
}));
test.before(()=>new Promise(resolve=>server.listen(0,'127.0.0.1',()=>{base=`http://127.0.0.1:${server.address().port}`;resolve();})));
test.after(async()=>{
  server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
  fs.rmSync(temp,{recursive:true,force:true});
});

// NDJSON reader with explicit next() so a test can stop and continue reading.
function ndjson(response){
  const reader=response.body.getReader(),decoder=new TextDecoder();
  let text='';
  return {async next(){
    for(;;){
      const end=text.indexOf('\n');
      if(end>=0){const line=text.slice(0,end);text=text.slice(end+1);if(line.trim())return JSON.parse(line);continue;}
      const {value,done}=await reader.read();
      if(done)return null;
      text+=decoder.decode(value,{stream:true});
    }
  }};
}
const json=async(url,options)=>{const response=await fetch(base+url,options);return {status:response.status,headers:response.headers,body:await response.json()};};
const longBlast=()=>JSON.stringify({model:blastRing(),settings:{duration:.1,frames:201}});

test('a detached run keeps going without its connection and can be listed, paused, continued, monitored and cancelled',async t=>{
  const started=await fetch(base+'/api/blast-runs?detach=1',{method:'POST',
    headers:{'Content-Type':'application/json','X-Tensora-Run-Label':encodeURIComponent('环 A')},body:longBlast()});
  assert.equal(started.status,202);
  const info=await started.json();
  assert.match(info.runId,UUID);
  assert.equal(started.headers.get('x-specialty-run-id'),info.runId);
  assert.deepEqual([info.mode,info.module,info.label,info.state],['detached','blast2d','环 A','running']);
  assert.equal(info.eventsUrl,`/api/specialty-runs/${info.runId}/events`);
  t.after(()=>fetch(base+info.cancelUrl,{method:'POST'}).catch(()=>{}));

  assert.equal((await fetch(base+info.resultUrl)).status,202,'no result while running');

  // Monitor until the solver reports progress.
  const events=ndjson(await fetch(base+info.eventsUrl));
  const first=await events.next();
  assert.equal(first.type,'run-state');assert.equal(first.id,info.runId);
  for(let message=await events.next();;message=await events.next()){
    assert.ok(message,'event stream ended early');
    if(message.type==='progress'&&message.phase==='solving'&&message.fraction>0)break;
  }

  const listed=(await json('/api/specialty-runs')).body.runs.find(run=>run.id===info.runId);
  assert.equal(listed.mode,'detached');assert.equal(listed.progress.phase,'solving');assert.equal(listed.label,'环 A');

  // Pause everything, e.g. before taking the computer away.
  const pausedAll=await json('/api/specialty-runs/pause',{method:'POST'});
  assert.equal(pausedAll.status,200);
  const paused=pausedAll.body.runs.find(run=>run.id===info.runId);
  assert.equal(paused.state,'paused');
  assert.equal(paused.written,true,paused.note||'checkpoint written');
  assert.equal(paused.durable,true);
  const runState=await events.next();
  assert.equal(runState.type,'run-state');
  assert.ok(['pausing','paused'].includes(runState.state));

  const before=(await json(info.statusUrl)).body;
  await sleep(400);
  const after=(await json(info.statusUrl)).body;
  assert.equal(after.state,'paused');
  assert.equal(after.elapsedMs,before.elapsedMs,'calculation time stops while paused');
  const serverInfo=(await json('/api/server-info')).body;
  assert.ok(serverInfo.activeRuns.paused>=1&&serverInfo.activeRuns.detached>=1);

  const resumedAll=await json('/api/specialty-runs/resume',{method:'POST'});
  assert.equal(resumedAll.body.runs.find(run=>run.id===info.runId).state,'running');

  // Cancel: the monitor ends with the outcome and the result stays readable.
  assert.equal((await fetch(base+info.cancelUrl,{method:'POST'})).status,204);
  let last=null;
  for(let message=await events.next();message;message=await events.next())last=message;
  assert.ok(['result','error'].includes(last.type));
  const outcome=(await json(info.resultUrl)).body;
  assert.equal(outcome.state,'cancelled',JSON.stringify({...outcome,result:outcome.result&&{termination:outcome.result.termination,frames:outcome.result.frames?.length}}));assert.equal(outcome.ok,false);
  if(outcome.result?.id)t.after(()=>removeRun(outcome.result.id));
  const status=(await json(info.statusUrl)).body;
  assert.equal(status.state,'cancelled');assert.ok(status.finishedAt);
  assert.equal(status.durable,false);assert.equal(status.checkpoint,null);
  assert.equal((await fetch(base+info.pauseUrl,{method:'POST'})).status,409);
  // An explicit cancel discards the pause checkpoint.
  assert.deepEqual((await json('/api/checkpoints')).body.checkpoints,[]);
  const finished=(await json('/api/specialty-runs')).body;
  assert.equal(finished.runs.some(run=>run.id===info.runId),false);
  assert.equal(finished.finished.find(run=>run.id===info.runId).state,'cancelled');
});

test('a waiting call is registered too, and a short detached run reports its result',async t=>{
  // Plain POST that waits for the JSON response.
  const waiting=fetch(base+'/api/blast-runs',{method:'POST',headers:{'Content-Type':'application/json'},body:longBlast()});
  let run=null;
  for(let i=0;i<200&&!run;i++){
    run=(await json('/api/specialty-runs')).body.runs.find(item=>item.mode==='wait');
    if(!run)await sleep(50);
  }
  assert.ok(run,'waiting run listed');
  assert.equal(run.module,'blast2d');
  await fetch(`${base}/api/specialty-runs/${run.id}/cancel`,{method:'POST'});
  const response=await waiting;
  assert.equal(response.headers.get('x-specialty-run-id'),run.id);
  const partial=await response.json();
  if(partial.id)t.after(()=>removeRun(partial.id));
  // Only detached runs are kept after they end.
  assert.equal((await fetch(`${base}/api/specialty-runs/${run.id}`)).status,404);

  const started=await json('/api/blast-runs',{method:'POST',headers:{'Content-Type':'application/json','X-Tensora-Detach':'1'},
    body:JSON.stringify({model:blastRing({sectors:12,rings:2}),settings:{fracture:false,frames:3,pulse:.00005,duration:.0001}})});
  assert.equal(started.status,202);
  let outcome=null;
  for(let i=0;i<600;i++){
    const response=await fetch(base+started.body.resultUrl);
    if(response.status===200){outcome=await response.json();break;}
    assert.equal(response.status,202);
    await sleep(100);
  }
  assert.ok(outcome,'detached run finished');
  t.after(()=>removeRun(outcome.result.id));
  assert.equal(outcome.ok,true);assert.equal(outcome.state,'finished');
  assert.equal(outcome.result.frames.length,3);
  // A monitor attached after the end gets the state and the outcome line.
  const events=ndjson(await fetch(base+started.body.eventsUrl));
  assert.equal((await events.next()).state,'finished');
  assert.equal((await events.next()).type,'result');
  assert.equal(await events.next(),null);
});

test('automation CLI run-control commands',async()=>{
  assert.deepEqual(parseCliArgs(['--pause','all']).command,{action:'pause',target:'all'});
  assert.deepEqual(parseCliArgs(['--port','5200','--runs']).command,{action:'runs'});
  assert.throws(()=>parseCliArgs(['--cancel','all']),/任务编号无效/);
  assert.throws(()=>parseCliArgs(['--runs','--checkpoints']),/一次只能/);
  assert.throws(()=>parseCliArgs(['--all','--runs']),/不能与/);
  const listed=await runCommand(base+'/',{action:'runs'});
  assert.equal(listed.output.ok,true);assert.ok(Array.isArray(listed.output.runs));
  const pausedAll=await runCommand(base+'/',{action:'pause',target:'all'});
  assert.equal(pausedAll.output.ok,true);
  await assert.rejects(runCommand(base+'/',{action:'result',target:'00000000-0000-0000-0000-000000000000'}),/不存在/);
});
