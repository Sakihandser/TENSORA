// Coefficients of the signed steady-state response at a fixed excitation
// frequency. Store normalized values to keep Pa² within GPU float precision.
const DynamicsCycle=(()=>{
  const stress=['sxx','syy','szz','sxy','syz','sxz'];
  const bases=new WeakMap();
  function phaseKey(key){return key[0]==='u'?'ph'+key[1]:'ph'+key;}
  function coefficients(frame,key,peak){
    const fields=frame.fields;
    const magnitude=key==='umag'||key==='vm';
    const keys=key==='vm'?stress:key==='umag'?['ux','uy','uz'].filter(k=>fields[k]):[key];
    if(!keys.length||!keys.every(k=>fields[k]&&fields[phaseKey(k)]))return null;
    let entry=bases.get(frame);
    if(entry?.key===key&&entry.peak===peak)return entry;
    const n=fields[key].length,data=new Float32Array(3*n),re=new Float64Array(keys.length),im=new Float64Array(keys.length);
    const amplitude=keys.map(k=>fields[k]),phase=keys.map(k=>fields[phaseKey(k)]),norm=peak||1;
    function product(a,b){
      if(key==='vm')return .5*((a[0]-a[1])*(b[0]-b[1])+(a[1]-a[2])*(b[1]-b[2])+(a[2]-a[0])*(b[2]-b[0]))
        +3*(a[3]*b[3]+a[4]*b[4]+a[5]*b[5]);
      let sum=0;for(let k=0;k<a.length;k++)sum+=a[k]*b[k];return sum;
    }
    for(let i=0;i<n;i++){
      for(let k=0;k<keys.length;k++){
        const a=amplitude[k][i]/norm,p=phase[k][i]*Math.PI/180;
        re[k]=a*Math.cos(p);im[k]=a*Math.sin(p);
      }
      data[i*3]=magnitude?product(re,re):re[0];
      data[i*3+1]=magnitude?product(im,im):im[0];
      if(magnitude)data[i*3+2]=2*product(re,im);
    }
    entry={data,kind:magnitude?2:1,key,peak};bases.set(frame,entry);return entry;
  }
  function value(entry,i,s,c){
    const a=entry.data,j=i*3;
    return entry.peak*(entry.kind===1?a[j]*s+a[j+1]*c:Math.sqrt(Math.max(0,a[j]*s*s+a[j+1]*c*c+a[j+2]*s*c)));
  }
  // Interpolate complex components before taking their amplitude or phase.
  // Averaging angles would put a probe between +179° and -179° near zero.
  function probeResponse(keys,nodes,weights,read){
    const out={},real={},imag={};
    for(const key of keys){
      if(key.startsWith('ph'))continue;
      const phase=phaseKey(key),complex=keys.includes(phase);
      let r=0,q=0;
      for(let k=0;k<nodes.length;k++){
        const v=read(key,nodes[k])*weights[k];
        if(complex){
          const p=read(phase,nodes[k])*Math.PI/180;
          r+=v*Math.cos(p);q+=v*Math.sin(p);
        }else r+=v;
      }
      if(complex){
        real[key]=r;imag[key]=q;
        out[key]=Math.hypot(r,q);out[phase]=Math.atan2(q,r)*180/Math.PI;
      }else out[key]=r;
    }
    if(out.umag!=null)out.umag=Math.hypot(out.ux||0,out.uy||0,out.uz||0);
    if(stress.every(k=>k in real)){
      const dot=(a,b)=>.5*((a.sxx-a.syy)*(b.sxx-b.syy)+(a.syy-a.szz)*(b.syy-b.szz)+(a.szz-a.sxx)*(b.szz-b.sxx))
        +3*(a.sxy*b.sxy+a.syz*b.syz+a.sxz*b.sxz);
      const rr=dot(real,real),ii=dot(imag,imag);
      out.vm=Math.sqrt((rr+ii+Math.hypot(rr-ii,2*dot(real,imag)))/2);
    }
    return out;
  }
  function navigation(analysis){
    switch(analysis){
      case 'modal':return ['模态阶数','上一阶','下一阶','振型动画'];
      case 'harmonic':return ['激励频率','上一频点','下一频点','播放周期'];
      case 'explicit':return ['碰撞时间','上一时间帧','下一时间帧','播放碰撞过程'];
      default:return ['时间帧','上一时间帧','下一时间帧','播放时程'];
    }
  }
  const selectors=new WeakMap();
  function syncSelector(select,run,fields,instant){
    const hasStress=Boolean(fields?.phsxx),old=selectors.get(select);
    if(old?.run===run&&old?.instant===instant&&old?.hasStress===hasStress)return;
    if(old)for(const [option,label] of old.labels)option.textContent=label;
    selectors.delete(select);
    if(!run)return;
    const labels=new Map();
    for(const option of select.options){
      const key=option.value;if(!run.fields.includes(key))continue;
      labels.set(option,option.textContent);
      const signed=stress.includes(key)||key==='vm';
      const cycle=instant&&(signed?hasStress:['ux','uy','uz','umag'].includes(key));
      const unit=DynamicsUI.UNITS[key]||'';
      option.textContent=(cycle?DynamicsUI.instantLabel(key):DynamicsUI.fieldLabel(run,key))+(unit?' ('+unit+')':'');
    }
    selectors.set(select,{run,instant,hasStress,labels});
  }
  function createControls(prefix,stop,redraw){
    const el=name=>document.getElementById(prefix+name);
    let angle=null;
    const slider=el('Phase'),readout=el('PhaseValue'),hint=el('PhaseHint');
    function manual(degrees){stop();angle=degrees==null?null:degrees*Math.PI/180;redraw();}
    slider.addEventListener('input',()=>manual(Number(slider.value)));
    el('PhaseBack').onclick=()=>manual(((angle==null?0:Math.round(angle*180/Math.PI))-5+360)%360);
    el('PhaseNext').onclick=()=>manual(((angle==null?0:Math.round(angle*180/Math.PI))+5)%360);
    el('Amplitude').onclick=()=>manual(null);
    function sync(run,index,key,fields){
      el('Cycle').hidden=run?.analysis!=='harmonic'||!run.frames.length;
      if(el('Cycle').hidden)return;
      const degrees=angle==null?0:Math.round(angle*180/Math.PI);
      if(Number(slider.value)!==degrees)slider.value=String(degrees);
      const frequency=run.frames[index]?.value;
      const time=frequency>0?DynamicsUI.fmt((angle||0)/(2*Math.PI*frequency),4):'—';
      const caption=angle==null?'幅值视图':degrees+'° · Δt = '+time+' s';
      const translate=text=>window.femI18n?.t?.(text)??text;
      if(readout.textContent!==translate(caption))readout.textContent=caption;
      let note='固定频点的稳态周期。查看脉冲传播或起振过程，请使用瞬态动力学。';
      if(angle!=null&&key?.startsWith('ph'))note='相位场显示各节点的相位角，几何随周期变化。';
      else if(angle!=null&&(key==='vm'||stress.includes(key))&&!fields?.phsxx)note='此旧结果仅保存应力幅值。重新计算可查看周期内的瞬时应力。';
      if(hint.textContent!==translate(note))hint.textContent=note;
    }
    return {sync,get angle(){return angle;},set angle(v){angle=v;}};
  }
  return {coefficients,value,probeResponse,navigation,createControls,syncSelector};
})();
