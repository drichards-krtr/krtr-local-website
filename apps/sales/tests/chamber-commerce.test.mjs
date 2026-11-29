import test from 'node:test';import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';import {PGlite} from '@electric-sql/pglite';
const id=n=>`63000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
async function rpc(db,name,...args){return (await db.query(`select public.${name}(${args.map((_,i)=>'$'+(i+1)).join(',')}) value`,args)).rows[0].value;}
async function as(db,user,fn){await db.exec('begin;set local role authenticated');try{await db.query("select set_config('request.jwt.claim.sub',$1,true)",[user]);const value=await fn();await db.exec('commit');return value;}catch(e){await db.exec('rollback');throw e;}}
test('Chamber annual quotes, monthly collections, scope, goodwill and test isolation',async t=>{
 const db=new PGlite();try{
 const fixture=await readFile(new URL('./finance.test.mjs',import.meta.url),'utf8');await db.exec(fixture.match(/await db.exec\(`(create role[\s\S]*?)`\);/)[1]);
 for(const f of (await readdir(new URL('../supabase/migrations/',import.meta.url))).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL('../supabase/migrations/'+f,import.meta.url),'utf8'));
 const owner=id(1),client=id(2),outsider=id(3),chamber=id(4);let seq=100;
 for(const user of [owner,client,outsider])await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[user,user+'@example.invalid']);await db.exec('update sales_profiles set active=true');await db.query('insert into sales_owner(user_id) values($1)',[owner]);
 const act=(name,...args)=>as(db,owner,()=>rpc(db,name,...args));
 await db.exec("insert into sales_districts(district_key,name) values('vs','VS')");
 for(const district of ['dlpc','vs']){await act('sales_configure_tax',district,'Rounding fixture',1,true,false);await act('sales_configure_test_tax',district,'Test fixture',0,false,false);}
 const clock=async text=>db.exec(`create or replace function sales_private.web_now() returns timestamptz language sql volatile set search_path='' as $$select '${text}'::timestamptz$$;`);
 await clock('2026-11-29T12:00:00-06:00');
 async function customer(isTest=false){const org=await act(isTest?'sales_create_test_customer':'sales_create_customer','Chamber customer '+seq++,'dlpc','','','','');await db.query("insert into sales_organization_districts(organization_id,district_key) values($1,'vs')",[org]);await db.query('insert into sales_organization_members(organization_id,user_id,can_view,can_sign_agreements) values($1,$2,true,true)',[org,client]);return org;}
 const org=await customer();await db.query('insert into sales_chamber_links(chamber_id,organization_id,linked_by) values($1,$2,$3)',[chamber,org,owner]);
 const lines=['dlpc','vs'].map(d=>({product_code:'CH1',chamber_id:chamber,district_key:d,start_date:'2030-12-01',end_date:'2031-11-30',assets:[]}));
 const opportunity=(await db.query('select id from sales_opportunities where organization_id=$1 limit 1',[org])).rows[0].id;
 let quote,agreement,invoices;
 await t.test('twelve calendar months, per-district price and monthly rounding; rejects wrong dates/mixing/unlinked identities',async()=>{
 for(const bad of [{...lines[0],start_date:'2030-12-02'},{...lines[0],end_date:'2031-12-01'},{...lines[0],chamber_id:id(99)}])await assert.rejects(act('sales_save_quote',org,JSON.stringify([bad])),/months|link/);
 await assert.rejects(act('sales_save_quote',org,JSON.stringify([lines[0],{...lines[1],product_code:'P03'}])),/separate Chamber quote/);
 quote=await act('sales_save_quote',org,JSON.stringify(lines),null,null,[],opportunity);
 const c=(await db.query('select content from sales_quote_versions where quote_id=$1',[quote])).rows[0].content;
 assert.equal(c.advertising_cents,120000);assert.equal(c.tax_cents,24);assert.equal(c.total_cents,120024);assert.equal(c.monthly_total_cents,10002);assert.equal(c.billing_mode,'chamber_monthly');assert.equal(c.lines[0].end_date,'2031-11-30');
 await act('sales_publish_quote',quote,1);
 });
 await t.test('customer signature creates twelve invoices, no exclusive ad units and no commission before payment',async()=>{
 await assert.rejects(act('sales_sign_quote',quote,1,id(seq++),'Staff',true),/Customer signing/);
 agreement=await as(db,client,()=>rpc(db,'sales_sign_quote',quote,1,id(seq++),'Customer',true));
 invoices=(await db.query('select * from sales_invoices where agreement_id=$1 order by billing_month',[agreement])).rows;
 assert.equal(invoices.length,12);assert.ok(invoices.every(i=>i.advertising_cents===10000&&i.tax_cents===2&&i.invoice_kind==='chamber_month'));
 assert.equal((await db.query('select count(*) n from sales_allocations where agreement_id=$1',[agreement])).rows[0].n,0);
 assert.equal((await db.query('select count(*) n from sales_inventory_units where agreement_id=$1',[agreement])).rows[0].n,0);
 assert.equal(await as(db,client,()=>rpc(db,'sales_sign_quote',quote,1,id(seq++),'Customer',true)),agreement);
 await as(db,outsider,async()=>assert.equal((await db.query('select * from sales_chamber_contracts')).rows.length,0));
 });
 const pay=async(invoice,key)=>rpc(db,'sales_record_provider_event_mode',invoice.id,'chamber_fixture',key,key,'captured',invoice.total_cents,'USD',new Date().toISOString(),invoice.is_test);
 await t.test('only cleared current and initial month activate; late payment restores without extending term, monthly commission excludes tax',async()=>{
 await clock('2030-12-01T00:00:00-06:00');assert.ok((await rpc(db,'sales_chamber_sync_snapshot')).every(x=>!x.enabled));
 await pay(invoices[0],'initial');let s=await rpc(db,'sales_chamber_sync_snapshot');assert.equal(s.length,2);assert.ok(s.every(x=>x.enabled&&x.valid_until.startsWith('2031-01-01')));
 assert.equal((await db.query('select sum(amount_cents)::bigint n from sales_allocations where agreement_id=$1',[agreement])).rows[0].n,3000);
 assert.equal((await db.query('select stage from sales_opportunities where id=$1',[opportunity])).rows[0].stage,'won');
 await clock('2031-01-01T00:00:00-06:00');assert.ok((await rpc(db,'sales_chamber_sync_snapshot')).every(x=>!x.enabled));
 const eligible=await as(db,client,()=>rpc(db,'sales_payment_eligibility',invoices[1].id));assert.ok(eligible.eligible);
 await clock('2031-01-03T12:00:00-06:00');await pay(invoices[1],'late-month');assert.ok((await rpc(db,'sales_chamber_sync_snapshot')).every(x=>x.enabled&&x.valid_until.startsWith('2031-02-01')));
 const before=(await db.query('select count(*) n from sales_receipts')).rows[0].n;await rpc(db,'sales_record_provider_event_mode',invoices[1].id,'chamber_fixture','retry-event','late-month','captured',invoices[1].total_cents,'USD',new Date().toISOString(),false);assert.equal((await db.query('select count(*) n from sales_receipts')).rows[0].n,before);
 assert.equal((await db.query('select sum(amount_cents)::bigint n from sales_allocations where agreement_id=$1',[agreement])).rows[0].n,6000);
 await clock('2031-12-01T00:00:00-06:00');assert.ok((await rpc(db,'sales_chamber_sync_snapshot')).every(x=>!x.enabled));
 });
 await t.test('dated owner goodwill is truthful, expires at Central midnight and earns no commission',async()=>{
 const goodwillChamber=id(80);await act('sales_grant_chamber_goodwill',id(81),goodwillChamber,'dlpc','2026-12-01','2027-01-01','Verbal agreement; board meets after December 1');
 await assert.rejects(as(db,client,()=>rpc(db,'sales_grant_chamber_goodwill',id(82),goodwillChamber,'dlpc','2026-12-01','2027-01-01','Client cannot approve')),/Owner/);
 await clock('2026-11-30T23:59:59-06:00');const scheduled=(await rpc(db,'sales_chamber_sync_snapshot')).find(x=>x.chamber_id===goodwillChamber);assert.ok(scheduled.enabled);assert.equal(scheduled.valid_from,'2026-12-01');
 await clock('2026-12-01T00:00:00-06:00');assert.ok((await rpc(db,'sales_chamber_sync_snapshot')).find(x=>x.chamber_id===goodwillChamber).enabled);
 await clock('2027-01-01T00:00:00-06:00');assert.equal((await rpc(db,'sales_chamber_sync_snapshot')).find(x=>x.chamber_id===goodwillChamber).enabled,false);
 assert.equal((await db.query('select count(*) n from sales_agreements where snapshot::text like $1',['%'+goodwillChamber+'%'])).rows[0].n,0);
 });
 await t.test('manual receipt and deposit do not activate a month; scoped clearance uses the same monthly ledger',async()=>{
 await clock('2031-02-01T00:00:00-06:00');const invoice=invoices[2];const check=id(seq++);const today=new Date().toLocaleDateString('en-CA',{timeZone:'America/Chicago'});
 await act('sales_receive_check',invoice.id,check,'Chamber monthly fixture',today);assert.ok((await rpc(db,'sales_chamber_sync_snapshot')).filter(x=>x.chamber_id===chamber).every(x=>!x.enabled));
 await act('sales_update_check',check,'deposit',today);assert.ok((await rpc(db,'sales_chamber_sync_snapshot')).filter(x=>x.chamber_id===chamber).every(x=>!x.enabled));
 await assert.rejects(as(db,client,()=>rpc(db,'sales_update_check',check,'clear',today)),/denied|owner|manager/);
 await act('sales_update_check',check,'clear',today);assert.ok((await rpc(db,'sales_chamber_sync_snapshot')).filter(x=>x.chamber_id===chamber).every(x=>x.enabled));
 assert.equal((await db.query('select amount_cents from sales_allocations where invoice_id=$1',[invoice.id])).rows[0].amount_cents,3000);
 });
 await t.test('test monthly payments work but cannot activate CMS or create payable allocations',async()=>{
 await clock('2026-11-29T12:00:00-06:00');const testOrg=await customer(true),testChamber=id(90);await db.query('insert into sales_chamber_links(chamber_id,organization_id,linked_by) values($1,$2,$3)',[testChamber,testOrg,owner]);
 const q=await act('sales_save_quote',testOrg,JSON.stringify([{...lines[0],chamber_id:testChamber}]),null,null,[],(await db.query('select id from sales_opportunities where organization_id=$1 limit 1',[testOrg])).rows[0].id);await act('sales_publish_quote',q,1);
 assert.equal(await act('sales_authorize_chamber_link',testOrg,['dlpc']),false);
 const g=await as(db,client,()=>rpc(db,'sales_sign_quote',q,1,id(seq++),'Test Customer',true));const i=(await db.query('select * from sales_invoices where agreement_id=$1 order by billing_month',[g])).rows[0];await pay(i,'test-initial');
 assert.ok(i.is_test);assert.equal((await db.query('select count(*) n from sales_allocations where agreement_id=$1',[g])).rows[0].n,0);assert.ok(!(await rpc(db,'sales_chamber_sync_snapshot')).some(x=>x.chamber_id===testChamber));
 });
 await t.test('proposal revision selects one annual invoice, freezes choice, rounds annual tax and pays commission only on collection',async()=>{
 await clock('2026-11-29T12:00:00-06:00');const annualOrg=await customer(),annualChamber=id(200);
 await db.query('insert into sales_chamber_links(chamber_id,organization_id,linked_by) values($1,$2,$3)',[annualChamber,annualOrg,owner]);
 const opp=(await db.query('select id from sales_opportunities where organization_id=$1 limit 1',[annualOrg])).rows[0].id;
 const monthlyLine={...lines[0],chamber_id:annualChamber};
 const q=await act('sales_save_quote',annualOrg,JSON.stringify([monthlyLine]),null,null,[],opp);
 await assert.rejects(act('sales_save_quote',annualOrg,JSON.stringify([{...monthlyLine,billing_frequency:'quarterly'}]),null,null,[],opp),/monthly or annual/);
 await assert.rejects(act('sales_save_quote',annualOrg,JSON.stringify([{...monthlyLine,billing_frequency:'annual'},{...monthlyLine,district_key:'vs',billing_frequency:'monthly'}]),null,null,[],opp),/separate Chamber quote/);
 const annualLine={...monthlyLine,billing_frequency:'annual'};
 await act('sales_save_quote',annualOrg,JSON.stringify([annualLine]),q,1,[],opp);
 const versions=(await db.query('select version,content from sales_quote_versions where quote_id=$1 order by version',[q])).rows;
 assert.equal(versions[0].content.billing_mode,'chamber_monthly');assert.equal(versions[0].content.tax_cents,12);
 const c=versions[1].content;assert.equal(c.billing_mode,'chamber_annual');assert.equal(c.billing_frequency,'annual');assert.equal(c.tax_cents,6);assert.equal(c.total_cents,60006);assert.equal(c.monthly_total_cents,null);assert.match(c.policy_terms.billing,/One annual invoice/);assert.match(c.lines[0].deliverables.billing,/annual invoice/);
 await act('sales_publish_quote',q,2);
 const g=await as(db,client,()=>rpc(db,'sales_sign_quote',q,2,id(seq++),'Annual Customer',true));
 const rows=(await db.query('select * from sales_invoices where agreement_id=$1',[g])).rows;assert.equal(rows.length,1);assert.equal(rows[0].invoice_kind,'chamber_annual');assert.equal(rows[0].advertising_cents,60000);assert.equal(rows[0].total_cents,60006);
 assert.equal((await db.query('select count(*) n from sales_allocations where agreement_id=$1',[g])).rows[0].n,0);
 await clock('2030-12-01T00:00:00-06:00');assert.equal((await rpc(db,'sales_chamber_sync_snapshot')).find(x=>x.chamber_id===annualChamber).enabled,false);
 assert.ok((await as(db,client,()=>rpc(db,'sales_payment_eligibility',rows[0].id))).eligible);
 await pay(rows[0],'annual-full');let active=(await rpc(db,'sales_chamber_sync_snapshot')).find(x=>x.chamber_id===annualChamber);assert.ok(active.enabled);assert.ok(active.valid_until.startsWith('2031-12-01'));
 assert.equal((await db.query('select amount_cents from sales_allocations where invoice_id=$1',[rows[0].id])).rows[0].amount_cents,18000);
 await clock('2031-01-01T00:00:00-06:00');assert.ok((await rpc(db,'sales_chamber_sync_snapshot')).find(x=>x.chamber_id===annualChamber).enabled);
 await clock('2031-12-01T00:00:00-06:00');assert.equal((await rpc(db,'sales_chamber_sync_snapshot')).find(x=>x.chamber_id===annualChamber).enabled,false);
 await assert.rejects(act('sales_save_quote',annualOrg,JSON.stringify([monthlyLine]),q,2,[],opp),/accepted|committed|changed|revise/i);
 });
 await t.test('annual TEST checkout stays isolated and creates one simulated invoice without payable commission',async()=>{
 await clock('2026-11-29T12:00:00-06:00');const testOrg=await customer(true),testChamber=id(220);await db.query('insert into sales_chamber_links(chamber_id,organization_id,linked_by) values($1,$2,$3)',[testChamber,testOrg,owner]);
 const opp=(await db.query('select id from sales_opportunities where organization_id=$1 limit 1',[testOrg])).rows[0].id;
 const q=await act('sales_save_quote',testOrg,JSON.stringify([{...lines[0],chamber_id:testChamber,billing_frequency:'annual'}]),null,null,[],opp);await act('sales_publish_quote',q,1);
 const g=await as(db,client,()=>rpc(db,'sales_sign_quote',q,1,id(seq++),'Test annual',true));const rows=(await db.query('select * from sales_invoices where agreement_id=$1',[g])).rows;assert.equal(rows.length,1);assert.ok(rows[0].is_test);await pay(rows[0],'test-annual');
 assert.equal((await db.query('select count(*) n from sales_allocations where agreement_id=$1',[g])).rows[0].n,0);assert.ok(!(await rpc(db,'sales_chamber_sync_snapshot')).some(x=>x.chamber_id===testChamber));
 });
 }finally{await db.close();}
});
