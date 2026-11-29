import test from 'node:test';import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';import {PGlite} from '@electric-sql/pglite';
import {bridgeSignature,verifyBridge,mediaToken,verifyMediaToken,publicDestination} from '../lib/website-contract.mjs';
const uid=n=>`70000000-0000-4000-8000-${String(n).padStart(12,'0')}`;let seq=100;
async function rpc(db,name,...args){return (await db.query(`select public.${name}(${args.map((_,i)=>'$'+(i+1)).join(',')}) value`,args)).rows[0].value;}
async function as(db,user,fn){await db.exec('begin;set local role authenticated');try{await db.query("select set_config('request.jwt.claim.sub',$1,true)",[user]);const r=await fn();await db.exec('commit');return r;}catch(e){await db.exec('rollback');throw e;}}
test('website eligibility, atomic rotation, archive credit and source-aware tracking',async t=>{
const db=new PGlite();try{
 const fixture=await readFile(new URL('./finance.test.mjs',import.meta.url),'utf8');await db.exec(fixture.match(/await db.exec\(`(create role[\s\S]*?)`\);/)[1]);
 for(const f of (await readdir(new URL('../supabase/migrations/',import.meta.url))).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL('../supabase/migrations/'+f,import.meta.url),'utf8'));
 const owner=uid(1),customer=uid(2),outsider=uid(3);
 for(const id of [owner,customer,outsider])await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[id,id+'@example.invalid']);await db.exec('update sales_profiles set active=true');await db.query('insert into sales_owner(user_id) values($1)',[owner]);
 const act=(name,...args)=>as(db,owner,()=>rpc(db,name,...args));
 await act('sales_configure_tax','dlpc','No tax fixture',0,false,false);await act('sales_configure_test_tax','dlpc','Test no tax',0,false,false);
 const clock=async value=>db.exec(`create or replace function sales_private.web_now() returns timestamptz language sql volatile set search_path='' as $$select '${value}'::timestamptz$$;`);
 await clock('2030-03-04T12:00:00-06:00');
 async function material(org,g,line,kind,slot){
 const asset=uid(seq++),logo=uid(seq++),image=uid(seq++);await act('sales_create_asset',asset,org,'dlpc',slot,kind,'supplied');
 for(const [id,purpose,w,h,alpha] of [[logo,'logo',500,500,false],[image,'artwork',kind==='banner'?1800:kind==='logo'?500:1080,kind==='banner'?200:kind==='logo'?500:1080,kind==='logo']]){
 await act('sales_begin_asset_upload',asset,purpose,id);await rpc(db,'sales_register_asset_media',id,owner,'fixture-'+id,'1','png',w,h,alpha,'a'.repeat(64));}
 await act('sales_save_asset_intake',asset,0,JSON.stringify({goal:'Fixture',approver:'Fixture customer',logo_media_id:logo}));
 await act('sales_publish_asset_version',asset,0,image,JSON.stringify({destination_url:'https://example.invalid/offer',recognition:'Coverage supported by advertiser',post_copy:'Advertiser credit'}),'initial');
 await as(db,customer,()=>rpc(db,'sales_review_asset',asset,1,uid(seq++),'approved','',g));await act('sales_bind_creative',g,line,slot,null,asset,1);return {asset,image};
 }
 async function booking(code='P02',isTest=false,start='2030-03-04',end=code==='P01'?'2030-03-10':'2030-03-17'){
 const org=await act(isTest?'sales_create_test_customer':'sales_create_customer','Website fixture '+seq,'dlpc');await db.query('insert into sales_organization_members(organization_id,user_id,can_view,can_approve_assets,can_sign_agreements) values($1,$2,true,true,true)',[org,customer]);
 const q=await act('sales_save_quote',org,JSON.stringify([{product_code:code,district_key:'dlpc',start_date:start,end_date:end,assets:[]}]));await act('sales_publish_quote',q,1);
 const g=await as(db,customer,()=>rpc(db,'sales_sign_quote',q,1,uid(seq++),'Fixture signer',true));const line=(await db.query('select snapshot from sales_agreements where id=$1',[g])).rows[0].snapshot.lines[0].line_id;
 const inv=(await db.query("select * from sales_invoices where agreement_id=$1 and invoice_kind='agreement'",[g])).rows[0];
 const m=await material(org,g,line,code==='P08'?'logo':'banner',code==='P08'?'coverage_logo':'web_banner');
 if(code==='P08')await material(org,g,line,'social','social_image');
 return {org,g,line,inv,...m};
 }
 const pay=b=>rpc(db,'sales_record_provider_event_mode',b.inv.id,'web_fixture','pay-'+b.g,b.g,'captured',b.inv.total_cents,'USD',new Date().toISOString(),b.inv.is_test);
 const serve=(code='P02',id=uid(seq++),source='district')=>rpc(db,'sales_serve_web_ad','dlpc',code,id,source);
 let first,second;
 await t.test('unpaid and test material never becomes public; permissions stay private',async()=>{
 first=await booking();assert.equal(await serve(),null);await pay(first);
 const sandbox=await booking('P01',true);await pay(sandbox);assert.equal(await serve('P01'),null);
 await assert.rejects(as(db,customer,()=>serve()),/permission denied/);
 await as(db,outsider,async()=>assert.equal((await db.query('select * from sales_web_deliveries')).rows.length,0));
 });
 await t.test('new advertiser does not catch up to historical selections; retries never advance rotation',async()=>{
 for(let n=0;n<40;n++)assert.equal((await serve()).material.asset_id,first.asset);
 second=await booking();await pay(second);const counts=new Map();
 for(let n=0;n<20;n++){const r=await serve();counts.set(r.material.asset_id,(counts.get(r.material.asset_id)||0)+1);}assert.equal(counts.get(first.asset),10);assert.equal(counts.get(second.asset),10);
 const id=uid(seq++);const a=await serve('P02',id);const before=(await db.query("select last_line from sales_private.web_rotation where product_code='P02'")).rows[0].last_line;
 assert.deepEqual(await serve('P02',id),a);assert.equal((await db.query("select last_line from sales_private.web_rotation where product_code='P02'")).rows[0].last_line,before);
 await assert.rejects(serve('P03',id),/identity changed/);
 });
 await t.test('selection is not an impression; repeated visibility/click events are deduplicated',async()=>{
 const id=uid(seq++);const d=await serve('P02',id,'root');await rpc(db,'sales_web_delivery',d.delivery_id,'impression');await rpc(db,'sales_web_delivery',d.delivery_id,'impression');await rpc(db,'sales_web_delivery',d.delivery_id,'click');await rpc(db,'sales_web_delivery',d.delivery_id,'click');
 const row=(await db.query('select impression_at,click_at from sales_web_deliveries where id=$1',[d.delivery_id])).rows[0];assert.ok(row.impression_at&&row.click_at);
 const report=await as(db,customer,()=>rpc(db,'sales_web_report',d.material.asset_id===first.asset?first.g:second.g,'2030-03-04','2030-03-04'));assert.equal(report.impressions,1);assert.equal(report.clicks,1);assert.ok(report.selections>1);assert.ok(report.by_asset.some(r=>r.source==='root'));
 const future=await as(db,customer,()=>rpc(db,'sales_web_report',first.g,'2030-03-05','2030-03-06'));assert.equal(future.coverage,'unavailable');
 const spanning=await as(db,customer,()=>rpc(db,'sales_web_report',first.g,'2030-03-04','2030-03-06'));assert.equal(spanning.coverage,'partial');
 });
 await t.test('new intake and manager withdrawal invalidate already-issued public delivery',async()=>{
 const current=await serve();const b=current.material.asset_id===first.asset?first:second;
 await act('sales_save_asset_intake',b.asset,1,JSON.stringify({goal:'Changed',approver:'Customer'}));assert.equal(await rpc(db,'sales_web_delivery',current.delivery_id),null);
 const other=b===first?second:first;const d=await serve();assert.equal(d.material.asset_id,other.asset);
 await assert.rejects(as(db,customer,()=>rpc(db,'sales_withdraw_web_line',other.g,other.line,'Customer cannot bypass staff',true)),/manager/);
 await act('sales_withdraw_web_line',other.g,other.line,'Stop website fulfillment',true);assert.equal(await rpc(db,'sales_web_delivery',d.delivery_id),null);assert.equal(await serve(),null);
 });
 await t.test('original publication receives its approved sponsor even when first read after term; later edits do not replace it',async()=>{
 const cover=await booking('P08');await pay(cover);const story=uid(seq++);
 await clock('2030-04-01T12:00:00-05:00');
 const c=await rpc(db,'sales_capture_article_credit',story,'dlpc','P08','2030-03-04T12:00:00-06:00');assert.equal(c.material.asset_id,cover.asset);
 await act('sales_withdraw_web_line',cover.g,cover.line,'Future coverage no longer eligible',true);
 assert.deepEqual(await rpc(db,'sales_capture_article_credit',story,'dlpc','P07','2030-03-04T12:00:00-06:00'),c);
 const display=await rpc(db,'sales_select_article_credit',story,uid(seq++),'root');assert.equal(display.material.asset_id,cover.asset);assert.ok(await rpc(db,'sales_web_delivery',display.delivery_id,'impression'));
 const noCredit=await rpc(db,'sales_capture_article_credit',uid(seq++),'dlpc','P08','2030-03-04T11:59:59-06:00');assert.equal(noCredit,null);
 });
 await t.test('Central midnight switches Calendar sponsors and root/DLPC use the same homepage booking',async()=>{
 await clock('2030-03-16T23:59:59-05:00');const closing=await booking('P06',false,'2030-03-03','2030-03-16');await pay(closing);
 const next=await booking('P06',false,'2030-03-17','2030-03-30');await pay(next);
 const before=await serve('P06');assert.equal(before.material.asset_id,closing.asset);
 await clock('2030-03-17T00:00:00-05:00');assert.equal(await rpc(db,'sales_web_delivery',before.delivery_id),null);
 assert.equal((await serve('P06')).material.asset_id,next.asset);
 const home=await booking('P01');await pay(home);await clock('2030-03-04T12:00:00-06:00');assert.equal((await serve('P01',uid(seq++),'root')).material.asset_id,home.asset);assert.equal((await serve('P01')).material.asset_id,home.asset);
 });
}finally{await db.close();}
});
test('bridge signature freshness, exact body identity, public media tokens and redirects',()=>{
 const key='k'.repeat(64),now=Date.now(),stamp=String(now),body='{"op":"serve"}';const signature=bridgeSignature(body,stamp,key);
 assert.ok(verifyBridge(body,stamp,signature,key,now));assert.ok(!verifyBridge(body+' ',stamp,signature,key,now));assert.ok(!verifyBridge(body,stamp,signature,key,now+61000));
 const token=mediaToken('delivery',uid(90),key,now,uid(91));assert.equal(verifyMediaToken(token,key,now).storyId,uid(91));assert.throws(()=>verifyMediaToken(token+'bad',key,now));assert.throws(()=>verifyMediaToken(token,key,now+610000));
 assert.equal(publicDestination('javascript:alert(1)'),null);assert.equal(publicDestination('https://user:pass@example.invalid'),null);assert.equal(publicDestination('https://example.invalid/offer'),'https://example.invalid/offer');
});
