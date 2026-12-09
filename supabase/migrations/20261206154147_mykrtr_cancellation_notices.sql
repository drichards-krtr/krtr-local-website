begin;
create table public.mykrtr_billing_notices(
 id uuid primary key default gen_random_uuid(),member_id uuid not null references public.mykrtr_members(id),
 mode text not null check(mode in ('sandbox','live')),subscription_id text not null,snapshot jsonb not null,
 state text not null default 'pending' check(state in ('pending','processing','accepted','delivered','failed','review','cancelled','bounced','complained','suppressed')),
 attempts int not null default 0,due_at timestamptz not null default now(),lease_token uuid,lease_until timestamptz,
 payload jsonb,prepared_at timestamptz,provider_id text unique,last_error text,created_at timestamptz not null default now()
);
create index mykrtr_billing_notices_due on public.mykrtr_billing_notices(state,due_at);
alter table public.mykrtr_billing_notices enable row level security;
revoke all on public.mykrtr_billing_notices from public,anon,authenticated;
grant all on public.mykrtr_billing_notices to service_role;
create function public.mykrtr_capture_cancellation() returns trigger language plpgsql security invoker set search_path='' as $$
declare scheduled boolean;was_scheduled boolean;begin
 scheduled:=coalesce(new.state->>'status','') not in ('canceled','incomplete_expired') and
  (coalesce((new.state->>'cancelAtPeriodEnd')::boolean,false) or coalesce((new.state->>'cancelAt')::numeric,0)>extract(epoch from now()));
 was_scheduled:=coalesce(old.state->>'status','') not in ('canceled','incomplete_expired') and
  (coalesce((old.state->>'cancelAtPeriodEnd')::boolean,false) or coalesce((old.state->>'cancelAt')::numeric,0)>extract(epoch from now()));
 if new.subscription_id is distinct from old.subscription_id or new.state is distinct from old.state then
  update public.mykrtr_billing_notices set state=case when payload is null then 'cancelled' else 'review' end,
   last_error='Billing changed before confirmation; inspect provider outcome',lease_until=null
   where member_id=new.member_id and mode=new.mode and state in ('pending','processing') and
    (not scheduled or subscription_id is distinct from new.subscription_id or snapshot->'cancelAt' is distinct from new.state->'cancelAt' or snapshot->'accessUntil' is distinct from new.state->'accessUntil');
 end if;
 if scheduled and new.subscription_id is not null and
  (not was_scheduled or new.subscription_id is distinct from old.subscription_id or new.state->'cancelAt' is distinct from old.state->'cancelAt' or new.state->'accessUntil' is distinct from old.state->'accessUntil') then
  insert into public.mykrtr_billing_notices(member_id,mode,subscription_id,snapshot) values(new.member_id,new.mode,new.subscription_id,new.state);
 end if;
 return new;
end $$;
create trigger mykrtr_cancellation_notice after update of state,subscription_id on public.mykrtr_billing_accounts for each row execute function public.mykrtr_capture_cancellation();
create trigger mykrtr_live_cancellation_notice after update of state,subscription_id on public.mykrtr_live_billing_accounts for each row execute function public.mykrtr_capture_cancellation();
create function public.mykrtr_claim_billing_notices() returns setof public.mykrtr_billing_notices language sql security invoker set search_path='' as $$
 with due as(select id from public.mykrtr_billing_notices where state='pending' and due_at<=now() or state='processing' and lease_until<now() order by due_at for update skip locked limit 2)
 update public.mykrtr_billing_notices n set state='processing',lease_token=gen_random_uuid(),lease_until=now()+interval '2 minutes',attempts=attempts+1 from due where n.id=due.id returning n.*;
$$;
create function public.mykrtr_prepare_billing_notice(p_id uuid,p_token uuid,p_payload jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare n public.mykrtr_billing_notices;begin
 select * into n from public.mykrtr_billing_notices where id=p_id and state='processing' and lease_token=p_token and lease_until>now() for update;
 if not found then raise exception 'Stale notice lease';end if;
 if n.prepared_at<now()-interval '23 hours' then
  update public.mykrtr_billing_notices set state='review',last_error='Provider idempotency window expired; reconcile before retry',lease_until=null where id=p_id;return null;
 end if;
 update public.mykrtr_billing_notices set payload=coalesce(payload,p_payload),prepared_at=coalesce(prepared_at,now()) where id=p_id returning * into n;
 return n.payload;
end $$;
revoke all on function public.mykrtr_capture_cancellation(),public.mykrtr_claim_billing_notices(),public.mykrtr_prepare_billing_notice(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.mykrtr_capture_cancellation(),public.mykrtr_claim_billing_notices(),public.mykrtr_prepare_billing_notice(uuid,uuid,jsonb) to service_role;
create function public.mykrtr_apply_billing_notice_events() returns void language sql security invoker set search_path='' as $$
 update public.mykrtr_billing_notices n set state=case
  when exists(select 1 from public.mykrtr_webhook_events e where e.provider_id=n.provider_id and e.event_type='email.complained') then 'complained'
  when exists(select 1 from public.mykrtr_webhook_events e where e.provider_id=n.provider_id and e.event_type='email.bounced') then 'bounced'
  when exists(select 1 from public.mykrtr_webhook_events e where e.provider_id=n.provider_id and e.event_type='email.suppressed') then 'suppressed'
  when exists(select 1 from public.mykrtr_webhook_events e where e.provider_id=n.provider_id and e.event_type='email.delivered') then 'delivered'
  else 'failed' end
 where n.provider_id is not null and exists(select 1 from public.mykrtr_webhook_events e where e.provider_id=n.provider_id and e.event_type in ('email.complained','email.bounced','email.suppressed','email.delivered','email.failed'));
 insert into public.mykrtr_suppressions(email,reason)
  select lower(payload->'to'->>0),'Billing notice '||state from public.mykrtr_billing_notices where state in ('complained','bounced','suppressed') and payload->'to'->>0 is not null
  on conflict(email) do update set reason=excluded.reason;
$$;
revoke all on function public.mykrtr_apply_billing_notice_events() from public,anon,authenticated;
grant execute on function public.mykrtr_apply_billing_notice_events() to service_role;
commit;
