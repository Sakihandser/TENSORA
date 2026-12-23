'use strict';
// CAD drawings for the 2D sketch: ezdxf reads DXF, LibreDWG converts DWG to DXF first.
// The browser sends the file and gets its layers and curves; nothing is kept on disk.
const fs=require('node:fs/promises');
const fsSync=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {PYTHON,runTool}=require('./studies/process');

const FILE_LIMIT=40_000_000,TIMEOUT_MS=90_000;
const SITE=path.join(__dirname,'third_party','ezdxf','site-packages');
const DWG2DXF=path.join(__dirname,'third_party','libredwg','dwg2dxf.exe');
const BRIDGE=path.join(__dirname,'cad','read_dxf.py');

function status(){
  const dxf=[PYTHON,BRIDGE,path.join(SITE,'ezdxf','__init__.py')].every(fsSync.existsSync);
  return {dxf,dwg:dxf&&[DWG2DXF,path.join(path.dirname(DWG2DXF),'libredwg-0.dll')].every(fsSync.existsSync)};
}

// DWG files start with their version, for example AC1032; DXF is text or "AutoCAD Binary DXF".
function drawingKind(bytes){
  const head=bytes.subarray(0,22).toString('latin1');
  if(/^AC(1\.|10)\d\d/.test(head))return 'dwg';
  if(/^AutoCAD Binary DXF/.test(head))return 'dxf';
  return /^\uFEFF?\s*(0|999)\s*[\r\n]/.test(bytes.subarray(0,64).toString('utf8'))||/\bSECTION\b/.test(bytes.subarray(0,4096).toString('latin1'))?'dxf':null;
}

async function readDrawing(bytes,{signal}={}){
  if(!bytes?.length)throw Error('图纸文件为空。');
  if(bytes.length>FILE_LIMIT)throw Object.assign(Error('图纸文件须小于 40 MB。'),{statusCode:413});
  const kind=drawingKind(bytes),ready=status();
  if(!kind)throw Error('无法识别图纸格式，请选择 DXF 或 DWG 文件。');
  if(!ready.dxf||(kind==='dwg'&&!ready.dwg))throw Object.assign(Error('缺少图纸读取组件，请重新安装完整的软件包。'),{statusCode:503});
  const work=await fs.mkdtemp(path.join(os.tmpdir(),'tensora-cad-'));
  const run=async(exe,args)=>{
    const result=await runTool(exe,args,{cwd:work,signal,timeoutMs:TIMEOUT_MS,env:{...process.env,PYTHONDONTWRITEBYTECODE:'1',PYTHONUTF8:'1'}});
    if(result.stopped)throw Error(result.stopped.code==='timeout'?'图纸读取超时，请减少图纸内容后重试。':'图纸读取已取消。');
    return result;
  };
  try{
    await fs.writeFile(path.join(work,`input.${kind}`),bytes);
    if(kind==='dwg'){
      await run(DWG2DXF,['-y','-o','input.dxf','input.dwg']);
      if(!(await fs.stat(path.join(work,'input.dxf')).catch(()=>null))?.size)throw Error('无法读取该 DWG 文件，请在 CAD 软件中另存为 DXF 后导入。');
    }
    await run(PYTHON,[BRIDGE,SITE,'input.dxf','curves.json']);
    const data=JSON.parse(await fs.readFile(path.join(work,'curves.json'),'utf8').catch(()=>'{"ok":false}'));
    if(data.ok)return {...data,kind};
    if(data.code==='too-large')throw Error(`图纸包含超过 ${data.limit} 条曲线，请只保留需要计算的轮廓后重试。`);
    throw Error(kind==='dwg'?'无法读取该 DWG 文件，请在 CAD 软件中另存为 DXF 后导入。':'无法读取该 DXF 文件，文件可能已损坏。');
  }finally{await fs.rm(work,{recursive:true,force:true,maxRetries:3}).catch(()=>{});}
}

module.exports={FILE_LIMIT,drawingKind,readDrawing,status};
