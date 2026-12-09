import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createRequire} from 'node:module';import vm from 'node:vm';import path from 'node:path';import {randomUUID} from 'node:crypto';
const require=createRequire(import.meta.url),ts=require('typescript'),{PGlite}=require('../apps/sales/node_modules/@electric-sql/pglite');
function load(file){const filename=path.resolve(file),m={exports:{}};const js=ts.transpileModule(readFileSync(filename,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;vm.runInThisContext('(function(require,module,exports){'+js+'})',{filename})(n=>n.startsWith('.')?load(path.resolve(path.dirname(filename),n)+'.ts'):require(n),m,m.exports);return m.exports;}
const {renderCancellationNotice,processBillingNotices}=load('lib/mykrtr/billingNotice.ts'),db=new PGlite();
try{
 const boot=readFileSync('tests/mykrtr-trial.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1];await db.exec(boot);
 for(const f of ['20261205132134_mykrtr_membership_delivery.sql','20261205135825_mykrtr_delivery_hardening.sql','20261205160406_open_january_trial_enrollment.sql','20261205165408_official_alerts_public_delivery.sql','20261205211911_mykrtr_five_am_delivery.sql','20261205212417_mykrtr_pilot_digest_window.sql','20261205220811_mykrtr_billing_lifecycle.sql','20261206125718_mykrtr_billing_confirmation.sql','20261206141234_mykrtr_pilot_transition.sql','20261206143135_mykrtr_live_launch_gates.sql','20261206154147_mykrtr_cancellation_notices.sql'])await db.exec(readFileSync('supabase/migrations/'+f,'utf8'));
 const user=randomUUID(),member=randomUUID(),now=Math.floor(Date.now()/1000),state={subscription:'sub_test',customer:'cus_test',status:'active',accessUntil:now+86400,accessKind:'paid',cancelAt:now+86400,cancelAtPeriodEnd:false};
 await db.query('insert into auth.users values($1,$2,now())',[user,'fixture@example.invalid']);await db.query('insert into mykrtr_members(id,user_id) values($1,$2)',[member,user]);
 for(const table of ['mykrtr_billing_accounts','mykrtr_live_billing_accounts']){
  await db.query(`insert into ${table}(member_id,customer_id,subscription_id) values($1,'cus_test','sub_test')`,[member]);
  await db.query(`update ${table} set state=$2 where member_id=$1`,[member,state]);
  await db.query(`update ${table} set state=$2 where member_id=$1`,[member,state]);
 }
 const count=async()=>Number((await db.query('select count(*) as n from mykrtr_billing_notices')).rows[0].n);
 assert.equal(await count(),2,'Sandbox/live independently enqueue exactly once');
 await db.query('update mykrtr_billing_accounts set state=$2 where member_id=$1',[member,{...state,cancelAt:null}]);
 assert.equal((await db.query("select state from mykrtr_billing_notices where mode='sandbox'")).rows[0].state,'cancelled');
 await db.query('update mykrtr_billing_accounts set state=$2 where member_id=$1',[member,state]);assert.equal(await count(),3,'Re-cancellation creates a new acknowledgment');
 await db.exec('set role authenticated');await assert.rejects(()=>db.query('select * from mykrtr_billing_notices'));await assert.rejects(()=>db.query('select * from mykrtr_claim_billing_notices()'));await db.exec('reset role');
 const jobs=(await db.query('select * from mykrtr_claim_billing_notices()')).rows;assert.equal(jobs.length,2);assert.equal((await db.query('select * from mykrtr_claim_billing_notices()')).rows.length,0,'Leases prevent concurrent sends');
 const job=jobs[0];const prepare=p=>db.query('select mykrtr_prepare_billing_notice($1,$2,$3) as p',[job.id,job.lease_token,p]);
 assert.deepEqual((await prepare({to:['fixture@example.invalid'],text:'original'})).rows[0].p,{to:['fixture@example.invalid'],text:'original'});
 assert.equal((await prepare({text:'mutated'})).rows[0].p.text,'original','Retries preserve exact payload');
 await db.query("update mykrtr_billing_notices set prepared_at=now()-interval '24 hours' where id=$1",[job.id]);assert.equal((await prepare({})).rows[0].p,null,'Expired provider dedup window requires review');
 const j=jobs[1];await db.query("update mykrtr_billing_notices set provider_id='email_test',state='accepted',payload=$2 where id=$1",[j.id,{to:['fixture@example.invalid']}]);
 for(const type of ['email.delivered','email.bounced','email.sent']){await db.query('insert into mykrtr_webhook_events(id,provider_id,event_type,occurred_at) values($1,$2,$3,now())',[randomUUID(),'email_test',type]);await db.exec('select mykrtr_apply_billing_notice_events()');}
 assert.equal((await db.query('select state from mykrtr_billing_notices where id=$1',[j.id])).rows[0].state,'bounced','Out-of-order events cannot undo bounce');
 const rendered=renderCancellationNotice(state,{origin:'https://www.krtrlocal.tv',postal:'Test postal address',sandbox:true});assert.match(rendered.text,/current access remains available until/);assert.match(rendered.text,/CST|CDT/);assert.match(rendered.text,/outstanding balance remains payable/);assert.doesNotMatch(rendered.text,/won.t be charged again/);assert.match(rendered.subject,/Sandbox/);
 // The sender retries with the same payload/key, and restricts sandbox recipients.
 let sent=0,finished;const fake={rpc:async name=>name==='mykrtr_claim_billing_notices'?{data:[{...job,mode:'sandbox',snapshot:state,attempts:1}]}:name==='mykrtr_prepare_billing_notice'?{data:{text:'immutable',to:['fixture@example.invalid']}}:{data:null},auth:{admin:{getUserById:async()=>({data:{user:{id:user,email:'fixture@example.invalid',email_confirmed_at:'verified'}}})}},from(table){return {select(){return this},eq(){return this},single:async()=>({data:{user_id:user}}),maybeSingle:async()=>({data:null}),update(p){finished=p;return this},then(ok){return Promise.resolve({}).then(ok)}}}};
 process.env.MYKRTR_BILLING_SANDBOX_USERS=user;
 const settings={from_email:'my@krtrlocal.tv',reply_to:'hello@krtrlocal.tv',postal_address:'Test postal address'};
 await processBillingNotices(fake,settings,'test','https://www.krtrlocal.tv',async(url,p)=>{sent++;assert.equal(p.headers['Idempotency-Key'],'mykrtr/billing-notice/'+job.id);assert.equal(JSON.parse(p.body).text,'immutable');return new Response('{}',{status:500})});assert.equal(finished.state,'pending');
 process.env.MYKRTR_BILLING_SANDBOX_USERS='';await processBillingNotices(fake,settings,'test','https://www.krtrlocal.tv',async()=>{sent++;throw Error('must not send')});assert.equal(sent,1,'Unauthorized sandbox recipient never receives mail');
 console.log('PASS: cancellation capture, environment isolation, replay deduplication, undo/re-cancel, leases, immutable retries, dedup expiry, access copy, recipient restrictions and delivery events.');
}finally{await db.close();}
