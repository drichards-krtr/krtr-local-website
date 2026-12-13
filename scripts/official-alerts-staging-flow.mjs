import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createClient} from '@supabase/supabase-js';
const path='.codex-alert-acceptance-release.json',config=JSON.parse(readFileSync(path,'utf8'));
assert.equal(config.project,process.env.OFFICIAL_ALERTS_ACCEPTANCE_PROJECT,'Explicit acceptance branch required');
assert.ok(!['cwbgxwlulezkyjmdoccf','ewvmrjohrjsoyqogeowv','vhmvhfhzklqrtaowiqkh'].includes(config.project),'Production is forbidden');
const key=config.publishableKey;assert.ok(key);
async function session(kind){const c=createClient(`https://${config.project}.supabase.co`,key,{auth:{persistSession:false,autoRefreshToken:false}});assert.ifError((await c.auth.setSession(config[`${kind}Session`])).error);return c;}
const external=await session('external'),human=await session('human');
async function action(op,p,c=external){const r=await c.rpc('official_alert_action',{p_action:op,p});assert.ifError(r.error);return r.data;}
const body={typeId:'evacuation-notice',priority:'critical',headline:'ACCEPTANCE TEST — evacuation',message:'Synthetic staging notice. No real emergency.',affectedArea:'Test area',effectiveAt:new Date().toISOString(),expiresAt:null};
let alert=await action('save',{organizationId:'22222222-2222-4222-8222-222222222222',body});
let denied=await external.rpc('official_alert_action',{p_action:'publish',p:{id:alert.id,revision:alert.revision,reason:'Staging test'}});assert.ok(denied.error);assert.match(denied.error.message,/Critical/i);
alert=await action('publish',{id:alert.id,revision:alert.revision,reason:'Staging test',criticalConfirmed:true});assert.equal(alert.status,'active');
config.alertId=alert.id;
let school=await action('save',{organizationId:'22222222-2222-4222-8222-222222222222',body:{...body,typeId:'activity-cancellation',priority:'urgent',headline:'ACCEPTANCE TEST — activity'}});
school=await action('publish',{id:school.id,revision:school.revision,reason:'Staging test'});assert.equal(school.status,'pending_review');
school=await action('approve',{id:school.id,revision:school.revision,reason:'Synthetic review',eventReview:{decision:'no_reliable_match',note:'No real event.',changes:[]}},human);assert.equal(school.status,'active');
for(const route of ['/my-krtr/alerts','/api/official-alerts/subscriptions','/api/official-alerts/unsubscribe','/api/official-alerts/cron']){
 for(const method of route.startsWith('/api/')&&!route.endsWith('/cron')?['GET','POST']:['GET']){const r=await fetch('http://localhost:3100'+route,{method});assert.equal(r.status,404,`${method} ${route}`);}
}
for(const kind of ['human','ai','external']){
 const cookie=`sb-${config.project}-auth-token=base64-${Buffer.from(JSON.stringify(config[`${kind}Session`])).toString('base64url')}`;
 const r=await fetch('http://localhost:3101/api/official-alerts',{headers:{Cookie:cookie}});assert.equal(r.status,200,`${kind} context`);
 const context=await r.json();assert.equal(context.actorKind,kind==='ai'?'ai':'human');
 const html=await fetch('http://localhost:3101/official-alerts',{headers:{Cookie:cookie}});assert.equal(html.status,200);assert.match(await html.text(),/KRTR Local Official Alerts/);
 if(kind==='external'){
 const invite=await fetch('http://localhost:3101/api/official-alerts',{method:'POST',headers:{Cookie:cookie,Origin:'http://localhost:3101','Content-Type':'application/json'},body:JSON.stringify({kind:'admin',action:'invite',data:{email:'nobody@alerts-acceptance.invalid'}})});assert.equal(invite.status,404);
 }
}
writeFileSync(path,JSON.stringify(config));
console.log('PASS: real-session external Critical confirmation/direct publication, school review, authenticated NRCS API/SSR for Human/AI/external accounts, disabled invitation sending and live HTTP email-page/API gates. Website bridge acceptance is checked separately.');
