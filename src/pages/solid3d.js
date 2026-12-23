import * as THREE from '../vendor/three/three.module.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { createSectionView } from './solid3d-section-view.js';
import { decodeSolidResult, solidResultJson, solidResultSnapshot } from './solid3d-result-io.js';
import { SOLID_MODEL_BYTES_LIMIT, solidModelJson } from '../core/solid3d-mesh-io.js';
import { createRestraintEditor, guideLabels, guideSegments, nearestCadEdge } from './solid3d-restraints.js';
import { drawLoadGlyphs } from './solid3d-load-view.js';
import { deformationFrame3d, initiationThresholds } from './solid3d-deformation.js';
import { createBlastPanel, BLAST_FIELD_LABELS, BLAST_UNIT_FIELDS, blastFieldUnit } from './solid3d-blast.js';
import { createFsiPanel, FSI_FIELD_LABELS, fsiFieldUnit } from './solid3d-fsi.js';
import { liveTetSurfaces, prepareCycleColors, prepareModeSurface, setModeInfluences, updateFrameSurface } from './solid3d-result-surfaces.js';
import { createDynamicsPanel, DYNAMICS_FIELD_LABELS } from './solid3d-dynamics.js';
import { createThermoPanel, THERMO_FIELD_LABELS } from './solid3d-thermo.js';
import { createStudyPanel } from './solid3d-studies.js';
import { addTriangleVelocity, createVelocityVectors, hasVelocity, particleVelocitySamples, sectionVelocitySamples } from './solid3d-velocity-vectors.js';
import { createFsiStreamlines } from './solid3d-fsi-streamlines.js';
import { createFsiVolumes } from './solid3d-fsi-volumes.js';
import { createFsiLine } from './solid3d-fsi-line.js';
import { createSolidProbes } from './solid3d-probe.js';
import { geometryLoadTypes, isLinearLoad, isLinearSurfaceLoad, isPressureLoad,
  restraintGeometryKey, validateGeometryLoad, validateRestraintGuides, openEdgePath } from '../core/solid3d-restraint-data.js';

const $=id=>document.getElementById(id), host=$('solid3dViewport');
const scene=new THREE.Scene();scene.background=new THREE.Color('#edf4f7');
const camera=new THREE.PerspectiveCamera(45,1,.001,1e8);camera.up.set(0,0,1);
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));host.append(renderer.domElement);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;
const velocityVectors=createVelocityVectors(scene,camera,controls,host);
const fsiStreamlines=createFsiStreamlines(scene,draw);
const fsiVolumes=createFsiVolumes(scene,draw,displayColor);
const fsiLine=createFsiLine(scene,draw);
const showVelocityVectors=$('solid3dFsiShowArrows');
scene.add(new THREE.HemisphereLight(0xffffff,0x7893a8,2.5));
const light=new THREE.DirectionalLight(0xffffff,2);light.position.set(3,4,8);scene.add(light);
const group=new THREE.Group();scene.add(group);
const axes=new THREE.Group();scene.add(axes);
const ray=new THREE.Raycaster(),pointer=new THREE.Vector2();
let shapes=[],stepBase64=null,mesh=null,result=null,selected=null,selectedNode=null,selectedVolume=null,conditions=[];
let restraintGuides=[];
let meshRefinements=[];
let materials=[],embeddedMaterials=[];
const usableMaterial=m=>Number(m.elasticModulus)>0&&m.poissonRatio!=null&&Number.isFinite(Number(m.poissonRatio))&&Number(m.poissonRatio)>-1&&Number(m.poissonRatio)<.5;
let desiredMaterialId='';
let volumeMaterials={},hiddenVolumes=new Set(),stage='home';
let cad=null, revision=0, cadRevision=-1, previewTimer, previewRequest=null, meshRequest=null;
let deformationRun=null,deformationFrame=null,deformationThresholds=null,deformationRequest=null,deformationPlayback=null;
let blastPanel=null,solidProbes=null,fsiPanel=null,dynamicsPanel=null,thermoPanel=null,studyPanel=null;
let fsiFlowMeshCache=null;
const status=msg=>{$('solid3dStatus').textContent=msg;$('solid3dInspectorStatus').textContent=msg;};
const meshRefinementsMatch=()=>JSON.stringify(mesh?.meshRefinements||[])===JSON.stringify(meshRefinements);
const refinementEditor=window.createMeshRefinementEditor($('solid3dMeshRefinements'),{
  getZones:()=>meshRefinements,
  setZones:zones=>{
    meshRefinements=zones;
    if(meshRequest){meshRequest.abort();status(LOCAL_MESH_STALE_MESSAGE);}
    syncSolidMeshRefinements();
    draw();
  },
  validate:zone=>{
    if(zone.size>=numeric('solid3dMeshSize'))throw Error('局部目标尺寸须小于全局网格尺寸。');
  },
  onPicking:active=>renderer.domElement.classList.toggle('refinement-picking',active),
  getGlobalSize:()=>Number($('solid3dMeshSize').value),
});
$('solid3dMeshSize').addEventListener('input',()=>{refinementEditor.refreshTransitionNote();draw();});
function syncSolidMeshRefinements(){
  refinementEditor.sync();
  $('solid3dMeshRefinementsStale').hidden=!mesh||meshRefinementsMatch();
}
const cadSelection=()=>stage==='calculation'&&$('solid3dConstraintSource').value==='cad';
const displayedSolid=()=>stage==='home'||cadSelection()?cad||mesh:mesh||cad;
const pickMode=()=>$('solid3dPickMode').value;
const restraintEditor=createRestraintEditor({
  getState:()=>({cad:cadRevision===revision?cad:null,faceId:selected,mode:pickMode()}),
  update:()=>{restraintEditor.refresh(cadSelection());draw();},
  status
});
function boundGuides(){
  const groups=Array.isArray(mesh?.restraintGroups)?mesh.restraintGroups:[];
  return new Map(groups.filter(group=>group&&(group.nodes?.length||group.volumes===null||group.volumes?.length))
    .map(group=>[group.id,group]));
}
function guidesMatchMesh(){
  const groups=boundGuides();
  return groups.size===restraintGuides.length&&restraintGuides.every(guide=>
    groups.get(guide.id)?.geometry===restraintGeometryKey(guide));
}
const shapeNames={box:'盒体',cylinder:'圆柱体',sphere:'球体',cone:'圆锥 / 圆台',extrusion:'二维草图拉伸'};
const worldAxes=[new THREE.Vector3(1,0,0),new THREE.Vector3(0,1,0),new THREE.Vector3(0,0,1)];
function schedulePreview(){
  if(cadRevision===revision||previewRequest)return;
  clearTimeout(previewTimer);
  previewTimer=setTimeout(rebuildCad,160);
}
async function rebuildCad(){
  if(!shapes.length&&!stepBase64){cad=null;renderTree();updateInspector();draw();status('请添加 CAD 实体或导入 STEP。');return;}
  const requested=revision, fitAfter=!cad&&!mesh;
  const controller=new AbortController();
  previewRequest=controller;
  const showStatus=()=>!meshRequest&&(stage==='home'||cadSelection());
  if(showStatus())status('正在重建 CAD 几何…');
  try{
    const rebuilt=await post('preview',{shapes,stepBase64},controller.signal);
    if(requested!==revision)return;
    cad=rebuilt;
    cadRevision=revision;
    if(!mesh)hiddenVolumes=new Set(rebuilt.volumes.filter(volume=>hiddenVolumes.has(volume.id)).map(volume=>volume.id));
    refreshVolumeTargets();renderTree();updateInspector();restraintEditor.refresh(cadSelection());draw();
    if(fitAfter)fit();
    if(showStatus())status(`CAD 已重建 · ${cad.volumes.length} 个体域`);
  }catch(error){
    if(requested===revision&&showStatus())status(cad?`CAD 重建失败，显示上一次成功结果：${error.message}`:error.message);
  }finally{
    if(previewRequest===controller)previewRequest=null;
  }
}
function invalidateCadRequests(){
  revision++;
  clearTimeout(previewTimer);
  previewRequest?.abort();
  previewRequest=null;
  meshRequest?.abort();
  clearSolidDeformation();
  blastPanel?.meshChanged();fsiPanel?.meshChanged();dynamicsPanel?.meshChanged();thermoPanel?.meshChanged();studyPanel?.meshChanged();
  solidProbes?.meshChanged();
}
function geometryChanged({resetVisibility=false,preview=null}={}){
  invalidateCadRequests();
  mesh=result=null;
  selected=selectedNode=selectedVolume=null;
  conditions=[];restraintGuides=[];volumeMaterials={};
  setConstraintSource('cad');
  if(resetVisibility)hiddenVolumes.clear();
  if(preview){cad=preview;cadRevision=revision;}
  renderVolumes();showConditions();
  if(preview){
    restraintEditor.refresh(cadSelection());fit();
    status(`CAD 已重建 · ${cad.volumes.length} 个体域`);
  }else schedulePreview();
}
function clearGroup(retainFrames=false){
  while(group.children.length){
    const child=group.children[0];
    group.remove(child);
    if(retainFrames&&child.userData.frameDrawable)continue;
    child.traverse(object=>{
      object.geometry?.dispose();
      if(Array.isArray(object.material))object.material.forEach(material=>material.dispose());
      else object.material?.dispose();
    });
  }
}
function numeric(id){const v=Number($(id).value);if(!Number.isFinite(v))throw Error(`${id} 输入无效`);return v;}
function fit(){
  const box=new THREE.Box3();
  if(sectionView.mode()!=='surface'){
    const point=new THREE.Vector3();
    for(const node of mesh.nodes)box.expandByPoint(point.fromArray(node));
  }else box.setFromObject(group);
  fitBox(box);
}
function fitBox(box){
  if(box.isEmpty())return;
  const center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3()).length()||1;
  controls.target.copy(center);
  camera.position.copy(center).add(new THREE.Vector3(size*1.2,size*1.1,size*.9));
  camera.near=Math.max(size/10000,.000001);camera.far=Math.max(size*1000,10);
  camera.updateProjectionMatrix();controls.update();
}
function focusFsiStructure(){
  const roles=fsiPanel?.run()?.settings.volumeRoles;
  if(!mesh||!roles)return;
  const box=new THREE.Box3(),point=new THREE.Vector3();
  const ids=new Set();
  mesh.tets.forEach((cell,i)=>{
    if(roles[String(mesh.tetVolumes[i])]==='solid')cell.forEach(id=>ids.add(id));
  });
  const frame=fsiPanel.frame();
  const scale=sectionView.mode()==='surface'&&$('solid3dShowDeformed').checked&&frame?.nodeFields?.[$('solid3dDisplay').value]
    ?numeric('solid3dFsiScale'):0;
  for(const id of ids){
    point.fromArray(mesh.nodes[id]);
    if(scale){
      const d=id*3,u=frame.displacementVector;
      point.set(point.x+scale*u[d],point.y+scale*u[d+1],point.z+scale*u[d+2]);
    }
    box.expandByPoint(point);
  }
  fitBox(box);
}
const openShapes=new Map();
function updateShapes(){
  const root=$('solid3dShapes');root.replaceChildren();
  if(stepBase64){const p=document.createElement('p');p.textContent='已载入 STEP；可继续添加实体或切削体。';root.append(p);}
  shapes.forEach((shape,i)=>{
    const card=document.createElement('details');card.className='solid3d-shape';
    // Long feature lists show the latest feature; the others open on demand.
    card.open=openShapes.get(shape.featureId)??(shapes.length<3||i===shapes.length-1);
    card.addEventListener('toggle',()=>{if(card.isConnected)openShapes.set(shape.featureId,card.open);});
    const header=document.createElement('summary');header.textContent=`${i+1}. ${shapeNames[shape.type]||shape.type}`;
    const actions=document.createElement('span');
    for(const [label,action] of [['复制',()=>shapes.push({...structuredClone(shape),featureId:crypto.randomUUID()})],['删除',()=>shapes.splice(i,1)]]){
      const button=document.createElement('button');button.type='button';button.textContent=label;
      button.addEventListener('click',event=>{event.preventDefault();action();updateShapes();geometryChanged({resetVisibility:true});});
      actions.append(button);
    }
    header.append(actions);card.append(header);
    const operation=document.createElement('select');for(const [value,label] of [['add','添加实体'],['cut','切削实体']]){const option=document.createElement('option');option.value=value;option.textContent=label;operation.append(option);}operation.value=shape.operation||'add';operation.addEventListener('change',()=>{shape.operation=operation.value;updateShapes();geometryChanged({resetVisibility:true});});const opLabel=document.createElement('label');opLabel.textContent='操作';opLabel.append(operation);card.append(opLabel);
    if(shape.operation==='cut'){
      const targetLabel=document.createElement('label');targetLabel.textContent='切削目标';
      const targetPicker=document.createElement('select');
      targetPicker.add(new Option('所有实体',''));
      shapes.forEach((body,j)=>{
        if(body.operation!=='cut')targetPicker.add(new Option(`${j+1}. ${shapeNames[body.type]}`,body.featureId));
      });
      if(shape.cutTarget&&![...targetPicker.options].some(option=>option.value===shape.cutTarget)){
        targetPicker.add(new Option('目标已移除',shape.cutTarget));
      }
      targetPicker.value=shape.cutTarget||'';
      targetPicker.addEventListener('change',()=>{shape.cutTarget=targetPicker.value;geometryChanged({resetVisibility:true});});
      targetLabel.append(targetPicker);card.append(targetLabel);
    }
    const planeLabel=document.createElement('label');planeLabel.textContent='基准面';
    const planePicker=$('solid3dBasePlane').cloneNode(true);planePicker.removeAttribute('id');planePicker.value=shape.plane||'XY';
    planePicker.addEventListener('change',()=>{shape.plane=planePicker.value;geometryChanged();});
    planeLabel.append(planePicker);card.append(planeLabel);
    const materialPicker=document.createElement('select');for(const material of materials.filter(usableMaterial)){const option=document.createElement('option');option.value=material.id;option.textContent=material.name;materialPicker.append(option);}materialPicker.value=shape.materialId||desiredMaterialId;materialPicker.addEventListener('change',()=>{shape.materialId=materialPicker.value;result=null;});const matLabel=document.createElement('label');matLabel.textContent='材料';matLabel.append(materialPicker);if(shape.operation!=='cut')card.append(matLabel);
    if(shape.type==='extrusion'){const count=document.createElement('p');count.textContent=`截面 ${shape.polygon.length} 个采样点`;card.append(count);}
    const dimensions={box:{dx:'长 U',dy:'宽 V',dz:'厚 N'},cylinder:{radius:'半径',height:'高度'},sphere:{radius:'半径'},cone:{radius:'底半径',topRadius:'顶半径',height:'高度'},extrusion:{height:'高度'}};
    for(const [key,name] of Object.entries({...dimensions[shape.type],x:'平移 X',y:'平移 Y',z:'平移 Z',rx:'旋转 X°',ry:'旋转 Y°',rz:'旋转 Z°'})){
      const label=document.createElement('label');label.textContent=name;
      const input=document.createElement('input');input.name=key;input.type='number';input.step='any';input.value=shape[key]??0;
      input.addEventListener('change',()=>{if(input.value!==''&&Number.isFinite(input.valueAsNumber)){shape[key]=input.valueAsNumber;geometryChanged();}else input.value=shape[key]??0;});
      label.append(input);card.append(label);
    }
    const body=document.createElement('div');body.className='solid3d-shape-body';body.append(...[...card.children].slice(1));card.append(body);
    root.append(card);
  });
}
function insideShape(shape,p){
  const local=new THREE.Vector3(...p).sub(new THREE.Vector3(Number(shape.x||0),Number(shape.y||0),Number(shape.z||0)));
  for(let i=2;i>=0;i--)local.applyAxisAngle(worldAxes[i],-THREE.MathUtils.degToRad(Number(shape[['rx','ry','rz'][i]]||0)));
  const [x,y,z]=shape.plane==='XZ'?[local.x,local.z,-local.y]:shape.plane==='YZ'?[local.y,local.z,local.x]:local.toArray();
  if(shape.type==='sphere')return local.lengthSq()<=shape.radius**2+1e-8;
  if(z< -1e-8||z>Number(shape.type==='box'?shape.dz:shape.height)+1e-8)return false;
  if(shape.type==='box')return x>=-1e-8&&x<=shape.dx+1e-8&&y>=-1e-8&&y<=shape.dy+1e-8;
  if(shape.type==='cylinder'||shape.type==='cone'){
    const radius=shape.type==='cone'?Number(shape.radius)+(Number(shape.topRadius||0)-Number(shape.radius))*z/shape.height:shape.radius;
    return x*x+y*y<=radius**2+1e-8;
  }
  const polygon=shape.polygon||[];let inside=false;for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){const a=polygon[i],b=polygon[j],ax=Array.isArray(a)?a[0]:a.x,ay=Array.isArray(a)?a[1]:a.y,bx=Array.isArray(b)?b[0]:b.x,by=Array.isArray(b)?b[1]:b.y;if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside;}return inside;
}
const FIELD_LABELS={ux:'X 位移 Ux',uy:'Y 位移 Uy',uz:'Z 位移 Uz',umag:'位移量 |u|',sxx:'正应力 σxx',syy:'正应力 σyy',szz:'正应力 σzz',sxy:'剪应力 τxy',syz:'剪应力 τyz',sxz:'剪应力 τxz',vm:'von Mises 应力',exx:'正应变 εxx',eyy:'正应变 εyy',ezz:'正应变 εzz',exy:'剪应变 εxy',eyz:'剪应变 εyz',exz:'剪应变 εxz',equivalentStrain:'等效应变',peeq:'等效塑性应变 PEEQ',damageInitiation:'损伤起始指标 PEEQ / 阈值'};
const displayedResult=()=>stage==='deformation-results'?deformationFrame:stage==='blast-results'?blastPanel?.frame()||null
  :stage==='fsi-results'?fsiPanel?.frame()||null:stage==='dynamics-results'?dynamicsPanel?.frame()||null
  :stage==='thermo-results'?thermoPanel?.frame()||null:stage==='study-results'?studyPanel?.frame()||null:stage==='study'||stage==='deformation'||stage==='blast'||stage==='fsi'||stage==='dynamics'||stage==='thermo'?null:result;
