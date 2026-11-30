begin;
create table public.sales_stripe_accounts(
 mode text primary key check(mode in ('test','live')),account_id text not null check(account_id ~ '^acct_[A-Za-z0-9]+$'),
 enabled boolean not null default false,verified_at timestamptz,key_fingerprint text,webhook_id text,
 updated_at timestamptz not null default now()
);
insert into public.sales_stripe_accounts(mode,account_id) values('test','acct_1Uh9AzD86i6c27zL'),('live','acct_1Uh9saDBmIbBFtiP');
alter table public.sales_stripe_accounts enable row level security;
revoke all on public.sales_stripe_accounts from public,anon,authenticated;
grant select on public.sales_stripe_accounts to authenticated;
grant all on public.sales_stripe_accounts to service_role;
create policy stripe_owner_settings on public.sales_stripe_accounts for select to authenticated using(sales_private.is_owner());
create trigger stripe_settings_audit after update on public.sales_stripe_accounts for each row execute function sales_private.capture_audit();

create table public.sales_stripe_attempts(
 id uuid primary key,invoice_id uuid not null references public.sales_invoices(id),account_id text not null,
 is_test boolean not null,amount_cents bigint not null check(amount_cents between 50 and 99999999),currency text not null check(currency='USD'),
 deadline_at timestamptz not null,session_expires_at timestamptz not null,state text not null default 'creating' check(state in ('creating','open','processing','paid','expired','failed')),
 session_id text,checkout_url text,payment_intent_id text,last_error text,
 fee_checked_at timestamptz,balance_transaction_id text,return_verified_at timestamptz,
 created_by uuid not null references public.sales_profiles(id),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 unique(account_id,session_id),unique(account_id,payment_intent_id)
);
create unique index stripe_one_active_checkout on public.sales_stripe_attempts(invoice_id) where state in ('creating','open','processing');
create index stripe_reconcile_work on public.sales_stripe_attempts(updated_at) where state in ('creating','open','processing');
alter table public.sales_stripe_attempts enable row level security;
revoke all on public.sales_stripe_attempts from public,anon,authenticated;
grant select on public.sales_stripe_attempts to authenticated;
grant all on public.sales_stripe_attempts to service_role;
create policy stripe_attempt_read on public.sales_stripe_attempts for select to authenticated using(exists(select 1 from public.sales_invoices i where i.id=invoice_id and sales_private.can_read_agreement(i.agreement_id)));
create trigger stripe_attempt_test before insert or update on public.sales_stripe_attempts for each row execute function sales_private.inherit_test_status('invoice_id','sales_invoices');
create trigger stripe_attempt_audit after insert or update on public.sales_stripe_attempts for each row execute function sales_private.capture_audit();

create table sales_private.stripe_money(
 account_id text not null,source_id text not null,kind text not null check(kind in ('captured','refunded','processor_fee')),
 attempt_id uuid not null references public.sales_stripe_attempts(id),invoice_id uuid not null references public.sales_invoices(id),
 amount_cents bigint not null check(amount_cents>0),currency text not null check(currency='USD'),
 method text not null check(method in ('card','bank_transfer','digital_payment')),payment_event_id uuid references public.sales_payment_events(id),
 provider_event text not null,occurred_at timestamptz not null,recorded_at timestamptz not null default now(),
 primary key(account_id,source_id,kind)
);
create table sales_private.stripe_webhook_inbox(
 account_id text not null,event_id text not null,event_type text not null,is_test boolean not null,
 provider_created timestamptz not null,object_id text,attempt_id uuid,
 state text not null default 'received' check(state in ('received','processing','processed','failed','ignored')),
 attempts integer not null default 0,last_error text,received_at timestamptz not null default now(),processed_at timestamptz,
 available_at timestamptz not null default now(),locked_until timestamptz,claim_token uuid,
 primary key(account_id,event_id)
);
create table public.sales_stripe_refund_parts(
 id uuid primary key,remedy_id uuid not null references public.sales_refund_remedies(id),attempt_id uuid not null references public.sales_stripe_attempts(id),
 account_id text not null,
 amount_cents bigint not null check(amount_cents>0),stripe_refund_id text,state text not null default 'reserved' check(state in ('reserved','pending','succeeded','failed','canceled')),
 created_by uuid not null references public.sales_profiles(id),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),last_error text,
 unique(account_id,stripe_refund_id)
);
alter table public.sales_stripe_refund_parts enable row level security;
revoke all on public.sales_stripe_refund_parts from public,anon,authenticated;
grant select on public.sales_stripe_refund_parts to authenticated;
grant all on public.sales_stripe_refund_parts to service_role;
create policy stripe_refunds_staff on public.sales_stripe_refund_parts for select to authenticated using(exists(select 1 from public.sales_refund_remedies r join public.sales_operation_requests o on o.id=r.operation_id where r.id=remedy_id and sales_private.operations_staff(o.agreement_id)));
create trigger stripe_refund_audit after insert or update on public.sales_stripe_refund_parts for each row execute function sales_private.capture_audit();

