import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {authorizedScope,chamberView,chamberSave,chamberRequest} from '../lib/chamber-contract.mjs';
const id=n=>`61000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const account={id:id(1),name:'Chamber',city:'City',active:true,contact_name:null,contact_email:'private@example.invalid',contact_phone:null,notes:'private note',revision:3};
const catalog={accounts:[account,{...account,id:id(2),name:'Other district'}],districts:[{district_key:'dlpc',display_name:'DLPC'},{district_key:'vs',display_name:'VS'},{district_key:'unknown-sales',display_name:'CMS only'}],coverage:[{chamber_id:id(1),district_key:'dlpc',active:true},{chamber_id:id(1),district_key:'vs',active:true},{chamber_id:id(2),district_key:'vs',active:true}]};
const manager={owner:false,districts:['dlpc']};
test('scoped views hide other accounts, coverage, contacts and notes; owner sees CMS-only districts',()=>{
 assert.ok(!authorizedScope({owner:false,districts:[]}));assert.throws(()=>chamberView(catalog,{owner:false,districts:[]}),/authority/);
 const view=chamberView(catalog,manager);assert.equal(view.accounts.length,1);assert.equal(view.coverage.length,1);assert.equal(view.districts.length,1);assert.equal(view.accounts[0].contact_email,undefined);assert.equal(view.accounts[0].notes,undefined);assert.equal(view.accounts[0].canEditDetails,false);
 assert.equal(chamberView(catalog,{owner:true,districts:[]}).districts.length,3);
});
test('saves preserve hidden districts and private details; forged scope and account edits fail',()=>{
 const input={id:id(1),requestId:id(10),expected:3,details:null,coverage:{dlpc:false}};
 const saved=chamberSave(catalog,manager,input);assert.deepEqual(saved.coverage,{dlpc:false,vs:true});assert.equal(saved.account.contact_email,account.contact_email);
 assert.throws(()=>chamberSave(catalog,manager,{...input,coverage:{vs:false}}),/known districts/);
 assert.throws(()=>chamberSave(catalog,manager,{...input,details:{name:'Forged'}}),/Shared account/);
 assert.throws(()=>chamberSave(catalog,manager,{...input,id:id(2)}),/denied/);
 const create={...input,id:id(99),expected:null,details:{name:'Chamber',city:'City',active:false},coverage:{dlpc:true}};
 assert.equal(chamberSave(catalog,manager,create).account.name,'Chamber');assert.throws(()=>chamberSave(catalog,manager,{...create,coverage:{dlpc:false}}),/active district/);
 const owner={owner:true,districts:[]};assert.deepEqual(chamberSave({...catalog,accounts:[],coverage:[]},owner,{...create,coverage:{dlpc:true,vs:false}}).coverage,{dlpc:true});
});
test('bridge uses no-store, bounded timeout, exact canonical host and redirect rejection; errors stay actionable',async()=>{
 const env={SALES_CMS_CHAMBER_API_SECRET:'x'.repeat(64),SALES_CMS_CHAMBER_BASE_URL:'https://www.krtrlocal.tv'};
 let captured;await chamberRequest('',{body:{request_id:id(10)}},env,async(url,options)=>{captured={url,options};return Response.json({id:id(1)});});
 assert.equal(captured.url.href,'https://www.krtrlocal.tv/api/nrcs/chambers');assert.equal(captured.options.cache,'no-store');assert.equal(captured.options.redirect,'error');assert.ok(captured.options.signal);assert.equal(JSON.parse(captured.options.body).request_id,id(10));
 await assert.rejects(chamberRequest('',{}, {...env,SALES_CMS_CHAMBER_BASE_URL:'https://example.invalid/cms'}),/base URL/);
 await assert.rejects(chamberRequest('',{},env,async()=>{throw new Error('secret or network internals');}),/Retry this same form/);
 await assert.rejects(chamberRequest('',{},env,async()=>new Response(null,{status:409})),/Reload/);
 await assert.rejects(chamberRequest('',{},env,async()=>new Response(null,{status:401})),/credential/);
});
test('Sales database grants manager scope only to current owner and assigned district/regional managers',async()=>{
 const db=new PGlite();try{
 const fixture=await readFile(new URL('./finance.test.mjs',import.meta.url),'utf8');await db.exec(fixture.match(/await db.exec\(`(create role[\s\S]*?)`\);/)[1]);
 for(const file of (await readdir(new URL('../supabase/migrations/',import.meta.url))).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'));
 for(let n=1;n<=6;n++)await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[id(n),`fixture${n}@example.invalid`]);await db.exec('update sales_profiles set active=true');
 await db.query('insert into sales_owner(user_id) values($1)',[id(1)]);
 await db.query("insert into sales_staff_scopes(user_id,role,district_key) values($1,'district_manager','dlpc'),($2,'salesperson','dlpc'),($3,'production_agent','dlpc')",[id(2),id(3),id(4)]);
 const region=id(80);await db.query('insert into sales_regions(id,name) values($1,$2)',[region,'Fixture Region']);await db.query("update sales_districts set region_id=$1 where district_key='dlpc'",[region]);await db.query("insert into sales_staff_scopes(user_id,role,region_id) values($1,'regional_manager',$2)",[id(5),region]);
 const scope=async n=>{await db.exec('begin;set local role authenticated');try{await db.query("select set_config('request.jwt.claim.sub',$1,true)",[id(n)]);return (await db.query('select sales_chamber_admin_scope() value')).rows[0].value;}finally{await db.exec('rollback');}};
 assert.ok((await scope(1)).owner);assert.deepEqual((await scope(2)).districts,['dlpc']);assert.deepEqual((await scope(5)).districts,['dlpc']);
 for(const n of [3,4,6])assert.equal(authorizedScope(await scope(n)),false);
 await db.query('update sales_profiles set active=false where id=$1',[id(2)]);assert.equal(authorizedScope(await scope(2)),false);
 await db.exec('set role anon');await assert.rejects(db.query('select sales_chamber_admin_scope()'),/permission denied/);
 }finally{await db.close();}
});