FIELD_LABELS.damageEvolution='损伤 D';
Object.assign(FIELD_LABELS,BLAST_FIELD_LABELS,FSI_FIELD_LABELS,DYNAMICS_FIELD_LABELS,THERMO_FIELD_LABELS);
for(const [key,{label}] of Object.entries(window.StudyRegistry.FIELDS))FIELD_LABELS[key]??=label[0];
const fieldName=key=>stage==='study-results'?window.StudyUI.fieldLabel(key):FIELD_LABELS[key];
const fieldUnit=key=>stage==='study-results'?window.StudyUI.fieldUnit(key):stage==='thermo-results'&&ThermoUI.UNITS[key]?ThermoUI.UNITS[key]:stage==='dynamics-results'&&DynamicsUI.UNITS[key]?DynamicsUI.UNITS[key]:stage==='fsi-results'&&fsiFieldUnit(key,fsiPanel?.run())?fsiFieldUnit(key,fsiPanel?.run()):/^ph[xyz]$/.test(key)?'°':key==='peeq'?'1':blastFieldUnit(key);
const SAFETY_COLORS=['#2f8f46','#f2c94c','#e76f51','#b42318','#64748b'];
const SAFETY_LABELS=['安全','抗压超限','抗拉超限','屈服超限','未完成校核'];
const neutralColor=new THREE.Color('#c5ccd1'),zeroColor=new THREE.Color('#f4f6f4');
const negativeColor=new THREE.Color('#2f6fb3'),positiveColor=new THREE.Color('#b42318');
let reverseColors=false;   // low values are the critical ones (fatigue life, safety factor)
function displayColor(v,min,max,out=new THREE.Color()){
  if(!Number.isFinite(v))return out.copy(neutralColor);
  if(reverseColors)v=min+max-v;
  if(min<0&&max>0)return out.copy(zeroColor).lerp(v<0?negativeColor:positiveColor,Math.min(1,Math.abs(v)/Math.max(-min,max)));
  const t=Math.min(1,Math.max(0,max>min?(v-min)/(max-min):0));return out.setHSL(.61*(1-t),.88,.48);
}
function drawGuideLines(segments,color,depthTest){
  if(!segments.length)return;
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(segments.flat(2),3));
  const lines=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color,depthTest,depthWrite:false}));
  lines.renderOrder=depthTest?1:2;
  group.add(lines);
}
function drawGuidePoints(positions,color,size){
  if(!positions.length)return;
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions.flat(),3));
  const points=new THREE.Points(geometry,new THREE.PointsMaterial({
    color,size,sizeAttenuation:false,depthTest:false,depthWrite:false
  }));
  points.renderOrder=2;
  group.add(points);
}
function showLoadGlyphs(view,guide,binding,faces,scale){
  host.dataset.loadGlyphs=Number(host.dataset.loadGlyphs)+drawLoadGlyphs(group,view,guide,binding,faces,scale);
}
function drawCadRestraints(view,visibleFaces,scale){
  if(view!==cad||cadRevision!==revision)return;
  const visible=new Set(group.children.map(object=>object.userData.surface).filter(id=>id!=null));
  if(pickMode()==='edge'){
    const edges=(cad.edges||[]).filter(edge=>edge.surfaces.some(id=>visible.has(id)));
    drawGuideLines(edges.flatMap(edge=>edge.segments.map(segment=>segment.map(id=>cad.nodes[id]))),0x234c62,true);
  }
  const available=guide=>guide.kind==='edge'
    ?cad.edges?.find(edge=>Number(edge.id)===guide.entity)?.surfaces.some(id=>visible.has(id))
    :visible.has(String(guide.entity));
  const saved=restraintGuides.filter(available);
  for(const [load,color] of [[false,0x185ab5],[true,0xb75e06]]){
    const guides=saved.filter(guide=>Boolean(guide.load)===load);
    drawGuideLines(guides.flatMap(guide=>guideSegments(cad,guide)),color,false);
    drawGuidePoints(guides.filter(guide=>guide.kind==='point').map(guide=>guide.at),color,8);
    if(load&&$('solid3dShowLoads').checked){
      for(const guide of guides)showLoadGlyphs(cad,guide,null,visibleFaces,scale);
    }
  }
  if(pickMode()==='volume')return;
  try{
    const draft=restraintEditor.draft();
    if(available(draft)){
      drawGuideLines(guideSegments(cad,draft),0xd17000,false);
      if(draft.kind==='point')drawGuidePoints([draft.at],0xd17000,9);
    }
  }catch{/* An incomplete coordinate entry has no outline. */}
}
function drawBoundRestraints(visibleFaces,scale){
  if(!guidesMatchMesh()||!restraintGuides.length)return;
  const bindings=boundGuides();
  const fixed=new Set(),loaded=new Set();
  const visible=new Set(visibleFaces.map(({surface})=>String(surface.id)));
  for(const guide of restraintGuides){
    const target=guide.load?loaded:fixed;
    const binding=bindings.get(guide.id);
    for(const id of binding.nodes)target.add(id);
    if(!guide.load||guide.kind==='volume')continue;
    if(['line','edge'].includes(guide.kind)&&!mesh.edges?.some(edge=>
      binding.entities?.includes(String(edge.id))&&edge.surfaces.some(id=>visible.has(String(id)))))continue;
    if(guide.kind==='point'&&!visibleFaces.some(({surface,indices})=>
      indices.some(index=>surface.triangles[index].includes(binding.nodes[0]))))continue;
    showLoadGlyphs(mesh,guide,binding,visibleFaces,scale);
  }
  drawGuidePoints([...fixed].map(id=>mesh.nodes[id]).filter(Boolean),0x185ab5,5);
  drawGuidePoints([...loaded].map(id=>mesh.nodes[id]).filter(Boolean),0xb75e06,5);
}
let frameSurfaces=null,modeSurfaces=[],moveModeProbes=null,axisLayout=null;
const resultExtentCache=new WeakMap();
let sectionPhaseStamp=0;
function dynamicsLegend(key,frame,run,angle){
  if(!run?.frames[frame?.index]?.stats[key])return;
  const range=DynamicsUI.fieldRange(run,frame.index,key,$('solid3dDynFixedColor').checked);
  const field=angle==null?null:DynamicsCycle.coefficients(frame,key,range[1]);
  const name=field?DynamicsUI.instantLabel(key):DynamicsUI.fieldLabel(run,key);
  const min=field?(field.kind===1?-range[1]:0):range[0];
  const text=name+'：'+min.toExponential(4)+' 至 '+range[1].toExponential(4)+' '+fieldUnit(key);
  if($('solid3dLegend').textContent!==text)$('solid3dLegend').textContent=text;
}
function animateMode(manual=false){
  if(stage!=='dynamics-results')return;
  const scale=$('solid3dShowDeformed').checked?dynamicsPanel.displayScale():0;
  const angle=dynamicsPanel.harmonicAngle();
  dynamicsPanel.syncPhase();
  DynamicsCycle.syncSelector($('solid3dDisplay'),dynamicsPanel.run(),dynamicsPanel.frame()?.fields,angle!=null);
  if(sectionView.mode()!=='surface'){
    if(manual||performance.now()-sectionPhaseStamp>=40){sectionView.render();sectionPhaseStamp=performance.now();}
    return;
  }
  setModeInfluences(modeSurfaces,scale,angle);
  dynamicsLegend($('solid3dDisplay').value,dynamicsPanel.frame(),dynamicsPanel.run(),angle);
  moveModeProbes?.(scale);
}
function draw(){
  modeSurfaces=[];moveModeProbes=null;
  reverseColors=stage==='study-results'&&window.StudyUI.isReversed($('solid3dDisplay').value);
  host.dataset.loadGlyphs='0';
  const sectionMode=sectionView.mode();
  const showSurface=sectionMode==='surface';
  const fsiFrame=stage==='fsi-results'?fsiPanel?.frame():null;
  showVelocityVectors.disabled=!hasVelocity(fsiFrame?.particles?.values||fsiFrame?.nodeFields)||(Boolean(fsiFrame?.particles)&&!showSurface);
  const vectorsOnSurface=showSurface&&showVelocityVectors.checked&&!showVelocityVectors.disabled;
  velocityVectors.setSamples([]);
  sectionView.render();
  $('solid3dScale').disabled=!showSurface;
  $('solid3dFsiScale').disabled=!showSurface||!fsiFrame;
  $('solid3dShowDeformed').disabled=!showSurface;
  axes.visible=$('solid3dShowAxes').checked;
  const view=displayedSolid();
  const mode=$('solid3dDisplay').value,scale=stage==='dynamics-results'&&dynamicsPanel?dynamicsPanel.displayScale():stage==='thermo-results'&&thermoPanel?thermoPanel.displayScale():stage==='study-results'&&studyPanel?studyPanel.displayScale():numeric(stage==='fsi-results'?'solid3dFsiScale':'solid3dScale');
  const displayFsiDeformed=showSurface&&Boolean(fsiFrame?.nodeFields?.[mode])&&$('solid3dShowDeformed').checked;
  const fsiRun=fsiFrame?fsiPanel.run():null;
  $('solid3dFsiFocusSolid').disabled=!Object.values(fsiRun?.settings.volumeRoles||{}).includes('solid');
  fsiStreamlines.update({mesh:view===mesh?mesh:null,run:fsiRun,frame:fsiFrame,hidden:hiddenVolumes,
    scale:showSurface?(displayFsiDeformed?scale:0):1,loadFrame:fsiPanel?.loadFrame});
  fsiVolumes.update({mesh:view===mesh?mesh:null,run:fsiRun,frame:fsiFrame,hidden:hiddenVolumes});
  const isChtFsi=Boolean(fsiRun&&(fsiRun.coupling==='fsi-thermo'||fsiRun.engine==='cht'||fsiRun.engine==='ftsi'));
  const allDomainFsi=isChtFsi&&['temperature','dtemp','heatFlux','htc','nusselt'].includes(mode);
  fsiLine.update({mesh:view===mesh?mesh:null,run:fsiRun,frame:fsiFrame,hidden:hiddenVolumes,field:mode,
    label:FIELD_LABELS[mode],unit:fieldUnit(mode),role:allDomainFsi?'all':fsiFrame&&!fsiFrame.particles&&Object.hasOwn(FSI_FIELD_LABELS,mode)?'fluid':'solid'});
  DynamicsCycle.syncSelector($('solid3dDisplay'),stage==='dynamics-results'?dynamicsPanel?.run():null,dynamicsPanel?.frame()?.fields,stage==='dynamics-results'&&dynamicsPanel?.harmonicAngle()!=null);
  const frameRun=fsiRun||(stage==='dynamics-results'?dynamicsPanel?.run():stage==='thermo-results'?thermoPanel?.run():stage==='study-results'?studyPanel?.run():null);
  let axisSize=frameRun&&view?resultExtentCache.get(view):null;
  if(!axisSize){
    const extent=new THREE.Box3(),point=new THREE.Vector3();
    for(const p of view?.nodes||[])extent.expandByPoint(point.fromArray(p));
    axisSize=Math.max(.01,extent.isEmpty()?1:extent.getSize(point).length());
    if(frameRun&&view)resultExtentCache.set(view,axisSize);
  }
  const plane=stage==='home'?$('solid3dBasePlane').value:'XY';
  if(axisLayout?.size!==axisSize||axisLayout.plane!==plane){
    for(const helper of [...axes.children]){axes.remove(helper);helper.geometry.dispose();helper.material.dispose();}
    axes.add(new THREE.AxesHelper(axisSize*.45));
    const grid=new THREE.GridHelper(axisSize*1.5,10,0x93adb9,0xcadce3);
    if(plane==='XY')grid.rotation.x=Math.PI/2;
    if(plane==='YZ')grid.rotation.z=Math.PI/2;
    axes.add(grid);axisLayout={size:axisSize,plane};
  }
  if(!view){clearGroup();frameSurfaces=null;$('solid3dMetrics').textContent='节点 0 · 四面体 0';return;}
  const analysisView=view===mesh;
  const plotted=displayedResult();
  const displacementVector=plotted?.displacementVector;
  const values=analysisView&&showSurface?plotted?.nodeFields?.[mode]||null:null,safety=analysisView&&showSurface&&mode==='safety'&&!!plotted?.surfaceSafety;
  let min=0,max=0;
  if(values?.length){min=Infinity;max=-Infinity;for(const value of values){if(!Number.isFinite(value))continue;if(value<min)min=value;if(value>max)max=value;}if(!Number.isFinite(min))min=max=0;}
  if(stage==='dynamics-results'&&values)[min,max]=DynamicsUI.fieldRange(frameRun,plotted.index,mode,$('solid3dDynFixedColor').checked);
  if(stage==='thermo-results'&&values)[min,max]=ThermoUI.fieldRange(frameRun,plotted.index,mode,$('solid3dThermoFixedColor').checked);
  if(stage==='study-results'&&values)[min,max]=window.StudyUI.fieldRange(frameRun,plotted.index,mode,studyPanel.fixed());
  if(values&&(mode==='damageEvolution'||(BLAST_UNIT_FIELDS.has(mode)&&stage==='blast-results'))){min=0;max=1;}
  // SPH fluid–structure results: particles share the color scale with the structure.
  const particleData=stage==='fsi-results'&&analysisView&&showSurface?fsiPanel?.particles():null;
  const particleValues=particleData?.values?.[mode]||null;
  if(particleValues){
    let lo=values?.length?min:Infinity,hi=values?.length?max:-Infinity;
    if(values?.length&&min===0&&max===0&&!values.some(Number.isFinite)){lo=Infinity;hi=-Infinity;}
    for(const value of particleValues){if(!Number.isFinite(value))continue;if(value<lo)lo=value;if(value>hi)hi=value;}
    if(Number.isFinite(lo)){min=lo;max=hi;}
  }
  const hiddenNow=stage==='fsi-results'&&fsiPanel?.sphHiddenVolumes()?new Set([...hiddenVolumes,...fsiPanel.sphHiddenVolumes()]):hiddenVolumes;
  const oscillating=stage==='dynamics-results'&&['modal','harmonic'].includes(frameRun?.analysis);
  const cacheable=!!(frameRun&&analysisView&&showSurface&&(values||particleValues)&&!oscillating);
  const signature=cacheable?JSON.stringify([mode,[...hiddenNow],$('solid3dShowGeometry').checked,
    fsiStreamlines.transparent(),fsiVolumes.transparent(),Boolean(particleData),fsiVolumes.hasWaterSurface(),plotted?.deletion?.count||0]):null;
  const reuse=cacheable&&frameSurfaces?.run===frameRun&&frameSurfaces.mesh===view&&frameSurfaces.signature===signature;
  const frameChanged=!reuse||frameSurfaces.frame!==plotted;
  const surfaceScale=$('solid3dShowDeformed').checked?scale:0;
  const updateSurface=frameChanged||frameSurfaces.scale!==surfaceScale||frameSurfaces.min!==min||frameSurfaces.max!==max;
  clearGroup(reuse);
  if(!reuse)frameSurfaces=cacheable?{run:frameRun,mesh:view,signature,faces:new Map(),particles:null}:null;
  if(frameSurfaces){frameSurfaces.frame=plotted;frameSurfaces.scale=surfaceScale;frameSurfaces.min=min;frameSurfaces.max=max;}
  const palette=['#6b9fb5','#b68c69','#8da676','#aa83a8','#6c9c91'];
  const showShell=sectionMode==='context'&&$('solid3dShowGeometry').checked;
  const visibleFaces=[];
  const velocitySamples=[];
  const volumeRoles=fsiRun?.settings.volumeRoles;
  const flowField=!allDomainFsi&&Object.hasOwn(FSI_FIELD_LABELS,mode),stressField=mode==='vm'||/^s[xyz][xyz]$/.test(mode)||(isChtFsi&&['qmag','qx','qy','qz','eth','peeq'].includes(mode));
  const flowNodes=displayFsiDeformed&&!fsiFrame.particles?fsiFlowMesh(mesh,fsiRun,fsiFrame).nodes:null;
  const surfaces=(showSurface||showShell)?liveTetSurfaces(view,plotted?.deletion,hiddenNow):[];
  for(const surface of surfaces){
    const saved=reuse&&frameSurfaces.faces.get(surface);
    if(saved){
      if(updateSurface)updateFrameSurface(saved,{nodes:view.nodes,values,min,max,scale:surfaceScale,
        displacement:displacementVector,flowNodes,flowField,stressField,particles:particleData,colorAt:displayColor});
      if(vectorsOnSurface&&!particleData)saved.indices.forEach((index,i)=>{
        if(!saved.roles[i]||saved.roles[i]==='fluid')addTriangleVelocity(velocitySamples,saved.object.geometry.attributes.position.array,i*9,fsiFrame.nodeFields,surface.triangles[index]);
      });
      visibleFaces.push(saved);group.add(saved.object);continue;
    }
    const positions=[],colors=[],visibleTriangles=[],faceRoles=[];
    const factor=(values||safety)&&$('solid3dShowDeformed').checked&&!oscillating?scale:0;
    const safetyCodes=safety?result.surfaceSafety.find(s=>s.id===surface.id)?.codes:[];
    surface.triangles.forEach((tri,i)=>{
      const volumeId=String(surface.triangleVolumes?.[i]||surface.volumeId||'0'),neighbor=surface.triangleNeighborVolumes?.[i]??surface.neighborVolumeId;
      if(neighbor!=null?hiddenNow.has(volumeId)===hiddenNow.has(String(neighbor)):hiddenNow.has(volumeId))return;
      const role=volumeRoles?.[hiddenNow.has(volumeId)?neighbor:volumeId];
      visibleTriangles.push(i);faceRoles.push(role);
      const active=!role||((!flowField||fsiFrame.particles||role==='fluid')&&(!stressField||role==='solid'));
      for(const id of tri){
        const p=view.nodes[id];
        if(flowNodes&&role==='fluid')positions.push(...p.map((v,k)=>v+(flowNodes[id][k]-v)*factor));
        else{
          const u=analysisView?plotted?.displacements?.[id]||displacementVector?.subarray(id*3,id*3+3)||[0,0,0]:[0,0,0];
          positions.push(...p.map((v,k)=>v+u[k]*factor));
        }
        if(values||safety){
          const c=safety?new THREE.Color(SAFETY_COLORS[safetyCodes?.[i]??4]):displayColor(active?values[id]:NaN,min,max);
          colors.push(c.r,c.g,c.b);
        }
      }
    });
    if(!visibleTriangles.length)continue;
    if(vectorsOnSurface&&!particleData)visibleTriangles.forEach((index,i)=>{
      const role=faceRoles[i];
      if(!role||role==='fluid')addTriangleVelocity(velocitySamples,positions,i*9,fsiFrame.nodeFields,surface.triangles[index]);
    });
    visibleFaces.push({surface,indices:visibleTriangles});
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));if(values||safety)geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
    const first=visibleTriangles[0];
    const owner=surface.triangleVolumes?.[first]||surface.volumeId;
    const visibleOwner=hiddenNow.has(owner)?surface.triangleNeighborVolumes?.[first]??surface.neighborVolumeId:owner;
    const materialIndex=Math.max(0,view.volumes.findIndex(v=>v.id===visibleOwner));
    const assigned=materials.find(m=>m.id===volumeMaterials[visibleOwner]);
    const highlighted=stage==='home'?visibleOwner===selectedVolume:!stage.startsWith('study')&&surface.id===selected;
    const blastTint=stage==='blast'&&analysisView?blastPanel?.faceColor(surface.id)??blastPanel?.volumeTint(visibleOwner)??null
      :stage==='fsi'&&analysisView?fsiPanel?.faceColor(surface.id)??fsiPanel?.volumeTint(visibleOwner)??null
      :stage==='dynamics'&&analysisView?dynamicsPanel?.volumeTint(visibleOwner)??null
      :stage==='thermo'&&analysisView?thermoPanel?.faceColor(surface.id)??null
      :stage==='study'&&analysisView?studyPanel?.faceColor(surface.id)??null:null;
    const mat=showSurface
      ?new THREE.MeshStandardMaterial({color:(values||safety)?0xffffff:highlighted?0xffbd5a:blastTint??(assigned?.color||palette[materialIndex%palette.length]),vertexColors:!!(values||safety),side:THREE.DoubleSide,flatShading:!(values||safety),roughness:.75,transparent:!$('solid3dShowGeometry').checked,opacity:$('solid3dShowGeometry').checked?1:.08,depthWrite:$('solid3dShowGeometry').checked})
      :new THREE.MeshBasicMaterial({color:0x7894a3,side:THREE.DoubleSide,transparent:true,opacity:.13,depthWrite:false});
    let surfaceMaterial=mat;
    if(showSurface&&(fsiStreamlines.transparent()||fsiVolumes.transparent())&&$('solid3dShowGeometry').checked&&faceRoles.includes('fluid')){
      const glass=mat.clone();glass.transparent=true;glass.opacity=.13;glass.depthWrite=false;
      if(faceRoles.every(role=>role==='fluid')){mat.dispose();surfaceMaterial=glass;}
      else{
        surfaceMaterial=[mat,glass];
        let start=0;
        for(let i=1;i<=faceRoles.length;i++)if(i===faceRoles.length||(faceRoles[i]==='fluid')!==(faceRoles[start]==='fluid')){
          geo.addGroup(start*3,(i-start)*3,faceRoles[start]==='fluid'?1:0);
          start=i;
        }
      }
    }
    const obj=new THREE.Mesh(geo,surfaceMaterial);obj.userData.surface=surface.id;obj.userData.volume=visibleOwner;obj.userData.triangleIndices=visibleTriangles;group.add(obj);
    if(plotted?.deletion)obj.userData.pickSurface=surface;
    if(oscillating&&values){
      prepareModeSurface(obj,surface.triangles,visibleTriangles,plotted,frameRun.analysis==='harmonic',Math.max(0,Number($('solid3dDynScale').value)||0));
      if(frameRun.analysis==='harmonic')prepareCycleColors(obj,surface.triangles,visibleTriangles,DynamicsCycle.coefficients(plotted,mode,max));
      modeSurfaces.push(obj);
    }else if(cacheable&&values){
      // These non-indexed triangles have one face normal per triangle.
      if(Array.isArray(surfaceMaterial))surfaceMaterial.forEach(material=>{material.flatShading=true;});
      else surfaceMaterial.flatShading=true;
      obj.userData.frameDrawable=true;
      geo.attributes.position.setUsage(THREE.DynamicDrawUsage);
      geo.attributes.color.setUsage(THREE.DynamicDrawUsage);
      frameSurfaces.faces.set(surface,{object:obj,surface,indices:visibleTriangles,roles:faceRoles});
    }
    if(analysisView&&$('solid3dShowMesh').checked&&mode==='mesh'){const edges=new THREE.LineSegments(new THREE.WireframeGeometry(geo),new THREE.LineBasicMaterial({color:0x304f5d,transparent:true,opacity:.35}));group.add(edges);}
  }
  if(stage==='calculation'&&showSurface)drawMeshRefinementZones();
  if(analysisView&&(stage==='dynamics'||stage==='dynamics-results'))dynamicsPanel?.decorate(group,axisSize,{setup:stage==='dynamics'});
  if(particleData?.count&&!fsiVolumes.hasWaterSurface()){
    let cloud=frameSurfaces?.particles;
    if(!cloud){
      const geo=new THREE.BufferGeometry(),size=fsiPanel.run()?.meta?.spacing||axisSize*.01;
      geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(particleData.count*3),3).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('color',new THREE.BufferAttribute(new Float32Array(particleData.count*3),3).setUsage(THREE.DynamicDrawUsage));
      cloud=new THREE.Points(geo,new THREE.PointsMaterial({size:size*1.1,sizeAttenuation:true,vertexColors:true}));
      if(frameSurfaces){frameSurfaces.particles=cloud;cloud.userData.frameDrawable=true;}
    }
    if(frameChanged){
      const {position,color}=cloud.geometry.attributes,tint=new THREE.Color('#4f9fc9');
      position.array.set(particleData.positions);position.needsUpdate=true;
      for(let i=0;i<particleData.count;i++){
        if(particleValues)displayColor(particleValues[i],min,max,tint);
        color.setXYZ(i,tint.r,tint.g,tint.b);
      }
      color.needsUpdate=true;cloud.geometry.computeBoundingSphere();
    }
    group.add(cloud);
  }
  if(vectorsOnSurface){
    const fluidVolumes=Object.keys(volumeRoles||{}).filter(id=>volumeRoles[id]==='fluid');
    const samples=particleData&&(!fluidVolumes.length||fluidVolumes.some(id=>!hiddenVolumes.has(id)))
      ?particleVelocitySamples(particleData):velocitySamples;
    velocityVectors.setSamples(samples,fsiFrame.maxVelocity);
  }
  if(!analysisView){
    if(cadSelection())drawCadRestraints(view,visibleFaces,axisSize);
    $('solid3dMetrics').textContent='CAD 几何 · '+view.volumes.length+' 体域 · '+view.surfaces.length+' 面';
    return;
  }
  const pointSize=Math.max(axisSize*.012,.004);
  if(showSurface&&$('solid3dShowLoads').checked)drawBoundRestraints(visibleFaces,axisSize);
  if(showSurface&&$('solid3dShowLoads').checked)for(const bc of conditions){
    if(isLinearSurfaceLoad(bc.type))showLoadGlyphs(mesh,{kind:'face',load:bc},
      {entities:[String(bc.surface)]},visibleFaces,axisSize);
  }
  if(showSurface&&$('solid3dShowNodes').checked){
    const positions=new Float32Array(mesh.nodes.length*3),geo=new THREE.BufferGeometry();
    for(let i=0;i<mesh.nodes.length;i++)positions.set(mesh.nodes[i],3*i);
    geo.setAttribute('position',new THREE.BufferAttribute(positions,3));
    group.add(new THREE.Points(geo,new THREE.PointsMaterial({color:0x225c6b,size:pointSize})));
  }
  if(showSurface&&$('solid3dShowLoads').checked)for(const bc of conditions){if(isLinearSurfaceLoad(bc.type))continue;const surface=mesh.surfaces.find(s=>String(s.id)===String(bc.surface));const nodes=bc.node!=null?[Number(bc.node)]:surface?[...new Set(surface.triangles.flat())]:bc.type==='bodyForce'||bc.type==='gravity'?[...new Set(mesh.tets.filter((_,i)=>!bc.volume||String(mesh.tetVolumes[i])===String(bc.volume)).flat())]:[];if(!nodes.length)continue;const center=new THREE.Vector3();nodes.forEach(id=>center.add(new THREE.Vector3(...mesh.nodes[id])));center.divideScalar(nodes.length);if(bc.type==='fixed'||bc.type==='fixedNode'){const marker=new THREE.Mesh(new THREE.SphereGeometry(pointSize*1.5,8,8),new THREE.MeshBasicMaterial({color:0x2454b8}));marker.position.copy(center);group.add(marker);continue;}const vector=new THREE.Vector3(Number(bc.fx)||0,Number(bc.fy)||0,Number(bc.fz)||0);if(bc.type==='pressure'){const tri=surface?.triangles[0];if(tri){const a=mesh.nodes[tri[0]],b=mesh.nodes[tri[1]],c=mesh.nodes[tri[2]];vector.copy(new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).cross(new THREE.Vector3(...c).sub(new THREE.Vector3(...a))));}}if(vector.lengthSq()>0){vector.normalize();for(const id of nodes.filter((_,i)=>i%Math.max(1,Math.ceil(nodes.length/8))===0)){const arrow=new THREE.ArrowHelper(vector,new THREE.Vector3(...mesh.nodes[id]),axisSize*.12,0xd27813,axisSize*.035,axisSize*.015);group.add(arrow);}}}
  moveModeProbes=solidProbes?.addMarkers(group,{scale:(values||safety)&&showSurface&&$('solid3dShowDeformed').checked?scale:0,
    nodeDisplacement:oscillating&&values?dynamicsPanel.nodeDisplacement:null});
  if(modeSurfaces.length)animateMode();
  solidProbes?.sync();
  $('solid3dMetrics').textContent=`节点 ${mesh.nodes.length} · 四面体 ${mesh.tets.length}`+(plotted&&stage!=='study-results'?` · 最大位移 ${plotted.maxDisplacement.toExponential(4)} m · 最大 von Mises ${plotted.maxVonMises.toExponential(4)} Pa`:'')+(plotted===result&&result?` · 迭代 ${result.iterations}`:'');
  $('solid3dResultSummary').textContent=result?`最大位移 ${result.maxDisplacement.toExponential(4)} m；最大 von Mises 应力 ${result.maxVonMises.toExponential(4)} Pa；求解迭代 ${result.iterations} 次。`:'尚无三维计算结果，请到“计算”页求解。';
  const timing=result?.timing;
  const seconds=ms=>(ms/1000).toFixed(2);
  $('solid3dPerformance').textContent=timing
    ?`${result.backend} · 组装 ${seconds(timing.assemblyMs)} s · 迭代 ${seconds(timing.iterationMs)} s · 后处理 ${seconds(timing.postprocessMs)} s`
    :'';
  $('solid3dPerformance').title=result?.fallback||'';
  if(!showSurface)return;
  const legend=$('solid3dLegend');legend.replaceChildren();
  if(safety){result.safetyCounts.forEach((count,i)=>{const line=document.createElement('div'),swatch=document.createElement('span');swatch.className='solid3d-swatch';swatch.style.background=SAFETY_COLORS[i];line.append(swatch,`${SAFETY_LABELS[i]}：${count} 个单元`);legend.append(line);});}
  else if(stage==='dynamics-results'&&values)dynamicsLegend(mode,plotted,frameRun,dynamicsPanel.harmonicAngle());
  else if(stage==='study-results'&&values&&!window.StudyUI.hasData(frameRun,plotted.index,mode))legend.textContent=window.StudyUI.missingText();
  else if(values||particleValues){legend.textContent=`${fieldName(mode)}：${min.toExponential(4)} 至 ${max.toExponential(4)} ${fieldUnit(mode)}`;}
}
function drawMeshRefinementZones(){
  const globalSize=Number($('solid3dMeshSize').value);
  const addOutline=({shape,center,radius,lengths},offset,opacity)=>{
    const half=lengths?lengths.map(length=>length/2+offset):[radius+offset,radius+offset,radius+offset];
    const solid=shape==='box'?new THREE.BoxGeometry(...half.map(value=>2*value)):new THREE.SphereGeometry(1,24,12);
    const geometry=new THREE.EdgesGeometry(solid,shape==='box'?1:8);
    solid.dispose();
    const material=new THREE.LineBasicMaterial({color:0x007c89,depthTest:false,transparent:true,opacity});
    const outline=new THREE.LineSegments(geometry,material);
    outline.position.fromArray(center);
    if(shape!=='box')outline.scale.fromArray(half);
    outline.renderOrder=4;
    group.add(outline);
  };
  for(const zone of meshRefinements){
    addOutline(zone,0,.72);
    // Faint outer shell: where the transition reaches the global mesh size.
    if(globalSize>zone.size){
      const transition=meshRefinementTransitionLength(zone,globalSize);
      if(Number.isFinite(transition)&&transition>0)addOutline(zone,transition,.25);
    }
  }
}
async function refreshMaterials(){
  let list;
  try{const response=await fetch('/api/materials',{cache:'no-store'});if(!response.ok)throw Error();list=(await response.json()).materials;}
  catch{list=window.PROJECT_MATERIAL_LIBRARY?.materials||[];}
  const byId=new Map((Array.isArray(list)?list:[]).map(material=>[material.id,material]));
  for(const material of embeddedMaterials)byId.set(material.id,material);
  materials=[...byId.values()];
  const picker=$('solid3dMaterial'),previous=desiredMaterialId||picker.value;picker.replaceChildren();
  for(const material of materials.filter(usableMaterial)){const option=document.createElement('option');option.value=material.id;option.textContent=material.name;picker.append(option);}
  if(materials.some(m=>m.id===previous))picker.value=previous;
  desiredMaterialId=picker.value;
  showMaterial();
  updateShapes();renderVolumes();
  if(stage==='deformation')renderSolidDeformationMaterials();
}
function showMaterial(){const material=materials.find(m=>m.id===$('solid3dMaterial').value);$('solid3dMaterialInfo').textContent=material?`E = ${material.elasticModulus} GPa，ν = ${material.poissonRatio}；与二维材料库共用。`:'材料库中没有可用的线弹性材料。';}
function refreshVolumeTargets(){
  const target=$('solid3dVolumeTarget'),previous=target.value;
  const volumes=$('solid3dConstraintSource').value==='cad'?cad?.volumes:mesh?.volumes;
  const all=new Option('全部体域','');
  target.replaceChildren(all,...(volumes||[]).map(volume=>new Option('体域 '+volume.id,volume.id)));
  target.value=[...target.options].some(option=>option.value===previous)?previous:'';
}
function renderVolumes(){
  const root=$('solid3dVolumes');root.replaceChildren();
  for(const volume of mesh?.volumes||[]){
    if(!volumeMaterials[volume.id]){const shape=[...shapes].reverse().find(s=>s.operation!=='cut'&&s.materialId&&insideShape(s,volume.centroid));volumeMaterials[volume.id]=shape?.materialId||desiredMaterialId;}
    const card=document.createElement('div');card.className='solid3d-volume-card';const title=document.createElement('strong');title.textContent=`体域 ${volume.id} · ${volume.elements} 单元`;card.append(title);
    const p=document.createElement('p');p.textContent=`中心 (${volume.centroid.map(v=>v.toFixed(3)).join(', ')}) m`;card.append(p);
    const label=document.createElement('label');label.textContent='材料';const select=document.createElement('select');
    for(const material of materials.filter(usableMaterial)){const option=document.createElement('option');option.value=material.id;option.textContent=material.name;select.append(option);}select.value=volumeMaterials[volume.id];
    select.addEventListener('change',()=>{volumeMaterials[volume.id]=select.value;result=null;draw();renderTree();});label.append(select);card.append(label);root.append(card);
  }
  refreshVolumeTargets();renderTree();updateInspector();
}
function renderTree(){const root=$('solid3dTree');root.replaceChildren();
  const view=displayedSolid();
  if(!view){root.textContent='暂无 CAD 体域';return;}
  for(const volume of view.volumes||[]){const row=document.createElement('div');row.className='solid3d-tree-row';const check=document.createElement('input');check.type='checkbox';check.checked=!hiddenVolumes.has(volume.id);check.title='显示/隐藏体域';check.addEventListener('change',()=>{check.checked?hiddenVolumes.delete(volume.id):hiddenVolumes.add(volume.id);draw();});
    const name=document.createElement(stage==='home'?'button':'span');
    name.textContent=`体域 ${volume.id} · ${materials.find(m=>m.id===volumeMaterials[volume.id])?.name||'未指定'}`;
    if(stage==='home'){
      name.type='button';name.className='solid3d-tree-name';
      name.setAttribute('aria-pressed',String(volume.id===selectedVolume));
      name.addEventListener('click',()=>{selectedVolume=volume.id;renderTree();draw();});
    }
    const isolate=document.createElement('button');isolate.type='button';isolate.textContent='独显';isolate.addEventListener('click',()=>{hiddenVolumes=new Set(view.volumes.filter(v=>v.id!==volume.id).map(v=>v.id));selectedVolume=volume.id;renderTree();draw();});row.append(check,name,isolate);root.append(row);
  }
}
function setConstraintSource(source){
  $('solid3dConstraintSource').value=source;
  const picker=$('solid3dPickMode');
  if(source==='cad'&&picker.value==='node'||source==='mesh'&&!['face','node'].includes(picker.value))picker.value='face';
  selected=selectedNode=selectedVolume=null;
  restraintEditor.reset();
}
function updateConstraintControls(){
  const useCad=$('solid3dConstraintSource').value==='cad';
  $('solid3dConstraintSource').options[1].disabled=!mesh;
  for(const option of $('solid3dPickMode').options){
    option.hidden=option.disabled=useCad?option.value==='node':!['face','node'].includes(option.value);
  }
  $('solid3dLoadInputs').hidden=!useCad&&!mesh;
  $('solid3dClearFace').hidden=useCad&&['point','line','patch'].includes(pickMode());
  $('solid3dFixAxes').hidden=$('solid3dFixed').hidden=useCad&&pickMode()==='volume';
  refreshVolumeTargets();
  updateLoadInputs();
  restraintEditor.refresh(cadSelection());
}
function updateInspector(){
  const count=mesh?.nodes.length||0,element=mesh?.tets.length||0,volume=displayedSolid()?.volumes?.length||0;
  const meshSupports=conditions.filter(c=>c.type==='fixed'||c.type==='fixedNode').length;
  const cadLoads=restraintGuides.filter(guide=>guide.load).length;
  $('solid3dInspectorCounts').textContent=count+' 节点 · '+element+' 四面体 · '+volume+' 体域 · '+
    (meshSupports+restraintGuides.length-cadLoads)+' 约束 · '+(conditions.length-meshSupports+cadLoads)+' 载荷';
}
function showFaceInfo(){
  const view=displayedSolid();
  const surface=view?.surfaces.find(s=>s.id===selected);
  const info=$('solid3dFaceInfo');
  if(!surface){info.textContent='选择面后显示面心、面积与法向。';return;}
  const center=new THREE.Vector3(),normal=new THREE.Vector3();
  let area=0;
  for(const tri of surface.triangles){
    const [a,b,c]=tri.map(id=>new THREE.Vector3(...view.nodes[id]));
    const cross=b.clone().sub(a).cross(c.clone().sub(a)),triangleArea=cross.length()/2;
    center.add(a.add(b).add(c).multiplyScalar(triangleArea/3));
    normal.add(cross);
    area+=triangleArea;
  }
  center.divideScalar(area||1);
  const volume=view.volumes.find(v=>v.id===selectedVolume);
  if(volume?.centroid&&normal.dot(center.clone().sub(new THREE.Vector3(...volume.centroid)))<0)normal.negate();
  normal.normalize();
  const components=normal.toArray().map(Math.abs),axis=components.indexOf(Math.max(...components));
  const sign=normal.getComponent(axis)>=0?'+':'−';
  info.textContent='面心 ('+center.toArray().map(v=>v.toFixed(3)).join(', ')+') m · 面积 '+area.toExponential(3)+
    ' m² · 法向约 '+sign+'XYZ'[axis];
}
const directionLabel=axes=>axes.map((enabled,i)=>enabled?'XYZ'[i]:'').join('');
function describeLoad(load){
  if(load.gradient)return [load.start,'('+load.origin.join(', ')+') m',
    load.gradient.map((gradient,i)=>'∂/∂'+'XYZ'[i]+' '+gradient).join(' · ')+' Pa/m'].join(' · ');
  return [load.start,load.end].filter(value=>value!==undefined).join(' → ');
}
function conditionRow(label,remove){
  const row=document.createElement('div'), text=document.createElement('span'),button=document.createElement('button');
  row.className='solid3d-condition-row';
  text.textContent=label;
  button.textContent='删除';
  button.type='button';
  button.addEventListener('click',remove);
  row.append(text,button);
  return row;
}
function replaceGuides(guides){
  restraintGuides=guides;
  result=null;
  showConditions();
}
function replaceConditions(next){
  conditions=next;
  result=null;
  showConditions();
}
function showConditions(){
  syncSolidMeshRefinements();
  updateConstraintControls();
  $('solid3dSelectedFace').textContent=selected??'—';
  $('solid3dSelectedNode').textContent=selectedNode??'—';
  $('solid3dSelectedVolume').textContent=selectedVolume??'—';
  showFaceInfo();
  const root=$('solid3dConditions');
  root.replaceChildren();
  const groups=guidesMatchMesh()?boundGuides():new Map();
  for(const guide of restraintGuides){
    const binding=groups.get(guide.id);
    const target=guide.kind==='volume'&&guide.entity===0?'全部体域':guideLabels[guide.kind]+' '+guide.entity;
    const label=[target,guide.load?LOAD_LABELS[guide.load.type]:directionLabel(guide.axes),
      !binding?'待划分网格':guide.kind==='volume'?'已绑定体域':binding.nodes.length+' 个已绑定节点'].join(' · ');
    const row=conditionRow(label,()=>replaceGuides(restraintGuides.filter(g=>g!==guide)));
    if(guide.kind==='point')row.title=(mesh?.nodes[binding?.nodes[0]]||guide.at).join(', ')+' m';
    if(guide.kind==='line')row.title=guide.start.join(', ')+' → '+guide.end.join(', ')+' m';
    if(guide.kind==='patch')row.title=guide.min.join(', ')+' → '+guide.max.join(', ')+' m';
    if(guide.load){
      const value=describeLoad(guide.load);
      row.title=[row.title,value].filter(Boolean).join(' · ');
    }
    root.append(row);
  }
  for(const bc of conditions){
    const target=bc.node!=null?'节点 '+bc.node:bc.surface!=null?'面 '+bc.surface:bc.volume?'体域 '+bc.volume:'全体';
    const name=bc.type==='fixed'||bc.type==='fixedNode'?'位移约束':LOAD_LABELS[bc.type]||bc.type;
    const data=bc.axes?directionLabel(bc.axes):isLinearSurfaceLoad(bc.type)
      ?describeLoad(bc):bc.pressure??[bc.fx,bc.fy,bc.fz].join(', ');
    root.append(conditionRow(target+' · '+name+' '+data,()=>replaceConditions(conditions.filter(c=>c!==bc))));
  }
  if(!conditions.length&&!restraintGuides.length)root.textContent='尚未设置边界条件';
  updateInspector();
  draw();
}
function putCondition(type){
  const mode=pickMode();
  if(cadSelection()){
    if(!cad||cadRevision!==revision)throw Error('请等待 CAD 几何重建。');
    const draft=mode==='volume'?{kind:mode,entity:Number($('solid3dVolumeTarget').value)}:restraintEditor.draft();
    if(type==='clear'){
      replaceGuides(restraintGuides.filter(g=>g.kind!==draft.kind||g.entity!==draft.entity));
      return;
    }
    const guide={...draft,id:crypto.randomUUID()};
    if(type==='load'){
      guide.load=readLoad();
      if(guide.kind==='edge'&&isLinearLoad(guide.load.type)){
        const edge=cad.edges.find(item=>Number(item.id)===guide.entity);
        if(!openEdgePath(edge.segments,cad.nodes))throw Error('线性边载荷需要一条有两个端点的 CAD 边。');
      }
    }
    else guide.axes=selectedAxes();
    const next=[...restraintGuides,guide];
    validateRestraintGuides(next);
    replaceGuides(next);
    status('几何边界条件已添加。生成网格后会完成绑定。');
    return;
  }
  if(!mesh)throw Error('请先生成网格。');
  if(type==='clear'){
    replaceConditions(conditions.filter(c=>mode==='node'?c.node!==selectedNode:c.surface!==selected));
    return;
  }
  if(type==='fixed'){
    if(mode==='node'&&selectedNode==null||mode==='face'&&!selected)throw Error('请先在模型上选择面或节点。');
    const axes=selectedAxes();
    const condition=mode==='node'?{type:'fixedNode',node:selectedNode,axes}:{type:'fixed',surface:selected,axes};
    replaceConditions([...conditions,condition]);
    return;
  }
  const load=readLoad(),loadType=load.type,bc={type:loadType};
  if(loadType==='pointForce'){
    if(selectedNode==null)throw Error('请先切换节点拾取并选中网格节点。');
    bc.node=selectedNode;
  }else if(loadType==='bodyForce'||loadType==='gravity'){
    bc.volume=$('solid3dVolumeTarget').value||null;
  }else{
    if(!selected)throw Error('请先在模型上选择 CAD 面。');
    bc.surface=selected;
  }
  if(isLinearSurfaceLoad(loadType))Object.assign(bc,load);
  else if(loadType==='pressure')bc.pressure=load.start;
  else [bc.fx,bc.fy,bc.fz]=load.start;
  replaceConditions([...conditions,bc]);
}
function selectedAxes(){
  const axes=['X','Y','Z'].map(axis=>$('solid3dFix'+axis).checked);
  if(!axes.some(Boolean))throw Error('至少选中一个位移方向。');
  return axes;
}

