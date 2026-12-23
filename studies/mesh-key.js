'use strict';
// Fingerprint of a neutral model's mesh. Runs of different modules can exchange
// nodal fields only when their fingerprints match.
const {createHash}=require('node:crypto');

function meshKey(m){
  const hash=createHash('sha1');
  const coords=new Float64Array(m.coords.length*3);
  m.coords.forEach((p,i)=>{for(let d=0;d<3;d++)coords[i*3+d]=Number(p[d])||0;});
  hash.update(Buffer.from(coords.buffer));
  // Modules may orient the same element differently, so only its node set counts.
  const width=m.elements[0]?.length||0,conn=new Int32Array(m.elements.length*width);
  m.elements.forEach((e,i)=>{const ids=[...e].sort((a,b)=>a-b);for(let k=0;k<width;k++)conn[i*width+k]=ids[k];});
  hash.update(Buffer.from(conn.buffer));
  return hash.digest('hex').slice(0,16);
}

// The field order follows the source mesh. A matching node count alone is
// insufficient, even when the coordinates coincide but connectivity differs.
function sameMesh(model,summary){
  if(summary.dimension!==model.dimension)return false;
  const n=model.coords.length;
  const slab=model.dimension===2&&summary.analysis==='explicit'&&summary.geometry?.trianglesPerCell===2;
  if(!Number.isSafeInteger(summary.nodeCount)||(slab?summary.nodeCount<n:summary.nodeCount!==n))return false;
  const key=model.meshKey||meshKey(model);
  if(summary.meshKey)return summary.meshKey===key;
  // Legacy 2D results include the original triangles. Older 3D or subdivided
  // explicit results do not carry enough information to verify the source.
  const {nodes,triangles}=summary.geometry||{};
  return model.dimension===2&&!slab&&Array.isArray(nodes)&&nodes.length===n&&
    Array.isArray(triangles)&&triangles.length===model.elements.length&&
    nodes.every(p=>Array.isArray(p)&&p.length>=2&&p.every(Number.isFinite))&&
    triangles.every(t=>Array.isArray(t)&&t.length===3&&t.every(Number.isSafeInteger))&&
    meshKey({coords:nodes,elements:triangles})===key;
}

module.exports={meshKey,sameMesh};
