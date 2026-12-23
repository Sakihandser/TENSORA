// Shared by the 2D study page and the 3D study stages: settings state, the form that is
// generated from StudyRegistry, linked-result pickers, result loading and summaries.
(function(root){
  'use strict';
  const R=root.StudyRegistry;
  const english=()=>root.femI18n?.language==='en';
  // Bilingual text: L('中文','English') or L(['中文','English']).
  const L=(zh,en)=>Array.isArray(zh)?zh[english()?1:0]:english()?en:zh;
  const fmt=(v,digits=4)=>v===null||v===undefined||!Number.isFinite(Number(v))?'—':
    Number(v)===0?'0':Math.abs(v)>=1e-3&&Math.abs(v)<1e5?String(Number(Number(v).toPrecision(digits))):Number(v).toExponential(digits-1).replace(/\.?0+e/,'e');

  // h('div.cls#id',{props},children…): properties are assigned, `on` holds listeners.
  function h(spec,props,...children){
    const [,tag='div',rest='']=spec.match(/^([a-z0-9]*)(.*)$/i);
    const el=document.createElement(tag||'div');
    for(const [,kind,name] of rest.matchAll(/([.#])([^.#]+)/g))if(kind==='#')el.id=name;else el.classList.add(name);
    for(const [key,value] of Object.entries(props||{})){
      if(value===undefined||value===null)continue;
      if(key==='on')for(const [type,fn] of Object.entries(value))el.addEventListener(type,fn);
      else if(key==='data')Object.assign(el.dataset,value);
      else if(key==='style')for(const [name,v] of Object.entries(value))el.style.setProperty(name,v);
      else if(key in el&&!['list','form'].includes(key))el[key]=value;
      else el.setAttribute(key,value);
    }
    el.append(...children.flat(Infinity).filter(c=>c!==null&&c!==undefined&&c!==false&&c!==''));
    return el;
  }

  // -------------------------------------------------------------- settings state
  const isObject=v=>v&&typeof v==='object'&&!Array.isArray(v);
  const emptyState=id=>({analysis:R.get(id).analyses[0].id,values:{},boundaries:{},regions:{},materials:{},cards:{},links:{}});
  // Media of earlier versions, now cards of the acoustic library.
  const OLD_MEDIA={air:'acoustic-air-20',water:'acoustic-water-20'};
  const SCALAR=['string','number','boolean'];
  const scalars=(value,allowed)=>Object.fromEntries(Object.entries(isObject(value)?value:{}).filter(([k,v])=>allowed.has(k)&&SCALAR.includes(typeof v)));
  // Rebuilds a stored state, dropping whatever the current registry does not know.
  function normalizeState(id,raw){
    const m=R.get(id),out=emptyState(id);
    if(!isObject(raw))return out;
    if(m.analyses.some(a=>a.id===raw.analysis))out.analysis=raw.analysis;
    out.values=scalars(raw.values,new Set([...m.settings.map(f=>f.key),'threads']));
    if(OLD_MEDIA[out.values.medium])out.values.medium=OLD_MEDIA[out.values.medium];
    out.cards=Object.fromEntries(Object.entries(isObject(raw.cards)?raw.cards:{}).filter(([,v])=>typeof v==='string'&&v));
    for(const slot of m.slots||[]){
      const saved={};
      for(const [bid,b] of Object.entries(isObject(raw.boundaries?.[slot.key])?raw.boundaries[slot.key]:{})){
        const kind=slot.kinds.find(k=>k.id===b?.kind);
        if(kind&&kind.id!=='none')saved[bid]={kind:kind.id,...scalars(b,new Set(kind.fields.map(f=>f.key)))};
      }
      out.boundaries[slot.key]=saved;
    }
    const table=(source,fields)=>Object.fromEntries(Object.entries(isObject(source)?source:{}).map(([k,v])=>[k,scalars(v,new Set((fields||[]).map(f=>f.key)))]).filter(([,v])=>Object.keys(v).length));
    out.regions=table(raw.regions,m.region);
    out.materials=table(raw.materials,m.material);
    for(const link of m.links){
      const v=raw.links?.[link.key];
      if(isObject(v)&&typeof v.run==='string'&&typeof v.module==='string')out.links[link.key]={module:v.module,run:v.run,frame:Number.isSafeInteger(v.frame)?v.frame:null};
    }
    return out;
  }
  const normalizeAll=raw=>Object.fromEntries(R.MODULE_IDS.filter(id=>isObject(raw?.[id])).map(id=>[id,normalizeState(id,raw[id])]));

  // Settings with defaults filled in, used to decide which controls are shown.
  function current(id,state){
    const out={analysis:state.analysis};
    for(const f of R.get(id).settings)out[f.key]=state.values[f.key]??f.def;
    return out;
  }
  // Material card used for a base material: the card chosen in the study, else the bound one.
  // state.cards holds a card id, 'none', or nothing (follow the binding).
  function cardOf(id,state,materialId){
    const store=root.tensoraStudyMaterials,choice=state.cards?.[materialId];
    if(!store||choice==='none')return null;
    return choice?store.byId(id,choice):store.active(id,materialId);
  }
  const send=card=>root.StudyMaterials.toRequest(card);
  // Request body for the server; links that do not apply to the chosen analysis are left out.
  // `known` lists the boundaries that exist now, so settings of deleted ones are not sent.
  // `materials` lists the materials of the model, whose cards are sent with their values.
  function request(id,state,known=null,materials=[]){
    const now=current(id,state),links={},exists=known?.length?new Set(known):null;
    const boundaries=Object.fromEntries(Object.entries(state.boundaries).map(([slot,table])=>[slot,Object.fromEntries(Object.entries(table).filter(([bid])=>!exists||exists.has(bid)))]));
    for(const link of R.get(id).links)if(state.links[link.key]&&R.visible(link,now))links[link.key]={...state.links[link.key]};
    const cards={},medium=R.get(id).settings.find(f=>f.type==='card'),extra={};
    for(const mat of materials){const card=cardOf(id,state,String(mat.id));if(card)cards[mat.id]=send(card);}
    if(medium){const card=root.tensoraStudyMaterials?.byId(id,now[medium.key]);if(card)extra[`${medium.key}Card`]=send(card);}
    return {analysis:state.analysis,...state.values,...extra,boundaries,regions:state.regions,materials:state.materials,cards,links};
  }
  const activeLinks=(id,state)=>{
    const now=current(id,state);
    return R.get(id).links.filter(link=>R.visible(link,now));
  };

  // -------------------------------------------------------------- linked results
  let linkRuns=[],linkRequest=null;
  function refreshLinks(){
    linkRequest??=fetch('./api/study-links',{cache:'no-store'}).then(r=>r.json()).then(body=>{linkRuns=Array.isArray(body.runs)?body.runs:[];return linkRuns;})
      .catch(()=>linkRuns).finally(()=>{linkRequest=null;});
    return linkRequest;
  }
  // A run fits when it has the same dimension and node count; the server compares the full mesh.
  const fits=(run,mesh)=>run.dimension===mesh.dimension&&(!mesh.nodeCount||(run.dimension===3?run.nodeCount===mesh.nodeCount:run.nodeCount>=mesh.nodeCount));
  const runsFor=(key,mesh)=>linkRuns.filter(run=>run.provides.includes(key)&&run.dimension===mesh.dimension);
  const latestRun=(key,module,mesh)=>linkRuns.find(run=>run.module===module&&run.provides.includes(key)&&fits(run,mesh));
  function runLabel(run,mesh){
    const time=new Date(run.savedAt),stamp=Number.isNaN(time.getTime())?'':time.toLocaleString([], {month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
    return `${L(run.name)} · ${stamp}${fits(run,mesh)?'':L('（网格不同）',' (different mesh)')}`;
  }

  // -------------------------------------------------------------- generated form
  const FIELD_ID=key=>`study-${key}`;
  // options: {id, state, dimension, boundaries():[{id,label}], regions():[{id,label,color}], materials():[material],
  //   picked:Set, mesh():{dimension,nodeCount}, changed(kind), open(module), pickHint:[zh,en], step}
  // Returns {node, render, selectSlot, slot()}.
  function createForm(options){
    const {id,state}=options,m=R.get(id),host=h('div.study-form');
    let slotKey=null,showAll=false,step=0;
    const context=()=>({dimension:options.dimension,links:state.links});
    const shown=(field,now)=>R.visible(field,now,context());
    const changed=kind=>options.changed(kind);

    function section(title,children,{wide=false,note=null,extra=null}={}){
      step++;
      return h(`section.blast-card.study-card${wide?'.blast-card-wide':''}`,{},
        h('h2',{},h('span.blast-step',{},String(step).padStart(2,'0')),h('span',{},title),extra),
        note?h('p.study-lead',{},note):null,children);
    }
    // One control. `get`/`set` hide where the value lives; set(undefined) restores the default.
    function control(field,get,set,{id:elementId=null,compact=false,tag=null}={}){
      const label=L(field.label),unit=field.unit&&field.unit!=='1'?L(field.unit,field.unit==='次'?'cycles':field.unit):'';
      const help=field.help?L(field.help):null;
      if(field.type==='check'){
        const input=h('input.mp-toggle-input',{type:'checkbox',checked:Boolean(get()??field.def),id:elementId??undefined,
          on:{change:e=>{set(e.target.checked);changed('structure');}}});
        return h('label.study-check',{},input,h('span',{},label));
      }
      let input;
      const text=v=>v===null||v===undefined?'':String(v);
      if(field.type==='card'){
        const store=root.tensoraStudyMaterials,cards=(store?.list(id)||[]).filter(c=>c.category===field.category),value=get()??field.def,card=cards.find(c=>c.id===value);
        input=h('select',{id:elementId??undefined,on:{change:e=>{set(e.target.value);changed('structure');}}},cards.map(c=>new Option(store.cardName(c),c.id)),new Option(L('自定义参数','Custom values'),'custom'));
        if(!card&&value!=='custom')input.add(new Option(L('所选材料卡已不存在','The selected card no longer exists'),value));
        input.value=value;
        return h('label.study-field',{},h('span',{},label),input,h('small.study-help',{},card?store.describe(id,card):L('在下方填写声速和密度。','Enter the speed of sound and density below.')));
      }
      if(field.type==='select'){
        input=h('select',{id:elementId??undefined,on:{change:e=>{set(e.target.value);changed('structure');}}},field.options.map(o=>new Option(L(o[1],o[2]),o[0])));
        input.value=get()??field.def;
      }else{
        const number=field.type==='number';
        input=h('input',{type:number?'number':'text',id:elementId??undefined,value:text(get()??field.def),placeholder:field.def===null?L('未给定','Not given'):'',
          on:{change:e=>{
            const raw=e.target.value.trim();
            if(raw===''){set(undefined);e.target.value=text(get()??field.def);}else set(number?Number(raw):raw);
            changed('value');
          }}});
        if(number){input.step='any';if(field.min!==undefined)input.min=String(field.min);if(field.max!==undefined)input.max=String(field.max);}
      }
      return h(`label.study-field${compact?'.compact':''}${field.type==='text'?'.wide':''}`,{},h('span',{},label,unit?h('small',{},` ${unit}`):null,tag),input,help?h('small.study-help',{},help):null);
    }
    const setter=(table,key)=>v=>{if(v===undefined)delete table[key];else table[key]=v;};

    function analysisSection(){
      if(m.analyses.length<2)return null;
      const cards=m.analyses.map(a=>{
        const blocked=a.only2d&&options.dimension===3;
        const input=h('input',{type:'radio',name:`studyAnalysis${options.dimension}`,value:a.id,checked:state.analysis===a.id,disabled:blocked,
          on:{change:()=>{state.analysis=a.id;slotKey=null;options.picked.clear();changed('structure');}}});
        return h(`label.thermo-analysis-card.study-analysis${state.analysis===a.id?'.active':''}${blocked?'.disabled':''}`,{},input,h('strong',{},L(a.name)),h('span',{},L(a.help)),
          blocked?h('small',{},L('仅二维','2D only')):null);
      });
      return section(L('分析类型','Analysis type'),h('div.study-analyses',{},cards),{wide:true});
    }

    function linkSection(){
      const links=activeLinks(id,state);
      if(!links.length)return null;
      const mesh=options.mesh();
      const rows=links.map(link=>{
        const spec=R.LINKS[link.key],runs=runsFor(link.key,mesh);
        // Without this data the calculation cannot start, so offer the newest fitting run at once.
        const newest=link.required&&!state.links[link.key]&&runs.find(run=>fits(run,mesh));
        if(newest){state.links[link.key]={module:newest.module,run:newest.run,frame:null};queueMicrotask(()=>changed('value'));}
        const saved=state.links[link.key];
        const select=h('select',{'aria-label':L(spec.label),id:FIELD_ID(`link-${link.key}`)},
          new Option(link.required?L('请选择…','Select…'):link.key==='temperature'?L('不使用，按下方参数','Not used; see the settings below'):link.key==='layout'?L('不使用，计算完整模型','Not used; the whole model'):L('不使用','Not used'),''),
          runs.map(run=>{const o=new Option(runLabel(run,mesh),`${run.module}|${run.run}`);o.disabled=!fits(run,mesh);return o;}));
        const chosen=saved&&runs.find(r=>r.module===saved.module&&r.run===saved.run);
        if(saved&&!chosen)select.add(new Option(L('所选结果已不存在','The selected result no longer exists'),`${saved.module}|${saved.run}`));
        select.value=saved?`${saved.module}|${saved.run}`:'';
        select.addEventListener('change',()=>{
          const [module,run]=select.value.split('|');
          if(run)state.links[link.key]={module,run,frame:null};else delete state.links[link.key];
          changed('structure');
        });
        let frame=null;
        if(chosen&&link.key!=='stress'&&chosen.frames.length>1){
          frame=h('select',{'aria-label':L('取用时刻','Frame to use')},new Option(L('最后一个时刻','Last frame'),''),
            chosen.frames.map((v,i)=>new Option(`${i+1} · ${fmt(v)}`,String(i))));
          frame.value=saved.frame===null||saved.frame===undefined?'':String(saved.frame);
          frame.addEventListener('change',()=>{saved.frame=frame.value===''?null:Number(frame.value);changed('value');});
        }
        const usable=runs.some(run=>fits(run,mesh));
        return h(`div.study-link${saved?'.linked':''}`,{},
          h('div.study-link-main',{},h('strong',{},L(spec.label)),select,frame),
          usable?null:h('div.study-link-empty',{},h('span',{},L('暂无可用结果，请先完成以下任一计算：','No usable result. Run one of these calculations first:')),
            spec.modules.map(module=>h('button',{type:'button',on:{click:()=>options.open(module,link.key)}},`${moduleName(module)} →`))));
      });
      return section(L('联动数据','Linked data'),rows,{wide:true,note:L('引用其他模块在当前网格上的计算结果。','Uses results that other modules computed on the current mesh.')});
    }

    function settingsSection(){
      const now=current(id,state),fields=m.settings.filter(f=>shown(f,now));
      const make=f=>control(f,()=>state.values[f.key],setter(state.values,f.key),{id:FIELD_ID(f.key)});
      const basic=fields.filter(f=>!f.advanced),advanced=fields.filter(f=>f.advanced);
      const threads=control({key:'threads',type:'number',label:['CPU 线程数（0 为自动）','CPU threads (0 = automatic)'],def:0,min:0,max:64},()=>state.values.threads,setter(state.values,'threads'),{id:FIELD_ID('threads')});
      return section(L('计算参数','Settings'),[
        basic.length?h('div.study-grid',{},basic.map(make)):null,
        h('details.mp-adv-drawer',{open:options.advancedOpen?.()||false,on:{toggle:e=>options.setAdvancedOpen?.(e.target.open)}},h('summary',{},L('高级参数','Advanced settings')),h('div.study-grid',{},advanced.map(make),threads))
      ],{wide:!m.region?.some(f=>shown(f,now))});
    }

    function slots(){const now=current(id,state);return (m.slots||[]).filter(s=>shown(s,now));}
    function activeSlot(){const list=slots();return list.find(s=>s.key===slotKey)||list[0]||null;}
    const describe=(kind,b)=>kind.fields.map(f=>`${fmt(b[f.key]??f.def)} ${f.unit||''}`.trim()).join(' · ');
    function boundarySection(){
      const list=slots(),slot=activeSlot();
      if(!slot)return null;
      const now=current(id,state),table=state.boundaries[slot.key]??={},all=options.boundaries(),known=new Set(all.map(b=>b.id));
      for(const p of [...options.picked])if(!known.has(p))options.picked.delete(p);
      const kinds=slot.kinds.filter(k=>shown(k,now)),picked=[...options.picked];
      const kindOf=bid=>kinds.find(k=>k.id===table[bid]?.kind)||kinds[0];
      const common=picked.length&&picked.every(p=>kindOf(p).id===kindOf(picked[0]).id)?kindOf(picked[0]):null;
      const tabs=list.length<2?null:h('div.mp-mode-switch.study-slots',{},list.map(s=>h(`button.mp-mode-btn${s===slot?'.active':''}`,{type:'button',
        on:{click:()=>{slotKey=s.key;changed('structure');}}},L(s.name))));
      const chips=h('div.study-kinds',{},kinds.map(k=>h(`button.study-kind${common===k?'.active':''}`,{type:'button',disabled:!picked.length,style:{'--kind':k.color},
        on:{click:()=>{
          for(const p of picked){if(k.id==='none')delete table[p];else table[p]={kind:k.id,...Object.fromEntries(k.fields.map(f=>[f.key,table[p]?.[f.key]??f.def]))};}
          changed('structure');
        }}},h('i',{}),L(k.name))));
      // The list shows the value of each boundary, so typing a value updates its row too.
      const labels=new Map(),rowText=bid=>{const kind=kindOf(bid);return kind.id==='none'||!kind.fields.length?L(kind.name):`${L(kind.name)} · ${describe(kind,table[bid])}`;};
      const editor=h('div.study-pick',{data:{empty:String(!picked.length)}},
        h('div.study-pick-head',{},h('strong',{},picked.length?`${L('已选','Selected')} ${picked.map(p=>all.find(b=>b.id===p)?.label||p).join(L('、',', '))}`:L(options.pickHint)),
          picked.length?h('button.study-text-button',{type:'button',on:{click:()=>{options.picked.clear();changed('structure');}}},L('清除选择','Clear selection')):null),
        chips,
        common?.fields.length?h('div.study-grid',{},common.fields.map(f=>control(f,()=>table[picked[0]]?.[f.key],v=>{for(const p of picked){table[p][f.key]=v??f.def;const text=labels.get(p);if(text)text.textContent=rowText(p);}}))):null);
      const visible=showAll||all.length<=10?all:all.filter(b=>table[b.id]||options.picked.has(b.id));
      const rows=visible.map(b=>{
        const kind=kindOf(b.id),on=options.picked.has(b.id),text=h('span',{},rowText(b.id));
        labels.set(b.id,text);
        return h(`button.study-boundary${on?'.active':''}`,{type:'button',style:{'--kind':kind.color},data:{boundary:b.id},'aria-pressed':String(on),
          on:{click:e=>{togglePick(b.id,e.ctrlKey||e.metaKey||e.shiftKey);}}},
          h('i',{}),h('strong',{},b.label),text);
      });
      return section(L(slot.name),[tabs,editor,
        all.length?h('div.study-boundaries',{},rows):h('p.blast-note',{},L(options.emptyBoundaries||['没有可用的边界。','No boundaries available.'])),
        all.length>10?h('button.study-text-button',{type:'button',on:{click:()=>{showAll=!showAll;changed('structure');}}},showAll?L('仅显示已设置的边界','Show assigned boundaries only'):`${L('显示全部','Show all')} (${all.length})`):null
      ],{wide:true});
    }
    function togglePick(bid,add){
      const set=options.picked;
      if(add&&!options.singlePick){if(set.has(bid))set.delete(bid);else set.add(bid);}
      else{const only=set.size===1&&set.has(bid);set.clear();if(!only)set.add(bid);}
      options.pickedChanged?.();changed('structure');
    }

    function regionSection(){
      const now=current(id,state),fields=(m.region||[]).filter(f=>shown(f,now));
      if(!fields.length)return null;
      const regions=options.regions();
      return section(L('区域','Regions'),regions.length?regions.map(r=>{
        const table=()=>state.regions[r.id]??={};
        return h('div.study-region',{},h('strong',{},h('i.thermo-swatch',{style:{background:r.color||'#cfe3ea'}}),r.label),
          fields.map(f=>control(f,()=>state.regions[r.id]?.[f.key],v=>setter(table(),f.key)(v),{compact:true})));
      }):h('p.blast-note',{},L('请先绘制闭合区域或生成网格。','Draw a closed region or generate a mesh first.')));
    }

    // Material cards and the properties used; values that do not come from the card are marked.
    const SOURCES={own:['已修改','Edited'],base:['基础材料','Base material'],default:['默认值','Default']};
    function materialSection(){
      const now=current(id,state),fields=(m.material||[]).filter(f=>shown(f,now));
      const mechanical=m.mechanical||Boolean(m.mechanicalWhen&&Object.entries(m.mechanicalWhen).every(([k,v])=>v.includes(now[k])));
      if(!fields.length&&!mechanical)return null;
      const store=root.tensoraStudyMaterials,all=store?.bindable(id)||[];
      const blocks=options.materials().map((mat,index)=>{
        const key=String(mat.id),bound=store?.active(id,key)||null,choice=state.cards[key],card=cardOf(id,state,key);
        const select=h('select',{'aria-label':L('材料卡','Material card'),id:index?undefined:'studyMaterialCard',on:{change:e=>{
          if(e.target.value)state.cards[key]=e.target.value;else delete state.cards[key];
          delete state.materials[key];                    // edited values belonged to the previous card
          changed('structure');
        }}},new Option(bound?`${L('跟随绑定：','Bound card: ')}${store.cardName(bound)}`:L('未绑定材料卡','No card bound'),''));
        for(const c of m.categories){
          const members=all.filter(entry=>entry.category===c[0]);
          if(members.length)select.append(h('optgroup',{label:L(c[1],c[2])},members.map(entry=>new Option(store.cardName(entry),entry.id))));
        }
        if(bound)select.append(new Option(L('不使用材料卡','Use no card'),'none'));
        if(choice&&choice!=='none'&&!card)select.append(new Option(L('所选材料卡已不存在','The selected card no longer exists'),choice));
        select.value=choice==='none'&&!bound?'':choice||'';

        const settings={materials:state.materials,cards:card?{[key]:card}:{}},tags=[];
        const restore=h('button.study-text-button',{type:'button',on:{click:()=>{for(const f of fields)delete state.materials[key]?.[f.key];changed('structure');}}},card?L('恢复材料卡数值','Restore card values'):L('恢复默认值','Restore defaults'));
        const refresh=()=>{
          for(const [f,tag] of tags){const source=R.materialSource(id,settings,mat,f.key).source;tag.textContent=source==='card'||(f.def===null&&source==='default')?'':L(SOURCES[source]);tag.dataset.source=source;}
          restore.hidden=!fields.some(f=>state.materials[key]?.[f.key]!==undefined);
        };
        const inputs=fields.map(f=>{
          const tag=h('em.study-origin',{});tags.push([f,tag]);
          return control(f,()=>R.materialValue(id,settings,mat,f.key),v=>{setter(state.materials[key]??={},f.key)(v);refresh();},{id:index?null:FIELD_ID(f.key),tag});
        });
        refresh();
        // Properties the card supplies besides the fields above.
        const others=card?(m.card||[]).filter(f=>card.values[f.key]!==undefined&&!fields.some(x=>x.key===f.key)).map(f=>`${L(f.label)} ${fmt(card.values[f.key])}${f.unit?` ${f.unit}`:''}`):[];
        return h('div.study-material',{},
          h('div.study-material-head',{},h('strong',{},h('i.thermo-swatch',{style:{background:mat.color||'#cfe3ea'}}),mat.name||mat.id),
            h('div.study-card-choice',{},select,options.openLibrary?h('button.study-text-button',{type:'button',on:{click:()=>options.openLibrary(id,card?.id)}},L('材料库','Library')):null)),
          card?h('p.study-card-info',{title:store.cardNotes(card)||''},h('b',{},L(root.StudyMaterials.BASES[card.basis])),card.source?h('span',{},store.cardSource(card)):null):null,
          fields.length?h('div.study-grid',{},inputs):null,
          others.length?h('p.study-card-values',{},others.join(' · ')):null,
          restore);
      });
      return section(L('材料卡与参数','Material cards and properties'),h('div#studyMaterialCards',{tabIndex:-1},blocks.length?blocks:h('p.blast-note',{},L('请先为区域指定材料。','Assign a material to the regions first.'))),{wide:true});
    }

    function render(){
      // Keep the keyboard position when a change redraws the form.
      const active=document.activeElement,keep=host.contains(active)?active.id:null;
      step=0;
      host.replaceChildren(...[analysisSection(),linkSection(),boundarySection(),materialSection(),regionSection(),settingsSection()].filter(Boolean));
      if(keep)document.getElementById(keep)?.focus({preventScroll:true});
      return host;
    }
    return {node:host,render,togglePick,slot:activeSlot,kindOf:bid=>{
      const slot=activeSlot(),kind=slot?.kinds.find(k=>k.id===state.boundaries[slot.key]?.[bid]?.kind);
      return kind||slot?.kinds[0]||null;
    }};
  }
  const moduleName=module=>module==='thermo'?L('热力耦合','Thermo-mechanical'):module==='dynamics'?L('结构动力学','Structural dynamics'):L(R.get(module).name);

  // -------------------------------------------------------------- running
  const PHASES={preparing:['准备模型','Preparing the model'],solving:['求解器计算中','Solver running'],stress:['计算应力','Computing the stress'],structure:['计算结构振动','Computing the structural vibration'],processing:['读取结果','Reading results'],
    complete:['计算完成','Finished'],partial:['提前停止，已保留部分结果','Stopped early; partial results kept'],failed:['计算失败','Calculation failed'],cancelled:['已取消','Cancelled']};
  async function readStream(response,onProgress){
    if(!response.ok&&!response.headers.get('content-type')?.includes('ndjson')){
      const body=await response.json().catch(()=>({}));
      throw Error(body.error||L('计算失败','Calculation failed'));
    }
    const reader=response.body.getReader(),decoder=new TextDecoder();
    let buffer='',result=null;
    const take=line=>{
      if(!line.trim())return;
      const message=JSON.parse(line);
      if(message.type==='progress')onProgress?.(message);
      else if(message.type==='error')throw Error(message.error);
      else if(message.type==='result')result=message.result;
    };
    for(;;){
      const {value,done}=await reader.read();
      buffer+=decoder.decode(value||new Uint8Array(),{stream:!done});
      const lines=buffer.split('\n');buffer=lines.pop();
      lines.forEach(take);
      if(done)break;
    }
    take(buffer);
    if(!result)throw Error(L('计算进度连接中断，请重新计算。','The progress connection was lost. Run the calculation again.'));
    return result;
  }
  const isCancel=(controller,error)=>controller.signal.aborted||error?.name==='AbortError'||/^(计算已取消|已停止计算)/.test(error?.message||'');
  function progressValue(p){
    const start={preparing:0,processing:.9,complete:1,partial:1}[p.phase]??.04,span={preparing:.04,processing:.1,complete:0,partial:0}[p.phase]??.86;
    return Math.min(1,start+span*Math.min(1,p.fraction||0));
  }
  function progressText(p){
    const parts=[];
    if(p.step)parts.push(L(`第 ${p.step} 次迭代`,`Iteration ${p.step}`));
    if(p.time)parts.push(`t = ${fmt(p.time)} h`);
    parts.push(`${L('已用','Elapsed')} ${((p.elapsedMs||0)/1000).toFixed(1)} s`);
    return parts.join(' · ');
  }

  // -------------------------------------------------------------- results
  const spec=key=>R.FIELDS[key]||{label:[key,key],unit:''};
  const fieldLabel=key=>L(spec(key).label),fieldUnit=key=>spec(key).unit==='1'?'':spec(key).unit,scaleOf=key=>spec(key).scale||1;
  const fieldTitle=key=>`${fieldLabel(key)}${fieldUnit(key)?` (${fieldUnit(key)})`:''}`;
  // Converts the statistics of a summary to the units shown on screen.
  function adopt(summary){
    if(summary.adopted)return summary;
    for(const frame of summary.frames)for(const [key,range] of Object.entries(frame.stats||{}))if(range)frame.stats[key]=range.map(v=>v*scaleOf(key));
    Object.defineProperty(summary,'adopted',{value:true});
    return summary;
  }
  async function binary(summary,part){
    const response=await fetch(`./api/studies/${summary.module}/runs/${summary.runId}/${part}`,{cache:'no-store'});
    if(!response.ok)throw Error(L('结果文件已清理，请重新计算。','The result files were cleaned up. Run the calculation again.'));
    return response.arrayBuffer();
  }
  async function loadFrame(summary,index,cache=null){
    if(cache)return cache.load(`${summary.module}:${summary.runId}:${index}`,4*summary.fields.length*summary.nodeCount,()=>loadFrame(summary,index));
    // A run on an optimised layout shows the same removed elements as the layout itself.
    const source=summary.links?.layout,maskPart=summary.masked?binary(summary,`masks/${index}`)
      :source?binary({module:source.module,runId:source.run},`masks/${source.frame}`).catch(()=>null):null;
    const [buffer,maskBuffer]=await Promise.all([binary(summary,`frames/${index}`),maskPart]);
    const all=new Float32Array(buffer),n=summary.nodeCount,fields={};
    if(all.length!==summary.fields.length*n)throw Error(L('结果帧数据不完整。','The result frame is incomplete.'));
    summary.fields.forEach((key,k)=>{
      const values=all.subarray(k*n,(k+1)*n),scale=scaleOf(key);
      if(scale!==1)for(let i=0;i<n;i++)values[i]*=scale;
      fields[key]=values;
    });
    return {index,fields,mask:maskBuffer?new Uint8Array(maskBuffer):null};
  }
  async function loadProbe(summary,nodes,signal){
    const response=await fetch(`./api/studies/${summary.module}/runs/${summary.runId}/probe?nodes=${nodes.join(',')}`,{cache:'no-store',signal});
    const body=await response.json().catch(()=>({}));
    if(!response.ok||!body.ok)throw Error(body.error||L('测点数据读取失败。','Could not read the probe data.'));
    for(const key of body.fields)body.values[key]=body.values[key].map(row=>row.map(v=>v===null?NaN:v*scaleOf(key)));
    return body;
  }
  const defaultField=summary=>{
    const m=R.get(summary.module),wanted=m.defaultFieldBy?.[summary.analysis]||m.defaultField;
    const usable=summary.fields.filter(key=>summary.frames.some(f=>f.stats[key]));
    return usable.includes(wanted)?wanted:usable[0]||summary.fields[0];
  };
  // The optimiser saves only the layout in between; stresses exist for the first and the last step.
  const hasData=(summary,index,key)=>Boolean(summary?.frames?.[index]?.stats[key]);
  const missingText=()=>L('该迭代步仅保存材料布局；应力与位移见首末两步。','This iteration stores the layout only; stress and displacement are available for the first and last iterations.');
  function fieldRange(summary,index,key,fixed){
    const ranges=(fixed?summary.frames:[summary.frames[index]]).map(f=>f?.stats[key]).filter(Boolean);
    return ranges.length?[Math.min(...ranges.map(r=>r[0])),Math.max(...ranges.map(r=>r[1]))]:[0,0];
  }
  // Quantities where the low end is the critical one (fatigue life, safety factor) are shown
  // with the colour scale turned round, so red always marks the critical place.
  const isReversed=key=>Boolean(spec(key).lowIsCritical);
  const isDiverging=(key,range)=>Boolean(spec(key).signed)&&range[0]<0&&range[1]>0;
  // "时间 (h)" → name and unit.
  function axis(summary){
    const text=L(R.get(summary.module).frameAxis),match=text.match(/^(.*?)\s*\(([^)]+)\)$/);
    return {title:text,name:match?match[1]:text,unit:match?match[2]:''};
  }
  function frameLabel(summary,index){
    const f=summary?.frames?.[index];
    if(!f)return '';
    if(summary.module==='buckling')return L(`第 ${index+1} 阶 · 载荷系数 ${fmt(f.value)}`,`Mode ${index+1} · load factor ${fmt(f.value)}`);
    if(f.label)return L(f.label);
    if(summary.frames.length<2)return L('最终结果','Final result');
    if(summary.module==='topology')return L(`第 ${fmt(f.value)} 次迭代`,`Iteration ${fmt(f.value)}`);
    const a=axis(summary);
    return `${a.name} ${fmt(f.value)} ${a.unit}`.trim();
  }
  const hasDisplacement=summary=>summary.fields.includes('ux')&&summary.fields.includes('uy');
  function autoScale(summary,size){
    if(!hasDisplacement(summary))return 0;
    const peak=Math.max(0,...summary.frames.map(f=>f.stats.umag?.[1]||0));
    return peak>0&&size>0?Number((.08*size/peak).toPrecision(2)):1;
  }
  // Curves over the frames: load factors for buckling, peak values otherwise.
  function curves(summary){
    if(!summary||summary.frames.length<2)return [];
    const x=summary.frames.map(f=>f.value),a=axis(summary);
    if(summary.module==='buckling')return [{key:'factors',label:L('各阶载荷系数','Load factor of each mode'),xLabel:L('阶数','Mode'),unit:'×',bars:true,x:x.map((_,i)=>i+1),y:x}];
    const keys=summary.fields.filter(key=>summary.frames.some(f=>f.stats[key])&&!['ux','uy','uz','sxx','syy','szz','sxy','syz','sxz','vx','vy','vz','preal','pimag'].includes(key));
    const first=defaultField(summary);
    return keys.sort((p,q)=>(q===first)-(p===first)).map(key=>({key,xLabel:a.title,unit:fieldUnit(key),
      label:`${L('最大值','Peak')} · ${fieldLabel(key)}`,x,y:summary.frames.map(f=>f.stats[key]?.[1]??NaN)}));
  }

  function metricCards(summary){
    return summary.metrics.map(item=>h(`div.thermo-metric-card.study-metric${item.level&&item.level!=='ok'?`.level-${item.level}`:item.level==='ok'?'.level-ok':''}`,{},
      h('span',{},L(item.label)),
      h('strong',{},item.text?L(item.text):`${fmt(item.value)}${item.unit&&item.unit!=='1'?` ${item.unit==='次'?L('次','repeats'):item.unit}`:''}`)));
  }
  const notes=summary=>[...(summary.notes||[]).map(n=>L(n)),...(summary.termination?[root.uiText?.(summary.termination.message)??summary.termination.message]:[])];
  function runInfo(summary){
    const m=R.get(summary.module),analysis=m.analyses.find(a=>a.id===summary.analysis),out=[
      `${L(m.name)} · ${L(analysis.name)} · ${summary.solver}`,
      L(`模型：${summary.meta.nodes.toLocaleString()} 节点 · ${summary.meta.elements.toLocaleString()} 单元`,`Model: ${summary.meta.nodes.toLocaleString()} nodes · ${summary.meta.elements.toLocaleString()} elements`)];
    for(const [key,source] of Object.entries(summary.links||{}))out.push(`${L(R.LINKS[key].label)} ← ${L(source.name)}${source.value===undefined?'':` (${fmt(source.value)})`}`);
    const cards=(summary.meta.materials||[]).filter(x=>x.card).map(x=>`${root.uiText?.(x.name)??x.name} → ${L(x.card.name,x.card.nameEn||x.card.name)}`);
    if(cards.length)out.push(`${L('材料卡：','Material cards: ')}${cards.join(L('；','; '))}`);
    out.push(L(`CPU 线程 ${summary.cpuThreads??'—'} · 用时 ${(summary.elapsedMs/1000).toFixed(1)} s`,`CPU threads ${summary.cpuThreads??'—'} · elapsed ${(summary.elapsedMs/1000).toFixed(1)} s`));
    return out.join('\n');
  }

  // -------------------------------------------------------------- linkage chains
  // Data a finished run of `module` holds (mirrors studies/links.js).
  function provides(module,summary){
    const has=key=>summary.fields?.includes(key),out=[];
    if(!summary.frames?.length)return out;
    if(R.LINKS.temperature.modules.includes(module)&&has('temp'))out.push('temperature');
    if(R.LINKS.stress.modules.includes(module)&&has('sxx')&&has('syy')&&has('sxy')&&!(module==='dynamics'&&!['transient','explicit'].includes(summary.analysis)))out.push('stress');
    if(module==='topology')out.push('layout');
    return out;
  }
  // Follow-up calculations that can use this run.
  const nextChains=(module,summary)=>{
    const data=summary?provides(module,summary):[];
    return R.CHAINS.filter(c=>c.from===module&&c.to!==module&&c.link&&data.includes(c.link));
  };
  function nextSteps(module,summary,follow){
    const chains=nextChains(module,summary);
    if(!chains.length)return null;
    return h('div.study-next',{},h('strong',{},L('后续联动分析','Follow-up analyses')),
      chains.map(c=>h('button',{type:'button',title:L(c.text),on:{click:()=>follow(c,summary)}},h('span',{},L(R.get(c.to).name)),h('small',{},L(c.text)))));
  }

  // -------------------------------------------------------------- export
  const exportName=(summary,suffix)=>`TENSORA-${L(R.get(summary.module).name)}-${suffix}`;
  async function exportResult(summary){
    const handle=await root.chooseExportFile(exportName(summary,L('结果.json','results.json')),'application/json','.json');
    if(!handle)return false;
    await root.writeExportFile(handle,async writer=>{
      await writer.write(`{"units":${JSON.stringify(Object.fromEntries(summary.fields.map(k=>[k,spec(k).unit])))},"summary":${JSON.stringify(summary)},"frames":[`);
      for(let i=0;i<summary.frames.length;i++){
        const data=await loadFrame(summary,i);
        await writer.write((i?',':'')+JSON.stringify({value:summary.frames[i].value,label:frameLabel(summary,i),
          fields:Object.fromEntries(Object.entries(data.fields).map(([k,v])=>[k,Array.from(v,x=>Number.isFinite(x)?x:null)])),...(data.mask?{elements:Array.from(data.mask)}:{})}));
      }
      await writer.write(']}');
    });
    return true;
  }
  async function exportCurve(summary,curve){
    const handle=await root.chooseExportFile(exportName(summary,L('曲线.csv','curve.csv')),'text/csv','.csv');
    if(!handle)return false;
    const lines=[`${curve.xLabel},${curve.label}${curve.unit?` (${curve.unit})`:''}`,...curve.x.map((x,i)=>`${x},${Number.isFinite(curve.y[i])?curve.y[i]:''}`)];
    await root.writeExportFile(handle,writer=>writer.write('﻿'+lines.join('\n')));
    return true;
  }
  async function exportInput(summary){
    const response=await fetch(`./api/studies/${summary.module}/runs/${summary.runId}/input`,{cache:'no-store'});
    if(!response.ok){const body=await response.json().catch(()=>({}));throw Error(body.error||L('求解器输入文件已清理。','The solver input was cleaned up.'));}
    const content=await response.text(),name=response.headers.get('content-disposition')?.match(/filename="([^"]+)"/i)?.[1]||'input.txt';
    const handle=await root.chooseExportFile(`TENSORA-${summary.module}-${name}`,'text/plain',`.${name.split('.').pop()}`);
    if(!handle)return false;
    await root.writeExportFile(handle,writer=>writer.write(content));
    return true;
  }

  root.StudyUI={L,h,fmt,PHASES,emptyState,normalizeState,normalizeAll,current,request,activeLinks,cardOf,refreshLinks,runsFor,latestRun,fits,createForm,moduleName,
    readStream,isCancel,progressValue,progressText,fieldLabel,fieldUnit,fieldTitle,scaleOf,adopt,loadFrame,loadProbe,defaultField,fieldRange,isDiverging,isReversed,
    axis,hasData,missingText,frameLabel,hasDisplacement,autoScale,curves,metricCards,notes,runInfo,provides,nextChains,nextSteps,exportResult,exportCurve,exportInput};
})(typeof window!=='undefined'?window:globalThis);
