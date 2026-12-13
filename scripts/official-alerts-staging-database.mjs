import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createClient} from '@supabase/supabase-js';
const path='.codex-alert-acceptance-release.json',config=JSON.parse(readFileSync(path,'utf8'));
assert.equal(config.project,process.env.OFFICIAL_ALERTS_ACCEPTANCE_PROJECT);
assert.ok(!['cwbgxwlulezkyjmdoccf','ewvmrjohrjsoyqogeowv','vhmvhfhzklqrtaowiqkh'].includes(config.project));
async function client(kind){const c=createClient(`https://${config.project}.supabase.co`,config.publishableKey,{auth:{persistSession:false,autoRefreshToken:false}});assert.ifError((await c.auth.setSession(config[kind+'Session'])).error);return c;}
const external=await client('external'),human=await client('human');
async function action(op,p,c=external){const r=await c.rpc('official_alert_action',{p_action:op,p});assert.ifError(r.error);return r.data;}
const body={typeId:'evacuation-notice',priority:'critical',headline:'ACCEPTANCE TEST — evacuation',message:'Synthetic notice. No real emergency.',affectedArea:'Test area',effectiveAt:new Date().toISOString(),expiresAt:null};
let critical=await action('save',{organizationId:'22222222-2222-4222-8222-222222222222',body});
const denied=await external.rpc('official_alert_action',{p_action:'publish',p:{id:critical.id,revision:critical.revision,reason:'Acceptance test'}});assert.ok(denied.error);assert.match(denied.error.message,/Critical/i);
critical=await action('publish',{id:critical.id,revision:critical.revision,reason:'Acceptance test',criticalConfirmed:true});assert.equal(critical.status,'active');
let school=await action('save',{organizationId:'22222222-2222-4222-8222-222222222222',body:{...body,typeId:'activity-cancellation',priority:'urgent',headline:'ACCEPTANCE TEST — activity'}});
school=await action('publish',{id:school.id,revision:school.revision,reason:'Acceptance test'});assert.equal(school.status,'pending_review');
school=await action('approve',{id:school.id,revision:school.revision,reason:'Reviewed synthetic notice',eventReview:{decision:'no_reliable_match',note:'Synthetic fixture only.',changes:[]}},human);assert.equal(school.status,'active');
const approvedRevision=school.revision;
school=await action('save',{id:school.id,revision:school.revision,body:{...body,typeId:'activity-cancellation',priority:'urgent',headline:'ACCEPTANCE TEST — pending revision'}});
school=await action('publish',{id:school.id,revision:school.revision,reason:'Material revision'});assert.equal(school.status,'pending_review');
const record=await external.from('official_alert_records').select('public_revision').eq('id',school.id).single();assert.ifError(record.error);assert.equal(record.data.public_revision,approvedRevision);
config.criticalId=critical.id;config.schoolId=school.id;writeFileSync(path,JSON.stringify(config));
console.log('PASS: real Auth external Critical confirmation/publication, school human approval and pending material revision retaining the approved public revision. Ready for cross-database delivery checks.');
