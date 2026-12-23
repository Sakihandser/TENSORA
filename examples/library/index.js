'use strict';
// Example models offered by the "示例模型" dialog. The files are written by build.cjs.
const fs=require('node:fs/promises');
const path=require('node:path');
// module: professional module the example belongs to (null: linear statics).
const EXAMPLES=[
  {id:'simple-beam',spatial:false,module:null,name:['简支梁均布载荷','Simply supported beam'],text:['2 m × 0.1 m 钢梁，上缘均布载荷，静力计算','2 m × 0.1 m steel beam under a uniform load, static']},
  {id:'hole-plate',spatial:false,module:null,name:['圆孔板应力集中','Plate with a circular hole'],text:['四分之一对称模型，远场拉应力 10 MPa，静力计算','Quarter model under 10 MPa remote tension, static']},
  {id:'crack-plate',spatial:false,module:null,name:['中心裂纹板拉伸','Plate with a central crack'],text:['1.2 m 方板，裂纹尖端应力集中，静力计算','1.2 m square plate, stress concentration at the crack tips, static']},
  {id:'hole-plate-plastic',spatial:false,module:'deformation',name:['带孔板弹塑性拉伸','Elastic–plastic plate with a hole'],text:['6061-T6 铝合金，J2 塑性，损伤变形模块','6061-T6 aluminium with J2 plasticity, damage and deformation module']},
  {id:'cantilever-modal',spatial:false,module:'dynamics',name:['悬臂梁模态','Cantilever modes'],text:['固有频率与振型，结构动力学模块','Natural frequencies and mode shapes, structural dynamics module']},
  {id:'cantilever-3d',spatial:true,module:null,name:['悬臂梁自由端受力','Cantilever with an end load'],text:['0.6 m 钢梁，端部 500 N，静力计算','0.6 m steel beam with 500 N at the free end, static']},
  {id:'thick-cylinder-3d',spatial:true,module:null,name:['厚壁圆筒内压','Thick-walled cylinder'],text:['四分之一对称模型，内压 10 MPa，静力计算','Quarter model under 10 MPa internal pressure, static']},
  {id:'plate-modal-3d',spatial:true,module:'dynamics',name:['悬臂钢板模态','Modes of a clamped plate'],text:['一端固定的矩形板，结构动力学模块','Rectangular plate clamped at one end, structural dynamics module']}
];
const list=()=>EXAMPLES;
async function read(id){
  if(!EXAMPLES.some(e=>e.id===id))throw Object.assign(Error('找不到示例模型。'),{statusCode:404});
  return JSON.parse(await fs.readFile(path.join(__dirname,`${id}.json`),'utf8'));
}
module.exports={list,read};
