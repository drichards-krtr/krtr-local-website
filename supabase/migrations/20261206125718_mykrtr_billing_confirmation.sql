begin;
alter table public.mykrtr_billing_accounts add column quote jsonb;
alter table public.mykrtr_billing_accounts add column confirmed_at timestamptz;
alter table public.mykrtr_billing_accounts add column confirmed_quote_id uuid;
alter table public.mykrtr_billing_accounts drop constraint mykrtr_billing_accounts_phase_check;
alter table public.mykrtr_billing_accounts add constraint mykrtr_billing_accounts_phase_check check(phase in ('new','setup','ready','creating','subscribed','review'));
create or replace function public.mykrtr_billing_commit(p_member uuid,p_token uuid,p_patch jsonb,p_invoices jsonb default null) returns public.mykrtr_billing_accounts
language plpgsql security invoker set search_path='' as $$
declare a public.mykrtr_billing_accounts;i jsonb;begin
 select * into a from public.mykrtr_billing_accounts where member_id=p_member and lease_token=p_token and lease_until>now() for update;
 if not found then raise exception 'Stale billing lease';end if;
 if exists(select 1 from jsonb_object_keys(p_patch) k where k not in ('customer_id','subscription_id','phase','session_id','trial_used_at','terms_version','agreed_at','creation','state','last_synced_at','last_error','attempt_id','attempt_started_at','quote','confirmed_at','confirmed_quote_id')) then raise exception 'Invalid billing patch';end if;
 update public.mykrtr_billing_accounts set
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
commit;
