// Structural dynamics specialty material card library shared by Node (server/tests)
// and browser (2D/3D dynamics setup, dynamics-library page, material-bindings).
// Stores modal/Rayleigh damping parameters (zeta, f1, f2), dynamic contact friction,
// optional acoustic reference properties (rho, E, nu) and impact constitutive laws
// (elastic, bilinear plastic, and rate-dependent Johnson-Cook LAW2 for OpenCourant).
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.DynamicsLibrary=api;
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';

  const CATEGORIES=[
    {id:'steel',name:'钢材与合金钢',color:'#4f6f8f'},
    {id:'nonferrous',name:'轻合金与有色金属',color:'#6d879c'},
    {id:'concrete',name:'混凝土与砌体结构',color:'#8d99a6'},
    {id:'rock',name:'岩石与地质体',color:'#9a8470'},
    {id:'damping',name:'减振橡胶、复材与高分子',color:'#2a7f62'}
  ];
  const CATEGORY_IDS=CATEGORIES.map(c=>c.id);

  const MODELS=[
    {id:'elastic',name:'线弹性（模态 / 谐响应 / 瞬态 / 弹性碰撞）'},
    {id:'plastic',name:'双线性弹塑性（屈服 + 线性硬化 + 失效）'},
    {id:'jc',name:'Johnson–Cook 率相关冲击弹塑性（OpenCourant LAW2）'}
  ];
  const MODEL_IDS=MODELS.map(m=>m.id);

  function range(value,name,lo,hi,{openLo=false,openHi=false,nullable=false}={}){
    if(value===null||value===undefined||value===''){
      if(nullable)return null;
      throw Error(`${name}不能为空。`);
    }
    const n=Number(value);
    if(!Number.isFinite(n)||(openLo?!(n>lo):n<lo)||(openHi?!(n<hi):n>hi)){
      throw Error(`${name}须在 ${lo} 至 ${hi} 之间。`);
    }
    return n;
  }

  function normalizeCard(raw={}){
    if(!raw||typeof raw!=='object')throw Error('结构动力学材料卡参数无效。');
    const model=MODEL_IDS.includes(raw.model)?raw.model:'elastic';
    const dampingRatio=range(raw.dampingRatio??0.02,'模态阻尼比 ζ',0,0.99,{openHi:true});
    const refFreq1=range(raw.refFreq1??10,'瑞利参考频率 f₁',0,1e6,{openLo:true});
    const refFreq2=range(raw.refFreq2??200,'瑞利参考频率 f₂',0,1e6,{openLo:true});
    if(refFreq2<=refFreq1)throw Error('瑞利参考频率 f₂ 必须大于 f₁。');
    const friction=range(raw.friction??0.2,'动摩擦系数 μ',0,2,{nullable:true});
    const density=range(raw.density,'参考密度 ρ',0,1e6,{openLo:true,nullable:true});
    const elasticModulus=range(raw.elasticModulus,'参考弹性模量 E',0,1e14,{openLo:true,nullable:true});
    const poissonRatio=range(raw.poissonRatio,'参考泊松比 ν',-0.999,0.4999,{nullable:true});
    const out={
      model,
      dampingRatio,
      refFreq1,
      refFreq2,
      friction,
      density,
      elasticModulus,
      poissonRatio
    };
    if(model==='plastic'){
      out.yieldStress=range(raw.yieldStress??235e6,'屈服应力 σy',0,1e12,{openLo:true});
      out.tangentModulus=range(raw.tangentModulus??1e9,'切线模量 Et',0,1e12);
      out.failureStrain=range(raw.failureStrain??0,'失效塑性应变 εp,f',0,20);
      if(elasticModulus!==null&&out.tangentModulus>=elasticModulus){
        throw Error('切线模量 Et 必须小于弹性模量 E。');
      }
    }else if(model==='jc'){
      out.yieldStress=range(raw.yieldStress??235e6,'屈服强度 A',0,1e12,{openLo:true});
      out.hardeningCoeff=range(raw.hardeningCoeff??380e6,'硬化系数 B',0,1e12);
      // OpenCourant /MAT/PLAS_JOHNS (LAW2) requires 0 < n <= 1.
      out.hardeningExp=range(raw.hardeningExp??0.35,'硬化指数 n',0,1,{openLo:true});
      out.rateCoeff=range(raw.rateCoeff??0.02,'应变率系数 C',0,5);
      out.refStrainRate=range(raw.refStrainRate??1,'参考应变率 ε̇₀',0,1e6,{openLo:true});
      out.thermalExp=range(raw.thermalExp??1,'温度软化指数 m',0,10,{openLo:true});
      out.refTemp=range(raw.refTemp??293,'参考温度 Tr',0,1e4,{openLo:true});
      out.meltTemp=range(raw.meltTemp??1793,'熔化温度 Tm',0,2e4,{openLo:true});
      if(out.meltTemp<=out.refTemp)throw Error('熔化温度 Tm 必须大于参考温度 Tr。');
      out.volSpecificHeat=range(raw.volSpecificHeat??0,'体积比热 ρCp',0,1e10);
      out.failureStrain=range(raw.failureStrain??0,'失效塑性应变 εp,max',0,20);
    }
    return out;
  }

  function entry(raw){
    if(!raw||typeof raw!=='object')throw Error('动力学材料记录无效。');
    const id=String(raw.id||'').trim();
    const name=String(raw.name||'').trim();
    if(!/^[a-zA-Z0-9_-]{1,100}$/.test(id))throw Error('动力学材料 ID 无效。');
    if(!name||name.length>160)throw Error('请填写有效的动力学材料名称（1–160 字符）。');
    const category=CATEGORY_IDS.includes(raw.category)?raw.category:'steel';
    const defaultColor=CATEGORIES.find(c=>c.id===category)?.color||'#4f6f8f';
    const color=/^#[0-9a-fA-F]{6}$/.test(String(raw.color||''))?String(raw.color):defaultColor;
    const card=normalizeCard(raw.card||raw);
    return {
      id,
      name,
      category,
      color,
      card,
      source:String(raw.source||raw.sourceUrl||'').trim().slice(0,2000),
      notes:String(raw.notes||'').trim().slice(0,12000),
      updatedAt:String(raw.updatedAt||new Date().toISOString())
    };
  }

  function normalize(payload){
    if(!payload||!Array.isArray(payload.materials)||payload.materials.length>500){
      throw Error('结构动力学材料库格式无效。');
    }
    const revision=Number.isInteger(payload.revision)&&payload.revision>=0?payload.revision:0;
    const materials=payload.materials.map(entry);
    if(new Set(materials.map(m=>m.id)).size!==materials.length)throw Error('结构动力学材料库存在重复 ID。');
    return {version:1,revision,updatedAt:String(payload.updatedAt||new Date().toISOString()),materials};
  }

  // Rayleigh damping coefficients alpha (1/s) and beta (s) matching target zeta at f1 and f2.
  function rayleigh(record){
    const c=record?.card||record;
    if(!c)return {alpha:0,beta:0,f1:10,f2:200,zeta:0};
    const zeta=Number(c.dampingRatio)||0,f1=Number(c.refFreq1)||10,f2=Number(c.refFreq2)||200;
    if(!(zeta>0&&f1>0&&f2>f1))return {alpha:0,beta:0,f1,f2,zeta};
    const w1=2*Math.PI*f1,w2=2*Math.PI*f2;
    return {
      alpha:2*zeta*w1*w2/(w1+w2),
      beta:2*zeta/(w1+w2),
      f1,f2,zeta
    };
  }

  function rayleighZetaAt(record,freq){
    const r=rayleigh(record);
    if(!(freq>0)||!(r.zeta>0))return 0;
    const w=2*Math.PI*freq;
    return r.alpha/(2*w)+r.beta*w/2;
  }

  // Elastic wave speeds (m/s) and P-wave acoustic impedance (kg/(m^2*s)) from reference E, nu, rho.
  function waveSpeeds(record){
    const c=record?.card||record;
    if(!c)return null;
    const E=Number(c.elasticModulus),nu=Number(c.poissonRatio),rho=Number(c.density);
    if(!(E>0&&rho>0&&Number.isFinite(nu)&&nu>-1&&nu<0.5))return null;
    const cP=Math.sqrt(E*(1-nu)/((1+nu)*(1-2*nu)*rho));
    const cS=Math.sqrt(E/(2*(1+nu)*rho));
    const c0=Math.sqrt(E/rho);
    return {cP,cS,c0,impedance:rho*cP};
  }

  // Isothermal (T = Tr) flow stress sigma(epsP, strainRate) in Pa for preview curves.
  function flowStress(record,epsP,strainRate=1){
    const c=record?.card||record;
    if(!c||epsP<0)return null;
    if(c.model==='plastic'){
      return (c.yieldStress||0)+(c.tangentModulus||0)*epsP;
    }
    if(c.model==='jc'){
      const base=(c.yieldStress||0)+(c.hardeningCoeff||0)*Math.pow(Math.max(0,epsP),c.hardeningExp||1);
      const r0=c.refStrainRate||1;
      const rateRatio=Math.max(1,(Number(strainRate)||r0)/r0);
      return base*(1+(c.rateCoeff||0)*Math.log(rateRatio));
    }
    return null;
  }

  function describe(record){
    const c=record?.card||record;
    if(!c)return '';
    const modelLabel=c.model==='jc'?'Johnson–Cook 冲击':c.model==='plastic'?'双线性弹塑性':'线弹性';
    const parts=[modelLabel,`ζ ${Number((c.dampingRatio*100).toPrecision(3))}%`];
    if(c.model==='jc'){
      parts.push(`A ${Number((c.yieldStress/1e6).toPrecision(4))} MPa`);
      parts.push(`C ${Number(c.rateCoeff.toPrecision(3))}`);
    }else if(c.model==='plastic'){
      parts.push(`σy ${Number((c.yieldStress/1e6).toPrecision(4))} MPa`);
    }
    const ws=waveSpeeds(c);
    if(ws)parts.push(`cP ${Math.round(ws.cP)} m/s`);
    return parts.join(' · ');
  }

  // Convert a DynamicsLibrary record into the explicit material card payload consumed by
  // DynamicsSettings.normalizeCard and dynamics-explicit.js (OpenCourant LAW1 / LAW2).
  function toExplicitCard(record){
    if(!record)return {model:'elastic'};
    const c=record.card||record;
    if(c.model==='plastic'){
      return {
        model:'plastic',
        yieldStress:c.yieldStress,
        tangentModulus:c.tangentModulus,
        failureStrain:c.failureStrain||0
      };
    }
    if(c.model==='jc'){
      return {
        model:'linked',
        name:record.name||'Johnson–Cook 材料卡',
        card:{
          model:'jc',
          a:c.yieldStress,
          b:c.hardeningCoeff,
          n:c.hardeningExp,
          C:c.rateCoeff,
          rate0:c.refStrainRate,
          m:c.thermalExp,
          tMelt:c.meltTemp,
          tRef:c.refTemp,
          rhoCp:c.volSpecificHeat||0,
          epsMax:c.failureStrain||0,
          sigMax:0,
          tension:0,
          failure:{enabled:false,strainStart:2e-4,strainEnd:1e-3}
        }
      };
    }
    return {model:'elastic'};
  }

  return {
    CATEGORIES,CATEGORY_IDS,MODELS,MODEL_IDS,
    normalizeCard,entry,normalizeLibraryCard:entry,normalize,
    rayleigh,rayleighZetaAt,waveSpeeds,flowStress,describe,toExplicitCard
  };
});