const LOAD_LABELS={force:'面总力',traction:'面力密度',pressure:'法向压力',bodyForce:'体力密度',
  gravity:'重力',pointForce:'节点力',lineTraction:'均匀线载荷',linearLineTraction:'线线性分布载荷',
  linearTraction:'面线性分布力',linearPressure:'面线性法向压力'};
function readLoad(){
  const type=$('solid3dLoadType').value;
  const value=id=>{
    const number=$(id).valueAsNumber;
    if(!Number.isFinite(number))throw Error('载荷值必须为有限数值。');
    return number;
  };
  const intensity=suffix=>isPressureLoad(type)?value('solid3dPressure'+suffix)
    :['x','y','z'].map(axis=>value('solid3dF'+axis+suffix));
  const load={type,start:intensity('')};
  const affine=isLinearSurfaceLoad(type)&&$('solid3dLoadProfileMode').value==='gradient';
  if(isLinearLoad(type)&&!affine)load.end=intensity('End');
  if(isLinearSurfaceLoad(type)){
    if(affine){
      const axes=['X','Y','Z'];
      load.origin=axes.map(axis=>value('solid3dLoadOrigin'+axis));
      load.gradient=axes.map(axis=>isPressureLoad(type)?value('solid3dGradient'+axis+'P')
        :axes.map(component=>value('solid3dGradient'+axis+component)));
    }else{
      load.axis='XYZ'.indexOf($('solid3dLoadAxis').value);
      load.from=value('solid3dLoadFrom');
      load.to=value('solid3dLoadTo');
    }
  }
  if(type==='linearLineTraction'&&pickMode()==='edge')load.reverse=$('solid3dEdgeReverse').checked;
  const kind=cadSelection()?pickMode():type==='pointForce'?'point'
    :geometryLoadTypes.volume.includes(type)?'volume':'face';
  validateGeometryLoad(kind,load);
  return load;
}
function updateLoadInputs(){
  const picker=$('solid3dLoadType');
  const allowed=$('solid3dConstraintSource').value==='cad'?geometryLoadTypes[pickMode()]
    :[...geometryLoadTypes.face,...geometryLoadTypes.volume,'pointForce'];
  if(!allowed)return;
  for(const option of picker.options)option.hidden=option.disabled=!allowed.includes(option.value);
  if(!allowed.includes(picker.value))picker.value=allowed[0];
  const type=picker.value,pressure=isPressureLoad(type),linear=isLinearLoad(type);
  const affine=isLinearSurfaceLoad(type)&&$('solid3dLoadProfileMode').value==='gradient';
  $('solid3dVolumeTargetRow').hidden=!geometryLoadTypes.volume.includes(type);
  $('solid3dLoadProfile').hidden=!isLinearSurfaceLoad(type);
  $('solid3dSingleAxisProfile').hidden=affine;
  $('solid3dGradientProfile').hidden=!affine;
  $('solid3dLoadStartLabel').hidden=!linear;
  $('solid3dLoadStartLabel').textContent=affine?'参考点强度':'起点强度';
  $('solid3dLoadEnd').hidden=!linear||affine;
  $('solid3dEdgeReverseRow').hidden=type!=='linearLineTraction'||pickMode()!=='edge';
  for(const field of document.querySelectorAll('[data-gradient-kind]')){
    field.hidden=field.dataset.gradientKind!==(pressure?'pressure':'vector');
  }
  $('solid3dPressureRow').hidden=$('solid3dPressureEndRow').hidden=!pressure;
  const unit=type==='traction'||isLinearSurfaceLoad(type)?'Pa'
    :geometryLoadTypes.line.includes(type)?'N/m':type==='bodyForce'?'N/m³':type==='gravity'?'m/s²':'N';
  for(const axis of ['x','y','z'])for(const suffix of ['','End']){
    $('solid3dF'+axis+suffix).parentElement.hidden=pressure;
    $('solid3dF'+axis+suffix+'Label').textContent=axis.toUpperCase()+' ('+unit+')';
  }
  $('solid3dForce').textContent='施加'+(type==='bodyForce'?'体力':LOAD_LABELS[type]);
}
function activateCadLoad(kind,type){
  if(!cadSelection())setConstraintSource('cad');
  $('solid3dPickMode').value=kind;
  $('solid3dLoadType').value=type;
  restraintEditor.stopPicking();
  if(cadRevision!==revision)schedulePreview();
  renderTree();showConditions();
  status(kind==='patch'?'请选择 CAD 面并指定局部范围。':'请选择 CAD 面并指定线段端点。');
}
async function post(route,payload,signal){
  const headers={'Content-Type':'application/json'};
  if(route==='solve')headers.Accept='application/octet-stream';
  const response=await fetch('/api/solid3d/'+route,{
    method:'POST',headers,body:JSON.stringify(payload),signal
  });
  // A service started before the 3D API was updated can still serve newer UI files.
  if(response.status===404){
    throw Error('当前服务缺少三维接口。请先保存三维模型，再关闭软件窗口并重新启动。');
  }
  if(response.ok&&response.headers.get('Content-Type')==='application/octet-stream'){
    return decodeSolidResult(await response.arrayBuffer());
  }
  const data=await response.json().catch(()=>null);
  if(!data)throw Error(`三维服务返回了无效响应（HTTP ${response.status}）。`);
  if(!response.ok||!data.ok)throw Error(data.error||'三维计算失败');
  return data.data;
}
async function busy(button,work){button.disabled=true;try{await work();}catch(error){status(error.message);}finally{button.disabled=false;}}
function addShape(type,dimensions){
  shapes.push({type,...dimensions,featureId:crypto.randomUUID(),plane:$('solid3dBasePlane').value,x:0,y:0,z:0,operation:'add',materialId:desiredMaterialId});
  updateShapes();geometryChanged();
}
$('solid3dAddBox').addEventListener('click',()=>addShape('box',{dx:1,dy:.3,dz:.3}));
$('solid3dAddCylinder').addEventListener('click',()=>addShape('cylinder',{radius:.2,height:1}));
$('solid3dAddSphere').addEventListener('click',()=>addShape('sphere',{radius:.2}));
$('solid3dAddCone').addEventListener('click',()=>addShape('cone',{radius:.2,topRadius:0,height:.4}));
$('solid3dRebuild').addEventListener('click',()=>{
  if(cadRevision===revision)status(`CAD 已重建 · ${cad.volumes.length} 个体域`);
  else schedulePreview();
});
$('solid3dBasePlane').addEventListener('change',draw);
// Check STEP geometry before replacing the current solids, mesh, or results.
let stepRequest=null;
async function importStep(file,isCurrent=()=>true){
  stepRequest?.abort();
  const controller=stepRequest=new AbortController(),requested=revision;
  const current=()=>isCurrent()&&requested===revision&&!controller.signal.aborted;
  try{
    if(!/\.(step|stp)$/i.test(file.name)||file.size>40_000_000)throw Error('请选择小于 40 MB 的 STEP 文件。');
    status('正在重建 CAD 几何…');
    const bytes=new Uint8Array(await file.arrayBuffer());
    if(!current())return false;
    let binary='';
    for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));
    const candidate=btoa(binary);
    const preview=await post('preview',{shapes:[],stepBase64:candidate},controller.signal);
    if(!current())return false;
    if(!preview?.volumes?.length)throw Error(window.StudyUI.L('STEP 中没有可用的实体。','No usable solids in this STEP file.'));
    stepBase64=candidate;shapes=[];sectionView.load();updateShapes();
    geometryChanged({resetVisibility:true,preview});
    return true;
  }catch(error){
    if(current()){
      const message=window.StudyUI.L(`STEP 导入失败：${error.message}`,`STEP import failed: ${error.message}`);
      status(message);window.tensoraNotify?.(message,{kind:'error'});
    }
    return false;
  }finally{if(stepRequest===controller)stepRequest=null;}
}
$('solid3dStep').addEventListener('change',event=>{
  const file=event.target.files?.[0];event.target.value='';
  if(file)importStep(file);
});
function simplifyLoop(polygon){const points=polygon.filter((p,i)=>i===0||Math.hypot(p[0]-polygon[i-1][0],p[1]-polygon[i-1][1])>1e-10);if(points.length>1&&Math.hypot(points[0][0]-points.at(-1)[0],points[0][1]-points.at(-1)[1])<1e-10)points.pop();let changed=true;while(changed&&points.length>3){changed=false;for(let i=0;i<points.length;i++){const a=points[(i+points.length-1)%points.length],b=points[i],c=points[(i+1)%points.length],cross=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);if(Math.abs(cross)<1e-8*Math.max(1,Math.hypot(c[0]-a[0],c[1]-a[1]))){points.splice(i,1);changed=true;break;}}}return points;}
function refreshSketchRegions(prepared=false){const regions=window.tensora2dSketchSnapshot?.(prepared===true)||[],picker=$('solid3dSketchRegion'),previous=picker.value,hadRegions=picker.options.length>1;picker.replaceChildren();const all=document.createElement('option');all.value='';all.textContent=`全部区域 (${regions.length})`;picker.append(all);regions.forEach((region,i)=>{const option=document.createElement('option');option.value=String(region.id);option.textContent=`${i+1}. ${region.id} · ${region.regionKind==='air'?'空域':'结构'} · ${region.polygon.length} 点`;picker.append(option);});if(prepared===true)picker.value='';else if(hadRegions&&[...picker.options].some(o=>o.value===previous))picker.value=previous;else if(regions.length)picker.value=String(regions.at(-1).id);}
function finishSketch(operation){
  const sketchStatus=$('solid3dSketchStatus');
  try{
    const regions=window.tensora2dSketchSnapshot?.()||[];
    if(!regions.length)throw Error('二维草图尚无闭合结构区域。');
    const normalOffset=numeric('solid3dSketchZ'),height=numeric('solid3dSketchHeight');
    if(!(height>0))throw Error('拉伸高度须大于零');
    const chosen=$('solid3dSketchRegion').value;
    const entries=regions.filter(region=>(!chosen||String(region.id)===chosen)&&(region.regionKind!=='air'||operation==='add'));
    if(!entries.length)throw Error('所选二维区域不可用于该操作，请刷新并选择结构区域。');
    const plane=$('solid3dSketchPlane').value;
    const offset=plane==='XZ'?{y:-normalOffset}:plane==='YZ'?{x:normalOffset}:{z:normalOffset};
    // Extrude outer solids before cutting holes, then add enclosed islands.
    if(!chosen)entries.sort((a,b)=>b.area-a.area);
    for(const region of entries){
      shapes.push({
        type:'extrusion',featureId:crypto.randomUUID(),polygon:simplifyLoop(region.polygon),plane,...offset,height,
        operation:operation==='add'&&region.regionKind==='air'?'cut':operation,materialId:region.materialId||desiredMaterialId
      });
    }
    sketchStatus.textContent='';
    geometryChanged({resetVisibility:operation==='cut'});
    window.tensoraSolid3dSketchMode=false;
    window.setPage('home');
    updateShapes();
  }catch(error){sketchStatus.textContent=error.message;}
}
$('solid3dEditSketch').addEventListener('click',()=>{$('solid3dSketchStatus').textContent='';$('solid3dSketchPlane').value=$('solid3dBasePlane').value;window.tensoraSolid3dSketchMode=true;window.setPage('home');refreshSketchRegions();});
$('solid3dSketchRefresh').addEventListener('click',refreshSketchRegions);
$('solid3dSketchAdd').addEventListener('click',()=>finishSketch('add'));
$('solid3dSketchCut').addEventListener('click',()=>finishSketch('cut'));
$('solid3dSketchCancel').addEventListener('click',()=>{window.tensoraSolid3dSketchMode=false;window.setPage('home');});
async function saveJson(name,payload,serialize=value=>[JSON.stringify(value)]){
  const handle=await window.chooseExportFile(window.uiText(name),'application/json','.json');
  if(!handle)return false;
  await window.writeExportChunks(handle,serialize(payload));
  return true;
}
function modelSnapshot(){
  return {version:1,kind:'tensora-solid3d',shapes,stepBase64,meshSize:numeric('solid3dMeshSize'),
    mesh,meshRefinements,conditions,restraintGuides,volumeMaterials,hiddenVolumes:[...hiddenVolumes],
    ...(embeddedMaterials.length?{embeddedMaterials}:{}),
    sectionView:sectionView.snapshot(),materialId:$('solid3dMaterial').value||desiredMaterialId,blast3d:blastPanel?.snapshot(),fsi3d:fsiPanel?.snapshot(),dynamics3d:dynamicsPanel?.snapshot(),thermo3d:thermoPanel?.snapshot(),studies3d:studyPanel?.snapshot()};
}
function stopSolidDeformationPlayback(){
  clearInterval(deformationPlayback);
  deformationPlayback=null;
  $('solid3dPlayDeformation').textContent='播放加载过程';
}
function clearSolidDeformation(){
  deformationRequest?.abort();
  stopSolidDeformationPlayback();
  deformationRun=deformationFrame=deformationThresholds=null;
  const slider=$('solid3dDeformationFrame');
  slider.max=slider.value='0';
  updateSolidDeformationControls();
}
function solidDeformationMaterials(){
  return new Map([...new Set((mesh?.volumes||[]).map(volume=>volumeMaterials[volume.id]).filter(Boolean))]
    .map(id=>[id,window.deformationCardForModel({},id)]));
}
function solidDeformationSolver(cards){
  if(cards.some(card=>card.model==='opencourant'))return 'opencourant';
  if(cards.some(card=>card.model==='crackBand'))return 'oofem';
  if(cards.some(card=>card.model==='mazars'))return 'aster';
  return 'calculix';
}
function renderSolidDeformationMaterials(){
  const host=$('solid3dDeformationMaterials');
  host.replaceChildren();
  const cards=solidDeformationMaterials();
  for(const [id,{linked}] of cards){
    const entry=document.createElement('li'),name=materials.find(material=>material.id===id)?.name||id;
    entry.textContent=`${name} · ${linked?.name||window.uiText('默认 J2 塑性')}`;
    host.append(entry);
  }
  host.hidden=!host.childElementCount;
  const solver=solidDeformationSolver([...cards.values()].map(({card})=>card));
  const smallStrain=solver!=='calculix';
  $('solid3dQuasiStaticRow').hidden=solver!=='opencourant';
  $('solid3dDeformationThreadsRow').hidden=solver==='oofem';
  $('solid3dDeformationSolver').textContent={
    aster:'Code_Aster · Mazars · 三维准静态小变形',oofem:'OOFEM · 裂带断裂 · 三维准静态小变形',
    opencourant:'OpenCourant · TETRA4 · 显式准静态（自适应动力松弛）',
    calculix:'CalculiX · C3D4 四面体 · 准静态增量求解'
  }[solver];
  $('solid3dDeformationFinite').parentElement.hidden=smallStrain;
  $('solid3dDeformationMaxIncrements').parentElement.hidden=smallStrain;
  $('solid3dFractureControls').hidden=!smallStrain;
  $('solid3dInitiationHelp').hidden=smallStrain;
  $('solid3dFractureNote').textContent=solver==='opencourant'
    ?'OpenCourant 本构（RHT、CDPM2、JH2、HJC、Drucker–Prager、Johnson–Cook 等）按线性加载斜坡显式积分，自适应动力松弛消除惯性；增量数即结果帧数（不超过 200），应变率增强在准静态计算中关闭。软化材料建议用位移控制。'
    :solver==='oofem'
    ?'OOFEM 使用断裂能和单元特征长度计算裂带软化。结果以连续损伤带显示。'
    :'Mazars 损伤变量参与刚度退化。局部软化结果需核对网格敏感性。';
}
function updateSolidDeformationControls(){
  const available=Boolean(deformationRun);
  $('solid3dDeformationFrame').disabled=!available;
  $('solid3dPlayDeformation').disabled=!available||deformationRun.frames.length<2;
  $('solid3dExportDeformation').disabled=!available;
  for(const option of deformationOptions)option.hidden=!(stage==='deformation-results'&&deformationFrame?.nodeFields[option.value]);
  if(!available)$('solid3dDeformationSummary').textContent='请在损伤变形面板运行计算。';
}
function renderSolidDeformationFrame(){
  const slider=$('solid3dDeformationFrame'),i=Number(slider.value);
  deformationFrame=deformationFrame3d(deformationRun,i,deformationThresholds);
  const step=deformationRun.frames[i];
  const label=`${i+1} / ${deformationRun.frames.length} · ${step.time.toLocaleString(undefined,{style:'percent',maximumFractionDigits:2})}`;
  $('solid3dDeformationSummary').textContent=deformationRun.completed===false?`${label} · ${deformationRun.termination.message}`:label;
  if(stage==='deformation-results')draw();
}
const deformationOptions=['peeq','damageInitiation','damageEvolution'].map(field=>new Option(FIELD_LABELS[field],field));
$('solid3dDisplay').append(...deformationOptions);
$('solid3dFractureLoading').addEventListener('change',()=>{
  const hidden=$('solid3dFractureLoading').value!=='displacement';
  $('solid3dFractureDisplacementRow').hidden=$('solid3dFractureDisplacementHelp').hidden=hidden;
});
$('solid3dDeformationFrame').addEventListener('input',()=>{stopSolidDeformationPlayback();renderSolidDeformationFrame();});
$('solid3dPlayDeformation').addEventListener('click',()=>{
  if(deformationPlayback!==null){stopSolidDeformationPlayback();return;}
  const slider=$('solid3dDeformationFrame');
  if(slider.value===slider.max){slider.value='0';renderSolidDeformationFrame();}
  $('solid3dPlayDeformation').textContent='暂停回放';
  deformationPlayback=setInterval(()=>{
    slider.stepUp();renderSolidDeformationFrame();
    if(slider.value===slider.max)stopSolidDeformationPlayback();
  },200);
});
$('solid3dCancelDeformation').addEventListener('click',e=>window.cancelSpecialtyRun(deformationRequest,e.currentTarget,status));
$('solid3dExportDeformation').addEventListener('click',async()=>{
  try{await saveJson('TENSORA-三维损伤变形结果.json',deformationRun);}catch(error){status(error.message);}
});
window.addEventListener('tensora-solid3d-hide',()=>{
  stopSolidDeformationPlayback();
  if(!$('enableSolid3dModule').checked)deformationRequest?.abort();
});
window.addEventListener('tensora-solid3d-deformation-disabled',()=>{stopSolidDeformationPlayback();deformationRequest?.abort();});
$('solid3dRunDeformation').addEventListener('click',event=>busy(event.target,async()=>{
  if(!mesh)throw Error('请先生成网格。');
  if(!meshRefinementsMatch())throw Error(LOCAL_MESH_STALE_MESSAGE);
  if(!guidesMatchMesh())throw Error('几何边界条件已更改，请重新生成网格。');
  for(const volume of mesh.volumes)if(!volumeMaterials[volume.id])throw Error('体域 '+volume.id+' 尚未指定材料');
  const analyzedMesh=mesh,analyzedGuides=restraintGuides,analyzedConditions=conditions;
  const cards=Object.fromEntries([...solidDeformationMaterials()].map(([id,{card}])=>[id,card]));
  const solver=solidDeformationSolver(Object.values(cards)),smallStrain=solver!=='calculix';
  if(solver==='aster'&&Object.values(cards).some(card=>card.model!=='mazars'))throw Error('Code_Aster 计算要求所有体域使用 Mazars 材料卡。');
  if(solver==='oofem'&&Object.values(cards).some(card=>card.model!=='crackBand'))throw Error('OOFEM 裂带计算要求所有体域使用裂带材料卡。');
  if(solver==='opencourant'&&Object.values(cards).some(card=>card.model!=='opencourant'))throw Error('OpenCourant 准静态计算要求所有体域使用 OpenCourant 本构卡。');
  const increments=numeric('solid3dDeformationIncrements');
  const loading=smallStrain?$('solid3dFractureLoading').value:'forces';
  const settings=window.DeformationSettings.normalize({
    solver,
    threads:solver==='oofem'?0:numeric('solid3dDeformationThreads'),
    finiteStrain:!smallStrain&&$('solid3dDeformationFinite').checked,
    increments,maxIncrements:smallStrain?increments:numeric('solid3dDeformationMaxIncrements'),
    loadFactor:numeric('solid3dDeformationLoadFactor'),
    fractureLoading:loading,
    ...(solver==='opencourant'?{quasiStaticFactor:numeric('solid3dQuasiStatic')}:{}),
    ...(loading==='displacement'?{fractureDisplacement:numeric('solid3dFractureDisplacement')}:{}),
    materials:cards
  });
  if(Object.values(settings.materials).some(card=>card.model==='phaseField'))throw Error('三维损伤变形使用 CalculiX。PhAST 相场断裂适用于二维平面应变。');
  const controller=new AbortController(),progress=$('solid3dDeformationProgress');
  deformationRequest=controller;
  progress.value=0;progress.hidden=false;$('solid3dCancelDeformation').disabled=false;
  status({aster:'Code_Aster 正在计算三维 Mazars 损伤…',oofem:'OOFEM 正在计算三维裂带断裂…',opencourant:'OpenCourant 正在进行显式准静态求解…',
    calculix:'CalculiX 正在进行增量非线性求解…'}[solver]);
  try{
    const response=await window.fetchSpecialtyRun(controller,'./api/deformation-runs',{tensoraRunKey:'deformation3d',
      method:'POST',headers:{'Content-Type':'application/json','Accept':'application/x-ndjson'},
      body:JSON.stringify({solid:{mesh:analyzedMesh,settings:{materials,volumeMaterials,conditions:[...groupConditions(analyzedGuides),...analyzedConditions]}},settings})
    });
    const run=await window.readDeformationRunResponse(response,message=>{progress.value=message.fraction;});
    if(!response.ok||!run.ok)throw Error(run.error||'求解失败');
    if(!meshRefinementsMatch())throw Error(LOCAL_MESH_STALE_MESSAGE);
    if(mesh!==analyzedMesh||restraintGuides!==analyzedGuides||conditions!==analyzedConditions)throw Error('网格或边界条件已更改，请重新求解。');
    deformationRun=run;
    deformationThresholds=initiationThresholds(run);
    const slider=$('solid3dDeformationFrame');
    slider.max=run.frames.length-1;slider.value=slider.max;
    renderSolidDeformationFrame();
    updateSolidDeformationControls();
    status(run.completed===false?run.termination.message:'计算完成');
    if(stage==='deformation'&&!$('solid3dPage').hidden)window.setPage('deformation-results');
  }catch(error){if(controller.signal.aborted||error.message==='计算已取消。')status('计算已取消。');else throw error;}
  finally{deformationRequest=null;$('solid3dCancelDeformation').disabled=true;progress.hidden=true;}
}));

