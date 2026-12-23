// Material libraries of the study modules (Node and browser). Every module owns its library,
// stored in studies/materials/<module>/library.json; what a card holds is declared once in
// StudyRegistry (`material` and `card` of the module). Values use the units of the form.
(function(root,factory){
  const api=factory(typeof module==='object'&&module.exports?require('./registry'):root.StudyRegistry);
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.StudyMaterials=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(R){
  'use strict';
  const BASES={
    primary:['文献或数据表原值','Published value'],
    derived:['由文献参数换算','Converted from published parameters'],
    typical:['标准或手册常用值，使用前请核对','Usual standard or handbook value; verify before use'],
    user:['用户输入','User input']
  };
  const text=(value,limit)=>String(value??'').trim().slice(0,limit);
  const blank=v=>v===undefined||v===null||v==='';

  function entry(moduleId,raw){
    const m=R.get(moduleId),name=text(raw?.name,160);
    if(!name)throw Error('请填写材料名称。');
    const id=text(raw.id,80);
    if(!/^[\w.-]{1,80}$/.test(id))throw Error('材料卡编号无效。');
    const categories=m.categories.map(c=>c[0]),category=categories.includes(raw.category)?raw.category:categories.at(-1);
    const values={};
    for(const f of R.cardFields(moduleId,category))if(!blank(raw.values?.[f.key]))values[f.key]=R.readValue(f,raw.values[f.key]);
    if(!Object.keys(values).length)throw Error(`材料“${name}”没有任何参数。`);
    if((m.unboundCategories||[]).includes(category)&&!(values.soundSpeed&&values.mediumDensity))throw Error(`传声介质“${name}”需要声速和密度。`);
    if(values.tempMin!==undefined&&values.tempMax!==undefined&&values.tempMin>values.tempMax)throw Error(`材料“${name}”的适用温度下限高于上限。`);
    const sourceUrl=text(raw.sourceUrl,400);
    return {id,name,...(text(raw.nameEn,160)?{nameEn:text(raw.nameEn,160)}:{}),category,color:/^#[0-9a-f]{6}$/i.test(raw.color)?raw.color:'#5b7b9a',values,
      basis:BASES[raw.basis]?raw.basis:'user',source:text(raw.source,2000),...(text(raw.sourceEn,2000)?{sourceEn:text(raw.sourceEn,2000)}:{}),...(/^https?:\/\//.test(sourceUrl)?{sourceUrl}:{}),
      notes:text(raw.notes,4000),...(text(raw.notesEn,4000)?{notesEn:text(raw.notesEn,4000)}:{}),updatedAt:text(raw.updatedAt,40)||new Date().toISOString()};
  }
  function normalize(moduleId,raw){
    const materials=(Array.isArray(raw?.materials)?raw.materials:[]).map(card=>entry(moduleId,card)),seen=new Set();
    for(const card of materials){if(seen.has(card.id))throw Error(`材料卡编号重复：${card.id}`);seen.add(card.id);}
    return {version:1,module:moduleId,revision:Number.isSafeInteger(raw?.revision)&&raw.revision>0?raw.revision:1,updatedAt:text(raw?.updatedAt,40)||new Date().toISOString(),materials};
  }

  // Shape in which a request carries a card.
  const toRequest=card=>({id:card.id,name:card.name,...(card.nameEn?{nameEn:card.nameEn}:{}),values:card.values});
  // A card may be named by its id alone (automation); the library supplies the values.
  function expand(moduleId,settings,cards){
    const find=id=>{const card=cards.find(c=>c.id===id);if(!card)throw Error(`找不到材料卡：${id}`);return toRequest(card);};
    const out={...settings};
    if(settings?.cards)out.cards=Object.fromEntries(Object.entries(settings.cards).filter(([,v])=>v).map(([id,v])=>[id,typeof v==='string'?find(v):v]));
    const medium=R.get(moduleId).settings.find(f=>f.type==='card');
    if(medium&&settings?.[medium.key]&&settings[medium.key]!=='custom'&&!settings[`${medium.key}Card`]){
      const card=cards.find(c=>c.id===settings[medium.key]);
      if(card)out[`${medium.key}Card`]=toRequest(card);
    }
    return out;
  }
  const needsLibrary=settings=>Object.values(settings?.cards||{}).some(v=>typeof v==='string')||(typeof settings?.medium==='string'&&settings.medium!=='custom'&&!settings.mediumCard);

  const number=v=>v===0?'0':Math.abs(v)>=1e-3&&Math.abs(v)<1e5?String(Number(Number(v).toPrecision(4))):Number(v).toExponential(2).replace(/\.?0+e/,'e').replace('e+','e');
  // The symbol at the end of a label ("弹性模量 E" → "E"), else the label.
  const symbol=(field,language)=>{const label=field.label[language],match=label.match(/[\s]([A-Za-zα-ωσνρεμη[\]]{1,5})(?:（.*）| \(.*\))?$/u);return match?match[1]:label;};
  // One line with the leading values of a card.
  function describe(moduleId,card,{language=0,limit=4}={}){
    const parts=[];
    for(const f of R.cardFields(moduleId,card.category)){
      if(blank(card.values[f.key]))continue;
      parts.push(`${symbol(f,language)} ${number(card.values[f.key])}${f.unit?` ${f.unit}`:''}`);
      if(parts.length===limit)break;
    }
    return parts.join(' · ');
  }
  const bindable=(moduleId,cards)=>cards.filter(card=>!(R.get(moduleId).unboundCategories||[]).includes(card.category));
  const bindingKeys=id=>({active:`${id}MaterialId`,list:`${id}MaterialIds`});
  const BINDING_KEYS=R.LIBRARY_IDS.flatMap(id=>Object.values(bindingKeys(id)));

  return {BASES,entry,normalize,toRequest,expand,needsLibrary,describe,number,bindable,bindingKeys,BINDING_KEYS};
});
