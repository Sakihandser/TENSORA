// Keep short histories in memory for looping and bound memory for large jobs.
// Pending requests share the same promise. Clearing a run also detaches its
// pending entries, so late completions cannot repopulate the next run.
class ResultFrameCache {
  constructor(limit=96*1024*1024){
    this.limit=limit;
    this.entries=new Map();
    this.bytes=0;
  }
  clear(){
    this.entries.clear();
    this.bytes=0;
  }
  load(key,bytes,read){
    const entries=this.entries,hit=entries.get(key);
    if(hit){
      entries.delete(key);
      entries.set(key,hit);
      return hit.promise;
    }
    const entry={bytes,promise:null};
    entry.promise=Promise.resolve().then(read).catch(error=>{
      if(entries.get(key)===entry){entries.delete(key);this.bytes-=bytes;}
      throw error;
    });
    while(entries.size&&this.bytes+bytes>this.limit){
      const oldest=entries.keys().next().value;
      this.bytes-=entries.get(oldest).bytes;
      entries.delete(oldest);
    }
    entries.set(key,entry);
    this.bytes+=bytes;
    return entry.promise;
  }
}
