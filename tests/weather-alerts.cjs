const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),path=require('node:path');
const loaded=new Map();function load(file){file=path.resolve(file);if(loaded.has(file))return loaded.get(file);if(file.endsWith('.json'))return JSON.parse(fs.readFileSync(file));const m={exports:{}};loaded.set(file,m.exports);const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;vm.runInThisContext('(function(require,module,exports){'+code+'})',{filename:file})(name=>name.startsWith('.')?load(path.resolve(path.dirname(file),name)+(path.extname(name)?'':'.ts')):require(name),m,m.exports);return m.exports;}
const api=load('lib/weather/alerts.ts'),coverage=api.districtCoverage('dlpc'),now=Date.parse('2026-12-06T18:00:00Z');
function square(x,y){return {type:'Polygon',coordinates:[[[x,y],[x+.001,y],[x+.001,y+.001],[x,y+.001],[x,y]]]};}
const g=coverage.features[0].geometry;const first=g.type==='MultiPolygon'?g.coordinates[0][0][0]:g.coordinates[0][0];const local=square(...first);
function alert(id,geometry=local,extra={}){return {id,geometry,properties:{id,event:'Isolated test fixture',description:'Official text preserved\nSecond paragraph',instruction:'Source instruction',status:'Actual',scope:'Public',messageType:'Alert',effective:'2026-12-06T17:00:00Z',expires:'2026-12-06T20:00:00Z',sent:'2026-12-06T17:00:00Z',...extra}};}
(async()=>{
 const collection=features=>({features,asOf:new Date(now).toISOString()});
 let r=await api.selectDistrictAlerts(collection([alert('a'),alert('a'),alert('outside',square(-94,41)),alert('expired',local,{expires:'2026-12-06T17:30:00Z'}),alert('exercise',local,{status:'Exercise'})]),'dlpc',async()=>{throw Error('Must not fetch zones for polygons');},now);
 assert.equal(r.alerts.length,1);assert.equal(r.health.state,'ok');assert.equal(r.alerts[0].impacts,'Official text preserved\nSecond paragraph');assert.equal(r.alerts[0].instructions,'Source instruction');
 r=await api.selectDistrictAlerts(collection([alert('zone',null,{affectedZones:['https://api.weather.gov/zones/forecast/IAZ048']})]),'dlpc',async()=>local,now);assert.equal(r.alerts.length,1);
 r=await api.selectDistrictAlerts(collection([alert('zone',null,{affectedZones:['https://api.weather.gov/zones/forecast/IAZ048']})]),'dlpc',async()=>{throw Error('Outage');},now);assert.equal(r.health.state,'partial');
 r=await api.selectDistrictAlerts({...collection([]),asOf:'2026-12-06T17:00:00Z'},'dlpc',async()=>local,now);assert.equal(r.health.state,'stale');
 assert.equal(api.districtCoverage('vs'),null,'Unapproved future geography is not silently adopted');
 assert.throws(()=>load('lib/weather/nws.ts').nwsURL('https://attacker.invalid/zone'),/Untrusted/);
 console.log('PASS: approved coverage, nonpoint polygon matching, deduplication, zone fallback, source text, expiry, exercise rejection, partial/stale health and URL validation.');
})().catch(e=>{console.error(e);process.exitCode=1;});
