begin;
set local lock_timeout='5s';
create table public.official_alert_public (
 id uuid primary key,revision integer not null,organization_id uuid not null,district_key text not null,
 snapshot jsonb not null,change_kind text not null,updated_at timestamptz not null default now()
);
create table public.official_alert_public_history (
 alert_id uuid not null,revision integer not null,snapshot jsonb not null,change_kind text not null,
 primary key(alert_id,revision)
);
create table public.official_alert_email_settings (
 singleton boolean primary key default true check(singleton),enrollment_enabled boolean not null default false,
 delivery_enabled boolean not null default false,activated_at timestamptz,
 from_email text not null default 'alerts@krtrlocal.tv',reply_to text,postal_address text
);
insert into public.official_alert_email_settings(singleton) values(true);
create table public.official_alert_directory(id uuid primary key,name text not null,district_key text not null,active boolean not null,categories jsonb not null);
alter table public.official_alert_directory enable row level security;
revoke all on public.official_alert_directory from anon,authenticated;
grant select on public.official_alert_directory to anon,authenticated;
grant all on public.official_alert_directory to service_role;
create policy official_directory_read on public.official_alert_directory for select to anon,authenticated using(true);
create function public.official_alert_directory_replace(p jsonb) returns void language plpgsql security invoker set search_path=public as $$begin
 if jsonb_typeof(p)<>'array' or jsonb_array_length(p)>1000 then raise exception 'Invalid directory';end if;
 update official_alert_directory set active=false where active;
 insert into official_alert_directory select id,name,district_key,active,categories from jsonb_to_recordset(p) as t(id uuid,name text,district_key text,active boolean,categories jsonb)
 on conflict(id) do update set name=excluded.name,active=excluded.active,categories=excluded.categories;
end $$;
revoke all on function public.official_alert_directory_replace(jsonb) from public,anon,authenticated;
grant execute on function public.official_alert_directory_replace(jsonb) to service_role;
create table public.official_alert_subscriptions (
 user_id uuid primary key references auth.users(id),selections jsonb not null default '[]',
 consent_at timestamptz,consent_version text not null default 'official-alerts-v1',
 unsubscribed boolean not null default true,preference_version bigint not null default 1,updated_at timestamptz not null default now()
);
create table public.community_notification_ledger (
 user_id uuid not null references auth.users(id),change_id uuid not null,channel text not null default 'email',
 provider_id text,accepted_at timestamptz,owner_kind text,owner_job_id uuid,primary key(user_id,change_id,channel)
);
create table public.official_alert_event_links(alert_id uuid not null,revision integer not null,event_change_id uuid not null,primary key(alert_id,revision,event_change_id));
alter table public.official_alert_event_links enable row level security;
revoke all on public.official_alert_event_links from anon,authenticated;
grant all on public.official_alert_event_links to service_role;
create table public.official_alert_email_jobs (
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id),alert_id uuid not null,
 revision integer not null,change_id uuid not null,change_kind text not null,
 original_organization_id uuid not null,original_category_id text not null,
 state text not null default 'queued' check(state in ('queued','claimed','batched','accepted','delivered','failed','bounced','complained','suppressed','cancelled','review')),
 payload jsonb,recipient text,provider_id text,preference_version bigint,attempts integer not null default 0,
 lease_token uuid,lease_until timestamptz,due_at timestamptz not null default now(),first_submission_at timestamptz,last_error text,
 unique(user_id,change_id)
);
create table public.official_alert_email_events(id text primary key,provider_id text not null,event_type text not null,event_at timestamptz not null);
create index official_public_district on public.official_alert_public(district_key,updated_at desc,id);
create index official_public_time on public.official_alert_public(updated_at desc,id);
create index official_public_active on public.official_alert_public(updated_at desc,id) where snapshot->>'status'='active';
create index official_subscriber_selections on public.official_alert_subscriptions using gin(selections jsonb_path_ops) where not unsubscribed;
create index official_email_due on public.official_alert_email_jobs(state,due_at);
create index official_email_lease on public.official_alert_email_jobs(lease_until) where state='claimed';
create index official_email_previous on public.official_alert_email_jobs(alert_id,user_id) where provider_id is not null;
create index official_email_provider on public.official_alert_email_jobs(provider_id) where provider_id is not null;
create index official_event_webhooks on public.official_alert_email_events(provider_id,event_at);
create index if not exists mykrtr_jobs_official_change on public.mykrtr_jobs(change_id) where change_id is not null;
create index if not exists mykrtr_jobs_official_edition on public.mykrtr_jobs using gin(edition jsonb_path_ops) where provider_id is not null or payload is not null;
do $$declare t text;begin foreach t in array array['official_alert_public','official_alert_public_history','official_alert_email_settings','official_alert_subscriptions','community_notification_ledger','official_alert_email_jobs','official_alert_email_events'] loop
 execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from anon,authenticated',t);execute format('grant all on public.%I to service_role',t);
