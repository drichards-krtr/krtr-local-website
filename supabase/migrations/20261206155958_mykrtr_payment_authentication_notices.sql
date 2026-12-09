begin;
alter table public.mykrtr_billing_notices add column kind text not null default 'cancellation' check(kind in ('cancellation','authentication'));
alter table public.mykrtr_billing_notices add column invoice_id text;
alter table public.mykrtr_billing_notices add column payment_intent_id text;
create unique index mykrtr_authentication_notice_once on public.mykrtr_billing_notices(mode,invoice_id,payment_intent_id) where kind='authentication';
create or replace function public.mykrtr_capture_cancellation() returns trigger language plpgsql security invoker set search_path='' as $$
declare scheduled boolean;was_scheduled boolean;begin
 scheduled:=coalesce(new.state->>'status','') not in ('canceled','incomplete_expired') and
  (coalesce((new.state->>'cancelAtPeriodEnd')::boolean,false) or coalesce((new.state->>'cancelAt')::numeric,0)>extract(epoch from now()));
 was_scheduled:=coalesce(old.state->>'status','') not in ('canceled','incomplete_expired') and
  (coalesce((old.state->>'cancelAtPeriodEnd')::boolean,false) or coalesce((old.state->>'cancelAt')::numeric,0)>extract(epoch from now()));
 if new.subscription_id is distinct from old.subscription_id or new.state is distinct from old.state then
  update public.mykrtr_billing_notices set state=case when payload is null then 'cancelled' else 'review' end,
   last_error='Billing changed before confirmation; inspect provider outcome',lease_until=null
   where kind='cancellation' and member_id=new.member_id and mode=new.mode and state in ('pending','processing') and
    (not scheduled or subscription_id is distinct from new.subscription_id or snapshot->'cancelAt' is distinct from new.state->'cancelAt' or snapshot->'accessUntil' is distinct from new.state->'accessUntil');
 end if;
 if scheduled and new.subscription_id is not null and
  (not was_scheduled or new.subscription_id is distinct from old.subscription_id or new.state->'cancelAt' is distinct from old.state->'cancelAt' or new.state->'accessUntil' is distinct from old.state->'accessUntil') then
  insert into public.mykrtr_billing_notices(member_id,mode,subscription_id,snapshot) values(new.member_id,new.mode,new.subscription_id,new.state);
 end if;
 return new;
end $$;
create function public.mykrtr_capture_authentication() returns trigger language plpgsql security invoker set search_path='' as $$
declare environment text;account_state jsonb;account_sub text;auth jsonb;begin
 environment:=case when tg_table_name='mykrtr_live_billing_invoices' then 'live' else 'sandbox' end;
 if environment='live' then select state,subscription_id into account_state,account_sub from public.mykrtr_live_billing_accounts where member_id=new.member_id;
 else select state,subscription_id into account_state,account_sub from public.mykrtr_billing_accounts where member_id=new.member_id;end if;
 auth:=new.fact->'authentication';
 if new.subscription_id is distinct from account_sub then raise exception 'Authentication subscription ownership mismatch';end if;
 if new.fact->>'status'='open' and (new.fact->>'remaining')::numeric>0 and jsonb_typeof(auth)='object' then
  if coalesce(auth->>'paymentIntent','') not like 'pi_%' or coalesce(auth->>'url','') not like 'https://invoice.stripe.com/%%' then raise exception 'Invalid authentication notice';end if;
  update public.mykrtr_billing_notices set state=case when payload is null then 'cancelled' else 'review' end,lease_until=null,last_error='Payment authentication changed; inspect provider outcome'
   where kind='authentication' and mode=environment and invoice_id=new.invoice_id and payment_intent_id is distinct from auth->>'paymentIntent' and state in ('pending','processing');
  insert into public.mykrtr_billing_notices(member_id,mode,subscription_id,kind,invoice_id,payment_intent_id,snapshot)
   values(new.member_id,environment,new.subscription_id,'authentication',new.invoice_id,auth->>'paymentIntent',jsonb_build_object('authentication',auth,'accessUntil',account_state->'accessUntil','accessKind',account_state->'accessKind'))
   on conflict(mode,invoice_id,payment_intent_id) where kind='authentication' do nothing;
 else
  update public.mykrtr_billing_notices set state=case when payload is null then 'cancelled' else 'review' end,lease_until=null,last_error='Payment no longer requires authentication; inspect any earlier submission'
   where kind='authentication' and mode=environment and invoice_id=new.invoice_id and state in ('pending','processing');
 end if;
 return new;
end $$;
create trigger mykrtr_authentication_notice after insert or update of fact on public.mykrtr_billing_invoices for each row execute function public.mykrtr_capture_authentication();
create trigger mykrtr_live_authentication_notice after insert or update of fact on public.mykrtr_live_billing_invoices for each row execute function public.mykrtr_capture_authentication();
revoke all on function public.mykrtr_capture_authentication() from public,anon,authenticated;
grant execute on function public.mykrtr_capture_authentication() to service_role;
commit;
