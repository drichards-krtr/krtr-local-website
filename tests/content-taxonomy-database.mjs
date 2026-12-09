import assert from 'node:assert/strict';
import { readFileSync,readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
process.on('uncaughtException',e=>{console.error(e.message, e.detail||'', e.where||'', e.position||'');console.error(String(e.query||'').slice(Math.max(0,Number(e.position)-140),Number(e.position)+140));process.exit(1);});
const {PGlite}=require('../apps/sales/node_modules/@electric-sql/pglite');
const catalog=JSON.parse(readFileSync('lib/content-taxonomy-v1.json','utf8'));
const additions=JSON.parse(readFileSync('docs/taxonomy/publisher-approved-additions.json','utf8')).terms;
const term=(dimension,name)=>catalog.terms.find(t=>t.dimension===dimension&&t.name===name);
const known=(dimension,name)=>({state:'known',terms:[term(dimension,name)]});
const metadata={version:1,dimensions:{event_category:known('event_category','Food & Dining'),geography:known('geography','La Porte City'),audience:{state:'unknown',terms:[]},admission:{state:'unknown',terms:[]}},details:{}};
const id='aaa00000-0000-4000-8000-000000000001';
for(const mode of ['nrcs','cms']) {
 const db=new PGlite();
 try {
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create function auth.uid() returns uuid language sql as $$select null::uuid$$;
   create function is_admin() returns boolean language sql as $$select true$$;
   create function nrcs_has_role(text) returns boolean language sql as $$select true$$;
   create function nrcs_can_access_district(text) returns boolean language sql as $$select true$$;
   create function nrcs_can_read_story(uuid) returns boolean language sql as $$select true$$;
   create function nrcs_can_write_story(uuid) returns boolean language sql as $$select true$$;`);
  if(mode==='nrcs')await db.exec(`create table nrcs_stories(id uuid primary key default gen_random_uuid(),district_key text,title text,created_by uuid);
   create table nrcs_events(id uuid primary key default gen_random_uuid(),district_key text,title text,status text,created_by uuid,start_at timestamp,end_at timestamp);
   create table nrcs_web_outputs(id uuid primary key,story_id uuid,status text);
   create table nrcs_categories(id uuid,name text);create table nrcs_event_classification_terms(id uuid,name text);
   create table nrcs_calendar_candidates(id uuid primary key,fields jsonb);
   create function nrcs_review_calendar_candidate(uuid,text) returns uuid language sql as $$select null::uuid$$;
   insert into nrcs_events(id,district_key,title,status)values('${id}','dlpc','Legacy published','published');`);
  else await db.exec(`create table stories(id uuid primary key default gen_random_uuid(),district_key text,title text,status text,nrcs_revision integer,nrcs_output_id uuid);
   create table events(id uuid primary key default gen_random_uuid(),district_key text,title text,status text,start_at timestamp,end_at timestamp,nrcs_source_id uuid);
   create function receive_nrcs_web_publication(jsonb,text) returns jsonb language sql as $$select '{}'::jsonb$$;
   create function receive_nrcs_event(p_event jsonb) returns jsonb language plpgsql as $$declare i uuid;begin insert into events(district_key,title,status,start_at,nrcs_source_id)values(p_event->>'district_key',p_event->>'title','published',(p_event->>'start_at')::timestamp,(p_event->>'id')::uuid)returning id into i;return jsonb_build_object('id',i);end$$;`);
  const directory=mode==='nrcs'?'supabase/nrcs/migrations':'supabase/migrations';
  const migration=readdirSync(directory).find(f=>f.endsWith('_master_content_taxonomy_'+mode+'.sql'));
  await db.exec(readFileSync(directory+'/'+migration,'utf8'));
  if(mode==='cms')await db.exec(readFileSync(directory+'/20261205004303_fix_taxonomy_registry_safe_deletes.sql','utf8'));
  assert.equal(Number((await db.query('select count(*) n from taxonomy_terms')).rows[0].n),catalog.terms.length-additions.length,'Original applied migration remains unchanged');
  // Publisher-approved registry maintenance follows the original migration.
  for(const t of additions) {
   await db.query('insert into taxonomy_terms(id,dimension,slug,name,active) values($1,$2,$3,$4,$5)',[t.id,t.dimension,t.slug,t.name,t.active]);
   if(t.group_slug)await db.query('insert into taxonomy_group_terms(group_id,term_id) select id,$1 from taxonomy_groups where dimension=$2 and slug=$3',[t.id,t.dimension,t.group_slug]);
  }
  assert.equal(Number((await db.query('select count(*) n from taxonomy_terms')).rows[0].n),catalog.terms.length,'Approved additions remain available alongside the complete original taxonomy');
  if(mode==='nrcs') {
   assert.equal((await db.query('select status from nrcs_events where id=$1',[id])).rows[0].status,'published','Migration preserves historic publication');
   await db.query("update nrcs_events set title='Unrelated correction' where id=$1",[id]);
   await assert.rejects(()=>db.query("insert into nrcs_events(district_key,status)values('dlpc','published')"));
   await db.query('update nrcs_events set content_taxonomy=$1 where id=$2',[JSON.stringify(metadata),id]);
   assert.equal(Number((await db.query('select count(*) n from taxonomy_assignments')).rows[0].n),2);
   const fake=structuredClone(metadata);fake.dimensions.admission={state:'known',terms:[{...term('admission','Free'),id:'bbb00000-0000-4000-8000-000000000001'}]};
   await assert.rejects(()=>db.query('update nrcs_events set content_taxonomy=$1 where id=$2',[JSON.stringify(fake),id]));
   await db.query('update nrcs_events set start_at=$1 where id=$2',['2026-12-10T12:00',id]);
   assert.equal(Number((await db.query('select count(*) n from nrcs_event_change_history')).rows[0].n),1);
   const m=structuredClone(metadata);m.dimensions.event_status=known('event_status','Canceled');
   await db.query('update nrcs_events set content_taxonomy=$1 where id=$2',[JSON.stringify(m),id]);
   assert.equal((await db.query('select real_world_status from nrcs_events')).rows[0].real_world_status,'canceled');
   const school=term('school','Union High School').id,building=term('building','Union High School').id;
   await db.query('select taxonomy_save_entity($1,$2,$3,null,null,$4)',[school,'existing_school_graphics','school-1',[]]);
   await db.query('select taxonomy_save_entity($1,$2,$3,null,null,$4)',[building,'existing_school_graphics','school-1',[]]);
   assert.equal(Number((await db.query('select count(distinct identity_id) n from taxonomy_entities')).rows[0].n),1,'School/building roles share a canonical source identity');
   const missing=structuredClone(metadata);missing.dimensions.audience={terms:[]};await assert.rejects(()=>db.query('update nrcs_events set content_taxonomy=$1 where id=$2',[JSON.stringify(missing),id]));
   await db.query('insert into nrcs_stories(id,district_key)values($1,$2)',[id,'dlpc']);
   await assert.rejects(()=>db.query("insert into nrcs_web_outputs values(gen_random_uuid(),$1,'published')",[id]));
  } else {
   const p={id,district_key:'dlpc',title:'Canceled public event',start_at:'2026-12-10T12:00',content_taxonomy:{...metadata,dimensions:{...metadata.dimensions,event_status:known('event_status','Canceled')},details:{contact_information:'private'}}};
   await db.query('select receive_nrcs_event($1)',[JSON.stringify(p)]);
   const e=(await db.query('select * from events')).rows[0];assert.equal(e.real_world_status,'canceled');assert.ok(e.cancellation_visible_until);assert.equal(e.content_taxonomy.details.contact_information,undefined);
   assert.equal(Number((await db.query('select count(*) n from taxonomy_assignments')).rows[0].n),3);
   const snapshot=(await db.query('select taxonomy_registry_snapshot() value')).rows[0].value;
   snapshot.revision=10000;
   await db.query('select taxonomy_receive_registry($1)',[JSON.stringify(snapshot)]);
   const newer=structuredClone(snapshot);newer.revision=10001;newer.terms.find(t=>t.dimension==='sport'&&t.name==='Basketball').name='Basketball reviewed';
   await db.query('select taxonomy_receive_registry($1)',[JSON.stringify(newer)]);
   await db.query('select taxonomy_receive_registry($1)',[JSON.stringify(snapshot)]);
   assert.equal((await db.query('select name from taxonomy_terms where id=$1',[term('sport','Basketball').id])).rows[0].name,'Basketball reviewed','Old registry snapshots cannot roll back a newer name');
  }
  const a=term('event_activity','Community meal').id,b=term('event_activity','Senior meal').id;
  await db.query('insert into taxonomy_edges values($1,$2)',[a,b]);await assert.rejects(()=>db.query('insert into taxonomy_edges values($1,$2)',[b,a]));
  await db.exec('set role anon');
  await assert.rejects(()=>db.query('select * from taxonomy_entities'));
  await assert.rejects(()=>db.query('insert into taxonomy_terms(dimension,slug,name)values($1,$2,$3)',['sport','fake','Fake']));
  await db.exec('reset role');
  console.log(mode+': additive migration, catalog, publication safety, normalization, change history/receiving, and hierarchy checks passed.');
 } finally {await db.close();}
}
