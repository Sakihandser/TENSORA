// Structural material cards of the fluid–structure pages (2D and 3D). The cards live in the
// "fsi" library of the study material store; a base material uses its bound card unless
// another card, or the base values, are chosen on the page.
(function(){
  'use strict';
  const {L,h}=window.StudyUI,BASE='base';
  const store=()=>window.tensoraStudyMaterials;
  const cardOf=(id,choices)=>{
    const choice=choices?.[id];
    if(choice===BASE)return null;
    return (choice&&store()?.byId('fsi',choice))||store()?.active('fsi',id)||null;
  };
  const normalizeChoices=raw=>Object.fromEntries(Object.entries(raw&&typeof raw==='object'?raw:{}).filter(([,v])=>typeof v==='string'&&v).map(([id,v])=>[String(id),v.slice(0,80)]));
  // Cards sent with a calculation request (settings.solidCards).
  const request=(materials,choices)=>Object.fromEntries(materials.map(m=>[String(m.id),cardOf(String(m.id),choices)]).filter(([,card])=>card).map(([id,card])=>[id,window.StudyMaterials.toRequest(card)]));

  // materials: [{id,name,elasticModulus (GPa),poissonRatio,density}]
  function render(host,materials,choices,{changed=()=>{},structure='linear'}={}){
    if(!host)return;
    const unique=[...new Map(materials.map(m=>[String(m.id),m])).values()],cards=store()?.list('fsi')||[];
    host.replaceChildren(...unique.map(material=>{
      const id=String(material.id),bound=store()?.active('fsi',id),card=cardOf(id,choices),v=card?.values||{};
      const select=h('select',{'aria-label':L('结构材料卡','Structural material card'),on:{change:e=>{
        if(e.target.value)choices[id]=e.target.value;else delete choices[id];
        changed();
      }}},
      new Option(bound?`${L('绑定的材料卡：','Bound card: ')}${store().cardName(bound)}`:L('使用基础材料参数','Base material properties'),''),
      bound?new Option(L('使用基础材料参数','Base material properties'),BASE):null,
      cards.filter(c=>c.id!==bound?.id).map(c=>new Option(store().cardName(c),c.id)));
      select.value=choices[id]&&[...select.options].some(o=>o.value===choices[id])?choices[id]:'';
      const n=window.StudyMaterials.number,value=(key,base,unit)=>{const x=v[key]??base;return x===undefined||x===null||x===''?'—':`${n(Number(x))}${unit}`;};
      const limit=v.allowableStress!==undefined?L(`许用应力 ${n(v.allowableStress)} MPa`,`allowable stress ${n(v.allowableStress)} MPa`)
        :v.yieldStrength!==undefined?L(`屈服强度 ${n(v.yieldStrength)} MPa`,`yield strength ${n(v.yieldStrength)} MPa`):L('无强度限值','no strength limit');
      return h('div.cht-solid-mat-item.fsi-structure-card',{},h('strong',{},window.uiText?.(material.name)??material.name),select,
        h('small',{},`E ${value('elasticModulus',material.elasticModulus,' GPa')} · ν ${value('poissonRatio',material.poissonRatio,'')} · ρ ${value('density',material.density,' kg/m³')} · ${limit}`),
        card?.category==='elastomer'&&structure==='linear'?h('small.fsi-card-hint',{},L('该材料变形较大时，请选用 Neo-Hookean 大变形结构模型。','For large deformation of this material, choose the Neo-Hookean structure model.')):null);
    }));
    if(!unique.length)host.append(h('p.blast-note',{},L('尚未检测到已分配材料的结构区域。','No structural region with a material was found.')));
  }

  // Strength check of a finished run, one line per carded material.
  function strengthLines(run){
    return (run?.strength||[]).filter(row=>row.peak!==null).map(row=>{
      const name=window.uiText?.(row.materialName)??row.materialName,card=window.femI18n?.language==='en'&&row.card.nameEn||row.card.name;
      const stress=`${(row.peak/1e6).toPrecision(4)} MPa`,time=row.time!=null?L(`（t = ${row.time.toPrecision(4)} s）`,` (t = ${row.time.toPrecision(4)} s)`):'';
      const head=L(`强度校核 · ${name}（材料卡：${card}）：峰值 von Mises 应力 ${stress}${time}`,`Strength check · ${name} (card: ${card}): peak von Mises stress ${stress}${time}`);
      if(!row.limit)return `${head}${L('，材料卡未给定强度限值。',', the card has no strength limit.')}`;
      const kind=row.limitKind==='allowable'?L('许用应力','allowable stress'):L('屈服强度','yield strength'),limit=`${(row.limit/1e6).toPrecision(4)} MPa`,ratio=`${(row.utilisation*100).toPrecision(3)} %`;
      return `${head}${L(`，${kind} ${limit}，利用率 ${ratio}`,`, ${kind} ${limit}, utilisation ${ratio}`)}${row.utilisation>1?(row.limitKind==='allowable'?L('，超过许用应力。',', above the allowable stress.'):L('，已超过屈服强度，线弹性结果不再适用。',', above yield: the elastic result no longer applies.')):L('。','.')}`;
    });
  }
  window.FsiMaterials={cardOf,normalizeChoices,request,render,strengthLines};
})();
