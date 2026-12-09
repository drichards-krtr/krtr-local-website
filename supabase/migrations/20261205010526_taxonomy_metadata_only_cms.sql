begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
create table public.taxonomy_projection_versions(kind text not null check(kind in ('story','event')),record_id uuid not null,revision bigint not null,request_id uuid,primary key(kind,record_id));
create table public.taxonomy_projection_audit(request_id uuid primary key,kind text not null,source_id uuid not null,district_key text not null,revision bigint not null,input_hash text not null,before_rows jsonb not null,after_rows jsonb not null,receipt jsonb not null,created_at timestamptz not null default now());
alter table public.taxonomy_projection_versions enable row level security;
alter table public.taxonomy_projection_audit enable row level security;
revoke all on public.taxonomy_projection_versions,public.taxonomy_projection_audit from anon,authenticated;
grant all on public.taxonomy_projection_versions,public.taxonomy_projection_audit to service_role;
create function public.taxonomy_projection_snapshot(p_kind text,p_source uuid,p_district text) returns jsonb language plpgsql stable security invoker set search_path=public as $$
declare result jsonb;
begin
 if p_kind='story' then select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'version',md5(to_jsonb(s)::text),'row',to_jsonb(s)) order by s.id),'[]') into result from stories s where nrcs_story_id=p_source and district_key=p_district;
 elsif p_kind='event' then select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'version',md5(to_jsonb(e)::text),'row',to_jsonb(e)) order by e.id),'[]') into result from events e where nrcs_source_id=p_source and district_key=p_district;
 else raise exception 'Invalid record kind';end if;return result;
end $$;
revoke all on function public.taxonomy_projection_snapshot(text,uuid,text) from public,anon,authenticated;
grant execute on function public.taxonomy_projection_snapshot(text,uuid,text) to service_role;
create function public.taxonomy_apply_metadata(p_request uuid,p_kind text,p_source uuid,p_district text,p_revision bigint,p_metadata jsonb,p_expected jsonb) returns jsonb language plpgsql security invoker set search_path=public as $$
declare existing taxonomy_projection_audit;before_data jsonb;after_data jsonb;target jsonb;expected jsonb;before_row jsonb;after_row jsonb;m jsonb;world text;receipt jsonb;input_hash text;
begin
 if p_revision<0 or p_revision is null then raise exception 'Invalid metadata revision';end if;
 input_hash:=md5(jsonb_build_array(p_kind,p_source,p_district,p_revision,p_metadata,p_expected)::text);
 perform pg_advisory_xact_lock(hashtextextended('taxonomy-metadata:'||p_kind||':'||p_source::text,0));
 select * into existing from taxonomy_projection_audit where request_id=p_request;
 if found then if existing.input_hash<>input_hash then raise exception 'Request ID reused with different metadata';end if;return existing.receipt;end if;
 if p_kind='story' then perform 1 from stories where nrcs_story_id=p_source and district_key=p_district order by id for update;
 elsif p_kind='event' then perform 1 from events where nrcs_source_id=p_source and district_key=p_district order by id for update;
 else raise exception 'Invalid kind';end if;
 before_data:=taxonomy_projection_snapshot(p_kind,p_source,p_district);
 if jsonb_typeof(p_expected)<>'array' or jsonb_array_length(p_expected)<>jsonb_array_length(before_data) then raise exception 'Projection set changed; reload';end if;
 for target in select value from jsonb_array_elements(before_data) loop
 select value into expected from jsonb_array_elements(p_expected) where value->>'id'=target->>'id';
 if expected is null or expected->>'version' is distinct from target->>'version' then raise exception 'CMS record changed since preview';end if;
 if coalesce((select revision from taxonomy_projection_versions where kind=p_kind and record_id=(target->>'id')::uuid),-1)>p_revision then raise exception 'A newer metadata revision is already projected';end if;
 if exists(select 1 from taxonomy_projection_versions where kind=p_kind and record_id=(target->>'id')::uuid and revision=p_revision) and (target->'row'->'content_taxonomy') is distinct from coalesce(p_metadata,'null'::jsonb) then raise exception 'Conflicting same-revision metadata';end if;
 end loop;
 m:=taxonomy_receive(p_metadata,p_kind,p_district);
 world:=m->'dimensions'->'event_status'->'terms'->0->>'slug';
 for target in select value from jsonb_array_elements(before_data) loop
 if p_kind='story' then update stories set content_taxonomy=m where id=(target->>'id')::uuid;
 else update events set content_taxonomy=m,real_world_status=world,cancellation_visible_until=case when world='canceled' then coalesce(cancellation_visible_until,greatest(coalesce(end_at,start_at),now() at time zone 'America/Chicago')+interval '7 days') else null end where id=(target->>'id')::uuid;end if;
 insert into taxonomy_projection_versions(kind,record_id,revision,request_id) values(p_kind,(target->>'id')::uuid,p_revision,p_request) on conflict(kind,record_id) do update set revision=excluded.revision,request_id=excluded.request_id;
 end loop;
 after_data:=taxonomy_projection_snapshot(p_kind,p_source,p_district);
 for target in select value from jsonb_array_elements(before_data) loop
 before_row:=target->'row';select value->'row' into after_row from jsonb_array_elements(after_data) where value->>'id'=target->>'id';
 if (before_row-'content_taxonomy'-'real_world_status'-'cancellation_visible_until'-'updated_at') is distinct from (after_row-'content_taxonomy'-'real_world_status'-'cancellation_visible_until'-'updated_at') then raise exception 'CMS metadata-only invariant violated';end if;
 end loop;
 receipt:=jsonb_build_object('request_id',p_request,'kind',p_kind,'source_id',p_source,'district',p_district,'revision',p_revision,'count',jsonb_array_length(after_data),'metadata',m,'projections',(select coalesce(jsonb_agg(jsonb_build_object('id',value->>'id','version',value->>'version','metadata',value->'row'->'content_taxonomy')),'[]') from jsonb_array_elements(after_data)));
 insert into taxonomy_projection_audit(request_id,kind,source_id,district_key,revision,input_hash,before_rows,after_rows,receipt) values(p_request,p_kind,p_source,p_district,p_revision,input_hash,before_data,after_data,receipt);
 return receipt;
