import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createRequire} from 'node:module';import vm from 'node:vm';import path from 'node:path';import {randomUUID} from 'node:crypto';
const require=createRequire(import.meta.url),ts=require('typescript'),{PGlite}=require('../apps/sales/node_modules/@electric-sql/pglite');
function load(file){const filename=path.resolve(file),m={exports:{}};const js=ts.transpileModule(readFileSync(filename,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;vm.runInThisContext('(function(require,module,exports){'+js+'})',{filename})(n=>n.startsWith('.')?load(path.resolve(path.dirname(filename),n)+'.ts'):require(n),m,m.exports);return m.exports;}
const {invoiceAuthentication}=load('lib/mykrtr/billingAuthentication.ts'),{renderAuthenticationNotice}=load('lib/mykrtr/billingNotice.ts'),db=new PGlite();
try{
 const invoice={id:'in_auth',customer:'cus_auth',livemode:false,status:'open',amount_remaining:500,currency:'usd',hosted_invoice_url:'https://invoice.stripe.com/i/test_auth'};
 let intent={id:'pi_auth',customer:'cus_auth',livemode:false,status:'requires_action'};
 const provider={invoicePayments:{list:async()=>({has_more:false,data:[{invoice:'in_auth',payment:{type:'payment_intent',payment_intent:'pi_auth'}}]})},paymentIntents:{retrieve:async()=>intent}};
 const auth=await invoiceAuthentication(provider,invoice,'cus_auth',false);assert.equal(auth.paymentIntent,'pi_auth');
 assert.equal(await invoiceAuthentication(provider,{...invoice,status:'paid'},'cus_auth',false),null);
 intent={...intent,status:'succeeded'};assert.equal(await invoiceAuthentication(provider,invoice,'cus_auth',false),null);intent={...intent,status:'requires_action'};
 await assert.rejects(()=>invoiceAuthentication(provider,{...invoice,customer:'cus_other'},'cus_auth',false),/ownership/);
 await assert.rejects(()=>invoiceAuthentication(provider,{...invoice,livemode:true},'cus_auth',false),/environment/);
 await assert.rejects(()=>invoiceAuthentication(provider,{...invoice,hosted_invoice_url:'https://invoice.stripe.com.evil.example/i/test'},'cus_auth',false),/link/);
 intent={...intent,customer:'cus_other'};await assert.rejects(()=>invoiceAuthentication(provider,invoice,'cus_auth',false),/ownership/);intent={...intent,customer:'cus_auth'};
 const boot=readFileSync('tests/mykrtr-trial.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1];await db.exec(boot);
 for(const f of ['20261205132134_mykrtr_membership_delivery.sql','20261205135825_mykrtr_delivery_hardening.sql','20261205160406_open_january_trial_enrollment.sql','20261205165408_official_alerts_public_delivery.sql','20261205211911_mykrtr_five_am_delivery.sql','20261205212417_mykrtr_pilot_digest_window.sql','20261205220811_mykrtr_billing_lifecycle.sql','20261206125718_mykrtr_billing_confirmation.sql','20261206141234_mykrtr_pilot_transition.sql','20261206143135_mykrtr_live_launch_gates.sql','20261206154147_mykrtr_cancellation_notices.sql','20261206155958_mykrtr_payment_authentication_notices.sql'])await db.exec(readFileSync('supabase/migrations/'+f,'utf8'));

 const user=randomUUID(),member=randomUUID(),now=Math.floor(Date.now()/1000),state={subscription:'sub_auth',customer:'cus_auth',status:'active',accessUntil:now+7*86400,accessKind:'payment_grace',cancelAt:null,cancelAtPeriodEnd:false};
 await db.query('insert into auth.users values($1,$2,now())',[user,'fixture@example.invalid']);await db.query('insert into mykrtr_members(id,user_id) values($1,$2)',[member,user]);
 const fact={id:'in_auth',subscription:'sub_auth',status:'open',remaining:500,authentication:auth};
 for(const table of ['mykrtr_billing_accounts','mykrtr_live_billing_accounts']){
  await db.query(`insert into ${table}(member_id,customer_id,subscription_id,state) values($1,'cus_auth','sub_auth',$2)`,[member,state]);
  const invoices=table.replace('accounts','invoices');
  await db.query(`insert into ${invoices}(invoice_id,member_id,subscription_id,fact) values('in_auth',$1,'sub_auth',$2)`,[member,fact]);
  await db.query(`update ${invoices} set fact=$1 where invoice_id='in_auth'`,[fact]);
  await db.query(`update ${table} set state=$2 where member_id=$1`,[member,{...state,attention:false}]);
 }
 let jobs=(await db.query('select * from mykrtr_billing_notices')).rows;assert.equal(jobs.length,2,'One per invoice/payment in each isolated environment');assert.ok(jobs.every(j=>j.kind==='authentication'&&j.state==='pending'),'Cancellation trigger leaves authentication notices alone');
 await db.exec('set role authenticated');await assert.rejects(()=>db.query('select * from mykrtr_billing_notices'));await db.exec('reset role');
 await db.query("update mykrtr_billing_invoices set fact=$1 where invoice_id='in_auth'",[{...fact,status:'paid',remaining:0,authentication:null}]);
 jobs=(await db.query('select * from mykrtr_claim_billing_notices()')).rows;assert.equal(jobs.length,1);assert.equal(jobs[0].mode,'live','Paid before send cancels stale notice without crossing environments');
 await db.query("update mykrtr_live_billing_invoices set fact=$1 where invoice_id='in_auth'",[{...fact,authentication:{...auth,paymentIntent:'pi_new'}}]);
 assert.equal((await db.query("select count(*)::int as n from mykrtr_billing_notices where mode='live' and payment_intent_id='pi_new'")).rows[0].n,1,'A new authentication payment has a distinct deduplication identity');
 const rendered=renderAuthenticationNotice({authentication:auth,accessUntil:state.accessUntil,accessKind:'payment_grace'},{origin:'https://www.krtrlocal.tv',postal:'Test postal address',sandbox:true});
 assert.match(rendered.text,/\$5.00/);assert.match(rendered.text,/has not been completed/);assert.match(rendered.text,/grace period/);assert.match(rendered.text,/CST|CDT/);assert.match(rendered.html,/href="https:\/\/invoice.stripe.com/);assert.doesNotMatch(rendered.html,/client_secret|List-Unsubscribe/);
 assert.throws(()=>renderAuthenticationNotice({authentication:{...auth,url:'javascript:alert(1)'}},{origin:'https://www.krtrlocal.tv',postal:'Test',sandbox:true}),/Invalid/);
 console.log('PASS: provider ownership and mode, current authentication state, secure invoice URL, atomic notice capture, replay deduplication, paid-before-send suppression, separate environments and actionable grace-period copy.');
}finally{await db.close();}
