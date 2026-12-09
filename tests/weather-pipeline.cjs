const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),path=require('node:path');
const mocks={},loaded=new Map();function load(file){file=path.resolve(file);if(loaded.has(file))return loaded.get(file);if(file.endsWith('.json'))return JSON.parse(fs.readFileSync(file));const m={exports:{}};loaded.set(file,m.exports);const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;vm.runInThisContext('(function(require,module,exports){'+code+'})',{filename:file})(name=>name in mocks?mocks[name]:name==='server-only'?{}:name==='next/cache'?{unstable_cache:f=>f}:name.startsWith('.')||name.startsWith('@/')?load((name.startsWith('@/')?path.resolve(name.slice(2)):path.resolve(path.dirname(file),name))+(path.extname(name)?'':'.ts')):require(name),m,m.exports);return m.exports;}
let finish,claimed=true,fail=false,calls=0;
mocks['@/lib/supabase/admin']={createServiceClient:()=>({rpc:async(name,p)=>{if(name==='weather_claim')return {data:claimed?{state:'claimed',token:'token',last_success:null}:{state:'waiting'}};finish=p;return {data:{state:p.p_error?'unavailable':'processed'}};}})};
global.fetch=async url=>{calls++;if(fail)throw Error('Network failed');return Response.json({features:[]},{headers:{date:new Date().toUTCString()}});};
(async()=>{
 const ingestion=load('lib/weather/ingestion.ts');assert.equal(ingestion.digest({a:1,b:2}),ingestion.digest({b:2,a:1}));
 assert.deepEqual(ingestion.referenceIds({properties:{references:[{identifier:'urn:old'},{identifier:'urn:old'},{'@id':'https://api.weather.gov/alerts/other'}]}}),['urn:old','other']);
 assert.equal((await ingestion.ingestWeather()).state,'processed');assert.equal(calls,2);assert.deepEqual(finish.p_active,[]);
 claimed=false;calls=0;await ingestion.ingestWeather();assert.equal(calls,0,'No NWS polling without a database lease');
 claimed=true;fail=true;assert.equal((await ingestion.ingestWeather()).state,'unavailable');assert.match(finish.p_error,/previous alerts retained/);
 process.env.CRON_SECRET='isolated-test-only';const route=load('app/api/weather/cron/route.ts');calls=0;
 assert.equal((await route.GET(new Request('https://example.invalid/api/weather/cron'))).status,401);assert.equal(calls,0,'Unauthorized calls do no work');
 assert.equal((await route.GET(new Request('https://example.invalid/api/weather/cron',{headers:{authorization:'Bearer isolated-test-only'}}))).status,503);
 console.log('PASS: deterministic hashing/references, shared leased polling, empty feed, outage recovery and cron denial before work.');
})().catch(e=>{console.error(e);process.exitCode=1;});
