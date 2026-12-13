import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const domain=process.argv[2]||'web';assert.ok(['web','nrcs'].includes(domain));
const file=`.codex-alert-${domain}-oidc.env.local`;
const line=readFileSync(file,'utf8').split(/\r?\n/).find(x=>x.startsWith('VERCEL_OIDC_TOKEN='));
assert.ok(line,'Pull the staging project development identity first');
const value=line.slice(line.indexOf('=')+1).trim();const token=value.startsWith('"')?JSON.parse(value):value;
assert.equal(token.split('.').length,3,'Expected a short-lived OIDC token');
const origin=`https://krtr-official-alerts-staging-${domain}.vercel.app`;
const checks=domain==='web'?[['/alerts',200],['/api/official-alerts/active',200],['/my-krtr/alerts',404],['/api/official-alerts/subscriptions',404],['/api/official-alerts/cron',404]]:[['/official-alerts',200],['/api/official-alerts',401],['/api/official-alerts/cron',401]];
for(const [path,expected]of checks){
 const r=await fetch(origin+path,{headers:{'x-vercel-trusted-oidc-idp-token':token},redirect:'manual'});
 console.log(path,r.status);assert.equal(r.status,expected);
}
const anon=await fetch(origin+(domain==='web'?'/alerts':'/official-alerts'),{redirect:'manual'});
assert.ok([401,302,303,307].includes(anon.status));console.log('PASS: protected hosted routes and disabled email boundaries; unauthenticated public access blocked.');
