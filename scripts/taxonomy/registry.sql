-- Registries are global; per-district overrides restrict choices without deleting history.
create table public.taxonomy_dimensions (
 key text primary key check(key ~ '^[a-z][a-z0-9_]{0,79}$'), name text not null,
 applies_to text[] not null default '{}', single boolean not null default false
);
create table public.taxonomy_terms (
 id uuid primary key default gen_random_uuid(), dimension text not null references public.taxonomy_dimensions(key),
 slug text not null check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'), name text not null check(length(trim(name)) between 1 and 240),
 active boolean not null default true, unique(dimension,slug), unique(id,dimension)
);
create table public.taxonomy_groups (id uuid primary key default gen_random_uuid(),dimension text not null references public.taxonomy_dimensions,name text not null,slug text not null,unique(dimension,slug));
create table public.taxonomy_group_terms (group_id uuid references public.taxonomy_groups on delete restrict,term_id uuid references public.taxonomy_terms on delete restrict,primary key(group_id,term_id));
create table public.taxonomy_aliases (term_id uuid references public.taxonomy_terms on delete restrict,alias text not null check(length(trim(alias)) between 1 and 240),primary key(term_id,alias));
create table public.taxonomy_edges (parent_id uuid references public.taxonomy_terms on delete restrict,child_id uuid references public.taxonomy_terms on delete restrict,primary key(parent_id,child_id),check(parent_id<>child_id));
create table public.taxonomy_availability (term_id uuid references public.taxonomy_terms on delete restrict,district_key text not null,available boolean not null,primary key(term_id,district_key));
-- Multiple school/building/team classification roles can share one existing physical identity.
create table public.taxonomy_identity_sources(id uuid primary key default gen_random_uuid(),source_system text not null,source_id text not null,unique(source_system,source_id));
-- Entity details and defaults are editorial; never exposed to anonymous users or projected wholesale.
create table public.taxonomy_entities (
 term_id uuid primary key references public.taxonomy_terms on delete restrict,
 identity_id uuid references public.taxonomy_identity_sources on delete restrict,
 source_system text,source_id text,defaults jsonb not null default '{}', notes text,
 check((source_system is null)=(source_id is null))
);
create table public.taxonomy_organization_types (
 organization_id uuid not null references public.taxonomy_terms on delete restrict,
 type_id uuid not null references public.taxonomy_terms on delete restrict,
 primary key(organization_id,type_id)
);
create table public.taxonomy_legacy_mappings (
 source_table text not null,source_id text not null,term_id uuid references public.taxonomy_terms on delete restrict,
 state text not null check(state in ('confirmed','ambiguous','unmapped')),reason text not null,
 primary key(source_table,source_id,term_id)
);
alter table public.__PREFIX__stories add column content_taxonomy jsonb;
alter table public.__PREFIX__events add column content_taxonomy jsonb;
create table public.taxonomy_assignments (
 story_id uuid references public.__PREFIX__stories(id) on delete cascade,
 event_id uuid references public.__PREFIX__events(id) on delete cascade,
 dimension text not null,term_id uuid not null,
 check((story_id is null)<>(event_id is null)),
 foreign key(term_id,dimension) references public.taxonomy_terms(id,dimension),
 unique(story_id,dimension,term_id),unique(event_id,dimension,term_id)
);
create index taxonomy_assignments_lookup on public.taxonomy_assignments(dimension,term_id);
create index taxonomy_stories_gin on public.__PREFIX__stories using gin(content_taxonomy jsonb_path_ops);
create index taxonomy_events_gin on public.__PREFIX__events using gin(content_taxonomy jsonb_path_ops);

