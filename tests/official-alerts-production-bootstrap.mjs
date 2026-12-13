import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
process.on('uncaughtException',error=>{console.error(error.message,error.detail||'',error.where||'');process.exit(1);});
const require=createRequire(import.meta.url),{PGlite}=require('../apps/sales/node_modules/@electric-sql/pglite');
const owner='7336b2f6-bbfc-49a7-9f46-d5f23441a15e',ai='5e544285-7025-4ca5-977a-2d8fc3cefb91';
const authority=readFileSync('supabase/nrcs/migrations/20261205165406_official_alerts_authority.sql','utf8').replace(/commit;\s*$/i,'');
const bootstrap=readFileSync('supabase/official-alerts-production-bootstrap.sql','utf8');
async function setup(mfa){const db=new PGlite();await db.exec(`
 create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
 create table auth.users(id uuid primary key,email text);create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz,aal text,not_after timestamptz);
 create table auth.mfa_factors(user_id uuid,status text);
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql as $$select '{}'::jsonb$$;
 create type nrcs_staff_role as enum('admin','editor','producer','contributor');
 create table nrcs_staff_profiles(id uuid primary key,email text,role nrcs_staff_role,active boolean);
 create table nrcs_staff_districts(staff_id uuid,district_key text);
 create table nrcs_districts(district_key text primary key,enabled boolean);insert into nrcs_districts values('dlpc',true);
 create table taxonomy_terms(id uuid primary key default gen_random_uuid(),dimension text,slug text,name text,unique(dimension,slug));
 create function nrcs_current_role() returns nrcs_staff_role language sql as $$select role from nrcs_staff_profiles where id=auth.uid()$$;
 create function nrcs_can_access_district(text) returns boolean language sql as $$select true$$;
 insert into auth.users values('${owner}','drichards@krtrlocal.tv'),('${ai}','ai-agents@krtrlocal.tv');
 insert into nrcs_staff_profiles values('${owner}','drichards@krtrlocal.tv','admin',true),('${ai}','ai-agents@krtrlocal.tv','producer',true);
 ${mfa?`insert into auth.mfa_factors values('${owner}','verified');`:''}
 `);return db;}
const db=await setup(true);
try{await db.exec(authority+'\n'+bootstrap+'\ncommit;');
 const identities=(await db.query('select user_id,kind,grants from nrcs_actor_identities order by kind')).rows;
 assert.deepEqual(identities,[{user_id:ai,kind:'ai',grants:[]},{user_id:owner,kind:'human',grants:['publish_krtr']}]);
 assert.equal((await db.query('select count(*)::int as n from official_alert_audit')).rows[0].n,3);
 assert.equal((await db.query("select role from nrcs_staff_profiles where id=$1",[ai])).rows[0].role,'producer');
 assert.equal((await db.query('select enabled from official_alert_settings')).rows[0].enabled,false);
 assert.equal((await db.query('select count(*)::int as n from official_alert_organizations where not is_krtr')).rows[0].n,0);
}finally{await db.close();}
const denied=await setup(false);
try{await assert.rejects(()=>denied.exec(authority+'\n'+bootstrap+'\ncommit;'),/MFA changed/);await denied.exec('rollback;');assert.equal((await denied.query("select to_regclass('public.nrcs_actor_identities') as relation")).rows[0].relation,null);}finally{await denied.close();}
console.log('PASS: exact approved identities/grant, unchanged stored roles, audited internal issuer only, dormant activation, and atomic rollback when owner MFA is missing.');
