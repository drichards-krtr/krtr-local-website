import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{PGlite}=require('../apps/sales/node_modules/@electric-sql/pglite');
const db=new PGlite();
try {
 await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; grant usage on schema auth,public to anon,authenticated,service_role;
 create function auth.jwt() returns jsonb language sql as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
 create function auth.uid() returns uuid language sql as $$select (auth.jwt()->>'sub')::uuid$$;
 create table profiles(id uuid primary key,is_admin boolean default false);
 insert into profiles values('10000000-0000-4000-8000-000000000001',true);
 create function is_admin() returns boolean language sql security definer set search_path=public as $$select exists(select 1 from public.profiles where id=auth.uid() and is_admin)$$;
 create table nomination_submissions(submitted_at timestamptz);
 insert into nomination_submissions values(now()-interval '366 days'),(now());
 create table official_alert_subscriptions(user_id uuid); alter table official_alert_subscriptions enable row level security;
 create policy alert_subscription_owner on official_alert_subscriptions for select to authenticated using(user_id=auth.uid());
 create function increment_ad_daily_impressions(date,uuid[]) returns void language sql security definer as $$select$$;
 create table trigger_probe(id integer);
 create function handle_new_user() returns trigger language plpgsql security definer as $$begin return new; end$$;
 create function prevent_nomination_voting_overlap() returns trigger language plpgsql security definer as $$begin return new; end$$;
 create function prevent_nomination_voting_force_open_conflict() returns trigger language plpgsql security definer as $$begin return new; end$$;
 create function enforce_nomination_voting_finalist_limit() returns trigger language plpgsql security definer as $$begin return new; end$$;
 create trigger probe before insert on trigger_probe for each row execute function handle_new_user();
 grant insert on trigger_probe to authenticated;
 grant execute on all functions in schema public to anon,authenticated,service_role;`);
 await db.exec(readFileSync('supabase/migrations/20261206200000_targeted_function_security.sql','utf8'));
 for(const role of ['anon','authenticated']) {
  assert.equal((await db.query(`select has_function_privilege('${role}','increment_ad_daily_impressions(date,uuid[])','execute') allowed`)).rows[0].allowed,false);
  assert.equal((await db.query(`select has_function_privilege('${role}','handle_new_user()','execute') allowed`)).rows[0].allowed,false);
 }
 await db.exec('set role anon');
 await assert.rejects(()=>db.query('select purge_old_nomination_submissions()'),/permission denied/);
 await db.exec(`reset role; set role authenticated; select set_config('request.jwt.claims','{"role":"authenticated","sub":"20000000-0000-4000-8000-000000000002"}',false)`);
 await assert.rejects(()=>db.query('select purge_old_nomination_submissions()'),/authorization required/);
 await db.exec('insert into trigger_probe values(1)'); // Trigger still works without direct execute.
 await db.exec(`select set_config('request.jwt.claims','{"role":"authenticated","sub":"10000000-0000-4000-8000-000000000001"}',false)`);
 await db.exec('begin');assert.equal((await db.query('select purge_old_nomination_submissions() n')).rows[0].n,1);await db.exec('rollback');
 await db.exec(`reset role; set role service_role; select set_config('request.jwt.claims','{"role":"service_role"}',false)`);
 await db.exec('begin');assert.equal((await db.query('select purge_old_nomination_submissions() n')).rows[0].n,1);await db.exec('rollback');
 await db.exec('reset role');assert.equal((await db.query('select count(*)::int n from nomination_submissions')).rows[0].n,2);
 await db.exec(`create function nrcs_handle_new_user() returns trigger language plpgsql security definer as $$begin return new;end$$;
 create function nrcs_normalize_location_part(value text) returns text language sql immutable as $$select lower(regexp_replace(trim(coalesce(value,'')), '\\s+', ' ', 'g'))$$;
 create function nrcs_location_identity(name text,address text,city text,state text,zip text) returns text language sql immutable as $$select concat_ws('|',public.nrcs_normalize_location_part(name),public.nrcs_normalize_location_part(address),public.nrcs_normalize_location_part(city),public.nrcs_normalize_location_part(state),public.nrcs_normalize_location_part(zip))$$;
 create trigger nrcs_probe before insert on trigger_probe for each row execute function nrcs_handle_new_user();`);
 const location=(await db.query("select nrcs_location_identity(' A  B ',' Main ',null,' IA ','50651') value")).rows[0].value;
 await db.exec(readFileSync('supabase/nrcs/migrations/20261206200100_targeted_function_security.sql','utf8'));
 assert.equal((await db.query("select nrcs_location_identity(' A  B ',' Main ',null,' IA ','50651') value")).rows[0].value,location);
 assert.equal((await db.query("select has_function_privilege('anon','nrcs_handle_new_user()','execute') allowed")).rows[0].allowed,false);
 await db.exec('set role authenticated; insert into trigger_probe values(2); reset role');
 console.log('PASS: anonymous/member denial, admin/server cleanup, trigger execution, legacy-counter grants, unchanged retention data.');
} finally {await db.close();}
