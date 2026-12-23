'use strict';
// Shared headless session with its own local service, profile and recovery draft.
const assert=require('node:assert/strict');
const {spawn,execFileSync}=require('node:child_process');
const fs=require('node:fs');
const fsp=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {setTimeout:delay}=require('node:timers/promises');


const root=path.resolve(__dirname,'../..');
const chrome=[process.env.TENSORA_TEST_BROWSER,path.join(root,'browser','chrome-win64','chrome.exe'),
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean).find(p=>fs.existsSync(p));
const killTree=pid=>{try{execFileSync(path.join(process.env.SystemRoot||'C:\\Windows','System32','taskkill.exe'),['/F','/T','/PID',String(pid)],{windowsHide:true,stdio:'ignore'});}catch{}};

async function openPage(url,profile){
  const child=spawn(chrome,['--headless=new','--no-first-run','--no-default-browser-check','--no-proxy-server','--use-gl=angle','--use-angle=swiftshader',
    '--disable-background-networking','--window-size=1500,1000','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],{windowsHide:true,stdio:'ignore'});
  let port=0,target=null;
  for(let i=0;i<200&&!target;i++){
    await delay(100);
    try{
      port||=Number((await fsp.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0]);
      target=(await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t=>t.type==='page');
    }catch{/* starting */}
  }
  assert.ok(target,'the headless browser did not open the page');
  const socket=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  let id=0;
  const pending=new Map(),errors=[];
  socket.onmessage=event=>{
    const m=JSON.parse(event.data);
    if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}
    else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
    else if(m.method==='Page.javascriptDialogOpening'){errors.push(`dialog: ${m.params.message}`);socket.send(JSON.stringify({id:++id,method:'Page.handleJavaScriptDialog',params:{accept:false}}));}
    else if(m.method==='Network.responseReceived'&&m.params.response.status>=400)errors.push(`HTTP ${m.params.response.status} ${m.params.response.url}`);
  };
  const send=(method,params={})=>new Promise(resolve=>{const n=++id;pending.set(n,resolve);socket.send(JSON.stringify({id:n,method,params}));});
  for(const domain of ['Runtime','Page','Network'])await send(`${domain}.enable`);
  await send('Page.navigate',{url});
  const evaluate=async code=>{
    const {result,error}=await send('Runtime.evaluate',{expression:`(async()=>{${code}})()`,awaitPromise:true,returnByValue:true});
    if(error)throw Error(error.message);
    if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);
    return result.result.value;
  };
  return {evaluate,errors,close:async()=>{try{socket.close();}catch{}killTree(child.pid);await delay(300);}};
}

async function startBrowser(t){
  const profile=await fsp.mkdtemp(path.join(os.tmpdir(),'tensora-browser-'));
  const server=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,windowsHide:true,env:{...process.env,TENSORA_RECOVERY_DIR:path.join(profile,'recovery'),PORT:'0',FEM_OPEN_BROWSER:'0'},stdio:['ignore','pipe','pipe']});
  let output='',page=null;
  server.stdout.on('data',d=>{output+=d;});server.stderr.on('data',d=>{output+=d;});
  t.after(async()=>{
    await page?.close();killTree(server.pid);
    await fsp.rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200}).catch(()=>{});
  });
  let url;
  for(let i=0;i<150&&!url;i++){await delay(100);url=output.match(/https?:\/\/(?:localhost|127\.0\.0\.1):\d+/)?.[0];}
  assert.ok(url,`the server did not start: ${output}`);
  page=await openPage(url,profile);
  const {evaluate}=page;
  // Asked anew each time: the document may still be replaced while the page is loading.
  let ready=false;
  for(let i=0;i<120&&!ready;i++){await delay(100);ready=await evaluate("return document.readyState==='complete'&&typeof tensoraStudies!=='undefined'&&typeof tensoraStudies3d!=='undefined'&&materialLibrary.length>0;").catch(()=>false);}
  assert.ok(ready,`the application did not load: ${await evaluate("return JSON.stringify([location.href,document.readyState,typeof femI18n,typeof tensoraStudies,typeof tensoraStudies3d,typeof materialLibrary==='undefined'?null:materialLibrary.length,document.title])")} ${page.errors.join('; ')}`);
  return page;
}
module.exports={chrome,startBrowser};
