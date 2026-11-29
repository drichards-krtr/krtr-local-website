import test from 'node:test';import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';import {PGlite} from '@electric-sql/pglite';
import {createPaymentService} from '../lib/payments/contract.mjs';
const uid=n=>`60000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const owner=uid(1),customer=uid(2),outsider=uid(3);let seq=100;
async function rpc(db,name,...args){return (await db.query(`select public.${name}(${args.map((_,i)=>'$'+(i+1)).join(',')}) value`,args)).rows[0].value;}
async function as(db,user,fn){await db.exec('begin;set local role authenticated');try{await db.query("select set_config('request.jwt.claim.sub',$1,true)",[user]);const result=await fn();await db.exec('commit');return result;}catch(e){await db.exec('rollback');throw e;}}
test('test customer is a permanent financial and inventory boundary',async t=>{
 const db=new PGlite();try{
 const finance=await readFile(new URL('./finance.test.mjs',import.meta.url),'utf8');await db.exec(finance.match(/await db.exec\(`(create role[\s\S]*?)`\);/)[1]);
 for(const f of (await readdir(new URL('../supabase/migrations/',import.meta.url))).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL('../supabase/migrations/'+f,import.meta.url),'utf8'));
 for(const id of [owner,customer,outsider])await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[id,id+'@example.invalid']);
 await db.exec('update sales_profiles set active=true');await db.query('insert into sales_owner(user_id) values($1)',[owner]);
 const act=(name,...args)=>as(db,owner,()=>rpc(db,name,...args));
 await act('sales_configure_tax','dlpc','Real fixture tax',0,false,false);
 await act('sales_configure_test_tax','dlpc','TEST fixture tax',0,false,false);
 const live=await act('sales_create_customer','Live fixture','dlpc');const sandbox=await act('sales_create_test_customer','KRTR Sales Portal Test Customer','dlpc');
 for(const org of [live,sandbox])await db.query('insert into sales_organization_members(organization_id,user_id,can_view,can_approve_assets,can_sign_agreements) values($1,$2,true,true,true)',[org,customer]);
 async function quote(org,code='P01',start='2030-09-02',end='2030-09-08'){
 const q=await act('sales_save_quote',org,JSON.stringify([{product_code:code,district_key:'dlpc',start_date:start,end_date:end,assets:[]}]));await act('sales_publish_quote',q,1);return q;}
 async function sign(q){return as(db,customer,()=>rpc(db,'sales_sign_quote',q,1,uid(seq++),'Test signer',true));}
 let liveAgreement,testAgreement,testInvoice;
 await t.test('only owner can create test customers; status cannot change or be inferred from a name',async()=>{
 await assert.rejects(as(db,outsider,()=>rpc(db,'sales_create_test_customer','Forbidden','dlpc')),/owner/);
 await assert.rejects(db.query('update sales_organizations set is_test=false where id=$1',[sandbox]),/permanent/);
 const ordinary=await act('sales_create_customer','KRTR Sales Portal Test Customer ordinary','dlpc');assert.equal((await db.query('select is_test from sales_organizations where id=$1',[ordinary])).rows[0].is_test,false);
 });
 await t.test('test and live can book the same exclusive dates; two test bookings still conflict',async()=>{
 liveAgreement=await sign(await quote(live));testAgreement=await sign(await quote(sandbox));
 await assert.rejects(async()=>sign(await quote(sandbox)),/unavailable|conflict/);
 const units=(await db.query('select is_test,slot from sales_inventory_units where agreement_id in($1,$2)',[liveAgreement,testAgreement])).rows;assert.equal(units.length,14);assert.equal(units.filter(u=>u.is_test).length,7);
 const inv=(await db.query('select * from sales_invoices where agreement_id=$1',[testAgreement])).rows[0];testInvoice=inv.id;assert.equal(inv.is_test,true);assert.ok(inv.invoice_number<0);assert.equal((await db.query("select invoice_number from sales_invoices where agreement_id=$1",[liveAgreement])).rows[0].invoice_number,1);
 assert.equal((await db.query('select count(*) n from sales_allocations where agreement_id=$1',[testAgreement])).rows[0].n,0);
 assert.equal((await db.query('select count(*) n from sales_allocations where agreement_id=$1',[liveAgreement])).rows[0].n,1);
 });
 await t.test('verified payment mode must match; separate event identities cannot collide with live',async()=>{
 const liveInvoice=(await db.query('select id from sales_invoices where agreement_id=$1',[liveAgreement])).rows[0].id;const now=new Date().toISOString();
 assert.equal((await as(db,customer,()=>rpc(db,'sales_payment_eligibility',testInvoice))).payment_mode,'test');
 await assert.rejects(rpc(db,'sales_record_provider_event',testInvoice,'stripe','same','same','captured',10000,'USD',now),/Live provider/);
 await assert.rejects(rpc(db,'sales_record_provider_event_mode',testInvoice,'stripe','same','same','captured',10000,'USD',now,false),/mode/);
 await assert.rejects(rpc(db,'sales_record_provider_event_mode',liveInvoice,'stripe','same','same','captured',10000,'USD',now,true),/mode/);
 await rpc(db,'sales_record_provider_event_mode',testInvoice,'stripe','same','same','captured',10000,'USD',now,true);
 await rpc(db,'sales_record_provider_event_mode',liveInvoice,'stripe','same','same','captured',10000,'USD',now,false);
 assert.equal((await db.query('select count(*) n from sales_payment_events where event_key=$1',['same'])).rows[0].n,2);
 assert.equal((await db.query('select count(*) n from sales_allocations where agreement_id=$1',[testAgreement])).rows[0].n,0);
 await assert.rejects(as(db,owner,()=>rpc(db,'sales_record_provider_event_live_base',testInvoice,'stripe','forbidden','forbidden','captured',10000,'USD',now)),/permission denied/);
 });
 await t.test('test artwork can be uploaded and approved; completed simulation never enables real fulfillment',async()=>{
 const asset=uid(seq++),logo=uid(seq++),media=uid(seq++);
 await act('sales_create_asset',asset,sandbox,'dlpc','Sandbox banner','banner','supplied');
 for(const [id,purpose,width,height] of [[logo,'logo',500,500],[media,'artwork',1800,200]]){
 await act('sales_begin_asset_upload',asset,purpose,id);await rpc(db,'sales_register_asset_media',id,owner,'fixture-'+id,'1','png',width,height,false,'a'.repeat(64));}
 await act('sales_save_asset_intake',asset,0,JSON.stringify({goal:'Test',approver:'Fixture',logo_media_id:logo}));
 await act('sales_publish_asset_version',asset,0,media,JSON.stringify({destination_url:'https://example.invalid/test'}),'initial');
 await as(db,customer,()=>rpc(db,'sales_review_asset',asset,1,uid(seq++),'approved','',testAgreement));
 const line=(await db.query('select snapshot from sales_agreements where id=$1',[testAgreement])).rows[0].snapshot.lines[0].line_id;
 await act('sales_bind_creative',testAgreement,line,'web_banner',null,asset,1);
 const state=await as(db,customer,()=>rpc(db,'sales_campaign_readiness',testAgreement));assert.ok(state.every(r=>r.simulation_ready&&!r.ready&&!r.fulfillment_allowed));
 const email=(await db.query('select subject from sales_private.asset_notice_outbox where action_path=$1',['/assets/'+asset])).rows;assert.ok(email.length>0);assert.ok(email.every(e=>e.subject.startsWith('[TEST]')));
 assert.equal((await db.query('select count(*) n from sales_live_inventory_units where agreement_id=$1',[testAgreement])).rows[0].n,0);
 });
 await t.test('test tax versions do not overwrite production settings or terms',async()=>{
 await act('sales_configure_test_tax','dlpc','TEST 10 percent',1000,true,true);
 const q=await quote(sandbox,'P01','2030-10-07','2030-10-13');const l=await quote(live,'P01','2030-10-07','2030-10-13');
 const rows=(await db.query('select quote_id,content from sales_quote_versions where quote_id in($1,$2)',[q,l])).rows;
 assert.equal(rows.find(r=>r.quote_id===q).content.tax_cents,1000);assert.equal(rows.find(r=>r.quote_id===q).content.is_test,true);assert.equal(rows.find(r=>r.quote_id===l).content.tax_cents,0);
 });
 await t.test('test readiness never permits live delivery and test notices stay outside ordinary work',async()=>{
 const states=await as(db,customer,()=>rpc(db,'sales_campaign_readiness',testAgreement));assert.ok(states.every(r=>!r.ready&&!r.fulfillment_allowed&&r.blocks.some(b=>b.code==='test_customer')));
 assert.equal((await db.query('select count(*) n from sales_notifications where organization_id=$1 and not is_test',[sandbox])).rows[0].n,0);
 const all=(await db.query('select message from sales_notifications where organization_id=$1',[sandbox])).rows;assert.ok(all.length>0);assert.ok(all.every(n=>n.message.startsWith('[TEST]')));
 await as(db,outsider,async()=>assert.equal((await db.query('select * from sales_invoices where is_test')).rows.length,0));
 });
 }finally{await db.close();}
});
test('payment contract rejects cross-mode checkout, refund, reconciliation and signed events',async()=>{
 let calls=0;const invoice=uid(9);const event={invoiceId:invoice,eventId:'event',transactionId:'transaction',kind:'captured',amountCents:100,currency:'USD',occurredAt:new Date().toISOString(),isTest:true};
 const provider={id:'stripe',mode:'live',async createHostedCheckout(){calls++;},async verifyNotification(){return [event];},async lookupPayment(){calls++;return [event];},async refund(){calls++;return [{...event,kind:'refunded'}];}};
 const store={async eligibility(){return {invoice_id:invoice,payment_mode:'test',eligible:true};},async authorizeRefund(){},async record(){calls++;}};
 const service=createPaymentService(provider,store);
 await assert.rejects(service.checkout(invoice,'https://example.invalid'),/mode/);await assert.rejects(service.refund(invoice,100,uid(10)),/mode/);await assert.rejects(service.reconcile(invoice),/mode/);await assert.rejects(service.notification('',{}),/mode/);assert.equal(calls,0);
 provider.mode='test';const testService=createPaymentService(provider,store);await testService.notification('',{});assert.equal(calls,1);
});
