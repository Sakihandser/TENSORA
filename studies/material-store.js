'use strict';
// Files behind the material libraries of the study modules: one library.json per module,
// saved with a revision check, plus one mirror script for opening the page without a server.
const fs=require('node:fs/promises');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {createParameterStore}=require('../explosive-store');
const Registry=require('./registry');
const Library=require('./material-library');

const HOME=path.join(__dirname,'materials');
const stores=Object.fromEntries(Registry.LIBRARY_IDS.map(id=>[id,createParameterStore(path.join(HOME,id),raw=>Library.normalize(id,raw))]));
const read=id=>stores[id].read();
async function readAll(){
  const entries=await Promise.all(Registry.LIBRARY_IDS.map(async id=>[id,await read(id)]));
  return Object.fromEntries(entries);
}
async function writeMirror(){
  const target=path.join(HOME,'library.js'),temporary=`${target}.${randomUUID()}.tmp`;
  const text=`/* 自动生成的专业材料库镜像文件，数据来源 studies/materials/<模块>/library.json */\nwindow.STUDY_MATERIAL_LIBRARIES = ${JSON.stringify(await readAll(),null,1)};\n`;
  if(await fs.readFile(target,'utf8').catch(()=>null)===text)return;
  try{await fs.writeFile(temporary,text,'utf8');await fs.rename(temporary,target);}
  finally{await fs.rm(temporary,{force:true});}
}
async function save(id,payload){
  const saved=await stores[id].save({...payload,updatedAt:new Date().toISOString()});
  await writeMirror().catch(()=>{});
  return saved;
}
// Fills in cards that a request names only by id.
async function resolve(id,payload){
  if(!Library.needsLibrary(payload?.settings))return payload;
  return {...payload,settings:Library.expand(id,payload.settings,(await read(id)).materials)};
}
module.exports={read,readAll,save,writeMirror,resolve,HOME};
