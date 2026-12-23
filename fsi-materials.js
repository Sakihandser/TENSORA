'use strict';
// Structural material cards of the fluid–structure module (library "fsi" of
// studies/materials). `settings.solidCards` maps a base material id to a card, given in
// full ({id,name,values}) or by its library id. The card replaces E, nu and density of the
// base material for every engine; its strength limits are compared with the computed stress.
const Registry=require('./studies/registry');
const Store=require('./studies/material-store');

async function readCards(raw){
  if(raw===undefined||raw===null)return new Map();
  if(typeof raw!=='object'||Array.isArray(raw))throw Error('结构材料卡（solidCards）格式无效。');
  const cards=new Map();
  let library=null;
  for(const [id,value] of Object.entries(raw)){
    if(!value)continue;
    let card=value;
    if(typeof value==='string'){
      library??=(await Store.read('fsi')).materials;
      card=library.find(entry=>entry.id===value);
      if(!card)throw Error(`找不到流固耦合结构材料卡：${value}`);
    }
    cards.set(String(id),Registry.readCard('fsi',card));
  }
  return cards;
}

// Returns the payload with the card values in place, and the cards that were used.
async function applySolidCards(payload){
  const {solidCards,...settings}=payload?.settings||{};
  const cards=await readCards(solidCards);
  if(!cards.size)return {payload:solidCards===undefined?payload:{...payload,settings},cards};
  const given=(value,scale,fallback)=>value===undefined?fallback:value*scale;
  if(payload.solid){
    const solid=payload.solid,materials=(solid.settings?.materials||[]).map(m=>{
      const v=cards.get(String(m.id))?.values;
      return v?{...m,elasticModulus:given(v.elasticModulus,1,m.elasticModulus),poissonRatio:given(v.poissonRatio,1,m.poissonRatio),density:given(v.density,1,m.density)}:m;
    });
    return {payload:{...payload,settings,solid:{...solid,settings:{...solid.settings,materials}}},cards};
  }
  const materials=Object.fromEntries(Object.entries(payload.model?.materials||{}).map(([id,m])=>{
    const v=cards.get(id)?.values;
    return [id,v?{...m,E:given(v.elasticModulus,1e9,m.E),nu:given(v.poissonRatio,1,m.nu),density:given(v.density,1,m.density)}:m];
  }));
  return {payload:{...payload,settings,model:{...payload.model,materials}},cards};
}

// Follows the largest von Mises stress of every carded material over the saved frames.
// A node on the border of two materials holds an average of both and is left out.
function strengthRecorder(payload,cards){
  if(!cards.size)return {add(){},result:()=>undefined};
  const mesh=payload.solid?.mesh,cells=mesh?mesh.tets:payload.model?.cells||[],roles=payload.settings?.volumeRoles||{};
  const materialOf=mesh?i=>(roles[String(mesh.tetVolumes[i])]||'solid')==='solid'?String(payload.solid.settings?.volumeMaterials?.[mesh.tetVolumes[i]]??''):null
    :i=>payload.model.cellRoles?.[i]==='solid'?String(payload.model.cellMaterials?.[i]??''):null;
  const names=new Map(mesh?(payload.solid.settings?.materials||[]).map(m=>[String(m.id),m.name]):Object.entries(payload.model?.materials||{}).map(([id,m])=>[id,m.name]));
  const owner=new Map(),used=new Map();
  cells.forEach((cell,i)=>{
    const id=materialOf(i);
    if(!id)return;
    if(!used.has(id))used.set(id,new Set());
    for(const n of cell){used.get(id).add(n);owner.set(n,owner.has(n)&&owner.get(n)!==id?null:id);}
  });
  const rows=[...cards].filter(([id])=>used.has(id)).map(([id,card])=>{
    const nodes=[...used.get(id)],own=nodes.filter(n=>owner.get(n)===id),v=card.values;
    const limitKind=v.allowableStress!==undefined?'allowable':v.yieldStrength!==undefined?'yield':null;
    return {nodes:own.length?own:nodes,row:{materialId:id,materialName:String(names.get(id)??id),card:{id:card.id,name:card.name,...(card.nameEn?{nameEn:card.nameEn}:{})},
      limitKind,limit:limitKind?1e6*(limitKind==='allowable'?v.allowableStress:v.yieldStrength):null,peak:null,frame:null,time:null,utilisation:null}};
  });
  return {
    add(vm,index,time=null){
      if(!vm)return;
      for(const {nodes,row} of rows)for(const n of nodes)if(Number.isFinite(vm[n])&&(row.peak===null||vm[n]>row.peak)){row.peak=vm[n];row.frame=index;row.time=time;}
    },
    result(){for(const {row} of rows)if(row.limit&&row.peak!==null)row.utilisation=row.peak/row.limit;return rows.map(r=>r.row);}
  };
}
module.exports={applySolidCards,strengthRecorder};
