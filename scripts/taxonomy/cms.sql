create policy assignments_public on public.taxonomy_assignments for select using (
 (story_id is not null and exists(select 1 from public.stories s where s.id=story_id)) or
 (event_id is not null and exists(select 1 from public.events e where e.id=event_id))
);
alter table public.events add column real_world_status text check(real_world_status in ('scheduled','tentative','postponed','rescheduled','canceled','completed'));
create policy assignments_admin on public.taxonomy_assignments for all to authenticated using(public.is_admin()) with check(public.is_admin());
alter table public.events add column cancellation_visible_until timestamp;
create function public.taxonomy_public_snapshot_guard() returns trigger language plpgsql security invoker set search_path=public as $$
begin
 if new.content_taxonomy is not null then new.content_taxonomy:=jsonb_set(new.content_taxonomy,'{details}',coalesce(new.content_taxonomy->'details','{}')-'contact_information'); end if;
 return new;
end $$;
create trigger taxonomy_public_snapshot_guard before insert or update of content_taxonomy on public.stories for each row execute function public.taxonomy_public_snapshot_guard();
create trigger taxonomy_public_snapshot_guard before insert or update of content_taxonomy on public.events for each row execute function public.taxonomy_public_snapshot_guard();
revoke all on function public.taxonomy_public_snapshot_guard() from public,anon,authenticated;

-- Protected receivers import only the public snapshot. Entity defaults/notes never cross this boundary.
create function public.taxonomy_receive(p jsonb,kind text,district text) returns jsonb language plpgsql security invoker set search_path=public as $$
declare k text;s jsonb;v jsonb;clean jsonb;
begin
 if p is null or p='null'::jsonb then return null; end if;
 for k,s in select * from jsonb_each(p->'dimensions') loop
  for v in select * from jsonb_array_elements(s->'terms') loop
   insert into taxonomy_terms(id,dimension,slug,name,active) values((v->>'id')::uuid,k,v->>'slug',v->>'name',true)
   on conflict(id) do nothing;
   if not exists(select 1 from taxonomy_terms where id=(v->>'id')::uuid and dimension=k and slug=v->>'slug') then raise exception 'Classification identity conflict'; end if;
  end loop;
 end loop;
 clean:=jsonb_set(p,'{details}',coalesce(p->'details','{}')-'contact_information');
 return taxonomy_normalize(clean,kind,district,p);
end $$;
revoke all on function public.taxonomy_receive(jsonb,text,text) from public,anon,authenticated;
grant execute on function public.taxonomy_receive(jsonb,text,text) to service_role;

-- Wrap rather than replace the tested editorial receivers. Same transaction and revision checks.
alter function public.receive_nrcs_web_publication(jsonb,text) rename to receive_nrcs_web_publication_pre_taxonomy;
revoke all on function public.receive_nrcs_web_publication_pre_taxonomy(jsonb,text) from public,anon,authenticated;
create function public.receive_nrcs_web_publication(p_package jsonb,p_hash text) returns jsonb language plpgsql security invoker set search_path=public as $$
declare receipt jsonb;m jsonb;
begin
 receipt:=receive_nrcs_web_publication_pre_taxonomy(p_package,p_hash);
 if p_package->'payload' ? 'content_taxonomy' then
  m:=taxonomy_receive(p_package->'payload'->'content_taxonomy','story',p_package->>'district_key');
  update stories set content_taxonomy=m where id=(receipt->>'cms_article_id')::uuid and nrcs_revision=(p_package->>'revision')::integer and nrcs_output_id=(p_package->>'source_id')::uuid;
 end if;
 return receipt;
end $$;
alter function public.receive_nrcs_event(jsonb) rename to receive_nrcs_event_pre_taxonomy;
revoke all on function public.receive_nrcs_event_pre_taxonomy(jsonb) from public,anon,authenticated;
create function public.receive_nrcs_event(p_event jsonb) returns jsonb language plpgsql security invoker set search_path=public as $$
declare receipt jsonb;m jsonb;world text;
begin
 receipt:=receive_nrcs_event_pre_taxonomy(p_event);
 if p_event ? 'content_taxonomy' then
  m:=taxonomy_receive(p_event->'content_taxonomy','event',p_event->>'district_key');
  world:=m->'dimensions'->'event_status'->'terms'->0->>'slug';
  update events set content_taxonomy=m,real_world_status=world,
    cancellation_visible_until=case when world='canceled' then coalesce(cancellation_visible_until,greatest(coalesce(end_at,start_at),now() at time zone 'America/Chicago')+interval '7 days') else null end
  where id=(receipt->>'id')::uuid and nrcs_source_id=(p_event->>'id')::uuid;
 end if;
 return receipt;
