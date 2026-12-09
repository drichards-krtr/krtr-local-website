begin;
set local lock_timeout='5s';
alter table public.mykrtr_settings add column paid_launch_authorized boolean not null default false;
alter table public.mykrtr_settings add column pilot_offer_enabled boolean not null default false;
create table public.mykrtr_pilot_transitions(
 member_id uuid primary key references public.mykrtr_members on delete cascade,
 decision text not null check(decision in ('grace_extended','existing_access_preserved','access_ended_preserved','grace_window_missed')),
 before_access jsonb not null,after_access jsonb not null,created_at timestamptz not null default now()
);
alter table public.mykrtr_pilot_transitions enable row level security;
revoke all on public.mykrtr_pilot_transitions from public,anon,authenticated;
grant all on public.mykrtr_pilot_transitions to service_role;
alter table public.mykrtr_jobs drop constraint mykrtr_jobs_kind_check;
alter table public.mykrtr_jobs add constraint mykrtr_jobs_kind_check check(kind in ('digest','change','pilot_offer'));

-- February access is complimentary, never an automatically charged subscription.
-- Preserve withdrawal, paid/complimentary grants, preferences and email consent.
create function public.mykrtr_pilot_transition() returns int language plpgsql security invoker set search_path='' as $$
declare m public.mykrtr_members;before_j jsonb;after_j jsonb;decision_value text;n int:=0;
 grace_end timestamptz:='2027-02-07 00:00:00 America/Chicago';begin
 if now()<'2027-02-01 00:00:00 America/Chicago'::timestamptz then return 0;end if;
 for m in select * from public.mykrtr_members x where x.trial_registered_at is not null
 and not exists(select 1 from public.mykrtr_pilot_transitions t where t.member_id=x.id)
 order by x.id for update skip locked limit 200 loop
  before_j:=jsonb_build_object('entitlement',m.entitlement,'from',m.entitled_from,'until',m.entitled_until);
  if m.entitlement='ended' then decision_value:='access_ended_preserved';
  elsif now()>=grace_end then decision_value:='grace_window_missed';
  elsif m.entitlement in ('pilot','complimentary','paid') and m.entitled_until is not null and m.entitled_until<grace_end then
   update public.mykrtr_members set entitlement=case when entitlement='pilot' then 'complimentary' else entitlement end,entitled_until=grace_end,updated_at=now() where id=m.id returning * into m;
   decision_value:='grace_extended';
  else decision_value:='existing_access_preserved';end if;
  after_j:=jsonb_build_object('entitlement',m.entitlement,'from',m.entitled_from,'until',m.entitled_until);
  insert into public.mykrtr_pilot_transitions(member_id,decision,before_access,after_access) values(m.id,decision_value,before_j,after_j);
  insert into public.mykrtr_audit(member_id,action,detail) values(m.id,'pilot_transition',jsonb_build_object('decision',decision_value,'before',before_j,'after',after_j));
  n:=n+1;
 end loop;
 return n;
end $$;

-- Same durable queue, provider idempotency, bounce suppression and monitoring as
-- editions. A distinct kind leaves January digest guards and seen-content alone.
create function public.mykrtr_pilot_enqueue() returns int language plpgsql security invoker set search_path='' as $$
declare n int;begin
 if now()<'2027-02-01 05:00:00 America/Chicago'::timestamptz or now()>='2027-02-02 00:00:00 America/Chicago'::timestamptz
 or not exists(select 1 from public.mykrtr_settings where singleton and sending_enabled and paid_launch_authorized and pilot_offer_enabled) then return 0;end if;
 insert into public.mykrtr_jobs(member_id,kind,service_date,job_key,preference_version)
 select m.id,'pilot_offer','2027-02-01','pilot_offer/2027/'||m.id,m.preference_version
 from public.mykrtr_members m join auth.users u on u.id=m.user_id
 join public.mykrtr_pilot_transitions t on t.member_id=m.id
 where m.trial_registered_at is not null and m.entitlement in ('pilot','complimentary','paid')
 and not m.paused and not m.unsubscribed and m.consented_at is not null and u.email_confirmed_at is not null
 and not exists(select 1 from public.mykrtr_suppressions s where s.email=lower(u.email))
 on conflict(job_key) do nothing;
 get diagnostics n=row_count;return n;
end $$;

