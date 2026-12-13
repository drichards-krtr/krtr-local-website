import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createClient} from '@supabase/supabase-js';
const path='.codex-alert-acceptance-release.json',f=JSON.parse(readFileSync(path));assert.equal(f.project,'vamcuawytekcczntilgz');
const c=createClient(`https://${f.project}.supabase.co`,f.publishableKey,{auth:{persistSession:false,autoRefreshToken:false}});const session=await c.auth.setSession(f.externalSession);assert.ifError(session.error);f.externalSession=session.data.session;
async function action(p_action,p){const r=await c.rpc('official_alert_action',{p_action,p});assert.ifError(r.error);return r.data;}
const base={typeId:'evacuation-notice',priority:'advisory',headline:'ACCEPTANCE TEST — platform cron schedule',message:'Synthetic cron acceptance. No real emergency.',affectedArea:'Staging test area',effectiveAt:new Date(Date.now()-1000).toISOString(),expiresAt:null};
let scheduled=await action('save',{organizationId:'22222222-2222-4222-8222-222222222222',body:base});const due=new Date(Date.now()+20000).toISOString();scheduled=await action('schedule',{id:scheduled.id,revision:scheduled.revision,reason:'Platform cron acceptance',scheduledAt:due});assert.equal(scheduled.status,'scheduled');
let expiring=await action('save',{organizationId:'22222222-2222-4222-8222-222222222222',body:{...base,headline:'ACCEPTANCE TEST — platform cron expiration',expiresAt:due}});expiring=await action('publish',{id:expiring.id,revision:expiring.revision,reason:'Platform cron expiration acceptance'});assert.equal(expiring.status,'active');
f.platformScheduleId=scheduled.id;f.platformExpiryId=expiring.id;f.platformDue=due;writeFileSync(path,JSON.stringify(f));console.log(JSON.stringify({scheduled:scheduled.id,expiring:expiring.id,due,note:'No manual tick or recovery HTTP request after this point until verification.'}));
