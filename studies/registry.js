// Declarative definition of the "study" modules (buckling, creep, fatigue, seepage,
// electromagnetics, acoustics, topology optimisation). The browser builds its forms
// from this file and the server validates requests with it, so a setting is defined
// in exactly one place. All labels are [Chinese, English] pairs.
// `material` lists the properties a study shows for each material; `card` lists further
// properties stored only on the material cards of the module (see material-library.js).
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.StudyRegistry=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';

  // -------------------------------------------------------------- helpers
  const num=(key,zh,en,unit,def,extra={})=>({key,type:'number',label:[zh,en],unit,def,...extra});
  const sel=(key,zh,en,def,options,extra={})=>({key,type:'select',label:[zh,en],def,options,...extra});
  const chk=(key,zh,en,def,extra={})=>({key,type:'check',label:[zh,en],def,...extra});
  const txt=(key,zh,en,def,extra={})=>({key,type:'text',label:[zh,en],def,...extra});

  const PLANE=sel('planeMode','平面假设','Plane assumption','stress',[['stress','平面应力','Plane stress'],['strain','平面应变','Plane strain']],{only2d:true});
  const ORDER=sel('elementOrder','单元阶次','Element order','quadratic',[['quadratic','二次单元（推荐）','Quadratic (recommended)'],['linear','一次单元（更快）','Linear (faster)']],{advanced:true});
  const ALPHA=num('thermalExpansion','线膨胀系数 α','Thermal expansion α','10⁻⁶/K',12,{base:'thermalExpansion',min:-100,max:1000});

  // Properties of a card that replace the value of the base material: `model` names the
  // entry of the solver model, `scale` converts to SI.
  const CARD_E=num('elasticModulus','弹性模量 E','Elastic modulus E','GPa',null,{min:0,exclusiveMin:true,max:5000,model:'E',scale:1e9});
  const CARD_NU=num('poissonRatio','泊松比 ν','Poisson ratio ν','',null,{min:0,max:0.499,model:'nu',scale:1});
  const CARD_RHO=num('density','密度 ρ','Density ρ','kg/m³',null,{min:0,exclusiveMin:true,max:30000,model:'rho',scale:1});
  const CARD_YIELD=num('yieldStrength','屈服强度 σy','Yield strength σy','MPa',null,{min:0,exclusiveMin:true,model:'yieldStrength',scale:1e6});

  // Result fields shared by all studies: label, unit, display scale.
  const FIELDS={
    umag:{label:['总位移','Total displacement'],unit:'m'},
    ux:{label:['位移 Ux','Displacement Ux'],unit:'m',signed:true},
    uy:{label:['位移 Uy','Displacement Uy'],unit:'m',signed:true},
    uz:{label:['位移 Uz','Displacement Uz'],unit:'m',signed:true},
    vm:{label:['von Mises 应力','von Mises stress'],unit:'MPa',scale:1e-6},
    sxx:{label:['应力 σxx','Stress σxx'],unit:'MPa',scale:1e-6,signed:true},
    syy:{label:['应力 σyy','Stress σyy'],unit:'MPa',scale:1e-6,signed:true},
    szz:{label:['应力 σzz','Stress σzz'],unit:'MPa',scale:1e-6,signed:true},
    sxy:{label:['应力 τxy','Stress τxy'],unit:'MPa',scale:1e-6,signed:true},
    syz:{label:['应力 τyz','Stress τyz'],unit:'MPa',scale:1e-6,signed:true},
    sxz:{label:['应力 τxz','Stress τxz'],unit:'MPa',scale:1e-6,signed:true},
    temp:{label:['温度','Temperature'],unit:'°C'},
    creep:{label:['等效蠕变应变','Equivalent creep strain'],unit:'%',scale:100},
    life:{label:['疲劳寿命（对数）','Fatigue life (log)'],unit:'lg N',lowIsCritical:true},
    damage:{label:['累积损伤','Accumulated damage'],unit:'1'},
    safety:{label:['疲劳安全系数','Fatigue safety factor'],unit:'1',lowIsCritical:true},
    amplitude:{label:['等效应力幅','Equivalent stress amplitude'],unit:'MPa',scale:1e-6},
    pressure:{label:['孔隙水压力','Pore pressure'],unit:'kPa',scale:1e-3,signed:true},
    head:{label:['总水头','Hydraulic head'],unit:'m'},
    vmag:{label:['渗流速度','Darcy velocity'],unit:'m/s'},
    vx:{label:['渗流速度 Vx','Darcy velocity Vx'],unit:'m/s',signed:true},
    vy:{label:['渗流速度 Vy','Darcy velocity Vy'],unit:'m/s',signed:true},
    vz:{label:['渗流速度 Vz','Darcy velocity Vz'],unit:'m/s',signed:true},
    potential:{label:['电势','Electric potential'],unit:'V'},
    jmag:{label:['电流密度','Current density'],unit:'A/m²'},
    joule:{label:['焦耳热功率密度','Joule heating'],unit:'W/m³'},
    emag:{label:['电场强度','Electric field'],unit:'V/m'},
    az:{label:['磁矢势 Az','Vector potential Az'],unit:'Wb/m',signed:true},
    bmag:{label:['磁感应强度','Flux density'],unit:'T'},
    spl:{label:['声压级','Sound pressure level'],unit:'dB'},
    pamp:{label:['声压幅值','Pressure amplitude'],unit:'Pa'},
    preal:{label:['瞬时声压（实部）','Pressure (real part)'],unit:'Pa',signed:true},
    pimag:{label:['瞬时声压（虚部）','Pressure (imaginary part)'],unit:'Pa',signed:true},
    density:{label:['材料保留度','Material density'],unit:'1'}
  };

  // Linked data a study can take from an earlier run of another module.
  const LINKS={
    temperature:{label:['温度场','Temperature field'],fields:['temp'],modules:['thermo','electric']},
    stress:{label:['应力历程','Stress history'],fields:['sxx','syy','sxy'],modules:['dynamics','thermo','creep','electric']},
    layout:{label:['优化后的材料布局','Optimised material layout'],fields:['density'],modules:['topology']}
  };

  // -------------------------------------------------------------- modules
  const MODULES=[
    {
      id:'buckling',short:['屈曲','Buckling'],name:['屈曲稳定','Buckling'],icon:'⌇',color:'#7c3aed',category:'structure',solver:'CalculiX 2.22',engine:'calculix',
      tagline:['细长与薄壁结构的线性屈曲载荷系数与失稳模态','Linear buckling load factors and mode shapes of slender and thin-walled structures'],
      mechanical:true,frameAxis:['载荷系数','Load factor'],frameWord:['阶','mode'],
      analyses:[
        {id:'mechanical',name:['载荷屈曲','Load buckling'],help:['以模型载荷为参考载荷，求解失稳对应的载荷系数。','Uses the model loads as the reference and finds the load factor at which the structure buckles.']},
        {id:'thermal',name:['热屈曲','Thermal buckling'],solver:'code_aster 18.1.11',help:['求解受约束结构升温引起的失稳；温度载荷可取均匀温升，或引用热力、电热模块的温度场。','Buckling caused by restrained heating; use a uniform rise or a temperature field from the thermo or electric module.']}
      ],
      settings:[
        num('modes','屈曲模态数','Buckling modes','',4,{integer:true,min:1,max:20}),
        num('deltaT','均匀温升 ΔT','Uniform temperature rise ΔT','°C',50,{when:{analysis:['thermal']},unlessLink:'temperature'}),
        num('referenceTemp','无应力参考温度','Stress-free temperature','°C',20,{when:{analysis:['thermal']},onlyLink:'temperature'}),
        PLANE,ORDER
      ],
      material:[{...ALPHA,when:{analysis:['thermal']}}],
      card:[CARD_E,CARD_NU,CARD_YIELD],
      categories:[['steel','结构钢','Structural steel'],['stainless','不锈钢','Stainless steel'],['light','铝合金与钛合金','Aluminium and titanium alloys'],['other','其他材料','Other materials']],
      links:[{key:'temperature',when:{analysis:['thermal']}},{key:'layout'}],
      defaultField:'umag',deform:true
    },
    {
      id:'creep',short:['蠕变','Creep'],name:['高温蠕变','Creep'],icon:'⏳',color:'#b45309',category:'structure',solver:'CalculiX 2.22',engine:'calculix',
      tagline:['高温持久载荷下的蠕变变形与应力松弛','Creep deformation and stress relaxation under sustained load at high temperature'],
      mechanical:true,frameAxis:['时间 (h)','Time (h)'],frameWord:['时刻','step'],
      analyses:[{id:'creep',name:['恒载蠕变','Constant-load creep'],help:['采用 Norton 幂律 ε̇ = A·σⁿ·tᵐ，瞬时加载后保持载荷至设定时长。','Norton power law ε̇ = A·σⁿ·tᵐ: load is applied at once and then held for the given duration.']}],
      settings:[
        num('duration','保持时长','Hold time','h',1000,{min:0,exclusiveMin:true,max:1e9}),
        num('frames','输出时刻数','Output steps','',12,{integer:true,min:2,max:60}),
        num('temperature','工作温度','Service temperature','°C',550,{unlessLink:'temperature'}),
        num('cetol','单步蠕变应变容差','Creep strain tolerance per step','',1e-4,{min:0,exclusiveMin:true,max:0.01,advanced:true}),
        PLANE,ORDER
      ],
      material:[
        num('creepA','蠕变系数 A','Creep coefficient A','MPa⁻ⁿ·h⁻¹⁻ᵐ',1e-15,{min:0,essential:true}),
        num('creepN','应力指数 n','Stress exponent n','',5,{min:0.5,max:20,essential:true}),
        num('creepM','时间指数 m','Time exponent m','',0,{min:-0.95,max:2}),
        num('activation','激活能 Q（0 表示不随温度变化）','Activation energy Q (0 = temperature independent)','kJ/mol',0,{min:0,max:1000}),
        num('creepTref','A 对应的参考温度','Reference temperature of A','°C',550),
        {...ALPHA,onlyLink:'temperature'}
      ],
      card:[CARD_E,CARD_NU,
        num('tempMin','适用温度下限','Lowest valid temperature','°C',null),num('tempMax','适用温度上限','Highest valid temperature','°C',null),
        num('stressMax','适用应力上限','Highest valid stress','MPa',null,{min:0,exclusiveMin:true})],
      categories:[['ferritic','铁素体与马氏体耐热钢','Ferritic and martensitic steels'],['austenitic','奥氏体不锈钢','Austenitic stainless steels'],['nonferrous','有色金属','Non-ferrous metals'],['other','其他材料','Other materials']],
      links:[{key:'temperature'},{key:'layout'}],
      defaultField:'creep',deform:true
    },
    {
      id:'fatigue',short:['疲劳','Fatigue'],name:['疲劳寿命','Fatigue life'],icon:'∿',color:'#be123c',category:'structure',solver:'pyLife 2.3.1',engine:'pylife',
      tagline:['循环载荷下的疲劳寿命、累积损伤与危险部位评定','Fatigue life, accumulated damage and critical locations under cyclic loading'],
      mechanical:true,frameAxis:['结果','Result'],frameWord:['结果','result'],
      analyses:[
        {id:'cyclic',name:['循环载荷','Cyclic loading'],help:['由 CalculiX 求解模型载荷下的应力，再按应力比或载荷系数序列构造循环。','CalculiX solves the stress for the model loads, which are then cycled with the given stress ratio or load sequence.']},
        {id:'history',name:['导入应力历程','Imported stress history'],help:['对动力学、热力、电热或蠕变结果的应力历程进行雨流计数，并按该历程重复施加评定寿命。','Rainflow-counts the stress history of a dynamics, thermo, electric or creep run; life is assessed for repeats of that history.']}
      ],
      settings:[
        sel('loading','加载方式','Loading','ratio',[['ratio','恒幅（应力比 R）','Constant amplitude (stress ratio R)'],['table','载荷系数序列','Load factor sequence']],{when:{analysis:['cyclic']}}),
        num('ratio','应力比 R = σmin/σmax','Stress ratio R = σmin/σmax','',-1,{max:0.99,min:-10,when:{analysis:['cyclic'],loading:['ratio']}}),
        txt('sequence','载荷系数序列（逗号分隔）','Load factor sequence (comma separated)','0, 1, -0.5, 0.8, 0',{when:{analysis:['cyclic'],loading:['table']}}),
        sel('equivalent','等效应力','Equivalent stress','signed_mises',[['signed_mises','带符号 von Mises','Signed von Mises'],['max_principal','绝对最大主应力','Absolute maximum principal'],['signed_tresca','带符号 Tresca','Signed Tresca']]),
        sel('meanStress','平均应力修正','Mean stress correction','fkm',[['fkm','FKM-Goodman','FKM-Goodman'],['none','不修正','None']]),
        sel('miner','累积损伤准则','Damage accumulation','haibach',[['haibach','Miner-Haibach','Miner-Haibach'],['elementary','Miner 基本（偏保守）','Miner elementary (conservative)'],['original','Miner 原始（有疲劳极限）','Miner original (endurance limit)']]),
        num('targetRepeats','目标重复次数','Target repeats','次',1e6,{min:1,max:1e12}),
        num('failureProbability','评定失效概率','Failure probability of the assessment','%',50,{min:0.001,max:99.9}),
        PLANE,ORDER
      ],
      material:[
        num('snSD','疲劳极限应力幅 SD（R=-1）','Endurance stress amplitude SD (R=-1)','MPa',160,{min:0,exclusiveMin:true,essential:true}),
        num('snND','拐点循环数 ND','Knee point cycles ND','',1e6,{min:1000,max:1e9}),
        num('snK','S-N 曲线斜率 k','S-N slope k','',5,{min:1,max:30}),
        num('snTS','应力分散带 TS（10%/90%）','Scatter TS (10 %/90 %)','',1.25,{min:1,max:3}),
        num('snPf','S-N 曲线对应的失效概率','Failure probability of the S-N curve','%',50,{min:0.001,max:99.9}),
        num('meanSensitivity','平均应力敏感系数 M','Mean stress sensitivity M','',0.3,{min:0,max:1}),
        num('surfaceFactor','表面与尺寸修正系数','Surface and size factor','',1,{min:0.05,max:1.5})
      ],
      card:[num('tensileStrength','抗拉强度 Rm','Tensile strength Rm','MPa',null,{min:0,exclusiveMin:true}),CARD_E,CARD_NU],
      categories:[['steel','钢母材','Steel base metal'],['cast','铸铁与铸钢','Cast iron and cast steel'],['aluminium','铝合金母材','Aluminium base metal'],['weld','焊接接头','Welded joints'],['other','其他材料','Other materials']],
      links:[{key:'stress',when:{analysis:['history']},required:true},{key:'layout',when:{analysis:['cyclic']}}],
      defaultField:'life'
    },
    {
      id:'topology',short:['拓扑','Topology'],name:['拓扑优化','Topology optimisation'],icon:'⬡',color:'#15803d',category:'structure',solver:'BESO + CalculiX 2.22',engine:'beso',
      tagline:['给定材料用量下的最大刚度布局优化','Maximum-stiffness layout for a given amount of material'],
      mechanical:true,frameAxis:['迭代','Iteration'],frameWord:['迭代','iteration'],
      analyses:[{id:'stiffness',name:['刚度最大','Maximum stiffness'],help:['逐步移除应变能密度低的单元，直至达到目标材料比例。','Gradually removes elements with low strain energy density until the target material fraction is reached.']}],
      settings:[
        num('massRatio','保留材料比例','Material kept','%',50,{min:5,max:95}),
        num('filterRadius','最小构件尺寸（0 为自动）','Minimum member size (0 = automatic)','m',0,{min:0}),
        num('removalRate','每步移除比例','Removed per iteration','%',4,{min:0.5,max:15,advanced:true}),
        num('additionRate','每步恢复比例','Restored per iteration','%',2,{min:0,max:10,advanced:true}),
        num('maxIterations','最大迭代次数（0 为自动）','Iteration limit (0 = automatic)','',0,{integer:true,min:0,max:200,advanced:true}),
        chk('keepLoaded','保留受载和约束处的材料','Keep material at loads and supports',true),
        PLANE
      ],
      region:[chk('design','参与优化','Design region',true)],
      material:[num('allowableStress','许用应力 [σ]','Allowable stress [σ]','MPa',null,{min:0,exclusiveMin:true})],
      card:[CARD_E,CARD_NU,CARD_RHO],
      categories:[['steel','钢与铸铁','Steel and cast iron'],['light','铝合金与钛合金','Aluminium and titanium alloys'],['additive','增材制造材料','Additive manufacturing materials'],['other','其他材料','Other materials']],
      links:[],
      defaultField:'vm'
    },
    {
      id:'seepage',short:['渗流','Seepage'],name:['渗流固结','Seepage & consolidation'],icon:'≋',color:'#0369a1',category:'field',solver:'OpenGeoSys 6.5.9',engine:'ogs',
      tagline:['土石介质的渗流场、孔隙水压力与固结沉降分析','Seepage, pore pressure and consolidation settlement in soil and rock'],
      frameAxis:['时间 (d)','Time (d)'],frameWord:['时刻','step'],
      analyses:[
        {id:'steady',name:['稳态渗流','Steady seepage'],help:['求解坝体、基坑等在给定水头下的稳定渗流场。','Steady flow field of a dam or excavation under fixed heads.']},
        {id:'transient',name:['瞬态渗流','Transient seepage'],help:['求解水头变化后孔隙水压力随时间的调整过程。','Adjustment of pore pressure with time after the heads change.']},
        {id:'consolidation',name:['固结沉降','Consolidation'],help:['孔隙水与土骨架双向耦合（Biot），给出沉降和超静孔压消散过程。','Two-way coupling of pore water and soil skeleton (Biot): settlement and dissipation of excess pressure.']}
      ],
      settings:[
        num('duration','计算时长','Duration','d',100,{min:0,exclusiveMin:true,max:1e7,when:{analysis:['transient','consolidation']}}),
        num('frames','输出时刻数','Output steps','',20,{integer:true,min:2,max:100,when:{analysis:['transient','consolidation']}}),
        num('initialHead','初始水头','Initial head','m',0,{when:{analysis:['transient']}}),
        num('fluidDensity','水的密度','Water density','kg/m³',1000,{min:1,max:20000,advanced:true}),
        num('viscosity','动力黏度','Dynamic viscosity','mPa·s',1,{min:0,exclusiveMin:true,max:1e6,advanced:true}),
        num('fluidCompressibility','水的压缩系数','Water compressibility','1/GPa',0.45,{min:0,max:1000,advanced:true})
      ],
      slots:[{key:'flow',name:['渗流边界','Flow boundary'],kinds:[
        {id:'none',name:['不透水','Impermeable'],color:'#8aa1ad',fields:[]},
        {id:'head',name:['给定水头','Fixed head'],color:'#0369a1',fields:[num('head','总水头 H','Total head H','m',10)],when:{analysis:['steady','transient']}},
        {id:'pressure',name:['给定孔压（0 为排水面）','Fixed pressure (0 = drained)'],color:'#0891b2',fields:[num('pressure','孔隙水压力','Pore pressure','kPa',0)]},
        {id:'flux',name:['给定入渗','Inflow'],color:'#7c3aed',fields:[num('flux','流入速度','Inflow velocity','m/s',1e-7)]}
      ]}],
      material:[
        num('conductivity','渗透系数 K','Hydraulic conductivity K','m/s',1e-6,{min:0,exclusiveMin:true,essential:true}),
        num('porosity','孔隙率','Porosity','',0.35,{min:0.001,max:0.95,when:{analysis:['transient','consolidation']}}),
        num('storage','骨架压缩系数','Skeleton compressibility','1/MPa',0.05,{min:0,when:{analysis:['transient']}}),
        num('biot','Biot 系数','Biot coefficient','',1,{min:0.01,max:1,when:{analysis:['consolidation']}})
      ],
      card:[CARD_E,CARD_NU],
      categories:[['sand','砂土与砾石','Sand and gravel'],['silt','粉土与壤土','Silt and loam'],['clay','黏性土','Clay soils'],['rock','岩石','Rock'],['other','其他材料','Other materials']],
      mechanicalWhen:{analysis:['consolidation']},links:[],
      defaultField:'head',defaultFieldBy:{consolidation:'pressure'},deform:true
    },
    {
      id:'electric',short:['电磁','Electric'],name:['电热与电磁','Electric & magnetic'],icon:'⚡',color:'#a16207',category:'field',solver:'Elmer FEM 26.2',engine:'elmer',
      tagline:['电流焦耳热、绝缘电场与静磁场分析','Joule heating, insulation fields and static magnetic fields'],
      frameAxis:['结果','Result'],frameWord:['结果','result'],
      analyses:[
        {id:'joule',name:['电流与焦耳热','Current and Joule heating'],help:['求解导体电流场及焦耳热引起的温度场，可继续求解热应力。','Solves the current in conductors, then the temperature from Joule heating and optionally the thermal stress.']},
        {id:'electrostatic',name:['静电场','Electrostatics'],help:['求解绝缘介质的电势与电场强度，用于绝缘强度与电容校核。','Potential and field strength in insulators, for insulation and capacitance checks.']},
        {id:'magnetostatic',name:['静磁场（二维）','Magnetostatics (2D)'],help:['求解垂直于平面的电流与永磁体产生的磁场，外边界默认磁矢势为零。','Flux density of currents normal to the plane and of magnets; the vector potential is zero on the outer boundary by default.'],only2d:true}
      ],
      settings:[
        num('ambient','环境温度','Ambient temperature','°C',20,{when:{analysis:['joule']}}),
        num('film','默认表面换热系数','Default surface film coefficient','W/(m²·K)',10,{min:0,when:{analysis:['joule']},help:['没有单独设置热边界的表面都按此系数散热。','Applied to every surface without its own thermal boundary.']}),
        chk('thermalStress','继续计算热应力','Also compute thermal stress',true,{when:{analysis:['joule']}}),
        {...PLANE,when:{analysis:['joule'],thermalStress:[true]}}
      ],
      slots:[
        {key:'electric',name:['电边界','Electric boundary'],when:{analysis:['joule','electrostatic']},kinds:[
          {id:'none',name:['绝缘','Insulated'],color:'#8aa1ad',fields:[]},
          {id:'potential',name:['给定电势','Fixed potential'],color:'#dc2626',fields:[num('potential','电势','Potential','V',1)]},
          {id:'current',name:['给定电流密度','Current density'],color:'#a16207',fields:[num('current','流入电流密度','Inflowing current density','A/m²',1e6)],when:{analysis:['joule']}},
          {id:'charge',name:['给定面电荷','Surface charge'],color:'#7c3aed',fields:[num('charge','面电荷密度','Surface charge density','C/m²',1e-6)],when:{analysis:['electrostatic']}}
        ]},
        {key:'thermal',name:['热边界','Thermal boundary'],when:{analysis:['joule']},kinds:[
          {id:'none',name:['默认散热','Default cooling'],color:'#8aa1ad',fields:[]},
          {id:'temperature',name:['给定温度','Fixed temperature'],color:'#dc2626',fields:[num('temperature','温度','Temperature','°C',20)]},
          {id:'convection',name:['对流换热','Convection'],color:'#0891b2',fields:[num('film','换热系数','Film coefficient','W/(m²·K)',25,{min:0}),num('ambient','环境温度','Ambient temperature','°C',20)]},
          {id:'adiabatic',name:['绝热','Adiabatic'],color:'#475569',fields:[]}
        ]},
        {key:'magnetic',name:['磁边界','Magnetic boundary'],when:{analysis:['magnetostatic']},kinds:[
          {id:'none',name:['磁绝缘（Az = 0）','Magnetic insulation (Az = 0)'],color:'#8aa1ad',fields:[]},
          {id:'natural',name:['磁力线垂直穿出','Flux normal to boundary'],color:'#7c3aed',fields:[]}
        ]}
      ],
      region:[
        num('currentDensity','电流密度 Jz','Current density Jz','A/m²',0,{when:{analysis:['magnetostatic']}}),
        num('remanenceX','永磁体剩磁 Bx','Magnet remanence Bx','T',0,{when:{analysis:['magnetostatic']}}),
        num('remanenceY','永磁体剩磁 By','Magnet remanence By','T',0,{when:{analysis:['magnetostatic']}})
      ],
      material:[
        num('electricConductivity','电导率 σ','Electrical conductivity σ','S/m',5.8e7,{min:0,exclusiveMin:true,essential:true,when:{analysis:['joule']}}),
        num('thermalConductivity','导热系数 k','Thermal conductivity k','W/(m·K)',50,{base:'thermalConductivity',min:0,exclusiveMin:true,when:{analysis:['joule']}}),
        {...ALPHA,when:{analysis:['joule'],thermalStress:[true]}},
        num('permittivity','相对介电常数 εr','Relative permittivity εr','',1,{min:1,essential:true,when:{analysis:['electrostatic']}}),
        num('dielectricStrength','介电强度','Dielectric strength','MV/m',null,{min:0,exclusiveMin:true,when:{analysis:['electrostatic']}}),
        num('permeability','相对磁导率 μr','Relative permeability μr','',1,{min:0,exclusiveMin:true,when:{analysis:['magnetostatic']}}),
        num('saturation','饱和磁感应强度','Saturation flux density','T',null,{min:0,exclusiveMin:true,max:5,when:{analysis:['magnetostatic']}})
      ],
      card:[num('remanence','剩余磁感应强度 Br','Remanence Br','T',null,{min:0,max:3}),CARD_E,CARD_NU],
      categories:[['conductor','导体材料','Conductors'],['resistor','电阻与电热合金','Resistance and heating alloys'],['insulator','绝缘与介质材料','Insulators and dielectrics'],['magnetic','磁性材料','Magnetic materials'],['other','其他材料','Other materials']],
      links:[],
      defaultField:'temp',defaultFieldBy:{electrostatic:'emag',magnetostatic:'bmag'}
    },
    {
      id:'acoustic',short:['声学','Acoustic'],name:['声学噪声','Acoustics'],icon:'◉',color:'#0f766e',category:'field',solver:'Elmer FEM 26.2',engine:'elmer',
      tagline:['封闭与开放声场、腔体共振及结构振动辐射噪声分析','Interior and exterior sound fields, cavity resonance and noise radiated by vibration'],
      frameAxis:['频率 (Hz)','Frequency (Hz)'],frameWord:['频率','frequency'],
      analyses:[
        {id:'harmonic',name:['给定声源','Given sound source'],help:['在边界上给定声压或法向振速，逐频求解声场。整个模型均为传声介质。','Sound field over a frequency sweep for given pressure or velocity on boundaries. The whole model is the acoustic medium.']},
        {id:'vibro',name:['结构振动辐射噪声','Noise from structural vibration'],help:['由 CalculiX 求解结构区域的谐响应，再以界面振速驱动声场区域。','CalculiX first solves the harmonic response of the structure regions; the interface velocity then drives the acoustic regions.']}
      ],
      settings:[
        num('frequencyStart','起始频率','Start frequency','Hz',100,{min:0.01,max:1e6}),
        num('frequencyEnd','终止频率','End frequency','Hz',1000,{min:0.01,max:1e6}),
        num('frequencyCount','频率点数','Frequency points','',10,{integer:true,min:1,max:100}),
        // Chosen from the cards of the category; `custom` shows the two values below.
        {key:'medium',type:'card',label:['传声介质','Acoustic medium'],category:'medium',def:'acoustic-air-20'},
        num('soundSpeed','声速','Speed of sound','m/s',343,{min:1,max:20000,when:{medium:['custom']}}),
        num('mediumDensity','介质密度','Medium density','kg/m³',1.204,{min:0,exclusiveMin:true,when:{medium:['custom']}}),
        num('structuralDamping','附加阻尼比（连接与边界）','Added damping ratio (joints and supports)','%',2,{min:0.01,max:50,when:{analysis:['vibro']}}),
        num('structuralModes','结构模态数','Structural modes','',20,{integer:true,min:1,max:100,advanced:true,when:{analysis:['vibro']}}),
        {...PLANE,when:{analysis:['vibro']}}
      ],
      material:[num('lossFactor','材料损耗因子 η','Material loss factor η','',0,{min:0,max:1,when:{analysis:['vibro']}})],
      card:[{...num('soundSpeed','声速 c','Speed of sound c','m/s',null,{min:1,max:20000}),categories:['medium']},
        {...num('mediumDensity','介质密度 ρ','Medium density ρ','kg/m³',null,{min:0,exclusiveMin:true,max:30000}),categories:['medium']},
        {...CARD_E,notCategories:['medium']},{...CARD_NU,notCategories:['medium']},{...CARD_RHO,notCategories:['medium']}],
      categories:[['medium','传声介质','Acoustic media'],['metal','金属结构材料','Structural metals'],['building','建筑与板材','Building and panel materials'],['other','其他材料','Other materials']],
      unboundCategories:['medium'],            // media are chosen in the study, never bound to a base material
      slots:[{key:'sound',name:['声边界','Acoustic boundary'],kinds:[
        {id:'none',name:['刚性壁面','Rigid wall'],color:'#8aa1ad',fields:[]},
        {id:'velocity',name:['振动面','Vibrating surface'],color:'#dc2626',fields:[num('velocity','法向振速幅值','Normal velocity amplitude','m/s',0.01)]},
        {id:'pressure',name:['给定声压','Fixed pressure'],color:'#a16207',fields:[num('pressure','声压幅值（0 为开口）','Pressure amplitude (0 = open end)','Pa',1)]},
        {id:'impedance',name:['吸声或无反射','Absorbing or non-reflecting'],color:'#0f766e',fields:[num('impedance','声阻抗比 Z/ρc（1 为无反射）','Impedance ratio Z/ρc (1 = no reflection)','',1,{min:0,exclusiveMin:true,max:1e6})]}
      ]}],
      region:[chk('acoustic','传声介质区域','Acoustic medium',false,{when:{analysis:['vibro']}})],
      mechanicalWhen:{analysis:['vibro']},links:[],
      defaultField:'spl'
    }
  ];

  // Material libraries: one per study module, plus the structural materials of the
  // fluid–structure module, which has its own pages and uses only the library part.
  const LIBRARIES=[...MODULES,{
    id:'fsi',page:'fsi-structure-library',name:['流固耦合结构','FSI structural'],short:['流固结构','FSI structure'],color:'#4f7d8c',
    material:[
      num('allowableStress','许用应力 [σ]','Allowable stress [σ]','MPa',null,{min:0,exclusiveMin:true}),
      CARD_YIELD
    ],
    card:[CARD_E,CARD_NU,CARD_RHO],
    categories:[['steel','钢与铸铁','Steel and cast iron'],['marine','船舶与海工合金','Marine alloys'],['light','铝合金与钛合金','Aluminium and titanium alloys'],['copper','铜与铜合金','Copper and copper alloys'],['pipe','管道与工程塑料','Pipe and engineering plastics'],['elastomer','橡胶与软材料','Rubber and soft materials'],['other','其他材料','Other materials']]
  }];
  const MODULE_IDS=MODULES.map(m=>m.id),LIBRARY_IDS=LIBRARIES.map(m=>m.id);
  const byId=new Map(LIBRARIES.map(m=>[m.id,m]));
  const libraryPage=id=>byId.get(id)?.page||`${id}-library`;
  const get=id=>{const m=byId.get(id);if(!m)throw Error('未知的专业模块。');return m;};

  // Ready-made multi-step chains shown in the linkage centre.
  const CHAINS=[
    {id:'heat-buckling',name:['热 → 屈曲','Heat → buckling'],from:'thermo',to:'buckling',set:{analysis:'thermal'},link:'temperature',text:['以热力模块的温度场作为热屈曲载荷','Temperature field drives thermal buckling']},
    {id:'heat-creep',name:['热 → 蠕变','Heat → creep'],from:'thermo',to:'creep',set:{analysis:'creep'},link:'temperature',text:['按局部温度计算非均匀温度场下的蠕变','Creep evaluated at the local temperature of a non-uniform field']},
    {id:'heat-fatigue',name:['热 → 疲劳','Heat → fatigue'],from:'thermo',to:'fatigue',set:{analysis:'history'},link:'stress',text:['由瞬态热应力历程评定热疲劳寿命','Thermal fatigue life from the transient thermal stress history']},
    {id:'vibration-fatigue',name:['振动 → 疲劳','Vibration → fatigue'],from:'dynamics',to:'fatigue',set:{analysis:'history'},link:'stress',text:['对时程或冲击应力进行雨流计数并评定寿命','Fatigue life by rainflow counting of a transient stress history']},
    {id:'electric-stress',name:['电 → 热 → 应力','Current → heat → stress'],from:'electric',to:'electric',set:{analysis:'joule',thermalStress:true},text:['依次求解焦耳热、温度场与热应力','Joule heating, temperature and thermal stress in one run']},
    {id:'electric-creep',name:['电热 → 蠕变','Joule heat → creep'],from:'electric',to:'creep',set:{analysis:'creep'},link:'temperature',text:['载流高温导体的长期蠕变变形','Long-term creep deformation of a hot conductor']},
    {id:'vibration-noise',name:['振动 → 噪声','Vibration → noise'],from:'dynamics',to:'acoustic',set:{analysis:'vibro'},text:['以结构谐响应驱动周围声场','Harmonic response of the structure drives the sound field']},
    {id:'seepage-settlement',name:['渗流 ⇄ 变形','Seepage ⇄ deformation'],from:'seepage',to:'seepage',set:{analysis:'consolidation'},text:['孔隙水压力与土体变形双向耦合','Two-way coupling of pore pressure and soil deformation']},
    {id:'topology-buckling',name:['拓扑优化 → 屈曲校核','Topology → buckling check'],from:'topology',to:'buckling',set:{analysis:'mechanical'},link:'layout',text:['校核优化布局的屈曲稳定性','Buckling check of the optimised layout']},
    {id:'topology-fatigue',name:['拓扑优化 → 疲劳校核','Topology → fatigue check'],from:'topology',to:'fatigue',set:{analysis:'cyclic'},link:'layout',text:['校核优化布局的疲劳寿命','Fatigue check of the optimised layout']}
  ];

  // -------------------------------------------------------------- evaluation
  function visible(item,settings,{dimension=null,links=null}={}){
    if(item.only2d&&dimension===3)return false;
    if(item.unlessLink&&links?.[item.unlessLink])return false;
    if(item.onlyLink&&links&&!links[item.onlyLink])return false;
    for(const [key,allowed] of Object.entries(item.when||{}))if(!allowed.includes(settings[key]))return false;
    return true;
  }
  const bad=(field,reason)=>{const e=Error(`${field.label[0]}：${reason[0]}`);e.field=field.key;e.en=`${field.label[1]}: ${reason[1]}`;return e;};
  function readValue(field,raw){
    if(field.type==='check')return raw===undefined?field.def:raw===true||raw==='true';
    if(field.type==='select'){
      if(raw===undefined||raw===null||raw==='')return field.def;
      if(!field.options.some(o=>o[0]===raw))throw bad(field,['选项无效。','invalid choice.']);
      return raw;
    }
    if(field.type==='card')return raw===undefined||raw===null||raw===''?field.def:String(raw).slice(0,80);
    if(field.type==='text')return String(raw??field.def).slice(0,20000);
    if(raw===undefined||raw===null||raw==='')return field.def;
    const v=Number(raw);
    if(!Number.isFinite(v))throw bad(field,['请输入数值。','enter a number.']);
    if(field.integer&&!Number.isInteger(v))throw bad(field,['请输入整数。','enter a whole number.']);
    if(field.min!==undefined&&(field.exclusiveMin?v<=field.min:v<field.min))throw bad(field,field.exclusiveMin?[`必须大于 ${field.min}。`,`must be greater than ${field.min}.`]:[`不能小于 ${field.min}。`,`cannot be below ${field.min}.`]);
    if(field.max!==undefined&&v>field.max)throw bad(field,[`不能大于 ${field.max}。`,`cannot exceed ${field.max}.`]);
    return v;
  }
  function parseSequence(text){
    const values=String(text??'').split(/[\s,，;；]+/).filter(Boolean).map(Number);
    if(values.length<2||values.some(v=>!Number.isFinite(v)))throw Error('载荷系数序列至少需要两个数值。');
    if(values.length>5000)throw Error('载荷系数序列最多 5000 个数值。');
    return values;
  }
  function frequencies(s){
    if(s.frequencyCount===1)return [s.frequencyStart];
    if(!(s.frequencyEnd>s.frequencyStart))throw Error('终止频率必须大于起始频率。');
    return Array.from({length:s.frequencyCount},(_,i)=>s.frequencyStart+(s.frequencyEnd-s.frequencyStart)*i/(s.frequencyCount-1));
  }

  // Properties a card of the module can hold, for the given card category.
  function cardFields(moduleId,category=null){
    const m=get(moduleId);
    const outside=(m.unboundCategories||[]).includes(category);
    return [...(m.material||[]).filter(()=>!outside),...(m.card||[]).filter(f=>category===null||!(f.categories&&!f.categories.includes(category))&&!(f.notCategories?.includes(category)))];
  }
  // {id,name,values} of a card as carried by a request; blank values are left out.
  function readCard(moduleId,raw){
    if(!raw||typeof raw!=='object')throw Error('材料卡无效。');
    const values={};
    for(const f of cardFields(moduleId)){
      const value=raw.values?.[f.key];
      if(value!==undefined&&value!==null&&value!=='')values[f.key]=readValue(f,value);
    }
    return {id:String(raw.id??'').slice(0,80),name:String(raw.name??'').slice(0,160),...(raw.nameEn?{nameEn:String(raw.nameEn).slice(0,160)}:{}),values};
  }
  const LIQUID=100;                            // kg/m³: denser media use the 1 µPa reference
  const MEDIA={'acoustic-air-20':[343,1.205],'acoustic-water-20':[1482,998],air:[343,1.205],water:[1482,998]};

  const LINK_ID=/^run-[A-Za-z0-9_-]{4,40}$/;
  // Validates a request and fills in defaults. Only entries that apply to the chosen
  // analysis are checked, so a stale value of a hidden field never blocks a run.
  function normalize(moduleId,raw,{dimension=null}={}){
    const m=get(moduleId),input=raw&&typeof raw==='object'?raw:{};
    const out={module:moduleId};
    const analyses=m.analyses.filter(a=>!(a.only2d&&dimension===3));
    const chosen=m.analyses.find(a=>a.id===(input.analysis??analyses[0].id));
    if(!chosen)throw Error('分析类型无效。');
    if(chosen.only2d&&dimension===3)throw Error(`${chosen.name[0]}只支持二维模型。`);
    out.analysis=chosen.id;
    out.links={};
    for(const link of m.links){
      const value=input.links?.[link.key];
      if(!visible(link,out)&&link.when)continue;
      if(!value?.run)continue;
      if(!LINK_ID.test(value.run)||!LINKS[link.key].modules.includes(value.module))throw Error('联动结果编号无效。');
      const frame=value.frame===undefined||value.frame===null||value.frame===''?null:Number(value.frame);
      if(frame!==null&&(!Number.isSafeInteger(frame)||frame<0))throw Error('联动结果的时刻无效。');
      out.links[link.key]={module:value.module,run:value.run,frame};
    }
    for(const link of m.links)if(link.required&&visible(link,out)&&!out.links[link.key])throw Error(`请选择要使用的${LINKS[link.key].label[0]}。`);
    // Two passes: conditions can depend on settings declared later.
    for(const f of m.settings){try{out[f.key]=readValue(f,input[f.key]);}catch{out[f.key]=f.def;}}
    for(const f of m.settings)if(visible(f,out,{dimension,links:out.links}))out[f.key]=readValue(f,input[f.key]);
    if(moduleId==='fatigue'&&out.analysis==='cyclic'&&out.loading==='table')out.sequenceValues=parseSequence(out.sequence);
    if(moduleId==='acoustic'){
      out.frequencies=frequencies(out);
      if(out.medium!=='custom'){
        const card=input.mediumCard?readCard(moduleId,input.mediumCard):null;
        if(card?.values.soundSpeed&&card.values.mediumDensity){
          out.mediumCard=card;out.soundSpeed=card.values.soundSpeed;out.mediumDensity=card.values.mediumDensity;
        }else if(MEDIA[out.medium])[out.soundSpeed,out.mediumDensity]=MEDIA[out.medium];
        else throw Error('请选择传声介质，或改用自定义介质参数。');
      }
      out.liquid=out.mediumDensity>LIQUID;
    }
    out.boundaries={};
    for(const slot of m.slots||[]){
      out.boundaries[slot.key]={};
      if(!visible(slot,out,{dimension}))continue;
      for(const [id,b] of Object.entries(input.boundaries?.[slot.key]||{})){
        if(!/^[\w.-]{1,40}$/.test(id))throw Error('边界编号无效。');
        const kind=slot.kinds.find(k=>k.id===b?.kind);
        if(!kind||kind.id==='none'||!visible(kind,out,{dimension}))continue;
        const entry={kind:kind.id};
        for(const f of kind.fields)entry[f.key]=readValue(f,b[f.key]);
        out.boundaries[slot.key][id]=entry;
      }
    }
    out.regions={};
    for(const [id,r] of Object.entries(input.regions||{})){
      if(!/^[\w.-]{1,40}$/.test(id))throw Error('区域编号无效。');
      const entry={};
      for(const f of m.region||[])if(visible(f,out,{dimension}))entry[f.key]=readValue(f,r?.[f.key]);
      out.regions[id]=entry;
    }
    out.materials={};
    for(const [id,r] of Object.entries(input.materials||{})){
      const entry={};
      for(const f of m.material||[]){
        const value=r?.[f.key];
        if(value===undefined||value===null||value==='')continue;
        if(visible(f,out,{dimension}))entry[f.key]=readValue(f,value);
      }
      out.materials[String(id)]=entry;
    }
    out.cards={};
    for(const [id,card] of Object.entries(input.cards||{}))if(card)out.cards[String(id)]=readCard(moduleId,card);
    out.threads=Number.isSafeInteger(Number(input.threads))&&Number(input.threads)>0?Math.min(64,Number(input.threads)):0;
    return out;
  }

  // Value of a study material property and where it comes from: a value entered in the
  // study, then the material card, then the base library, then the default.
  const given=v=>v!==undefined&&v!==null&&v!=='';
  function materialSource(moduleId,settings,base,key){
    const field=get(moduleId).material.find(f=>f.key===key),id=String(base.id);
    const own=settings.materials?.[id]?.[key],card=settings.cards?.[id]?.values?.[key];
    if(given(own))return {value:Number(own),source:'own'};
    if(given(card))return {value:Number(card),source:'card'};
    if(field.base&&given(base[field.base])){
      const v=Number(base[field.base]);
      if(Number.isFinite(v)&&!(field.exclusiveMin&&v<=field.min))return {value:v,source:'base'};
    }
    return {value:field.def,source:'default'};
  }
  const materialValue=(moduleId,settings,base,key)=>materialSource(moduleId,settings,base,key).value;

  // Checks that need only settings and the list of boundaries; shown before a run.
  // `context`: {dimension, hasLoads, hasSupports, regions:[id], materials:[base material]}.
  function check(moduleId,raw,context={}){
    const out=[],add=(level,code,zh,en,target)=>out.push({level,code,zh,en,target});
    const m=get(moduleId),page=`study-${moduleId}`;
    let s;
    try{s=normalize(moduleId,raw,context);}
    catch(error){add('error','study-settings',error.message,error.en||error.message,error.field?{page,focus:`study-${error.field}`}:null);return out;}
    const kinds=slot=>Object.values(s.boundaries[slot]||{}).map(b=>b.kind);
    const needsSupport=['buckling','creep','topology'].includes(moduleId)||(moduleId==='fatigue'&&s.analysis==='cyclic')||(moduleId==='seepage'&&s.analysis==='consolidation')||(moduleId==='acoustic'&&s.analysis==='vibro');
    const needsLoad=(moduleId==='buckling'&&s.analysis==='mechanical')||moduleId==='creep'||moduleId==='topology'||(moduleId==='fatigue'&&s.analysis==='cyclic')||(moduleId==='acoustic'&&s.analysis==='vibro');
    if(needsSupport&&context.hasSupports===false)add('error','study-support','模型没有约束，请先在模型上设置固定位置。','The model has no supports. Fix part of the model first.',null);
    if(needsLoad&&context.hasLoads===false&&!(moduleId==='creep'&&s.links.temperature))add('error','study-load','模型没有载荷，请先在模型上施加载荷。','The model has no loads. Apply a load first.',null);
    // Properties that decide the result should never silently be a default.
    for(const mat of context.materials||[]){
      const missing=(m.material||[]).filter(f=>f.essential&&visible(f,s,{dimension:context.dimension,links:s.links})&&materialSource(moduleId,s,mat,f.key).source==='default');
      if(missing.length)add('warning','study-card',`“${mat.name||mat.id}”未选用材料卡，${missing.map(f=>f.label[0]).join('、')}采用模块默认值。`,`"${globalThis.uiText?.(mat.name)||mat.name||mat.id}" has no material card; defaults are used for: ${missing.map(f=>f.label[1]).join(', ')}.`,{page,focus:'studyMaterialCards'});
      const card=s.cards[String(mat.id)]?.values;
      if(moduleId==='creep'&&card&&!s.links.temperature&&((given(card.tempMin)&&s.temperature<card.tempMin)||(given(card.tempMax)&&s.temperature>card.tempMax)))
        add('warning','study-card-range',`工作温度 ${s.temperature} °C 超出“${s.cards[String(mat.id)].name}”的适用范围（${card.tempMin??'—'}～${card.tempMax??'—'} °C）。`,`The service temperature of ${s.temperature} °C is outside the valid range of "${s.cards[String(mat.id)].nameEn||s.cards[String(mat.id)].name}" (${card.tempMin??'—'} to ${card.tempMax??'—'} °C).`,{page,focus:'study-temperature'});
    }
    if(moduleId==='seepage'&&s.analysis!=='consolidation'&&!kinds('flow').some(k=>k==='head'||k==='pressure'))add('error','study-head','至少需要一条边界给定水头或孔压。','At least one boundary needs a fixed head or pressure.',null);
    if(moduleId==='seepage'&&s.analysis==='consolidation'&&!kinds('flow').some(k=>k==='pressure'))add('warning','study-drain','未设置排水面，超静孔压无法消散。','There is no drained boundary, so excess pressure cannot dissipate.',null);
    if(moduleId==='electric'&&s.analysis!=='magnetostatic'&&!kinds('electric').includes('potential'))add('error','study-potential','至少需要一条边界给定电势。','At least one boundary needs a fixed potential.',null);
    if(moduleId==='electric'&&s.analysis==='electrostatic'&&new Set(Object.values(s.boundaries.electric).filter(b=>b.kind==='potential').map(b=>b.potential)).size<2&&!kinds('electric').includes('charge'))add('warning','study-one-potential','仅设置了一个电势值，电场将处处为零。','Only one potential value is set, so the field will be zero everywhere.',null);
    if(moduleId==='electric'&&s.analysis==='magnetostatic'&&!Object.values(s.regions).some(r=>r.currentDensity||r.remanenceX||r.remanenceY))add('error','study-current','请给至少一个区域设置电流密度或剩磁。','Give at least one region a current density or remanence.',null);
    if(moduleId==='electric'&&s.analysis==='joule'&&s.film===0&&!kinds('thermal').some(k=>k==='temperature'||k==='convection'))add('error','study-cooling','未设置散热边界，温度场无法确定。','There is no way for heat to leave, so the temperature is undetermined.',null);
    if(moduleId==='electric'&&s.analysis==='joule'&&s.thermalStress&&context.hasSupports===false)add('error','study-support','计算热应力需要约束，请先设置固定位置，或关闭“继续计算热应力”。','Thermal stress needs supports. Fix part of the model or turn off the stress step.',null);
    if(moduleId==='acoustic'&&s.analysis==='harmonic'&&!Object.values(s.boundaries.sound).some(b=>(b.kind==='velocity'&&b.velocity)||(b.kind==='pressure'&&b.pressure)))add('error','study-source','请至少设置一个声源（振动面或给定声压）。','Set at least one sound source (vibrating surface or fixed pressure).',null);
    if(moduleId==='acoustic'&&s.analysis==='vibro'&&context.regions){
      const on=context.regions.filter(id=>s.regions[id]?.acoustic).length;
      if(!on)add('error','study-medium','请指定哪些区域是传声介质。','Mark which regions are the acoustic medium.',null);
      else if(on===context.regions.length)add('error','study-structure','至少需要保留一个区域作为振动结构。','Keep at least one region as the vibrating structure.',null);
    }
    if(moduleId==='acoustic'&&!kinds('sound').includes('impedance')&&!kinds('sound').includes('pressure'))add('tip','study-closed','所有壁面均按刚性反射处理；若存在开口，请将其设为“吸声或无反射”。','Every wall reflects sound. Mark openings as absorbing if sound can leave.',null);
    if(moduleId==='acoustic'&&context.meshSize){
      const wavelength=s.soundSpeed/Math.max(...s.frequencies),limit=wavelength/8; // linear elements
      if(context.meshSize>limit)add('warning','study-wavelength',`网格偏粗：最高频率的波长为 ${wavelength.toPrecision(3)} m，单元尺寸应小于 ${limit.toPrecision(3)} m。`,`The mesh is coarse: the shortest wavelength is ${wavelength.toPrecision(3)} m, so elements should be under ${limit.toPrecision(3)} m.`,null);
    }
    if(moduleId==='topology'&&context.regions?.length&&context.regions.every(id=>s.regions[id]?.design===false))add('error','study-design','请至少让一个区域参与优化。','At least one region must take part in the optimisation.',null);
    return out;
  }

  // Every bilingual string in this file, for the interface translator.
  function dictionary(){
    const map={};
    const visit=value=>{
      if(Array.isArray(value)){
        if(value.length===2&&value.every(v=>typeof v==='string')&&/[一-鿿]/.test(value[0])){map[value[0]]=value[1];return;}
        if(value.length===3&&value.every(v=>typeof v==='string')){map[value[1]]=value[2];return;}
        value.forEach(visit);return;
      }
      if(value&&typeof value==='object')Object.values(value).forEach(visit);
    };
    visit(LIBRARIES);visit(FIELDS);visit(LINKS);visit(CHAINS);
    return map;
  }

  return {MODULES,MODULE_IDS,LIBRARIES,LIBRARY_IDS,libraryPage,FIELDS,LINKS,CHAINS,get,visible,normalize,check,readValue,cardFields,readCard,materialSource,materialValue,parseSequence,frequencies,dictionary};
});
