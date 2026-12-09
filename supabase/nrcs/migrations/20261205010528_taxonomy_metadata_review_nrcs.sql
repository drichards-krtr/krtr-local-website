begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
create table public.taxonomy_record_versions(kind text not null check(kind in ('story','event')),record_id uuid not null,revision bigint not null default 0,primary key(kind,record_id));
create table public.taxonomy_review_state(kind text not null,record_id uuid not null,district_key text not null,state text not null default 'unreviewed' check(state in ('unreviewed','reviewed','skipped')),reviewed_by uuid,reviewed_at timestamptz,reviewed_revision bigint,updated_at timestamptz not null default now(),primary key(kind,record_id));
create table public.taxonomy_metadata_audit(request_id uuid primary key,kind text not null,record_id uuid not null,district_key text not null,transaction_id text not null,input_hash text not null,before_row jsonb not null,after_row jsonb,before_metadata jsonb,after_metadata jsonb,source_version text not null,result_version text,revision bigint,actor uuid,batch text,rules jsonb not null default '{}',created_at timestamptz not null default now());
create table public.taxonomy_metadata_outbox(request_id uuid primary key references public.taxonomy_metadata_audit,kind text not null,record_id uuid not null,district_key text not null,revision bigint not null,public_metadata jsonb,status text not null default 'pending' check(status in ('pending','confirmed','failed','not_applicable')),receipt jsonb,last_error text,updated_at timestamptz not null default now());
create table public.taxonomy_review_cursors(user_id uuid primary key,preferences jsonb not null default '{}',updated_at timestamptz not null default now());
do $$declare t text;begin foreach t in array array['taxonomy_record_versions','taxonomy_review_state','taxonomy_metadata_audit','taxonomy_metadata_outbox','taxonomy_review_cursors'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon,authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 execute format('grant all on public.%I to service_role',t);
 execute format('create policy review_admin_read on public.%I for select to authenticated using (public.nrcs_has_role(''admin''))',t);
end loop;end $$;
create policy cursor_owner on public.taxonomy_review_cursors for all to authenticated using(user_id=auth.uid() and nrcs_has_role('admin')) with check(user_id=auth.uid() and nrcs_has_role('admin'));
grant insert,update on public.taxonomy_review_cursors to authenticated;
create function public.taxonomy_review_document(p_kind text,p_id uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare r jsonb;linked jsonb;
begin
 if p_kind='event' then select to_jsonb(e) into r from nrcs_events e where id=p_id;
 elsif p_kind='story' then select to_jsonb(s) into r from nrcs_stories s where id=p_id;
 select coalesce(jsonb_agg(to_jsonb(w) order by id),'[]') into linked from nrcs_web_outputs w where story_id=p_id;
 else raise exception 'Invalid record kind';end if;
 if r is null then raise exception 'Record not found';end if;
 return jsonb_build_object('record',r,'outputs',coalesce(linked,'[]'::jsonb));
end $$;
revoke all on function public.taxonomy_review_document(text,uuid) from public,anon,authenticated;
create function public.taxonomy_review_snapshot(p_kind text,p_id uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare d jsonb;
begin
 d:=taxonomy_review_document(p_kind,p_id);
 if current_setting('role',true)<>'service_role' and not(nrcs_has_role('admin') and nrcs_can_access_district(d->'record'->>'district_key')) then raise exception 'Taxonomy administrator access required';end if;
 return d||jsonb_build_object('version',md5(d::text),'metadata_revision',coalesce((select revision from taxonomy_record_versions where kind=p_kind and record_id=p_id),0));
end $$;
revoke all on function public.taxonomy_review_snapshot(text,uuid) from public,anon;
grant execute on function public.taxonomy_review_snapshot(text,uuid) to authenticated,service_role;
create function public.taxonomy_track_record_version() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.content_taxonomy is distinct from old.content_taxonomy then
 insert into taxonomy_record_versions(kind,record_id,revision) values(case when tg_table_name='nrcs_events' then 'event' else 'story' end,new.id,1) on conflict(kind,record_id) do update set revision=taxonomy_record_versions.revision+1;
 end if;return new;
end $$;
revoke all on function public.taxonomy_track_record_version() from public,anon,authenticated;
create trigger taxonomy_track_record_version after update of content_taxonomy on public.nrcs_events for each row execute function public.taxonomy_track_record_version();
create trigger taxonomy_track_record_version after update of content_taxonomy on public.nrcs_stories for each row execute function public.taxonomy_track_record_version();
-- Only a matching protected audit row, created by the authorized RPC in this transaction,
-- permits a partial metadata correction on an already-published legacy event.
create or replace function public.nrcs_taxonomy_prepare() returns trigger language plpgsql security invoker set search_path=public as $$
declare kind text:=case when tg_table_name='nrcs_events' then 'event' else 'story' end;q jsonb;correction boolean:=false;
begin
 new.content_taxonomy:=taxonomy_normalize(new.content_taxonomy,kind,new.district_key,case when tg_op='UPDATE' then old.content_taxonomy else null end);
 if kind='event' then
 new.real_world_status:=new.content_taxonomy->'dimensions'->'event_status'->'terms'->0->>'slug';
 if tg_op='UPDATE' and new.status=old.status and new.district_key=old.district_key then
 select exists(select 1 from taxonomy_metadata_audit a where a.transaction_id=txid_current()::text and a.kind='event' and a.record_id=new.id and a.before_metadata is not distinct from old.content_taxonomy and a.after_metadata is not distinct from new.content_taxonomy and (to_jsonb(new)-'content_taxonomy'-'real_world_status'-'updated_at')=(to_jsonb(old)-'content_taxonomy'-'real_world_status'-'updated_at')) into correction;
 end if;
 if new.status='published' and (tg_op='INSERT' or old.status is distinct from new.status or new.content_taxonomy is distinct from old.content_taxonomy) and not correction then
 q:=taxonomy_quality(new.content_taxonomy,kind);if jsonb_array_length(q->'errors')>0 then raise exception '%',q->'errors';end if;
 end if;end if;return new;
end $$;
create function public.taxonomy_review_save(p_request uuid,p_kind text,p_id uuid,p_expected text,p_metadata jsonb,p_review text default 'unreviewed',p_batch text default null,p_rules jsonb default '{}') returns jsonb language plpgsql security definer set search_path=public as $$
declare d jsonb;before_r jsonb;after_d jsonb;m jsonb;a taxonomy_metadata_audit;rev bigint;fingerprint text;district text;
begin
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
end $$;
revoke all on function public.taxonomy_review_save(uuid,text,uuid,text,jsonb,text,text,jsonb) from public,anon;
grant execute on function public.taxonomy_review_save(uuid,text,uuid,text,jsonb,text,text,jsonb) to authenticated,service_role;
create function public.taxonomy_review_batch(p_items jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare item jsonb;result jsonb:='[]';
begin
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 100 then raise exception 'Select between 1 and 100 records';end if;
 for item in select value from jsonb_array_elements(p_items) order by value->>'kind',value->>'id' loop
 result:=result||jsonb_build_array(taxonomy_review_save((item->>'request')::uuid,item->>'kind',(item->>'id')::uuid,item->>'expected',item->'metadata',coalesce(item->>'review','unreviewed'),item->>'batch',coalesce(item->'rules','{}')));
 end loop;return result;
end $$;
revoke all on function public.taxonomy_review_batch(jsonb) from public,anon;
grant execute on function public.taxonomy_review_batch(jsonb) to authenticated,service_role;
create function public.taxonomy_review_receipt(p_request uuid,p_status text,p_receipt jsonb,p_error text) returns void language plpgsql security definer set search_path=public as $$
declare o taxonomy_metadata_outbox;
begin
 select * into o from taxonomy_metadata_outbox where request_id=p_request for update;
 if not found then raise exception 'Unknown metadata delivery';end if;
 if current_setting('role',true)<>'service_role' and not(nrcs_has_role('admin') and nrcs_can_access_district(o.district_key)) then raise exception 'Administrator required';end if;
 if p_status not in ('confirmed','failed','not_applicable') then raise exception 'Invalid delivery state';end if;
 if p_status in ('confirmed','not_applicable') and (p_receipt->>'request_id' is distinct from p_request::text or (p_receipt->>'revision')::bigint is distinct from o.revision) then raise exception 'Mismatched synchronization receipt';end if;
 update taxonomy_metadata_outbox set status=p_status,receipt=p_receipt,last_error=p_error,updated_at=now() where request_id=p_request;
end $$;
revoke all on function public.taxonomy_review_receipt(uuid,text,jsonb,text) from public,anon;
grant execute on function public.taxonomy_review_receipt(uuid,text,jsonb,text) to service_role;
create function public.taxonomy_content_document(p_kind text,p_id uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare r jsonb;
begin
 r:=taxonomy_review_document(p_kind,p_id)->'record';
 if current_setting('role',true)<>'service_role' and not(case when p_kind='story' then nrcs_can_read_story(p_id) else nrcs_can_access_district(r->>'district_key') end) then raise exception 'Record access denied';end if;
 return jsonb_build_object('metadata',r->'content_taxonomy','revision',coalesce((select revision from taxonomy_record_versions where kind=p_kind and record_id=p_id),0));
end $$;
revoke all on function public.taxonomy_content_document(text,uuid) from public,anon;
grant execute on function public.taxonomy_content_document(text,uuid) to authenticated,service_role;
notify pgrst,'reload schema';
commit;