end $$;
revoke all on function public.receive_nrcs_web_publication(jsonb,text),public.receive_nrcs_event(jsonb) from public,anon,authenticated;
grant execute on function public.receive_nrcs_web_publication(jsonb,text),public.receive_nrcs_event(jsonb) to service_role;

-- Additional read policy only for published canceled occurrences, bounded to the visible notice period.
create policy "Events public cancellation notices" on public.events for select using(status='published' and real_world_status='canceled' and cancellation_visible_until>=(now() at time zone 'America/Chicago'));

create function public.taxonomy_project_assignments() returns trigger language plpgsql security invoker set search_path=public as $$
declare k text;s jsonb;v jsonb;
begin
 if tg_table_name='events' then delete from taxonomy_assignments where event_id=new.id; else delete from taxonomy_assignments where story_id=new.id; end if;
 for k,s in select * from jsonb_each(coalesce(new.content_taxonomy->'dimensions','{}')) loop
  for v in select * from jsonb_array_elements(s->'terms') loop
   insert into taxonomy_assignments(story_id,event_id,dimension,term_id) values(case when tg_table_name='stories' then new.id end,case when tg_table_name='events' then new.id end,k,(v->>'id')::uuid);
  end loop;
 end loop;
 return new;
end $$;
create trigger taxonomy_project_assignments after insert or update of content_taxonomy on public.stories for each row execute function public.taxonomy_project_assignments();
create trigger taxonomy_project_assignments after insert or update of content_taxonomy on public.events for each row execute function public.taxonomy_project_assignments();
revoke all on function public.taxonomy_project_assignments() from public,anon,authenticated;

create function public.taxonomy_receive_registry(p jsonb) returns void language plpgsql security invoker set search_path=public as $$
begin
 perform pg_advisory_xact_lock(hashtextextended('krtr-taxonomy-registry',0));
 if (p->>'revision')::bigint is null then raise exception 'Registry revision required'; end if;
 if (p->>'revision')::bigint<=(select received_revision from taxonomy_registry_clock where singleton) then return; end if;
 insert into taxonomy_dimensions select * from jsonb_populate_recordset(null::taxonomy_dimensions,p->'dimensions') on conflict(key) do update set name=excluded.name,applies_to=excluded.applies_to,single=excluded.single;
 insert into taxonomy_terms select * from jsonb_populate_recordset(null::taxonomy_terms,p->'terms') on conflict(id) do update set name=excluded.name,active=excluded.active where taxonomy_terms.dimension=excluded.dimension and taxonomy_terms.slug=excluded.slug;
 insert into taxonomy_groups select * from jsonb_populate_recordset(null::taxonomy_groups,p->'groups') on conflict(id) do update set name=excluded.name;
 delete from taxonomy_edges where true;delete from taxonomy_aliases where true;delete from taxonomy_group_terms where true;delete from taxonomy_availability where true;delete from taxonomy_organization_types where true;
 insert into taxonomy_edges select * from jsonb_populate_recordset(null::taxonomy_edges,p->'edges');
 insert into taxonomy_aliases select * from jsonb_populate_recordset(null::taxonomy_aliases,p->'aliases');
 insert into taxonomy_group_terms select * from jsonb_populate_recordset(null::taxonomy_group_terms,p->'memberships');
 insert into taxonomy_availability select * from jsonb_populate_recordset(null::taxonomy_availability,p->'availability');
 insert into taxonomy_organization_types select * from jsonb_populate_recordset(null::taxonomy_organization_types,p->'organization_types');
 update taxonomy_registry_clock set received_revision=(p->>'revision')::bigint where singleton;
end $$;
revoke all on function public.taxonomy_receive_registry(jsonb) from public,anon,authenticated;
grant execute on function public.taxonomy_receive_registry(jsonb) to service_role;