do $$ declare t text; begin
 foreach t in array array['taxonomy_dimensions','taxonomy_terms','taxonomy_groups','taxonomy_group_terms','taxonomy_aliases','taxonomy_edges','taxonomy_availability','taxonomy_organization_types'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('create policy taxonomy_read on public.%I for select using (__READ__)',t);
  execute format('create policy taxonomy_admin on public.%I for all using (__EDIT__) with check (__EDIT__)',t);
  execute format('grant select on public.%I to anon,authenticated',t);
  execute format('grant insert,update on public.%I to authenticated',t);
  execute format('grant all on public.%I to service_role',t);
 end loop;
 foreach t in array array['taxonomy_entities','taxonomy_legacy_mappings','taxonomy_identity_sources'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('create policy taxonomy_editor_read on public.%I for select to authenticated using (__EDIT__)',t);
  execute format('create policy taxonomy_admin on public.%I for all to authenticated using (__EDIT__) with check (__EDIT__)',t);
  execute format('grant select,insert,update on public.%I to authenticated',t);
  execute format('grant all on public.%I to service_role',t);
 end loop;
end $$;
create policy taxonomy_entity_staff_read on public.taxonomy_entities for select to authenticated using (
__ENTITY_READ__
);
alter table public.taxonomy_assignments enable row level security;
grant select,insert,delete on public.taxonomy_assignments to authenticated;
grant select on public.taxonomy_assignments to anon;
grant all on public.taxonomy_assignments to service_role;

create function public.taxonomy_edge_check() returns trigger language plpgsql security invoker set search_path=public as $$
begin
 perform pg_advisory_xact_lock(hashtextextended('krtr-taxonomy-hierarchy',0));
 if (select dimension from taxonomy_terms where id=new.parent_id) is distinct from (select dimension from taxonomy_terms where id=new.child_id) then raise exception 'Hierarchy must remain within one dimension'; end if;
 if exists(with recursive descendants(id) as (select new.child_id union select e.child_id from taxonomy_edges e join descendants d on e.parent_id=d.id) select 1 from descendants where id=new.parent_id) then raise exception 'Classification hierarchy cycle'; end if;
 return new;
end $$;
create trigger taxonomy_edge_check before insert or update on public.taxonomy_edges for each row execute function public.taxonomy_edge_check();
create function public.taxonomy_group_check() returns trigger language plpgsql security invoker set search_path=public as $$
begin
 if (select dimension from taxonomy_groups where id=new.group_id) is distinct from (select dimension from taxonomy_terms where id=new.term_id) then raise exception 'Grouping must remain in the classification dimension'; end if;
 return new;
end $$;
create trigger taxonomy_group_check before insert or update on public.taxonomy_group_terms for each row execute function public.taxonomy_group_check();
revoke all on function public.taxonomy_group_check() from public,anon,authenticated;

-- Seed is deployment-only. It never overwrites a locally maintained name or activation state.
create function public.taxonomy_seed(p jsonb) returns void language plpgsql security invoker set search_path=public as $$
begin
 insert into taxonomy_dimensions select * from jsonb_populate_recordset(null::taxonomy_dimensions,p->'dimensions') on conflict do nothing;
 insert into taxonomy_terms select * from jsonb_populate_recordset(null::taxonomy_terms,p->'terms') on conflict do nothing;
 insert into taxonomy_groups select * from jsonb_populate_recordset(null::taxonomy_groups,p->'groups') on conflict do nothing;
 insert into taxonomy_group_terms select * from jsonb_populate_recordset(null::taxonomy_group_terms,p->'memberships') on conflict do nothing;
 insert into taxonomy_aliases select * from jsonb_populate_recordset(null::taxonomy_aliases,p->'aliases') on conflict do nothing;
end $$;
revoke all on function public.taxonomy_seed(jsonb) from public,anon,authenticated;
grant execute on function public.taxonomy_seed(jsonb) to service_role;

create function public.taxonomy_quality(p jsonb,kind text) returns jsonb language plpgsql stable security invoker set search_path=public as $$
declare d jsonb:=coalesce(p->'dimensions','{}'); x jsonb:=coalesce(p->'details','{}'); errors jsonb:='[]';warnings jsonb:='[]'; k text; s jsonb; category text; needed text[]; school boolean;sport boolean;level boolean;building boolean;
begin
 k:=case when kind='event' then 'event_category' else 'news_category' end;
 if d->k->>'state' is distinct from 'known' or jsonb_array_length(coalesce(d->k->'terms','[]'))<>1 then errors:=errors||jsonb_build_array('Select one primary '||kind||' category.'); end if;
 if d->'geography'->>'state' is distinct from 'known' then errors:=errors||jsonb_build_array('Select geographic relevance or an explicit broader coverage designation.'); end if;
 category:=d->k->'terms'->0->>'slug';
 school:=coalesce((x->>'school_applicable')::boolean,category in ('school-athletics','school-activities'),false);
 sport:=coalesce((x->>'sport_applicable')::boolean,category in ('school-athletics','youth-and-community-sports'),false);
 level:=coalesce((x->>'competition_level_applicable')::boolean,sport);
 building:=coalesce((x->>'building_applicable')::boolean,x->>'school_scope'='building_specific',false);
 needed:=case when kind='event' then array['audience','admission'] else '{}'::text[] end;
 if school then needed:=needed||'school'::text; end if;
 if sport then needed:=needed||'sport'::text; end if;
 if level then needed:=needed||'competition_level'::text; end if;
 if building then needed:=needed||'building'::text; end if;
 foreach k in array needed loop
  if d->k->>'state' is null or d->k->>'state' not in ('known','unknown') then errors:=errors||jsonb_build_array('Select '||replace(k,'_',' ')||' or explicitly Unknown.'); end if;
 end loop;
 for k,s in select * from jsonb_each(d) loop
  if s->>'state'='unknown' or exists(select 1 from jsonb_array_elements(s->'terms') t where t->>'slug'='unknown') then warnings:=warnings||jsonb_build_array(replace(k,'_',' ')||' is explicitly unknown.'); end if;
 end loop;
 if exists(select 1 from jsonb_each(coalesce(p->'accessibility','{}')) a where a.value->>'state'='unknown') then warnings:=warnings||jsonb_build_array('An accessibility attribute is explicitly unknown.'); end if;
 k:=case when kind='event' then 'event_activity' else 'news_topic' end;
 if d->k->>'state' is distinct from 'known' then warnings:=warnings||jsonb_build_array('Additional '||case when kind='event' then 'event activity types' else 'news topics' end||' have not been selected.'); end if;
 if coalesce((x->>'organization_applicable')::boolean,kind='event') and d->'organization'->>'state' is distinct from 'known' then warnings:=warnings||jsonb_build_array('Applicable organizer/organization associations are missing or unknown.'); end if;
 if kind='event' and d->'registration' is null then warnings:=warnings||jsonb_build_array('Registration information is missing.'); end if;
 return jsonb_build_object('errors',errors,'warnings',warnings);
end $$;

-- Canonicalize selected references; never trust supplied labels or allow unpublished notes in metadata.
create function public.taxonomy_normalize(p jsonb,kind text,district text,previous jsonb default null) returns jsonb language plpgsql stable security invoker set search_path=public as $$
declare k text;s jsonb;v jsonb;t taxonomy_terms;def taxonomy_dimensions;outdims jsonb:='{}';outterms jsonb;attrs jsonb:=coalesce(p->'details','{}');requested_id uuid;
begin
 if p is null or p='null'::jsonb then return null; end if;
 if p->>'version' is distinct from '1' or jsonb_typeof(p->'dimensions') is distinct from 'object' or jsonb_typeof(attrs)<>'object' or exists(select 1 from jsonb_object_keys(p) key where key not in ('version','dimensions','details','accessibility')) then raise exception 'Invalid classification document'; end if;
 if exists(select 1 from jsonb_object_keys(attrs) key where key not in ('minimum_age','maximum_age','admission_price','minimum_admission_price','maximum_admission_price','pricing_notes','registration_deadline','registration_url','ticket_url','capacity','contact_information','agenda_url','menu_information','school_scope','school_applicable','building_applicable','sport_applicable','competition_level_applicable','organization_applicable','previous_start_at','previous_end_at','change_note','accessibility_notes')) then raise exception 'Unsupported classification detail'; end if;
 if length(attrs::text)>16000 then raise exception 'Classification details too large'; end if;
 for k,v in select * from jsonb_each(attrs) loop
  if jsonb_typeof(v) not in ('string','number','boolean','null') or length(v::text)>2002 then raise exception 'Invalid classification detail'; end if;
  if k like '%\_applicable' escape '\' and jsonb_typeof(v)<>'boolean' then raise exception 'Applicability must be boolean'; end if;
  if k in ('minimum_age','maximum_age','admission_price','minimum_admission_price','maximum_admission_price','capacity') and (jsonb_typeof(v)<>'number' or (v::text)::numeric<0) then raise exception 'Invalid numeric classification detail'; end if;
  if k like '%\_url' escape '\' and v#>>'{}'<>'' and (v#>>'{}' !~ '^https?://' or v#>>'{}' ~ '^https?://[^/]*@') then raise exception 'Invalid classification URL'; end if;
 end loop;
 if coalesce((attrs->>'minimum_age')::numeric,0)>coalesce((attrs->>'maximum_age')::numeric,100000) or coalesce((attrs->>'minimum_admission_price')::numeric,0)>coalesce((attrs->>'maximum_admission_price')::numeric,1000000000) then raise exception 'Minimum exceeds maximum'; end if;
 if p ? 'accessibility' then
  if jsonb_typeof(p->'accessibility')<>'object' then raise exception 'Invalid accessibility assessments'; end if;
  for k,v in select * from jsonb_each(p->'accessibility') loop
   if not exists(select 1 from taxonomy_terms where taxonomy_terms.id=k::uuid and dimension='accessibility') or v->>'state' is null or v->>'state' not in ('verified_available','verified_unavailable','unknown','not_applicable') or jsonb_typeof(v->'notes') is distinct from 'string' or length(v->>'notes')>2000 or exists(select 1 from jsonb_object_keys(v) key where key not in ('state','notes')) then raise exception 'Invalid accessibility assessment'; end if;
  end loop;
 end if;
 for k,s in select * from jsonb_each(p->'dimensions') loop
  select * into def from taxonomy_dimensions where key=k;
  if not found or not kind=any(def.applies_to) or s->>'state' is null or s->>'state' not in ('known','unknown','not_applicable') or jsonb_typeof(s->'terms') is distinct from 'array' then raise exception 'Invalid classification dimension/state: %',k; end if;
  if jsonb_array_length(s->'terms')>100 or (s->>'state'='known')<>(jsonb_array_length(s->'terms')>0) or (def.single and jsonb_array_length(s->'terms')>1) then raise exception 'Invalid selection cardinality: %',k; end if;
  outterms:='[]';
  for v in select * from jsonb_array_elements(s->'terms') loop
   requested_id:=(v->>'id')::uuid;
   select * into t from taxonomy_terms where taxonomy_terms.id=requested_id and dimension=k;
   if not found then raise exception 'Unknown classification reference: %',requested_id; end if;
   if (not t.active or exists(select 1 from taxonomy_availability a where a.term_id=requested_id and a.district_key=district and not a.available)) and not coalesce(previous->'dimensions'->k->'terms' @> jsonb_build_array(jsonb_build_object('id',requested_id)),false) then raise exception 'Classification unavailable: %',t.name; end if;
   if outterms @> jsonb_build_array(jsonb_build_object('id',requested_id)) then raise exception 'Duplicate classification reference'; end if;
   outterms:=outterms||jsonb_build_array(jsonb_build_object('id',t.id,'dimension',k,'slug',t.slug,'name',t.name));
  end loop;
  outdims:=outdims||jsonb_build_object(k,jsonb_build_object('state',s->>'state','terms',outterms));
 end loop;
 return jsonb_build_object('version',1,'dimensions',outdims,'details',attrs)||case when p ? 'accessibility' then jsonb_build_object('accessibility',p->'accessibility') else '{}'::jsonb end;
end $$;
revoke all on function public.taxonomy_normalize(jsonb,text,text,jsonb),public.taxonomy_quality(jsonb,text),public.taxonomy_edge_check() from public,anon;
grant execute on function public.taxonomy_normalize(jsonb,text,text,jsonb),public.taxonomy_quality(jsonb,text) to authenticated,service_role;
grant delete on public.taxonomy_aliases,public.taxonomy_edges,public.taxonomy_group_terms to authenticated;
grant delete on public.taxonomy_organization_types to authenticated;

create function public.taxonomy_organization_type_check() returns trigger language plpgsql security invoker set search_path=public as $$
begin
 if not exists(select 1 from taxonomy_terms where id=new.organization_id and dimension='organization') or not exists(select 1 from taxonomy_terms where id=new.type_id and dimension='organization_type') then raise exception 'Organization identity and organization type required'; end if;
 return new;
end $$;
create trigger taxonomy_organization_type_check before insert or update on public.taxonomy_organization_types for each row execute function public.taxonomy_organization_type_check();
revoke all on function public.taxonomy_organization_type_check() from public,anon,authenticated;

create function public.taxonomy_save_entity(p_id uuid,p_source_system text,p_source_id text,p_defaults jsonb,p_notes text,p_types uuid[]) returns void language plpgsql security invoker set search_path=public as $$
declare shared_identity uuid;
begin
 if not exists(select 1 from taxonomy_terms where id=p_id and dimension in ('organization','school','building','participant')) then raise exception 'Canonical organization/school/team identity required'; end if;
 if p_source_system is not null and p_source_id is not null then
  insert into taxonomy_identity_sources(source_system,source_id) values(p_source_system,p_source_id) on conflict(source_system,source_id) do update set source_id=excluded.source_id returning id into shared_identity;
 end if;
 insert into taxonomy_entities(term_id,identity_id,source_system,source_id,defaults,notes) values(p_id,shared_identity,p_source_system,p_source_id,coalesce(p_defaults,'{}'),p_notes)
 on conflict(term_id) do update set identity_id=excluded.identity_id,source_system=excluded.source_system,source_id=excluded.source_id,defaults=excluded.defaults,notes=excluded.notes;
 delete from taxonomy_organization_types where organization_id=p_id;
 insert into taxonomy_organization_types(organization_id,type_id) select p_id,id from unnest(p_types) id;
end $$;
revoke all on function public.taxonomy_save_entity(uuid,text,text,jsonb,text,uuid[]) from public,anon;
grant execute on function public.taxonomy_save_entity(uuid,text,text,jsonb,text,uuid[]) to authenticated,service_role;

create table public.taxonomy_registry_clock(singleton boolean primary key default true check(singleton),revision bigint not null default 0,received_revision bigint not null default 0);
insert into public.taxonomy_registry_clock(singleton) values(true);
alter table public.taxonomy_registry_clock enable row level security;
-- The clock is internal metadata, not a public content endpoint.
grant select,update on public.taxonomy_registry_clock to authenticated;
grant all on public.taxonomy_registry_clock to service_role;
do $$begin execute 'create policy taxonomy_clock_admin on public.taxonomy_registry_clock for all to authenticated using (__EDIT__) with check (__EDIT__)';end $$;
create function public.taxonomy_registry_changed() returns trigger language plpgsql security invoker set search_path=public as $$
begin update taxonomy_registry_clock set revision=revision+1 where singleton;return null;end $$;
do $$declare t text;begin
 foreach t in array array['taxonomy_dimensions','taxonomy_terms','taxonomy_groups','taxonomy_edges','taxonomy_aliases','taxonomy_group_terms','taxonomy_availability','taxonomy_organization_types'] loop
  execute format('create trigger taxonomy_registry_changed after insert or update or delete on public.%I for each statement execute function public.taxonomy_registry_changed()',t);
 end loop;
end $$;
revoke all on function public.taxonomy_registry_changed() from public,anon,authenticated;

create function public.taxonomy_registry_snapshot() returns jsonb language sql stable security invoker set search_path=public as $$
 select jsonb_build_object('revision',revision,
 'dimensions',(select coalesce(jsonb_agg(t order by key),'[]') from taxonomy_dimensions t),
 'terms',(select coalesce(jsonb_agg(t order by id),'[]') from taxonomy_terms t),
 'groups',(select coalesce(jsonb_agg(t order by id),'[]') from taxonomy_groups t),
 'edges',(select coalesce(jsonb_agg(t order by parent_id,child_id),'[]') from taxonomy_edges t),
 'aliases',(select coalesce(jsonb_agg(t order by term_id,alias),'[]') from taxonomy_aliases t),
 'memberships',(select coalesce(jsonb_agg(t order by group_id,term_id),'[]') from taxonomy_group_terms t),
 'availability',(select coalesce(jsonb_agg(t order by term_id,district_key),'[]') from taxonomy_availability t),
 'organization_types',(select coalesce(jsonb_agg(t order by organization_id,type_id),'[]') from taxonomy_organization_types t))
 from taxonomy_registry_clock where singleton;
$$;
revoke all on function public.taxonomy_registry_snapshot() from public,anon;
grant execute on function public.taxonomy_registry_snapshot() to authenticated,service_role;