end $$;
revoke all on function public.taxonomy_apply_metadata(uuid,text,uuid,text,bigint,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.taxonomy_apply_metadata(uuid,text,uuid,text,bigint,jsonb,jsonb) to service_role;
-- Original delivery receivers retain their revision/identity semantics. A stale
-- editorial retry must not overwrite a newer metadata-only projection.
create or replace function public.receive_nrcs_web_publication(p_package jsonb,p_hash text) returns jsonb language plpgsql security invoker set search_path=public as $$
declare receipt jsonb;m jsonb;incoming bigint:=coalesce((p_package->'payload'->>'content_taxonomy_revision')::bigint,0);current_revision bigint;
begin
 receipt:=receive_nrcs_web_publication_pre_taxonomy(p_package,p_hash);
 select revision into current_revision from taxonomy_projection_versions where kind='story' and record_id=(receipt->>'cms_article_id')::uuid;
 if p_package->'payload' ? 'content_taxonomy' and incoming>coalesce(current_revision,-1) then
 m:=taxonomy_receive(p_package->'payload'->'content_taxonomy','story',p_package->>'district_key');
 update stories set content_taxonomy=m where id=(receipt->>'cms_article_id')::uuid and nrcs_revision=(p_package->>'revision')::integer and nrcs_output_id=(p_package->>'source_id')::uuid;
 if found then insert into taxonomy_projection_versions(kind,record_id,revision) values('story',(receipt->>'cms_article_id')::uuid,incoming) on conflict(kind,record_id) do update set revision=excluded.revision;end if;
 end if;return receipt;
end $$;
create or replace function public.receive_nrcs_event(p_event jsonb) returns jsonb language plpgsql security invoker set search_path=public as $$
declare receipt jsonb;m jsonb;world text;incoming bigint:=coalesce((p_event->>'content_taxonomy_revision')::bigint,0);current_revision bigint;
begin
 receipt:=receive_nrcs_event_pre_taxonomy(p_event);
 select revision into current_revision from taxonomy_projection_versions where kind='event' and record_id=(receipt->>'id')::uuid;
 if p_event ? 'content_taxonomy' and incoming>coalesce(current_revision,-1) then
 m:=taxonomy_receive(p_event->'content_taxonomy','event',p_event->>'district_key');world:=m->'dimensions'->'event_status'->'terms'->0->>'slug';
 update events set content_taxonomy=m,real_world_status=world,cancellation_visible_until=case when world='canceled' then coalesce(cancellation_visible_until,greatest(coalesce(end_at,start_at),now() at time zone 'America/Chicago')+interval '7 days') else null end where id=(receipt->>'id')::uuid and nrcs_source_id=(p_event->>'id')::uuid;
 if found then insert into taxonomy_projection_versions(kind,record_id,revision) values('event',(receipt->>'id')::uuid,incoming) on conflict(kind,record_id) do update set revision=excluded.revision;end if;
 end if;return receipt;
end $$;
notify pgrst,'reload schema';
commit;
