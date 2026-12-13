import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createClient} from '@supabase/supabase-js';
const path='.codex-alert-acceptance-release.json',config=JSON.parse(readFileSync(path,'utf8'));
assert.equal(config.project,process.env.OFFICIAL_ALERTS_ACCEPTANCE_PROJECT);
assert.ok(!['cwbgxwlulezkyjmdoccf','ewvmrjohrjsoyqogeowv','vhmvhfhzklqrtaowiqkh'].includes(config.project));
const c=createClient(`https://${config.project}.supabase.co`,config.publishableKey,{auth:{persistSession:false,autoRefreshToken:false}});assert.ifError((await c.auth.setSession(config.externalSession)).error);
async function action(p_action,p){const r=await c.rpc('official_alert_action',{p_action,p});assert.ifError(r.error);return r.data;}
const base={typeId:'evacuation-notice',priority:'advisory',headline:'ACCEPTANCE TEST — lifecycle',message:'Synthetic staging lifecycle check.',affectedArea:'Test area',effectiveAt:new Date(Date.now()-1000).toISOString(),expiresAt:null};
let schedule=await action('save',{organizationId:'22222222-2222-4222-8222-222222222222',body:base});
schedule=await action('schedule',{id:schedule.id,revision:schedule.revision,reason:'Schedule acceptance',scheduledAt:new Date(Date.now()+4000).toISOString()});assert.equal(schedule.status,'scheduled');
let expiry=await action('save',{organizationId:'22222222-2222-4222-8222-222222222222',body:{...base,headline:'ACCEPTANCE TEST — automatic expiration',expiresAt:new Date(Date.now()+4000).toISOString()}});
expiry=await action('publish',{id:expiry.id,revision:expiry.revision,reason:'Expiration acceptance'});assert.equal(expiry.status,'active');
config.scheduleId=schedule.id;config.expiryId=expiry.id;writeFileSync(path,JSON.stringify(config));
await new Promise(resolve=>setTimeout(resolve,5000));
console.log('Prepared real-session scheduled and expiring staging notices; source tick and publication receipts must be verified separately.');