end loop;end $$;
grant select on public.official_alert_public,public.official_alert_public_history to anon,authenticated;
create policy alerts_public_read on public.official_alert_public for select to anon,authenticated using(true);
create policy alerts_history_read on public.official_alert_public_history for select to anon,authenticated using(true);
grant select on public.official_alert_subscriptions to authenticated;
create policy alert_subscription_owner on public.official_alert_subscriptions for select to authenticated using(user_id=auth.uid());

create function public.official_alert_receive(p_snapshot jsonb,p_district text,p_change text,p_change_id uuid,p_email_enabled boolean default false) returns jsonb language plpgsql security invoker set search_path=public as $$
declare aid uuid:=(p_snapshot->>'id')::uuid;rev integer:=(p_snapshot->>'revision')::integer;previous official_alert_public;
 cfg official_alert_email_settings;linked jsonb;safe_snapshot jsonb:=p_snapshot-'eventReview';audience_org uuid;audience_category text;corrected_audience boolean;begin
 perform pg_advisory_xact_lock(hashtextextended('official-public/'||aid,0));
 if p_snapshot->>'status' not in ('active','resolved','expired','retracted','archived') or p_snapshot->>'publishedAt' is null or rev<1 then raise exception 'Only published alert revisions may be projected';end if;
 select * into previous from official_alert_public where id=aid for update;
 if previous.revision>rev then return jsonb_build_object('status','superseded','revision',previous.revision);end if;
 if previous.revision=rev then
  if previous.snapshot<>safe_snapshot then raise exception 'Revision conflicts with published content';end if;
  return jsonb_build_object('status','received','revision',rev);
 end if;
 insert into official_alert_public(id,revision,organization_id,district_key,snapshot,change_kind) values(aid,rev,(p_snapshot->>'organizationId')::uuid,p_district,safe_snapshot,p_change)
 on conflict(id) do update set revision=excluded.revision,snapshot=excluded.snapshot,change_kind=excluded.change_kind,updated_at=now();
 insert into official_alert_public_history values(aid,rev,safe_snapshot,p_change);
 if p_snapshot->'eventReview'->>'decision'='same_change' then
  for linked in select * from jsonb_array_elements(p_snapshot->'eventReview'->'changes') order by value->>'id' loop
   perform pg_advisory_xact_lock(hashtextextended('community-change/'||(linked->>'id'),0));
   if not exists(select 1 from mykrtr_event_changes c join events e on e.id=c.event_id where c.id=(linked->>'id')::uuid and e.district_key=p_district and coalesce(e.nrcs_source_id::text,e.id::text)=linked->>'sourceId') then raise exception 'Reviewed event association is invalid';end if;
   insert into official_alert_event_links values(aid,rev,(linked->>'id')::uuid);
   -- Also recognize messages accepted/prepared before this integration existed.
   insert into community_notification_ledger(user_id,change_id,provider_id,accepted_at,owner_kind,owner_job_id)
   select m.user_id,(linked->>'id')::uuid,j.provider_id,j.accepted_at,'event',j.id from mykrtr_jobs j join mykrtr_members m on m.id=j.member_id
   where (j.change_id=(linked->>'id')::uuid or j.edition @> jsonb_build_object('changes',jsonb_build_array(jsonb_build_object('id',linked->>'id'))))
   and (j.provider_id is not null or j.payload is not null) on conflict do nothing;
  end loop;
 end if;
 select * into cfg from official_alert_email_settings where singleton;
 corrected_audience:=p_change='material_correction' and previous.id is not null and previous.snapshot->>'categoryId' is distinct from p_snapshot->>'categoryId';
 audience_org:=(case when corrected_audience then previous.snapshot->>'organizationId' else p_snapshot->>'organizationId' end)::uuid;
 audience_category:=case when corrected_audience then previous.snapshot->>'categoryId' else p_snapshot->>'categoryId' end;
 -- No dormant backlog: only distribution events AFTER explicit activation qualify.
 if p_email_enabled and cfg.delivery_enabled and cfg.activated_at is not null and (p_snapshot->>'updatedAt')::timestamptz>=cfg.activated_at and p_change in ('initial','material_update','material_correction','resolution','retraction') then
  insert into official_alert_email_jobs(user_id,alert_id,revision,change_id,change_kind,original_organization_id,original_category_id)
  select s.user_id,aid,rev,p_change_id,p_change,audience_org,audience_category
  from official_alert_subscriptions s join auth.users u on u.id=s.user_id
  where not s.unsubscribed and s.consent_at is not null and u.email_confirmed_at is not null
  and s.selections @> jsonb_build_array(jsonb_build_object('organizationId',audience_org::text,'categoryIds',jsonb_build_array(audience_category)))
  and (p_change not in ('resolution','retraction') and not corrected_audience or exists(select 1 from official_alert_email_jobs j where j.alert_id=aid and j.user_id=s.user_id and (j.provider_id is not null or j.payload is not null)))
  on conflict(user_id,change_id) do nothing;
  -- A coordinated official notice may also satisfy an existing event subscriber.
  insert into official_alert_email_jobs(user_id,alert_id,revision,change_id,change_kind,original_organization_id,original_category_id)
  select distinct m.user_id,aid,rev,p_change_id,p_change,(p_snapshot->>'organizationId')::uuid,p_snapshot->>'categoryId'
  from mykrtr_jobs j join mykrtr_members m on m.id=j.member_id join official_alert_event_links l on l.event_change_id=j.change_id and l.alert_id=aid and l.revision=rev
  where m.change_emails and not m.paused and not m.unsubscribed and m.entitlement in ('paid','pilot','complimentary') and m.entitled_until>now()
  on conflict(user_id,change_id) do nothing;
 end if;
 return jsonb_build_object('status','received','revision',rev);