$('solid3dSaveModel').addEventListener('click',async()=>{
  try{
    if(await saveJson('TENSORA-三维模型.json',modelSnapshot(),solidModelJson))status('三维模型已保存。');
  }
  catch(error){status(error.message);}
});
async function loadModelData(data){
  if(data?.kind!=='tensora-solid3d'||data.version!==1||!Array.isArray(data.shapes)||!Array.isArray(data.conditions)){
    throw Error('不是有效的三维模型文件');
  }
  if(data.mesh&&!['nodes','tets','surfaces','volumes'].every(k=>Array.isArray(data.mesh[k])))throw Error('三维网格数据不完整。');
  if(data.hiddenVolumes!=null&&!Array.isArray(data.hiddenVolumes))throw Error('隐藏体域列表无效。');
  const guides=data.restraintGuides??[];
  validateRestraintGuides(guides);
  const refinements=window.normalizeMeshRefinements(data.meshRefinements,3);
  const embedded=(Array.isArray(data.embeddedMaterials)?data.embeddedMaterials:[])
    .map(window.createMaterialSnapshot).filter(material=>material?.id&&usableMaterial(material));
  const features=data.shapes.map(shape=>({...shape,featureId:shape.featureId||crypto.randomUUID()}));
  invalidateCadRequests();
  const requested=revision;
  selected=selectedNode=selectedVolume=null;
  cad=null;
  shapes=features;
  stepBase64=typeof data.stepBase64==='string'?data.stepBase64:null;
  mesh=data.mesh&&Array.isArray(data.mesh.nodes)&&Array.isArray(data.mesh.tets)&&Array.isArray(data.mesh.surfaces)?data.mesh:null;
  conditions=data.conditions;restraintGuides=guides;
  meshRefinements=refinements;
  volumeMaterials=data.volumeMaterials||{};hiddenVolumes=new Set(data.hiddenVolumes||[]);
  embeddedMaterials=embedded;
  sectionView.load(data.sectionView);
  result=null;
  if(data.blast3d)blastPanel?.restore(data.blast3d);
  if(data.fsi3d)fsiPanel?.restore(data.fsi3d);
  if(data.dynamics3d)dynamicsPanel?.restore(data.dynamics3d);
  if(data.thermo3d)thermoPanel?.restore(data.thermo3d);
  studyPanel?.restore(data.studies3d||{});
  setConstraintSource(mesh&&guidesMatchMesh()?'mesh':'cad');
  desiredMaterialId=String(data.materialId||'');
  $('solid3dMeshSize').value=String(data.meshSize||.2);
  await refreshMaterials();
  if(requested!==revision)return false;
  showConditions();fit();refreshSolidPreflight();status('三维模型已导入。');
  if(shapes.length||stepBase64)schedulePreview();
  return true;
}
$('solid3dLoadModel').addEventListener('change',async event=>{
  try{
    const file=event.target.files?.[0];if(!file)return;
    if(file.size>SOLID_MODEL_BYTES_LIMIT)throw Error('模型文件过大');
    const data=JSON.parse(await file.text());
    await loadModelData(data);
  }catch(error){status(error.message);}
  finally{event.target.value='';}
});
$('solid3dMesh').addEventListener('click',event=>busy(event.target,async()=>{
  const requested=revision,guides=restraintGuides,refinements=meshRefinements,size=numeric('solid3dMeshSize');
  refinementEditor.stopPicking();
  status('Gmsh 正在导入 CAD 并划分四面体…');
  const controller=new AbortController();
  meshRequest=controller;
  let generated;
  try{
    generated=await post('mesh',{shapes,stepBase64,meshSize:size,restraintGuides:guides,meshRefinements:refinements},controller.signal);
  }catch(error){
    if(controller.signal.aborted)return;
    throw error;
  }finally{meshRequest=null;}
  if(refinements!==meshRefinements||size!==numeric('solid3dMeshSize')){status(LOCAL_MESH_STALE_MESSAGE);return;}
  if(requested!==revision||guides!==restraintGuides){
    status('几何或边界条件已更改，请重新生成网格。');
    return;
  }
  const keepMaterials=mesh&&(refinements.length||mesh.meshRefinements?.length)&&guidesMatchMesh();
  mesh=generated;
  clearSolidDeformation();
  blastPanel?.meshChanged();fsiPanel?.meshChanged();dynamicsPanel?.meshChanged();thermoPanel?.meshChanged();studyPanel?.meshChanged();
  solidProbes?.meshChanged();
  result=null;
  conditions=[];
  volumeMaterials=keepMaterials?Object.fromEntries(mesh.volumes.map(({id})=>[id,volumeMaterials[id]])):{};
  setConstraintSource('mesh');
  $('solid3dDisplay').value='mesh';
  renderVolumes();showConditions();fit();
  refreshSolidPreflight();
  status('网格完成：'+mesh.nodes.length+' 节点，'+mesh.tets.length+' 四面体，'+mesh.volumes.length+' 体域，'+mesh.surfaces.length+' 个 CAD 面。');
}));
for(const [id,type] of [['solid3dFixed','fixed'],['solid3dClearFace','clear'],['solid3dForce','load']]){
  $(id).addEventListener('click',()=>{try{putCondition(type);}catch(error){status(error.message);}});
}
$('solid3dConstraintSource').addEventListener('change',()=>{
  setConstraintSource($('solid3dConstraintSource').value);
  if(cadSelection()&&cadRevision!==revision)schedulePreview();
  renderTree();showConditions();
});
$('solid3dPickMode').addEventListener('change',()=>{
  restraintEditor.stopPicking();
  restraintEditor.selectEdge(null);
  if(pickMode()==='point')restraintEditor.resetPoint();
  showConditions();
});
const groupConditions=guides=>guides.map(guide=>guide.load?{type:'loadGroup',guide}
  :{type:'fixedGroup',group:guide.id,axes:guide.axes});