create table public.sales_stripe_payouts(
 account_id text not null,payout_id text not null,is_test boolean not null,amount_cents bigint not null,currency text not null,
 status text not null,arrival_on date,provider_created timestamptz not null,checked_at timestamptz not null default now(),
 primary key(account_id,payout_id)
);
alter table public.sales_stripe_payouts enable row level security;
revoke all on public.sales_stripe_payouts from public,anon,authenticated;
grant select on public.sales_stripe_payouts to authenticated;
grant all on public.sales_stripe_payouts to service_role;
create policy stripe_payouts_owner on public.sales_stripe_payouts for select to authenticated using(sales_private.is_owner());
create trigger stripe_payout_audit after insert or update on public.sales_stripe_payouts for each row execute function sales_private.capture_audit();
create table public.sales_stripe_disputes(
 account_id text not null,dispute_id text not null,attempt_id uuid not null references public.sales_stripe_attempts(id),
 amount_cents bigint not null,status text not null,reason text not null,checked_at timestamptz not null default now(),
 primary key(account_id,dispute_id)
);
alter table public.sales_stripe_disputes enable row level security;
revoke all on public.sales_stripe_disputes from public,anon,authenticated;
grant select on public.sales_stripe_disputes to authenticated;
grant all on public.sales_stripe_disputes to service_role;
create policy stripe_disputes_staff on public.sales_stripe_disputes for select to authenticated using(exists(select 1 from public.sales_stripe_attempts a join public.sales_invoices i on i.id=a.invoice_id where a.id=attempt_id and sales_private.operations_staff(i.agreement_id)));
create trigger stripe_dispute_audit after insert or update on public.sales_stripe_disputes for each row execute function sales_private.capture_audit();
do $$declare tab text;begin foreach tab in array array['stripe_money','stripe_webhook_inbox'] loop execute format('alter table sales_private.%I enable row level security',tab);execute format('revoke all on sales_private.%I from public,anon,authenticated',tab);execute format('grant all on sales_private.%I to service_role',tab);end loop;end$$;