end $$;
revoke all on function public.official_alert_receive(jsonb,text,text,uuid,boolean) from public,anon,authenticated;
grant execute on function public.official_alert_receive(jsonb,text,text,uuid,boolean) to service_role;

create function public.official_alert_save_subscription(p jsonb,p_consent boolean) returns void language plpgsql security definer set search_path='' as $$
declare choice jsonb;begin
 if not (select enrollment_enabled from public.official_alert_email_settings where singleton) then raise exception 'Email enrollment is disabled';end if;
 if auth.uid() is null or not exists(select 1 from auth.users where id=auth.uid() and email_confirmed_at is not null) then raise exception 'Verified account required';end if;
 if jsonb_typeof(p)<>'array' or jsonb_array_length(p)>100 or not p_consent then raise exception 'Explicit subscription consent required';end if;
 for choice in select * from jsonb_array_elements(p) loop
  if jsonb_typeof(choice->'categoryIds')<>'array' or jsonb_array_length(choice->'categoryIds')=0 or (choice->>'organizationId')::uuid is null then raise exception 'Organization and category selections required';end if;
  if not exists(select 1 from public.official_alert_directory d where d.id=(choice->>'organizationId')::uuid and d.active and not exists(select 1 from jsonb_array_elements_text(choice->'categoryIds') c where not exists(select 1 from jsonb_array_elements(d.categories) cat where cat->>'id'=c))) then raise exception 'Choose active participating organizations and categories';end if;
 end loop;
 insert into public.official_alert_subscriptions(user_id,selections,consent_at,unsubscribed) values(auth.uid(),p,now(),false)
 on conflict(user_id) do update set selections=excluded.selections,consent_at=now(),unsubscribed=false,preference_version=official_alert_subscriptions.preference_version+1,updated_at=now();
