// Thermo-mechanical specialty material card library shared by Node (server/tests)
// and browser (2D/3D thermo-mechanical setup, thermo-library page, material-bindings).
// Stores ambient & temperature-dependent thermal/mechanical parameters k(T), cp(T),
// alpha(T), E(T), nu(T), sy(T), Et(T), surface emissivity and service temperature limit.
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.ThermoLibrary=api;
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';

  const CATEGORIES=[
    {id:'metal',name:'金属与高温合金',color:'#5b7b9a'},
    {id:'heatsink',name:'热管理与电子封装',color:'#2a8c82'},
    {id:'concrete',name:'混凝土与水泥基',color:'#8d99a6'},
    {id:'rock',name:'岩石与地质材料',color:'#9a8470'},
    {id:'ceramic',name:'陶瓷与半导体',color:'#b8864b'},
    {id:'polymer',name:'高分子与隔热材料',color:'#6f8f7b'}
  ];
  const CATEGORY_IDS=CATEGORIES.map(c=>c.id);

  const MODELS=[
    {id:'elastic',name:'热弹性（线弹性 + 热膨胀）'},
    {id:'plastic',name:'J2 热弹塑性（含温变软化与塑性生热）'}
  ];
  const MODEL_IDS=MODELS.map(m=>m.id);

  function range(value,name,lo,hi,{openLo=false,nullable=false}={}){
    if(value===null||value===undefined||value===''){
      if(nullable)return null;
      throw Error(`${name}不能为空。`);
    }
    const n=Number(value);
    if(!Number.isFinite(n)||(openLo?!(n>lo):n<lo)||n>hi){
      throw Error(`${name}须在 ${lo} 至 ${hi} 之间。`);
    }
    return n;
  }

  function normalizeTempRow(raw){
    if(!raw||typeof raw!=='object')throw Error('温变参数表行无效。');
    const row={temp:range(raw.temp,'温度点',-273.14,1e5)};
    const k=range(raw.thermalConductivity,'温变导热系数 k',0,1e6,{openLo:true,nullable:true});
    const cp=range(raw.specificHeat,'温变比热容 cp',0,1e6,{openLo:true,nullable:true});
    const alpha=range(raw.thermalExpansion,'温变线膨胀系数 α',-1e-2,1e-2,{nullable:true});
    const E=range(raw.elasticModulus,'温变弹性模量 E',0,1e14,{openLo:true,nullable:true});
    const nu=range(raw.poissonRatio,'温变泊松比 ν',-0.999,0.4999,{nullable:true});
    const sy=range(raw.yieldStress,'温变屈服应力 σy',0,1e12,{openLo:true,nullable:true});
    const Et=range(raw.tangentModulus,'温变切线模量 Et',0,1e12,{nullable:true});
    if(k!==null)row.thermalConductivity=k;
    if(cp!==null)row.specificHeat=cp;
    if(alpha!==null)row.thermalExpansion=alpha;
    if(E!==null)row.elasticModulus=E;
    if(nu!==null)row.poissonRatio=nu;
    if(sy!==null)row.yieldStress=sy;
    if(Et!==null)row.tangentModulus=Et;
    if(E!==null&&Et!==null&&Et>=E)throw Error(`温度 ${row.temp} °C：切线模量 Et 必须小于弹性模量 E。`);
    return row;
  }

  function normalizeCard(raw={}){
    if(!raw||typeof raw!=='object')throw Error('热力材料卡参数无效。');
    const model=MODEL_IDS.includes(raw.model)?raw.model:'elastic';
    const thermalConductivity=range(raw.thermalConductivity,'导热系数 k',0,1e6,{openLo:true});
    const specificHeat=range(raw.specificHeat,'比热容 cp',0,1e6,{openLo:true});
    // Stored in SI (1/K) inside card.
    const thermalExpansion=range(raw.thermalExpansion,'线膨胀系数 α',-1e-2,1e-2);
    const density=range(raw.density,'参考密度 ρ',0,1e6,{openLo:true,nullable:true});
    const elasticModulus=range(raw.elasticModulus,'参考弹性模量 E',0,1e14,{openLo:true,nullable:true});
    const poissonRatio=range(raw.poissonRatio,'参考泊松比 ν',-0.999,0.4999,{nullable:true});
    const emissivity=range(raw.emissivity??0.7,'表面发射率 ε',0.01,1);
    const maxTemp=range(raw.maxTemp,'最高适用温度 Tmax',-273.14,1e5,{nullable:true});
    const out={
      model,
      thermalConductivity,
      specificHeat,
      thermalExpansion,
      emissivity,
      maxTemp,
      density,
      elasticModulus,
      poissonRatio
    };
    if(model==='plastic'){
      out.yieldStress=range(raw.yieldStress??235e6,'屈服应力 σy',0,1e12,{openLo:true});
      out.tangentModulus=range(raw.tangentModulus??0,'切线模量 Et',0,1e12);
      out.inelasticHeatFraction=range(raw.inelasticHeatFraction??0,'塑性生热系数 β',0,1);
      if(elasticModulus!==null&&out.tangentModulus>=elasticModulus){
        throw Error('切线模量 Et 必须小于弹性模量 E。');
      }
    }
    if(Array.isArray(raw.tempTable)&&raw.tempTable.length){
      if(raw.tempTable.length<2||raw.tempTable.length>50)throw Error('温变参数表至少需要 2 个温度点，最多 50 个。');
      const rows=raw.tempTable.map(normalizeTempRow).sort((a,b)=>a.temp-b.temp);
      for(let i=1;i<rows.length;i++){
        if(rows[i].temp<=rows[i-1].temp)throw Error('温变参数表的温度点不能重复。');
      }
      if(model==='plastic'){
        for(const row of rows){
          const effE=row.elasticModulus??elasticModulus;
          const effEt=row.tangentModulus??out.tangentModulus;
          if(effE!==null&&effEt!==null&&effEt>=effE){
            throw Error(`温度 ${row.temp} °C：切线模量 Et 必须小于弹性模量 E。`);
          }
        }
      }
      out.tempTable=rows;
    }else{
      out.tempTable=[];
    }
    return out;
  }

  function entry(raw){
    if(!raw||typeof raw!=='object')throw Error('热力材料记录无效。');
    const id=String(raw.id||'').trim();
    const name=String(raw.name||'').trim();
    if(!/^[a-zA-Z0-9_-]{1,100}$/.test(id))throw Error('热力材料 ID 无效。');
    if(!name||name.length>160)throw Error('请填写有效的热力材料名称（1–160 字符）。');
    const category=CATEGORY_IDS.includes(raw.category)?raw.category:'metal';
    const defaultColor=CATEGORIES.find(c=>c.id===category)?.color||'#5b7b9a';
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
      throw Error('热力耦合材料库格式无效。');
    }
    const revision=Number.isInteger(payload.revision)&&payload.revision>=0?payload.revision:0;
    const materials=payload.materials.map(entry);
    if(new Set(materials.map(m=>m.id)).size!==materials.length)throw Error('热力耦合材料库存在重复 ID。');
    return {version:1,revision,updatedAt:String(payload.updatedAt||new Date().toISOString()),materials};
  }

  function describe(record){
    const c=record?.card||record;
    if(!c)return '';
    const parts=[c.model==='plastic'?'J2 热弹塑性':'热弹性'];
    parts.push(`k ${Number(c.thermalConductivity.toPrecision(4))} W/(m·K)`);
    parts.push(`cp ${Math.round(c.specificHeat)} J/(kg·K)`);
    parts.push(`α ${Number((c.thermalExpansion*1e6).toPrecision(4))}×10⁻⁶/K`);
    if(Array.isArray(c.tempTable)&&c.tempTable.length>=2){
      parts.push(`温变 ${c.tempTable[0].temp}–${c.tempTable.at(-1).temp} °C`);
    }
    return parts.join(' · ');
  }

  // Convert a ThermoLibrary record into a settings.materials[matId] override card
  // consumed by ThermoSettings / thermo-model / thermo-calculix / thermo-mfem.
  function toMaterialOverride(record,{useTempTable=true}={}){
    if(!record)return null;
    const c=record.card||record;
    const out={
      cardId:record.id||null,
      cardName:record.name||null,
      thermalConductivity:c.thermalConductivity,
      specificHeat:c.specificHeat,
      thermalExpansion:c.thermalExpansion,
      emissivity:c.emissivity,
      maxTemp:c.maxTemp??null,
      model:c.model==='plastic'?'plastic':'elastic'
    };
    if(out.model==='plastic'){
      out.yieldStress=c.yieldStress;
      out.tangentModulus=c.tangentModulus;
      out.inelasticHeatFraction=c.inelasticHeatFraction||0;
    }
    if(useTempTable&&Array.isArray(c.tempTable)&&c.tempTable.length>=2){
      out.tempTable=c.tempTable.map(row=>({...row}));
    }
    return out;
  }

  return {
    CATEGORIES,CATEGORY_IDS,MODELS,MODEL_IDS,
    normalizeTempRow,normalizeCard,entry,normalizeLibraryCard:entry,normalize,describe,toMaterialOverride
  };
});