create function public.sales_begin_stripe_checkout(p_invoice uuid,p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare inv public.sales_invoices;account public.sales_stripe_accounts;a public.sales_stripe_attempts;eligible jsonb;deadline timestamptz;begin
perform pg_advisory_xact_lock(730031);select * into inv from public.sales_invoices where id=p_invoice for update;
if inv.id is null or not sales_private.can_read_agreement(inv.agreement_id) then raise exception 'Invoice unavailable';end if;
select * into account from public.sales_stripe_accounts where mode=case when inv.is_test then 'test' else 'live' end;
if not account.enabled or account.verified_at is null then raise exception 'Stripe payments are not enabled for this workspace';end if;
eligible=public.sales_payment_eligibility(inv.id);
if not(eligible->>'eligible')::boolean then raise exception 'This invoice cannot accept a new payment. Review its current balance, check status and inventory';end if;
if (eligible->>'amount_cents')::bigint not between 50 and 99999999 then raise exception 'This amount is outside the supported Stripe Checkout range';end if;
deadline=case when inv.invoice_kind in ('chamber_month','chamber_annual') then ((select end_on+1 from public.sales_chamber_contracts where agreement_id=inv.agreement_id)::timestamp at time zone 'America/Chicago') when inv.invoice_kind='agreement' then least(inv.due_at,(select min(u.hold_until) from public.sales_inventory_units u where u.agreement_id=inv.agreement_id and u.state='held' and not sales_private.service_stopped(u.agreement_id,u.line_id,u.run_on))) else inv.due_at end;
select * into a from public.sales_stripe_attempts where invoice_id=inv.id and state in ('creating','open','processing') order by created_at limit 1 for update;
if not found then
if exists(select 1 from public.sales_stripe_attempts where id=p_id) then raise exception 'Checkout request already completed; refresh the invoice';end if;
insert into public.sales_stripe_attempts(id,invoice_id,account_id,is_test,amount_cents,currency,deadline_at,session_expires_at,created_by) values(p_id,inv.id,account.account_id,inv.is_test,(eligible->>'amount_cents')::bigint,inv.currency,deadline,greatest(now()+interval '31 minutes',least(deadline,now()+interval '23 hours')),auth.uid()) returning * into a;
end if;
return to_jsonb(a)||jsonb_build_object('invoice_number',case when inv.is_test then 'TEST-' else 'KRTR-' end||abs(inv.invoice_number),'agreement_id',inv.agreement_id,'stale',a.amount_cents<>(eligible->>'amount_cents')::bigint or a.deadline_at<>deadline or a.account_id<>account.account_id);
end$$;
revoke all on function public.sales_begin_stripe_checkout(uuid,uuid) from public,anon;
grant execute on function public.sales_begin_stripe_checkout(uuid,uuid) to authenticated;

create function public.sales_register_stripe_session(p_attempt uuid,p_account text,p_session text,p_url text,p_pi text,p_state text) returns void language plpgsql security definer set search_path='' as $$
declare a public.sales_stripe_attempts;begin
perform pg_advisory_xact_lock(730031);select * into a from public.sales_stripe_attempts where id=p_attempt for update;
if a.id is null or a.account_id<>p_account or p_session !~ '^cs_(test_|live_)?[A-Za-z0-9]+$' or p_state not in ('open','processing','paid','expired','failed') or (p_url is not null and p_url !~ '^https://checkout\.stripe\.com/') or (p_pi is not null and p_pi !~ '^pi_[A-Za-z0-9]+$') then raise exception 'Verified Stripe session identity required';end if;
if a.session_id is not null and a.session_id<>p_session or a.payment_intent_id is not null and p_pi is not null and a.payment_intent_id<>p_pi then raise exception 'Stripe session identity changed';end if;
update public.sales_stripe_attempts set session_id=p_session,checkout_url=p_url,payment_intent_id=coalesce(p_pi,payment_intent_id),state=case when state='paid' then 'paid' when p_state='paid' then state else p_state end,updated_at=now(),last_error=null where id=a.id;
end$$;
revoke all on function public.sales_register_stripe_session(uuid,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.sales_register_stripe_session(uuid,text,text,text,text,text) to service_role;

alter table public.sales_receipts drop constraint sales_receipts_method_check;
alter table public.sales_receipts add constraint sales_receipts_method_check check(method in ('card','check','bank_transfer','digital_payment'));
create function sales_private.stripe_receipt_method() returns trigger language plpgsql security definer set search_path='' as $$declare event public.sales_payment_events;method text;begin
select * into event from public.sales_payment_events where id=new.payment_event_id;
if event.provider in ('stripe','test_stripe') then select m.method into method from sales_private.stripe_money m where m.invoice_id=event.invoice_id and m.source_id=event.transaction_ref and m.kind=event.kind;if found then new.method=method;end if;end if;return new;end$$;
revoke all on function sales_private.stripe_receipt_method() from public,anon,authenticated;
create trigger b_stripe_receipt_method before insert on public.sales_receipts for each row execute function sales_private.stripe_receipt_method();

create function public.sales_record_stripe_money(p_attempt uuid,p_account text,p_source text,p_kind text,p_cents bigint,p_currency text,p_method text,p_event text,p_occurred timestamptz) returns uuid language plpgsql security definer set search_path='' as $$
declare a public.sales_stripe_attempts;prior sales_private.stripe_money;event uuid;begin
perform pg_advisory_xact_lock(730031);select * into a from public.sales_stripe_attempts where id=p_attempt for update;
if a.id is null or a.account_id<>p_account or p_cents<=0 or p_currency<>'USD' or p_kind not in ('captured','refunded','processor_fee') or p_method not in ('card','bank_transfer','digital_payment') or length(p_source) not between 3 and 250 or length(p_event) not between 1 and 250 then raise exception 'Verified Stripe money identity required';end if;
if p_kind='captured' and (p_source !~ '^pi_[A-Za-z0-9]+$' or a.payment_intent_id is not null and a.payment_intent_id<>p_source) then raise exception 'Captured payment reference mismatch';end if;
if p_kind='refunded' and p_source !~ '^re_[A-Za-z0-9]+$' then raise exception 'Refund reference mismatch';end if;
select * into prior from sales_private.stripe_money where account_id=p_account and source_id=p_source and kind=p_kind;
if found then if prior.invoice_id<>a.invoice_id or prior.amount_cents<>p_cents or prior.currency<>p_currency or prior.method<>p_method then raise exception 'Conflicting Stripe financial fact';end if;return prior.payment_event_id;end if;
insert into sales_private.stripe_money(account_id,source_id,kind,attempt_id,invoice_id,amount_cents,currency,method,provider_event,occurred_at) values(p_account,p_source,p_kind,a.id,a.invoice_id,p_cents,p_currency,p_method,p_event,p_occurred);
event=public.sales_record_provider_event_mode(a.invoice_id,'stripe',p_kind||':'||p_source,p_source,p_kind,p_cents,p_currency,p_occurred,a.is_test);
update sales_private.stripe_money set payment_event_id=event where account_id=p_account and source_id=p_source and kind=p_kind;
if p_kind='captured' then update public.sales_stripe_attempts set state='paid',payment_intent_id=p_source,updated_at=now() where id=a.id;if p_cents<>a.amount_cents then update public.sales_invoices set payment_review_required=true,inventory_status='payment_conflict' where id=a.invoice_id;end if;end if;
return event;end$$;
revoke all on function public.sales_record_stripe_money(uuid,text,text,text,bigint,text,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.sales_record_stripe_money(uuid,text,text,text,bigint,text,text,text,timestamptz) to service_role;

create function public.sales_stripe_enqueue_event(p_account text,p_id text,p_type text,p_test boolean,p_created timestamptz,p_object text,p_attempt uuid default null) returns text language plpgsql security definer set search_path='' as $$
declare previous sales_private.stripe_webhook_inbox;begin
if not exists(select 1 from public.sales_stripe_accounts where account_id=p_account and (mode='test')=p_test) or p_id !~ '^evt_[A-Za-z0-9]+$' or length(p_type) not between 1 and 100 or p_created is null or p_created>now()+interval '5 minutes' or length(p_object)>250 then raise exception 'Invalid verified Stripe event';end if;
insert into sales_private.stripe_webhook_inbox(account_id,event_id,event_type,is_test,provider_created,object_id,attempt_id) values(p_account,p_id,p_type,p_test,p_created,p_object,p_attempt) on conflict do nothing;
select * into previous from sales_private.stripe_webhook_inbox where account_id=p_account and event_id=p_id;
if previous.event_type<>p_type or previous.is_test<>p_test or previous.provider_created<>p_created or previous.object_id is distinct from p_object then raise exception 'Verified Stripe event changed identity';end if;
return previous.state;end$$;
create function public.sales_stripe_claim_event(p_account text default null,p_id text default null) returns jsonb language plpgsql security definer set search_path='' as $$declare event sales_private.stripe_webhook_inbox;begin
select * into event from sales_private.stripe_webhook_inbox where state not in ('processed','ignored') and attempts<16 and available_at<=now() and (locked_until is null or locked_until<now()) and (p_account is null or account_id=p_account) and (p_id is null or event_id=p_id) order by received_at for update skip locked limit 1;
if not found then return null;end if;
update sales_private.stripe_webhook_inbox set state='processing',attempts=attempts+1,claim_token=gen_random_uuid(),locked_until=now()+interval '5 minutes',last_error=null where account_id=event.account_id and event_id=event.event_id returning * into event;return to_jsonb(event);end$$;
create function public.sales_stripe_finish_event(p_account text,p_id text,p_token uuid,p_state text,p_error text default null) returns void language plpgsql security definer set search_path='' as $$begin
if p_state not in ('processed','ignored','failed') then raise exception 'Invalid processing result';end if;
update sales_private.stripe_webhook_inbox set state=p_state,last_error=left(p_error,500),available_at=now()+interval '5 minutes',locked_until=null,claim_token=null,processed_at=case when p_state in ('processed','ignored') then now() end where account_id=p_account and event_id=p_id and claim_token=p_token and state='processing';if not found then raise exception 'Stripe event lease changed';end if;end$$;
create function public.sales_stripe_money_for_invoice(p_invoice uuid) returns jsonb language sql stable security definer set search_path='' as $$select coalesce(jsonb_agg(to_jsonb(m) order by recorded_at,source_id),'[]') from sales_private.stripe_money m where invoice_id=p_invoice$$;
revoke all on function public.sales_stripe_enqueue_event(text,text,text,boolean,timestamptz,text,uuid),public.sales_stripe_claim_event(text,text),public.sales_stripe_finish_event(text,text,uuid,text,text),public.sales_stripe_money_for_invoice(uuid) from public,anon,authenticated;
grant execute on function public.sales_stripe_enqueue_event(text,text,text,boolean,timestamptz,text,uuid),public.sales_stripe_claim_event(text,text),public.sales_stripe_finish_event(text,text,uuid,text,text),public.sales_stripe_money_for_invoice(uuid) to service_role;

create function public.sales_authorize_stripe_refund(p_remedy uuid,p_invoice uuid,p_cents bigint) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.sales_refund_remedies;o public.sales_operation_requests;inv public.sales_invoices;account public.sales_stripe_accounts;part public.sales_stripe_refund_parts;a public.sales_stripe_attempts;m sales_private.stripe_money;remaining bigint;capacity bigint;allocated bigint;result jsonb='[]';begin
perform pg_advisory_xact_lock(730031);select * into r from public.sales_refund_remedies where id=p_remedy for update;select * into o from public.sales_operation_requests where id=r.operation_id;select * into inv from public.sales_invoices where id=r.invoice_id for update;
if r.id is null or p_invoice is null or p_cents is null or r.invoice_id<>p_invoice or r.amount_cents<>p_cents or not sales_private.can_manage_district(o.district_key) then raise exception 'Matching approved refund remedy, invoice, amount and scoped manager required';end if;
select * into account from public.sales_stripe_accounts where mode=case when inv.is_test then 'test' else 'live' end;
if account.verified_at is null then raise exception 'Stripe connection is not verified';end if;
if r.state='issued' then return jsonb_build_object('state','issued','invoice_id',inv.id,'amount_cents',r.amount_cents,'parts','[]'::jsonb);end if;
if exists(select 1 from public.sales_stripe_disputes d join public.sales_stripe_attempts attempt on attempt.id=d.attempt_id where attempt.invoice_id=inv.id and d.status not in ('won','warning_closed')) then raise exception 'Resolve the disputed payment before issuing another refund';end if;
select coalesce(sum(amount_cents),0) into allocated from public.sales_stripe_refund_parts where remedy_id=r.id and state in ('reserved','pending','succeeded');remaining=r.amount_cents-allocated;
if remaining<0 then raise exception 'Refund reservation exceeds remedy';end if;
for a in select * from public.sales_stripe_attempts where invoice_id=inv.id and account_id=account.account_id and state='paid' order by created_at desc,id for update loop
exit when remaining=0;
select * into m from sales_private.stripe_money where attempt_id=a.id and kind='captured';if not found then continue;end if;
capacity=m.amount_cents-coalesce((select sum(parts.amount_cents) from public.sales_stripe_refund_parts parts where parts.attempt_id=a.id and parts.state in ('reserved','pending','succeeded')),0)-coalesce((select sum(money.amount_cents) from sales_private.stripe_money money where money.attempt_id=a.id and money.kind='refunded' and not exists(select 1 from public.sales_stripe_refund_parts parts where parts.attempt_id=money.attempt_id and parts.stripe_refund_id=money.source_id)),0);
if capacity<=0 then continue;end if;
insert into public.sales_stripe_refund_parts(id,remedy_id,attempt_id,account_id,amount_cents,created_by) values(gen_random_uuid(),r.id,a.id,a.account_id,least(capacity,remaining),auth.uid());remaining=remaining-least(capacity,remaining);
end loop;
if remaining>0 then raise exception 'The approved amount exceeds available Stripe collections. Review non-Stripe payments and prior refunds';end if;
if r.amount_cents>inv.collected_cents-inv.refunded_cents+coalesce((select sum(amount_cents) from public.sales_stripe_refund_parts where remedy_id=r.id and state='succeeded'),0) then raise exception 'Refund exceeds current collected balance';end if;
select coalesce(jsonb_agg(to_jsonb(parts)||jsonb_build_object('payment_intent_id',attempt.payment_intent_id,'account_id',attempt.account_id,'is_test',attempt.is_test,'invoice_id',attempt.invoice_id,'method',(select source_money.method from sales_private.stripe_money source_money where source_money.attempt_id=attempt.id and source_money.kind='captured')) order by parts.created_at,parts.id),'[]') into result from public.sales_stripe_refund_parts parts join public.sales_stripe_attempts attempt on attempt.id=parts.attempt_id where parts.remedy_id=r.id and parts.state in ('reserved','pending');return jsonb_build_object('state','authorized','invoice_id',inv.id,'amount_cents',r.amount_cents,'parts',result);
end$$;
revoke all on function public.sales_authorize_stripe_refund(uuid,uuid,bigint) from public,anon;
grant execute on function public.sales_authorize_stripe_refund(uuid,uuid,bigint) to authenticated;

create function public.sales_update_stripe_refund(p_part uuid,p_account text,p_refund text,p_state text,p_cents bigint,p_event text,p_occurred timestamptz) returns void language plpgsql security definer set search_path='' as $$
declare part public.sales_stripe_refund_parts;r public.sales_refund_remedies;a public.sales_stripe_attempts;method text;event uuid;begin
perform pg_advisory_xact_lock(730031);select * into part from public.sales_stripe_refund_parts where id=p_part for update;select * into a from public.sales_stripe_attempts where id=part.attempt_id;select * into r from public.sales_refund_remedies where id=part.remedy_id for update;
if part.id is null or a.account_id<>p_account or p_refund !~ '^re_[A-Za-z0-9]+$' or p_cents<>part.amount_cents or p_state not in ('pending','succeeded','failed','canceled') then raise exception 'Verified Stripe refund part required';end if;
if part.stripe_refund_id is not null and part.stripe_refund_id<>p_refund or part.state='succeeded' and p_state<>'succeeded' then raise exception 'Successful refund history cannot change';end if;
if p_state='succeeded' then
select m.method into method from sales_private.stripe_money m where m.attempt_id=a.id and m.kind='captured';event=public.sales_record_stripe_money(a.id,a.account_id,p_refund,'refunded',p_cents,'USD',method,p_event,p_occurred);
end if;
update public.sales_stripe_refund_parts set stripe_refund_id=p_refund,state=p_state,updated_at=now(),last_error=case when p_state in ('failed','canceled') then 'Stripe did not complete this refund; manager review required.' else null end where id=part.id;
if p_state='succeeded' and (select sum(amount_cents) from public.sales_stripe_refund_parts where remedy_id=r.id and state='succeeded')=r.amount_cents then
update public.sales_refund_remedies set state='issued',payment_event_id=event,executed_by=part.created_by,executed_on=(p_occurred at time zone 'America/Chicago')::date,execution_reference='Stripe remedy '||r.id where id=r.id;
end if;
end$$;
revoke all on function public.sales_update_stripe_refund(uuid,text,text,text,bigint,text,timestamptz) from public,anon,authenticated;
grant execute on function public.sales_update_stripe_refund(uuid,text,text,text,bigint,text,timestamptz) to service_role;

-- A manual disbursement cannot race a reserved or partially executed card refund.
create function sales_private.protect_refund_method() returns trigger language plpgsql security definer set search_path='' as $$begin
if exists(select 1 from public.sales_stripe_refund_parts where remedy_id=any(new.remedy_ids) and state in ('reserved','pending','succeeded')) then raise exception 'This remedy has a Stripe refund in progress or already issued. Reconcile it before using a manual method';end if;return new;end$$;
revoke all on function sales_private.protect_refund_method() from public,anon,authenticated;
create trigger a_protect_refund_method before insert on public.sales_refund_disbursements for each row execute function sales_private.protect_refund_method();

create function public.sales_record_stripe_dispute(p_attempt uuid,p_account text,p_dispute text,p_amount bigint,p_status text,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare a public.sales_stripe_attempts;inv public.sales_invoices;begin
perform pg_advisory_xact_lock(730031);select * into a from public.sales_stripe_attempts where id=p_attempt;select * into inv from public.sales_invoices where id=a.invoice_id;
if a.id is null or a.account_id<>p_account or p_dispute !~ '^dp_[A-Za-z0-9]+$' or p_amount<=0 or length(p_status) not between 1 and 100 or length(p_reason)>500 then raise exception 'Verified payment dispute required';end if;
insert into public.sales_stripe_disputes(account_id,dispute_id,attempt_id,amount_cents,status,reason) values(p_account,p_dispute,a.id,p_amount,p_status,p_reason) on conflict(account_id,dispute_id) do update set status=excluded.status,reason=excluded.reason,checked_at=now();
if p_status not in ('won','warning_closed') then
update public.sales_invoices set payment_review_required=true where id=inv.id;
if not a.is_test then perform sales_private.finance_notice(inv.agreement_id,'stripe-dispute:'||p_dispute||':'||p_status,'Stripe reports a payment dispute. Manager review is required; no refund or commission clawback has been invented.');end if;
end if;end$$;
revoke all on function public.sales_record_stripe_dispute(uuid,text,text,bigint,text,text) from public,anon,authenticated;
grant execute on function public.sales_record_stripe_dispute(uuid,text,text,bigint,text,text) to service_role;
alter function public.sales_reconcile_payment(uuid,uuid,text) rename to sales_reconcile_payment_before_stripe;
revoke all on function public.sales_reconcile_payment_before_stripe(uuid,uuid,text) from public,anon,authenticated;
create function public.sales_reconcile_payment(p_id uuid,p_invoice uuid,p_reason text) returns jsonb language plpgsql security definer set search_path='' as $$begin
if not sales_private.can_manage_agreement((select agreement_id from public.sales_invoices where id=p_invoice)) then raise exception 'Manager authority over the invoice required';end if;
if exists(select 1 from public.sales_stripe_disputes d join public.sales_stripe_attempts a on a.id=d.attempt_id where a.invoice_id=p_invoice and d.status not in ('won','warning_closed')) then raise exception 'Resolve the Stripe dispute outcome before clearing payment review';end if;
return public.sales_reconcile_payment_before_stripe(p_id,p_invoice,p_reason);end$$;
revoke all on function public.sales_reconcile_payment(uuid,uuid,text) from public,anon;
grant execute on function public.sales_reconcile_payment(uuid,uuid,text) to authenticated;

create function public.sales_stripe_attempt_balance(p_attempt uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$declare a public.sales_stripe_attempts;i public.sales_invoices;begin
select * into a from public.sales_stripe_attempts where id=p_attempt;select * into i from public.sales_invoices where id=a.invoice_id;
return jsonb_build_object('amount_cents',greatest(0,i.total_cents-sales_private.invoice_credit_total(i.id)),'should_expire',a.amount_cents<>i.total_cents-sales_private.invoice_credit_total(i.id) or i.collected_cents>0 or i.payment_review_required or a.deadline_at<=now() or exists(select 1 from public.sales_checks where invoice_id=i.id and state in ('received','deposited')) or (i.invoice_kind='agreement' and i.inventory_status<>'held'));
end$$;
revoke all on function public.sales_stripe_attempt_balance(uuid) from public,anon,authenticated;
grant execute on function public.sales_stripe_attempt_balance(uuid) to service_role;

create function public.sales_stripe_live_gate() returns boolean language plpgsql stable security definer set search_path='' as $$begin
if not sales_private.is_owner() then raise exception 'Owner only';end if;
return exists(select 1 from public.sales_stripe_attempts a where a.is_test and a.state='paid' and a.return_verified_at is not null and exists(select 1 from sales_private.stripe_webhook_inbox w where w.account_id=a.account_id and w.attempt_id=a.id and w.is_test and w.state='processed' and w.event_type in ('payment_intent.succeeded','checkout.session.completed','checkout.session.async_payment_succeeded')));
end$$;
revoke all on function public.sales_stripe_live_gate() from public,anon;
grant execute on function public.sales_stripe_live_gate() to authenticated;
commit;
