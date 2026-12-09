create policy assignments_read on public.taxonomy_assignments for select to authenticated using (
 (story_id is not null and public.nrcs_can_read_story(story_id)) or
 (event_id is not null and exists(select 1 from public.nrcs_events e where e.id=event_id))
);
create policy assignments_write on public.taxonomy_assignments for all to authenticated using (pg_trigger_depth()>0 and (
 (story_id is not null and public.nrcs_can_write_story(story_id)) or
 (event_id is not null and exists(select 1 from public.nrcs_events e where e.id=event_id and public.nrcs_can_access_district(e.district_key) and (public.nrcs_has_role('producer') or e.created_by=auth.uid())))
)) with check (pg_trigger_depth()>0 and (
 (story_id is not null and public.nrcs_can_write_story(story_id)) or
 (event_id is not null and exists(select 1 from public.nrcs_events e where e.id=event_id and public.nrcs_can_access_district(e.district_key) and (public.nrcs_has_role('producer') or e.created_by=auth.uid())))
));
alter table public.nrcs_events add column real_world_status text check(real_world_status in ('scheduled','tentative','postponed','rescheduled','canceled','completed'));
create table public.nrcs_event_change_history (
 id uuid primary key default gen_random_uuid(),event_id uuid not null references public.nrcs_events on delete restrict,
 occurred_at timestamptz not null default now(),changed_by uuid default auth.uid(),
 previous_start_at timestamp,previous_end_at timestamp,revised_start_at timestamp,revised_end_at timestamp,
 previous_status text,revised_status text,change_note text
);
alter table public.nrcs_event_change_history enable row level security;
create policy event_history_read on public.nrcs_event_change_history for select to authenticated using(exists(select 1 from nrcs_events e where e.id=event_id));
create policy event_history_insert on public.nrcs_event_change_history for insert to authenticated with check(pg_trigger_depth()>0 and exists(select 1 from nrcs_events e where e.id=event_id and nrcs_can_access_district(e.district_key) and (nrcs_has_role('producer') or e.created_by=auth.uid())));
grant select,insert on public.nrcs_event_change_history to authenticated;
grant all on public.nrcs_event_change_history to service_role;

create function public.nrcs_taxonomy_prepare() returns trigger language plpgsql security invoker set search_path=public as $$
declare kind text:=case when tg_table_name='nrcs_events' then 'event' else 'story' end; q jsonb;
begin
 new.content_taxonomy:=taxonomy_normalize(new.content_taxonomy,kind,new.district_key,case when tg_op='UPDATE' then old.content_taxonomy else null end);
 if kind='event' then
  new.real_world_status:=new.content_taxonomy->'dimensions'->'event_status'->'terms'->0->>'slug';
  if new.status='published' and (tg_op='INSERT' or old.status is distinct from new.status or new.content_taxonomy is distinct from old.content_taxonomy) then
   q:=taxonomy_quality(new.content_taxonomy,kind);
   if jsonb_array_length(q->'errors')>0 then raise exception '%',q->'errors'; end if;
  end if;
 end if;
 return new;
end $$;
create trigger nrcs_taxonomy_prepare before insert or update of content_taxonomy,status,district_key on public.nrcs_events for each row execute function public.nrcs_taxonomy_prepare();
create trigger nrcs_taxonomy_prepare before insert or update of content_taxonomy,district_key on public.nrcs_stories for each row execute function public.nrcs_taxonomy_prepare();

create function public.nrcs_taxonomy_assign() returns trigger language plpgsql security invoker set search_path=public as $$
declare k text;s jsonb;v jsonb;
begin
 if tg_table_name='nrcs_events' then delete from taxonomy_assignments where event_id=new.id; else delete from taxonomy_assignments where story_id=new.id; end if;
 for k,s in select * from jsonb_each(coalesce(new.content_taxonomy->'dimensions','{}')) loop
  for v in select * from jsonb_array_elements(s->'terms') loop
   insert into taxonomy_assignments(story_id,event_id,dimension,term_id) values(case when tg_table_name='nrcs_stories' then new.id end,case when tg_table_name='nrcs_events' then new.id end,k,(v->>'id')::uuid);
  end loop;
 end loop;
 return new;
