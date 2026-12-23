// Turns the curves of a CAD drawing (cad-import.js on the server) into the nodes and curves of
// the 2D sketch: units, position, joined end points, duplicate and overlapping lines.
(function(root){
  'use strict';
  // DXF $INSUNITS codes and the units offered in the import dialog, in metres.
  const UNIT_FACTORS={mm:.001,cm:.01,m:1,in:.0254,ft:.3048};
  const UNIT_CODES={1:'in',2:'ft',4:'mm',5:'cm',6:'m'};
  const MIN_COORD=1e-6;   // sketch coordinates are stored to 1e-6 m
  const drawingUnit=data=>UNIT_CODES[data.units]||(data.units===0?(data.metric===false?'in':'mm'):null);

  const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  function arcOf(a,m,b){
    const d=2*((m[0]-a[0])*(b[1]-a[1])-(m[1]-a[1])*(b[0]-a[0])),size=Math.max(dist(a,m),dist(m,b));
    if(Math.abs(d)<=1e-12*size*size)return null;
    const s=p=>(p[0]-a[0])**2+(p[1]-a[1])**2,cx=a[0]+(s(m)*(b[1]-a[1])-s(b)*(m[1]-a[1]))/d,cy=a[1]+(s(b)*(m[0]-a[0])-s(m)*(b[0]-a[0]))/d;
    return Number.isFinite(cx+cy)?{cx,cy}:null;
  }
  function pointAt(type,p,t){
    const u=1-t,mix=w=>[0,1].map(k=>p.reduce((sum,q,i)=>sum+w[i]*q[k],0));
    if(type==='line')return lerp(p[0],p[1],t);
    if(type==='quadratic')return mix([u*u,2*u*t,t*t]);
    if(type==='cubic')return mix([u**3,3*u*u*t,3*u*t*t,t**3]);
    if(type==='ellipse'){const w=[u*u,2*Math.SQRT1_2*u*t,t*t],d=w[0]+w[1]+w[2];return mix(w.map(v=>v/d));}
    const c=arcOf(p[0],p[1],p[2]);
    if(!c)return mix([u*u,2*u*t,t*t]);
    const angle=q=>Math.atan2(q[1]-c.cy,q[0]-c.cx),pos=v=>((v%(2*Math.PI))+2*Math.PI)%(2*Math.PI);
    const a0=angle(p[0]),ccw=pos(angle(p[2])-a0),sweep=pos(angle(p[1])-a0)<=ccw?ccw:ccw-2*Math.PI,r=dist(p[0],[c.cx,c.cy]);
    return [c.cx+r*Math.cos(a0+sweep*t),c.cy+r*Math.sin(a0+sweep*t)];
  }
  const sample=(type,p,count=type==='line'?1:24)=>Array.from({length:count+1},(_,i)=>i===0?p[0]:i===count?p[p.length-1]:pointAt(type,p,i/count));
  function bounds(curves){
    const b=[Infinity,Infinity,-Infinity,-Infinity];
    for(const c of curves)for(const [x,y] of c.samples||(c.samples=sample(c.type,c.points))){b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],y);b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],y);}
    return Number.isFinite(b[0])?b:null;
  }

  // Lines on one straight line that cover each other are replaced by the pieces between their end points.
  function mergeOverlaps(curves,nodes,tolerance){
    const lines=curves.filter(c=>c.type==='line'),rest=curves.filter(c=>c.type!=='line'),out=[];let merged=0;
    const buckets=new Map();
    for(const c of lines){
      const [a,b]=[nodes[c.start],nodes[c.end]];
      let angle=Math.atan2(b[1]-a[1],b[0]-a[0]);if(angle<0)angle+=Math.PI;if(angle>=Math.PI-1e-3)angle-=Math.PI;
      const key=`${c.construction}:${Math.round(angle/2e-3)}`;
      if(!buckets.has(key))buckets.set(key,[]);
      buckets.get(key).push(c);
    }
    for(const group of buckets.values()){
      const parent=group.map((_,i)=>i),find=i=>{while(parent[i]!==i)i=parent[i]=parent[parent[i]];return i;};
      const boxes=group.map(c=>{const [a,b]=[nodes[c.start],nodes[c.end]];return [Math.min(a[0],b[0]),Math.max(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[1],b[1])];});
      const order=group.map((_,i)=>i).sort((i,j)=>boxes[i][0]-boxes[j][0]);
      for(let m=0;m<order.length;m++)for(let n=m+1;n<order.length;n++){
        const i=order[m],j=order[n];
        if(boxes[j][0]>boxes[i][1]+tolerance)break;
        if(boxes[j][2]>boxes[i][3]+tolerance||boxes[i][2]>boxes[j][3]+tolerance)continue;
        const long=dist(nodes[group[i].start],nodes[group[i].end])>=dist(nodes[group[j].start],nodes[group[j].end])?[i,j]:[j,i];
        const [a,b]=[nodes[group[long[0]].start],nodes[group[long[0]].end]],length=dist(a,b),dir=[(b[0]-a[0])/length,(b[1]-a[1])/length];
        const local=q=>[(q[0]-a[0])*dir[0]+(q[1]-a[1])*dir[1],Math.abs((q[1]-a[1])*dir[0]-(q[0]-a[0])*dir[1])];
        const [p,q]=[local(nodes[group[long[1]].start]),local(nodes[group[long[1]].end])];
        if(p[1]>tolerance||q[1]>tolerance)continue;
        if(Math.min(length,Math.max(p[0],q[0]))-Math.max(0,Math.min(p[0],q[0]))>tolerance)parent[find(i)]=find(j);
      }
      const clusters=new Map();
      group.forEach((c,i)=>{const r=find(i);if(!clusters.has(r))clusters.set(r,[]);clusters.get(r).push(c);});
      for(const cluster of clusters.values()){
        if(cluster.length===1){out.push(cluster[0]);continue;}
        const base=cluster.reduce((x,c)=>dist(nodes[c.start],nodes[c.end])>dist(nodes[x.start],nodes[x.end])?c:x),a=nodes[base.start],b=nodes[base.end],length=dist(a,b);
        const at=id=>((nodes[id][0]-a[0])*(b[0]-a[0])+(nodes[id][1]-a[1])*(b[1]-a[1]))/length;
        const stops=[...new Set(cluster.flatMap(c=>[c.start,c.end]))].map(id=>[at(id),id]).sort((x,y)=>x[0]-y[0]);
        const spans=cluster.map(c=>[at(c.start),at(c.end)].sort((x,y)=>x-y));let pieces=0;
        for(let i=1;i<stops.length;i++){
          const middle=(stops[i-1][0]+stops[i][0])/2;
          if(spans.some(([lo,hi])=>lo<=middle&&middle<=hi)){out.push({...base,start:stops[i-1][1],end:stops[i][1]});pieces++;}
        }
        merged+=Math.max(1,cluster.length-pieces);
      }
    }
    return {curves:[...out,...rest],merged};
  }

  // options: factor (m per drawing unit), layers (per layer 'outline' | 'construction' | 'skip'),
  // origin ('keep' | 'zero'), tolerance (m, end points closer than this are joined).
  function build(data,{factor=UNIT_FACTORS[drawingUnit(data)]||.001,layers,origin='keep',tolerance}={}){
    const curves=[];
    for(const [layer,auxiliary,type,...flat] of data.curves){
      const use=layers?.[layer]||'auto';
      if(use==='skip')continue;
      const points=[];for(let i=0;i<flat.length;i+=2)points.push([flat[i]*factor,flat[i+1]*factor]);
      curves.push({type,points,construction:use==='construction'||(use==='auto'&&Boolean(auxiliary))});
    }
    const outline=curves.filter(c=>!c.construction),box=bounds(outline)||bounds(curves);
    if(!box)return {nodes:[],used:new Set(),curves:[],bounds:null,size:[0,0],tolerance:MIN_COORD*2,open:[],joined:0,merged:0,dropped:0};
    const shift=origin==='zero'?[-box[0],-box[1]]:[0,0],size=[box[2]-box[0],box[3]-box[1]];
    const tol=Math.max(MIN_COORD*2,tolerance||Math.min(1e-4,Math.max(...size)*1e-5));
    const move=p=>[p[0]+shift[0],p[1]+shift[1]];
    const nodes=[],grid=new Map();let joined=0,dropped=0;
    const node=p=>{
      const gx=Math.floor(p[0]/tol),gy=Math.floor(p[1]/tol);let best=-1,near=tol;
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const id of grid.get(`${gx+i}:${gy+j}`)||[]){const d=dist(nodes[id],p);if(d<=near){near=d;best=id;}}
      if(best>=0){if(near>MIN_COORD)joined++;return best;}
      const key=`${gx}:${gy}`;if(!grid.has(key))grid.set(key,[]);
      grid.get(key).push(nodes.length);nodes.push(p);return nodes.length-1;
    };
    let kept=[];const seen=new Set();
    // Outlines first, so that auxiliary lines attach to them.
    for(const c of [...outline,...curves.filter(c=>c.construction)]){
      const p=c.points.map(move),long=sample(c.type,p,c.type==='line'?1:8).reduce((sum,q,i,all)=>i?sum+dist(q,all[i-1]):0,0);
      if(long<=tol){dropped++;continue;}
      const start=node(p[0]),end=node(p[p.length-1]);
      if(start===end){dropped++;continue;}
      // Curves with equal end points and midpoint can have opposite bends.
      const keyPoints=start<end?p:p.slice().reverse();
      const key=[Math.min(start,end),Math.max(start,end),c.type,...keyPoints.slice(1,-1).flat().map(v=>Math.round(v/tol))].join(':');
      if(seen.has(key)){dropped++;continue;}
      seen.add(key);
      kept.push({type:c.type,construction:c.construction,start,end,controls:p.slice(1,-1)});
    }
    const overlap=mergeOverlaps(kept,nodes,tol);kept=overlap.curves;
    for(const c of kept){c.points=[nodes[c.start],...c.controls,nodes[c.end]];c.samples=sample(c.type,c.points);}
    // Ends that touch nothing: gaps in the outline.
    const degree=new Array(nodes.length).fill(0);
    for(const c of kept)if(!c.construction){degree[c.start]++;degree[c.end]++;}
    const near=(q,c)=>c.samples.some((b,i)=>{if(!i)return false;const a=c.samples[i-1],l2=(b[0]-a[0])**2+(b[1]-a[1])**2,t=l2?Math.max(0,Math.min(1,((q[0]-a[0])*(b[0]-a[0])+(q[1]-a[1])*(b[1]-a[1]))/l2)):0;return dist(q,lerp(a,b,t))<=Math.max(tol,c.type==='line'?0:Math.sqrt(l2)*.02);});
    let open=degree.flatMap((n,i)=>n===1?[i]:[]);
    if(open.length<=600)open=open.filter(i=>!kept.some(c=>!c.construction&&c.start!==i&&c.end!==i&&near(nodes[i],c)));
    const used=new Set(kept.flatMap(c=>[c.start,c.end]));
    return {nodes,used,curves:kept,bounds:bounds(kept.filter(c=>!c.construction))||bounds(kept),size,tolerance:tol,open:open.map(i=>nodes[i]),joined,merged:overlap.merged,dropped};
  }
  root.CadGeometry={UNIT_FACTORS,drawingUnit,build,pointAt,sample};
  if(typeof module!=='undefined'&&module.exports)module.exports=root.CadGeometry;
})(typeof window!=='undefined'?window:globalThis);
