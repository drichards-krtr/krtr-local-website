import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';
const root=path.resolve('.vercel/infrastructure-weather-release');if(existsSync(root))throw Error('Release directory already exists; verify before rebuilding.');
const files=JSON.parse(readFileSync('work/stripe-3e/authentication-release-files.json','utf8'));
const observed=JSON.parse(readFileSync('work/infrastructure/production-files.json','utf8'));
const hash=b=>createHash('sha1').update(b).digest('hex');
const byPath=new Map(files.map(f=>[f.file,{file:f.file,data:Buffer.from(f.data,f.encoding)}]));
for(const f of observed){const local=byPath.get(f.path.slice(4));if(!local||hash(local.data)!==f.uid)throw Error('Production baseline mismatch: '+f.path);}
const changes=['lib/weather.ts','lib/weather/geometry.ts','lib/weather/nws.ts','lib/weather/alerts.ts','lib/weather/read.ts','lib/weather/ingestion.ts','lib/weather/coverage.json','components/public/WeatherBar.tsx','components/public/pages/WeatherPage.tsx','lib/publicCacheRouting.ts','app/api/weather/cron/route.ts'];
for(const file of changes)byPath.set(file,{file,data:readFileSync(file)});
// Preserve production routing and add only the independent weather schedule.
const config=JSON.parse(byPath.get('vercel.json').data.toString());if(!config.crons.some(c=>c.path==='/api/mykrtr/cron'&&c.schedule==='*/5 * * * *'))throw Error('Membership cron baseline changed');
config.crons.push({path:'/api/weather/cron',schedule:'* * * * *'});byPath.set('vercel.json',{file:'vercel.json',data:Buffer.from(JSON.stringify(config,null,2))});changes.push('vercel.json');
for(const f of byPath.values()){const target=path.resolve(root,f.file);if(!target.startsWith(root+path.sep))throw Error('Invalid release path');mkdirSync(path.dirname(target),{recursive:true});writeFileSync(target,f.data);}
const all=[...byPath.values()].map(f=>({file:f.file,sha:hash(f.data),size:f.data.length}));
writeFileSync('work/infrastructure/release-manifest.json',JSON.stringify({baseline:'dpl_BsDyY5KC3ES2GshjyZvGTLFTgEfE',destination:root,changes,observedVerified:observed.length,files:all},null,2));
console.log(JSON.stringify({destination:root,files:all.length,changes}));