end $$;
revoke all on function public.official_alert_save_subscription(jsonb,boolean) from public,anon;
grant execute on function public.official_alert_save_subscription(jsonb,boolean) to authenticated;
create function public.official_alert_unsubscribe(p_user uuid) returns void language sql security invoker set search_path=public as $$
 update official_alert_subscriptions set unsubscribed=true,preference_version=preference_version+1,updated_at=now() where user_id=p_user;
 update official_alert_email_jobs set state='cancelled' where user_id=p_user and state='queued'
$$;
revoke all on function public.official_alert_unsubscribe(uuid) from public,anon,authenticated;
grant execute on function public.official_alert_unsubscribe(uuid) to service_role;

create function public.official_alert_email_claim() returns setof public.official_alert_email_jobs language plpgsql security invoker set search_path=public as $$begin
 if not (select delivery_enabled from official_alert_email_settings where singleton) then return;end if;
 update official_alert_email_jobs j set state=case when payload is null then 'cancelled' else 'review' end,last_error='Superseded alert revision or expired condition; reconcile submitted content'
 where state in ('queued','claimed') and (exists(select 1 from official_alert_public_history newer where newer.alert_id=j.alert_id and newer.revision>j.revision and newer.change_kind in ('material_update','material_correction','resolution','retraction'))
 or j.change_kind in ('initial','material_update','material_correction') and exists(select 1 from official_alert_public current where current.id=j.alert_id and current.snapshot->>'expiresAt' is not null and (current.snapshot->>'expiresAt')::timestamptz<=now()));
 update official_alert_email_jobs set state='review',last_error='Provider idempotency window elapsed; reconcile before retry' where state in ('queued','claimed') and first_submission_at<now()-interval '23 hours';
 return query with due as(select j.id from official_alert_email_jobs j join official_alert_public_history h on h.alert_id=j.alert_id and h.revision=j.revision where (j.state='queued' and j.due_at<=now() or j.state='claimed' and j.lease_until<now()) order by case h.snapshot->>'priority' when 'critical' then 0 when 'urgent' then 1 else 2 end,j.due_at for update of j skip locked limit 100)
 update official_alert_email_jobs j set state='claimed',lease_token=gen_random_uuid(),lease_until=now()+interval '2 minutes',attempts=attempts+1 from due where j.id=due.id returning j.*;