end $$;
create trigger nrcs_taxonomy_assign after insert or update of content_taxonomy on public.nrcs_events for each row execute function public.nrcs_taxonomy_assign();
create trigger nrcs_taxonomy_assign after insert or update of content_taxonomy on public.nrcs_stories for each row execute function public.nrcs_taxonomy_assign();

create function public.nrcs_taxonomy_publication_check() returns trigger language plpgsql security invoker set search_path=public as $$
declare m jsonb;q jsonb;
begin
 if new.status in ('scheduled','published') then
  select content_taxonomy into m from nrcs_stories where id=new.story_id;
  q:=taxonomy_quality(m,'story');
  if jsonb_array_length(q->'errors')>0 then raise exception '%',q->'errors'; end if;
 end if;
 return new;
end $$;
create trigger nrcs_taxonomy_publication_check before insert or update on public.nrcs_web_outputs for each row execute function public.nrcs_taxonomy_publication_check();
create function public.nrcs_taxonomy_event_history() returns trigger language plpgsql security invoker set search_path=public as $$
begin
 if (old.start_at,old.end_at,old.real_world_status) is distinct from (new.start_at,new.end_at,new.real_world_status) then
  insert into nrcs_event_change_history(event_id,previous_start_at,previous_end_at,revised_start_at,revised_end_at,previous_status,revised_status,change_note)
  values(new.id,old.start_at,old.end_at,new.start_at,new.end_at,old.real_world_status,new.real_world_status,new.content_taxonomy->'details'->>'change_note');
 end if;
 return new;
end $$;
create trigger nrcs_taxonomy_event_history after update on public.nrcs_events for each row execute function public.nrcs_taxonomy_event_history();
revoke all on function public.nrcs_taxonomy_prepare(),public.nrcs_taxonomy_assign(),public.nrcs_taxonomy_publication_check(),public.nrcs_taxonomy_event_history() from public,anon,authenticated;

-- Existing category/tag/graphic identities remain intact. Only exact lexical correspondences are proposed.
insert into taxonomy_legacy_mappings(source_table,source_id,term_id,state,reason)
 select 'nrcs_categories',c.id::text,t.id,'confirmed','Exact approved primary category label' from nrcs_categories c join taxonomy_terms t on t.dimension='news_category' and lower(t.name)=lower(c.name);
insert into taxonomy_legacy_mappings(source_table,source_id,term_id,state,reason)
 select 'nrcs_event_classification_terms',c.id::text,t.id,'confirmed','Exact legacy activity/sport label; primary category still requires separate review' from nrcs_event_classification_terms c join taxonomy_terms t on t.dimension in ('event_activity','sport','extracurricular') and lower(t.name)=lower(c.name);
-- No speculative bulk backfill: report unreviewed metadata before touching live records.
alter function public.nrcs_review_calendar_candidate(uuid,text) rename to nrcs_review_calendar_candidate_pre_taxonomy;
revoke all on function public.nrcs_review_calendar_candidate_pre_taxonomy(uuid,text) from public,anon;
create function public.nrcs_review_calendar_candidate(p_id uuid,p_action text) returns uuid language plpgsql security invoker set search_path=public as $$
declare result uuid;candidate jsonb;
begin
 result:=nrcs_review_calendar_candidate_pre_taxonomy(p_id,p_action);
 if result is not null and p_action='approve' then
  select fields into candidate from nrcs_calendar_candidates where id=p_id;
  if candidate ? 'content_taxonomy' then update nrcs_events set content_taxonomy=candidate->'content_taxonomy' where id=result and status='draft'; end if;
 end if;
 return result;
end $$;
revoke all on function public.nrcs_review_calendar_candidate(uuid,text) from public,anon;
grant execute on function public.nrcs_review_calendar_candidate(uuid,text) to authenticated;
