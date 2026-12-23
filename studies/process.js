'use strict';
const RunControl=require('../run-control');
// Starts a bundled solver, streams its log and reads ASCII VTU files.
const fs=require('node:fs/promises');
const path=require('node:path');
const {spawn}=require('node:child_process');

const ROOT=path.join(__dirname,'..');
const PYTHON=path.join(ROOT,'third_party','phast','runtime-win-x64','python.exe');

function runTool(executable,args,{cwd,env=process.env,signal,timeoutMs,onLine}={}){
  return new Promise((resolve,reject)=>{
    if(signal?.aborted)return reject(Error('计算已取消。'));
    const child=spawn(executable,args,{cwd,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
    let log='',tail='',stopped=null;
    const kill=()=>{
      if(!child.pid)return;
      if(process.env.SystemRoot){
        const k=spawn(path.join(process.env.SystemRoot,'System32','taskkill.exe'),['/F','/T','/PID',String(child.pid)],{windowsHide:true,stdio:'ignore'});
        k.on('error',()=>child.kill());
      }else child.kill();
    };
    const stop=(code,message)=>{if(!stopped){stopped={code,message};kill();}};
    const abort=()=>stop('cancelled','计算已取消。');
    signal?.addEventListener('abort',abort,{once:true});
    const timer=RunControl.setRunTimeout(()=>stop('timeout','计算超时。'),timeoutMs);
    const append=b=>{
      const text=b.toString('utf8');
      log=(log+text).slice(-2_000_000);
      if(!onLine)return;
      tail+=text;
      const lines=tail.split(/\r?\n/);tail=lines.pop();
      lines.forEach(onLine);
    };
    child.stdout.on('data',append);child.stderr.on('data',append);
    const cleanup=()=>{timer.clear();signal?.removeEventListener('abort',abort);};
    child.on('error',error=>{cleanup();reject(error);});
    child.on('close',code=>{cleanup();if(onLine&&tail)onLine(tail);resolve({code,log,stopped});});
  });
}

// Nodal arrays of an ASCII VTU file: {name:{width,values}}.
async function readVtu(file){
  const text=await fs.readFile(file,'latin1');
  const body=text.slice(text.indexOf('<PointData'),text.indexOf('</PointData>'));
  const out={};
  // VTK may append <InformationKey> children after the numbers.
  const pattern=/<DataArray([^>]*)>([^<]*)(?:<(?!\/DataArray>)[^>]*>[^<]*)*<\/DataArray>/g;
  let match;
  while((match=pattern.exec(body))){
    const name=/Name="([^"]*)"/.exec(match[1])?.[1];
    if(!name)continue;
    if(/format="(?!ascii)/i.test(match[1]))throw Error('结果文件不是文本格式，无法读取。');
    const width=Number(/NumberOfComponents="(\d+)"/.exec(match[1])?.[1]||1);
    const parts=match[2].trim().split(/\s+/);
    const values=new Float64Array(parts.length);
    for(let i=0;i<parts.length;i++)values[i]=Number(parts[i]);
    out[name.toLowerCase()]={width,values};
  }
  return out;
}

module.exports={ROOT,PYTHON,runTool,readVtu};