end $$;
create function public.official_alert_email_prepare(p_id uuid,p_token uuid,p_payload jsonb,p_version bigint) returns jsonb language plpgsql security invoker set search_path=public as $$
#variable_conflict use_variable
declare j official_alert_email_jobs;s official_alert_subscriptions;email text;alert_eligible boolean;event_eligible boolean;linked uuid;begin
 select * into j from official_alert_email_jobs where id=p_id and lease_token=p_token and state='claimed' and lease_until>now() for update;
 if not found then raise exception 'Stale claim';end if;
 if exists(select 1 from official_alert_public_history newer where newer.alert_id=j.alert_id and newer.revision>j.revision and newer.change_kind in ('material_update','material_correction','resolution','retraction'))
 or j.change_kind in ('initial','material_update','material_correction') and exists(select 1 from official_alert_public current where current.id=j.alert_id and current.snapshot->>'expiresAt' is not null and (current.snapshot->>'expiresAt')::timestamptz<=now()) then
  update official_alert_email_jobs set state=case when payload is null then 'cancelled' else 'review' end,last_error='Alert superseded after preparation' where id=j.id;return null;
 end if;
 select * into s from official_alert_subscriptions where user_id=j.user_id for update;
 select lower(u.email) into email from auth.users u where u.id=j.user_id and email_confirmed_at is not null;
 for linked in select event_change_id from official_alert_event_links where alert_id=j.alert_id and revision=j.revision order by event_change_id loop
  perform pg_advisory_xact_lock(hashtextextended('community-change/'||linked,0));
 end loop;
 alert_eligible:=coalesce(s.user_id is not null and not s.unsubscribed and s.consent_at is not null and exists(select 1 from jsonb_array_elements(s.selections) choice where choice->>'organizationId'=j.original_organization_id::text and choice->'categoryIds' ? j.original_category_id),false);
 event_eligible:=exists(select 1 from mykrtr_members m join mykrtr_jobs event_job on event_job.member_id=m.id join official_alert_event_links l on l.event_change_id=event_job.change_id and l.alert_id=j.alert_id and l.revision=j.revision where m.user_id=j.user_id and m.change_emails and not m.paused and not m.unsubscribed and m.entitlement in ('paid','pilot','complimentary') and m.entitled_until>now());
 if not (select delivery_enabled from official_alert_email_settings where singleton) or not (alert_eligible or event_eligible) or email is null
 or exists(select 1 from mykrtr_suppressions where mykrtr_suppressions.email=email)
 or exists(select 1 from mykrtr_members where user_id=j.user_id and unsubscribed)
 then update official_alert_email_jobs set state='cancelled',last_error='Current consent or delivery eligibility changed' where id=j.id;return null;end if;
 if alert_eligible and s.preference_version<>p_version then raise exception 'Preferences changed';end if;
 if j.payload is not null and (j.preference_version<>p_version or j.recipient<>email) then update official_alert_email_jobs set state='review',last_error='Recipient or consent changed after submission' where id=j.id;return null;end if;
 if j.payload is null then
  if p_payload->'to'<>jsonb_build_array(email) then raise exception 'Recipient mismatch';end if;
  if exists(select 1 from official_alert_event_links where alert_id=j.alert_id and revision=j.revision) and not exists(
   select 1 from official_alert_event_links l where l.alert_id=j.alert_id and l.revision=j.revision and not exists(select 1 from community_notification_ledger n where n.user_id=j.user_id and n.change_id=l.event_change_id and n.channel='email')
  ) then update official_alert_email_jobs set state='cancelled',last_error='Event changes already communicated or reserved' where id=j.id;return null;end if;
  insert into community_notification_ledger(user_id,change_id,owner_kind,owner_job_id) values(j.user_id,j.change_id,'official',j.id) on conflict do nothing;
  if not found then update official_alert_email_jobs set state='cancelled',last_error='Underlying change already reserved' where id=j.id;return null;end if;
  for linked in select event_change_id from official_alert_event_links where alert_id=j.alert_id and revision=j.revision order by event_change_id loop
   perform pg_advisory_xact_lock(hashtextextended('community-change/'||linked,0));
   insert into community_notification_ledger(user_id,change_id,owner_kind,owner_job_id) values(j.user_id,linked,'official',j.id) on conflict do nothing;
  end loop;
  update official_alert_email_jobs set payload=p_payload,recipient=email,preference_version=p_version,first_submission_at=now() where id=j.id;
  return p_payload;
 end if;
 return j.payload;
end $$;
create function public.official_alert_email_finish(p_id uuid,p_token uuid,p_provider text,p_error text,p_retry boolean default false) returns void language plpgsql security invoker set search_path=public as $$
declare j official_alert_email_jobs;e record;begin
 update official_alert_email_jobs set state=case when p_provider is not null then 'accepted' when p_retry then 'queued' else 'failed' end,
 provider_id=p_provider,last_error=left(p_error,1000),due_at=now()+make_interval(secs=>least(3600,30*power(2,least(attempts,7))::int)),lease_until=null
 where id=p_id and lease_token=p_token and state in ('claimed','batched') returning * into j;
 if not found then raise exception 'Stale claim';end if;
 if p_provider is not null then
  update community_notification_ledger set provider_id=p_provider,accepted_at=now() where user_id=j.user_id and change_id=j.change_id and channel='email';
  for e in select * from official_alert_email_events where provider_id=p_provider order by event_at loop
   perform official_alert_email_event(e.id,e.provider_id,e.event_type,e.event_at);
  end loop;
 end if;
end $$;
create function public.official_alert_email_event(p_id text,p_provider text,p_type text,p_time timestamptz) returns void language plpgsql security invoker set search_path=public as $$
declare j official_alert_email_jobs;begin
 insert into official_alert_email_events values(p_id,p_provider,p_type,p_time) on conflict do nothing;
 select * into j from official_alert_email_jobs where provider_id=p_provider limit 1;
 if j.id is null then return;end if;
 if p_type in ('email.bounced','email.complained','email.suppressed') then
  insert into mykrtr_suppressions(email,reason) values(j.recipient,p_type) on conflict(email) do update set reason=excluded.reason;
 end if;
 update official_alert_email_jobs set state=case p_type when 'email.delivered' then 'delivered' when 'email.bounced' then 'bounced' when 'email.complained' then 'complained' when 'email.suppressed' then 'suppressed' when 'email.failed' then 'failed' else state end
 where id=j.id and state not in ('bounced','complained','suppressed');
