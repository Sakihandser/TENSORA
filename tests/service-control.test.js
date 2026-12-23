'use strict';
// Port rules, stored start ports and the access check of the local service.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const net=require('node:net');
const os=require('node:os');
const path=require('node:path');
const S=require('../service-control');
const {parseServerCliArgs}=require('../server.js');
const {parseCliArgs}=require('../automation-api');

test('ports a browser refuses are skipped and rejected',()=>{
  assert.equal(S.nextPort(5999),6001);
  assert.equal(S.nextPort(65535),null);
  assert.throws(()=>S.normalizeMode({port:6666}),/浏览器禁止访问端口/);
  assert.throws(()=>parseServerCliArgs(['--port','6000'],{}),/浏览器禁止访问端口/);
});

test('port probe tells a used port from a free one',async()=>{
  const server=net.createServer();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const {port}=server.address();
  assert.equal(await S.probePort(port),'in-use');
  await new Promise(resolve=>server.close(resolve));
  assert.equal(await S.probePort(port),'free');
  assert.equal(await S.probePort(6000),'blocked');
});

test('a stored start port is used unless a port was chosen for this start',async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'tensora-service-')),file=path.join(root,'service.json');
  try{
    await S.saveConfig(file,'headless',{port:5300,strictPort:true});
    const config=await S.saveConfig(file,'desktop',{port:5200,portRange:3});
    assert.deepEqual(S.readConfigSync(file),config);
    const apply=(args,env,options={})=>{const cli=S.applyConfig(parseServerCliArgs(args,env),config,{env,...options});return [cli.port,cli.portSource,cli.strictPort,cli.maxPortAttempts];};
    assert.deepEqual(apply([],{}),[5200,'config',false,3]);
    assert.deepEqual(apply([],{PORT:'5190',TENSORA_PORT_SOURCE:'default'},{headless:true}),[5300,'config',true,0]);
    assert.deepEqual(apply([],{PORT:'5190',TENSORA_PORT_SOURCE:'explicit'}).slice(0,2),[5190,'env']);
    assert.deepEqual(apply(['--port','5191'],{}).slice(0,2),[5191,'cli']);
    assert.deepEqual(apply(['--instance','worker'],{}).slice(0,2),[5173,'default']);
    await assert.rejects(S.saveConfig(file,'other',{}),/desktop 或 headless/);
    await fs.writeFile(file,'{broken');
    assert.equal(S.readConfigSync(file).desktop.port,null);
  }finally{await fs.rm(root,{recursive:true,force:true});}
});

test('only local programs, the program window and listed origins are admitted',()=>{
  const ask=(headers,{method='GET',origins=[]}={})=>S.checkAccess({method,headers:{host:'127.0.0.1:5173',...headers},socket:{localPort:5173}},origins);
  assert.equal(ask({}).allowed,true);
  assert.equal(ask({origin:'http://127.0.0.1:5173'}).allowed,true);
  assert.equal(ask({host:'example.com:5173'}).allowed,false);
  assert.equal(ask({origin:'http://example.com'}).allowed,false);
  assert.deepEqual(ask({origin:'http://localhost:3000'},{origins:S.parseOrigins('http://localhost:3000/, file')}),{allowed:true,origin:'http://localhost:3000'});
  assert.equal(ask({origin:'null'}).allowed,false);
  assert.deepEqual(S.parseOrigins('file'),['null']);
  assert.throws(()=>S.parseOrigins('*'),/页面来源无效/);
  // The bundled browser opens the program from an inline start page.
  const site={'sec-fetch-site':'cross-site'};
  assert.equal(ask({...site,'sec-fetch-mode':'navigate','sec-fetch-dest':'document'}).allowed,true);
  assert.equal(ask({...site,'sec-fetch-mode':'navigate','sec-fetch-dest':'iframe'}).allowed,false);
  assert.equal(ask({...site,'sec-fetch-mode':'no-cors','sec-fetch-dest':'image'}).allowed,false);
});

test('automation client: options of a submitted calculation',()=>{
  const options=parseCliArgs(['--run','fsi','--input','a.json','--output','b.json','--port','5183']);
  assert.deepEqual([options.command,options.input,options.output],[{action:'run',target:'fsi'},'a.json','b.json']);
  assert.throws(()=>parseCliArgs(['--run','nothing','--input','a.json']),/未知的计算模块/);
  assert.throws(()=>parseCliArgs(['--run','fsi']),/--input/);
  assert.throws(()=>parseCliArgs(['--run','static3d','--input','a.json','--detach']),/--detach/);
});

test('concurrent desktop and headless saves retain both settings',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'tensora-settings-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const file=path.join(root,'service.json');
  await Promise.all([S.saveConfig(file,'desktop',{port:5230}),S.saveConfig(file,'headless',{port:5231})]);
  const config=S.readConfigSync(file);
  assert.equal(config.desktop.port,5230);
  assert.equal(config.headless.port,5231);
  assert.deepEqual(await fs.readdir(root),['service.json']);
});

test('no sequential retries still permits a system port unless strict mode was requested',()=>{
  for(const opts of [parseServerCliArgs(['--port-range','0'],{}),parseServerCliArgs([],{TENSORA_PORT_ATTEMPTS:'0'})]){
    assert.equal(opts.maxPortAttempts,0);
    assert.equal(opts.strictPort,false);
  }
  assert.equal(parseServerCliArgs(['--port-range','0','--strict-port'],{}).strictPort,true);
});
