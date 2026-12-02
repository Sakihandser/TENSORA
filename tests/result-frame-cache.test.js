'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const test=require('node:test');
const source=fs.readFileSync(path.join(__dirname,'../src/core/result-frame-cache.js'),'utf8');
const FrameCache=vm.runInNewContext(source+'\nResultFrameCache');

test('repeated reads share decoded frames and eviction respects byte size and recent use',async()=>{
  const cache=new FrameCache(10),reads=[];
  const read=(key,size)=>cache.load(key,size,()=>{reads.push(key);return key;});
  assert.equal(read(1,3),read(1,3));
  await read(2,4);await read(1,3);await read(3,4);
  await read(1,3);await read(2,4);
  assert.deepEqual(reads,[1,2,3,2]);
});

test('a failed frame can be retried and a cleared run cannot evict the replacement frame',async()=>{
  const cache=new FrameCache(16);
  await assert.rejects(cache.load(0,8,()=>{throw Error('frame unavailable');}));
  let fail;
  const old=cache.load(0,8,()=>new Promise((_,reject)=>{fail=reject;}));
  cache.clear();
  const current=cache.load(0,16,()=>42);
  await current;
  fail(Error('old run'));
  await assert.rejects(old);
  assert.equal(cache.load(0,16,()=>0),current);
});