$('solid3dSolve').addEventListener('click',event=>busy(event.target,async()=>{
  if(!mesh)throw Error('请先生成网格。');
  if(!meshRefinementsMatch())throw Error(LOCAL_MESH_STALE_MESSAGE);
  if(!guidesMatchMesh())throw Error('几何边界条件已更改，请重新生成网格。');
  for(const volume of mesh.volumes)if(!volumeMaterials[volume.id])throw Error('体域 '+volume.id+' 尚未指定材料');
  const analyzedMesh=mesh, analyzedConditions=conditions, analyzedGuides=restraintGuides;
  status('正在组装三维刚度矩阵并求解…');
  const solved=await post('solve',{mesh,settings:{materials,volumeMaterials,conditions:[...groupConditions(analyzedGuides),...conditions],computeBackend:$('solid3dComputeBackend').value,threads:numeric('solid3dCpuThreads')}});
  if(!meshRefinementsMatch())throw Error(LOCAL_MESH_STALE_MESSAGE);
  if(mesh!==analyzedMesh||conditions!==analyzedConditions||restraintGuides!==analyzedGuides){
    status('网格或边界条件已更改，请重新求解。');
    return;
  }
  result=solved;
  $('solid3dDisplay').value='umag';
  draw();status('计算完成，残差 '+result.residual.toExponential(3)+'。');window.setPage('results');
}));

