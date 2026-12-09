begin;
set local lock_timeout='5s';
alter table public.mykrtr_members add column entitled_from timestamptz;
alter table public.mykrtr_members add column trial_registered_at timestamptz;
alter table public.mykrtr_members add constraint mykrtr_access_window check(entitled_from is null or entitled_until is null or entitled_until>entitled_from);
alter table public.mykrtr_settings add column trial_signup_enabled boolean not null default false;
alter table public.mykrtr_settings add column trial_signup_closes_at timestamptz not null default '2027-01-01 00:00:00 America/Chicago';
alter table public.mykrtr_settings add column trial_delivery_starts_at timestamptz not null default '2027-01-01 00:00:00 America/Chicago';
alter table public.mykrtr_settings add column trial_delivery_ends_at timestamptz not null default '2027-02-01 00:00:00 America/Chicago';
alter table public.mykrtr_settings add constraint mykrtr_trial_dates check(trial_signup_closes_at<=trial_delivery_starts_at and trial_delivery_starts_at<trial_delivery_ends_at);

-- Explicitly public enrollment, not an allowlist or an invitation-token entitlement.
-- The only grant available here is the fixed trial window controlled by the publisher.
create function public.mykrtr_enroll_trial(p jsonb,p_consent boolean) returns public.mykrtr_members
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();m public.mykrtr_members;s public.mykrtr_settings;
begin
 if u is null or not exists(select 1 from auth.users where id=u and email_confirmed_at is not null) then raise exception 'Verified email required';end if;
 -- Serialize enrollment and preference writes through the same member identity.
 perform pg_advisory_xact_lock(hashtextextended('mykrtr-enroll:'||u::text,0));
 select * into m from public.mykrtr_members where user_id=u for update;
 if m.trial_registered_at is not null then
  return public.mykrtr_save_preferences(p,p_consent);
 end if;
 select * into s from public.mykrtr_settings where singleton for share;
 if not found or not s.trial_signup_enabled or now()>=s.trial_signup_closes_at then raise exception 'Trial signup is closed. Complete registration by December 31, 2026, Central time.';end if;
 if p_consent is distinct from true then raise exception 'Confirm your trial email preferences and consent';end if;
 m:=public.mykrtr_save_preferences(p,true);
 if m.entitlement in ('paid','complimentary') and m.entitled_until>now() then
  update public.mykrtr_members set trial_registered_at=now(),updated_at=now() where id=m.id returning * into m;
 else
  update public.mykrtr_members set entitlement='pilot',entitled_from=s.trial_delivery_starts_at,entitled_until=s.trial_delivery_ends_at,trial_registered_at=now(),updated_at=now() where id=m.id returning * into m;
 end if;
 insert into public.mykrtr_audit(actor,member_id,action,detail) values(u,m.id,'trial_registered',jsonb_build_object('delivery_from',s.trial_delivery_starts_at,'delivery_until',s.trial_delivery_ends_at,'signup_closes',s.trial_signup_closes_at));
 return m;
end $$;
revoke all on function public.mykrtr_enroll_trial(jsonb,boolean) from public,anon;
grant execute on function public.mykrtr_enroll_trial(jsonb,boolean) to authenticated;

create function public.mykrtr_set_trial_signup(p_actor uuid,p_enabled boolean) returns void
language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.profiles where id=p_actor and is_admin) then raise exception 'Administrator required';end if;
 if p_enabled and now()>=(select trial_signup_closes_at from public.mykrtr_settings where singleton) then raise exception 'Trial signup deadline has passed';end if;
 update public.mykrtr_settings set trial_signup_enabled=p_enabled,updated_at=now() where singleton;
 insert into public.mykrtr_audit(actor,action,detail) values(p_actor,'trial_signup_setting',jsonb_build_object('enabled',p_enabled));
end $$;
revoke all on function public.mykrtr_set_trial_signup(uuid,boolean) from public,anon,authenticated;
grant execute on function public.mykrtr_set_trial_signup(uuid,boolean) to service_role;

-- Preserve the existing receiver guards, retry semantics and grants. Add start
-- checks at both enqueue and final preparation; the end checks already exist.
do $$declare definition text;begin
 definition:=pg_get_functiondef('public.mykrtr_save_preferences(jsonb,boolean)'::regprocedure);
 if strpos(definition,'not p_consent')=0 then raise exception 'Consent definition changed; review null-consent hardening';end if;
 execute replace(definition,'not p_consent','(p_consent is distinct from true)');
 definition:=pg_get_functiondef('public.mykrtr_enqueue()'::regprocedure);
 if strpos(definition,'m.entitled_until>now()')=0 then raise exception 'Enqueue definition changed; review start-window migration';end if;
 execute replace(definition,'m.entitled_until>now()','m.entitled_until>now() and (m.entitled_from is null or m.entitled_from<=now())');
 definition:=pg_get_functiondef('public.mykrtr_prepare(uuid,uuid,jsonb,jsonb,text,bigint)'::regprocedure);
 if strpos(definition,'m.entitled_until<=now()')=0 then raise exception 'Prepare definition changed; review start-window migration';end if;
 execute replace(definition,'m.entitled_until<=now()','m.entitled_until<=now() or m.entitled_from>now()');
 -- Explicit staff grants remain immediate and audited, rather than inheriting
 -- the January start date from an older trial enrollment.
 definition:=pg_get_functiondef('public.mykrtr_admin(uuid,text,uuid,jsonb)'::regprocedure);
 if strpos(definition,'entitled_until=until_time')=0 then raise exception 'Admin definition changed; review start-window migration';end if;
 execute replace(definition,'entitled_until=until_time','entitled_from=null,entitled_until=until_time');
end $$;
notify pgrst,'reload schema';
commit;
