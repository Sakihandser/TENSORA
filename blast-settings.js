// Shared browser/server settings for the 2D OpenCourant blast chain; all solver inputs use SI units.
// Only quantities that the OpenCourant/MFEM decks consume are kept. Keys stored by
// older models (time step, gas cells, vents, plane stress, ...) are dropped here.
(function(root) {
  const node=typeof module!=='undefined'&&module.exports;
  const Gas=node?require('./gas-eos'):root.GasEOS;
  const Deletion=node?require('./element-deletion'):root.ElementDeletion;
  // Distorted-element deletion of the rock (0 off / 1 on): minimum and maximum area
  // ratio of a slab cell (0 = no maximum) and the element time step below which a
  // cell is deleted (s, 0 = automatic: 1 % of the initial stable step).
  const defaults = Object.freeze({x:0,y:0,radius:.1,chargeRadius:.1,pressure:10e6,pulse:1e-4,duration:1e-3,
    damping:0,frames:61,boundary:0,loadMode:0,confineX:0,confineY:0,timeLimitSeconds:1800,planeMode:1,
    sourceMode:0,productEOS:0,productDensity:1000,productEnergy:1e6,productGamma:1.3,detonationVelocity:2000,
    jwlA:0,jwlB:0,jwlR1:4.5,jwlR2:1.1,jwlOmega:.3,
    airDensity:1.2,airPressure:101325,airGamma:1.4,airEOS:0,rockModel:3,
    deleteDistorted:0,minVolumeRatio:.1,maxVolumeRatio:0,deleteMinTimeStep:0,delay:0});
  // Multi-hole blasting: the flat keys describe borehole 1; extraCharges lists the other
  // boreholes {x, y, radius (cavity wall), chargeRadius, delay, pressure, pulse (pressure
  // mode), explosive (gas mode, optional product parameters; default = borehole 1)}.
  const MAX_CHARGES=32;
  const EXPLOSIVE_FIELDS=["productEOS","productDensity","productEnergy","productGamma","detonationVelocity","jwlA","jwlB","jwlR1","jwlR2","jwlOmega"];
  function normalizeCharges(list,settings){
    if(list==null)return [];
    if(!Array.isArray(list))throw new Error('附加炮孔设置无效。');
    if(list.length>MAX_CHARGES-1)throw new Error(`最多支持 ${MAX_CHARGES} 个炮孔。`);
    return list.map((raw,k)=>{
      const label=`炮孔 ${k+2}`;
      const num=(value,name)=>{const n=Number(value);if(value===null||value===''||!Number.isFinite(n))throw new Error(`${label}：${name}无效。`);return n;};
      const c=raw&&typeof raw==='object'?raw:{};
      const out={x:num(c.x,'中心 x'),y:num(c.y,'中心 y'),chargeRadius:num(c.chargeRadius??c.radius,'装药半径'),delay:num(c.delay??0,'起爆延时')};
      out.radius=num(c.radius??out.chargeRadius,'孔壁半径');
      if(!(out.radius>0)||!(out.chargeRadius>0))throw new Error(`${label}：孔壁半径和装药半径须大于零。`);
      if(out.chargeRadius>out.radius*(1+1e-8))throw new Error(`${label}：装药半径大于炮孔半径。`);
      if(out.delay<0||out.delay>=settings.duration)throw new Error(`${label}：起爆延时须在 0 与模拟时长之间。`);
      if(settings.sourceMode===0){
        out.pressure=num(c.pressure??settings.pressure,'峰值压力');out.pulse=num(c.pulse??settings.pulse,'脉冲时长');
        if(out.pressure<0||!(out.pulse>0))throw new Error(`${label}：峰值压力不能为负，脉冲时长须大于零。`);
      }else if(c.explosive&&typeof c.explosive==='object'){
        const explosive={};for(const key of EXPLOSIVE_FIELDS)explosive[key]=num(c.explosive[key],`炸药参数 ${key}`);
        // The same product checks as borehole 1 (normalize throws on invalid products).
        normalize({...settings,...explosive,extraCharges:[],delay:0});
        out.explosive=explosive;out.explosiveName=String(c.explosiveName||'').slice(0,160);
        if(c.explosiveId)out.explosiveId=String(c.explosiveId).slice(0,100);
      }
      return out;
    });
  }
  // All boreholes with their effective parameters (borehole 1 first).
  function charges(settings){
    const products=Object.fromEntries(EXPLOSIVE_FIELDS.map(key=>[key,settings[key]]));
    const first={x:settings.x,y:settings.y,radius:settings.radius,chargeRadius:settings.chargeRadius,delay:settings.delay||0,
      pressure:settings.pressure,pulse:settings.pulse,explosive:products,explosiveName:''};
    return [first,...(settings.extraCharges||[]).map(c=>({...c,pressure:c.pressure??settings.pressure,pulse:c.pulse??settings.pulse,explosive:c.explosive||products,explosiveName:c.explosiveName||''}))];
  }
  function normalize(input={}) {
    const settings={...defaults,...input};
    if(input.chargeRadius===undefined)settings.chargeRadius=input.radius ?? defaults.radius;
    for(const key of Object.keys(defaults)) {
      if(typeof settings[key]!=="number" || !Number.isFinite(settings[key])) throw new Error(`Invalid blast setting: ${key}`);
    }
    if(settings.radius<=0 || settings.chargeRadius<=0 || settings.pressure<0 || settings.pulse<=0 ||
      settings.duration<=0 || (settings.sourceMode===0 && settings.pulse>settings.duration) || settings.damping<0 ||
      !Number.isInteger(settings.frames) || settings.frames<2 || settings.frames>201) throw new Error("Invalid blast radius, pressure, times, damping or frame count.");
    if(![0,1,2,3].includes(settings.boundary) || ![0,1].includes(settings.loadMode) || settings.confineX<0 || settings.confineY<0 ||
      settings.timeLimitSeconds<1 || settings.timeLimitSeconds>7200) throw new Error("Invalid blast boundary, confinement or time limit.");
    if(settings.planeMode!==1)throw new Error('二维爆破只按平面应变计算，不支持平面应力。');
    if(![0,1].includes(settings.sourceMode) || ![0,1].includes(settings.productEOS) || settings.airEOS!==0)throw new Error("Invalid gas source or EOS mode.");
    if(!Number.isInteger(settings.rockModel) || settings.rockModel<0 || settings.rockModel>14)throw new Error("Invalid rock constitutive setting.");
    if(settings.sourceMode===1 && (!(settings.productDensity>0) || !(settings.productEnergy>0) ||
      (settings.productEOS===0 && !(settings.productGamma>1 && settings.productGamma<=10)) ||
      (settings.productEOS===1 && (settings.jwlA<0 || settings.jwlB<0 || !(settings.jwlR1>0) || !(settings.jwlR2>0) ||
        !(settings.jwlOmega>0 && settings.jwlOmega<=9) || (settings.jwlA===0 && settings.jwlB===0) || !(settings.detonationVelocity>0))) ||
      !(settings.airDensity>0) || !(settings.airPressure>0) || !(settings.airGamma>1 && settings.airGamma<=2)))throw new Error("Invalid gas/products parameters; JWL requires calibrated expansion coefficients and a detonation velocity.");
    const constraints=Gas.constraints(settings);if(constraints.errors.length)throw new Error(constraints.errors.map(e=>`${e.scope}：${e.message}`).join('\n'));
    if(![0,1].includes(settings.deleteDistorted))throw new Error('畸变单元删除开关无效。');
    if(settings.deleteDistorted===1){
      const d=Deletion.normalize({minVolumeRatio:settings.minVolumeRatio,maxVolumeRatio:settings.maxVolumeRatio,minTimeStep:settings.deleteMinTimeStep},{aspect:false});
      if(d.minTimeStep>=settings.duration)throw new Error('删除单元的最小时间步须小于模拟时长。');
    }
    if(settings.delay<0||settings.delay>=settings.duration)throw new Error('炮孔 1：起爆延时须在 0 与模拟时长之间。');
    const out=Object.fromEntries(Object.keys(defaults).map(key=>[key,settings[key]]));
    out.extraCharges=normalizeCharges(input.extraCharges,out);
    const all=charges(out);
    // Gas mode cannot delay a charge: ideal-gas products start fully reacted, and a JWL
    // charge in the OpenCourant LAW51 ALE cells initiates through its volumetric burn
    // term within ~10 μs whatever its detonation time (verified on the bundled engine).
    if(out.sourceMode===1&&all.some(c=>c.delay>0))
      throw new Error('气体（ALE）模式下各炮孔同时起爆，不能设置起爆延时：OpenCourant 的 ALE 炸药单元会在约 10 μs 内自行起爆，无法保持延时。微差（延时）起爆请改用孔壁压力模式，或三维 JWL 装药。');
    for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++)
      if(Math.hypot(all[i].x-all[j].x,all[i].y-all[j].y)<all[i].radius+all[j].radius)throw new Error(`炮孔 ${i+1} 与炮孔 ${j+1} 重叠，请检查中心坐标。`);
    return out;
  }
  // Settings saved by models of the removed legacy core may hold plane stress or EOS
  // without an OpenCourant card. Loading maps them to the only supported choices
  // (plane strain, ideal gap gas, ideal-gas products); new requests are still validated strictly.
  function migrate(stored={}){
    const {planeMode,airEOS,productEOS,...rest}=stored||{};
    const input={...rest,...([0,1].includes(productEOS)?{productEOS}:{})};
    // A stored hole list that no longer validates (e.g. delays saved for gas mode) is
    // dropped rather than blocking the model from loading; the run checks it again.
    try{return normalize(input);}catch(error){if(!input.extraCharges&&!input.delay)throw error;return normalize({...input,extraCharges:[],delay:0});}
  }
  const api={defaults,normalize,migrate,charges,MAX_CHARGES,EXPLOSIVE_FIELDS};
  if(typeof module!=="undefined" && module.exports) module.exports=api;
  else root.BlastSettings=api;
})(typeof window!=="undefined" ? window : globalThis);