alter function public.mykrtr_prepare(uuid,uuid,jsonb,jsonb,text,bigint) rename to mykrtr_prepare_before_pilot_offer;
create function public.mykrtr_prepare(p_id uuid,p_token uuid,p_payload jsonb,p_edition jsonb,p_email text,p_version bigint) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare j public.mykrtr_jobs;m public.mykrtr_members;address text;snapshot jsonb;begin
 select * into j from public.mykrtr_jobs where id=p_id;
 if j.kind is distinct from 'pilot_offer' then
  return public.mykrtr_prepare_before_pilot_offer(p_id,p_token,p_payload,p_edition,p_email,p_version);
 end if;
 select * into j from public.mykrtr_jobs where id=p_id and claim_token=p_token and state='claimed' and lease_until>now() for update;
 if not found then raise exception 'Job lease expired';end if;
 select * into m from public.mykrtr_members where id=j.member_id for update;
 select lower(email) into address from auth.users where id=m.user_id and email_confirmed_at is not null;
 if now()<'2027-02-01 05:00:00 America/Chicago'::timestamptz or now()>='2027-02-02 00:00:00 America/Chicago'::timestamptz
 or not exists(select 1 from public.mykrtr_settings where singleton and sending_enabled and paid_launch_authorized and pilot_offer_enabled)
 or m.trial_registered_at is null or m.entitlement not in ('pilot','complimentary','paid') or m.paused or m.unsubscribed or m.consented_at is null
 or address is null or address<>lower(p_email) or exists(select 1 from public.mykrtr_suppressions where email=address) then
  update public.mykrtr_jobs set state=case when payload is null then 'cancelled' else 'review' end,last_error='Pilot follow-up no longer eligible' where id=j.id;return null;
 end if;
 snapshot:=jsonb_build_object('entitlement',m.entitlement,'until',extract(epoch from m.entitled_until));
 if m.preference_version<>p_version or p_edition->'pilot_access' is distinct from snapshot then raise exception 'Pilot account changed; reload before submission';end if;
 if j.payload is not null and (j.preference_version<>m.preference_version or j.recipient<>address or j.edition->'pilot_access' is distinct from snapshot) then
  update public.mykrtr_jobs set state='review',last_error='Pilot offer changed after first submission; reconcile provider outcome' where id=j.id;return null;
 end if;
 if j.payload is null then
  update public.mykrtr_jobs set payload=p_payload,edition=p_edition,recipient=address,preference_version=m.preference_version,first_submission_at=now() where id=j.id returning * into j;
 end if;
 return j.payload;
end $$;

create function public.mykrtr_pilot_report() returns jsonb language sql security invoker set search_path='' as $$
select jsonb_build_object(
 'registered',(select count(*) from public.mykrtr_members where trial_registered_at is not null),
 'unprocessed',(select count(*) from public.mykrtr_members m where trial_registered_at is not null and not exists(select 1 from public.mykrtr_pilot_transitions t where t.member_id=m.id)),
 'would_extend',(select count(*) from public.mykrtr_members where trial_registered_at is not null and entitlement in ('pilot','complimentary','paid') and entitled_until<'2027-02-07 00:00:00 America/Chicago'::timestamptz),
 'eligible_followup',(select count(*) from public.mykrtr_members m join auth.users u on u.id=m.user_id where m.trial_registered_at is not null and m.entitlement in ('pilot','complimentary','paid') and not m.paused and not m.unsubscribed and m.consented_at is not null and u.email_confirmed_at is not null and not exists(select 1 from public.mykrtr_suppressions s where s.email=lower(u.email))),
 'transitions',coalesce((select jsonb_object_agg(decision,n) from (select decision,count(*) n from public.mykrtr_pilot_transitions group by decision)x),'{}'::jsonb),
 'offers',coalesce((select jsonb_object_agg(state,n) from (select state,count(*) n from public.mykrtr_jobs where kind='pilot_offer' group by state)x),'{}'::jsonb),
 'launch_authorized',(select paid_launch_authorized from public.mykrtr_settings where singleton),
 'offer_enabled',(select pilot_offer_enabled from public.mykrtr_settings where singleton)
);
$$;
revoke all on function public.mykrtr_pilot_transition(),public.mykrtr_pilot_enqueue(),public.mykrtr_pilot_report(),public.mykrtr_prepare(uuid,uuid,jsonb,jsonb,text,bigint) from public,anon,authenticated;
grant execute on function public.mykrtr_pilot_transition(),public.mykrtr_pilot_enqueue(),public.mykrtr_pilot_report(),public.mykrtr_prepare(uuid,uuid,jsonb,jsonb,text,bigint) to service_role;
notify pgrst,'reload schema';
commit;