$('solid3dMaterial').addEventListener('change',()=>{desiredMaterialId=$('solid3dMaterial').value;result=null;showMaterial();draw();});
$('solid3dLoadType').addEventListener('change',updateLoadInputs);updateLoadInputs();
$('solid3dLoadProfileMode').addEventListener('change',updateLoadInputs);
$('solid3dPatchLoadShortcut').addEventListener('click',()=>activateCadLoad('patch','linearTraction'));
$('solid3dLineLoadShortcut').addEventListener('click',()=>activateCadLoad('line','linearLineTraction'));
for(const id of ['solid3dShowGeometry','solid3dShowMesh','solid3dShowLoads','solid3dShowNodes','solid3dShowAxes','solid3dShowDeformed'])$(id).addEventListener('change',draw);
$('solid3dShowAll').addEventListener('click',()=>{hiddenVolumes.clear();renderTree();draw();});
$('solid3dExport').addEventListener('click',async()=>{try{if(!result)throw Error('暂无三维计算结果');const handle=await window.chooseExportFile(window.uiText('TENSORA-三维结果.json'),'application/json','.json');if(!handle)return;await window.writeExportChunks(handle,solidResultJson(modelSnapshot(),result));status('三维结果已导出。');}catch(error){status(error.message);}});
$('solid3dDisplay').addEventListener('change',()=>{
  if(stage.endsWith('results'))sectionView.selectSurfaceForModel($('solid3dDisplay').value);
  if(stage==='study-results')studyPanel?.setField($('solid3dDisplay').value);
  draw();
});
$('solid3dScale').addEventListener('change',draw);$('solid3dFit').addEventListener('click',fit);
$('solid3dFsiScale').addEventListener('change',draw);
$('solid3dFsiFocusSolid').addEventListener('click',focusFsiStructure);
showVelocityVectors.addEventListener('change',draw);
const viewDirections={iso:[1,1,.8],top:[0,0,1],bottom:[0,0,-1],front:[0,-1,0],back:[0,1,0],left:[-1,0,0],right:[1,0,0]};
function setView(name){const direction=viewDirections[name];if(!direction)return;const distance=Math.max(camera.position.distanceTo(controls.target),1);camera.up.set(0,name==='top'?1:name==='bottom'?-1:0,name==='top'||name==='bottom'?0:1);camera.position.copy(controls.target).add(new THREE.Vector3(...direction).normalize().multiplyScalar(distance));camera.lookAt(controls.target);controls.update();}
for(const button of document.querySelectorAll('[data-solid3d-view]'))button.addEventListener('click',()=>setView(button.dataset.solid3dView));
const orientation=$('solid3dOrientation'),orientationContext=orientation.getContext('2d');
function drawOrientation(){const ctx=orientationContext,w=orientation.width,h=orientation.height;ctx.clearRect(0,0,w,h);ctx.fillStyle='rgba(255,255,255,.9)';ctx.beginPath();ctx.arc(w/2,h/2,61,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#b4c9d2';ctx.stroke();const inverse=camera.quaternion.clone().invert(),items=[];for(const [name,axis,color] of [['X',[1,0,0],'#c83c3c'],['Y',[0,1,0],'#2c994e'],['Z',[0,0,1],'#286cc9']])for(const sign of [-1,1]){const v=new THREE.Vector3(...axis).multiplyScalar(sign).applyQuaternion(inverse);items.push({name:sign>0?'+'+name:'−'+name,color:sign>0?color:'#81939b',v});}items.sort((a,b)=>a.v.z-b.v.z);for(const {name,color,v} of items){const x=w/2+v.x*42,y=h/2-v.y*42;ctx.strokeStyle=color;ctx.lineWidth=name.startsWith('+')?3:1.5;ctx.beginPath();ctx.moveTo(w/2,h/2);ctx.lineTo(x,y);ctx.stroke();ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,10,0,Math.PI*2);ctx.fill();ctx.fillStyle='#fff';ctx.font='bold 10px Segoe UI';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(name,x,y);}}
renderer.domElement.addEventListener('pointerdown',event=>solidProbes?.pointerDown(event));
renderer.domElement.addEventListener('click',event=>{
  const view=displayedSolid();
  if(!view||sectionView.mode()!=='surface')return;
  const rect=renderer.domElement.getBoundingClientRect();
  pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);
  ray.setFromCamera(pointer,camera);
  const hit=ray.intersectObjects(group.children.filter(object=>object.isMesh&&object.userData.surface))[0];
  if(!hit)return;
  if(stage==='calculation'&&refinementEditor.isPicking()){
    if(!solidProbes?.wasDrag(event))refinementEditor.setCenter(hit.point.toArray());
    return;
  }
  if(stage.endsWith('results')&&view===mesh&&solidProbes?.pickEnabled()){
    if(solidProbes.wasDrag(event))return;
    const surface=hit.object.userData.pickSurface??mesh.surfaces.find(face=>face.id===hit.object.userData.surface);
    const triangle=surface?.triangles[hit.object.userData.triangleIndices[hit.faceIndex]];
    if(triangle)solidProbes.pick(hit,triangle);
    return;
  }
  if(stage==='home'){
    selectedVolume=hit.object.userData.volume;
    renderTree();draw();
    return;
  }
  if(cadSelection()){
    if(view!==cad||cadRevision!==revision)return;
    const faceId=hit.object.userData.surface;
    const face=cad.surfaces.find(surface=>surface.id===faceId);
    const triangle=face.triangles[hit.object.userData.triangleIndices[hit.faceIndex]];
    const points=triangle.map(id=>new THREE.Vector3(...cad.nodes[id]));
    const location=ray.ray.intersectTriangle(...points,false,new THREE.Vector3())||hit.point;
    if(restraintEditor.pickEndpoint(faceId,location.toArray())){showConditions();return;}
    selected=faceId;
    selectedVolume=hit.object.userData.volume;
    if(pickMode()==='edge'){
      restraintEditor.selectEdge(nearestCadEdge(cad,selected,hit.point,camera,rect.width,rect.height));
    }
    if(pickMode()==='point'){
      const normal=points[1].clone().sub(points[0]).cross(points[2].clone().sub(points[0])).normalize();
      const radius=Math.max(points[0].distanceTo(points[1]),points[1].distanceTo(points[2]),points[2].distanceTo(points[0]));
      restraintEditor.selectPoint(location.toArray(),normal.lengthSq()&&radius?{normal:normal.toArray(),radius}:undefined);
    }
    if(pickMode()==='volume')$('solid3dVolumeTarget').value=selectedVolume;
    showConditions();
    return;
  }
  if(!mesh||view!==mesh)return;
  if(stage==='study'){
    if(!solidProbes?.wasDrag(event))studyPanel?.facePicked(hit.object.userData.surface,event.ctrlKey||event.metaKey||event.shiftKey);
    return;
  }
  selected=hit.object.userData.surface;
  const surface=mesh.surfaces.find(face=>face.id===selected);
  const index=hit.object.userData.triangleIndices[hit.faceIndex]??0;
  selectedVolume=hit.object.userData.volume;
  if($('solid3dPickMode').value==='node'){
    const point=new THREE.Vector3();
    const distance=id=>hit.point.distanceToSquared(point.fromArray(mesh.nodes[id]));
    selectedNode=surface.triangles[index].reduce((best,id)=>distance(id)<distance(best)?id:best);
  }
  showConditions();
});
const resize=()=>{const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);velocityVectors.invalidate();};new ResizeObserver(resize).observe(host);
window.addEventListener('tensora-solid3d-show',event=>{
  sectionView.finishDrag();
  stopSolidDeformationPlayback();
  blastPanel?.stopPlayback();
  fsiPanel?.stopPlayback();
  dynamicsPanel?.stopPlayback();
  thermoPanel?.stopPlayback();
  studyPanel?.stopPlayback();
  restoreDisplayOptions();
  const page=event.detail?.page||'home';
  stage=page.startsWith('study-')?studyPanel?.open(page)||'study':page;
  if(stage!=='calculation')refinementEditor.stopPicking();
  solidProbes?.setStage(stage);
  const deformationResults=stage==='deformation-results',blastResults=stage==='blast-results',fsiResults=stage==='fsi-results',dynamicsResults=stage==='dynamics-results',thermoResults=stage==='thermo-results';
  for(const el of document.querySelectorAll('#solid3dPage [data-solid3d-stage]'))el.hidden=!el.dataset.solid3dStage.split(' ').includes(stage);
  $('solid3dScale').parentElement.hidden=!stage.endsWith('results')||fsiResults||dynamicsResults||thermoResults||stage==='study-results';
  $('solid3dHeading').textContent=stage.startsWith('study')?window.StudyUI.L('三维 · ','3D · ')+studyPanel.name():{home:'三维结构绘制',calculation:'三维计算',results:'三维计算结果',deformation:'三维损伤变形',
    'deformation-results':'三维损伤变形结果',blast:'三维爆破设置','blast-results':'三维爆破结果',fsi:'三维流固耦合','fsi-results':'三维流固耦合结果',dynamics:'三维结构动力学','dynamics-results':'三维动力学结果',thermo:'三维热力耦合','thermo-results':'三维热力结果'}[stage];
  if(!stage.endsWith('results'))refreshMaterials();
  updateSolidDeformationControls();
  const display=$('solid3dDisplay');
  display.querySelector('option[value="safety"]').hidden=deformationResults||blastResults||fsiResults||dynamicsResults||thermoResults;
  const blastFields=new Set(blastResults?blastPanel?.fields()||[]:[]);
  for(const option of blastOptions)option.hidden=!blastFields.has(option.value);
  const fsiFields=new Set(fsiResults?fsiPanel?.fields()||[]:[]);
  for(const option of fsiOptions)option.hidden=!fsiFields.has(option.value);
  const dynamicsFields=new Set(dynamicsResults?dynamicsPanel?.fields()||[]:[]);
  for(const option of dynamicsOptions)option.hidden=!dynamicsFields.has(option.value);
  const thermoFields=new Set(thermoResults?thermoPanel?.fields()||[]:[]);
  for(const option of thermoOptions)option.hidden=!thermoFields.has(option.value);
  // Base options hidden on the FSI result stage are restored on the other stages.
  if(!fsiResults)for(const option of display.querySelectorAll('option'))if(!fsiOptions.includes(option)&&!blastOptions.includes(option)&&!deformationOptions.includes(option)&&!dynamicsOptions.includes(option)&&!thermoOptions.includes(option)&&option.value!=='safety')option.hidden=false;
  for(const option of display.querySelectorAll('option[value^="e"]'))if(!blastOptions.includes(option)&&!thermoOptions.includes(option))option.hidden=blastResults&&!blastFields.has(option.value);
  if(fsiResults){
    const seenFsi=new Set();
    for(const option of display.querySelectorAll('option')){
      if(['model','mesh'].includes(option.value))continue;
      const keep=fsiFields.has(option.value)&&!seenFsi.has(option.value);
      if(keep)seenFsi.add(option.value);
      option.hidden=!keep;
    }
  }
  if(dynamicsResults)for(const option of display.querySelectorAll('option'))option.hidden=!['model','mesh'].includes(option.value)&&!dynamicsFields.has(option.value);
  if(thermoResults)for(const option of display.querySelectorAll('option'))option.hidden=!['model','mesh'].includes(option.value)&&!thermoFields.has(option.value);
  if(thermoResults){
    const run=thermoPanel?.run();
    display.value=!run?.frames?.length?'model':thermoFields.has('temp')?'temp':thermoFields.has('vm')?'vm':'umag';
    requestAnimationFrame(()=>thermoPanel?.drawCurve());
  }else if(dynamicsResults){
    const run=dynamicsPanel?.run();
    display.value=!run?.frames?.length?'model':run.analysis==='explicit'&&dynamicsFields.has('vm')?'vm':'umag';
    requestAnimationFrame(()=>dynamicsPanel?.drawCurve());
  }else if(fsiResults){
    const fsiRun=fsiPanel?.run();
    const cht=fsiRun&&(fsiRun.coupling==='fsi-thermo'||fsiRun.engine==='cht'||fsiRun.engine==='ftsi');
    display.value=cht&&fsiFields.has('temperature')?'temperature':fsiFields.has('vmag')?'vmag':fsiFields.has('vm')?'vm':fsiPanel?.hasRun()?'umag':'model';
  }else if(blastResults){
    display.value=blastFields.has('damage')?'damage':blastFields.has('failureDamage')?'failureDamage':blastFields.has('vm')?'vm':blastPanel?.hasRun()?'umag':'model';
  }else if(deformationResults){
    display.value=deformationRun?.damageEvolution?'damageEvolution':deformationRun?'umag':'model';
    if(deformationRun)renderSolidDeformationFrame();
  }else if([...deformationOptions,...blastOptions,...fsiOptions,...dynamicsOptions,...thermoOptions].some(option=>option.value===display.value))display.value='umag';
  if(stage==='blast')blastPanel?.show();
  if(stage==='fsi')fsiPanel?.show();
  if(stage==='dynamics')dynamicsPanel?.show();
  if(stage==='thermo')thermoPanel?.show();
  if((shapes.length||stepBase64)&&!cad&&(!mesh||cadSelection()))schedulePreview();
  if(stage==='results'&&result&&!FIELD_LABELS[$('solid3dDisplay').value]&&$('solid3dDisplay').value!=='safety')$('solid3dDisplay').value='umag';
  else if((stage==='calculation'||stage==='deformation'||stage==='blast'||stage==='fsi'||stage==='dynamics'||stage==='thermo'||stage==='study')&&mesh)$('solid3dDisplay').value=stage==='study'||stage==='blast'||stage==='fsi'||stage==='dynamics'||stage==='thermo'?'model':'mesh';
  else if(stage==='home')$('solid3dDisplay').value='model';
  if(stage==='study-results')showStudyResults();
  resize();renderTree();showConditions();
});
// The study modules bring their own quantities: the display list is swapped while they are
// shown and put back when another stage opens.
let storedDisplayOptions=null;
function restoreDisplayOptions(){
  if(!storedDisplayOptions)return;
  const display=$('solid3dDisplay');
  display.replaceChildren(...storedDisplayOptions);storedDisplayOptions=null;
  if(![...display.options].some(option=>option.value===display.value))display.value='model';
}
function fillStudyDisplay(){
  if(stage!=='study-results')return;
  const display=$('solid3dDisplay'),run=studyPanel.run(),UI=window.StudyUI;
  storedDisplayOptions??=[...display.children];
  display.replaceChildren(new Option(UI.L('模型','Model'),'model'),new Option(UI.L('网格','Mesh'),'mesh'),...(run?.fields||[]).map(key=>new Option(UI.fieldTitle(key),key)));
  display.value=run?.frames.length?studyPanel.field():'model';
}
async function showStudyResults(){
  fillStudyDisplay();
  await studyPanel.showRun();
  if(stage!=='study-results')return;
  fillStudyDisplay();draw();
}
function fsiFlowMesh(mesh,run,frame){
  if(fsiFlowMeshCache?.mesh!==mesh||fsiFlowMeshCache.frame!==frame){
    const nodes=FsiPost.flowNodes(mesh.nodes,{...frame.nodeFields,...frame.flowGeometry},run.engine);
    fsiFlowMeshCache={mesh,frame,flow:{...mesh,nodes}};
  }
  return fsiFlowMeshCache.flow;
}
function sectionState(){
  const field=$('solid3dDisplay').value,result=displayedResult();
  const state={stage:['deformation-results','blast-results','fsi-results','dynamics-results','thermo-results','study-results'].includes(stage)?'results':stage,mesh,result,field,hiddenVolumes};
  if(stage==='study-results'){
    state.fieldLabel=fieldName(field);
    if(result?.nodeFields[field]&&studyPanel.fixed()&&studyPanel.run().frames.length>1)state.cycleRange=window.StudyUI.fieldRange(studyPanel.run(),result.index,field,true);
  }
  if(stage==='thermo-results'&&result&&$('solid3dSectionMode').value!=='surface'){
    const run=thermoPanel.run(),fixed=$('solid3dThermoFixedColor').checked;
    if(fixed&&run.frames.length>1&&result.nodeFields[field])state.cycleRange=ThermoUI.fieldRange(run,result.index,field,true);
  }
  if(stage==='dynamics-results'&&result&&$('solid3dSectionMode').value!=='surface'){
    const run=dynamicsPanel.run(),angle=dynamicsPanel.harmonicAngle();
    const fixed=$('solid3dDynFixedColor').checked;
    const range=DynamicsUI.fieldRange(run,result.index,field,fixed),peak=range[1];
    if(fixed&&run.analysis!=='modal'&&result.nodeFields[field])state.cycleRange=range;
    const entry=angle!=null&&Number.isFinite(peak)?DynamicsCycle.coefficients(result,field,peak):null;
    if(entry){
      const s=Math.sin(angle),c=Math.cos(angle);
      state.cycleValue=i=>DynamicsCycle.value(entry,i,s,c);
      state.cycleRange=[entry.kind===1?-peak:0,peak];
    }
    state.fieldLabel=entry?DynamicsUI.instantLabel(field):DynamicsUI.fieldLabel(run,field);
  }
  if(stage!=='fsi-results'||!mesh||!result||result.particles||$('solid3dSectionMode').value==='surface'||!Object.hasOwn(FSI_FIELD_LABELS,field))return state;
  const run=fsiPanel.run(),roles=run.settings.volumeRoles;
  const chtAll=(run.coupling==='fsi-thermo'||run.engine==='cht'||run.engine==='ftsi')&&['temperature','dtemp','heatFlux','htc','nusselt'].includes(field);
  if(chtAll)return state;
  const excluded=mesh.volumes.filter(v=>roles?.[String(v.id)]!=='fluid').map(v=>String(v.id));
  const density=run.meta.compressible?null:run.meta.fluid?.density;
  return {...state,mesh:fsiFlowMesh(mesh,run,result),hiddenVolumes:new Set([...hiddenVolumes,...excluded]),flowSection:{density}};
}
const sectionView=createSectionView({
  host,camera,controls,scene,draw,displayColor,fieldLabels:FIELD_LABELS,fieldUnit:key=>fieldUnit(key),safetyColors:SAFETY_COLORS,safetyLabels:SAFETY_LABELS,
  getState:sectionState,
  onContours(cuts){
    const frame=stage==='fsi-results'?fsiPanel?.frame():null;
    if(!frame||frame.particles||!showVelocityVectors.checked||!hasVelocity(frame.nodeFields))return;
    velocityVectors.setSamples(sectionVelocitySamples(mesh,cuts,frame,fsiPanel.run()?.settings.volumeRoles),frame.maxVelocity);
  }
});
blastPanel=createBlastPanel({
  getMesh:()=>mesh,
  selectedFace:()=>selected,
  materialName:volume=>materials.find(material=>material.id===volumeMaterials[volume])?.name||'',
  volumeMaterial:volume=>volumeMaterials[volume],
  draw:()=>draw(),status,setPage:page=>window.setPage(page),
  solidPayload(){
    if(!mesh)throw Error('请先在“计算”页生成四面体网格。');
    if(!meshRefinementsMatch())throw Error(LOCAL_MESH_STALE_MESSAGE);
    if(!guidesMatchMesh())throw Error('几何边界条件已更改，请重新生成网格。');
    return {mesh,settings:{materials,volumeMaterials,conditions:[...groupConditions(restraintGuides),...conditions]}};
  }
});
solidProbes=createSolidProbes({
  mesh:()=>mesh,plotted:()=>displayedResult(),hiddenVolumes:()=>stage==='fsi-results'&&fsiPanel?.frame()?.particles
    ?new Set([...hiddenVolumes,...fsiPanel.sphHiddenVolumes()]):hiddenVolumes,
  fieldLabel:key=>fieldName(key),fieldUnit:key=>fieldUnit(key),
  deformationRun:()=>deformationRun,deformationThresholds:()=>deformationThresholds,blastRun:()=>blastPanel?.run()||null,
  fsiRun:()=>fsiPanel?.run(),loadFsiFrame:index=>fsiPanel.loadFrame(index),
  dynamicsRun:()=>dynamicsPanel?.run()||null,dynamicsIndex:()=>dynamicsPanel?.currentIndex()??-1,
  studyRun:()=>studyPanel?.run()||null,studyIndex:()=>studyPanel?.currentIndex()??-1,
  thermoRun:()=>thermoPanel?.run()||null,thermoIndex:()=>thermoPanel?.currentIndex()??-1,
  selectFrame(which,index){
    if(which==='dynamics-results'){dynamicsPanel?.goToFrame(index);return;}
    if(which==='thermo-results'){thermoPanel?.goToFrame(index);return;}
    if(which==='study-results'){studyPanel?.goToFrame(index);return;}
    if(which==='deformation-results'&&deformationRun){stopSolidDeformationPlayback();$('solid3dDeformationFrame').value=String(index);renderSolidDeformationFrame();}
    else if(which==='blast-results')blastPanel?.goToFrame(index);
    else if(which==='fsi-results')fsiPanel?.goToFrame(index);
  },
  draw:()=>draw()
});
fsiPanel=createFsiPanel({
  getMesh:()=>mesh,
  canvas:renderer.domElement,
  async captureFsiVideoFrame(capture){
    const start=performance.now();
    while(fsiStreamlines.pending()||fsiVolumes.pending()||fsiLine.pending()){
      if(stage!=='fsi-results'||$('solid3dPage').hidden||performance.now()-start>30000)throw Error('等待三维图层超时或结果页面已切换。');
      await new Promise(resolve=>setTimeout(resolve,50));
    }
    if(stage!=='fsi-results'||$('solid3dPage').hidden)throw Error('结果页面已切换，视频导出中止。');
    velocityVectors.render();
    renderer.render(scene,camera);capture();
  },
  selectedFace:()=>selected,
  materialName:volume=>materials.find(material=>material.id===volumeMaterials[volume])?.name||'',
  volumeMaterial:volume=>volumeMaterials[volume],
  getThermoSettings:()=>thermoPanel?.rawSettings?.()||null,
  draw:()=>draw(),status,setPage:page=>window.setPage(page),
  solidPayload(){
    if(!mesh)throw Error('请先在“计算”页生成四面体网格。');
    if(!meshRefinementsMatch())throw Error(LOCAL_MESH_STALE_MESSAGE);
    if(!guidesMatchMesh())throw Error('几何边界条件已更改，请重新生成网格。');
    return {mesh,settings:{materials,volumeMaterials,conditions:[...groupConditions(restraintGuides),...conditions]}};
  }
});
dynamicsPanel=createDynamicsPanel({
  animateMode,
  getMesh:()=>mesh,
  selectedFace:()=>selected,
  materialName:volume=>materials.find(material=>material.id===volumeMaterials[volume])?.name||'',
  volumeMaterial:volume=>volumeMaterials[volume],
  material:id=>materials.find(material=>String(material.id)===String(id))||null,
  getThermoSettings:()=>thermoPanel?.rawSettings?.()||null,
  draw:()=>draw(),status,setPage:page=>window.setPage(page),
  solidPayload(){
    if(!mesh)throw Error('请先在“计算”页生成四面体网格。');
    if(!meshRefinementsMatch())throw Error(LOCAL_MESH_STALE_MESSAGE);
    if(!guidesMatchMesh())throw Error('几何边界条件已更改，请重新生成网格。');
    return {mesh,settings:{materials,volumeMaterials,conditions:[...groupConditions(restraintGuides),...conditions]}};
  }
});
const dynamicsOptions=Object.keys(DYNAMICS_FIELD_LABELS).map(field=>new Option(FIELD_LABELS[field],field));
for(const option of dynamicsOptions){option.hidden=true;$('solid3dDisplay').append(option);}
thermoPanel=createThermoPanel({
  getMesh:()=>mesh,
  selectedFace:()=>selected,
  materialName:volume=>materials.find(material=>material.id===volumeMaterials[volume])?.name||'',
  volumeMaterial:volume=>volumeMaterials[volume],
  material:id=>materials.find(material=>String(material.id)===String(id))||null,
  sendToDynamics:run=>dynamicsPanel?.receiveThermoRun?.(run),
  draw:()=>draw(),status,setPage:page=>window.setPage(page),
  solidPayload(){
    if(!mesh)throw Error('请先在“计算”页生成四面体网格。');
    if(!meshRefinementsMatch())throw Error(LOCAL_MESH_STALE_MESSAGE);
    if(!guidesMatchMesh())throw Error('几何边界条件已更改，请重新生成网格。');
    return {mesh,settings:{materials,volumeMaterials,conditions:[...groupConditions(restraintGuides),...conditions]}};
  }
});
const thermoOptions=Object.keys(THERMO_FIELD_LABELS).map(field=>new Option(FIELD_LABELS[field],field));
for(const option of thermoOptions){option.hidden=true;$('solid3dDisplay').append(option);}
studyPanel=createStudyPanel({
  getMesh:()=>mesh,volumeMaterial:volume=>volumeMaterials[volume],
  material:id=>materials.find(material=>String(material.id)===String(id))||null,
  draw:()=>draw(),status,setPage:page=>window.setPage(page),
  changed:()=>refreshSolidPreflight(),
  visiblePage:()=>$('solid3dPage').hidden?null:$('solid3dPage').dataset.page,
  enter:page=>window.dispatchEvent(new CustomEvent('tensora-solid3d-show',{detail:{page}})),
  solidPayload(){
    if(!mesh)throw Error('请先在“计算”页生成四面体网格。');
    if(!meshRefinementsMatch())throw Error(LOCAL_MESH_STALE_MESSAGE);
    if(!guidesMatchMesh())throw Error('几何边界条件已更改，请重新生成网格。');
    return {mesh,settings:{materials,volumeMaterials,conditions:[...groupConditions(restraintGuides),...conditions]}};
  }
});
window.addEventListener('tensora-thermo-disabled',()=>thermoPanel.abort());
window.addEventListener('tensora-dynamics-disabled',()=>dynamicsPanel.abort());
const fsiOptions=Object.keys(FSI_FIELD_LABELS).map(field=>new Option(FIELD_LABELS[field],field));
for(const option of fsiOptions){option.hidden=true;$('solid3dDisplay').append(option);}
const blastOptions=Object.keys(BLAST_FIELD_LABELS).map(field=>new Option(FIELD_LABELS[field],field));
for(const option of blastOptions){option.hidden=true;$('solid3dDisplay').append(option);}
window.addEventListener('tensora-solid3d-hide',()=>{blastPanel.stopPlayback();fsiPanel.stopPlayback();dynamicsPanel.stopPlayback();thermoPanel.stopPlayback();studyPanel.stopPlayback();fsiStreamlines.clear();fsiVolumes.clear();fsiLine.clear();fsiFlowMeshCache=null;});
window.addEventListener('tensora-fsi-disabled',()=>fsiPanel.abort());
window.addEventListener('tensora-blast-disabled',()=>blastPanel.abort());
function animate(){
  requestAnimationFrame(animate);
  if($('solid3dPage').hidden)return;
  controls.update();
  velocityVectors.render();
  renderer.render(scene,camera);
  sectionView.frame();
  drawOrientation();
}
setView('iso');animate();updateShapes();renderVolumes();updateConstraintControls();
// ---------------------------------------------------------------- pre-run checks
const Rules=window.CalcRules;
const finding=(level,code,zh)=>({level,code,zh,en:window.femI18n?.translateEnglish?.(zh)||zh});
function solidRestraints(){
  const axes=[false,false,false];let points=0,others=0;
  for(const bc of conditions){
    if(!/^fixed/.test(bc.type))continue;
    (Array.isArray(bc.axes)?bc.axes:[true,true,true]).forEach((on,i)=>{if(on)axes[i]=true;});
    if(bc.type==='fixedNode')points++;else others++;
  }
  for(const guide of restraintGuides){
    if(guide.load)continue;
    (guide.axes||[true,true,true]).forEach((on,i)=>{if(on)axes[i]=true;});
    if(guide.kind==='point')points++;else others++;
  }
  return {any:axes.some(Boolean),x:axes[0],y:axes[1],z:axes[2],singlePoint:!others&&points===1};
}
const solidLoadCount=()=>conditions.filter(bc=>!/^fixed/.test(bc.type)).length+restraintGuides.filter(guide=>guide.load).length;
const meshSizeCache=new WeakMap();
function solidMeshSize(){
  if(!mesh)return 0;
  if(meshSizeCache.has(mesh))return meshSizeCache.get(mesh);
  let max=0;const step=Math.max(1,Math.floor(mesh.tets.length/200000));
  for(let i=0;i<mesh.tets.length;i+=step){const p=mesh.tets[i].map(n=>mesh.nodes[n]);
    for(let a=0;a<4;a++)for(let b=a+1;b<4;b++)max=Math.max(max,Math.hypot(p[a][0]-p[b][0],p[a][1]-p[b][1],p[a][2]-p[b][2]));}
  meshSizeCache.set(mesh,max);return max;
}
function solidModelSize(){
  if(!mesh)return 0;
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(const p of mesh.nodes)for(let k=0;k<3;k++){if(p[k]<lo[k])lo[k]=p[k];if(p[k]>hi[k])hi[k]=p[k];}
  return {diagonal:Math.hypot(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2]),extent:hi.map((v,k)=>v-lo[k])};
}
// volumes: ids to inspect (default: every volume of the mesh)
function solidVolumeMaterials(volumes=(mesh?.volumes||[]).map(v=>String(v.id))){
  const found=new Map();let unassigned=0;
  for(const id of volumes){const m=materials.find(x=>x.id===volumeMaterials[id]);if(m)found.set(m.id,m);else unassigned++;}
  return {list:[...found.values()],unassigned};
}
function solidBaseChecks({safety=false,volumes,uses}={}){
  const out=[];
  if(!mesh){out.push({...finding('error','solid.mesh','请先在“计算”页生成四面体网格。'),target:{page:'calculation',focus:'solid3dMesh'}});return {out,mats:[]};}
  if(!meshRefinementsMatch())out.push({...finding('error','solid.meshRefinements',LOCAL_MESH_STALE_MESSAGE),target:{page:'calculation',focus:'solid3dMesh'}});
  if(!guidesMatchMesh())out.push({...finding('error','solid.guides','几何边界条件已更改，请重新生成网格。'),target:{page:'calculation',focus:'solid3dMesh'}});
  const {list,unassigned}=solidVolumeMaterials(volumes);
  out.push(...Rules.checkStatic({dimension:3,structureRegions:mesh.volumes.length,unassignedRegions:unassigned,restraints:solidRestraints(),
    loads:solidLoadCount(),materials:uses?[]:list,safety}));
  if(uses)for(const m of list)out.push(...Rules.checkMaterial(m,{uses}));
  return {out,mats:list};
}
function collectSolidPreflight(which){
  if(which==='calculation')return solidBaseChecks({safety:true}).out;
  if(which==='deformation'){
    const {out}=solidBaseChecks();
    if(!mesh)return out;
    const cards=[...solidDeformationMaterials()];
    const solver=solidDeformationSolver(cards.map(([,{card}])=>card));
    const finite=$('solid3dDeformationFinite').checked&&solver==='calculix';
    for(const [id,{card,linked}] of cards){
      const m=materials.find(x=>x.id===id);
      if(!linked)out.push({...finding('tip','solid.deformation.default',`${m?.name||id}：没有关联损伤变形材料卡，按默认 J2 塑性（屈服 250 MPa）计算。请在损伤变形材料库中为它建卡并关联。`),target:{page:'deformation-library'}});
      out.push(...Rules.checkDeformationCard(m,card,{dimension:3,solver:card.model==='phaseField'?'calculix':undefined,finiteStrain:finite,meshSize:solidMeshSize(),modelSize:solidModelSize().diagonal}));
      if(solver==='aster'&&card.model!=='mazars')out.push(finding('error','solid.deformation.aster',`${m?.name||id}：已有体域使用 Mazars（Code_Aster），所有体域都必须使用 Mazars 材料卡。`));
      if(solver==='oofem'&&card.model!=='crackBand')out.push(finding('error','solid.deformation.oofem',`${m?.name||id}：已有体域使用裂带断裂（OOFEM），所有体域都必须使用裂带材料卡。`));
      if(solver==='opencourant'&&card.model!=='opencourant')out.push(finding('error','solid.deformation.opencourant',`${m?.name||id}：已有体域使用 OpenCourant 本构，所有体域都必须使用 OpenCourant 本构卡。`));
      if(card.model==='opencourant'&&!(Number(m?.density)>0))out.push(finding('error','solid.deformation.density',`${m?.name||id}：OpenCourant 显式准静态计算需要材料密度。`));
      if(card.model==='phaseField')out.push(finding('error','solid.deformation.phase',`${m?.name||id}：AT2 相场断裂只用于二维（PhAST）；三维请关联 Mazars 或裂带材料卡。`));
    }
    return out;
  }
  if(which==='blast'){
    const snap=blastPanel?.snapshot()||{form:{},roles:{}};
    const roleOf=id=>snap.roles?.[id]||'rock';
    const rocks=(mesh?.volumes||[]).map(v=>String(v.id)).filter(id=>roleOf(id)==='rock');
    const {out,mats}=solidBaseChecks({volumes:rocks,uses:['stiffness','density']});
    // External loads are optional in blast runs; a blast source loads the rock.
    for(let i=out.length-1;i>=0;i--)if(out[i].code==='static.loads')out.splice(i,1);
    if(!mesh)return out;
    if(!rocks.length)out.push(finding('error','solid.blast.rock','至少需要一个“岩体”体域。'));
    const source=snap.form?.solid3dBlastSource;
    if(source==='pressure'&&!snap.wallFaces?.length)out.push({...finding('error','solid.blast.wall','孔壁压力模式需要在视窗中点选孔壁面，再点击“把选中面设为孔壁”。'),target:{page:'blast',focus:'solid3dBlastAddWall'}});
    if(source==='jwl'&&!Object.values(snap.roles||{}).includes('charge'))out.push(finding('error','solid.blast.charge','JWL 模式需要把装药所在体域设为“装药（JWL）”。'));
    // Multi-hole and delayed blasting.
    if(source==='pressure')(snap.extraHoles||[]).forEach((hole,k)=>{
      if(!hole.surfaces?.length)out.push({...finding('error','solid.blast.hole',`炮孔 ${k+2} 还没有孔壁面：在视窗点选孔壁面后点击该炮孔的“加入选中面”，或删除此炮孔。`),target:{page:'blast',focus:'solid3dBlastHoles'}});
    });
    const end3=Number(snap.form?.solid3dBlastEnd);
    const delays=source==='pressure'?[Number(snap.form?.solid3dBlastDelay)||0,...(snap.extraHoles||[]).map(h=>Number(h.delay)||0)]
      :Object.entries(snap.chargeSettings||{}).filter(([id])=>roleOf(id)==='charge').map(([,c])=>c.delay===''||c.delay==null?Number(snap.form?.solid3dBlastDetTime)||0:Number(c.delay));
    const latest=Math.max(0,...delays.filter(Number.isFinite));
    if(end3>0&&latest>=end3)out.push({...finding('error','solid.blast.delay',`最晚起爆时间 ${latest} μs 不早于计算时长 ${end3} μs，该炮孔不会起爆。请加长计算时长或减小延时。`),target:{page:'blast',focus:'solid3dBlastEnd'}});
    if(!snap.absorbFaces?.length)out.push({...finding('tip','solid.blast.absorb','没有设置吸收边界，外边界会反射应力波；模拟无限岩体时请把外表面设为吸收边界。'),target:{page:'blast',focus:'solid3dBlastAddAbsorb'}});
    for(const m of mats){
      const card=(typeof blastMaterialLibrary!=='undefined'?blastMaterialLibrary:[]).find(c=>c.id===m.blastMaterialId)?.card;
      const law=card?card.model:m.blastConstitutive?.law===3?'jh2':m.blastConstitutive?.law===6?'mc':'elastic';
      out.push(...Rules.checkBlastMaterial(m,law).filter(f=>!f.code.startsWith('material.')));
      if(law==='mc')out.push({...finding('error','solid.blast.mc',`${m.name}：Mohr–Coulomb 仅用于二维平面应变，三维请在爆破库关联 Drucker–Prager 等材料卡。`),target:{page:'blast-library'}});
    }
    const end=Number(snap.form?.solid3dBlastEnd)*1e-6,size=solidModelSize();
    const wave=Math.max(...mats.map(m=>Math.sqrt(Number(m.elasticModulus)*1e9/Number(m.density))).filter(Number.isFinite),0);
    if(end>0&&wave>0&&size.diagonal>0&&end<0.5*size.diagonal/wave)out.push({...finding('tip','solid.blast.duration',`计算时长 ${(end*1e6).toFixed(0)} μs 短于应力波穿过模型半程的时间（约 ${(0.5*size.diagonal/wave*1e6).toFixed(0)} μs），远处的响应尚未出现。`),target:{page:'blast',focus:'solid3dBlastEnd'}});
    return out;
  }
  if(which==='dynamics'){
    const snap=dynamicsPanel?.snapshot()||{form:{}};
    const analysis=snap.form.solid3dDynAnalysis||'modal';
    const {list,unassigned}=solidVolumeMaterials();
    const out=[];
    let settings={};try{settings=dynamicsPanel.readSettings();}
    catch(error){out.push(finding('error','solid.dynamics.settings',error.message));}
    if(mesh&&!meshRefinementsMatch())out.push({...finding('error','solid.meshRefinements',LOCAL_MESH_STALE_MESSAGE),target:{page:'calculation',focus:'solid3dMesh'}});
    if(mesh&&!guidesMatchMesh())out.push({...finding('error','solid.guides','几何边界条件已更改，请重新生成网格。'),target:{page:'calculation',focus:'solid3dMesh'}});
    const wave=Math.max(0,...list.map(m=>Math.sqrt(Number(m.elasticModulus)*1e9/Number(m.density))).filter(Number.isFinite));
    const run=dynamicsPanel?.run();
    const parts=dynamicsPanel.partCount();
    out.push(...Rules.checkDynamics({dimension:3,analysis,settings,materials:list,unassigned,restraints:solidRestraints().any,loads:solidLoadCount(),parts,
      velocities:Object.values(snap.velocities||{}),minEdge:mesh?solidMeshSize()/3:0,waveSpeed:wave,mesh:Boolean(mesh),
      firstFrequency:run?.analysis==='modal'?run.modes?.find(m=>!m.rigid)?.frequency||0:0}));
    return out;
  }
  if(which==='fsi'){
    const ctx=fsiPanel?.context()||{};
    const s=ctx.settings||{},roles=ctx.roles||{};
    const roleOf=id=>roles[id]||(volumeMaterials[id]?'solid':'fluid');
    const ids=(mesh?.volumes||[]).map(v=>String(v.id));
    const solids=ids.filter(id=>roleOf(id)==='solid');
    const {out,mats}=solidBaseChecks({volumes:solids,uses:['stiffness',...(s.engine==='sph'||s.analysis==='transient'?['density']:[])]});
    // Fluid loads drive the structure, and the FSI rules report missing restraints themselves.
    for(let i=out.length-1;i>=0;i--)if(['static.loads','static.regions'].includes(out[i].code)||out[i].code.startsWith('static.restraint'))out.splice(i,1);
    if(!mesh)return out;
    if(!ids.some(id=>roleOf(id)==='fluid'))out.push(finding('error','solid.fsi.fluid','请至少把一个体域设为“流体”。'));
    if(!solids.length)out.push(finding('error','solid.fsi.solid','请至少把一个体域设为“结构”。'));
    const faces=Object.values(ctx.faces||{});
    const count=kind=>faces.filter(f=>f.kind===kind).length;
    const speeds=faces.filter(f=>['inlet','farfield'].includes(f.kind)).map(f=>Number(f.velocity)||0);
    const g=Math.hypot(...(s.gravity||[0,0,0])),v0=Math.hypot(...(s.initialVelocity||[0,0,0]));
    const size=solidModelSize(),fluidTets=mesh.tets.filter((_,i)=>roleOf(String(mesh.tetVolumes[i]))==='fluid').length;
    const fluidVolume=size.extent.reduce((a,b)=>a*b,1)*(fluidTets/Math.max(1,mesh.tets.length));
    const height=Math.min(...size.extent.filter(v=>v>0));
    out.push(...Rules.checkFsi({dimension:3,engine:s.engine,analysis:s.analysis,turbulence:s.turbulence,fluid:ctx.fluid,
      speed:s.engine==='sph'?v0:(speeds.length?Math.max(...speeds):0),length:height,referencePressure:s.referencePressure,
      inlets:count('inlet'),outlets:count('outlet'),farfields:count('farfield'),
      solidDensity:Math.min(...mats.map(m=>Number(m.density)).filter(v=>v>0),Infinity),relaxation:s.relaxation,relaxationFactor:s.relaxationFactor,
      timeStep:s.timeStep,steps:s.steps,cellSize:fluidTets?Math.cbrt(fluidVolume/fluidTets)*1.5:0,hasRestraints:solidRestraints().any,
      gravity:g,hasVoid:ids.some(id=>roleOf(id)==='void'),soundSpeed:s.soundSpeed,characteristic:Math.max(v0,Math.sqrt(2*g*height)),
      stiffStructure:mats.some(m=>Number(m.elasticModulus)>=20)&&s.massScaling!=='off'}));
    if(s.engine==='sph'&&fluidTets>250000)out.push(finding('error','solid.fsi.particles',`流体体域有 ${fluidTets.toLocaleString()} 个四面体，超过 SPH 粒子上限 250,000，请增大网格尺寸。`));
    return out;
  }
  if(which==='thermo'){
    const out=[];
    const ctxData=thermoPanel?.context()||{};
    const settings=thermoPanel?.rawSettings?thermoPanel.rawSettings():{};
    try{thermoPanel.readSettings();}
    catch(error){out.push(finding('error','solid.thermo.settings',error.message));}
    const {list,unassigned}=solidVolumeMaterials();
    if(mesh&&!meshRefinementsMatch())out.push({...finding('error','solid.meshRefinements',LOCAL_MESH_STALE_MESSAGE),target:{page:'calculation',focus:'solid3dMesh'}});
    if(mesh&&!guidesMatchMesh())out.push({...finding('error','solid.guides','几何边界条件已更改，请重新生成网格。'),target:{page:'calculation',focus:'solid3dMesh'}});
    out.push(...Rules.checkThermo({dimension:3,settings,materials:list,unassigned,restraints:solidRestraints().any,
      boundaries:Object.values(ctxData.faces||{}),mesh:Boolean(mesh)}));
    return out;
  }
  if(which==='study'){
    const out=[];
    if(!mesh)return [{...finding('error','solid.mesh','请先在“计算”页生成四面体网格。'),target:{page:'calculation',focus:'solid3dMesh'}}];
    if(!meshRefinementsMatch())out.push({...finding('error','solid.meshRefinements',LOCAL_MESH_STALE_MESSAGE),target:{page:'calculation',focus:'solid3dMesh'}});
    if(!guidesMatchMesh())out.push({...finding('error','solid.guides','几何边界条件已更改，请重新生成网格。'),target:{page:'calculation',focus:'solid3dMesh'}});
    const {list,unassigned}=solidVolumeMaterials();
    if(unassigned)out.push({level:'error',code:'study-material',zh:`${unassigned} 个体域没有材料。`,en:`${unassigned} volume(s) have no material.`,target:{page:'calculation'}});
    const {mechanical,findings}=studyPanel.preflight({hasLoads:solidLoadCount()>0,hasSupports:solidRestraints().any,meshSize:solidMeshSize()});
    if(mechanical)for(const m of list)out.push(...Rules.checkMaterial(m,{uses:['stiffness']}));
    return [...out,...findings];
  }
  return [];
}
const PREFLIGHT_HOSTS={study:'solid3dStudyPreflight',calculation:'solid3dPreflight',deformation:'solid3dDeformationPreflight',blast:'solid3dBlastPreflight',fsi:'solid3dFsiPreflight',dynamics:'solid3dDynamicsPreflight',thermo:'solid3dThermoPreflight'};
function refreshSolidPreflight(){
  const id=PREFLIGHT_HOSTS[stage];
  if(!id||$('solid3dPage').hidden||!window.Preflight)return;
  let findings;
  try{findings=collectSolidPreflight(stage);}catch(error){findings=[finding('warning','preflight.internal','检查未完成：'+error.message)];}
  window.Preflight.render($(id),findings);
}
if(window.Preflight){
  window.Preflight.watch(document.querySelector('#solid3dPage .solid3d-panel'),refreshSolidPreflight);
  for(const [which,button] of [['calculation','solid3dSolve'],['deformation','solid3dRunDeformation'],['blast','solid3dRunBlast'],['fsi','solid3dRunFsi'],['dynamics','solid3dRunDynamics'],['thermo','solid3dRunThermo'],['study','solid3dStudyRun']])
    window.Preflight.guardButton($(button),()=>collectSolidPreflight(which),'solid3d-'+which,$(PREFLIGHT_HOSTS[which]));
  window.addEventListener('tensora-solid3d-show',()=>setTimeout(refreshSolidPreflight,0));
  window.addEventListener('tensora-thermo-materials-changed',()=>{if(stage==='thermo')refreshSolidPreflight();});
  document.querySelector('#solid3dPage .solid3d-panel').addEventListener('click',()=>setTimeout(refreshSolidPreflight,300));
}
window.tensoraSolid3d={
  loadModelData,importStep,modelByteLimit:SOLID_MODEL_BYTES_LIMIT,
  refreshSketchRegions,
  snapshot:({compact=false}={})=>{
    const model=modelSnapshot();
    return {...structuredClone({...model,cad}),result:compact||!result?.elementData?structuredClone(result):solidResultSnapshot(model,result)};
  },
  hasResult:page=>Boolean({results:()=>result,'deformation-results':()=>deformationRun,'blast-results':()=>blastPanel?.hasRun(),'fsi-results':()=>fsiPanel?.hasRun(),'dynamics-results':()=>dynamicsPanel?.hasRun(),'thermo-results':()=>thermoPanel?.hasRun()}[page]?.()),
  // Counts for the progress row of the workspace.
  summary(){
    const loads=conditions.filter(c=>!['fixed','fixedNode'].includes(c.type)).length+restraintGuides.filter(g=>g.load).length;
    return {shapes:shapes.length+(stepBase64?1:0),volumes:mesh?.volumes?.length||cad?.volumes?.length||0,
      unassigned:mesh?mesh.volumes.filter(v=>!materials.some(m=>m.id===volumeMaterials[v.id])).length:0,
      fixed:conditions.length+restraintGuides.length-loads,loads,elements:mesh?.tets?.length||0,stale:Boolean(mesh)&&!meshRefinementsMatch(),result:Boolean(result)};
  },
  cameraDirection:()=>camera.position.clone().sub(controls.target).normalize().toArray(),setView
};
if(!$('solid3dPage').hidden)window.dispatchEvent(new CustomEvent('tensora-solid3d-show',{detail:{page:$('solid3dPage').dataset.page}}));
