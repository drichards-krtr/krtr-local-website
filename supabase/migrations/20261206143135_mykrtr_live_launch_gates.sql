begin;
-- Separate live ledger. Sandbox evidence can never authorize production delivery.
create table public.mykrtr_live_billing_accounts(
 member_id uuid primary key references public.mykrtr_members(id),
 mode text not null default 'live' check(mode='live'),
 customer_id text unique,subscription_id text unique,phase text not null default 'new' check(phase in ('new','setup','creating','subscribed','review')),
 attempt_id uuid not null default gen_random_uuid(),attempt_started_at timestamptz not null default now(),
 session_id text unique,trial_used_at timestamptz,terms_version text,agreed_at timestamptz,
 creation jsonb,state jsonb,last_synced_at timestamptz,last_error text,
 lease_token uuid,lease_until timestamptz,created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create table public.mykrtr_live_billing_invoices(
 invoice_id text primary key,member_id uuid not null references public.mykrtr_members(id),subscription_id text not null,
 fact jsonb not null,failed_at bigint,updated_at timestamptz not null default now()
);
create index mykrtr_live_billing_invoices_member on public.mykrtr_live_billing_invoices(member_id);
create table public.mykrtr_live_billing_events(
 event_id text primary key,type text not null,object_id text not null,event_created bigint not null,
 state text not null default 'pending' check(state in ('pending','processing','done','review')),
 attempts int not null default 0,due_at timestamptz not null default now(),lease_token uuid,lease_until timestamptz,
 last_error text,created_at timestamptz not null default now(),processed_at timestamptz
);
create index mykrtr_live_billing_events_due on public.mykrtr_live_billing_events(state,due_at);
alter table public.mykrtr_live_billing_accounts enable row level security;
alter table public.mykrtr_live_billing_invoices enable row level security;
alter table public.mykrtr_live_billing_events enable row level security;
revoke all on public.mykrtr_live_billing_accounts,public.mykrtr_live_billing_invoices,public.mykrtr_live_billing_events from public,anon,authenticated;
grant all on public.mykrtr_live_billing_accounts,public.mykrtr_live_billing_invoices,public.mykrtr_live_billing_events to service_role;

create function public.mykrtr_live_billing_lock(p_member uuid) returns public.mykrtr_live_billing_accounts
language plpgsql security invoker set search_path='' as $$
declare a public.mykrtr_live_billing_accounts;begin
 insert into public.mykrtr_live_billing_accounts(member_id) values(p_member) on conflict do nothing;
 select * into a from public.mykrtr_live_billing_accounts where member_id=p_member for update;
 if a.lease_until>now() then raise exception 'Billing operation in progress';end if;
 update public.mykrtr_live_billing_accounts set lease_token=gen_random_uuid(),lease_until=now()+interval '2 minutes',updated_at=now() where member_id=p_member returning * into a;
 return a;
end $$;
create function public.mykrtr_live_billing_commit(p_member uuid,p_token uuid,p_patch jsonb,p_invoices jsonb default null) returns public.mykrtr_live_billing_accounts
language plpgsql security invoker set search_path='' as $$
declare a public.mykrtr_live_billing_accounts;i jsonb;begin
 select * into a from public.mykrtr_live_billing_accounts where member_id=p_member and lease_token=p_token and lease_until>now() for update;
 if not found then raise exception 'Stale billing lease';end if;
 if exists(select 1 from jsonb_object_keys(p_patch) k where k not in ('customer_id','subscription_id','phase','session_id','trial_used_at','terms_version','agreed_at','creation','state','last_synced_at','last_error','attempt_id','attempt_started_at')) then raise exception 'Invalid billing patch';end if;
 update public.mykrtr_live_billing_accounts set
 customer_id=case when p_patch?'customer_id' then p_patch->>'customer_id' else customer_id end,
 subscription_id=case when p_patch?'subscription_id' then p_patch->>'subscription_id' else subscription_id end,
 session_id=case when p_patch?'session_id' then p_patch->>'session_id' else session_id end,
 phase=coalesce(p_patch->>'phase',phase),creation=case when p_patch?'creation' then p_patch->'creation' else creation end,
 state=case when p_patch?'state' then p_patch->'state' else state end,
 trial_used_at=coalesce(trial_used_at,(p_patch->>'trial_used_at')::timestamptz),
 terms_version=coalesce(p_patch->>'terms_version',terms_version),agreed_at=coalesce((p_patch->>'agreed_at')::timestamptz,agreed_at),
 last_synced_at=coalesce((p_patch->>'last_synced_at')::timestamptz,last_synced_at),
 last_error=case when p_patch?'last_error' then left(p_patch->>'last_error',500) else last_error end,
 attempt_id=coalesce((p_patch->>'attempt_id')::uuid,attempt_id),attempt_started_at=coalesce((p_patch->>'attempt_started_at')::timestamptz,attempt_started_at),updated_at=now()
 where member_id=p_member returning * into a;
 if p_invoices is not null then
  for i in select value from jsonb_array_elements(p_invoices) loop
   if i->>'subscription' is distinct from a.subscription_id then raise exception 'Invoice ownership mismatch';end if;
   insert into public.mykrtr_live_billing_invoices(invoice_id,member_id,subscription_id,fact,failed_at)
    values(i->>'id',p_member,a.subscription_id,i,(i->>'failedAt')::bigint)
    on conflict(invoice_id) do update set fact=excluded.fact,
     failed_at=case when mykrtr_live_billing_invoices.failed_at is null then excluded.failed_at when excluded.failed_at is null then mykrtr_live_billing_invoices.failed_at else least(mykrtr_live_billing_invoices.failed_at,excluded.failed_at) end,updated_at=now()
    where mykrtr_live_billing_invoices.member_id=p_member and mykrtr_live_billing_invoices.subscription_id=a.subscription_id;
   if not found then raise exception 'Invoice belongs to another member';end if;
  end loop;
 end if;
 insert into public.mykrtr_audit(member_id,action,detail) values(p_member,'live_billing_sync',jsonb_build_object('phase',a.phase,'subscription',a.subscription_id));
 return a;
end $$;
create function public.mykrtr_live_billing_claim_events() returns setof public.mykrtr_live_billing_events
language sql security invoker set search_path='' as $$
 with due as(select event_id from public.mykrtr_live_billing_events where (state='pending' and due_at<=now() or state='processing' and lease_until<now()) order by due_at for update skip locked limit 5)
 update public.mykrtr_live_billing_events e set state='processing',lease_token=gen_random_uuid(),lease_until=now()+interval '3 minutes',attempts=attempts+1 from due where e.event_id=due.event_id returning e.*;
$$;
revoke all on function public.mykrtr_live_billing_lock(uuid),public.mykrtr_live_billing_commit(uuid,uuid,jsonb,jsonb),public.mykrtr_live_billing_claim_events() from public,anon,authenticated;
grant execute on function public.mykrtr_live_billing_lock(uuid),public.mykrtr_live_billing_commit(uuid,uuid,jsonb,jsonb),public.mykrtr_live_billing_claim_events() to service_role;
alter table public.mykrtr_live_billing_accounts add column quote jsonb;
alter table public.mykrtr_live_billing_accounts add column confirmed_at timestamptz;
alter table public.mykrtr_live_billing_accounts add column confirmed_quote_id uuid;
alter table public.mykrtr_live_billing_accounts drop constraint mykrtr_live_billing_accounts_phase_check;
alter table public.mykrtr_live_billing_accounts add constraint mykrtr_live_billing_accounts_phase_check check(phase in ('new','setup','ready','creating','subscribed','review'));
create or replace function public.mykrtr_live_billing_commit(p_member uuid,p_token uuid,p_patch jsonb,p_invoices jsonb default null) returns public.mykrtr_live_billing_accounts
language plpgsql security invoker set search_path='' as $$
declare a public.mykrtr_live_billing_accounts;i jsonb;begin
 select * into a from public.mykrtr_live_billing_accounts where member_id=p_member and lease_token=p_token and lease_until>now() for update;
 if not found then raise exception 'Stale billing lease';end if;
 if exists(select 1 from jsonb_object_keys(p_patch) k where k not in ('customer_id','subscription_id','phase','session_id','trial_used_at','terms_version','agreed_at','creation','state','last_synced_at','last_error','attempt_id','attempt_started_at','quote','confirmed_at','confirmed_quote_id')) then raise exception 'Invalid billing patch';end if;
 update public.mykrtr_live_billing_accounts set
 customer_id=case when p_patch?'customer_id' then p_patch->>'customer_id' else customer_id end,
 subscription_id=case when p_patch?'subscription_id' then p_patch->>'subscription_id' else subscription_id end,
 session_id=case when p_patch?'session_id' then p_patch->>'session_id' else session_id end,
 quote=case when p_patch?'quote' then p_patch->'quote' else quote end,
 confirmed_at=case when p_patch?'confirmed_at' then (p_patch->>'confirmed_at')::timestamptz else confirmed_at end,
 confirmed_quote_id=case when p_patch?'confirmed_quote_id' then (p_patch->>'confirmed_quote_id')::uuid else confirmed_quote_id end,
 phase=coalesce(p_patch->>'phase',phase),creation=case when p_patch?'creation' then p_patch->'creation' else creation end,
 state=case when p_patch?'state' then p_patch->'state' else state end,
 trial_used_at=coalesce(trial_used_at,(p_patch->>'trial_used_at')::timestamptz),
 terms_version=coalesce(p_patch->>'terms_version',terms_version),agreed_at=coalesce((p_patch->>'agreed_at')::timestamptz,agreed_at),
 last_synced_at=coalesce((p_patch->>'last_synced_at')::timestamptz,last_synced_at),
 last_error=case when p_patch?'last_error' then left(p_patch->>'last_error',500) else last_error end,
 attempt_id=coalesce((p_patch->>'attempt_id')::uuid,attempt_id),attempt_started_at=coalesce((p_patch->>'attempt_started_at')::timestamptz,attempt_started_at),updated_at=now()
 where member_id=p_member returning * into a;
 if p_invoices is not null then
  for i in select value from jsonb_array_elements(p_invoices) loop
   if i->>'subscription' is distinct from a.subscription_id then raise exception 'Invoice ownership mismatch';end if;
   insert into public.mykrtr_live_billing_invoices(invoice_id,member_id,subscription_id,fact,failed_at)
    values(i->>'id',p_member,a.subscription_id,i,(i->>'failedAt')::bigint)
    on conflict(invoice_id) do update set fact=excluded.fact,
     failed_at=case when mykrtr_live_billing_invoices.failed_at is null then excluded.failed_at when excluded.failed_at is null then mykrtr_live_billing_invoices.failed_at else least(mykrtr_live_billing_invoices.failed_at,excluded.failed_at) end,updated_at=now()
    where mykrtr_live_billing_invoices.member_id=p_member and mykrtr_live_billing_invoices.subscription_id=a.subscription_id;
   if not found then raise exception 'Invoice belongs to another member';end if;
  end loop;
 end if;
 insert into public.mykrtr_audit(member_id,action,detail) values(p_member,'live_billing_sync',jsonb_build_object('phase',a.phase,'subscription',a.subscription_id));
 return a;
end $$;

alter table public.mykrtr_settings add column paid_delivery_enabled boolean not null default false;
alter table public.mykrtr_settings add column billing_tax_ready boolean not null default false;
alter table public.mykrtr_settings add column billing_notices_ready boolean not null default false;
alter table public.mykrtr_settings add column billing_live_resources_ready boolean not null default false;
alter table public.mykrtr_settings add column paid_launch_starts_at timestamptz not null default '2027-02-01 00:00:00 America/Chicago';
create function public.mykrtr_checkout_open() returns boolean language sql stable security invoker set search_path='' as $$
 select coalesce((select paid_launch_authorized and billing_tax_ready and billing_notices_ready and billing_live_resources_ready and now()>=paid_launch_starts_at from public.mykrtr_settings where singleton),false);
$$;
create function public.mykrtr_digest_window() returns boolean language sql stable security invoker set search_path='' as $$
 select (now()>='2027-01-01 00:00:00 America/Chicago'::timestamptz and now()<'2027-02-01 00:00:00 America/Chicago'::timestamptz)
 or (public.mykrtr_checkout_open() and (select paid_delivery_enabled from public.mykrtr_settings where singleton));
$$;
create function public.mykrtr_delivery_access(p_member uuid) returns boolean language plpgsql stable security invoker set search_path='' as $$
declare m public.mykrtr_members;a public.mykrtr_live_billing_accounts;begin
 select * into m from public.mykrtr_members where id=p_member;
 if not found or m.entitlement='ended' then return false;end if;
 if m.entitlement in ('pilot','complimentary','paid') and m.entitled_until>now() and (m.entitled_from is null or m.entitled_from<=now()) then return true;end if;
 if not public.mykrtr_checkout_open() or not(select paid_delivery_enabled from public.mykrtr_settings where singleton) then return false;end if;
 select * into a from public.mykrtr_live_billing_accounts where member_id=p_member and phase='subscribed' and last_synced_at>now()-interval '20 minutes';
 return found and coalesce((a.state->>'accessUntil')::numeric>extract(epoch from now()),false);
end $$;
revoke all on function public.mykrtr_checkout_open(),public.mykrtr_digest_window(),public.mykrtr_delivery_access(uuid) from public,anon,authenticated;
grant execute on function public.mykrtr_checkout_open(),public.mykrtr_digest_window(),public.mykrtr_delivery_access(uuid) to service_role;

-- Change the authorized-window and canonical eligibility expressions only.
-- All date, cadence, consent, suppression, concurrency and immutable-send rules stay.
do $$declare d text;n text;matched_window boolean:=false;matched_access boolean:=false;old_positive text:=$q$m.entitlement in ('pilot','complimentary','paid') and m.entitled_until>now() and (m.entitled_from is null or m.entitled_from<=now())$q$;
 old_negative text:=$q$m.entitlement not in ('pilot','complimentary','paid') or m.entitled_until is null or m.entitled_until<=now() or m.entitled_from>now()$q$;
 old_window text:=$q$now()>='2027-01-01 00:00:00 America/Chicago'::timestamptz and now()<'2027-02-01 00:00:00 America/Chicago'::timestamptz$q$;
 negative_window text:=$q$(now()<'2027-01-01 00:00:00 America/Chicago'::timestamptz
 or now()>='2027-02-01 00:00:00 America/Chicago'::timestamptz)$q$;
begin
 negative_window:=replace(negative_window,chr(13),'');
 d:=pg_get_functiondef('public.mykrtr_enqueue()'::regprocedure);
 if strpos(d,old_positive)=0 or strpos(d,old_window)=0 then raise exception 'Unexpected enqueue definition; review launch gate';end if;
 d:=replace(replace(d,old_positive,'public.mykrtr_delivery_access(m.id)'),old_window,'public.mykrtr_digest_window()');execute d;
 foreach n in array array['mykrtr_prepare','mykrtr_prepare_before_pilot_offer','mykrtr_prepare_before_official_alerts'] loop
  if to_regprocedure('public.'||n||'(uuid,uuid,jsonb,jsonb,text,bigint)') is null then continue;end if;
  d:=replace(pg_get_functiondef(to_regprocedure('public.'||n||'(uuid,uuid,jsonb,jsonb,text,bigint)')),chr(13),'');
  matched_window:=matched_window or strpos(d,negative_window)>0;matched_access:=matched_access or strpos(d,old_negative)>0;
  d:=replace(replace(d,old_negative,'not public.mykrtr_delivery_access(m.id)'),negative_window,'not public.mykrtr_digest_window()');
  execute d;
 end loop;
 if not matched_window or not matched_access then raise exception 'Unexpected final-submit definitions; review launch gate';end if;
 foreach n in array array['mykrtr_pilot_enqueue','mykrtr_prepare'] loop
 d:=pg_get_functiondef(to_regprocedure('public.'||n||case when n='mykrtr_prepare' then '(uuid,uuid,jsonb,jsonb,text,bigint)' else '()' end));
 execute replace(d,'paid_launch_authorized and pilot_offer_enabled','public.mykrtr_checkout_open() and paid_delivery_enabled and pilot_offer_enabled');
 end loop;
end $$;
notify pgrst,'reload schema';


create function public.mykrtr_launch_report() returns jsonb language sql security invoker set search_path='' as $$
 select jsonb_build_object('checkout_open',public.mykrtr_checkout_open(),'digest_window',public.mykrtr_digest_window(),
 'gates',(select jsonb_build_object('authorized',paid_launch_authorized,'delivery',paid_delivery_enabled,'tax',billing_tax_ready,'notices',billing_notices_ready,'resources',billing_live_resources_ready,'starts_at',paid_launch_starts_at) from public.mykrtr_settings where singleton),
 'live_accounts',(select count(*) from public.mykrtr_live_billing_accounts),
 'stale_accounts',(select count(*) from public.mykrtr_live_billing_accounts where subscription_id is not null and (last_synced_at is null or last_synced_at<now()-interval '20 minutes')),
 'account_review',(select count(*) from public.mykrtr_live_billing_accounts where phase='review' or last_error is not null),
 'unsettled_access',(select count(*) from public.mykrtr_live_billing_accounts where state->>'accessKind'='expired' and state->>'status' in ('active','trialing')),
 'event_review',(select count(*) from public.mykrtr_live_billing_events where state='review'),
 'overdue_events',(select count(*) from public.mykrtr_live_billing_events where state in ('pending','processing') and created_at<now()-interval '10 minutes'));
$$;
revoke all on function public.mykrtr_launch_report() from public,anon,authenticated;
grant execute on function public.mykrtr_launch_report() to service_role;

commit;
