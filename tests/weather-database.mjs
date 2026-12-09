import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createRequire} from 'node:module';
process.on('uncaughtException',e=>{console.error(e.message,e.detail||'',e.where||'');process.exit(1);});
const require=createRequire(import.meta.url),{PGlite}=require('../apps/sales/node_modules/@electric-sql/pglite'),db=new PGlite();
try{
 await db.exec('create role anon;create role authenticated;create role service_role bypassrls;grant usage on schema public to anon,authenticated,service_role;');
 await db.exec(readFileSync('supabase/migrations/20261206201000_nws_alert_tracking.sql','utf8'));
 await db.exec('set role anon');await assert.rejects(()=>db.query('select weather_claim()'),/permission denied/);await assert.rejects(()=>db.query('select * from weather_alert_records'),/permission denied/);await db.exec('reset role');
 assert.equal((await db.query('select weather_claim() s')).rows[0].s.state,'disabled');
 await db.exec("update weather_ingestion set enabled=true;set role service_role");
 let claim=(await db.query('select weather_claim() s')).rows[0].s;assert.equal(claim.state,'claimed');assert.equal((await db.query('select weather_claim() s')).rows[0].s.state,'waiting');
 const stamp=new Date(),later=new Date(Date.now()+3600000).toISOString(),before=new Date(Date.now()-60000).toISOString();
 const entry=(id,hash,type='Alert',refs=[])=>({id,hash:hash.repeat(64),materialHash:hash.repeat(64),districts:['dlpc'],refs,payload:{id,geometry:null,properties:{id,status:'Actual',scope:'Public',messageType:type,sent:stamp.toISOString(),effective:before,expires:later,description:'Isolated database fixture'}}});
 const finish=(token,entries,active,error=null)=>db.query('select weather_finish($1,$2,$3,$4,false,$5) s',[token,JSON.stringify(entries),active,error?null:new Date().toISOString(),error]);
 await finish(claim.token,[entry('a','a')],['a']);
 assert.equal((await db.query("select weather_public_status('dlpc') s")).rows[0].s.features.length,1);
 async function next(){await db.exec("update weather_ingestion set next_attempt=now()-interval '1 second'");return (await db.query('select weather_claim() s')).rows[0].s;}
 claim=await next();await finish(claim.token,[entry('a','a')],['a']);assert.equal((await db.query('select count(*)::int n from weather_alert_versions')).rows[0].n,1,'Duplicate records are idempotent');
 claim=await next();await finish(claim.token,[],[],'NWS outage');assert.equal((await db.query("select lifecycle from weather_alert_records where id='a'")).rows[0].lifecycle,'active','Outages must not resolve alerts');
 claim=await next();await finish(claim.token,[],[]);assert.equal((await db.query("select lifecycle from weather_alert_records where id='a'")).rows[0].lifecycle,'unconfirmed','Absence is not cancellation');assert.equal((await db.query("select weather_public_status('dlpc') s")).rows[0].s.partial,true);
 claim=await next();await finish(claim.token,[entry('b','b','Update',['a'])],['b']);assert.equal((await db.query("select lifecycle from weather_alert_records where id='a'")).rows[0].lifecycle,'superseded');
 claim=await next();await finish(claim.token,[entry('c','c','Cancel',['b'])],[]);assert.equal((await db.query("select lifecycle from weather_alert_records where id='b'")).rows[0].lifecycle,'cancelled');
 claim=await next();const old=entry('expired','d');old.payload.properties.expires=before;await finish(claim.token,[old],[]);assert.equal((await db.query("select lifecycle from weather_alert_records where id='expired'")).rows[0].lifecycle,'expired');
 claim=await next();await assert.rejects(()=>finish('00000000-0000-4000-8000-000000000000',[],[]),/lease is invalid/);
 const invalid=entry('invalid','e');invalid.payload.properties.status='Exercise';await assert.rejects(()=>finish(claim.token,[invalid],['invalid']),/Invalid NWS record/);assert.equal((await db.query("select count(*)::int n from weather_alert_records where id='invalid'")).rows[0].n,0);
 await finish(claim.token,[],[],'Controlled isolated failure');
 claim=await next();await db.exec('update weather_ingestion set enabled=false');assert.equal((await finish(claim.token,[],[])).rows[0].s.state,'disabled','Kill switch checked again at commit');
 await db.exec('update weather_ingestion set enabled=true');
 assert.equal((await db.query("select weather_public_status('vs') s")).rows[0].s.enabled,false);
 await db.exec("reset role;set role authenticated");await assert.rejects(()=>db.query('select weather_claim()'),/permission denied/);assert.equal((await db.query("select weather_public_status('dlpc') s")).rows[0].s.features.length,0);
 console.log('PASS: disabled rollout, service-only writes, public scoped reads, exclusive claims, idempotent history, updates, cancellation vs expiration, outage preservation and unconfirmed disappearance.');
}finally{await db.close();}
