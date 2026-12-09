begin;
set local lock_timeout='5s';
set local statement_timeout='90s';
create schema nrcs_permissions_private;
revoke all on schema nrcs_permissions_private from public,anon,authenticated,service_role;
create table nrcs_permissions_private.admin_guard(singleton boolean primary key check(singleton),version bigint not null default 0);
insert into nrcs_permissions_private.admin_guard values(true,0);
create table public.nrcs_permission_catalog(key text primary key,label text not null,group_name text not null,own_scope boolean not null,admin_only boolean not null,defaults jsonb not null);
alter table public.nrcs_permission_catalog enable row level security;
revoke all on public.nrcs_permission_catalog from public,anon,authenticated,service_role;
grant select on public.nrcs_permission_catalog to authenticated,service_role;
create policy permission_catalog_read on public.nrcs_permission_catalog for select to authenticated using(public.nrcs_current_role() is not null);
insert into public.nrcs_permission_catalog values('stories.read','Read stories','Stories',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('stories.manage','Manage stories','Stories',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('stories.create','Create stories','Stories',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('stories.edit','Edit stories','Stories',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('stories.archive','Archive stories','Stories',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('stories.delete','Delete stories','Stories',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('events.read','Read events','Events',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('events.manage','Manage events','Events',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('events.create','Create events','Events',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('events.edit','Edit events','Events',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('events.archive','Archive events','Events',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('events.delete','Delete events','Events',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('events.publish','Publish events','Events',true,false,'{"contributor":0,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('events.schedule','Schedule events','Events',true,false,'{"contributor":0,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('assignments.read','Read assignment desk','Assignment desk',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('assignments.manage','Manage assignment desk','Assignment desk',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('assignments.create','Create assignment desk','Assignment desk',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('assignments.edit','Edit assignment desk','Assignment desk',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('assignments.archive','Archive assignment desk','Assignment desk',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('assignments.delete','Delete assignment desk','Assignment desk',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('radar.read','Read radar','Radar',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('radar.manage','Manage radar','Radar',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('radar.create','Create radar','Radar',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('radar.edit','Edit radar','Radar',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('radar.archive','Archive radar','Radar',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('radar.delete','Delete radar','Radar',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('followups.read','Read follow-ups','Follow-ups',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('followups.manage','Manage follow-ups','Follow-ups',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('followups.create','Create follow-ups','Follow-ups',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('followups.edit','Edit follow-ups','Follow-ups',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('followups.archive','Archive follow-ups','Follow-ups',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('followups.delete','Delete follow-ups','Follow-ups',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('sources.read','Read sources and documents','Sources and documents',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('sources.manage','Manage sources and documents','Sources and documents',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('sources.create','Create sources and documents','Sources and documents',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('sources.edit','Edit sources and documents','Sources and documents',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('sources.archive','Archive sources and documents','Sources and documents',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('sources.delete','Delete sources and documents','Sources and documents',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('assets.read','Read media library','Media library',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('assets.manage','Manage media library','Media library',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('assets.create','Create media library','Media library',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('assets.edit','Edit media library','Media library',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('assets.archive','Archive media library','Media library',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('assets.delete','Delete media library','Media library',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('graphics.read','Read graphics','Graphics',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('graphics.manage','Manage graphics','Graphics',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('graphics.create','Create graphics','Graphics',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('graphics.edit','Edit graphics','Graphics',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('graphics.archive','Archive graphics','Graphics',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('graphics.delete','Delete graphics','Graphics',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('programs.read','Read programs','Programs',false,false,'{"contributor":0,"producer":2,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('programs.manage','Manage programs','Programs',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('programs.create','Create programs','Programs',false,false,'{"contributor":0,"producer":2,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('programs.edit','Edit programs','Programs',false,false,'{"contributor":0,"producer":2,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('programs.archive','Archive programs','Programs',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('programs.delete','Delete programs','Programs',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('templates.read','Read program templates','Program templates',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('templates.manage','Manage program templates','Program templates',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('templates.create','Create program templates','Program templates',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('templates.edit','Edit program templates','Program templates',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('templates.archive','Archive program templates','Program templates',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('templates.delete','Delete program templates','Program templates',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('editions.read','Read editions and rundowns','Editions and rundowns',true,false,'{"contributor":0,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('editions.manage','Manage editions and rundowns','Editions and rundowns',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('editions.create','Create editions and rundowns','Editions and rundowns',true,false,'{"contributor":0,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('editions.edit','Edit editions and rundowns','Editions and rundowns',true,false,'{"contributor":0,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('editions.archive','Archive editions and rundowns','Editions and rundowns',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('editions.delete','Delete editions and rundowns','Editions and rundowns',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('editions.publish','Publish editions and rundowns','Editions and rundowns',true,false,'{"contributor":0,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('editions.schedule','Schedule editions and rundowns','Editions and rundowns',true,false,'{"contributor":0,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('outputs.read','Read web and social outputs','Web and social outputs',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('outputs.manage','Manage web and social outputs','Web and social outputs',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('outputs.create','Create web and social outputs','Web and social outputs',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('outputs.edit','Edit web and social outputs','Web and social outputs',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('outputs.archive','Archive web and social outputs','Web and social outputs',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('outputs.delete','Delete web and social outputs','Web and social outputs',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('outputs.publish','Publish web and social outputs','Web and social outputs',true,false,'{"contributor":0,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('outputs.schedule','Schedule web and social outputs','Web and social outputs',true,false,'{"contributor":0,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('dailies.read','Read dailies','Dailies',true,false,'{"contributor":0,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('dailies.manage','Manage dailies','Dailies',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('dailies.create','Create dailies','Dailies',true,false,'{"contributor":0,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('dailies.edit','Edit dailies','Dailies',true,false,'{"contributor":0,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('dailies.archive','Archive dailies','Dailies',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('dailies.delete','Delete dailies','Dailies',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('dailies.publish','Publish dailies','Dailies',true,false,'{"contributor":0,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('dailies.schedule','Schedule dailies','Dailies',true,false,'{"contributor":0,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('legacy_alerts.read','Read legacy priority alerts','Legacy priority alerts',true,false,'{"contributor":0,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('legacy_alerts.manage','Manage legacy priority alerts','Legacy priority alerts',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('legacy_alerts.create','Create legacy priority alerts','Legacy priority alerts',true,false,'{"contributor":0,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('legacy_alerts.edit','Edit legacy priority alerts','Legacy priority alerts',true,false,'{"contributor":0,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('legacy_alerts.archive','Archive legacy priority alerts','Legacy priority alerts',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('legacy_alerts.delete','Delete legacy priority alerts','Legacy priority alerts',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('legacy_alerts.publish','Publish legacy priority alerts','Legacy priority alerts',true,false,'{"contributor":0,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('legacy_alerts.schedule','Schedule legacy priority alerts','Legacy priority alerts',true,false,'{"contributor":0,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('homepage.read','Read homepage','Homepage',false,false,'{"contributor":0,"producer":2,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('homepage.manage','Manage homepage','Homepage',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('homepage.create','Create homepage','Homepage',false,false,'{"contributor":0,"producer":2,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('homepage.edit','Edit homepage','Homepage',false,false,'{"contributor":0,"producer":2,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('homepage.archive','Archive homepage','Homepage',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('homepage.delete','Delete homepage','Homepage',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('homepage.publish','Publish homepage','Homepage',false,false,'{"contributor":0,"producer":2,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('homepage.schedule','Schedule homepage','Homepage',false,false,'{"contributor":0,"producer":2,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('taxonomy.read','Read taxonomy and classifications','Taxonomy and classifications',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('taxonomy.manage','Manage taxonomy and classifications','Taxonomy and classifications',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('taxonomy.create','Create taxonomy and classifications','Taxonomy and classifications',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('taxonomy.edit','Edit taxonomy and classifications','Taxonomy and classifications',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('taxonomy.archive','Archive taxonomy and classifications','Taxonomy and classifications',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('taxonomy.delete','Delete taxonomy and classifications','Taxonomy and classifications',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('schools.read','Read schools','Schools',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('schools.manage','Manage schools','Schools',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('schools.create','Create schools','Schools',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('schools.edit','Edit schools','Schools',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('schools.archive','Archive schools','Schools',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('schools.delete','Delete schools','Schools',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('calendar.read','Read calendar ingestion and review','Calendar ingestion and review',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('calendar.manage','Manage calendar ingestion and review','Calendar ingestion and review',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('calendar.create','Create calendar ingestion and review','Calendar ingestion and review',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('calendar.edit','Edit calendar ingestion and review','Calendar ingestion and review',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('calendar.archive','Archive calendar ingestion and review','Calendar ingestion and review',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('calendar.delete','Delete calendar ingestion and review','Calendar ingestion and review',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('intake.read','Read story/tip intake','Story/tip intake',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('intake.manage','Manage story/tip intake','Story/tip intake',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('intake.create','Create story/tip intake','Story/tip intake',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('intake.edit','Edit story/tip intake','Story/tip intake',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('intake.archive','Archive story/tip intake','Story/tip intake',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('intake.delete','Delete story/tip intake','Story/tip intake',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('sales.read','Read sales fulfillment','Sales fulfillment',false,false,'{"contributor":0,"producer":2,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('sales.manage','Manage sales fulfillment','Sales fulfillment',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('sales.create','Create sales fulfillment','Sales fulfillment',false,false,'{"contributor":0,"producer":2,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('sales.edit','Edit sales fulfillment','Sales fulfillment',false,false,'{"contributor":0,"producer":2,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('sales.archive','Archive sales fulfillment','Sales fulfillment',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('sales.delete','Delete sales fulfillment','Sales fulfillment',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('publication.read','Read website delivery','Website delivery',true,false,'{"contributor":0,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('publication.manage','Manage website delivery','Website delivery',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('publication.create','Create website delivery','Website delivery',true,false,'{"contributor":0,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('publication.edit','Edit website delivery','Website delivery',true,false,'{"contributor":0,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('publication.archive','Archive website delivery','Website delivery',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('publication.delete','Delete website delivery','Website delivery',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('publication.publish','Publish website delivery','Website delivery',true,false,'{"contributor":0,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('publication.schedule','Schedule website delivery','Website delivery',true,false,'{"contributor":0,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('districts.read','Read district configuration','District configuration',false,false,'{"contributor":0,"producer":0,"editor":0,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('districts.manage','Manage district configuration','District configuration',false,true,'{"contributor":0,"producer":0,"editor":0,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('districts.create','Create district configuration','District configuration',false,true,'{"contributor":0,"producer":0,"editor":0,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('districts.edit','Edit district configuration','District configuration',false,true,'{"contributor":0,"producer":0,"editor":0,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('districts.archive','Archive district configuration','District configuration',false,true,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('districts.delete','Delete district configuration','District configuration',false,true,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('users.read','Read user administration','User administration',false,false,'{"contributor":0,"producer":0,"editor":0,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('users.manage','Manage user administration','User administration',false,true,'{"contributor":0,"producer":0,"editor":0,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('users.create','Create user administration','User administration',false,true,'{"contributor":0,"producer":0,"editor":0,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('users.edit','Edit user administration','User administration',false,true,'{"contributor":0,"producer":0,"editor":0,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('users.archive','Archive user administration','User administration',false,true,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('users.delete','Delete user administration','User administration',false,true,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('migrations.read','Read legacy migration tools','Legacy migration tools',false,false,'{"contributor":0,"producer":0,"editor":0,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('migrations.manage','Manage legacy migration tools','Legacy migration tools',false,true,'{"contributor":0,"producer":0,"editor":0,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('migrations.create','Create legacy migration tools','Legacy migration tools',false,false,'{"contributor":0,"producer":0,"editor":0,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('migrations.edit','Edit legacy migration tools','Legacy migration tools',false,false,'{"contributor":0,"producer":0,"editor":0,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('migrations.archive','Archive legacy migration tools','Legacy migration tools',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('migrations.delete','Delete legacy migration tools','Legacy migration tools',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('districts.all','Access all enabled districts','District configuration',false,true,'{"contributor":0,"producer":0,"editor":0,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('users.reset_password','Initiate account password recovery','User administration',false,true,'{"contributor":0,"producer":0,"editor":0,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('events.unpublish','Withdraw published events','Events',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('outputs.unpublish','Withdraw published outputs','Web and social outputs',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('dailies.unpublish','Withdraw published dailies','Dailies',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('legacy_alerts.unpublish','Withdraw published legacy alerts','Legacy priority alerts',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('assets.cleanup','Destructive media cleanup','Media library',false,false,'{"contributor":0,"producer":0,"editor":0,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('assets.upload','Upload media','Media library',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('assets.video_upload','Create video uploads','Media library',true,false,'{"contributor":1,"producer":1,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('sales.sync','Synchronize Sales fulfillment','Sales fulfillment',false,false,'{"contributor":0,"producer":2,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('sales.restore','Restore Sales placements','Sales fulfillment',false,false,'{"contributor":0,"producer":2,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('followups.backdate','Backdate follow-up activity','Follow-ups',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('assignments.assign','Assign or decide work','Assignment desk',true,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('alerts.read','Read permitted alerts','Official Alerts',false,false,'{"contributor":2,"producer":2,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('alerts.draft','Create alert drafts','Official Alerts',false,false,'{"contributor":2,"producer":2,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('alerts.publish_krtr','Publish KRTR-originated alerts','Official Alerts',false,false,'{"contributor":0,"producer":0,"editor":0,"admin":0}'::jsonb);
insert into public.nrcs_permission_catalog values('alerts.edit_external','Intervene on external alerts','Official Alerts',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('alerts.resolve','Resolve alerts','Official Alerts',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('alerts.retract','Retract alerts','Official Alerts',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('alerts.schedule','Manage alert schedules','Official Alerts',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('alerts.archive','Archive alerts','Official Alerts',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('alerts.review','Approve school activity alerts','Official Alerts',false,false,'{"contributor":0,"producer":0,"editor":0,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('alerts.suspend','Suspend external publishing','Official Alerts',false,false,'{"contributor":0,"producer":0,"editor":2,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('alerts.administer','Administer alert organizations and types','Official Alerts',false,false,'{"contributor":0,"producer":0,"editor":0,"admin":2}'::jsonb);
insert into public.nrcs_permission_catalog values('alerts.diagnostics','Read alert delivery diagnostics','Official Alerts',false,false,'{"contributor":0,"producer":2,"editor":2,"admin":2}'::jsonb);
create table public.nrcs_permission_profiles(user_id uuid primary key references auth.users(id),overrides jsonb not null default '{}',revision bigint not null default 1,updated_at timestamptz not null default now(),changed_by uuid references auth.users(id),check(jsonb_typeof(overrides)='object'));
alter table public.nrcs_permission_profiles enable row level security;
revoke all on public.nrcs_permission_profiles from public,anon,authenticated,service_role;
grant select on public.nrcs_permission_profiles to authenticated,service_role;
create table public.nrcs_permission_changes(id bigint generated always as identity primary key,target_id uuid not null,actor_id uuid not null,before_state jsonb,after_state jsonb not null,created_at timestamptz not null default now());
alter table public.nrcs_permission_changes enable row level security;
revoke all on public.nrcs_permission_changes from public,anon,authenticated,service_role;
grant select on public.nrcs_permission_changes to authenticated,service_role;
insert into public.nrcs_permission_profiles(user_id,overrides,changed_by)
select p.id,coalesce((select jsonb_object_agg('alerts.'||g,2) from unnest(i.grants)g where g in('publish_krtr','review') and not(g='review' and p.role::text='admin')),'{}'),i.changed_by
from public.nrcs_staff_profiles p left join public.nrcs_actor_identities i on i.user_id=p.id;

create function nrcs_permissions_private.scope(who uuid,k text,custom jsonb default null) returns integer language plpgsql stable security definer set search_path='' as $$
declare p public.nrcs_staff_profiles;i public.nrcs_actor_identities;c public.nrcs_permission_catalog;o jsonb;r text;n integer;d integer;begin
 select * into p from public.nrcs_staff_profiles where id=who;select * into i from public.nrcs_actor_identities where user_id=who;
 select * into c from public.nrcs_permission_catalog where key=k;
 if p.id is null or not p.active or coalesce(i.enabled,true)=false or c.key is null then return 0;end if;
 if exists(select 1 from auth.users where id=who and (deleted_at is not null or banned_until>now())) then return 0;end if;
 if c.admin_only and (i.kind is distinct from 'human' or p.role::text<>'admin') then return 0;end if;
 if k like 'alerts.%' and i.kind is distinct from 'human' and not(coalesce(i.kind='ai' and k='alerts.read',false)) then return 0;end if;
 r:=case when i.kind='human' then p.role::text else 'contributor' end;d:=coalesce((c.defaults->>r)::integer,0);
 if custom is null then select overrides into o from public.nrcs_permission_profiles where user_id=who;else o:=custom;end if;
 n:=coalesce((o->>k)::integer,d);if i.kind is distinct from 'human' then n:=least(n,d);end if;
 return greatest(0,least(2,n));end $$;
create function nrcs_permissions_private.explicit(who uuid,k text) returns boolean language sql stable security definer set search_path='' as $$select coalesce((select overrides ? k from public.nrcs_permission_profiles where user_id=who),false)$$;
create function public.nrcs_permission_scope(p_key text) returns integer language sql stable security definer set search_path='' as $$select case when public.nrcs_current_role() is null then 0 else nrcs_permissions_private.scope(auth.uid(),p_key) end$$;
create function public.nrcs_has_permission(p_key text,p_owner uuid default null,p_district text default null) returns boolean language sql stable security definer set search_path='' as $$
 select public.nrcs_current_role() is not null and (p_district is null or public.nrcs_can_access_district(p_district)) and (public.nrcs_permission_scope(p_key)=2 or public.nrcs_permission_scope(p_key)=1 and p_owner=auth.uid())$$;
create function public.nrcs_permission_context() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('overrides',coalesce((select overrides from public.nrcs_permission_profiles where user_id=auth.uid()),'{}'),'revision',coalesce((select revision from public.nrcs_permission_profiles where user_id=auth.uid()),0),'permissions',coalesce((select jsonb_object_agg(key,public.nrcs_permission_scope(key)) from public.nrcs_permission_catalog),'{}'))$$;
create function nrcs_permissions_private.administrator() returns boolean language sql stable security definer set search_path='' as $$
 select public.nrcs_current_role()='admin' and exists(select 1 from public.nrcs_actor_identities where user_id=auth.uid() and kind='human' and enabled) and official_alerts_private.human() and public.nrcs_permission_scope('users.manage')=2 and public.nrcs_permission_scope('users.read')>0$$;
create function public.nrcs_permission_admin_check() returns boolean language sql stable security definer set search_path='' as $$select nrcs_permissions_private.administrator()$$;
create policy permission_profiles_read on public.nrcs_permission_profiles for select to authenticated using(user_id=auth.uid() or public.nrcs_permission_scope('users.read')=2);
create policy permission_changes_read on public.nrcs_permission_changes for select to authenticated using(nrcs_permissions_private.administrator());
-- Policy helper wrappers execute as definer; private schema is never exposed.
grant usage on schema nrcs_permissions_private to authenticated;
grant execute on function nrcs_permissions_private.administrator() to authenticated;

create function nrcs_permissions_private.full_admin_count(excluded uuid default null) returns integer language sql stable security definer set search_path='' as $$
 select count(*)::integer from public.nrcs_staff_profiles p join public.nrcs_actor_identities i on i.user_id=p.id join auth.users u on u.id=p.id
 where p.id is distinct from excluded and p.active and p.role::text='admin' and i.kind='human' and i.enabled and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
 and nrcs_permissions_private.scope(p.id,'alerts.publish_krtr')=2
 and not exists(select 1 from public.nrcs_permission_catalog c where (c.defaults->>'admin')::integer>0 and nrcs_permissions_private.scope(p.id,c.key)<(c.defaults->>'admin')::integer)$$;
create function nrcs_permissions_private.lock_accounts() returns trigger language plpgsql security definer set search_path='' as $$
declare target uuid;before_row jsonb;after_row jsonb;begin
 perform pg_advisory_xact_lock(hashtextextended('nrcs-permission-administration',0));
 update nrcs_permissions_private.admin_guard set version=version+1 where singleton;
 if TG_OP<>'INSERT' then before_row:=to_jsonb(old);end if;if TG_OP<>'DELETE' then after_row:=to_jsonb(new);end if;
 target:=coalesce((after_row->>'user_id')::uuid,(after_row->>'staff_id')::uuid,(after_row->>'id')::uuid,(before_row->>'user_id')::uuid,(before_row->>'staff_id')::uuid,(before_row->>'id')::uuid);
 if target='7336b2f6-bbfc-49a7-9f46-d5f23441a15e'::uuid and auth.uid()=target then
  if TG_OP='DELETE' then raise exception 'Protected owner cannot self-deactivate or remove access';end if;
  if TG_TABLE_NAME='nrcs_staff_profiles' and (not (after_row->>'active')::boolean or after_row->>'role'<>'admin') then raise exception 'Protected owner cannot self-downgrade or self-deactivate';end if;
  if TG_TABLE_NAME='nrcs_actor_identities' and (after_row->>'kind'<>'human' or not (after_row->>'enabled')::boolean or not coalesce(before_row->'grants','[]')<@coalesce(after_row->'grants','[]')) then raise exception 'Protected owner cannot reduce identity authority';end if;
  if TG_TABLE_NAME='nrcs_permission_profiles' and exists(select 1 from public.nrcs_permission_catalog c where nrcs_permissions_private.scope(target,c.key,after_row->'overrides')<nrcs_permissions_private.scope(target,c.key,before_row->'overrides')) then raise exception 'Protected owner cannot reduce permissions or reset away a grant';end if;
 end if;
 if TG_OP='DELETE' then return old;else return new;end if;
end $$;
create function nrcs_permissions_private.require_full_admin() returns trigger language plpgsql security definer set search_path='' as $$begin
 if nrcs_permissions_private.full_admin_count()<1 then raise exception 'At least one active Human Admin with full access and KRTR publishing must remain';end if;return null;end $$;
do $$declare t text;begin
 foreach t in array array['nrcs_staff_profiles','nrcs_actor_identities','nrcs_staff_districts','nrcs_permission_profiles'] loop
 execute format('create trigger nrcs_account_safety_lock before insert or update or delete on public.%I for each row execute function nrcs_permissions_private.lock_accounts()',t);
 execute format('create constraint trigger nrcs_full_admin_invariant after insert or update or delete on public.%I deferrable initially deferred for each row execute function nrcs_permissions_private.require_full_admin()',t);
 end loop;
end $$;
create function nrcs_permissions_private.auth_safety_lock() returns trigger language plpgsql security definer set search_path='' as $$begin
 if TG_OP='DELETE' or new.deleted_at is not null or new.banned_until>now() then
  perform pg_advisory_xact_lock(hashtextextended('nrcs-permission-administration',0));
  update nrcs_permissions_private.admin_guard set version=version+1 where singleton;
  if old.id='7336b2f6-bbfc-49a7-9f46-d5f23441a15e'::uuid and auth.uid()=old.id then raise exception 'Protected owner cannot self-deactivate';end if;
  if nrcs_permissions_private.full_admin_count(old.id)<1 then raise exception 'Cannot disable/delete the last full-access Human Admin';end if;
 end if;if TG_OP='DELETE' then return old;else return new;end if;end $$;
create trigger nrcs_auth_account_safety before update of banned_until,deleted_at or delete on auth.users for each row execute function nrcs_permissions_private.auth_safety_lock();
create function nrcs_permissions_private.immutable_audit() returns trigger language plpgsql set search_path='' as $$begin raise exception 'Permission change history is immutable';end $$;
create trigger permission_changes_immutable before update or delete or truncate on public.nrcs_permission_changes for each statement execute function nrcs_permissions_private.immutable_audit();
create function nrcs_permissions_private.audit_account_change() returns trigger language plpgsql security definer set search_path='' as $$
declare b jsonb;a jsonb;target uuid;begin
 if TG_OP<>'INSERT' then b:=to_jsonb(old);end if;if TG_OP<>'DELETE' then a:=to_jsonb(new);end if;
 target:=coalesce((a->>'user_id')::uuid,(a->>'staff_id')::uuid,(a->>'id')::uuid,(b->>'user_id')::uuid,(b->>'staff_id')::uuid,(b->>'id')::uuid);
 if TG_TABLE_SCHEMA='auth' then
  b:=jsonb_build_object('banned_until',b->'banned_until','deleted_at',b->'deleted_at');a:=jsonb_build_object('banned_until',a->'banned_until','deleted_at',a->'deleted_at');
 elsif TG_TABLE_NAME='nrcs_staff_profiles' then
  b:=jsonb_build_object('role',b->'role','active',b->'active');a:=jsonb_build_object('role',a->'role','active',a->'active');
 elsif TG_TABLE_NAME='nrcs_permission_profiles' then b:=b->'overrides';a:=a->'overrides';end if;
 if a is distinct from b or TG_OP='DELETE' then
  insert into public.nrcs_permission_changes(target_id,actor_id,before_state,after_state) values(target,coalesce(auth.uid(),'00000000-0000-0000-0000-000000000000'),b,jsonb_build_object('reason','Account access updated','source',TG_TABLE_SCHEMA||'.'||TG_TABLE_NAME,'operation',TG_OP,'state',a));
 end if;if TG_OP='DELETE' then return old;else return new;end if;end $$;
do $$declare t text;begin foreach t in array array['nrcs_staff_profiles','nrcs_actor_identities','nrcs_staff_districts','nrcs_permission_profiles'] loop
 execute format('create trigger nrcs_access_change_audit after insert or update or delete on public.%I for each row execute function nrcs_permissions_private.audit_account_change()',t);end loop;end $$;
create trigger nrcs_auth_access_audit after update of banned_until,deleted_at or delete on auth.users for each row execute function nrcs_permissions_private.audit_account_change();
insert into public.nrcs_permission_changes(target_id,actor_id,after_state) select user_id,'00000000-0000-0000-0000-000000000000',jsonb_build_object('reason','Initial permission baseline; existing roles and grants preserved','overrides',overrides) from public.nrcs_permission_profiles;

create function public.nrcs_manage_user(p_target uuid,p_expected bigint,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();prior jsonb;after_state jsonb;profile public.nrcs_staff_profiles;identity public.nrcs_actor_identities;config public.nrcs_permission_profiles;new_role public.nrcs_staff_role;new_kind text;new_active boolean;new_enabled boolean;custom jsonb;entry record;grants text[];keys text[];begin
 perform pg_advisory_xact_lock(hashtextextended('nrcs-permission-administration',0));
 update nrcs_permissions_private.admin_guard set version=version+1 where singleton;
 if not nrcs_permissions_private.administrator() then raise exception 'Human Admin, current MFA and account-management permission required';end if;
 if public.nrcs_permission_scope('users.edit')=0 then raise exception 'User editing permission required';end if;
 select * into profile from public.nrcs_staff_profiles where id=p_target for update;if not found then raise exception 'Staff account not found';end if;
 select * into identity from public.nrcs_actor_identities where user_id=p_target;
 insert into public.nrcs_permission_profiles(user_id,revision) values(p_target,0) on conflict do nothing;
 select * into config from public.nrcs_permission_profiles where user_id=p_target for update;
 if config.revision<>p_expected then raise exception 'Permissions changed; reload before saving';end if;
 new_role:=(p->>'role')::public.nrcs_staff_role;new_kind:=p->>'kind';new_active:=(p->>'active')::boolean;new_enabled:=(p->>'enabled')::boolean;custom:=p->'overrides';
 if new_role is null or new_kind is null or new_kind not in('human','ai') or new_active is null or new_enabled is null or jsonb_typeof(custom) is distinct from 'object' or length(coalesce(p->>'reason','')) not between 3 and 2000 or length(coalesce(p->>'displayName',''))>120 then raise exception 'Complete account state and a change reason are required';end if;
 for entry in select key,value from jsonb_each(custom) loop
  if entry.value::text not in('0','1','2') or not exists(select 1 from public.nrcs_permission_catalog c where c.key=entry.key and (entry.value::text<>'1' or c.own_scope)) then raise exception 'Unknown permission or invalid scope';end if;
  if exists(select 1 from public.nrcs_permission_catalog c where c.key=entry.key and c.admin_only) and (new_kind<>'human' or new_role::text<>'admin') and entry.value::text<>'0' then raise exception 'Account/security administration is reserved for Human Admins';end if;
  if new_kind='ai' and (entry.key like 'alerts.%' and entry.key<>'alerts.read' and entry.value::text<>'0' or (entry.value::text)::integer>(select (defaults->>'contributor')::integer from public.nrcs_permission_catalog where key=entry.key)) then raise exception 'AI permissions cannot exceed Contributor defaults; Official Alerts is always read-only';end if;
 end loop;
 select array_agg(value) into keys from jsonb_array_elements_text(p->'districtKeys');
 if jsonb_typeof(p->'districtKeys') is distinct from 'array' or exists(select 1 from unnest(keys)k where not exists(select 1 from public.nrcs_districts where district_key=k)) then raise exception 'Invalid district assignment';end if;
 if profile.active and not new_active and public.nrcs_permission_scope('users.archive')=0 then raise exception 'Account deactivation permission required';end if;
 if exists(select 1 from public.nrcs_staff_districts where staff_id=p_target and not district_key=any(coalesce(keys,'{}'))) or exists(select 1 from unnest(keys)k where not exists(select 1 from public.nrcs_staff_districts where staff_id=p_target and district_key=k)) then
  if public.nrcs_permission_scope('districts.manage')=0 then raise exception 'District assignment permission required';end if;
 end if;
 if actor=p_target and actor='7336b2f6-bbfc-49a7-9f46-d5f23441a15e'::uuid and exists(select 1 from public.nrcs_staff_districts where staff_id=actor and not district_key=any(coalesce(keys,'{}'))) then raise exception 'Protected owner cannot remove own district access';end if;
 prior:=jsonb_build_object('profile',to_jsonb(profile),'identity',to_jsonb(identity),'permissions',to_jsonb(config),'districts',(select coalesce(jsonb_agg(district_key),'[]') from public.nrcs_staff_districts where staff_id=p_target));
 update public.nrcs_staff_profiles set role=new_role,active=new_active,display_name=nullif(trim(p->>'displayName'),'') where id=p_target;
 update public.nrcs_permission_profiles set overrides=custom,revision=revision+1,changed_by=actor,updated_at=now() where user_id=p_target;
 grants:=array(select case key when 'alerts.publish_krtr' then 'publish_krtr' when 'alerts.review' then 'review' end from jsonb_each(custom) where key in('alerts.publish_krtr','alerts.review') and value::text='2');
 insert into public.nrcs_actor_identities(user_id,kind,enabled,grants,changed_by) values(p_target,new_kind,new_enabled,grants,actor)
 on conflict(user_id) do update set kind=excluded.kind,enabled=excluded.enabled,grants=excluded.grants,changed_by=actor,changed_at=now();
 delete from public.nrcs_staff_districts where staff_id=p_target and not district_key=any(coalesce(keys,'{}'));
 insert into public.nrcs_staff_districts(staff_id,district_key) select p_target,k from unnest(keys)k on conflict do nothing;
 after_state:=jsonb_build_object('role',new_role,'kind',new_kind,'active',new_active,'enabled',new_enabled,'overrides',custom,'districts',to_jsonb(keys),'reason',p->>'reason','revision',config.revision+1);
 insert into public.nrcs_permission_changes(target_id,actor_id,before_state,after_state) values(p_target,actor,prior,after_state);
 if nrcs_permissions_private.full_admin_count()<1 then raise exception 'At least one full-access Human Admin must remain';end if;
 return after_state;
end $$;
create function public.nrcs_user_permission_state(p_target uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$begin
 if not nrcs_permissions_private.administrator() then raise exception 'Human Admin with verified MFA required';end if;
 if not exists(select 1 from public.nrcs_staff_profiles where id=p_target) then raise exception 'Staff account not found';end if;
 return jsonb_build_object('profile',(select to_jsonb(p) from public.nrcs_staff_profiles p where id=p_target),'identity',(select to_jsonb(i) from public.nrcs_actor_identities i where user_id=p_target),'config',coalesce((select to_jsonb(c) from public.nrcs_permission_profiles c where user_id=p_target),jsonb_build_object('revision',0,'overrides','{}'::jsonb)),'districts',(select coalesce(jsonb_agg(to_jsonb(d) order by district_key),'[]') from public.nrcs_districts d),'assignedDistricts',(select coalesce(jsonb_agg(district_key),'[]') from public.nrcs_staff_districts where staff_id=p_target),'permissions',(select jsonb_object_agg(key,nrcs_permissions_private.scope(p_target,key)) from public.nrcs_permission_catalog),'fullAdmins',nrcs_permissions_private.full_admin_count(),'viewerId',auth.uid(),'audit',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from(select id,actor_id,created_at,after_state from public.nrcs_permission_changes where target_id=p_target order by id desc limit 20)a));
end $$;
revoke insert,update,delete,truncate on public.nrcs_staff_profiles,public.nrcs_staff_districts,public.nrcs_actor_identities from anon,authenticated,service_role;
create policy user_directory_read_limit on public.nrcs_staff_profiles as restrictive for select to authenticated using(id=auth.uid() or public.nrcs_permission_scope('users.read')=2);
create policy user_directory_read_grant on public.nrcs_staff_profiles for select to authenticated using(public.nrcs_permission_scope('users.read')=2);
create policy user_district_directory_limit on public.nrcs_staff_districts as restrictive for select to authenticated using(staff_id=auth.uid() or public.nrcs_permission_scope('users.read')=2);
create policy user_district_directory_grant on public.nrcs_staff_districts for select to authenticated using(public.nrcs_permission_scope('users.read')=2);
drop policy actor_read on public.nrcs_actor_identities;
create policy actor_read on public.nrcs_actor_identities for select to authenticated using(user_id=auth.uid() or public.nrcs_permission_scope('users.read')=2);
revoke all on function public.nrcs_permission_scope(text),public.nrcs_has_permission(text,uuid,text),public.nrcs_permission_context(),public.nrcs_manage_user(uuid,bigint,jsonb),public.nrcs_user_permission_state(uuid),public.nrcs_permission_admin_check() from public,anon;
grant execute on function public.nrcs_permission_scope(text),public.nrcs_has_permission(text,uuid,text),public.nrcs_permission_context(),public.nrcs_manage_user(uuid,bigint,jsonb),public.nrcs_user_permission_state(uuid),public.nrcs_permission_admin_check() to authenticated;
create function public.nrcs_permission_gate(p_key text,p_legacy boolean) returns boolean language sql stable security definer set search_path='' as $$
 select case when nrcs_permissions_private.explicit(auth.uid(),p_key) then public.nrcs_permission_scope(p_key)>0 else coalesce(p_legacy,false) end$$;
revoke all on function public.nrcs_permission_gate(text,boolean) from public,anon;
grant execute on function public.nrcs_permission_gate(text,boolean) to authenticated;
create table nrcs_permissions_private.table_resources(table_name text primary key,resource text not null,write_allowed boolean not null default true);
insert into nrcs_permissions_private.table_resources values('nrcs_migration_items','migrations',true);
insert into nrcs_permissions_private.table_resources values('nrcs_migration_identities','migrations',true);
insert into nrcs_permissions_private.table_resources values('nrcs_migration_runs','migrations',false);
insert into nrcs_permissions_private.table_resources values('nrcs_dailies','dailies',true);
insert into nrcs_permissions_private.table_resources values('nrcs_event_classification_terms','taxonomy',true);
insert into nrcs_permissions_private.table_resources values('nrcs_events','events',true);
insert into nrcs_permissions_private.table_resources values('nrcs_radar','radar',true);
insert into nrcs_permissions_private.table_resources values('nrcs_assignments','assignments',true);
insert into nrcs_permissions_private.table_resources values('nrcs_staff_invitations','users',true);
insert into nrcs_permissions_private.table_resources values('nrcs_permission_audit_events','users',false);
insert into nrcs_permissions_private.table_resources values('nrcs_districts','districts',true);
insert into nrcs_permissions_private.table_resources values('nrcs_categories','taxonomy',true);
insert into nrcs_permissions_private.table_resources values('nrcs_tags','taxonomy',true);
insert into nrcs_permissions_private.table_resources values('nrcs_tag_aliases','taxonomy',true);
insert into nrcs_permissions_private.table_resources values('nrcs_story_facts','stories',true);
insert into nrcs_permissions_private.table_resources values('nrcs_copy_streams','stories',true);
insert into nrcs_permissions_private.table_resources values('nrcs_copy_versions','stories',false);
insert into nrcs_permissions_private.table_resources values('nrcs_review_flags','stories',true);
insert into nrcs_permissions_private.table_resources values('nrcs_story_tags','stories',true);
insert into nrcs_permissions_private.table_resources values('nrcs_sources','sources',true);
insert into nrcs_permissions_private.table_resources values('nrcs_source_documents','sources',true);
insert into nrcs_permissions_private.table_resources values('nrcs_story_sources','stories',true);
insert into nrcs_permissions_private.table_resources values('nrcs_story_assets','stories',true);
insert into nrcs_permissions_private.table_resources values('nrcs_assets','assets',true);
insert into nrcs_permissions_private.table_resources values('nrcs_web_outputs','outputs',true);
insert into nrcs_permissions_private.table_resources values('nrcs_stories','stories',true);
insert into nrcs_permissions_private.table_resources values('nrcs_story_events','stories',true);
insert into nrcs_permissions_private.table_resources values('nrcs_related_stories','stories',true);
insert into nrcs_permissions_private.table_resources values('nrcs_asset_tags','assets',true);
insert into nrcs_permissions_private.table_resources values('nrcs_calendar_sources','calendar',true);
insert into nrcs_permissions_private.table_resources values('nrcs_calendar_source_runs','calendar',false);
insert into nrcs_permissions_private.table_resources values('nrcs_calendar_candidates','calendar',true);
insert into nrcs_permissions_private.table_resources values('nrcs_calendar_event_sources','calendar',true);
insert into nrcs_permissions_private.table_resources values('nrcs_sales_story_graphics','sales',true);
insert into nrcs_permissions_private.table_resources values('nrcs_follow_ups','followups',true);
insert into nrcs_permissions_private.table_resources values('nrcs_follow_up_activity_logs','followups',false);
insert into nrcs_permissions_private.table_resources values('nrcs_story_wakes','stories',true);
insert into nrcs_permissions_private.table_resources values('nrcs_story_wake_history','stories',false);
insert into nrcs_permissions_private.table_resources values('nrcs_recent_items','stories',true);
insert into nrcs_permissions_private.table_resources values('nrcs_intake_items','intake',true);
insert into nrcs_permissions_private.table_resources values('nrcs_sales_placements','sales',true);
insert into nrcs_permissions_private.table_resources values('nrcs_sales_bindings','sales',true);
insert into nrcs_permissions_private.table_resources values('nrcs_sales_recovery_history','sales',false);
insert into nrcs_permissions_private.table_resources values('nrcs_programs','programs',true);
insert into nrcs_permissions_private.table_resources values('nrcs_program_templates','templates',true);
insert into nrcs_permissions_private.table_resources values('nrcs_program_template_items','templates',true);
insert into nrcs_permissions_private.table_resources values('nrcs_rundown_items','editions',true);
insert into nrcs_permissions_private.table_resources values('nrcs_editions','editions',true);
insert into nrcs_permissions_private.table_resources values('nrcs_school_identities','schools',true);
insert into nrcs_permissions_private.table_resources values('nrcs_district_schools','schools',true);
insert into nrcs_permissions_private.table_resources values('nrcs_edition_assets','editions',true);
insert into nrcs_permissions_private.table_resources values('nrcs_locations','events',true);
insert into nrcs_permissions_private.table_resources values('nrcs_sales_publications','sales',false);
insert into nrcs_permissions_private.table_resources values('nrcs_publication_deliveries','publication',false);
insert into nrcs_permissions_private.table_resources values('nrcs_priority_alerts','legacy_alerts',true);
insert into nrcs_permissions_private.table_resources values('nrcs_web_output_media','outputs',true);
insert into nrcs_permissions_private.table_resources values('nrcs_social_outputs','outputs',true);
insert into nrcs_permissions_private.table_resources values('nrcs_homepage_lineups','homepage',true);
insert into nrcs_permissions_private.table_resources values('taxonomy_dimensions','taxonomy',true);
insert into nrcs_permissions_private.table_resources values('taxonomy_terms','taxonomy',true);
insert into nrcs_permissions_private.table_resources values('taxonomy_groups','taxonomy',true);
insert into nrcs_permissions_private.table_resources values('taxonomy_availability','taxonomy',true);
insert into nrcs_permissions_private.table_resources values('taxonomy_entities','taxonomy',true);
insert into nrcs_permissions_private.table_resources values('taxonomy_legacy_mappings','taxonomy',true);
insert into nrcs_permissions_private.table_resources values('taxonomy_identity_sources','taxonomy',true);
insert into nrcs_permissions_private.table_resources values('taxonomy_assignments','taxonomy',true);
insert into nrcs_permissions_private.table_resources values('taxonomy_aliases','taxonomy',true);
insert into nrcs_permissions_private.table_resources values('taxonomy_edges','taxonomy',true);
insert into nrcs_permissions_private.table_resources values('taxonomy_group_terms','taxonomy',true);
insert into nrcs_permissions_private.table_resources values('taxonomy_organization_types','taxonomy',true);
insert into nrcs_permissions_private.table_resources values('taxonomy_registry_clock','taxonomy',false);
insert into nrcs_permissions_private.table_resources values('nrcs_event_change_history','events',false);
insert into nrcs_permissions_private.table_resources values('taxonomy_record_versions','taxonomy',false);
insert into nrcs_permissions_private.table_resources values('taxonomy_review_state','taxonomy',true);
insert into nrcs_permissions_private.table_resources values('taxonomy_metadata_audit','taxonomy',false);
insert into nrcs_permissions_private.table_resources values('taxonomy_metadata_outbox','taxonomy',false);
insert into nrcs_permissions_private.table_resources values('taxonomy_review_cursors','taxonomy',true);
insert into nrcs_permissions_private.table_resources values('taxonomy_review_log','taxonomy',true);
create function nrcs_permissions_private.row_context(t text,r jsonb,depth integer default 0) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare owner_id uuid;district text;parent jsonb;ref text;parent_table text;begin
 if depth>6 or r is null then return '{"valid":false}';end if;
 owner_id:=coalesce(nullif(r->>'created_by','')::uuid,nullif(r->>'user_id','')::uuid,nullif(r->>'owner_id','')::uuid);
 district:=r->>'district_key';
 if t in('nrcs_stories','nrcs_events','nrcs_editions','nrcs_assets','nrcs_follow_ups','nrcs_assignments','nrcs_radar') then return jsonb_build_object('owner',owner_id,'district',district,'valid',true);end if;
 foreach ref in array array['story_id','event_id','edition_id','copy_stream_id','copy_version_id','asset_id','program_id','template_id','assignment_id','follow_up_id','source_document_id'] loop
  if nullif(r->>ref,'') is null then continue;end if;
  parent_table:=case ref when 'story_id' then 'nrcs_stories' when 'event_id' then 'nrcs_events' when 'edition_id' then 'nrcs_editions' when 'copy_stream_id' then 'nrcs_copy_streams' when 'copy_version_id' then 'nrcs_copy_versions' when 'asset_id' then 'nrcs_assets' when 'program_id' then 'nrcs_programs' when 'template_id' then 'nrcs_program_templates' when 'assignment_id' then 'nrcs_assignments' when 'follow_up_id' then 'nrcs_follow_ups' else 'nrcs_source_documents' end;
  execute format('select to_jsonb(p) from public.%I p where id=$1',parent_table) into parent using (r->>ref)::uuid;
  if parent is null then return '{"valid":false}';end if;
  parent:=nrcs_permissions_private.row_context(parent_table,parent,depth+1);
  if coalesce((parent->>'valid')::boolean,false)=false then return parent;end if;
  owner_id:=coalesce(owner_id,(parent->>'owner')::uuid);district:=coalesce(district,parent->>'district');
  if district is not null and parent->>'district' is not null and district<>parent->>'district' then return '{"valid":false}';end if;
 end loop;
 if r->>'context_type' in('story','event') and nullif(r->>'context_id','') is not null then
  parent_table:=case r->>'context_type' when 'story' then 'nrcs_stories' else 'nrcs_events' end;
  execute format('select to_jsonb(p) from public.%I p where id=$1',parent_table) into parent using (r->>'context_id')::uuid;
  parent:=nrcs_permissions_private.row_context(parent_table,parent,depth+1);
  if coalesce((parent->>'valid')::boolean,false)=false then return parent;end if;
  owner_id:=coalesce(owner_id,(parent->>'owner')::uuid);district:=coalesce(district,parent->>'district');
 end if;
 return jsonb_build_object('owner',owner_id,'district',district,'valid',true);
end $$;
create function public.nrcs_permission_row(p_table text,p_action text,p_row jsonb,p_grant boolean default false) returns boolean language plpgsql stable security definer set search_path='' as $$
declare mapping nrcs_permissions_private.table_resources;k text;context jsonb;begin
 select * into mapping from nrcs_permissions_private.table_resources where table_name=p_table;
 if mapping.table_name is null then return not p_grant;end if;
 k:=mapping.resource||'.'||p_action;
 if not nrcs_permissions_private.explicit(auth.uid(),k) then return not p_grant;end if;
 if p_grant and p_action<>'read' and not mapping.write_allowed then return false;end if;
 context:=nrcs_permissions_private.row_context(p_table,p_row);
 return coalesce((context->>'valid')::boolean,false) and public.nrcs_has_permission(k,(context->>'owner')::uuid,context->>'district');
end $$;
revoke all on function public.nrcs_permission_row(text,text,jsonb,boolean) from public,anon;
grant execute on function public.nrcs_permission_row(text,text,jsonb,boolean) to authenticated;
create function public.nrcs_check_record_permission(p_key text,p_table text,p_id uuid) returns boolean language plpgsql stable security definer set search_path='' as $$
declare r jsonb;context jsonb;resource text;begin
 select m.resource into resource from nrcs_permissions_private.table_resources m where table_name=p_table;
 if resource is null or split_part(p_key,'.',1)<>resource and not(split_part(p_key,'.',1)='sales' and resource='editions' or split_part(p_key,'.',1)='graphics' and resource in('stories','editions','assets') or split_part(p_key,'.',1)='publication' and resource in('outputs','dailies','homepage','legacy_alerts')) then return false;end if;
 execute format('select to_jsonb(r) from public.%I r where id=$1',p_table) into r using p_id;
 if r is null then return false;end if;context:=nrcs_permissions_private.row_context(p_table,r);
 return coalesce((context->>'valid')::boolean,false) and public.nrcs_has_permission(p_key,(context->>'owner')::uuid,context->>'district');end $$;
revoke all on function public.nrcs_check_record_permission(text,text,uuid) from public,anon;
grant execute on function public.nrcs_check_record_permission(text,text,uuid) to authenticated;
create function public.nrcs_publication_permission(p_kind text,p_source text,p_action text) returns boolean language plpgsql stable security definer set search_path='' as $$
declare t text;r jsonb;context jsonb;begin
 if p_action not in('read','publish','schedule') then return false;end if;
 t:=case p_kind when 'web' then 'nrcs_web_outputs' when 'daily' then 'nrcs_dailies' when 'alert' then 'nrcs_priority_alerts' when 'homepage' then 'nrcs_homepage_lineups' else null end;
 if t is null then return false;end if;
 execute format('select to_jsonb(r) from public.%I r where %I::text=$1',t,case p_kind when 'homepage' then 'district_key' else 'id' end) into r using p_source;
 if r is null then return false;end if;context:=nrcs_permissions_private.row_context(t,r);
 return coalesce((context->>'valid')::boolean,false) and public.nrcs_has_permission('publication.'||p_action,(context->>'owner')::uuid,context->>'district');
end $$;
revoke all on function public.nrcs_publication_permission(text,text,text) from public,anon;
grant execute on function public.nrcs_publication_permission(text,text,text) to authenticated;
create function nrcs_permissions_private.output_story_write(story uuid) returns boolean language sql stable security definer set search_path='' as $$
 select public.nrcs_can_write_story(story) or nrcs_permissions_private.explicit(auth.uid(),'outputs.edit') and exists(select 1 from public.nrcs_stories s where s.id=story and public.nrcs_can_read_story(s.id) and public.nrcs_has_permission('outputs.edit',s.created_by,s.district_key))$$;
grant execute on function nrcs_permissions_private.output_story_write(uuid) to authenticated;
create function nrcs_permissions_private.guard_mutation() returns trigger language plpgsql security definer set search_path='' as $$
declare before_row jsonb;after_row jsonb;r jsonb;mapping nrcs_permissions_private.table_resources;action text;k text;context jsonb;status_before text;status_after text;customized boolean;begin
 if auth.uid() is null then if TG_OP='DELETE' then return old;else return new;end if;end if;
 select * into mapping from nrcs_permissions_private.table_resources where table_name=TG_TABLE_NAME;
 if TG_OP<>'INSERT' then before_row:=to_jsonb(old);end if;if TG_OP<>'DELETE' then after_row:=to_jsonb(new);end if;r:=coalesce(after_row,before_row);
 action:=case TG_OP when 'INSERT' then 'create' when 'UPDATE' then 'edit' else 'delete' end;k:=mapping.resource||'.'||action;
 if not public.nrcs_permission_row(TG_TABLE_NAME,action,r,false) or before_row is not null and not public.nrcs_permission_row(TG_TABLE_NAME,action,before_row,false) then raise exception 'Granular permission or record scope denied: %',k;end if;
 status_before:=coalesce(before_row->>'status',before_row->>'lifecycle_state');status_after:=coalesce(after_row->>'status',after_row->>'lifecycle_state');
 if mapping.resource='legacy_alerts' then status_before:=case when before_row->>'active'='true' then 'published' else 'draft' end;status_after:=case when after_row->>'active'='true' then 'published' else 'draft' end;end if;
 select exists(select 1 from public.nrcs_permission_profiles where user_id=auth.uid() and exists(select 1 from jsonb_object_keys(overrides)v where v like mapping.resource||'.%')) into customized;
 if TG_OP='DELETE' and customized then
  context:=nrcs_permissions_private.row_context(TG_TABLE_NAME,before_row);if not public.nrcs_has_permission(k,(context->>'owner')::uuid,context->>'district') then raise exception 'Delete authority required';end if;
 end if;
 if status_after is distinct from status_before or customized and status_after in('published','scheduled','active','archived') then
  k:=mapping.resource||'.'||case when status_after='archived' then 'archive' when status_after='scheduled' then 'schedule' else 'publish' end;
  if status_after in('published','scheduled','active','archived') and exists(select 1 from public.nrcs_permission_catalog where key=k) and (customized or nrcs_permissions_private.explicit(auth.uid(),k)) then
   context:=nrcs_permissions_private.row_context(TG_TABLE_NAME,r);
   if not public.nrcs_has_permission(k,(context->>'owner')::uuid,context->>'district') then raise exception 'Publication/schedule/archive authority required: %',k;end if;
  end if;
 end if;
 if TG_OP='UPDATE' and before_row->>'created_by' is distinct from after_row->>'created_by' and customized then raise exception 'Ownership cannot be reassigned through a content edit';end if;
 if TG_OP='UPDATE' and mapping.resource='assignments' and customized and (before_row->>'owner_id' is distinct from after_row->>'owner_id' or before_row->>'decision' is distinct from after_row->>'decision') then
  context:=nrcs_permissions_private.row_context(TG_TABLE_NAME,r);if not public.nrcs_has_permission('assignments.assign',(context->>'owner')::uuid,context->>'district') then raise exception 'Assignment decision/ownership permission required';end if;
 end if;
 if status_before='published' and status_after not in('published','archived') and customized and exists(select 1 from public.nrcs_permission_catalog where key=mapping.resource||'.unpublish') then
  context:=nrcs_permissions_private.row_context(TG_TABLE_NAME,before_row);if not public.nrcs_has_permission(mapping.resource||'.unpublish',(context->>'owner')::uuid,context->>'district') then raise exception 'Withdrawal authority required';end if;
 end if;
 if TG_OP='DELETE' then return old;else return new;end if;
end $$;
do $$declare m record;op text;cmd text;expr text;begin
 for m in select * from nrcs_permissions_private.table_resources loop
  foreach op in array array['read','create','edit','delete'] loop
   cmd:=case op when 'read' then 'SELECT' when 'create' then 'INSERT' when 'edit' then 'UPDATE' else 'DELETE' end;
   expr:=format('public.nrcs_permission_row(%L,%L,to_jsonb(%I),false)',m.table_name,op,m.table_name);
   execute format('create policy %I on public.%I as restrictive for %s to authenticated %s', 'granular_'||op||'_limit',m.table_name,cmd,case op when 'create' then 'with check ('||expr||')' when 'edit' then 'using ('||expr||') with check ('||expr||')' else 'using ('||expr||')' end);
   expr:=format('public.nrcs_permission_row(%L,%L,to_jsonb(%I),true)',m.table_name,op,m.table_name);
   execute format('create policy %I on public.%I for %s to authenticated %s','granular_'||op||'_grant',m.table_name,cmd,case op when 'create' then 'with check ('||expr||')' when 'edit' then 'using ('||expr||') with check ('||expr||')' else 'using ('||expr||')' end);
  end loop;
  execute format('create trigger granular_mutation_guard before insert or update or delete on public.%I for each row execute function nrcs_permissions_private.guard_mutation()',m.table_name);
  execute format('revoke truncate,trigger,references on public.%I from anon,authenticated',m.table_name);
 end loop;end $$;

CREATE OR REPLACE FUNCTION public.nrcs_update_story_assignment(p_district text, p_story uuid, p_owner uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.nrcs_permission_gate('assignments.assign',public.nrcs_has_role('producer')) or not public.nrcs_can_access_district(p_district) then
    raise exception 'Producer access to this district is required';
  end if;
  if not exists (select 1 from public.nrcs_assignment_owners(p_district) where id = p_owner) then
    raise exception 'Choose an active owner with access to this district';
  end if;

  update public.nrcs_stories
    set created_by = p_owner, updated_by = auth.uid()
    where id = p_story and district_key = p_district;
  if not found then raise exception 'Story is unavailable in this district'; end if;

  update public.nrcs_assignments
    set owner_id = p_owner
    where story_id = p_story and district_key = p_district;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.nrcs_set_district_schools(p_district text, p_schools uuid[], p_default uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if not public.nrcs_permission_gate('schools.edit',public.nrcs_has_role('editor')) or not public.nrcs_can_access_district(p_district) then raise exception 'Forbidden'; end if;
  if p_default is not null and not (p_default = any(p_schools)) then raise exception 'Default school must be selected'; end if;
  delete from public.nrcs_district_schools where district_key = p_district;
  insert into public.nrcs_district_schools(district_key, school_id, is_default)
    select p_district, s, coalesce(s = p_default, false) from unnest(p_schools) s;
end $function$
;

CREATE OR REPLACE FUNCTION public.nrcs_register_generated_graphic(p_asset jsonb, p_story uuid DEFAULT NULL::uuid, p_edition uuid DEFAULT NULL::uuid, p_item uuid DEFAULT NULL::uuid, p_tags uuid[] DEFAULT '{}'::uuid[])
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  asset_id uuid := (p_asset->>'id')::uuid;
  district text := nullif(p_asset->>'district_key', '');
  category uuid := nullif(p_asset->>'category_id', '')::uuid;
  existing_owner uuid;
begin
  if not public.nrcs_permission_gate('graphics.create',public.nrcs_has_role('contributor')) then raise exception 'Forbidden'; end if;
  if district is null or not public.nrcs_can_access_district(district) then raise exception 'District is not accessible'; end if;
  if p_story is not null and p_edition is not null then raise exception 'Choose one attachment context'; end if;
  if p_item is not null and p_edition is null then raise exception 'An item requires an Edition'; end if;
  if p_story is not null and not exists (select 1 from public.nrcs_stories s where s.id = p_story and s.district_key = district and public.nrcs_can_write_story(s.id)) then raise exception 'Story is not editable'; end if;
  if p_edition is not null and not exists (select 1 from public.nrcs_editions e where e.id = p_edition and e.district_key = district and public.nrcs_permission_gate('graphics.create',public.nrcs_has_role('editor'))) then raise exception 'Edition is not editable'; end if;
  if p_item is not null and not exists (select 1 from public.nrcs_rundown_items r where r.id = p_item and r.edition_id = p_edition) then raise exception 'Item does not belong to Edition'; end if;
  if category is not null and not exists (select 1 from public.nrcs_categories c where c.id = category and c.district_key = district) then raise exception 'Invalid category'; end if;
  if length(trim(p_asset->>'title')) = 0 then raise exception 'Title is required'; end if;
  select created_by into existing_owner from public.nrcs_assets where id = asset_id;
  if found and existing_owner is distinct from auth.uid() then raise exception 'Asset belongs to another user'; end if;
  insert into public.nrcs_assets(id, asset_type, title, cloudinary_public_id, cloudinary_url, category_id, metadata, created_by)
  values (asset_id, 'graphic', p_asset->>'title', p_asset->>'cloudinary_public_id', p_asset->>'cloudinary_url', category,
    coalesce(p_asset->'metadata', '{}'::jsonb) || jsonb_build_object('origin_district_key', district), auth.uid())
  on conflict (id) do nothing;
  insert into public.nrcs_asset_tags(asset_id, tag_id) select asset_id, t from unnest(p_tags) t on conflict do nothing;
  if p_story is not null then insert into public.nrcs_story_assets(story_id, asset_id) values (p_story, asset_id) on conflict do nothing; end if;
  if p_edition is not null then insert into public.nrcs_edition_assets(edition_id, asset_id, rundown_item_id) values (p_edition, asset_id, p_item) on conflict do nothing; end if;
  return asset_id;
end $function$
;

CREATE OR REPLACE FUNCTION public.nrcs_migration_claim(p_run uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r public.nrcs_migration_runs; token uuid:=gen_random_uuid();
begin
  select * into r from public.nrcs_migration_runs where id=p_run for update;
  if r.id is null or not public.nrcs_permission_gate('migrations.manage',public.nrcs_has_role('admin')) or not public.nrcs_can_access_district(r.district_key) then raise exception 'Migration admin access required'; end if;
  if r.lease_until>now() then raise exception 'Another batch is running; retry shortly'; end if;
  update public.nrcs_migration_runs set lease_token=token,lease_until=now()+interval '2 minutes',updated_at=now() where id=p_run;
  return token;
end $function$
;

CREATE OR REPLACE FUNCTION public.nrcs_migration_apply_core(p_item uuid, p_token uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET lock_timeout TO '5s'
AS $function$
declare
  item public.nrcs_migration_items;
  run public.nrcs_migration_runs;
  identity public.nrcs_migration_identities;
  n jsonb; current_state jsonb;
  target uuid; owner uuid; stream uuid; version uuid; output uuid;
  image uuid; video uuid; term uuid; tag uuid; contact jsonb; media jsonb;
  definition jsonb; existing public.nrcs_tags;
  sequence integer; slot_record record; tops uuid[]:='{}'; hero uuid; found_output uuid;
begin
  select * into item from public.nrcs_migration_items where id=p_item for update;
  select * into run from public.nrcs_migration_runs where id=item.run_id for update;
  if run.id is null or not public.nrcs_permission_gate('migrations.manage',public.nrcs_has_role('admin')) or not public.nrcs_can_access_district(run.district_key)
    or run.phase<>'import' or p_token is null or run.lease_until is null or run.lease_token is distinct from p_token or run.lease_until<now() then raise exception 'Active authorized migration lease required' using errcode='42501'; end if;
  if item.status<>'pending' then return item.status; end if;
  if jsonb_array_length(item.errors)>0 then update public.nrcs_migration_items set status='blocked',detail='Resolve dry-run exceptions and run a new dry run' where id=p_item; return 'blocked'; end if;
  n:=item.normalized;
  if n->>'district_key' is distinct from run.district_key then raise exception 'Source district mismatch'; end if;
  owner:=nullif(n->>'owner_id','')::uuid;
  select * into identity from public.nrcs_migration_identities where source_system='cms' and district_key=run.district_key and kind=item.kind and source_id=item.source_id for update;
  target:=coalesce(identity.target_id,(n->>'target_id')::uuid);
  current_state:=public.nrcs_migration_target_state(item.kind,target);
  if current_state is not null and identity.target_id is not null then
    if md5(current_state::text)<>identity.target_hash then
      update public.nrcs_migration_items set status='conflict',detail='NRCS target changed locally; not overwritten' where id=p_item; return 'conflict';
    end if;
    if identity.source_hash=item.source_hash and identity.mapping=coalesce(n->'mapping','{}') then update public.nrcs_migration_items set status='unchanged' where id=p_item; return 'unchanged'; end if;
  elsif current_state is not null then
    update public.nrcs_migration_items set status='conflict',detail='Existing NRCS record has no migration baseline; not overwritten' where id=p_item; return 'conflict';
  end if;

  if item.kind='tags' then
    select * into existing from public.nrcs_tags where slug=n->>'slug';
    if existing.id is not null then
      if lower(existing.name)<>lower(n->>'name') then
        if existing.id is distinct from identity.target_id then raise exception 'Canonical Tag name/slug collision'; end if;
        update public.nrcs_tags set name=n->>'name' where id=existing.id;
      end if;
      target:=existing.id;
    else
      if exists(select 1 from public.nrcs_tag_aliases where lower(alias)=lower(n->>'slug')) then raise exception 'Canonical Tag alias collision'; end if;
      insert into public.nrcs_tags(id,name,slug,tag_type) values(target,n->>'name',n->>'slug','other');
    end if;
  elsif item.kind='terms' then
    select id into term from public.nrcs_event_classification_terms where district_key=run.district_key and kind::text=n->>'kind' and name=n->>'name';
    if term is not null and term<>target then
      if identity.target_id is not null then raise exception 'Classification rename collides with another NRCS term'; end if;
      if exists(select 1 from public.nrcs_event_classification_terms where id=term and enabled is distinct from (n->>'enabled')::boolean) then raise exception 'Classification enabled state conflicts with NRCS'; end if;
      target:=term;
    else
      insert into public.nrcs_event_classification_terms(id,district_key,kind,name,enabled)
      values(target,run.district_key,(n->>'kind')::public.nrcs_event_classification_kind,n->>'name',(n->>'enabled')::boolean)
      on conflict(id) do update set kind=excluded.kind,name=excluded.name,enabled=excluded.enabled;
    end if;
  elsif item.kind='events' then
    if exists(select 1 from public.nrcs_events where cms_event_id=(n->>'id')::uuid and id<>target) then raise exception 'CMS Event already belongs to another NRCS record'; end if;
    term:=nullif(n->>'classification_target_id','')::uuid;
    if term is not null and not exists(select 1 from public.nrcs_event_classification_terms where id=term and district_key=run.district_key and (not coalesce((n->>'is_school_sports')::boolean,false) or kind='sport')) then raise exception 'Manual classification district/kind mismatch'; end if;
    if term is null and n->'classification' is not null and n->'classification'<>'null'::jsonb then
      select target_id into term from public.nrcs_migration_identities where district_key=run.district_key and kind='terms' and source_id=n->'classification'->>'id';
      if term is null then raise exception 'Classification term was not imported'; end if;
    end if;
    insert into public.nrcs_events(id,district_key,title,body_html,location_name,address,city,state,zip,location,start_at,end_at,image_url,status,classification_term_id,cms_event_id,created_by,created_at,updated_at)
    values(target,run.district_key,n->>'title',n->>'body_html',coalesce(n->>'location_name',''),coalesce(n->>'address',''),coalesce(n->>'city',''),coalesce(n->>'state',''),coalesce(n->>'zip',''),n->>'location',(n->>'start_at')::timestamp,nullif(n->>'end_at','')::timestamp,n->>'image_url',(n->>'status')::public.nrcs_event_status,term,(n->>'id')::uuid,owner,(n->>'created_at')::timestamptz,(n->>'updated_at')::timestamptz)
    on conflict(id) do update set title=excluded.title,body_html=excluded.body_html,location_name=excluded.location_name,address=excluded.address,city=excluded.city,state=excluded.state,zip=excluded.zip,location=excluded.location,start_at=excluded.start_at,end_at=excluded.end_at,image_url=excluded.image_url,status=excluded.status,classification_term_id=excluded.classification_term_id,created_by=excluded.created_by,updated_at=excluded.updated_at;
  elsif item.kind='stories' then
    if exists(select 1 from public.nrcs_web_outputs where cms_story_id=(n->>'id')::uuid and story_id<>target) then raise exception 'CMS Story already belongs to another NRCS Story'; end if;
    insert into public.nrcs_stories(id,district_key,title,lifecycle_state,created_by,created_at,updated_at)
    values(target,run.district_key,n->>'title',(n->>'lifecycle_state')::public.nrcs_story_lifecycle_state,owner,(n->>'created_at')::timestamptz,(n->>'updated_at')::timestamptz)
    on conflict(id) do update set title=excluded.title,lifecycle_state=excluded.lifecycle_state,created_by=excluded.created_by,updated_at=excluded.updated_at;
    insert into public.nrcs_copy_streams(story_id,stream_type,created_at) values(target,'web',(n->>'created_at')::timestamptz)
    on conflict(story_id,stream_type) do nothing;
    select id,current_version_id into stream,version from public.nrcs_copy_streams where story_id=target and stream_type='web';
    if version is null or not exists(select 1 from public.nrcs_copy_versions where id=version and headline is not distinct from n->>'title' and body_html=n->>'body_html') then
      select coalesce(max(version_number),0)+1 into sequence from public.nrcs_copy_versions where stream_id=stream;
      insert into public.nrcs_copy_versions(stream_id,version_number,headline,body_html,created_by,created_at)
      values(stream,sequence,n->>'title',n->>'body_html',owner,case when sequence=1 then (n->>'updated_at')::timestamptz else now() end) returning id into version;
      update public.nrcs_copy_streams set current_version_id=version where id=stream;
    end if;
    image:=null; video:=null;
    if nullif(n->>'image_url','') is not null then
      select id into image from public.nrcs_assets where asset_type in ('image','graphic') and (cloudinary_url=n->>'image_url' or nullif(n->>'image_public_id','') is not null and cloudinary_public_id=n->>'image_public_id') order by created_at,id limit 1;
      if image is null then
        insert into public.nrcs_assets(asset_type,title,cloudinary_url,cloudinary_public_id,created_by,created_at,metadata)
        values('image',n->>'title',n->>'image_url',n->>'image_public_id',owner,(n->>'created_at')::timestamptz,jsonb_build_object('width',n->'image_width','height',n->'image_height','legacy_source','cms','legacy_source_id',item.source_id)) returning id into image;
      end if;
      insert into public.nrcs_story_assets(story_id,asset_id,relationship) values(target,image,'hero') on conflict(story_id,asset_id) do nothing;
    end if;
    if nullif(n->>'mux_asset_id','') is not null then
      -- A Story author is not proof of upload ownership. Never grant a contributor
      -- access to legacy library videos by guessing who uploaded them.
      select id into video from public.nrcs_assets where asset_type='video' and mux_asset_id=n->>'mux_asset_id' and created_by is null and district_key=run.district_key order by created_at,id limit 1;
      if video is null then
        insert into public.nrcs_assets(asset_type,title,district_key,mux_asset_id,mux_playback_id,mux_upload_id,mux_status,thumbnail_url,created_by,created_at,metadata)
        values('video',n->>'title',run.district_key,n->>'mux_asset_id',n->>'mux_playback_id',n->>'mux_upload_id',n->>'mux_status','https://image.mux.com/'||(n->>'mux_playback_id')||'/thumbnail.jpg',null,(n->>'created_at')::timestamptz,jsonb_build_object('video_orientation',n->>'video_orientation','legacy_source','cms','legacy_source_id',item.source_id)) returning id into video;
      end if;
      insert into public.nrcs_story_assets(story_id,asset_id,relationship) values(target,video,'supporting') on conflict(story_id,asset_id) do nothing;
    end if;
    delete from public.nrcs_story_tags where story_id=target;
    for definition in select value from jsonb_array_elements(coalesce(n->'tag_definitions','[]')) loop
      select * into existing from public.nrcs_tags where slug=definition->>'slug';
      if existing.id is not null and lower(existing.name)<>lower(definition->>'name') then raise exception 'Tag name/slug collision: %',definition->>'slug'; end if;
      if exists(select 1 from public.nrcs_tag_aliases where alias=definition->>'slug' and tag_id is distinct from existing.id) then raise exception 'Tag alias collision'; end if;
      if existing.id is null then
        insert into public.nrcs_tags(name,slug,tag_type) values(definition->>'name',definition->>'slug','other') returning id into tag;
      else tag:=existing.id; end if;
      insert into public.nrcs_story_tags(story_id,tag_id) values(target,tag);
    end loop;
    select id into output from public.nrcs_web_outputs where story_id=target;
    update public.nrcs_story_assets set relationship='supporting' where story_id=target and relationship='hero' and asset_id is distinct from image;
    if output is not null then delete from public.nrcs_web_output_media where output_id=output; end if;
    insert into public.nrcs_web_outputs(story_id,district_key,copy_version_id,status,slug,hero_asset_id,video_asset_id,tease,scheduled_at,published_at,cms_story_id,created_at)
    values(target,run.district_key,version,(n->>'output_status')::public.nrcs_web_output_status,n->>'slug',image,video,n->>'tease',case when n->>'output_status'='scheduled' then (n->>'published_at')::timestamptz end,case when n->>'output_status'<>'scheduled' then (n->>'published_at')::timestamptz end,(n->>'id')::uuid,(n->>'created_at')::timestamptz)
    on conflict(story_id) do update set copy_version_id=excluded.copy_version_id,status=excluded.status,slug=excluded.slug,hero_asset_id=excluded.hero_asset_id,video_asset_id=excluded.video_asset_id,tease=excluded.tease,scheduled_at=excluded.scheduled_at,published_at=excluded.published_at returning id into output;
    if image is not null then insert into public.nrcs_web_output_media(output_id,asset_id,position) values(output,image,0); end if;
  elsif item.kind='slots' then
    -- All five slots form one unit; importing a partial lineup is never allowed.
    if exists(select 1 from public.nrcs_migration_items where run_id=run.id and kind='slots' and jsonb_array_length(errors)>0) then raise exception 'Homepage placement has unresolved exceptions'; end if;
    for slot_record in select value as raw from jsonb_array_elements(n->'slots') order by value->>'slot' loop
      found_output:=null;
      if nullif(slot_record.raw->>'story_id','') is not null then
        select o.id into found_output from public.nrcs_web_outputs o join public.nrcs_migration_identities m on m.target_id=o.story_id and m.kind='stories' and m.district_key=run.district_key where m.source_id=slot_record.raw->>'story_id';
        if found_output is null then raise exception 'Homepage references a Story that was not imported'; end if;
      end if;
      if slot_record.raw->>'slot'='hero' then hero:=found_output;
      elsif found_output is not null then tops:=array_append(tops,found_output); end if;
    end loop;
    if identity.target_id is null and exists(select 1 from public.nrcs_homepage_lineups where district_key=run.district_key) then raise exception 'Existing NRCS Homepage lineup requires explicit reconciliation'; end if;
    insert into public.nrcs_homepage_lineups(district_key,hero_output_id,top_output_ids) values(run.district_key,hero,tops)
    on conflict(district_key) do update set hero_output_id=excluded.hero_output_id,top_output_ids=excluded.top_output_ids;
  end if;

  -- Imported public submissions are already converted, not actionable duplicate tips.
  if item.kind in ('stories','events') then
    for contact in select value from jsonb_array_elements(coalesce(n->'submitters','[]')) loop
      if exists(select 1 from public.nrcs_intake_items where source_system='cms_legacy_'||item.kind and external_source_id=contact->>'id' and (district_key<>run.district_key or payload->>'converted_id' is distinct from target::text)) then raise exception 'Legacy submission already associated with a different editorial record'; end if;
      insert into public.nrcs_intake_items(intake_type,district_key,status,title,body,submitter_name,submitter_email,submitter_phone,payload,source_system,external_source_id,created_at)
      values(case when item.kind='stories' then 'story_tip'::public.nrcs_intake_type else 'calendar_submission'::public.nrcs_intake_type end,run.district_key,'converted',n->>'title',coalesce(n->>'body_markdown',n->>'description'),contact->>'name',contact->>'email',contact->>'phone',jsonb_build_object('legacy_source','cms','legacy_source_id',item.source_id,'converted_kind',item.kind,'converted_id',target,'legacy_contact',contact),'cms_legacy_'||item.kind,contact->>'id',coalesce((contact->>'created_at')::timestamptz,(n->>'created_at')::timestamptz))
      on conflict(source_system,external_source_id) do update set title=excluded.title,body=excluded.body,submitter_name=excluded.submitter_name,submitter_email=excluded.submitter_email,submitter_phone=excluded.submitter_phone,payload=excluded.payload;
    end loop;
  end if;
  insert into public.nrcs_migration_identities(district_key,kind,source_id,target_id,source_hash,target_hash,provenance,mapping)
  values(run.district_key,item.kind,item.source_id,target,item.source_hash,'pending',item.raw,coalesce(n->'mapping','{}'))
  on conflict(source_system,district_key,kind,source_id) do update set target_id=excluded.target_id,source_hash=excluded.source_hash,provenance=excluded.provenance,mapping=excluded.mapping,imported_at=now();
  current_state:=public.nrcs_migration_target_state(item.kind,target);
  update public.nrcs_migration_identities set target_hash=md5(current_state::text) where source_system='cms' and district_key=run.district_key and kind=item.kind and source_id=item.source_id;
  update public.nrcs_migration_items set status='imported',detail=null where id=p_item;
  return 'imported';
exception when insufficient_privilege then raise;
when others then
  -- PL/pgSQL exception block rolls back every editorial write for this item.
  update public.nrcs_migration_items set status='failed',detail=sqlerrm where id=p_item;
  return 'failed';
end $function$
;

CREATE OR REPLACE FUNCTION public.nrcs_save_web_output(p_output jsonb, p_media uuid[], p_revision integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare result uuid; current_row public.nrcs_web_outputs; hero uuid := nullif(p_output->>'hero_asset_id','')::uuid; media uuid[]:=coalesce(p_media,'{}');
begin
  if not public.nrcs_permission_gate('outputs.edit',public.nrcs_has_role('contributor')) then raise exception 'Forbidden'; end if;
  if p_revision is null or p_revision<0 then raise exception 'Invalid revision'; end if;
  perform pg_advisory_xact_lock(hashtextextended('web-output:'||(p_output->>'story_id'),0));
  select * into current_row from public.nrcs_web_outputs where story_id=(p_output->>'story_id')::uuid for update;
  if current_row.id is not null and current_row.revision<>p_revision or current_row.id is null and p_revision<>0 then raise exception 'Output changed. Reload before saving'; end if;
  if cardinality(media)<>(select count(distinct x) from unnest(media) x) then raise exception 'Duplicate article media'; end if;
  if hero=any(media) then media:=array_prepend(hero,array_remove(media,hero)); end if;
  if current_row.id is not null then delete from public.nrcs_web_output_media where output_id=current_row.id; end if;
  insert into public.nrcs_web_outputs(id,story_id,district_key,copy_version_id,status,slug,hero_asset_id,video_asset_id,tease,seo_title,seo_description,scheduled_at,published_at)
  values(coalesce(current_row.id,gen_random_uuid()),(p_output->>'story_id')::uuid,p_output->>'district_key',nullif(p_output->>'copy_version_id','')::uuid,(p_output->>'status')::public.nrcs_web_output_status,nullif(p_output->>'slug',''),hero,nullif(p_output->>'video_asset_id','')::uuid,nullif(p_output->>'tease',''),nullif(p_output->>'seo_title',''),nullif(p_output->>'seo_description',''),nullif(p_output->>'scheduled_at','')::timestamptz,nullif(p_output->>'published_at','')::timestamptz)
  on conflict(story_id) do update set copy_version_id=excluded.copy_version_id,status=excluded.status,slug=excluded.slug,hero_asset_id=excluded.hero_asset_id,video_asset_id=excluded.video_asset_id,tease=excluded.tease,seo_title=excluded.seo_title,seo_description=excluded.seo_description,scheduled_at=excluded.scheduled_at,published_at=excluded.published_at returning id into result;
  insert into public.nrcs_web_output_media(output_id,asset_id,position) select result,x,ord-1 from unnest(media) with ordinality t(x,ord);
  return result;
end $function$
;

CREATE OR REPLACE FUNCTION public.nrcs_migration_target_state(p_kind text, p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare result jsonb;
begin
  if not public.nrcs_permission_gate('migrations.manage',public.nrcs_has_role('admin')) then raise exception 'Admin required'; end if;
  if p_kind='stories' then
    select jsonb_build_object('story',to_jsonb(s),
      'facts',(select jsonb_agg(to_jsonb(x) order by x.id) from public.nrcs_story_facts x where x.story_id=s.id),
      'streams',(select jsonb_agg(to_jsonb(x) order by x.id) from public.nrcs_copy_streams x where x.story_id=s.id),
      'versions',(select jsonb_agg(to_jsonb(v) order by v.id) from public.nrcs_copy_versions v join public.nrcs_copy_streams x on x.id=v.stream_id where x.story_id=s.id),
      'tags',(select jsonb_agg(to_jsonb(x) order by x.tag_id) from public.nrcs_story_tags x where x.story_id=s.id),
      'assets',(select jsonb_agg(jsonb_build_object('link',to_jsonb(x),'asset',to_jsonb(a)) order by x.asset_id) from public.nrcs_story_assets x join public.nrcs_assets a on a.id=x.asset_id where x.story_id=s.id),
      'sources',(select jsonb_agg(to_jsonb(x) order by x.source_id) from public.nrcs_story_sources x where x.story_id=s.id),
      'events',(select jsonb_agg(to_jsonb(x) order by x.event_id) from public.nrcs_story_events x where x.story_id=s.id),
      'web',(select jsonb_agg(to_jsonb(x) order by x.id) from public.nrcs_web_outputs x where x.story_id=s.id),
      'web_media',(select jsonb_agg(to_jsonb(x) order by x.output_id,x.position) from public.nrcs_web_output_media x join public.nrcs_web_outputs o on o.id=x.output_id where o.story_id=s.id),
      'social',(select jsonb_agg(to_jsonb(x) order by x.id) from public.nrcs_social_outputs x where x.story_id=s.id)
      ,'intake',(select jsonb_agg(to_jsonb(x) order by x.id) from public.nrcs_intake_items x where x.source_system='cms_legacy_stories' and x.payload->>'converted_id'=s.id::text)
    ) into result from public.nrcs_stories s where s.id=p_id;
  elsif p_kind='events' then select jsonb_build_object('event',to_jsonb(x),'intake',(select jsonb_agg(to_jsonb(i) order by i.id) from public.nrcs_intake_items i where i.source_system='cms_legacy_events' and i.payload->>'converted_id'=x.id::text)) into result from public.nrcs_events x where x.id=p_id;
  elsif p_kind='terms' then select to_jsonb(x) into result from public.nrcs_event_classification_terms x where x.id=p_id;
  elsif p_kind='tags' then select to_jsonb(x) into result from public.nrcs_tags x where x.id=p_id;
  elsif p_kind='slots' then select to_jsonb(x) into result from public.nrcs_homepage_lineups x where x.district_key::text=(select district_key from public.nrcs_migration_identities where kind='slots' and target_id=p_id limit 1);
  end if;
  return result;
end $function$
;

CREATE OR REPLACE FUNCTION public.nrcs_attach_output_image(p_asset jsonb, p_district text, p_story uuid DEFAULT NULL::uuid, p_edition uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare result uuid;
begin
  if not public.nrcs_permission_gate('outputs.edit',public.nrcs_has_role('contributor')) or not public.nrcs_can_access_district(p_district) then raise exception 'Forbidden'; end if;
  if (p_story is null)=(p_edition is null) then raise exception 'Choose one attachment context'; end if;
  if p_story is not null and not exists(select 1 from public.nrcs_stories s where s.id=p_story and s.district_key=p_district and nrcs_permissions_private.output_story_write(s.id)) then raise exception 'Story is not editable'; end if;
  if p_edition is not null and not exists(select 1 from public.nrcs_editions e where e.id=p_edition and e.district_key=p_district and public.nrcs_permission_gate('outputs.edit',public.nrcs_has_role('producer'))) then raise exception 'Edition is not editable'; end if;
  if nullif(trim(p_asset->>'title'),'') is null or nullif(p_asset->>'cloudinary_public_id','') is null or coalesce(p_asset->>'cloudinary_url','') !~ '^https://res.cloudinary.com/' then raise exception 'Valid Cloudinary image is required'; end if;
  perform pg_advisory_xact_lock(hashtextextended('shared-image:'||(p_asset->>'cloudinary_public_id'),0));
  select id into result from public.nrcs_assets where asset_type::text in ('image','graphic') and cloudinary_public_id=p_asset->>'cloudinary_public_id' order by created_at limit 1;
  if result is null then
    insert into public.nrcs_assets(asset_type,title,cloudinary_public_id,cloudinary_url,created_by,metadata) values('image',p_asset->>'title',p_asset->>'cloudinary_public_id',p_asset->>'cloudinary_url',auth.uid(),jsonb_build_object('origin_district_key',p_district)) returning id into result;
  end if;
  if p_story is not null then insert into public.nrcs_story_assets(story_id,asset_id) values(p_story,result) on conflict do nothing; end if;
  if p_edition is not null then insert into public.nrcs_edition_assets(edition_id,asset_id) values(p_edition,result) on conflict do nothing; end if;
  return result;
end; $function$
;

CREATE OR REPLACE FUNCTION public.nrcs_migration_report(p_run uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare district text; result jsonb;
begin
  select district_key into district from public.nrcs_migration_runs where id=p_run;
  if district is null or not public.nrcs_permission_gate('migrations.manage',public.nrcs_has_role('admin')) or not public.nrcs_can_access_district(district) then raise exception 'Migration admin access required'; end if;
  select jsonb_build_object('total',count(*),'issues',count(*) filter(where jsonb_array_length(errors)>0),
    'warnings',count(*) filter(where jsonb_array_length(warnings)>0),
    'statuses',(select coalesce(jsonb_object_agg(status,n),'{}') from (select status,count(*) n from public.nrcs_migration_items where run_id=p_run group by status) counts),
    'kinds',(select coalesce(jsonb_object_agg(kind,n),'{}') from (select kind,count(*) n from public.nrcs_migration_items where run_id=p_run and status<>'removed' group by kind) counts)
  ) into result from public.nrcs_migration_items where run_id=p_run;
  return result;
end $function$
;

CREATE OR REPLACE FUNCTION public.nrcs_migration_assess_legacy(p_kind text, p_target uuid, p_baseline text, p_normalized jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare state jsonb; issues jsonb:='[]'; definition jsonb;
begin
  if not public.nrcs_permission_gate('migrations.manage',public.nrcs_has_role('admin')) or not public.nrcs_can_access_district(p_normalized->>'district_key') then raise exception 'Migration admin access required'; end if;
  state:=public.nrcs_migration_target_state(p_kind,p_target);
  if state is not null and (p_baseline is null or md5(state::text)<>p_baseline) then issues:=issues||jsonb_build_array('Existing NRCS target has local edits or no migration baseline.'); end if;
  if p_kind='stories' then
    if exists(select 1 from public.nrcs_web_outputs where cms_story_id=(p_normalized->>'id')::uuid and story_id<>p_target) then issues:=issues||jsonb_build_array('CMS Story already linked to another NRCS Story.'); end if;
    if exists(select 1 from public.nrcs_web_outputs where district_key=p_normalized->>'district_key' and slug=p_normalized->>'slug' and story_id<>p_target) then issues:=issues||jsonb_build_array('Public slug conflicts with another NRCS Story.'); end if;
    for definition in select value from jsonb_array_elements(coalesce(p_normalized->'tag_definitions','[]')) loop
      if exists(select 1 from public.nrcs_tags where slug=definition->>'slug' and lower(name)<>lower(definition->>'name'))
        or exists(select 1 from public.nrcs_tag_aliases a join public.nrcs_tags t on t.id=a.tag_id where lower(a.alias)=lower(definition->>'slug') and t.slug<>definition->>'slug') then
        issues:=issues||jsonb_build_array('Tag collision requires explicit mapping: '||(definition->>'slug'));
      end if;
    end loop;
  elsif p_kind='events' then
    if nullif(p_normalized->>'classification_target_id','') is not null and not exists(select 1 from public.nrcs_event_classification_terms where id=(p_normalized->>'classification_target_id')::uuid and district_key=p_normalized->>'district_key' and (not coalesce((p_normalized->>'is_school_sports')::boolean,false) or kind='sport')) then issues:=issues||jsonb_build_array('Manual classification does not belong to this district/kind.'); end if;
    if exists(select 1 from public.nrcs_events where cms_event_id=(p_normalized->>'id')::uuid and id<>p_target) then issues:=issues||jsonb_build_array('CMS Event already linked to another NRCS Event.'); end if;
  elsif p_kind='terms' then
    if exists(select 1 from public.nrcs_event_classification_terms where district_key=p_normalized->>'district_key' and kind::text=p_normalized->>'kind' and name=p_normalized->>'name' and enabled is distinct from (p_normalized->>'enabled')::boolean and (id<>p_target or p_baseline is null)) then issues:=issues||jsonb_build_array('Classification enabled state conflicts with NRCS.'); end if;
    if p_baseline is not null and exists(select 1 from public.nrcs_event_classification_terms where district_key=p_normalized->>'district_key' and kind::text=p_normalized->>'kind' and name=p_normalized->>'name' and id<>p_target) then issues:=issues||jsonb_build_array('Classification rename collides with another NRCS term.'); end if;
  elsif p_kind='tags' then
    if exists(select 1 from public.nrcs_tags where slug=p_normalized->>'slug' and lower(name)<>lower(p_normalized->>'name') and (id<>p_target or p_baseline is null))
      or exists(select 1 from public.nrcs_tag_aliases a join public.nrcs_tags t on t.id=a.tag_id where lower(a.alias)=lower(p_normalized->>'slug') and t.slug<>p_normalized->>'slug') then issues:=issues||jsonb_build_array('Canonical Tag/alias collision requires explicit mapping.'); end if;
  elsif p_kind='slots' and p_baseline is null and exists(select 1 from public.nrcs_homepage_lineups where district_key=p_normalized->>'district_key') then
    issues:=issues||jsonb_build_array('Existing NRCS Homepage lineup requires explicit reconciliation.');
  end if;
  return issues;
end $function$
;

CREATE OR REPLACE FUNCTION public.nrcs_migration_tag_snapshot(p_source_slug text, p_tag uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare selected public.nrcs_tags; state jsonb;
begin
  if not public.nrcs_permission_gate('migrations.manage',public.nrcs_has_role('admin')) then raise exception 'Migration admin access required' using errcode='42501'; end if;
  if p_source_slug !~ '^[a-z0-9][a-z0-9-]*$' then raise exception 'Invalid legacy tag slug'; end if;
  select * into selected from public.nrcs_tags where id=p_tag;
  if selected.id is null then raise exception 'Canonical tag no longer exists'; end if;
  if exists(select 1 from public.nrcs_tags where slug=p_source_slug and id<>p_tag)
    or exists(select 1 from public.nrcs_tag_aliases where lower(alias)=lower(p_source_slug) and tag_id<>p_tag) then
    raise exception 'Legacy slug % already belongs to another canonical tag. Select that tag or resolve the conflicting slug/alias in Taxonomy first.',p_source_slug;
  end if;
  state:=public.nrcs_migration_target_state('tags',p_tag);
  return jsonb_build_object('id',selected.id,'name',selected.name,'slug',selected.slug,'target_hash',md5(state::text));
end $function$
;

CREATE OR REPLACE FUNCTION public.nrcs_migration_apply_tag_core(p_item uuid, p_token uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET lock_timeout TO '5s'
AS $function$
declare item public.nrcs_migration_items; run public.nrcs_migration_runs;
  selected jsonb; snapshot jsonb; previous public.nrcs_migration_identities; result text; entry record;
begin
  select * into item from public.nrcs_migration_items where id=p_item for update;
  select * into run from public.nrcs_migration_runs where id=item.run_id for update;
  if run.id is null or not public.nrcs_permission_gate('migrations.manage',public.nrcs_has_role('admin')) or not public.nrcs_can_access_district(run.district_key)
    or run.phase<>'import' or p_token is null or run.lease_until is null or run.lease_until<now() or run.lease_token is distinct from p_token then
    raise exception 'Active authorized migration lease required' using errcode='42501';
  end if;
  if item.status<>'pending' then return item.status; end if;
  if item.kind='stories' then
    for entry in select key,value from jsonb_each(coalesce(item.normalized->'mapping'->'tags','{}')) loop
      perform 1 from public.nrcs_tags where id=(entry.value->>'id')::uuid for key share;
      snapshot:=public.nrcs_migration_tag_snapshot(entry.key,(entry.value->>'id')::uuid);
      if snapshot<>entry.value or not exists(select 1 from public.nrcs_migration_identities where source_system='cms' and district_key=run.district_key and kind='tags' and source_id=entry.key and target_id=(entry.value->>'id')::uuid) then
        update public.nrcs_migration_items set status='blocked',detail='Mapped canonical tag changed or was not imported; review tag mapping first' where id=p_item; return 'blocked';
      end if;
    end loop;
  end if;
  selected:=item.normalized->'mapping'->'tags'->item.source_id;
  if item.kind<>'tags' or selected is null then return public.nrcs_migration_apply_core(p_item,p_token); end if;
  if jsonb_array_length(item.errors)>0 then update public.nrcs_migration_items set status='blocked',detail='Resolve dry-run exceptions' where id=p_item; return 'blocked'; end if;
  if item.normalized->>'district_key' is distinct from run.district_key then raise exception 'Source district mismatch'; end if;
  -- Lock the chosen canonical object so it cannot change between validation and reuse.
  perform pg_advisory_xact_lock(hashtextextended('legacy-tag-slug:'||item.source_id,0));
  perform 1 from public.nrcs_tags where id=(selected->>'id')::uuid for update;
  snapshot:=public.nrcs_migration_tag_snapshot(item.source_id,(selected->>'id')::uuid);
  if snapshot<>selected then
    update public.nrcs_migration_items set status='conflict',detail='Chosen canonical tag changed; review its mapping again' where id=p_item; return 'conflict';
  end if;
  if snapshot->>'slug'<>item.source_id then
    insert into public.nrcs_tag_aliases(tag_id,alias) values((snapshot->>'id')::uuid,item.source_id) on conflict(tag_id,alias) do nothing;
  end if;
  select * into previous from public.nrcs_migration_identities where source_system='cms' and district_key=run.district_key and kind='tags' and source_id=item.source_id for update;
  result:=case when previous.target_id=(snapshot->>'id')::uuid and previous.source_hash=item.source_hash and previous.mapping=item.normalized->'mapping' then 'unchanged' else 'imported' end;
  insert into public.nrcs_migration_identities(district_key,kind,source_id,target_id,source_hash,target_hash,provenance,mapping)
  values(run.district_key,'tags',item.source_id,(snapshot->>'id')::uuid,item.source_hash,snapshot->>'target_hash',item.raw,item.normalized->'mapping')
  on conflict(source_system,district_key,kind,source_id) do update set target_id=excluded.target_id,source_hash=excluded.source_hash,target_hash=excluded.target_hash,provenance=excluded.provenance,mapping=excluded.mapping,imported_at=now();
  update public.nrcs_migration_items set status=result,detail='Explicitly reused existing canonical tag; its name and slug were preserved' where id=p_item;
  return result;
exception when insufficient_privilege then raise;
when others then
  update public.nrcs_migration_items set status='failed',detail=sqlerrm where id=p_item;
  return 'failed';
end $function$
;

CREATE OR REPLACE FUNCTION public.nrcs_migration_assess(p_kind text, p_target uuid, p_baseline text, p_normalized jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if p_kind<>'terms' then return public.nrcs_migration_assess_legacy(p_kind,p_target,p_baseline,p_normalized); end if;
  if not public.nrcs_permission_gate('migrations.manage',public.nrcs_has_role('admin')) or not public.nrcs_can_access_district(p_normalized->>'district_key') then raise exception 'Migration admin access required'; end if;
  if exists(select 1 from public.nrcs_event_classification_terms where id=p_target and (district_key is distinct from p_normalized->>'district_key' or kind::text is distinct from p_normalized->>'kind' or name is distinct from p_normalized->>'name')) then
    return jsonb_build_array('Classification identity/name differs from canonical NRCS; explicit reconciliation required.');
  end if;
  return '[]'::jsonb;
end $function$
;

CREATE OR REPLACE FUNCTION public.nrcs_migration_apply(p_item uuid, p_token uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET lock_timeout TO '5s'
AS $function$
declare item public.nrcs_migration_items; run public.nrcs_migration_runs;
  previous public.nrcs_migration_identities; canonical public.nrcs_event_classification_terms;
  n jsonb; target uuid; state jsonb; result text;
begin
  select * into item from public.nrcs_migration_items where id=p_item for update;
  select * into run from public.nrcs_migration_runs where id=item.run_id for update;
  if run.id is null or not public.nrcs_permission_gate('migrations.manage',public.nrcs_has_role('admin')) or not public.nrcs_can_access_district(run.district_key)
    or run.phase<>'import' or p_token is null or run.lease_until is null or run.lease_until<now() or run.lease_token is distinct from p_token then
    raise exception 'Active authorized migration lease required' using errcode='42501';
  end if;
  if item.kind<>'terms' then return public.nrcs_migration_apply_tag_core(p_item,p_token); end if;
  if item.status<>'pending' then return item.status; end if;
  if jsonb_array_length(item.errors)>0 then update public.nrcs_migration_items set status='blocked',detail='Resolve exceptions and run a fresh dry run' where id=p_item; return 'blocked'; end if;
  n:=item.normalized;
  if n->>'district_key' is distinct from run.district_key then raise exception 'Source district mismatch'; end if;
  perform pg_advisory_xact_lock(hashtextextended('legacy-classification:'||run.district_key||':'||(n->>'kind')||':'||(n->>'name'),0));
  select * into previous from public.nrcs_migration_identities where source_system='cms' and district_key=run.district_key and kind='terms' and source_id=item.source_id for update;
  if previous.target_id is not null then
    select * into canonical from public.nrcs_event_classification_terms where id=previous.target_id for update;
    if canonical.id is null or canonical.district_key is distinct from run.district_key or canonical.kind::text is distinct from n->>'kind' or canonical.name is distinct from n->>'name' then
      update public.nrcs_migration_items set status='conflict',detail='Canonical classification identity/name changed; explicit reconciliation required' where id=p_item; return 'conflict';
    end if;
  else
    select * into canonical from public.nrcs_event_classification_terms where district_key=run.district_key and kind::text=n->>'kind' and name=n->>'name' for update;
  end if;
  if canonical.id is null then
    target:=(n->>'target_id')::uuid;
    insert into public.nrcs_event_classification_terms(id,district_key,kind,name,enabled)
    values(target,run.district_key,(n->>'kind')::public.nrcs_event_classification_kind,n->>'name',(n->>'enabled')::boolean);
  else
    target:=canonical.id;
    -- Existing NRCS configuration always wins, including changes since Dry Run.
  end if;
  state:=public.nrcs_migration_target_state('terms',target);
  result:=case when previous.target_id=target and previous.source_hash=item.source_hash and previous.mapping=coalesce(n->'mapping','{}') then 'unchanged' else 'imported' end;
  insert into public.nrcs_migration_identities(district_key,kind,source_id,target_id,source_hash,target_hash,provenance,mapping)
  values(run.district_key,'terms',item.source_id,target,item.source_hash,md5(state::text),item.raw,coalesce(n->'mapping','{}'))
  on conflict(source_system,district_key,kind,source_id) do update set target_id=excluded.target_id,source_hash=excluded.source_hash,target_hash=excluded.target_hash,provenance=excluded.provenance,mapping=excluded.mapping,imported_at=now();
  update public.nrcs_migration_items set status=result,detail='Classification linked; canonical NRCS enabled/disabled setting preserved' where id=p_item;
  return result;
exception when insufficient_privilege then raise;
when others then update public.nrcs_migration_items set status='failed',detail=sqlerrm where id=p_item; return 'failed';
end $function$
;

CREATE OR REPLACE FUNCTION public.nrcs_delete_undelivered_alert(p_id uuid, p_revision integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare target public.nrcs_priority_alerts;
begin
  select * into target from public.nrcs_priority_alerts where id=p_id for update;
  if target.id is null then return false; end if;
  if not public.nrcs_permission_gate('legacy_alerts.delete',public.nrcs_has_role('editor')) or not public.nrcs_can_access_district(target.district_key) then raise exception 'Editors/admins only'; end if;
  if target.revision<>p_revision then raise exception 'Alert changed. Reload before deleting'; end if;
  if target.active then raise exception 'Disable or archive the Alert before deleting'; end if;
  if exists(select 1 from public.nrcs_publication_deliveries d where d.kind='alert' and d.source_id=target.id::text) then raise exception 'Delivered Alerts must remain auditable'; end if;
  delete from public.nrcs_priority_alerts where id=target.id;
  return true;
end $function$
;

CREATE OR REPLACE FUNCTION public.nrcs_protect_alert_archive()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.archived_at is distinct from old.archived_at and not public.nrcs_permission_gate('legacy_alerts.edit',public.nrcs_has_role('editor')) then
    raise exception 'Only editors or admins can archive or restore an Alert';
  end if;
  return new;
end; $function$
;

CREATE OR REPLACE FUNCTION public.nrcs_validate_output()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare kind text; asset uuid;
begin
  kind := case when TG_TABLE_NAME='nrcs_web_outputs' then 'web' else 'social' end;
  if not exists(select 1 from public.nrcs_stories s where s.id=new.story_id and s.district_key=new.district_key) then raise exception 'Story district mismatch'; end if;
  if TG_OP='UPDATE' and (new.story_id<>old.story_id or new.district_key<>old.district_key) then raise exception 'Output identity cannot change'; end if;
  if new.copy_version_id is not null and not exists(select 1 from public.nrcs_copy_versions v join public.nrcs_copy_streams s on s.id=v.stream_id where v.id=new.copy_version_id and s.story_id=new.story_id and s.stream_type::text=kind) then raise exception 'Select an exact % Copy version from this Story',kind; end if;
  if new.status::text<>'draft' then
    if not public.nrcs_permission_gate('outputs.edit',public.nrcs_has_role('producer')) then raise exception 'Only producers, editors, or admins can schedule or publish'; end if;
    if new.copy_version_id is null then raise exception 'Copy version is required'; end if;
  end if;
  if new.status::text='unpublished' and not public.nrcs_permission_gate('outputs.edit',public.nrcs_has_role('editor')) then raise exception 'Only editors or admins can unpublish'; end if;
  if new.status::text='scheduled' and new.scheduled_at is null then raise exception 'Scheduled time is required'; end if;
  if new.status::text='published' and new.published_at is null then raise exception 'Publication time is required'; end if;
  if kind='web' then
    if new.status::text in ('scheduled','published') and nullif(trim(new.slug),'') is null then raise exception 'Slug is required'; end if;
    if new.slug is not null and new.slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then raise exception 'Invalid slug'; end if;
    if new.hero_asset_id is not null and not exists(select 1 from public.nrcs_story_assets l join public.nrcs_assets a on a.id=l.asset_id where l.story_id=new.story_id and a.id=new.hero_asset_id and a.asset_type::text in ('image','graphic') and a.cloudinary_url is not null) then raise exception 'Hero must be a Story image/graphic'; end if;
    if exists(select 1 from public.nrcs_web_output_media m where m.output_id=new.id and m.asset_id=new.hero_asset_id and m.position<>0) then raise exception 'Included Hero must be first in article media'; end if;
  else
    if cardinality(new.asset_ids)<>(select count(distinct x) from unnest(new.asset_ids) x) then raise exception 'Duplicate social media'; end if;
    if new.published_url is not null and new.published_url !~ '^https?://' then raise exception 'Invalid published URL'; end if;
    foreach asset in array new.asset_ids loop
      if not exists(select 1 from public.nrcs_story_assets l join public.nrcs_assets a on a.id=l.asset_id where l.story_id=new.story_id and a.id=asset and (a.asset_type::text in ('image','graphic') and a.cloudinary_url is not null or a.asset_type::text='video' and a.mux_status='ready' and a.mux_playback_id is not null)) then raise exception 'Select ready Story media'; end if;
    end loop;
  end if;
  new.revision := case when TG_OP='UPDATE' then old.revision+1 else 1 end;
  new.updated_at:=now(); return new;
end; $function$
;

CREATE OR REPLACE FUNCTION public.nrcs_validate_daily()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if not public.nrcs_permission_gate('dailies.edit',public.nrcs_has_role('producer')) or not public.nrcs_can_access_district(new.district_key) then raise exception 'Producers, editors, or admins only'; end if;
  if new.status='archived' and not public.nrcs_permission_gate('dailies.edit',public.nrcs_has_role('editor')) then raise exception 'Only editors or admins can archive a Daily'; end if;
  if TG_OP='UPDATE' and new.district_key<>old.district_key then raise exception 'Daily district cannot change'; end if;
  if not exists(select 1 from public.nrcs_editions e where e.id=new.edition_id and e.district_key=new.district_key) then raise exception 'Daily Edition district mismatch'; end if;
  if not exists(select 1 from public.nrcs_edition_assets l join public.nrcs_assets a on a.id=l.asset_id where l.edition_id=new.edition_id and a.id=new.hero_asset_id and a.asset_type::text in ('image','graphic') and a.cloudinary_url is not null) then raise exception 'Daily requires a Cloudinary Hero graphic attached to its Edition'; end if;
  if not exists(select 1 from public.nrcs_edition_assets l join public.nrcs_assets a on a.id=l.asset_id where l.edition_id=new.edition_id and a.id=new.video_asset_id and a.asset_type::text='video' and a.mux_status='ready' and a.mux_playback_id is not null) then raise exception 'Daily requires a ready Mux video attached to its Edition'; end if;
  new.asset_id:=new.hero_asset_id;
  new.revision:=case when TG_OP='UPDATE' then old.revision+1 else 1 end;
  new.updated_at:=now(); return new;
end; $function$
;

CREATE OR REPLACE FUNCTION public.nrcs_assignment_owners(p_district text)
 RETURNS TABLE(id uuid, name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.id, coalesce(nullif(p.display_name,''),p.email)
  from public.nrcs_staff_profiles p
  where p.active and public.nrcs_permission_gate('assignments.assign',public.nrcs_has_role('producer'))
    and public.nrcs_can_access_district(p_district)
    and exists (select 1 from public.nrcs_districts d where d.enabled and d.district_key = p_district)
    and (p.role = 'admin' or exists (
      select 1 from public.nrcs_staff_districts sd
      where sd.staff_id = p.id and sd.district_key = p_district
    ))
  order by 2, 1;
$function$
;

CREATE OR REPLACE FUNCTION public.nrcs_radar_action(p_id uuid, p_archive boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  item public.nrcs_radar%rowtype;
  assignment_id uuid;
begin
  select * into item from public.nrcs_radar
    where id = p_id and public.nrcs_can_access_district(district_key)
    for update;
  if not found then raise exception 'Radar entry is unavailable'; end if;
  if p_archive then
    if not public.nrcs_permission_gate('radar.edit',public.nrcs_has_role('producer')) then raise exception 'Producer access required'; end if;
    update public.nrcs_radar set archived_at = now() where id = item.id and archived_at is null;
    return item.id;
  end if;
  if item.archived_at is not null then raise exception 'Radar entry is archived'; end if;
  insert into public.nrcs_assignments (district_key, title, details, radar_id)
    values (item.district_key, item.title, item.details, item.id)
    returning id into assignment_id;
  return assignment_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.nrcs_decide_assignment(p_id uuid, p_decision text, p_owner uuid, p_note text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  item public.nrcs_assignments%rowtype;
  story uuid;
  stream uuid;
  version uuid;
  kind public.nrcs_copy_stream_type;
begin
  if not public.nrcs_permission_gate('assignments.assign',public.nrcs_has_role('producer')) then raise exception 'Producer access required'; end if;
  if p_decision is null or p_decision not in ('skip','hold','need_more_info','assigned') then
    raise exception 'Invalid decision';
  end if;
  select * into item from public.nrcs_assignments
    where id = p_id and public.nrcs_can_access_district(district_key)
    for update;
  if not found then raise exception 'Assignment is unavailable'; end if;
  if item.story_id is not null then
    if p_decision = 'assigned' and p_owner = item.owner_id then return item.story_id; end if;
    raise exception 'This assignment already has a story';
  end if;
  if p_decision = 'assigned' then
    if not exists (select 1 from public.nrcs_assignment_owners(item.district_key) where id = p_owner) then
      raise exception 'Choose an active owner with access to this district';
    end if;
    -- Story visibility and editing use created_by for contributors.
    insert into public.nrcs_stories (district_key,title,lifecycle_state,created_by,updated_by)
      values (item.district_key,item.title,'reporting',p_owner,auth.uid()) returning id into story;
    insert into public.nrcs_story_facts (story_id,body_html,created_by,updated_by)
      values (story,replace(replace(replace(replace(item.details,'&','&amp;'),'<','&lt;'),'>','&gt;'),chr(10),'<br>'),auth.uid(),auth.uid());
    foreach kind in array enum_range(null::public.nrcs_copy_stream_type) loop
      insert into public.nrcs_copy_streams (story_id,stream_type) values (story,kind) returning id into stream;
      insert into public.nrcs_copy_versions (stream_id,version_number,headline,created_by)
        values (stream,1,case when kind = 'web' then item.title end,auth.uid()) returning id into version;
      update public.nrcs_copy_streams set current_version_id = version where id = stream;
    end loop;
  end if;
  update public.nrcs_assignments set decision = p_decision, story_id = story,
    owner_id = case when story is not null then p_owner end,
    decided_by = auth.uid(), decided_at = now(), decision_note = coalesce(p_note,'')
    where id = item.id;
  return story;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.nrcs_review_calendar_candidate_pre_taxonomy(p_id uuid, p_action text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare c nrcs_calendar_candidates; s nrcs_calendar_sources; result uuid; f jsonb;
begin
  select * into c from nrcs_calendar_candidates where id=p_id for update;
  if c.id is null or not public.nrcs_permission_gate('taxonomy.edit',nrcs_has_role('editor')) or not nrcs_can_access_district(c.district_key)
    then raise exception 'Candidate unavailable or permission denied'; end if;
  if p_action is null or p_action not in ('approve','reject') then raise exception 'Invalid review action'; end if;
  if c.status='approved' and p_action='approve' then return c.event_id; end if;
  if c.status='rejected' and p_action='reject' then return null; end if;
  if c.status not in ('pending','needs_attention') then raise exception 'Candidate already reviewed'; end if;
  if p_action='reject' then
    update nrcs_calendar_candidates set status='rejected',reviewed_at=now(),reviewed_by=auth.uid(),expires_at=now()+interval '90 days' where id=c.id;
    return null;
  end if;
  select * into s from nrcs_calendar_sources where id=c.source_id for update;
  select event_id into result from nrcs_calendar_event_sources where source_id=c.source_id and external_event_id=c.external_event_id;
  if result is not null then
    -- No automatic change to the canonical record, especially published/archived Events.
    update nrcs_calendar_candidates set status='needs_attention',candidate_type='update',event_id=result where id=c.id;
    return null;
  end if;
  if s.default_event_type_id is not null and not exists(select 1 from nrcs_event_classification_terms
    where id=s.default_event_type_id and district_key=s.district_key and enabled) then
    raise exception 'Source classification is disabled or belongs to another district. Edit the source before approval.';
  end if;
  f:=c.fields;
  insert into nrcs_events(district_key,title,body_html,location_name,address,city,state,zip,start_at,end_at,status,classification_term_id,created_by)
  values(c.district_key,nullif(f->>'title',''),f->>'body_html',nullif(f->>'location_name',''),nullif(f->>'address',''),
    nullif(f->>'city',''),nullif(f->>'state',''),nullif(f->>'zip',''),nullif(f->>'start_at','')::timestamp,
    nullif(f->>'end_at','')::timestamp,'draft',s.default_event_type_id,auth.uid()) returning id into result;
  insert into nrcs_calendar_event_sources(source_id,external_event_id,event_id) values(c.source_id,c.external_event_id,result);
  update nrcs_calendar_candidates set status='approved',event_id=result,reviewed_at=now(),reviewed_by=auth.uid() where id=c.id;
  return result;
end $function$
;

CREATE OR REPLACE FUNCTION public.taxonomy_review_snapshot(p_kind text, p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare d jsonb;
begin
 if auth.uid() is not null and (p_kind='story' and not public.nrcs_can_read_story(p_id) or p_kind='event' and not exists(select 1 from public.nrcs_events e where e.id=p_id and public.nrcs_can_read_context('event',e.id,e.district_key))) then raise exception 'Parent record read permission required';end if;
 d:=taxonomy_review_document(p_kind,p_id);
 if current_setting('role',true)<>'service_role' and not(public.nrcs_permission_gate('taxonomy.read',nrcs_has_role('admin')) and nrcs_can_access_district(d->'record'->>'district_key')) then raise exception 'Taxonomy administrator access required';end if;
 return d||jsonb_build_object('version',md5(d::text),'metadata_revision',coalesce((select revision from taxonomy_record_versions where kind=p_kind and record_id=p_id),0));
end $function$
;

CREATE OR REPLACE FUNCTION public.taxonomy_review_save(p_request uuid, p_kind text, p_id uuid, p_expected text, p_metadata jsonb, p_review text DEFAULT 'unreviewed'::text, p_batch text DEFAULT NULL::text, p_rules jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare d jsonb;before_r jsonb;after_d jsonb;m jsonb;a taxonomy_metadata_audit;rev bigint;fingerprint text;district text;
begin
 if auth.uid() is not null and public.nrcs_permission_scope('taxonomy.edit')=0 then raise exception 'Taxonomy editing permission required';end if;
 if p_review not in ('unreviewed','reviewed','skipped') then raise exception 'Invalid review state';end if;
 if p_kind='event' then perform 1 from nrcs_events where id=p_id for update;
 elsif p_kind='story' then perform 1 from nrcs_stories where id=p_id for update;perform 1 from nrcs_web_outputs where story_id=p_id for update;
 else raise exception 'Invalid kind';end if;
 d:=taxonomy_review_snapshot(p_kind,p_id);district:=d->'record'->>'district_key';
 fingerprint:=md5(jsonb_build_array(p_kind,p_id,p_expected,p_metadata,p_review,p_batch,p_rules)::text);
 select * into a from taxonomy_metadata_audit where request_id=p_request;
 if found then if a.input_hash<>fingerprint then raise exception 'Request ID reused with different input';end if;return to_jsonb(a);end if;
 if d->>'version' is distinct from p_expected then raise exception 'Record changed since preview; reload before saving';end if;
 before_r:=d->'record';m:=taxonomy_normalize(p_metadata,p_kind,district,before_r->'content_taxonomy');
 insert into taxonomy_metadata_audit(request_id,kind,record_id,district_key,transaction_id,input_hash,before_row,before_metadata,after_metadata,source_version,actor,batch,rules)
 values(p_request,p_kind,p_id,district,txid_current()::text,fingerprint,before_r,nullif(before_r->'content_taxonomy','null'::jsonb),m,p_expected,auth.uid(),p_batch,p_rules);
 if p_kind='event' then update nrcs_events set content_taxonomy=m where id=p_id;
 else update nrcs_stories set content_taxonomy=m where id=p_id;end if;
 after_d:=taxonomy_review_document(p_kind,p_id);
 if (before_r-'content_taxonomy'-'real_world_status'-'updated_at') is distinct from ((after_d->'record')-'content_taxonomy'-'real_world_status'-'updated_at') then raise exception 'Metadata-only invariant violated';end if;
 select coalesce(revision,0) into rev from taxonomy_record_versions where kind=p_kind and record_id=p_id;rev:=coalesce(rev,0);
 update taxonomy_metadata_audit set after_row=after_d->'record',result_version=md5(after_d::text),revision=rev where request_id=p_request returning * into a;
 insert into taxonomy_review_state(kind,record_id,district_key,state,reviewed_by,reviewed_at,reviewed_revision)
 values(p_kind,p_id,district,p_review,auth.uid(),case when p_review='reviewed' then now() end,case when p_review='reviewed' then rev end)
 on conflict(kind,record_id) do update set state=excluded.state,reviewed_by=excluded.reviewed_by,reviewed_at=excluded.reviewed_at,reviewed_revision=excluded.reviewed_revision,updated_at=now();
 insert into taxonomy_metadata_outbox(request_id,kind,record_id,district_key,revision,public_metadata)
 values(p_request,p_kind,p_id,district,rev,case when m is null then null else jsonb_set(m,'{details}',coalesce(m->'details','{}')-'contact_information') end);
 return to_jsonb(a);
end $function$
;

CREATE OR REPLACE FUNCTION public.taxonomy_review_receipt(p_request uuid, p_status text, p_receipt jsonb, p_error text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare o taxonomy_metadata_outbox;
begin
 if auth.uid() is not null and public.nrcs_permission_scope('taxonomy.edit')=0 then raise exception 'Taxonomy editing permission required';end if;
 select * into o from taxonomy_metadata_outbox where request_id=p_request for update;
 if not found then raise exception 'Unknown metadata delivery';end if;
 if current_setting('role',true)<>'service_role' and not(public.nrcs_permission_gate('taxonomy.edit',nrcs_has_role('admin')) and nrcs_can_access_district(o.district_key)) then raise exception 'Administrator required';end if;
 if p_status not in ('confirmed','failed','not_applicable') then raise exception 'Invalid delivery state';end if;
 if p_status in ('confirmed','not_applicable') and (p_receipt->>'request_id' is distinct from p_request::text or (p_receipt->>'revision')::bigint is distinct from o.revision) then raise exception 'Mismatched synchronization receipt';end if;
 update taxonomy_metadata_outbox set status=p_status,receipt=p_receipt,last_error=p_error,updated_at=now() where request_id=p_request;
end $function$
;

CREATE OR REPLACE FUNCTION public.taxonomy_review_mark(p_kind text, p_id uuid, p_expected text, p_state text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare d jsonb;previous text;district text;
begin
 if auth.uid() is not null and public.nrcs_permission_scope('taxonomy.edit')=0 then raise exception 'Taxonomy editing permission required';end if;
 if p_state not in ('reviewed','skipped','unreviewed') then raise exception 'Invalid review state';end if;
 if p_kind='event' then perform 1 from nrcs_events where id=p_id for update;
 elsif p_kind='story' then perform 1 from nrcs_stories where id=p_id for update;perform 1 from nrcs_web_outputs where story_id=p_id for update;
 else raise exception 'Invalid record kind';end if;
 d:=taxonomy_review_snapshot(p_kind,p_id);district:=d->'record'->>'district_key';
 if d->>'version' is distinct from p_expected then raise exception 'Record changed; reload before marking review';end if;
 select state into previous from taxonomy_review_state where kind=p_kind and record_id=p_id for update;
 insert into taxonomy_review_state(kind,record_id,district_key,state,reviewed_by,reviewed_at,reviewed_revision)
 values(p_kind,p_id,district,p_state,auth.uid(),case when p_state='reviewed' then now() end,case when p_state='reviewed' then (d->>'metadata_revision')::bigint end)
 on conflict(kind,record_id) do update set state=excluded.state,reviewed_by=excluded.reviewed_by,reviewed_at=excluded.reviewed_at,reviewed_revision=excluded.reviewed_revision,updated_at=now();
 insert into taxonomy_review_log(kind,record_id,district_key,actor,previous_state,next_state,source_version) values(p_kind,p_id,district,auth.uid(),previous,p_state,p_expected);
end $function$
;

create or replace function public.nrcs_can_read_story(requested_story_id uuid) returns boolean language sql stable security definer set search_path='' as $wrap$
 select case when nrcs_permissions_private.explicit(auth.uid(),'stories.read') then exists(select 1 from public.nrcs_stories s where s.id=requested_story_id and public.nrcs_has_permission('stories.read',s.created_by,s.district_key)) else (select exists (
    select 1 from public.nrcs_stories s
    where s.id = requested_story_id
      and public.nrcs_can_access_district(s.district_key)
      and (public.nrcs_has_role('producer') or s.created_by = auth.uid() or s.lifecycle_state = 'active')
  )) end
$wrap$;

create or replace function public.nrcs_can_write_story(requested_story_id uuid) returns boolean language sql stable security definer set search_path='' as $wrap$
 select case when nrcs_permissions_private.explicit(auth.uid(),'stories.edit') then exists(select 1 from public.nrcs_stories s where s.id=requested_story_id and public.nrcs_has_permission('stories.edit',s.created_by,s.district_key)) else (select exists (
    select 1 from public.nrcs_stories s
    where s.id = requested_story_id
      and public.nrcs_can_access_district(s.district_key)
      and (public.nrcs_has_role('producer') or s.created_by = auth.uid())
  )) end
$wrap$;

create or replace function public.nrcs_can_read_context(requested_context_type text,requested_context_id uuid,requested_district_key text) returns boolean language sql stable security definer set search_path='' as $wrap$
select case when requested_context_type='event' and nrcs_permissions_private.explicit(auth.uid(),'events.read') then exists(select 1 from public.nrcs_events e where id=requested_context_id and public.nrcs_has_permission('events.read',e.created_by,e.district_key)) else (select
    case
      when requested_context_type is null or requested_context_id is null then
        public.nrcs_can_access_district(requested_district_key)
      when requested_context_type = 'story' then
        public.nrcs_can_read_story(requested_context_id)
      when requested_context_type = 'event' then
        exists (
          select 1
          from public.nrcs_events e
          where e.id = requested_context_id
            and public.nrcs_can_access_district(e.district_key)
            and (
              public.nrcs_has_role('editor')
              or e.created_by = auth.uid()
              or e.status = 'published'
            )
        )
      else
        public.nrcs_can_access_district(requested_district_key)
    end) end
$wrap$;

create or replace function public.nrcs_can_write_context(requested_context_type text,requested_context_id uuid,requested_district_key text) returns boolean language sql stable security definer set search_path='' as $wrap$
select case when requested_context_type='event' and nrcs_permissions_private.explicit(auth.uid(),'events.edit') then exists(select 1 from public.nrcs_events e where id=requested_context_id and public.nrcs_has_permission('events.edit',e.created_by,e.district_key)) else (select
    case
      when requested_context_type is null or requested_context_id is null then
        public.nrcs_can_access_district(requested_district_key)
      when requested_context_type = 'story' then
        public.nrcs_can_write_story(requested_context_id)
      when requested_context_type = 'event' then
        exists (
          select 1
          from public.nrcs_events e
          where e.id = requested_context_id
            and public.nrcs_can_access_district(e.district_key)
            and (public.nrcs_has_role('editor') or e.created_by = auth.uid())
        )
      else
        public.nrcs_can_access_district(requested_district_key)
    end) end
$wrap$;

create or replace function official_alerts_private.staff_permission(p text) returns boolean language sql stable security definer set search_path='' as $$
 select official_alerts_private.human() and public.nrcs_permission_scope('alerts.read')>0 and public.nrcs_permission_scope('alerts.'||p)>0$$;
create or replace function public.nrcs_current_role() returns public.nrcs_staff_role language sql stable security definer set search_path='' as $$
 select case when i.kind is distinct from 'human' then 'contributor'::public.nrcs_staff_role else p.role end
 from public.nrcs_staff_profiles p left join public.nrcs_actor_identities i on i.user_id=p.id join auth.users u on u.id=p.id
 join auth.sessions s on s.user_id=p.id and s.id=nullif(auth.jwt()->>'session_id','')::uuid
 where p.id=auth.uid() and p.active and coalesce(i.enabled,true) and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and s.created_at>coalesce(i.revoked_before,'-infinity'::timestamptz) and (s.not_after is null or s.not_after>now()) limit 1$$;
create or replace function official_alerts_private.actor() returns uuid language sql stable security definer set search_path='' as $$
 select i.user_id from public.nrcs_actor_identities i join auth.users u on u.id=i.user_id join auth.sessions s on s.user_id=i.user_id
 where i.user_id=auth.uid() and i.enabled and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and s.id=nullif(auth.jwt()->>'session_id','')::uuid and s.created_at>i.revoked_before and (s.not_after is null or s.not_after>now()) limit 1$$;
create or replace function public.nrcs_can_access_district(requested_district_key text) returns boolean language sql stable security definer set search_path='' as $$
 select public.nrcs_current_role() is not null and exists(select 1 from public.nrcs_districts d where d.district_key=lower(trim(requested_district_key)) and d.enabled and (
 nrcs_permissions_private.scope(auth.uid(),'districts.all')=2 or exists(select 1 from public.nrcs_staff_districts where staff_id=auth.uid() and district_key=d.district_key)))$$;

create or replace function public.nrcs_current_district_keys() returns setof text language sql stable security definer set search_path='' as $$select d.district_key from public.nrcs_districts d where public.nrcs_can_access_district(d.district_key) order by case when d.district_key='dlpc' then 0 else 1 end,d.display_name$$;

CREATE OR REPLACE FUNCTION public.official_alert_admin(p_action text, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o uuid;target uuid;category_key text;g public.official_alert_organizations;m public.official_alert_memberships;actor uuid:=official_alerts_private.actor();admin boolean:=official_alerts_private.staff_permission('administer');begin
 if not official_alerts_private.human() then raise exception 'A classified human account and MFA are required';end if;
 perform pg_advisory_xact_lock(hashtextextended('official-alert-authority',0));
 o:=nullif(p->>'organizationId','')::uuid;target:=nullif(p->>'userId','')::uuid;
 if target is null and nullif(trim(p->>'userEmail'),'') is not null then select id into target from auth.users where lower(email)=lower(trim(p->>'userEmail'));if target is null then raise exception 'Authorized account not found';end if;end if;
 if p_action='accept_agreement' then
  if p->>'accepted' is distinct from 'true' or p->>'managerResponsibilityAccepted' is distinct from 'true' then raise exception 'Both acknowledgments are required';end if;
  select * into m from public.official_alert_memberships where organization_id=o and user_id=actor and role='manager' and status='active';
  if not found or not exists(select 1 from public.official_alert_organizations where id=o and status='active') then raise exception 'Active manager membership required';end if;
  insert into public.official_alert_agreement_acceptances(user_id,organization_id,version) select actor,o,agreement_version from public.official_alert_settings where singleton and agreement_version=(p->>'version')::integer on conflict do nothing;
  if not found then raise exception 'Agreement changed or already accepted; refresh';end if;
 elsif p_action='invite' then
  select * into g from public.official_alert_organizations where id=o and status='active' for update;if not found then raise exception 'Active organization required';end if;
  if not admin and not official_alerts_private.manager(o) then raise exception 'Active manager and agreement required';end if;
  if exists(select 1 from auth.users u join public.nrcs_actor_identities i on i.user_id=u.id where lower(u.email)=lower(trim(p->>'email')) and (i.kind='ai' or not i.enabled)) then raise exception 'This account cannot receive organization credentials';end if;
  if not admin and (p->>'role'<>'authorized_representative' or coalesce((p->>'critical')::boolean,false) or not array(select jsonb_array_elements_text(p->'allowedTypes'))<@(select allowed_types from public.official_alert_memberships where organization_id=o and user_id=actor)) then raise exception 'Cannot escalate invitation authority';end if;
  if not array(select jsonb_array_elements_text(p->'allowedTypes'))<@g.allowed_types or (p->>'tokenHash') !~ '^[a-f0-9]{64}$' or (p->>'email') !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'Invalid invitation';end if;
  if (select count(*) from public.official_alert_invitations where created_by=actor and created_at>now()-interval '1 day')>=25 then raise exception 'Invitation limit reached';end if;
  insert into public.official_alert_invitations(organization_id,email,token_hash,role,allowed_types,critical_enabled,created_by) values(o,lower(trim(p->>'email')),p->>'tokenHash',p->>'role',array(select jsonb_array_elements_text(p->'allowedTypes')),admin and coalesce((p->>'critical')::boolean,false),actor);
 elsif p_action='member' then
  select * into g from public.official_alert_organizations where id=o for update;if not found then raise exception 'Organization not found';end if;
  if not exists(select 1 from public.nrcs_actor_identities where user_id=target and kind='human' and enabled) then raise exception 'Target must be a KRTR-authorized human identity';end if;
  if not admin then
   if not official_alerts_private.manager(o) then raise exception 'Active manager and current agreement required';end if;
   select * into m from public.official_alert_memberships where organization_id=o and user_id=actor;
   if p->>'role'<>'authorized_representative' or target=actor or exists(select 1 from public.official_alert_memberships where organization_id=o and user_id=target and (role='manager' or status='krtr_suspended')) then raise exception 'Manager cannot change managers or KRTR suspensions';end if;
   if coalesce((p->>'critical')::boolean,false) or not array(select jsonb_array_elements_text(p->'allowedTypes'))<@m.allowed_types then raise exception 'Cannot escalate authority';end if;
   if p->>'status' not in ('active','organization_disabled') then raise exception 'Invalid organization member status';end if;
  end if;
  if not array(select jsonb_array_elements_text(p->'allowedTypes'))<@g.allowed_types then raise exception 'Types exceed organization authority';end if;
  insert into public.official_alert_memberships(organization_id,user_id,role,status,allowed_types,critical_enabled) values(o,target,p->>'role',p->>'status',array(select jsonb_array_elements_text(p->'allowedTypes')),admin and coalesce((p->>'critical')::boolean,false))
  on conflict(organization_id,user_id) do update set role=excluded.role,status=excluded.status,allowed_types=excluded.allowed_types,critical_enabled=case when admin then excluded.critical_enabled else official_alert_memberships.critical_enabled end,revoked_before=now();
 elsif p_action='suspend' then
  if not official_alerts_private.staff_permission('suspend') or not public.nrcs_can_access_district((select district_key from public.official_alert_organizations where id=o)) or length(trim(coalesce(p->>'reason','')))=0 then raise exception 'Editorial authority and reason required';end if;
  if target is null then update public.official_alert_organizations set status='suspended',suspension_reason=p->>'reason',updated_at=now() where id=o;
   update public.official_alert_memberships set revoked_before=now() where organization_id=o;
  else update public.official_alert_memberships set status='krtr_suspended',revoked_before=now() where organization_id=o and user_id=target;if not found then raise exception 'Organization membership not found';end if;end if;
  update public.official_alert_records set scheduled_at=null,status=case when public_revision is null then 'draft' else 'active' end where organization_id=o and status='scheduled' and (target is null or scheduled_by=target);
 else
  if not admin then raise exception 'Human administrator required';end if;
  if p_action='identity' then raise exception 'Manage staff classification and grants through NRCS Users';
  elsif p_action='organization' then
   if not exists(select 1 from public.taxonomy_terms where id=(p->>'termId')::uuid and dimension in ('organization','school')) then raise exception 'Canonical organization or school identity required';end if;
   if exists(select 1 from jsonb_array_elements_text(p->'allowedTypes') t where not exists(select 1 from public.official_alert_types where id=t)) then raise exception 'Unknown alert type';end if;
   insert into public.official_alert_organizations(id,term_id,district_key,status,allowed_types,critical_enabled,is_krtr) values(coalesce(o,gen_random_uuid()),(p->>'termId')::uuid,p->>'districtKey',p->>'status',array(select jsonb_array_elements_text(p->'allowedTypes')),coalesce((p->>'critical')::boolean,false),coalesce((p->>'isKrtr')::boolean,false))
   on conflict(id) do update set status=excluded.status,allowed_types=excluded.allowed_types,critical_enabled=excluded.critical_enabled,updated_at=now() returning id into o;
   if p->>'status'<>'active' then update public.official_alert_memberships set revoked_before=now() where organization_id=o;end if;
  elsif p_action='settings' then
   if length(trim(p->>'agreement'))<50 then raise exception 'Agreement text required';end if;
   update public.official_alert_settings set enabled=coalesce((p->>'enabled')::boolean,false),agreement_version=agreement_version+case when agreement is distinct from p->>'agreement' then 1 else 0 end,agreement=p->>'agreement' where singleton;
  elsif p_action='type' then
   if nullif(p->>'typeId','') is not null then
    update public.official_alert_types set active=(p->>'active')::boolean,requires_review=case when category_id='school-activities' then true else coalesce((p->>'requiresReview')::boolean,false) end where id=p->>'typeId';
   else
    if length(trim(coalesce(p->>'name','')))=0 or length(p->>'name')>120 or length(trim(coalesce(p->>'categoryName','')))=0 or length(p->>'categoryName')>80 then raise exception 'Category and type names required (80/120 characters maximum)';end if;
    select category_id into category_key from public.official_alert_types where category_name=trim(p->>'categoryName') limit 1;
    category_key:=coalesce(category_key,regexp_replace(lower(trim(p->>'categoryName')),'[^a-z0-9]+','-','g'));
    insert into public.official_alert_types(id,category_id,category_name,name,requires_review)
    values(category_key||'-'||regexp_replace(lower(trim(p->>'name')),'[^a-z0-9]+','-','g'),category_key,trim(p->>'categoryName'),trim(p->>'name'),category_key='school-activities' or coalesce((p->>'requiresReview')::boolean,false));
   end if;
  else raise exception 'Unknown administrative action';end if;
 end if;
 insert into public.official_alert_audit(actor_id,action,organization_id,detail) values(actor,p_action,o,p);
 return jsonb_build_object('ok',true,'organizationId',o);
end $function$
;

CREATE OR REPLACE FUNCTION public.official_alert_action(p_action text, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_variable
declare a public.official_alert_records;g public.official_alert_organizations;t public.official_alert_types;
 actor uuid:=official_alerts_private.actor();body jsonb;public_body jsonb;snap jsonb;next_status text;kind text;is_editor boolean;
 id uuid:=coalesce(nullif(p->>'id','')::uuid,gen_random_uuid());expected integer:=coalesce((p->>'revision')::integer,0);
 type_id text;priority text;requires_review boolean;resource jsonb;resources jsonb;reason text:=trim(coalesce(p->>'reason',''));begin
 if not official_alerts_private.human() then raise exception 'Classified human identity, active session and MFA required';end if;
 perform pg_advisory_xact_lock(hashtextextended('official-alert-authority',0));
 if exists(select 1 from public.nrcs_staff_profiles where id=actor) and (public.nrcs_permission_scope('alerts.read')=0 or nrcs_permissions_private.explicit(actor,'alerts.'||case p_action when 'save' then 'draft' when 'approve' then 'review' else p_action end) and public.nrcs_permission_scope('alerts.'||case p_action when 'save' then 'draft' when 'approve' then 'review' else p_action end)=0) then raise exception 'Granular alert permission denied';end if;
 if not (select enabled from public.official_alert_settings where singleton) then raise exception 'Official Alerts is not activated';end if;
 if (select count(*) from public.official_alert_audit where actor_id=actor and created_at>now()-interval '1 minute' and action in ('save','publish','schedule','approve'))>=30 then raise exception 'Too many alert operations; wait one minute before retrying';end if;
 select * into a from public.official_alert_records where official_alert_records.id=id for update;
 if a.id is null then
  if p_action<>'save' or expected<>0 then raise exception 'Alert not found';end if;
  select * into g from public.official_alert_organizations where official_alert_organizations.id=(p->>'organizationId')::uuid;
  if g.id is null or g.status<>'active' then raise exception 'Organization unavailable';end if;
  if not (official_alerts_private.can_read(g.id,true) and official_alerts_private.staff_permission('draft') and (g.is_krtr or (official_alerts_private.staff_role() in ('admin','editor','producer') or nrcs_permissions_private.explicit(auth.uid(),'alerts.draft') and public.nrcs_permission_scope('alerts.draft')>0))
   or exists(select 1 from public.official_alert_memberships m join auth.sessions s on s.id=nullif(auth.jwt()->>'session_id','')::uuid where m.organization_id=g.id and m.user_id=actor and m.status='active' and s.created_at>m.revoked_before)) then raise exception 'Draft authority required';end if;
  insert into public.official_alert_records(id,organization_id,created_by) values(id,g.id,actor) returning * into a;
 else
  select * into g from public.official_alert_organizations where official_alert_organizations.id=a.organization_id;
  if a.revision<>expected then raise exception 'Alert changed; reload before saving';end if;
  if not official_alerts_private.can_read(g.id,a.public_revision is not null) and a.created_by<>actor then raise exception 'Alert access denied';end if;
 end if;
 is_editor:=official_alerts_private.staff_permission(case p_action when 'resolve' then 'resolve' when 'retract' then 'retract' when 'archive' then 'archive' when 'schedule' then 'schedule' when 'approve' then 'review' else 'edit_external' end) and public.nrcs_can_access_district(g.district_key);
 if a.public_revision is not null then select snapshot into public_body from public.official_alert_revisions where alert_id=id and revision=a.public_revision;end if;
 if p_action<>'save' and public_body->>'priority'='critical' and not is_editor and not official_alerts_private.can_publish(g.id,public_body->>'typeId','critical') then raise exception 'Critical authority required to change a published Critical alert';end if;
 if p_action<>'save' and public_body is not null and not is_editor and not official_alerts_private.can_publish(g.id,public_body->>'typeId',public_body->>'priority') then raise exception 'Authority over the published alert type and priority is required';end if;
 if g.is_krtr and p_action in ('resolve','retract') and not official_alerts_private.staff_permission('publish_krtr') then raise exception 'Explicit KRTR-originated publishing authority required';end if;
 if g.is_krtr and p_action in('schedule','resolve','retract','archive','approve') and not official_alerts_private.staff_permission(case p_action when 'approve' then 'review' else p_action end) then raise exception 'Granular alert action permission required';end if;
 if a.status='archived' then raise exception 'Archived alerts are immutable';end if;
 if p_action='save' then
  if g.status<>'active' and not is_editor then raise exception 'Organization suspended';end if;
  if not (is_editor or official_alerts_private.can_publish(g.id,p->'body'->>'typeId',p->'body'->>'priority') or official_alerts_private.staff_permission('draft') and (g.is_krtr or (official_alerts_private.staff_role()='producer' or nrcs_permissions_private.explicit(auth.uid(),'alerts.draft') and public.nrcs_permission_scope('alerts.draft')>0))) then raise exception 'Draft authority denied';end if;
  body:=p->'body';type_id:=body->>'typeId';priority:=body->>'priority';
  select * into t from public.official_alert_types where official_alert_types.id=type_id and active;
  if not found or coalesce(priority,'') not in ('advisory','urgent','critical') or jsonb_typeof(body)<>'object' then raise exception 'Valid alert type and priority required';end if;
  if length(trim(coalesce(body->>'headline','')))=0 or length(body->>'headline')>240 or length(trim(coalesce(body->>'message','')))=0 or length(body->>'message')>20000 or length(trim(coalesce(body->>'affectedArea','')))=0 or length(body->>'affectedArea')>2000 then raise exception 'Headline, message and affected area are required';end if;
  if coalesce(body->>'effectiveAt','') !~ '^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:\d\d)$' then raise exception 'Explicit time zone required';end if;
  perform (body->>'effectiveAt')::timestamptz;
  if nullif(body->>'expiresAt','') is not null and ((body->>'expiresAt') !~ '(Z|[+-]\d\d:\d\d)$' or (body->>'expiresAt')::timestamptz<=(body->>'effectiveAt')::timestamptz) then raise exception 'Expiration must follow effective time';end if;
  resources:=coalesce(body->'resources','[]'::jsonb);
  if jsonb_typeof(resources)<>'array' or jsonb_array_length(resources)>10 then raise exception 'At most ten supporting resources allowed';end if;
  for resource in select * from jsonb_array_elements(resources) loop
   if coalesce(resource->>'kind','') not in ('image','map','document','link') or length(trim(coalesce(resource->>'label','')))=0 or length(resource->>'label')>160 or length(resource->>'url')>2000 or coalesce(resource->>'url','') !~ '^https://[a-zA-Z0-9.-]+(:[0-9]{1,5})?([/?#][^[:space:]<>]*)?$' then raise exception 'Supporting resources require labeled secure public URLs';end if;
  end loop;
  -- Pick allowed fields; never accept issuer/status/actor/category from browser.
  body:=jsonb_build_object('headline',trim(body->>'headline'),'message',body->>'message','affectedArea',trim(body->>'affectedArea'),'typeId',type_id,'priority',priority,'effectiveAt',(body->>'effectiveAt')::timestamptz,'expiresAt',nullif(body->>'expiresAt','')::timestamptz,'resources',resources);
  update public.official_alert_records set proposed=body,revision=revision+1,updated_at=now() where official_alert_records.id=id returning * into a;
  insert into public.official_alert_revisions values(id,a.revision,body,'draft',reason,actor,now());
 else
  if reason='' or length(reason)>2000 then raise exception 'A reason or change summary is required';end if;
  body:=a.proposed;
  if body is null and a.public_revision is not null then select snapshot into body from public.official_alert_revisions where alert_id=id and revision=a.public_revision;end if;
  if p_action in ('resolve','retract','archive') then body:=public_body;end if;
  if body is null then raise exception 'Save the alert before taking this action';end if;
  type_id:=body->>'typeId';priority:=body->>'priority';
  if (priority='critical' or public_body->>'priority'='critical') and p_action in ('publish','schedule','approve','resolve','retract') and p->>'criticalConfirmed' is distinct from 'true' then raise exception 'Additional Critical confirmation required';end if;
  select * into t from public.official_alert_types where official_alert_types.id=type_id;
  requires_review:=coalesce(t.requires_review,true) or exists(select 1 from public.official_alert_types old_type where old_type.id=public_body->>'typeId' and old_type.requires_review);
  if p_action in ('publish','schedule','approve') then
   if not (official_alerts_private.can_publish(g.id,type_id,priority) or is_editor and not g.is_krtr and (a.public_revision is not null or p_action='approve' and a.status='pending_review')) then raise exception 'Publication authority denied';end if;
   if g.status<>'active' or not t.active or not t.id=any(g.allowed_types) then raise exception 'Organization or alert type is not active or authorized';end if;
   if priority='critical' and p->>'criticalConfirmed' is distinct from 'true' then raise exception 'Additional Critical confirmation required';end if;
   if p_action='approve' and (not official_alerts_private.staff_permission('review') or not public.nrcs_can_access_district(g.district_key) or a.status<>'pending_review') then raise exception 'Explicit human review authority required';end if;
   if p_action='approve' then
    if coalesce(p->'eventReview'->>'decision','') not in ('no_reliable_match','same_change','new_instructions') or length(trim(coalesce(p->'eventReview'->>'note','')))=0 then raise exception 'Explicit event coordination decision required';end if;
    if p->'eventReview'->>'decision'='same_change' and (jsonb_typeof(p->'eventReview'->'changes') is distinct from 'array' or jsonb_array_length(p->'eventReview'->'changes')=0) then raise exception 'Choose confirmed event changes';end if;
    body:=body||jsonb_build_object('eventReview',p->'eventReview');
   end if;
   if p_action='schedule' and (nullif(p->>'scheduledAt','') is null or (p->>'scheduledAt')::timestamptz<=now()) then raise exception 'Future publication time required';end if;
   if requires_review and p_action<>'approve' then next_status:='pending_review';
   elsif p_action='approve' and a.scheduled_at>now() then next_status:='scheduled';
   elsif p_action='schedule' then
    if (p->>'scheduledAt')::timestamptz<=now() then raise exception 'Future publication time required';end if;
    next_status:='scheduled';
   else next_status:='active';end if;
   kind:=case when a.public_revision is null then 'initial' when p->>'changeKind'='minor_correction' then 'minor_correction' when p->>'changeKind'='material_correction' then 'material_correction' else 'material_update' end;
  elsif p_action in ('resolve','retract','archive') then
   if a.public_revision is null then raise exception 'Only published alerts support this action';end if;
   if not is_editor and (p_action='archive' or not official_alerts_private.can_publish(g.id,type_id,priority)) then raise exception 'Lifecycle authority denied';end if;
   next_status:=case p_action when 'resolve' then 'resolved' when 'retract' then 'retracted' else 'archived' end;
   kind:=case p_action when 'resolve' then 'resolution' when 'retract' then 'retraction' else 'archival' end;
   -- Resolve/retract the public version, never accidentally publish a pending edit.
   select snapshot into body from public.official_alert_revisions where alert_id=id and revision=a.public_revision;
  else raise exception 'Unknown alert action';end if;
  update public.official_alert_records set revision=revision+1,status=next_status,
   scheduled_at=case when p_action='schedule' then (p->>'scheduledAt')::timestamptz when p_action='approve' and next_status='scheduled' then a.scheduled_at else null end,
   scheduled_by=case when p_action='schedule' then actor when p_action='approve' and next_status='scheduled' then a.scheduled_by else null end,
   scheduled_session=case when p_action='schedule' then (auth.jwt()->>'session_id')::uuid when p_action='approve' and next_status='scheduled' then a.scheduled_session else null end,
   approved_by=case when p_action='approve' then actor else null end,updated_at=now()
   where official_alert_records.id=id returning * into a;
  snap:=body||jsonb_build_object('id',id,'revision',a.revision,'organizationId',g.id,'organizationName',(select name from public.taxonomy_terms where taxonomy_terms.id=g.term_id),
   'source',case when g.is_krtr then 'krtr' else 'external_organization' end,'categoryId',t.category_id,'status',next_status,'updatedAt',now(),'changeSummary',reason,'krtrIntervention',is_editor and not g.is_krtr and a.public_revision is not null,
   'publishedAt',case when next_status in ('active','resolved','retracted','archived') then coalesce((body->>'publishedAt')::timestamptz,now()) else null end);
  insert into public.official_alert_revisions values(id,a.revision,snap,kind,reason,actor,now());
  if next_status in ('active','resolved','retracted','archived') then
   update public.official_alert_records set public_revision=a.revision,proposed=null where official_alert_records.id=id;
   insert into public.official_alert_outbox(alert_id,revision,snapshot,change_kind) values(id,a.revision,snap,kind);
  end if;
 end if;
 insert into public.official_alert_audit(actor_id,action,organization_id,alert_id,detail) values(actor,p_action,g.id,id,jsonb_build_object('revision',a.revision,'reason',reason));
 return jsonb_build_object('ok',true,'id',id,'revision',a.revision,'status',a.status);
end $function$
;

CREATE OR REPLACE FUNCTION public.official_alert_context(p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=official_alerts_private.actor();begin
 if exists(select 1 from public.nrcs_staff_profiles where id=actor) and public.nrcs_permission_scope('alerts.read')=0 then raise exception 'Alert read permission denied';end if;
 if actor is null then raise exception 'Classified active identity required';end if;
 return jsonb_build_object('permissions',public.nrcs_permission_context()->'permissions','userId',actor,'actorKind',(select kind from public.nrcs_actor_identities where user_id=actor),'role',official_alerts_private.staff_role(),
 'grants',(select grants from public.nrcs_actor_identities where user_id=actor),'mfa',official_alerts_private.human(),
 'settings',(select to_jsonb(s) from public.official_alert_settings s where singleton),
 'identities','[]'::jsonb,
 'terms',case when official_alerts_private.staff_permission('administer') then (select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name)),'[]') from public.taxonomy_terms where dimension in ('organization','school')) else '[]'::jsonb end,
 'notifications',case when official_alerts_private.staff_permission('administer') then (select coalesce(jsonb_agg(to_jsonb(n)),'[]') from (select id,action,alert_id,created_at from public.official_alert_audit where alert_id is not null and action<>'save' order by id desc limit 50)n) else '[]'::jsonb end,
 'deliveryStats',case when official_alerts_private.staff_permission('diagnostics') then (select coalesce(jsonb_agg(to_jsonb(d)),'[]') from (select o.state,count(*) as count from public.official_alert_outbox o join public.official_alert_records a on a.id=o.alert_id join public.official_alert_organizations g on g.id=a.organization_id where public.nrcs_can_access_district(g.district_key) group by o.state)d) else '[]'::jsonb end,
 'types',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.official_alert_types t),
 'organizations',(select coalesce(jsonb_agg(to_jsonb(g)||jsonb_build_object('name',t.name)),'[]') from public.official_alert_organizations g join public.taxonomy_terms t on t.id=g.term_id where official_alerts_private.can_read(g.id,true) or official_alerts_private.staff_permission('administer')),
 'memberships',(select coalesce(jsonb_agg(to_jsonb(m)||jsonb_build_object('email',u.email)),'[]') from public.official_alert_memberships m join auth.users u on u.id=m.user_id where m.user_id=actor or official_alerts_private.manager(m.organization_id) or official_alerts_private.staff_permission('administer')),
 'records',(select coalesce(jsonb_agg(case when official_alerts_private.staff_role()='contributor' and r.created_by<>actor then jsonb_build_object('id',r.id,'organization_id',r.organization_id,'revision',r.public_revision,'status',r.public_snapshot->>'status','proposed',null,'public_snapshot',r.public_snapshot-'eventReview') else to_jsonb(r)-'scheduled_session' end),'[]') from (select a.*,v.snapshot as public_snapshot,(select state from public.official_alert_outbox where alert_id=a.id order by revision desc limit 1) as website_delivery from public.official_alert_records a left join public.official_alert_revisions v on v.alert_id=a.id and v.revision=a.public_revision where official_alerts_private.can_read(a.organization_id,a.public_revision is not null) or a.created_by=actor order by a.updated_at desc,a.id limit 200 offset greatest(0,least(p_offset,1000000))) r));
end $function$
;

CREATE OR REPLACE FUNCTION public.official_alert_tick()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a public.official_alert_records;g public.official_alert_organizations;m public.official_alert_memberships;i public.nrcs_actor_identities;
 snap jsonb;t public.official_alert_types;r text;valid boolean;review_needed boolean;n integer:=0;next_revision integer;begin
 perform pg_advisory_xact_lock(hashtextextended('official-alert-authority',0));
 if not(select enabled from public.official_alert_settings where singleton) then return 0;end if;
 for a in select * from public.official_alert_records where status='scheduled' and scheduled_at<=now() order by scheduled_at for update skip locked limit 100 loop
  select * into g from public.official_alert_organizations where id=a.organization_id;
  select * into i from public.nrcs_actor_identities where user_id=a.scheduled_by;
  select role::text into r from public.nrcs_staff_profiles where id=a.scheduled_by and active;
  select snapshot into snap from public.official_alert_revisions where alert_id=a.id and revision=a.revision;
  select * into t from public.official_alert_types where id=snap->>'typeId';
  select * into m from public.official_alert_memberships where organization_id=g.id and user_id=a.scheduled_by and status='active';
  valid:=coalesce(g.status='active' and t.active and i.enabled and i.kind='human' and t.id=any(g.allowed_types)
   and exists(select 1 from auth.sessions where id=a.scheduled_session and user_id=a.scheduled_by and created_at>i.revoked_before and aal::text='aal2' and (not_after is null or not_after>now()))
   and (g.is_krtr and nrcs_permissions_private.scope(i.user_id,'alerts.publish_krtr')>0 and (r='admin' or exists(select 1 from public.nrcs_staff_districts where staff_id=a.scheduled_by and district_key=g.district_key))
    or not g.is_krtr and m.user_id is not null and t.id=any(m.allowed_types) and exists(select 1 from auth.sessions where id=a.scheduled_session and created_at>m.revoked_before) and (snap->>'priority'<>'critical' or g.critical_enabled and m.critical_enabled)
     and (a.public_revision is null or exists(select 1 from public.official_alert_revisions old_public where old_public.alert_id=a.id and old_public.revision=a.public_revision and old_public.snapshot->>'typeId'=any(m.allowed_types) and old_public.snapshot->>'typeId'=any(g.allowed_types)))
    or not g.is_krtr and a.public_revision is not null and r in ('admin','editor') and (r='admin' or exists(select 1 from public.nrcs_staff_districts where staff_id=a.scheduled_by and district_key=g.district_key))),false);
  review_needed:=t.requires_review or exists(select 1 from public.official_alert_revisions old_public join public.official_alert_types old_type on old_type.id=old_public.snapshot->>'typeId' where old_public.alert_id=a.id and old_public.revision=a.public_revision and old_type.requires_review);
  if review_needed and not exists(select 1 from public.nrcs_actor_identities reviewer join public.nrcs_staff_profiles staff on staff.id=reviewer.user_id where reviewer.user_id=a.approved_by and reviewer.kind='human' and reviewer.enabled and staff.active and nrcs_permissions_private.scope(reviewer.user_id,'alerts.review')>0 and (staff.role::text='admin' or exists(select 1 from public.nrcs_staff_districts where staff_id=reviewer.user_id and district_key=g.district_key))) then valid:=false;end if;
  if not g.is_krtr and coalesce(r,'') not in ('admin','editor') and exists(select 1 from public.official_alert_revisions old_public where old_public.alert_id=a.id and old_public.revision=a.public_revision and old_public.snapshot->>'priority'='critical') and not coalesce(g.critical_enabled and m.critical_enabled,false) then valid:=false;end if;
  if exists(select 1 from auth.users where id=a.scheduled_by and (deleted_at is not null or banned_until>now())) or nrcs_permissions_private.explicit(a.scheduled_by,'alerts.schedule') and nrcs_permissions_private.scope(a.scheduled_by,'alerts.schedule')=0 or exists(select 1 from public.nrcs_staff_profiles where id=a.scheduled_by) and nrcs_permissions_private.scope(a.scheduled_by,'alerts.read')=0 then valid:=false;end if;
  if not valid then
   update public.official_alert_records set status=case when public_revision is null then 'draft' else 'active' end,scheduled_at=null where id=a.id;
   insert into public.official_alert_audit(actor_id,action,organization_id,alert_id,detail) values(a.scheduled_by,'schedule_held',g.id,a.id,jsonb_build_object('reason','Publishing authority changed'));
   continue;
  end if;
  next_revision:=a.revision+1;snap:=snap||jsonb_build_object('status','active','revision',next_revision,'publishedAt',now(),'updatedAt',now());
  insert into public.official_alert_revisions values(a.id,next_revision,snap,case when a.public_revision is null then 'initial' else 'material_update' end,'Scheduled publication',a.scheduled_by,now());
  insert into public.official_alert_outbox(alert_id,revision,snapshot,change_kind) values(a.id,next_revision,snap,case when a.public_revision is null then 'initial' else 'material_update' end);
  update public.official_alert_records set revision=next_revision,public_revision=next_revision,status='active',scheduled_at=null,proposed=null,updated_at=now() where id=a.id;
  n:=n+1;
 end loop;
 for a in select rec.* from public.official_alert_records rec join public.official_alert_revisions v on v.alert_id=rec.id and v.revision=rec.public_revision
 where rec.status='active' and v.snapshot->>'expiresAt' is not null and (v.snapshot->>'expiresAt')::timestamptz<=now() for update of rec skip locked limit 100 loop
  select snapshot into snap from public.official_alert_revisions where alert_id=a.id and revision=a.public_revision;
  next_revision:=a.revision+1;snap:=snap||jsonb_build_object('status','expired','revision',next_revision,'updatedAt',now());
  insert into public.official_alert_revisions values(a.id,next_revision,snap,'expiration','Automatic expiration; condition not confirmed resolved',null,now());
  insert into public.official_alert_outbox(alert_id,revision,snapshot,change_kind) values(a.id,next_revision,snap,'expiration');
  insert into public.official_alert_audit(actor_id,action,organization_id,alert_id,detail) values(null,'expiration',a.organization_id,a.id,jsonb_build_object('reason','Automatic expiration; not a resolution'));
  update public.official_alert_records set revision=next_revision,public_revision=next_revision,status='expired',updated_at=now() where id=a.id;
 end loop;
 return n;
end $function$
;

alter table nrcs_permissions_private.admin_guard enable row level security;alter table nrcs_permissions_private.table_resources enable row level security;
do $acl$declare f record;begin for f in select p.oid::regprocedure signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in('nrcs_permission_scope','nrcs_has_permission','nrcs_permission_context','nrcs_permission_admin_check','nrcs_manage_user','nrcs_user_permission_state','nrcs_permission_gate','nrcs_permission_row','nrcs_check_record_permission','nrcs_publication_permission','nrcs_update_story_assignment','nrcs_set_district_schools','nrcs_register_generated_graphic','nrcs_migration_claim','nrcs_migration_apply_core','nrcs_save_web_output','nrcs_migration_target_state','nrcs_attach_output_image','nrcs_migration_report','nrcs_migration_assess_legacy','nrcs_migration_tag_snapshot','nrcs_migration_apply_tag_core','nrcs_migration_assess','nrcs_migration_apply','nrcs_delete_undelivered_alert','nrcs_protect_alert_archive','nrcs_validate_output','nrcs_validate_daily','nrcs_assignment_owners','nrcs_radar_action','nrcs_decide_assignment','nrcs_review_calendar_candidate_pre_taxonomy','taxonomy_review_snapshot','taxonomy_review_save','taxonomy_review_receipt','taxonomy_review_mark','nrcs_can_read_story','nrcs_can_write_story','nrcs_can_read_context','nrcs_can_write_context','nrcs_current_role','nrcs_can_access_district','nrcs_current_district_keys','official_alert_admin','official_alert_action','official_alert_context','official_alert_tick') loop execute format('revoke execute on function %s from public,anon',f.signature);execute format('grant execute on function %s to authenticated,service_role',f.signature);end loop;end $acl$;
revoke all on all functions in schema nrcs_permissions_private from public,anon,authenticated,service_role;
grant execute on function nrcs_permissions_private.administrator() to authenticated;
grant execute on function nrcs_permissions_private.output_story_write(uuid) to authenticated;
do $$begin if nrcs_permissions_private.full_admin_count()<1 then raise exception 'Verified full-access Human Admin baseline required before activation';end if;end $$;
commit;
