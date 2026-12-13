import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createClient} from '@supabase/supabase-js';
const infrastructure=JSON.parse(readFileSync('.codex-alert-staging-release.json','utf8'));
const fixturePath='.codex-alert-acceptance-release.json',fixture=JSON.parse(readFileSync(fixturePath,'utf8'));
assert.equal(fixture.project,infrastructure.nrcsProject);assert.equal(fixture.project,'vamcuawytekcczntilgz');
const origins={web:'https://krtr-official-alerts-staging-web.vercel.app',nrcs:'https://krtr-official-alerts-staging-nrcs.vercel.app'};
function identity(domain){const line=readFileSync(`.codex-alert-${domain}-oidc.env.local`,'utf8').split(/\r?\n/).find(x=>x.startsWith('VERCEL_OIDC_TOKEN='));assert.ok(line);const raw=line.slice(line.indexOf('=')+1).trim();return raw.startsWith('"')?JSON.parse(raw):raw;}
const tokens={web:identity('web'),nrcs:identity('nrcs')};
async function request(domain,path,options={}){return fetch(origins[domain]+path,{...options,headers:{'x-vercel-trusted-oidc-idp-token':tokens[domain],...options.headers},redirect:'manual'});}
const cron=await request('nrcs','/api/official-alerts/cron',{headers:{Authorization:'Bearer '+infrastructure.cronSecret}});const recovery=await cron.json();console.log({recoveryStatus:cron.status,recovery});assert.equal(cron.status,200);assert.equal(recovery.failed,0);
const cookies={};
for(const kind of ['human','ai','external']){
 const db=createClient(`https://${fixture.project}.supabase.co`,fixture.publishableKey,{auth:{persistSession:false,autoRefreshToken:false}});const s=await db.auth.setSession(fixture[kind+'Session']);assert.ifError(s.error);fixture[kind+'Session']=s.data.session;
 cookies[kind]=`sb-${fixture.project}-auth-token=base64-${Buffer.from(JSON.stringify(s.data.session)).toString('base64url')}`;
 const r=await request('nrcs','/api/official-alerts',{headers:{Cookie:cookies[kind]}});assert.equal(r.status,200,kind);const context=await r.json();assert.equal(context.actorKind,kind==='ai'?'ai':'human');
}
async function action(kind,action,data){const response=await request('nrcs','/api/official-alerts',{method:'POST',headers:{Cookie:cookies[kind],Origin:origins.nrcs,'Content-Type':'application/json'},body:JSON.stringify({kind:'alert',action,data})});const result=await response.json();assert.equal(response.status,200,JSON.stringify(result));return result;}
const body={typeId:'evacuation-notice',priority:'critical',headline:'ACCEPTANCE TEST — hosted Critical workflow',message:'Synthetic hosted staging notice. No real emergency.',affectedArea:'Staging test area',effectiveAt:new Date().toISOString(),expiresAt:null};
let alert=await action('external','save',{organizationId:'22222222-2222-4222-8222-222222222222',body});
alert=await action('external','publish',{id:alert.id,revision:alert.revision,reason:'Hosted acceptance',criticalConfirmed:true});assert.equal(alert.status,'active');
let visible=false;
for(let attempt=0;attempt<8;attempt++){
 const feed=await request('web','/api/official-alerts/active');assert.equal(feed.status,200);visible=(await feed.json()).some(a=>a.id===alert.id&&a.revision===alert.revision);if(visible)break;
 await new Promise(resolve=>setTimeout(resolve,1000));
}
assert.ok(visible,'Automatic post-response publication must reach the website');
const aiDenied=await request('nrcs','/api/official-alerts',{method:'POST',headers:{Cookie:cookies.ai,Origin:origins.nrcs,'Content-Type':'application/json'},body:JSON.stringify({kind:'alert',action:'save',data:{organizationId:'22222222-2222-4222-8222-222222222222',body}})});assert.equal(aiDenied.status,403);
const inviteDenied=await request('nrcs','/api/official-alerts',{method:'POST',headers:{Cookie:cookies.external,Origin:origins.nrcs,'Content-Type':'application/json'},body:JSON.stringify({kind:'admin',action:'invite',data:{email:'nobody@alerts-acceptance.invalid'}})});assert.equal(inviteDenied.status,404);
fixture.hostedAlertId=alert.id;writeFileSync(fixturePath,JSON.stringify(fixture));
console.log('PASS: protected hosted human/AI/external sessions, real Critical API publication → automatic NRCS outbox → OIDC-protected CMS receipt → public feed; AI writes and invitation sending denied.');