end $$;
revoke all on function public.official_alert_email_claim(),public.official_alert_email_prepare(uuid,uuid,jsonb,bigint),public.official_alert_email_finish(uuid,uuid,text,text,boolean),public.official_alert_email_event(text,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.official_alert_email_claim(),public.official_alert_email_prepare(uuid,uuid,jsonb,bigint),public.official_alert_email_finish(uuid,uuid,text,text,boolean),public.official_alert_email_event(text,text,text,timestamptz) to service_role;

do $$begin
 if to_regprocedure('public.mykrtr_prepare(uuid,uuid,jsonb,jsonb,text,bigint)') is not null then
  alter function public.mykrtr_prepare(uuid,uuid,jsonb,jsonb,text,bigint) rename to mykrtr_prepare_before_official_alerts;
 end if;
end $$;
create function public.mykrtr_prepare(p_id uuid,p_token uuid,p_payload jsonb,p_edition jsonb,p_email text,p_version bigint) returns jsonb language plpgsql security invoker set search_path=public as $$
declare prepared jsonb;j mykrtr_jobs;user_id_value uuid;change_id_value uuid;reservation community_notification_ledger;begin
 select * into j from mykrtr_jobs where id=p_id;select user_id into user_id_value from mykrtr_members where id=j.member_id;
 for change_id_value in select distinct (value->>'id')::uuid from jsonb_array_elements(coalesce(p_edition->'changes','[]'::jsonb)) order by 1 loop
  perform pg_advisory_xact_lock(hashtextextended('community-change/'||change_id_value,0));
  select * into reservation from community_notification_ledger where user_id=user_id_value and change_id=change_id_value and channel='email';
  if found and (reservation.owner_kind is distinct from 'event' or reservation.owner_job_id is distinct from p_id) then
   update mykrtr_jobs set state=case when payload is not null then 'review' when j.kind='change' and j.change_id=change_id_value then 'cancelled' else 'queued' end,due_at=now()+interval '30 seconds',last_error='Coordinated change reserved elsewhere; refresh edition without duplicate change' where id=p_id and claim_token=p_token;
   return null;
  end if;
 end loop;
 prepared:=mykrtr_prepare_before_official_alerts(p_id,p_token,p_payload,p_edition,p_email,p_version);
 if prepared is null then return null;end if;
 for change_id_value in select distinct (value->>'id')::uuid from jsonb_array_elements(coalesce(p_edition->'changes','[]'::jsonb)) loop
  insert into community_notification_ledger(user_id,change_id,owner_kind,owner_job_id) values(user_id_value,change_id_value,'event',p_id) on conflict do nothing;
 end loop;
 return prepared;
end $$;
revoke all on function public.mykrtr_prepare(uuid,uuid,jsonb,jsonb,text,bigint) from public,anon,authenticated;
grant execute on function public.mykrtr_prepare(uuid,uuid,jsonb,jsonb,text,bigint) to service_role;
create function public.official_alert_event_notification_counts(p_ids uuid[]) returns jsonb language sql security invoker set search_path=public as $$
 select coalesce(jsonb_agg(to_jsonb(counts)),'[]'::jsonb) from (select change_id,state,count(*) as count from mykrtr_jobs where change_id=any(p_ids) group by change_id,state) counts
$$;
revoke all on function public.official_alert_event_notification_counts(uuid[]) from public,anon,authenticated;
grant execute on function public.official_alert_event_notification_counts(uuid[]) to service_role;

create function public.official_alert_preserve_history() returns trigger language plpgsql set search_path='' as $$begin raise exception 'Published official alert history cannot be deleted or rewritten';end $$;
create trigger official_public_history_immutable before update or delete on public.official_alert_public_history for each row execute function public.official_alert_preserve_history();
create trigger official_public_history_no_truncate before truncate on public.official_alert_public_history for each statement execute function public.official_alert_preserve_history();
revoke all on function public.official_alert_preserve_history() from public,anon,authenticated;
-- Separate projection storage deliberately stays outside legacy alerts cleanup.
-- BEGIN GENERATED EMAIL BATCHES
-- Installed into the CMS migration by scripts/official-alerts-seed.cjs.
-- Batches retain exact membership/payload across retries; no regrouping after an
-- uncertain provider outcome. Current consent is checked again before each send.
create table public.official_alert_email_batches(
 id uuid primary key default gen_random_uuid(),job_ids uuid[] not null,payload jsonb not null,
 state text not null default 'queued' check(state in ('queued','claimed','accepted','failed','review')),
 lease_token uuid,lease_until timestamptz,attempts integer not null default 0,due_at timestamptz not null default now(),
 first_submission_at timestamptz,last_error text,priority integer not null default 2
);
alter table public.official_alert_email_batches enable row level security;
revoke all on public.official_alert_email_batches from anon,authenticated;
grant all on public.official_alert_email_batches to service_role;
create index official_batches_due on public.official_alert_email_batches(state,priority,due_at);
create index official_batches_lease on public.official_alert_email_batches(lease_until) where state='claimed';
create function public.official_alert_email_claim_inputs() returns setof jsonb language sql security invoker set search_path=public as $$
 with claimed as(select * from official_alert_email_claim())
 select to_jsonb(c)||jsonb_build_object('email',lower(u.email),'snapshot',coalesce(current.snapshot,h.snapshot),'current_version',coalesce(s.preference_version,0))
 from claimed c join auth.users u on u.id=c.user_id join official_alert_public_history h on h.alert_id=c.alert_id and h.revision=c.revision
 left join official_alert_public current on current.id=c.alert_id
 left join official_alert_subscriptions s on s.user_id=c.user_id
$$;
create function public.official_alert_email_create_batch(p jsonb) returns uuid language plpgsql security invoker set search_path=public as $$
declare item jsonb;j official_alert_email_jobs;prepared jsonb;payload jsonb:='[]';ids uuid[]:='{}';bid uuid;begin
 if jsonb_typeof(p)<>'array' or jsonb_array_length(p)>100 then raise exception 'Batch size must be at most 100';end if;
 if not(select delivery_enabled from official_alert_email_settings where singleton) then return null;end if;
 for item in select * from jsonb_array_elements(p) loop
  select * into j from official_alert_email_jobs where id=(item->>'id')::uuid and lease_token=(item->>'token')::uuid and state='claimed' and lease_until>now() for update;
  if not found then continue;end if;
  prepared:=official_alert_email_prepare(j.id,j.lease_token,item->'payload',(item->>'version')::bigint);
  if prepared is not null then payload:=payload||jsonb_build_array(prepared);ids:=array_append(ids,j.id);end if;
 end loop;
 if cardinality(ids)=0 then return null;end if;
 insert into official_alert_email_batches(job_ids,payload,priority) values(ids,payload,(select min(case h.snapshot->>'priority' when 'critical' then 0 when 'urgent' then 1 else 2 end) from official_alert_email_jobs queued join official_alert_public_history h on h.alert_id=queued.alert_id and h.revision=queued.revision where queued.id=any(ids))) returning id into bid;
 update official_alert_email_jobs set state='batched' where id=any(ids);
 return bid;
end $$;
create function public.official_alert_email_batch_claim() returns setof public.official_alert_email_batches language plpgsql security invoker set search_path=public as $$begin
 if not(select delivery_enabled from official_alert_email_settings where singleton) then return;end if;
 update official_alert_email_batches set state='review',last_error='Provider idempotency window expired; reconcile before retry' where state in ('queued','claimed') and first_submission_at<now()-interval '23 hours';
 return query with due as(select id from official_alert_email_batches where state='queued' and due_at<=now() or state='claimed' and lease_until<now() order by priority,due_at for update skip locked limit 1)
 update official_alert_email_batches b set state='claimed',lease_token=gen_random_uuid(),lease_until=now()+interval '2 minutes',attempts=attempts+1 from due where b.id=due.id returning b.*;
end $$;
create function public.official_alert_email_batch_verify(p_id uuid,p_token uuid) returns jsonb language plpgsql security invoker set search_path=public as $$
declare b official_alert_email_batches;j official_alert_email_jobs;prepared jsonb;begin
 select * into b from official_alert_email_batches where id=p_id and lease_token=p_token and state='claimed' and lease_until>now() for update;
 if not found then raise exception 'Stale batch lease';end if;
 if not(select delivery_enabled from official_alert_email_settings where singleton) then return null;end if;
 for j in select * from official_alert_email_jobs where id=any(b.job_ids) order by id for update loop
  -- Reuse the same atomic eligibility checks; never mutate a submitted batch.
  update official_alert_email_jobs set state='claimed',lease_until=now()+interval '2 minutes' where id=j.id;
  begin
   prepared:=official_alert_email_prepare(j.id,j.lease_token,j.payload,j.preference_version);
  exception when others then prepared:=null;end;
  update official_alert_email_jobs set state='batched' where id=j.id and state='claimed';
  if prepared is null then
   update official_alert_email_batches set state='review',last_error='Recipient eligibility changed; reconcile immutable batch before resending' where id=b.id;
   return null;
  end if;
 end loop;
 update official_alert_email_batches set first_submission_at=coalesce(first_submission_at,now()) where id=b.id;
 return b.payload;
end $$;
create function public.official_alert_email_batch_finish(p_id uuid,p_token uuid,p_ids jsonb,p_error text,p_retry boolean) returns void language plpgsql security invoker set search_path=public as $$
declare b official_alert_email_batches;j official_alert_email_jobs;idx integer:=0;begin
 select * into b from official_alert_email_batches where id=p_id and lease_token=p_token and state='claimed' for update;
 if not found then raise exception 'Stale batch lease';end if;
 if p_ids is not null then
  if jsonb_typeof(p_ids)<>'array' or jsonb_array_length(p_ids)<>cardinality(b.job_ids) then
   update official_alert_email_batches set state='review',last_error='Provider batch response incomplete; reconcile before resending' where id=b.id;return;
  end if;
  foreach p_id in array b.job_ids loop
   select * into j from official_alert_email_jobs where id=p_id;
   perform official_alert_email_finish(j.id,j.lease_token,p_ids->>idx,null,false);idx:=idx+1;
  end loop;
  update official_alert_email_batches set state='accepted',lease_until=null where id=b.id;
 else
  update official_alert_email_batches set state=case when p_retry then 'queued' else 'review' end,last_error=left(p_error,1000),lease_until=null,due_at=now()+make_interval(secs=>least(3600,30*power(2,least(attempts,7))::int)) where id=b.id;
 end if;
end $$;
revoke all on function public.official_alert_email_claim_inputs(),public.official_alert_email_create_batch(jsonb),public.official_alert_email_batch_claim(),public.official_alert_email_batch_verify(uuid,uuid),public.official_alert_email_batch_finish(uuid,uuid,jsonb,text,boolean) from public,anon,authenticated;
grant execute on function public.official_alert_email_claim_inputs(),public.official_alert_email_create_batch(jsonb),public.official_alert_email_batch_claim(),public.official_alert_email_batch_verify(uuid,uuid),public.official_alert_email_batch_finish(uuid,uuid,jsonb,text,boolean) to service_role;
create function public.official_alert_delivery_metrics(p_alert uuid) returns jsonb language sql security invoker set search_path=public as $$
 select jsonb_build_object('states',(select coalesce(jsonb_agg(to_jsonb(counts)),'[]'::jsonb) from (select state,count(*) as count from official_alert_email_jobs where alert_id=p_alert group by state)counts),
 'oldestQueuedAt',(select min(due_at) from official_alert_email_jobs where alert_id=p_alert and state='queued'),
 'batchesNeedingReview',(select count(*) from official_alert_email_batches b where b.state='review' and exists(select 1 from official_alert_email_jobs j where j.id=any(b.job_ids) and j.alert_id=p_alert)))
$$;
revoke all on function public.official_alert_delivery_metrics(uuid) from public,anon,authenticated;
grant execute on function public.official_alert_delivery_metrics(uuid) to service_role;

-- END GENERATED EMAIL BATCHES
commit;
