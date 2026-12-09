begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
create table public.taxonomy_review_log(id uuid primary key default gen_random_uuid(),kind text not null,record_id uuid not null,district_key text not null,actor uuid,previous_state text,next_state text not null,source_version text not null,created_at timestamptz not null default now());
alter table public.taxonomy_review_log enable row level security;
revoke all on public.taxonomy_review_log from anon,authenticated;
grant select on public.taxonomy_review_log to authenticated;
grant all on public.taxonomy_review_log to service_role;
create policy review_log_admin on public.taxonomy_review_log for select to authenticated using(nrcs_has_role('admin') and nrcs_can_access_district(district_key));
drop policy review_admin_read on public.taxonomy_review_cursors;
do $$declare t text;begin foreach t in array array['taxonomy_review_state','taxonomy_metadata_audit','taxonomy_metadata_outbox'] loop
 execute format('drop policy review_admin_read on public.%I',t);
 execute format('create policy review_admin_read on public.%I for select to authenticated using(nrcs_has_role(''admin'') and nrcs_can_access_district(district_key))',t);
end loop;end $$;
create function public.taxonomy_review_mark(p_kind text,p_id uuid,p_expected text,p_state text) returns void language plpgsql security definer set search_path=public as $$
declare d jsonb;previous text;district text;
begin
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
end $$;
revoke all on function public.taxonomy_review_mark(text,uuid,text,text) from public,anon;
grant execute on function public.taxonomy_review_mark(text,uuid,text,text) to authenticated,service_role;
notify pgrst,'reload schema';
commit;
