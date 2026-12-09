import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createRequire} from 'node:module';import vm from 'node:vm';
const require=createRequire(import.meta.url),ts=require('typescript');
const sideEffect=()=>{throw Error('Disabled service reached a side effect.');};
function load(file,mocks){const module={exports:{}};const code=ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;vm.runInThisContext('(function(require,module,exports){'+code+'\n})',{filename:file})(name=>name in mocks?mocks[name]:require(name),module,module.exports);return module.exports;}
const original=process.env.OFFICIAL_ALERTS_EMAIL_ENABLED;delete process.env.OFFICIAL_ALERTS_EMAIL_ENABLED;
try{
 const settings={'@/lib/official-alerts/emailServer':{officialAlertEmailSettings:sideEffect,officialAlertUnsubscribeUser:sideEffect,processOfficialAlertEmail:sideEffect},'@/lib/official-alerts/emailAccess':{officialAlertEmailAccess:sideEffect},'@/lib/mykrtr/server':{currentMember:sideEffect,sameOrigin:sideEffect},'@/lib/supabase/admin':{createServiceClient:sideEffect}};
 for(const file of ['app/api/official-alerts/subscriptions/route.ts','app/api/official-alerts/unsubscribe/route.ts','app/api/official-alerts/cron/route.ts']){
  const route=load(file,settings);
  for(const method of ['GET','POST'])if(route[method])assert.equal((await route[method](new Request('https://isolated.invalid/api/test',{method,headers:{Origin:'https://isolated.invalid'},...(method==='POST'?{body:'{}'}:{})}))).status,404,file+'/'+method);
 }
 const server=load('lib/official-alerts/emailServer.ts',{'server-only':{},'../supabase/admin':{createServiceClient:sideEffect},'../mykrtr/server':{memberOrigin:sideEffect},'./emailAccess':{officialAlertEmailAccess:sideEffect,requireOfficialAlertEmailAccess:sideEffect},'./email':{renderAlertEmail:sideEffect}});
 assert.deepEqual(await server.processOfficialAlertEmail(),{state:'disabled',accepted:0});
 const route=load('apps/nrcs/app/api/official-alerts/route.ts',{
  'next/server':{after:sideEffect},'@/lib/server':{createNrcsServerClient:sideEffect,createNrcsServiceClient:sideEffect},'@/lib/env':{getNrcsCmsApiEnv:sideEffect},'@/lib/officialAlerts':{officialAlertsEnabled:()=>false,processOfficialAlertOutbox:sideEffect},
 });
 assert.equal((await route.GET(new Request('https://isolated.invalid/api/official-alerts'))).status,404);
 assert.equal((await route.POST(new Request('https://isolated.invalid/api/official-alerts',{method:'POST',body:'{}'}))).status,404);
 const trustedFlag=process.env.OFFICIAL_ALERTS_TRUSTED_SOURCE_ENABLED;
 try{
  let tokenCalls=0,token='synthetic-short-lived-identity';
  const bridge=load('apps/nrcs/lib/officialAlerts.ts',{'server-only':{},'./server':{createNrcsServiceClient:sideEffect},'./env':{getNrcsCmsApiEnv:sideEffect},'@vercel/oidc':{getVercelOidcToken:async()=>{tokenCalls++;return token;}}});
  delete process.env.OFFICIAL_ALERTS_TRUSTED_SOURCE_ENABLED;
  assert.deepEqual(await bridge.officialAlertBridgeHeaders('test-bridge'),{Authorization:'Bearer test-bridge','Content-Type':'application/json'});assert.equal(tokenCalls,0,'Ordinary bridges do not depend on Vercel identity');
  process.env.OFFICIAL_ALERTS_TRUSTED_SOURCE_ENABLED='true';
  const protectedHeaders=await bridge.officialAlertBridgeHeaders('test-bridge');assert.equal(protectedHeaders['x-vercel-trusted-oidc-idp-token'],token);assert.equal(protectedHeaders.Authorization,'Bearer test-bridge');
  token=null;await assert.rejects(()=>bridge.officialAlertBridgeHeaders('test-bridge'),/identity is unavailable/,'Protected bridges never silently downgrade when identity is absent');
 }finally{if(trustedFlag===undefined)delete process.env.OFFICIAL_ALERTS_TRUSTED_SOURCE_ENABLED;else process.env.OFFICIAL_ALERTS_TRUSTED_SOURCE_ENABLED=trustedFlag;}
 console.log('PASS: dormant email enrollment, unsubscribe and delivery endpoints return 404 before database/auth/provider work; dormant portal also fails closed.');
}finally{if(original===undefined)delete process.env.OFFICIAL_ALERTS_EMAIL_ENABLED;else process.env.OFFICIAL_ALERTS_EMAIL_ENABLED=original;}
