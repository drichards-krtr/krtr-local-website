begin;
-- Private sandbox ledger. No trigger or function changes production membership grants.
create table public.mykrtr_billing_accounts(
 member_id uuid primary key references public.mykrtr_members(id),
 mode text not null default 'sandbox' check(mode='sandbox'),
 customer_id text unique,subscription_id text unique,phase text not null default 'new' check(phase in ('new','setup','creating','subscribed','review')),
 attempt_id uuid not null default gen_random_uuid(),attempt_started_at timestamptz not null default now(),
 session_id text unique,trial_used_at timestamptz,terms_version text,agreed_at timestamptz,
 creation jsonb,state jsonb,last_synced_at timestamptz,last_error text,
 lease_token uuid,lease_until timestamptz,created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create table public.mykrtr_billing_invoices(
 invoice_id text primary key,member_id uuid not null references public.mykrtr_members(id),subscription_id text not null,
 fact jsonb not null,failed_at bigint,updated_at timestamptz not null default now()
);
create index mykrtr_billing_invoices_member on public.mykrtr_billing_invoices(member_id);
create table public.mykrtr_billing_events(
 event_id text primary key,type text not null,object_id text not null,event_created bigint not null,
 state text not null default 'pending' check(state in ('pending','processing','done','review')),
 attempts int not null default 0,due_at timestamptz not null default now(),lease_token uuid,lease_until timestamptz,
 last_error text,created_at timestamptz not null default now(),processed_at timestamptz
);
create index mykrtr_billing_events_due on public.mykrtr_billing_events(state,due_at);
alter table public.mykrtr_billing_accounts enable row level security;
alter table public.mykrtr_billing_invoices enable row level security;
alter table public.mykrtr_billing_events enable row level security;
revoke all on public.mykrtr_billing_accounts,public.mykrtr_billing_invoices,public.mykrtr_billing_events from public,anon,authenticated;
grant all on public.mykrtr_billing_accounts,public.mykrtr_billing_invoices,public.mykrtr_billing_events to service_role;

create function public.mykrtr_billing_lock(p_member uuid) returns public.mykrtr_billing_accounts
language plpgsql security invoker set search_path='' as $$
declare a public.mykrtr_billing_accounts;begin
 insert into public.mykrtr_billing_accounts(member_id) values(p_member) on conflict do nothing;
 select * into a from public.mykrtr_billing_accounts where member_id=p_member for update;
 if a.lease_until>now() then raise exception 'Billing operation in progress';end if;
 update public.mykrtr_billing_accounts set lease_token=gen_random_uuid(),lease_until=now()+interval '2 minutes',updated_at=now() where member_id=p_member returning * into a;
 return a;
end $$;
create function public.mykrtr_billing_commit(p_member uuid,p_token uuid,p_patch jsonb,p_invoices jsonb default null) returns public.mykrtr_billing_accounts
language plpgsql security invoker set search_path='' as $$
declare a public.mykrtr_billing_accounts;i jsonb;begin
 select * into a from public.mykrtr_billing_accounts where member_id=p_member and lease_token=p_token and lease_until>now() for update;
 if not found then raise exception 'Stale billing lease';end if;
 if exists(select 1 from jsonb_object_keys(p_patch) k where k not in ('customer_id','subscription_id','phase','session_id','trial_used_at','terms_version','agreed_at','creation','state','last_synced_at','last_error','attempt_id','attempt_started_at')) then raise exception 'Invalid billing patch';end if;
 update public.mykrtr_billing_accounts set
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
   insert into public.mykrtr_billing_invoices(invoice_id,member_id,subscription_id,fact,failed_at)
    values(i->>'id',p_member,a.subscription_id,i,(i->>'failedAt')::bigint)
    on conflict(invoice_id) do update set fact=excluded.fact,
     failed_at=case when mykrtr_billing_invoices.failed_at is null then excluded.failed_at when excluded.failed_at is null then mykrtr_billing_invoices.failed_at else least(mykrtr_billing_invoices.failed_at,excluded.failed_at) end,updated_at=now()
    where mykrtr_billing_invoices.member_id=p_member and mykrtr_billing_invoices.subscription_id=a.subscription_id;
   if not found then raise exception 'Invoice belongs to another member';end if;
  end loop;
 end if;
 insert into public.mykrtr_audit(member_id,action,detail) values(p_member,'sandbox_billing_sync',jsonb_build_object('phase',a.phase,'subscription',a.subscription_id));
 return a;
end $$;
create function public.mykrtr_billing_claim_events() returns setof public.mykrtr_billing_events
language sql security invoker set search_path='' as $$
 with due as(select event_id from public.mykrtr_billing_events where (state='pending' and due_at<=now() or state='processing' and lease_until<now()) order by due_at for update skip locked limit 5)
 update public.mykrtr_billing_events e set state='processing',lease_token=gen_random_uuid(),lease_until=now()+interval '3 minutes',attempts=attempts+1 from due where e.event_id=due.event_id returning e.*;
$$;
revoke all on function public.mykrtr_billing_lock(uuid),public.mykrtr_billing_commit(uuid,uuid,jsonb,jsonb),public.mykrtr_billing_claim_events() from public,anon,authenticated;
grant execute on function public.mykrtr_billing_lock(uuid),public.mykrtr_billing_commit(uuid,uuid,jsonb,jsonb),public.mykrtr_billing_claim_events() to service_role;
commit;
