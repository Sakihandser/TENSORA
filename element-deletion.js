// Distorted-element deletion settings shared by the browser (window.ElementDeletion)
// and Node. TENSORA only validates the thresholds and writes them into OpenCourant
// cards; the deletion itself is done by the unmodified Engine:
//   /PROP/SOLID line 3  vdef_min / vdef_max / ASP_max  (geometric criteria, sgeodel3.F)
//   /DT/BRICK/DEL Tsca Tmin                            (element time step below Tmin)
//   /NEGVOL/DEL                                         (inverted elements)
// For the plane-strain slab every brick keeps its thickness, so the volume ratio of a
// slab cell is its area ratio. The slab thickness inflates the brick aspect ratio,
// so the aspect criterion is offered for tetrahedral (3D) meshes only.
(function(root){
  'use strict';
  const DEFAULTS=Object.freeze({minVolumeRatio:0.1,maxVolumeRatio:0,maxAspectRatio:0,minTimeStep:0});
  const finite=(value,name)=>{const n=Number(value);if(!Number.isFinite(n))throw new Error(`${name} 必须为有限数值`);return n;};

  // raw: {minVolumeRatio, maxVolumeRatio, maxAspectRatio, minTimeStep}; options.aspect=false drops the
  // aspect criterion (2D slab), options.minTimeStep=false drops the element-step criterion.
  function normalize(raw={},options={}){
    const src=raw&&typeof raw==='object'?raw:{};
    const out={
      minVolumeRatio:finite(src.minVolumeRatio??DEFAULTS.minVolumeRatio,'畸变删除体积比'),
      maxVolumeRatio:finite(src.maxVolumeRatio??DEFAULTS.maxVolumeRatio,'畸变删除最大体积比'),
      maxAspectRatio:options.aspect===false?0:finite(src.maxAspectRatio??DEFAULTS.maxAspectRatio,'畸变删除最大长宽比'),
      minTimeStep:options.minTimeStep===false?0:finite(src.minTimeStep??DEFAULTS.minTimeStep,'删除单元的最小时间步')
    };
    if(!(out.minVolumeRatio>0&&out.minVolumeRatio<1))throw new Error('畸变删除体积比须大于 0 且小于 1');
    if(out.maxVolumeRatio!==0&&!(out.maxVolumeRatio>1))throw new Error('畸变删除最大体积比须为 0（不启用）或大于 1');
    if(out.maxAspectRatio!==0&&!(out.maxAspectRatio>1))throw new Error('畸变删除最大长宽比须为 0（不启用）或大于 1');
    if(out.minTimeStep<0)throw new Error('删除单元的最小时间步不能为负');
    return out;
  }

  // OpenCourant aspect ratio of a TET4 (engine sgeodel3.F with s4deri3.F):
  // 1.24·√3·√(V/h³), h = smallest altitude (1/max|∇N|). A regular tetrahedron gives ≈ 1.
  function tetAspectRatio(p){
    const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
    const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    const e1=sub(p[1],p[0]),e2=sub(p[2],p[0]),e3=sub(p[3],p[0]),c=cross(e1,e2);
    const volume=Math.abs(c[0]*e3[0]+c[1]*e3[1]+c[2]*e3[2])/6;
    if(!(volume>0))return Infinity;
    let maxArea=0;
    for(const [a,b,d] of [[0,1,2],[0,1,3],[0,2,3],[1,2,3]]){const n=cross(sub(p[b],p[a]),sub(p[d],p[a]));maxArea=Math.max(maxArea,Math.hypot(...n)/2);}
    const h=3*volume/maxArea;
    return 1.24*Math.sqrt(3)*Math.sqrt(volume/(h*h*h));
  }
  function maxTetAspectRatio(nodes,tets,include=()=>true){
    let max=0;
    tets.forEach((tet,i)=>{if(tet&&include(i))max=Math.max(max,tetAspectRatio(tet.map(n=>nodes[n])));});
    return max;
  }
  // An aspect threshold at or below the initial mesh quality would delete sound
  // elements on the first cycle.
  function checkAspect(threshold,initialMax){
    if(threshold>0&&initialMax>0&&threshold<=initialMax*1.05)
      throw new Error(`最大长宽比阈值 ${threshold} 须大于网格初始最大长宽比 ${initialMax.toPrecision(3)}（建议取其 2 倍以上），否则计算开始即删除正常单元`);
  }
  // /PROP/SOLID line 3: deltaT_min, vdef_min, vdef_max, ASP_max, COL_min.
  function propValues(d){
    if(!d)return [0,0,0,0,0];
    return [0,d.minVolumeRatio,d.maxVolumeRatio||0,d.maxAspectRatio||0,0];
  }
  // Solids deleted per criterion, read from the Engine listing (.out). Element ids
  // are counted once per criterion.
  const REASONS=[['minVolume',/DELETED BY MINIMUM VOLUME RATIO/],['maxVolume',/DELETED BY MAXIMUM VOLUME RATIO/],
    ['aspect',/DELETED BY MAXIMUM ASPECT RATIO/],['collapse',/DELETED BY MINIMUM COLLAPSE RATIO/]];
  function deletionReasons(text){
    const ids=Object.fromEntries(['minVolume','maxVolume','aspect','collapse','timeStep','negativeVolume'].map(k=>[k,new Set()]));
    const lines=String(text||'').split(/\r?\n/);
    for(let i=0;i<lines.length;i++){
      const line=lines[i];
      const block=REASONS.find(([,pattern])=>pattern.test(line));
      if(block){
        for(let j=i+1;j<lines.length;j++){
          const hit=lines[j].match(/^\s*(\d+)\s+[-+0-9.Ee]+\s*$/);
          if(hit)ids[block[0]].add(hit[1]);else if(lines[j].trim()||j>i+1)break;
        }
        continue;
      }
      let hit=line.match(/-- DELETE SOLID ELEMENTS\s+(\d+)/);if(hit){ids.timeStep.add(hit[1]);continue;}
      hit=line.match(/ZERO OR NEGATIVE VOLUME : DELETE 3D-ELEMENT NB\s*(\d+)/);if(hit)ids.negativeVolume.add(hit[1]);
    }
    return Object.fromEntries(Object.entries(ids).map(([k,set])=>[k,set.size]));
  }
  // "最小体积比 3 · 单元时间步 2" style summary of nonzero counts.
  const REASON_LABELS={minVolume:'最小体积比',maxVolume:'最大体积比',aspect:'最大长宽比',collapse:'最小塌缩比',timeStep:'单元时间步过小',negativeVolume:'负体积'};
  function describeReasons(counts){
    return Object.entries(counts||{}).filter(([,n])=>n>0).map(([k,n])=>`${REASON_LABELS[k]} ${n}`).join(' · ');
  }
  const api={DEFAULTS,normalize,tetAspectRatio,maxTetAspectRatio,checkAspect,propValues,deletionReasons,describeReasons,REASON_LABELS};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ElementDeletion=api;
})(typeof window!=='undefined'?window:globalThis);
