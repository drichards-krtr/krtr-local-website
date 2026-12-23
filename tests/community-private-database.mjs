import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { PGlite } = require('../apps/sales/node_modules/@electric-sql/pglite');
const db = new PGlite();
try {
  const boot = readFileSync('tests/mykrtr-trial.mjs', 'utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1];
  await db.exec(boot);
  await db.exec("alter table auth.users add column raw_app_meta_data jsonb not null default '{}'; create table districts(district_key text primary key); insert into districts values('dlpc'),('vs');");
  for (const file of ['20261205132134_mykrtr_membership_delivery.sql', '20261205135825_mykrtr_delivery_hardening.sql', '20261205160406_open_january_trial_enrollment.sql']) await db.exec(readFileSync('supabase/migrations/' + file, 'utf8'));
  const existing = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa', unknown = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb', invited = 'cccccccc-cccc-4ccc-cccc-cccccccccccc';
  await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'existing@example.invalid',now()),($2,'unknown@example.invalid',now()),($3,'invited@example.invalid',now())", [existing, unknown, invited]);
  const p = { display_name: 'Fixture', cadence: 'daily', preferences: { all: true, events: {}, stories: {} }, include_news: true, change_emails: false, paused: false, unsubscribed: false };
  await db.exec(`select set_config('request.jwt.claim.sub','${existing}',false)`);
  const original = (await db.query('select * from mykrtr_save_preferences($1,true)', [p])).rows[0];
  const before = (await db.query('select sending_enabled,trial_signup_enabled,trial_delivery_starts_at,trial_delivery_ends_at from mykrtr_settings')).rows[0];
  await db.exec(readFileSync('supabase/migrations/20261223000200_mykrtr_private_enrollment.sql', 'utf8'));
  await db.exec('alter default privileges in schema public grant all on tables to anon, authenticated');
  await db.exec(readFileSync('supabase/migrations/20261223000100_homepage_module_sponsors.sql', 'utf8'));
  await db.exec(readFileSync('supabase/migrations/20261223145623_restrict_homepage_module_sponsor_public_privileges.sql', 'utf8'));
  for (const role of ['anon', 'authenticated']) {
    const privileges = (await db.query("select has_table_privilege($1,'public.homepage_module_sponsors','SELECT') as readable, has_table_privilege($1,'public.homepage_module_sponsors','INSERT,UPDATE,DELETE,TRUNCATE') as writable", [role])).rows[0];
    assert.deepEqual(privileges, { readable: true, writable: false });
  }
  assert.deepEqual((await db.query('select sending_enabled,trial_signup_enabled,trial_delivery_starts_at,trial_delivery_ends_at from mykrtr_settings')).rows[0], before, 'Operational delivery settings unchanged');
  await db.exec(`set role authenticated;select set_config('request.jwt.claim.sub','${unknown}',false)`);
  await assert.rejects(db.query('select mykrtr_save_preferences($1,true)', [p]), /invited participants/);
  await assert.rejects(db.query('select mykrtr_enroll_trial($1,true)', [p]), /permission denied/);
  await db.exec(`select set_config('request.jwt.claim.sub','${existing}',false)`);
  const saved = (await db.query('select * from mykrtr_save_preferences($1,false)', [{ ...p, display_name: 'Existing participant' }])).rows[0];
  assert.equal(saved.id, original.id); assert.equal(saved.display_name, 'Existing participant'); assert.equal(saved.entitlement, original.entitlement);
  await db.exec(`reset role; update auth.users set raw_app_meta_data='{"mykrtr_invited":true}' where id='${invited}';set role authenticated;select set_config('request.jwt.claim.sub','${invited}',false)`);
  await assert.rejects(db.query('select mykrtr_save_preferences($1,false)', [p]), /Consent is required/);
  const enrolled = (await db.query('select * from mykrtr_save_preferences($1,true)', [p])).rows[0];
  assert.equal(enrolled.user_id, invited); assert.equal(enrolled.entitlement, 'pending', 'Invitation does not manufacture a paid or pilot entitlement');
  await db.exec('reset role');
  await db.exec("insert into homepage_module_sponsors values('dlpc','morning-kickstart','Active fixture',null,'https://example.com',true),('vs','morning-kickstart','Inactive fixture',null,null,false)");
  await assert.rejects(db.exec("update homepage_module_sponsors set destination_url='javascript:alert(1)' where district_key='dlpc'"), /check constraint/);
  await db.exec('set role anon');
  const publicRows = (await db.query('select * from homepage_module_sponsors')).rows;
  assert.equal(publicRows.length, 1); assert.equal(publicRows[0].sponsor_name, 'Active fixture');
  await assert.rejects(db.exec("update homepage_module_sponsors set sponsor_name='Tampered'"), /permission denied/);
  await assert.rejects(db.exec('truncate homepage_module_sponsors'), /permission denied/);
  await assert.rejects(db.query('select mykrtr_save_preferences($1,true)', [p]), /permission denied/);
  console.log('PASS: direct RPC self-enrollment denied, historical trial RPC closed, existing participant edits preserved, invitations retain explicit consent and entitlements, operational settings unchanged, and active-only/read-only public sponsor policies.');
} finally { await db.close(); }
