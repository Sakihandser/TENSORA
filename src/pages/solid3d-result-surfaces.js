import * as THREE from '../vendor/three/three.module.js';

const erosionSurfaces=new WeakMap();
const tetFaces=[[1,2,3],[0,3,2],[0,1,3],[0,2,1]];
const faceKey=tri=>tri.slice().sort((a,b)=>a-b).join(',');

// A face belongs to the current surface iff exactly one visible live tet owns it.
export function liveTetSurfaces(mesh,deletion,hiddenVolumes){
  if(!deletion)return mesh.surfaces;
  let cached=erosionSurfaces.get(mesh);
  if(!cached){
    const cadFaces=new Map();
    for(const surface of mesh.surfaces)for(const tri of surface.triangles)cadFaces.set(faceKey(tri),surface.id);
    cached={cadFaces};erosionSurfaces.set(mesh,cached);
  }
  const hiddenKey=[...hiddenVolumes].sort().join(',');
  if(cached.first===deletion.first&&cached.count===deletion.count&&cached.hiddenKey===hiddenKey)return cached.surfaces;
  const boundary=new Map();
  mesh.tets.forEach((tet,i)=>{
    const volume=String(mesh.tetVolumes?.[i]??'0');
    if(deletion.isDeleted(i)||hiddenVolumes.has(volume))return;
    for(const face of tetFaces){
      const tri=face.map(k=>tet[k]),key=faceKey(tri);
      if(!boundary.delete(key))boundary.set(key,{tri,volume});
    }
  });
  const groups=new Map();
  for(const [key,{tri,volume}] of boundary){
    const id=cached.cadFaces.get(key)??`erosion-${volume}`;
    if(!groups.has(id))groups.set(id,{id,triangles:[],triangleVolumes:[]});
    const group=groups.get(id);group.triangles.push(tri);group.triangleVolumes.push(volume);
  }
  Object.assign(cached,{first:deletion.first,count:deletion.count,hiddenKey,surfaces:[...groups.values()]});
  return cached.surfaces;
}

// Three.js uses these same relative morph targets for GPU drawing and ray picking.
// sin(angle + phase) = sin(angle) cos(phase) + cos(angle) sin(phase).
export function prepareModeSurface(object,triangles,indices,frame,harmonic,scale){
  const count=indices.length*9;
  const targets=Array.from({length:harmonic?3:1},()=>new Float32Array(count));
  const phases=[frame.fields.phx,frame.fields.phy,frame.fields.phz];
  let cursor=0,maxAmplitude=0;
  for(const index of indices){
    for(const id of triangles[index]){
      let norm2=0;
      for(let axis=0;axis<3;axis++){
        const amplitude=frame.displacementVector[id*3+axis];
        targets[0][cursor]=amplitude;
        norm2+=amplitude*amplitude;
        if(harmonic){
          const phi=(phases[axis]?.[id]||0)*Math.PI/180;
          targets[1][cursor]=amplitude*Math.cos(phi);
          targets[2][cursor]=amplitude*Math.sin(phi);
        }
        cursor++;
      }
      maxAmplitude=Math.max(maxAmplitude,norm2);
    }
  }
  const geometry=object.geometry;
  geometry.computeBoundingBox();
  const margin=Math.sqrt(maxAmplitude)*scale;
  geometry.boundingBox.expandByScalar(margin);
  geometry.boundingSphere=geometry.boundingBox.getBoundingSphere(new THREE.Sphere());
  geometry.morphTargetsRelative=true;
  geometry.morphAttributes.position=targets.map(values=>new THREE.BufferAttribute(values,3));
  object.updateMorphTargets();
  object.material.flatShading=true;
}

export function prepareCycleColors(object,triangles,indices,entry){
  if(!entry)return;
  const coefficients=new Float32Array(indices.length*9);
  let k=0;
  for(const face of indices)for(const node of triangles[face]){
    for(let d=0;d<3;d++)coefficients[k++]=entry.data[node*3+d];
  }
  object.geometry.setAttribute('cycleCoefficients',new THREE.BufferAttribute(coefficients,3));
  const uniforms={cycleKind:{value:0},cycleAngle:{value:0}};
  object.userData.cycleColors={uniforms,kind:entry.kind};
  object.material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader='attribute vec3 cycleCoefficients; uniform float cycleKind; uniform float cycleAngle;\n'
      +dynamicsCycleShader+'\n'+shader.vertexShader.replace('#include <color_vertex>',`#include <color_vertex>
        if(cycleKind>0.5){
          vec3 rgb=cycleColor(cycleCoefficients,cycleKind,cycleAngle);
          vColor.rgb=mix(rgb/12.92,pow((rgb+0.055)/1.055,vec3(2.4)),step(vec3(.04045),rgb));
        }`);
  };
}

export function setModeInfluences(objects,scale,angle){
  for(const object of objects){
    const colors=object.userData.cycleColors;
    if(colors){
      colors.uniforms.cycleKind.value=angle==null?0:colors.kind;
      colors.uniforms.cycleAngle.value=angle||0;
    }
    const weights=object.morphTargetInfluences;
    weights[0]=angle==null?scale:0;
    if(weights.length===3){
      weights[1]=angle==null?0:scale*Math.sin(angle);
      weights[2]=angle==null?0:scale*Math.cos(angle);
    }
  }
}

// Mesh membership and role visibility are unchanged when only the frame changes.
// Update existing GPU attributes so material, index mapping and picking survive.
export function updateFrameSurface(record,{nodes,values,min,max,scale,displacement,flowNodes,flowField,stressField,particles,colorAt}){
  const {object,indices,roles,surface}=record,geometry=object.geometry;
  const position=geometry.attributes.position,color=geometry.attributes.color,tint=new THREE.Color();
  let vertex=0;
  for(let face=0;face<indices.length;face++){
    const role=roles[face],fluid=role==='fluid';
    const active=!role||((!flowField||particles||fluid)&&(!stressField||role==='solid'));
    for(const id of surface.triangles[indices[face]]){
      const p=nodes[id];
      for(let axis=0;axis<3;axis++){
        const delta=flowNodes&&fluid?flowNodes[id][axis]-p[axis]:displacement?.[3*id+axis]||0;
        position.array[vertex*3+axis]=p[axis]+scale*delta;
      }
      colorAt(active?values[id]:NaN,min,max,tint);
      color.setXYZ(vertex,tint.r,tint.g,tint.b);
      vertex++;
    }
  }
  position.needsUpdate=color.needsUpdate=true;
  geometry.computeBoundingSphere();
  geometry.boundingBox=null;
}
