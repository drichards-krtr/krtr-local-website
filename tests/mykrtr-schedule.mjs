import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{PGlite}=require('../apps/sales/node_modules/@electric-sql/pglite');const db=new PGlite();
try{
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,service_role;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);create table taxonomy_dimensions(key text primary key,applies_to text[]);create table taxonomy_terms(id uuid primary key,dimension text,slug text,name text,active boolean default true);create table profiles(id uuid primary key,is_admin boolean default false);create table events(id uuid primary key default gen_random_uuid(),nrcs_source_id uuid,status text,title text,start_at timestamp,end_at timestamp,real_world_status text,content_taxonomy jsonb,location_name text,address text,city text,state text,zip text);`);
 for(const file of ['20261205132134_mykrtr_membership_delivery.sql','20261205135825_mykrtr_delivery_hardening.sql','20261205160406_open_january_trial_enrollment.sql','20261205211911_mykrtr_five_am_delivery.sql','20261205212417_mykrtr_pilot_digest_window.sql'])await db.exec(readFileSync('supabase/migrations/'+file,'utf8'));

 const users=['aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb'];
 for(let i=0;i<2;i++){await db.query('insert into auth.users values($1,$2,now())',[users[i],'member'+i+'@example.com']);await db.query("select set_config('request.jwt.claim.sub',$1,false)",[users[i]]);await db.query('select mykrtr_save_preferences($1,true)',[{cadence:i?'weekly':'daily',preferences:{all:true,events:{},stories:{}},include_news:true,paused:false,unsubscribed:false}]);}
 await db.exec("update mykrtr_members set entitlement='pilot',entitled_from='2027-01-01',entitled_until='2028-01-01';update mykrtr_settings set sending_enabled=true");
 const def=(await db.query("select pg_get_functiondef('mykrtr_enqueue()'::regprocedure) as d")).rows[0].d;
 assert.match(def,/extract\(hour from local_now\)>=5/);
 await db.exec(def.replaceAll('now()',"current_setting('test.clock')::timestamptz"));
 for(const [clock,n] of [['2027-01-01T10:59:59Z',0],['2027-01-01T11:00:00Z',2],['2027-01-01T11:05:00Z',0],['2027-01-02T10:59:59Z',0],['2027-01-02T11:00:00Z',1],['2027-07-02T09:59:59Z',0],['2027-07-02T10:00:00Z',0],['2026-12-31T13:00:00Z',0],['2027-01-31T11:00:00Z',1],['2027-02-01T06:00:00Z',0]]){await db.query("select set_config('test.clock',$1,false)",[clock]);assert.equal((await db.query('select mykrtr_enqueue() as n')).rows[0].n,n,clock);}

 const prepare=(await db.query("select pg_get_functiondef('mykrtr_prepare(uuid,uuid,jsonb,jsonb,text,bigint)'::regprocedure) as d")).rows[0].d;
 await db.exec(prepare.replaceAll('now()',"current_setting('test.clock')::timestamptz"));
 const member=(await db.query('select * from mykrtr_members limit 1')).rows[0];
 for(const clock of ['2026-12-31T13:00:00Z','2027-02-01T06:00:00Z']){await db.query("select set_config('test.clock',$1,false)",[clock]);const j=(await db.query("insert into mykrtr_jobs(member_id,kind,service_date,job_key,preference_version,state,claim_token,lease_until) values($1,'digest',current_date,$2,1,'claimed',gen_random_uuid(),now()+interval '1 hour') returning *",[member.id,clock])).rows[0];assert.equal((await db.query('select mykrtr_prepare($1,$2,$3,$4,$5,1) as payload',[j.id,j.claim_token,{}, {},'member0@example.com'])).rows[0].payload,null);assert.equal((await db.query('select state from mykrtr_jobs where id=$1',[j.id])).rows[0].state,'cancelled');}
 console.log('PASS: no digest before 5am Central, daily and Friday weekly at 5am CST/CDT, no duplicate jobs; no digest enqueue outside January.');
}finally{await db.close();}
