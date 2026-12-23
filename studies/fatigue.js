'use strict';
// pyLife adapter: prepares the nodal stress history (own CalculiX static solution or
// an imported run) and starts bridge/run_fatigue.py on the bundled Python.
const fs=require('node:fs/promises');
const path=require('node:path');
const {existsSync}=require('node:fs');
const {ROOT,PYTHON,runTool}=require('./process');
const Ccx=require('./ccx');

const PACKAGES=path.join(ROOT,'third_party','pylife','site-packages');
const SOLVER='pyLife 2.3.1';
const COMPONENTS=['sxx','syy','szz','sxy','syz','sxz'];
const OUTPUT=['life','damage','safety','amplitude'];

async function run(m,s,ctx){
  const {dir}=ctx,N=m.coords.length,cyclic=s.analysis==='cyclic';
  const file=path.join(dir,'stress.bin');
  let startStop=false,frames,solver=SOLVER,threads=1,extra={},factors=null;
  if(cyclic){
    ctx.progress('stress',0);
    const solved=await Ccx.solveStatic(m,s,{...ctx,progress:()=>{}});
    solver=`${Ccx.SOLVER} + ${SOLVER}`;threads=solved.threads;
    extra=Object.fromEntries(['vm','ux','uy','uz','umag'].map(key=>[key,solved.fields[key]]));
    await fs.writeFile(file,Buffer.concat(COMPONENTS.map(key=>{const v=solved.fields[key];return Buffer.from(v.buffer,v.byteOffset,v.byteLength);})));
    frames=1;
    factors=s.loading==='table'?s.sequenceValues:[1,s.ratio];
  }else{
    // Imported history: planar results have no out-of-plane shear.
    const source=ctx.stress;
    frames=source.frames.length;
    // A single result is taken as start-stop operation: unloaded -> loaded -> unloaded.
    startStop=frames===1;if(startStop)frames=2;
    const zero=Buffer.alloc(N*4),handle=await fs.open(file,'w');
    try{if(startStop)for(let k=0;k<COMPONENTS.length;k++)await handle.write(zero);
    for(const index of source.frames){
      const fields=await source.read(index);
      for(const key of COMPONENTS){const v=fields[key];await handle.write(v?Buffer.from(v.buffer,v.byteOffset,v.byteLength):zero);}
    }}finally{await handle.close();}
  }
  // At an interface the node takes the weaker material.
  const cards=m.materials.map(mat=>({SD:mat.study.snSD*mat.study.surfaceFactor,ND:mat.study.snND,k:mat.study.snK,TS:mat.study.snTS,M:mat.study.meanSensitivity,Pf:mat.study.snPf/100}));
  const nodeMaterial=new Array(N).fill(0),seen=new Uint8Array(N);
  m.elements.forEach((e,k)=>{const c=m.elementMaterial[k];for(const n of e)if(!seen[n]||cards[c].SD<cards[nodeMaterial[n]].SD){seen[n]=1;nodeMaterial[n]=c;}});
  const output=path.join(dir,'fatigue.bin'),request=path.join(dir,'fatigue.json');
  await fs.writeFile(request,JSON.stringify({nodes:N,frames,stress:file,output,nodeMaterial,cards,factors,equivalent:s.equivalent,meanStress:s.meanStress,
    miner:s.miner,targetRepeats:s.targetRepeats,failureProbability:s.failureProbability/100}));
  ctx.progress('solving',0);
  const {code,log,stopped}=await runTool(PYTHON,['-I',path.join(__dirname,'bridge','run_fatigue.py'),PACKAGES,request],{cwd:dir,signal:ctx.signal,timeoutMs:ctx.timeoutMs,
    onLine:line=>{const p=/^progress (\d+) (\d+)/.exec(line);if(p)ctx.progress('solving',Number(p[1])/Number(p[2]));}});
  await fs.writeFile(path.join(dir,'solver.log'),log);
  if(stopped)throw Error(stopped.message);
  if(code)throw Error(`疲劳计算失败：${log.trim().split(/\r?\n/).at(-1)}`);
  const data=await fs.readFile(output),all=new Float32Array(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));
  const fields=Object.fromEntries(OUTPUT.map((key,k)=>[key,all.slice(k*N,(k+1)*N)]));
  Object.assign(fields,extra);
  await ctx.writeFrame(fields,0);
  await Promise.all([file,output].map(name=>fs.rm(name,{force:true})));
  let worst=-1;
  for(let i=0;i<N;i++)if(Number.isFinite(fields.life[i])&&(worst<0||fields.life[i]<fields.life[worst]||(fields.life[i]===fields.life[worst]&&fields.amplitude[i]>fields.amplitude[worst])))worst=i;
  if(worst<0)throw Error('没有得到有效的疲劳结果。');
  const life=10**fields.life[worst],endless=fields.life[worst]>=14.9;
  return {solver,cpuThreads:threads,hotSpot:worst,metrics:[
    {key:'life',label:['最短寿命','Shortest life'],value:endless?null:life,unit:'次',text:endless?['超过 10¹⁵ 次','over 10¹⁵ repeats']:null,level:life<s.targetRepeats?'error':'ok'},
    {key:'damage',label:['目标寿命内的损伤','Damage at the target life'],value:fields.damage[worst],unit:'1',level:fields.damage[worst]>=1?'error':fields.damage[worst]>=0.5?'warning':'ok'},
    {key:'safety',label:['最小安全系数','Lowest safety factor'],value:fields.safety[worst],unit:'1',level:fields.safety[worst]<1?'error':fields.safety[worst]<1.3?'warning':'ok'},
    {key:'amplitude',label:['最大等效应力幅','Peak equivalent amplitude'],value:fields.amplitude[worst]*1e-6,unit:'MPa'}
  ],notes:[...(startStop?[['所选结果只有一个时刻，按启停循环（零 → 该应力 → 零）评定。','The chosen run has a single result, so it is treated as start-stop cycles (zero, this stress, zero).']]:[]),['寿命以载荷历程的重复次数计。尖角与约束处存在应力奇异，应力随网格加密升高，该处寿命仅供参考。',
    'Life counts repeats of the whole history. Stress at sharp corners and supports grows as the mesh is refined, so treat life there with care.']],
    meta:{cards,frames}};
}

module.exports={run,SOLVER,available:()=>existsSync(PYTHON)&&existsSync(path.join(PACKAGES,'pylife'))};
