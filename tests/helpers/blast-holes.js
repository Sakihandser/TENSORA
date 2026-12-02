// Rectangular rock block with several circular boreholes, meshed with the bundled Gmsh
// (TRI3, SI units) in the direct-model format of tests/helpers/blast-ring.js.
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const GMSH=path.join(__dirname,'..','..','third_party','gmsh','gmsh-4.15.0-Windows64','gmsh.exe');

async function blastHoles({width=1.2,height=0.8,holes=[{x:-0.3,y:0,r:0.05},{x:0.3,y:0,r:0.05}],size=0.04,holeSize=0.012,blastConstitutive={law:1}}={}){
  const props={elasticModulus:20e9,poissonRatio:.2,density:2500,tensileStrength:2e6,compressiveStrength:100e6,blastConstitutive};
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'tensora-holes-'));
  try{
    const w=width/2,h=height/2,lines=['SetFactory("OpenCASCADE");','Mesh.MshFileVersion = 2.2;','General.Terminal = 0;',
      `Rectangle(1) = {${-w}, ${-h}, 0, ${width}, ${height}};`];
    holes.forEach((c,k)=>lines.push(`Disk(${k+2}) = {${c.x}, ${c.y}, 0, ${c.r}, ${c.r}};`));
    lines.push(`BooleanDifference{ Surface{1}; Delete; }{ Surface{${holes.map((_,k)=>k+2).join(',')}}; Delete; }`);
    // Refine towards the hole walls with a distance-based size field.
    const distance=holes.map(c=>`(Sqrt((x-(${c.x}))^2+(y-(${c.y}))^2)-${c.r})`).reduce((a,b)=>`Min(${a},${b})`);
    lines.push(`Field[2] = MathEval; Field[2].F = "Min(${size}, ${holeSize} + 0.5*${distance})";`,
      'Background Field = 2;','Mesh.MeshSizeExtendFromBoundary = 0;','Mesh.MeshSizeFromPoints = 0;');
    await fs.writeFile(path.join(dir,'holes.geo'),lines.join('\n')+'\n');
    execFileSync(GMSH,['holes.geo','-2','-format','msh2','-o','holes.msh','-nt','1'],{cwd:dir,stdio:'ignore'});
    const rows=(await fs.readFile(path.join(dir,'holes.msh'),'latin1')).split(/\r?\n/);
    const ni=rows.indexOf('$Nodes'),ei=rows.indexOf('$Elements');
    const nodes=[],index=new Map();
    for(let k=0;k<Number(rows[ni+1]);k++){
      const [tag,x,y]=rows[ni+2+k].trim().split(/\s+/).map(Number);
      index.set(tag,nodes.length);nodes.push({nodeNo:nodes.length+1,x,y,dofUx:2*nodes.length+1,dofUy:2*nodes.length+2,materialNo:1,regionNo:1});
    }
    const elements=[],used=new Set();
    for(let k=0;k<Number(rows[ei+1]);k++){
      const parts=rows[ei+2+k].trim().split(/\s+/).map(Number);
      if(parts[1]!==2)continue;
      const ids=parts.slice(3+parts[2]).map(t=>index.get(t));
      const [p,q,r]=ids.map(i=>nodes[i]);
      for(const i of ids)used.add(i);
      elements.push({...props,elementNo:elements.length+1,node1:p.nodeNo,node2:q.nodeNo,node3:r.nodeNo,nodeNumbers:ids.map(i=>i+1),
        area:Math.abs((q.x-p.x)*(r.y-p.y)-(r.x-p.x)*(q.y-p.y))/2,centroidX:(p.x+q.x+r.x)/3,centroidY:(p.y+q.y+r.y)/3,materialNo:1});
    }
    // Drop Gmsh geometry points that carry no triangle and renumber.
    const keep=nodes.filter((_,i)=>used.has(i)),renumber=new Map(keep.map((n,i)=>[n.nodeNo,i+1]));
    keep.forEach((n,i)=>Object.assign(n,{nodeNo:i+1,dofUx:2*i+1,dofUy:2*i+2}));
    for(const e of elements){e.node1=renumber.get(e.node1);e.node2=renumber.get(e.node2);e.node3=renumber.get(e.node3);e.nodeNumbers=[e.node1,e.node2,e.node3];}
    return {modelName:'Multi-hole blast block',units:{length:'m',force:'N',elasticModulus:'Pa',density:'kg/m3',strength:'Pa'},
      nodes:keep,elements,materials:[{...props,materialNo:1}],elementNodeLoads:[]};
  }finally{await fs.rm(dir,{recursive:true,force:true});}
}
module.exports={blastHoles,GMSH};
