-- Preserve signed terms, financial facts and production evidence independently.
begin;
set local lock_timeout='5s';
create function sales_private.ops_now() returns timestamptz language sql volatile set search_path='' as $$select clock_timestamp()$$;
revoke all on function sales_private.ops_now() from public,anon,authenticated;
create table public.sales_operation_requests (
 id uuid primary key,agreement_id uuid not null references public.sales_agreements(id),line_id uuid not null,
 organization_id uuid not null references public.sales_organizations(id),district_key text not null,
 kind text not null check(kind in ('cancel','reschedule','make_good','refund','resale_refund','reconciliation','obligation_release','renewal')),
 cause text not null check(cause in ('advertiser','krtr')),affected_dates date[] not null default '{}',
 replacement_input jsonb not null default '{}',reason text not null check(length(btrim(reason)) between 1 and 3000),
 requested_by uuid not null references public.sales_profiles(id),requested_at timestamptz not null default sales_private.ops_now(),
 policy jsonb not null,state text not null default 'requested' check(state in ('requested','awaiting_customer','applied','denied','closed')),
 approved_by uuid references public.sales_profiles(id),decision_reason text,decided_at timestamptz,
 before_line jsonb not null,after_line jsonb,replacement_dates date[],accepted_by uuid references public.sales_profiles(id),accepted_name text,accepted_at timestamptz,
 policy_exception boolean not null default false,is_test boolean not null default false,
 accepted_method text check(accepted_method in ('digital','paper')),signed_on date,paper_reference text,
 check(state not in ('awaiting_customer','applied','denied') or (approved_by is not null and decided_at is not null and length(btrim(decision_reason)) between 1 and 3000))
);
create trigger a_inherit_test_status before insert or update on public.sales_operation_requests for each row execute function sales_private.inherit_test_status('organization_id','sales_organizations');
create index sales_operations_campaign on public.sales_operation_requests(agreement_id,line_id,requested_at);
create index sales_operations_pending on public.sales_operation_requests(district_key,requested_at) where state in ('requested','awaiting_customer');
create unique index sales_one_pending_operation on public.sales_operation_requests(agreement_id,line_id) where state in ('requested','awaiting_customer');
create table public.sales_operation_events (
 id bigint generated always as identity primary key,operation_id uuid not null references public.sales_operation_requests(id),
 actor_id uuid references public.sales_profiles(id),event text not null,details jsonb not null,created_at timestamptz not null default sales_private.ops_now()
);
create table public.sales_service_stops (
 agreement_id uuid not null references public.sales_agreements(id),line_id uuid not null,run_on date not null,
 operation_id uuid not null references public.sales_operation_requests(id),created_at timestamptz not null default sales_private.ops_now(),
 primary key(agreement_id,line_id,run_on)
);
create index sales_stops_operation on public.sales_service_stops(operation_id);
create table public.sales_invoice_credits (
 id uuid primary key default gen_random_uuid(),operation_id uuid not null references public.sales_operation_requests(id),
 invoice_id uuid not null references public.sales_invoices(id),line_id uuid not null,
 advertising_cents bigint not null default 0 check(advertising_cents>=0),asset_cents bigint not null default 0 check(asset_cents>=0),
 tax_cents bigint not null default 0 check(tax_cents>=0),reason text not null,
 actor_id uuid not null references public.sales_profiles(id),created_at timestamptz not null default sales_private.ops_now(),
 check(advertising_cents+asset_cents+tax_cents>0),unique(operation_id,invoice_id,line_id)
);
create index sales_invoice_credit_lookup on public.sales_invoice_credits(invoice_id);
create table public.sales_refund_remedies (
 id uuid primary key default gen_random_uuid(),operation_id uuid not null references public.sales_operation_requests(id),
 invoice_id uuid not null references public.sales_invoices(id),amount_cents bigint not null check(amount_cents>0),
 state text not null default 'approved' check(state in ('approved','issued')),
 payment_event_id uuid references public.sales_payment_events(id),executed_by uuid references public.sales_profiles(id),
 executed_on date,execution_reference text,created_at timestamptz not null default sales_private.ops_now(),
 unique(operation_id,invoice_id),check(state<>'issued' or (payment_event_id is not null and executed_by is not null and executed_on is not null and length(btrim(execution_reference)) between 1 and 250))
);
create index sales_refund_invoice on public.sales_refund_remedies(invoice_id,state);
create table public.sales_allocation_adjustments (
 id uuid primary key default gen_random_uuid(),operation_id uuid not null references public.sales_operation_requests(id),
 allocation_id uuid not null references public.sales_allocations(id),amount_cents bigint not null check(amount_cents<0),
 actor_id uuid not null references public.sales_profiles(id),created_at timestamptz not null default sales_private.ops_now(),
 unique(operation_id,allocation_id)
);
alter table public.sales_allocation_adjustments enable row level security;
revoke all on public.sales_allocation_adjustments from public,anon,authenticated;
grant select on public.sales_allocation_adjustments to authenticated;
grant all on public.sales_allocation_adjustments to service_role;
create policy allocation_adjustments_read on public.sales_allocation_adjustments for select to authenticated using(exists(select 1 from public.sales_allocations a where a.id=allocation_id));
create trigger allocation_adjustments_immutable before update or delete on public.sales_allocation_adjustments for each row execute function sales_private.immutable_record();
create trigger allocation_adjustments_audit after insert on public.sales_allocation_adjustments for each row execute function sales_private.capture_audit();
create table public.sales_resale_recoveries (
 id uuid primary key default gen_random_uuid(),operation_id uuid not null references public.sales_operation_requests(id),
 original_agreement uuid not null,replacement_agreement uuid not null references public.sales_agreements(id),
 original_line uuid not null,replacement_line uuid not null,run_on date not null,
 amount_cents bigint not null check(amount_cents>0),created_at timestamptz not null default sales_private.ops_now(),
 unique(operation_id,replacement_agreement,replacement_line,run_on)
);
create table public.sales_renewal_requests (
 id uuid primary key,agreement_id uuid not null references public.sales_agreements(id),line_id uuid not null,
 requested_by uuid not null references public.sales_profiles(id),requested_at timestamptz not null default sales_private.ops_now(),
 state text not null default 'requested' check(state in ('requested','proposal_created','declined')),
 quote_id uuid references public.sales_quotes(id),note text not null default '' check(length(note)<=3000),
 unique(agreement_id,line_id)
);

create function sales_private.operations_staff(p_agreement uuid) returns boolean language sql stable security definer set search_path='' as $$
select sales_private.can_work_agreement(p_agreement) or sales_private.can_manage_agreement(p_agreement)$$;
create function sales_private.operations_customer(p_agreement uuid) returns boolean language sql stable security definer set search_path='' as $$
select sales_private.active_user() and exists(select 1 from public.sales_agreements a join public.sales_organization_members m on m.organization_id=a.organization_id where a.id=p_agreement and m.user_id=auth.uid() and m.can_view and m.can_sign_agreements)$$;
create function sales_private.invoice_credit_total(p_invoice uuid) returns bigint language sql stable security definer set search_path='' as $$select coalesce(sum(advertising_cents+asset_cents+tax_cents),0)::bigint from public.sales_invoice_credits where invoice_id=p_invoice$$;
create function sales_private.invoice_ad_credit(p_invoice uuid) returns bigint language sql stable security definer set search_path='' as $$select coalesce(sum(advertising_cents),0)::bigint from public.sales_invoice_credits where invoice_id=p_invoice$$;
create function sales_private.invoice_due(p_invoice uuid) returns bigint language sql stable security definer set search_path='' as $$select greatest(0,i.total_cents-sales_private.invoice_credit_total(i.id)-i.collected_cents+i.refunded_cents) from public.sales_invoices i where i.id=p_invoice$$;
create function sales_private.allocation_effective_amount(p_allocation uuid) returns bigint language sql stable security definer set search_path='' as $$select greatest(0,a.amount_cents+coalesce((select sum(x.amount_cents) from public.sales_allocation_adjustments x where x.allocation_id=a.id),0))::bigint from public.sales_allocations a where a.id=p_allocation$$;
revoke all on function sales_private.allocation_effective_amount(uuid) from public,anon,authenticated;
create function sales_private.service_stopped(p_agreement uuid,p_line uuid,p_on date) returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.sales_service_stops s where s.agreement_id=p_agreement and s.line_id=p_line and s.run_on=p_on)$$;
revoke all on function sales_private.operations_staff(uuid),sales_private.operations_customer(uuid),sales_private.invoice_credit_total(uuid),sales_private.invoice_ad_credit(uuid),sales_private.invoice_due(uuid),sales_private.service_stopped(uuid,uuid,date) from public,anon,authenticated;
grant execute on function sales_private.operations_staff(uuid) to authenticated;

-- An accepted date amendment overlays fulfillment only. The signed baseline is immutable.
alter function sales_private.agreement_line(uuid,uuid) rename to agreement_line_original;
create function sales_private.agreement_line(agreement uuid,line_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
select coalesce((select r.after_line from public.sales_operation_requests r where r.agreement_id=agreement and r.line_id=agreement_line.line_id and r.state='applied' and r.after_line is not null order by r.accepted_at desc,r.decided_at desc limit 1),sales_private.agreement_line_original(agreement,line_id))$$;
revoke all on function sales_private.agreement_line(uuid,uuid),sales_private.agreement_line_original(uuid,uuid) from public,anon,authenticated;

create function sales_private.line_date_value(p_line jsonb,p_on date) returns bigint language plpgsql immutable set search_path='' as $$
declare total bigint=(p_line->>'advertising_cents')::bigint;n bigint=jsonb_array_length(p_line->'run_dates');pos bigint;weight bigint;before_weight bigint;
begin
if p_line->'operations_date_values' ? p_on::text then return (p_line->'operations_date_values'->>p_on::text)::bigint;end if;
if p_line->>'product_code'='P05' and jsonb_array_length(coalesce(p_line->'specials_prices','[]'))=n then
 select sum((x->>'cents')::bigint),coalesce(sum((x->>'cents')::bigint) filter(where (x->>'date')::date<p_on),0) into weight,before_weight from jsonb_array_elements(p_line->'specials_prices') x;
 if weight>0 then return floor((before_weight+coalesce((select (x->>'cents')::bigint from jsonb_array_elements(p_line->'specials_prices') x where (x->>'date')::date=p_on),0))::numeric*total/weight)::bigint-floor(before_weight::numeric*total/weight)::bigint;end if;
end if;
select ordinality into pos from jsonb_array_elements_text(p_line->'run_dates') with ordinality where value=p_on::text;
return case when pos is null then 0 else total/greatest(n,1)+case when pos<=total%greatest(n,1) then 1 else 0 end end;
end$$;
revoke all on function sales_private.line_date_value(jsonb,date) from public,anon,authenticated;
create function sales_private.operation_policy(p_agreement uuid,p_line uuid,p_dates date[],p_at timestamptz) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare l jsonb=sales_private.agreement_line(p_agreement,p_line);d date;refund_ad bigint=0;per_date bigint;position bigint;total bigint;n bigint;can_move boolean=true;launch date;due timestamptz;started boolean;
begin
if l is null then raise exception 'Unknown agreement line';end if;
launch=(l->>'start_date')::date;started=(p_at at time zone 'America/Chicago')::date>=launch;
if l->>'product_code'='CH1' then
 return jsonb_build_object('product_code','CH1','launched',started,'standard_refund_ad_cents',case when (p_at at time zone 'America/Chicago')::date<=launch-7 then (l->>'advertising_cents')::bigint else 0 end,'reschedule_allowed',false,'chamber_term_obligation_continues',true,'reschedule_via_new_proposal',true);
end if;
total=(l->>'advertising_cents')::bigint;n=jsonb_array_length(l->'run_dates');
foreach d in array p_dates loop
if not ((l->'run_dates')?d::text) then raise exception 'Affected date is outside purchased fulfillment';end if;
if l->>'product_code'='P05' then
 due=sales_private.approval_deadline(p_agreement,p_line,d);
 per_date=sales_private.line_date_value(l,d);
 if p_at<=due then refund_ad=refund_ad+per_date;else can_move=false;end if;
else
 select ordinality into position from jsonb_array_elements_text(l->'run_dates') with ordinality where value=d::text;
 per_date=sales_private.line_date_value(l,d);
 if (p_at at time zone 'America/Chicago')::date<=launch-7 then refund_ad=refund_ad+per_date;end if;
 if started then can_move=false;end if;
end if;
end loop;
if exists(select 1 from public.sales_operation_requests r where r.agreement_id=p_agreement and r.line_id=p_line and r.kind='reschedule' and r.state='applied') then can_move=false;end if;
return jsonb_build_object('product_code',l->>'product_code','launched',started,'standard_refund_ad_cents',refund_ad,'reschedule_allowed',can_move,'reschedule_start_by',(p_at at time zone 'America/Chicago')::date+60,'selected_dates',to_jsonb(p_dates),'asset_retention_requires_completed_authorized_work',true,'no_automatic_commission_clawback',true);
end$$;
revoke all on function sales_private.operation_policy(uuid,uuid,date[],timestamptz) from public,anon,authenticated;

create function public.sales_request_operation(p_id uuid,p_agreement uuid,p_line uuid,p_kind text,p_cause text,p_dates date[],p_replacement jsonb,p_reason text) returns uuid language plpgsql security definer set search_path='' as $$
declare g public.sales_agreements;l jsonb;existing public.sales_operation_requests;dates date[];policy jsonb;begin
select * into g from public.sales_agreements where id=p_agreement;l=sales_private.agreement_line(p_agreement,p_line);
if g.id is null or l is null or not(sales_private.operations_staff(g.id) or sales_private.operations_customer(g.id)) then raise exception 'Operation request denied';end if;
if p_kind not in ('cancel','reschedule','make_good','refund') or p_cause not in ('advertiser','krtr') or p_dates is null or jsonb_typeof(p_replacement) is distinct from 'object' then raise exception 'Explicit operation, cause, dates and replacement instructions required';end if;
if p_kind in ('make_good','refund') and p_cause<>'krtr' then raise exception 'Make-goods and failure refunds are for KRTR-caused failures';end if;
select array_agg(distinct v order by v) into dates from unnest(p_dates) v;
if l->>'product_code'='CH1' then
 if p_kind<>'cancel' then raise exception 'Chamber term changes use an explicitly reviewed new proposal or refund remedy';end if;
 select array_agg(d::date order by d) into dates from generate_series(greatest((l->>'start_date')::date,(sales_private.ops_now() at time zone 'America/Chicago')::date)::timestamp,(l->>'end_date')::timestamp,interval '1 day') d;
elsif dates is null or cardinality(dates)<>cardinality(p_dates) or array_position(dates,null) is not null then raise exception 'Choose distinct purchased placement dates';end if;
policy=sales_private.operation_policy(g.id,p_line,dates,sales_private.ops_now());
select * into existing from public.sales_operation_requests where id=p_id;
if found then
if existing.agreement_id<>g.id or existing.line_id<>p_line or existing.kind<>p_kind or existing.cause<>p_cause or existing.affected_dates is distinct from dates or existing.replacement_input is distinct from p_replacement or existing.reason<>btrim(p_reason) or existing.requested_by<>auth.uid() then raise exception 'Operation request identity changed';end if;return p_id;end if;
if exists(select 1 from unnest(dates) d where sales_private.service_stopped(g.id,p_line,d)) then raise exception 'Selected service dates have already been stopped or remedied';end if;
if exists(select 1 from public.sales_operation_requests r where r.agreement_id=g.id and r.line_id=p_line and r.state in ('requested','awaiting_customer')) then raise exception 'Resolve the pending operation on this line first';end if;
insert into public.sales_operation_requests(id,agreement_id,line_id,organization_id,district_key,kind,cause,affected_dates,replacement_input,reason,requested_by,policy,before_line) values(p_id,g.id,p_line,g.organization_id,l->>'district_key',p_kind,p_cause,coalesce(dates,'{}'),p_replacement,btrim(p_reason),auth.uid(),policy,l);
insert into public.sales_operation_events(operation_id,actor_id,event,details) values(p_id,auth.uid(),'requested',policy);
perform sales_private.notify_managers(l->>'district_key','operation-request:'||p_id,g.organization_id,'A cancellation, date change or make-good needs review.','/operations/'||p_id);return p_id;
end$$;
revoke all on function public.sales_request_operation(uuid,uuid,uuid,text,text,date[],jsonb,text) from public,anon;
grant execute on function public.sales_request_operation(uuid,uuid,uuid,text,text,date[],jsonb,text) to authenticated;

create function public.sales_operation_status(p_agreement uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$begin
if not sales_private.can_read_agreement(p_agreement) then raise exception 'Agreement access denied';end if;
return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'line_id',r.line_id,'kind',r.kind,'state',r.state,'affected_dates',r.affected_dates,'proposed_dates',to_jsonb(r.replacement_dates),'accepted_name',r.accepted_name,'accepted_at',r.accepted_at,'requested_at',r.requested_at,'chamber_obligation_continues',r.policy->'chamber_term_obligation_continues') order by r.requested_at) from public.sales_operation_requests r where r.agreement_id=p_agreement),'[]'::jsonb);end$$;
revoke all on function public.sales_operation_status(uuid) from public,anon;
grant execute on function public.sales_operation_status(uuid) to authenticated;

do $$declare tab text;begin foreach tab in array array['sales_operation_requests','sales_operation_events','sales_service_stops','sales_invoice_credits','sales_refund_remedies','sales_resale_recoveries','sales_renewal_requests'] loop
execute format('alter table public.%I enable row level security',tab);
execute format('revoke all on public.%I from public,anon,authenticated',tab);
execute format('grant select on public.%I to authenticated',tab);
execute format('grant all on public.%I to service_role',tab);
if tab='sales_operation_requests' then execute format('create policy operations_staff_read on public.%I for select to authenticated using(sales_private.operations_staff(agreement_id))',tab);
elsif tab in ('sales_service_stops','sales_renewal_requests') then execute format('create policy operations_staff_read on public.%I for select to authenticated using(sales_private.operations_staff(agreement_id))',tab);
else execute format('create policy operations_staff_read on public.%I for select to authenticated using(exists(select 1 from public.sales_operation_requests r where r.id=operation_id))',tab);end if;
execute format('create trigger %I after insert or update or delete on public.%I for each row execute function sales_private.capture_audit()',tab||'_audit',tab);
if tab in ('sales_operation_events','sales_service_stops','sales_invoice_credits','sales_resale_recoveries') then execute format('create trigger %I before update or delete on public.%I for each row execute function sales_private.immutable_record()',tab||'_immutable',tab);end if;
end loop;end$$;
grant usage,select on sequence public.sales_operation_events_id_seq to service_role;

create function sales_private.credit_operation(p_operation uuid,p_invoice uuid,p_ad bigint,p_asset bigint,p_tax bigint,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare r public.sales_operation_requests;i public.sales_invoices;prior_ad bigint;prior_asset bigint;prior_tax bigint;cash_due bigint;
begin
select * into r from public.sales_operation_requests where id=p_operation;
select * into i from public.sales_invoices where id=p_invoice for update;
if i.id is null or i.agreement_id<>r.agreement_id or i.is_test<>r.is_test or p_ad<0 or p_asset<0 or p_tax<0 or p_ad+p_asset+p_tax<=0 then raise exception 'Invalid invoice credit';end if;
select coalesce(sum(advertising_cents),0),coalesce(sum(asset_cents),0),coalesce(sum(tax_cents),0) into prior_ad,prior_asset,prior_tax from public.sales_invoice_credits where invoice_id=i.id;
if prior_ad+p_ad>i.advertising_cents or prior_asset+p_asset>i.asset_cents or prior_tax+p_tax>i.tax_cents then raise exception 'Credit exceeds signed invoice components';end if;
insert into public.sales_invoice_credits(operation_id,invoice_id,line_id,advertising_cents,asset_cents,tax_cents,reason,actor_id) values(r.id,i.id,r.line_id,p_ad,p_asset,p_tax,p_reason,auth.uid());
cash_due=greatest(0,i.collected_cents-i.refunded_cents-(i.total_cents-prior_ad-prior_asset-prior_tax-p_ad-p_asset-p_tax))-
 coalesce((select sum(amount_cents) from public.sales_refund_remedies where invoice_id=i.id and state='approved'),0);
if cash_due>0 then insert into public.sales_refund_remedies(operation_id,invoice_id,amount_cents) values(r.id,i.id,cash_due);end if;
-- Preserve original allocations. Pre-collection credits get a separate adjustment;
-- a refund after collection never automatically reduces an earned allocation.
insert into public.sales_allocation_adjustments(operation_id,allocation_id,amount_cents,actor_id)
select r.id,a.id,round(greatest(0,i.advertising_cents-prior_ad-p_ad)*0.30)::bigint-sales_private.allocation_effective_amount(a.id),auth.uid() from public.sales_allocations a where a.agreement_id=i.agreement_id and a.kind='sale' and a.earned_at is null and (a.invoice_id=i.id or (a.invoice_id is null and i.invoice_kind='agreement')) and round(greatest(0,i.advertising_cents-prior_ad-p_ad)*0.30)::bigint<sales_private.allocation_effective_amount(a.id);
end$$;
revoke all on function sales_private.credit_operation(uuid,uuid,bigint,bigint,bigint,text) from public,anon,authenticated;

create function public.sales_decide_operation(p_id uuid,p_approve boolean,p_note text,p_exception boolean default false,p_release_chamber boolean default false) returns void language plpgsql security definer set search_path='' as $$
declare r public.sales_operation_requests;l jsonb;dates date[];d date;replacement jsonb;input jsonb;g public.sales_agreements;policy_terms jsonb;
 inv public.sales_invoices;ad bigint=0;asset bigint=0;tax bigint=0;prior_ad bigint;prior_asset bigint;prior_tax bigint;work jsonb;ratio numeric;request_day date;chamber_refund boolean;
begin
perform pg_advisory_xact_lock(730031);
select * into r from public.sales_operation_requests where id=p_id for update;
if not found or not sales_private.can_manage_district(r.district_key) or p_note is null or length(btrim(p_note)) not between 1 and 3000 then raise exception 'Scoped manager decision and specific reason required';end if;
if r.state<>'requested' then raise exception 'Operation already decided';end if;
if p_approve is not true then update public.sales_operation_requests set state='denied',approved_by=auth.uid(),decision_reason=btrim(p_note),decided_at=sales_private.ops_now() where id=r.id;
insert into public.sales_operation_events(operation_id,actor_id,event,details) values(r.id,auth.uid(),'denied',jsonb_build_object('reason',btrim(p_note)));return;end if;
l=sales_private.agreement_line(r.agreement_id,r.line_id);select * into g from public.sales_agreements where id=r.agreement_id;
if l is distinct from r.before_line then raise exception 'Fulfillment terms changed; request a fresh review';end if;
if exists(select 1 from unnest(r.affected_dates) as selected(run_on) where sales_private.service_stopped(r.agreement_id,r.line_id,selected.run_on)) then raise exception 'Selected service dates have already been stopped or remedied';end if;
request_day=(r.requested_at at time zone 'America/Chicago')::date;
if r.kind in ('make_good','refund') then
 if not exists(select 1 from public.sales_invoices i where i.agreement_id=r.agreement_id and i.invoice_kind='agreement' and i.collected_cents-i.refunded_cents>=i.total_cents-sales_private.invoice_credit_total(i.id) and not i.payment_review_required) then raise exception 'KRTR remedies require verified paid service';end if;
 if exists(select 1 from public.sales_broadcast_placements bp join public.sales_broadcast_deliveries bd on bd.placement_id=bp.id where bp.agreement_id=r.agreement_id and bp.line_id=r.line_id and bp.run_on=any(r.affected_dates) and bd.status='delivered') and not p_exception then raise exception 'Delivery evidence exists; explicit manager exception and documented failure required';end if;
end if;
if r.kind in ('reschedule','make_good') then
 if l->>'product_code'='CH1' then raise exception 'Chamber term changes require a new reviewed proposal';end if;
 if r.kind='reschedule' and not (r.policy->>'reschedule_allowed')::boolean and not p_exception then raise exception 'Standard reschedule window is closed or already used';end if;
 if r.kind='reschedule' and exists(select 1 from public.sales_operation_requests x where x.agreement_id=r.agreement_id and x.line_id=r.line_id and x.kind='reschedule' and x.state='applied') then raise exception 'The one reschedule has already been used';end if;
 if exists(select 1 from public.sales_broadcast_placements bp join public.sales_broadcast_deliveries bd on bd.placement_id=bp.id where bp.agreement_id=r.agreement_id and bp.line_id=r.line_id and bp.run_on=any(r.affected_dates) and bd.status='delivered') and r.kind='reschedule' then raise exception 'Delivered placements cannot be rescheduled';end if;
 input=r.replacement_input||jsonb_build_object('line_id',r.line_id,'product_code',l->>'product_code','district_key',r.district_key,'show_id',l->'show_id','studio_id',l->'studio_id','assets','[]'::jsonb);
 select p.terms into policy_terms from public.sales_policy_versions p where p.id=(g.snapshot->>'policy_id')::uuid;
 replacement=sales_private.quote_line(r.organization_id,input,jsonb_build_array(input),coalesce(policy_terms,(select terms from public.sales_policy_versions order by version desc limit 1)));
 if replacement->'run_dates'=to_jsonb(r.affected_dates) then raise exception 'Choose different replacement dates';end if;
 if (replacement->>'start_date')::date<(sales_private.ops_now() at time zone 'America/Chicago')::date then raise exception 'Replacement must use future available dates';end if;
 if r.kind='reschedule' and (replacement->>'start_date')::date>request_day+60 and not p_exception then raise exception 'Replacement must start within sixty days of the request';end if;
 if l->>'product_code'='P05' then
 if jsonb_array_length(replacement->'run_dates')<>cardinality(r.affected_dates) then raise exception 'Use one replacement episode per affected Special';end if;
 else
 if cardinality(r.affected_dates)<>jsonb_array_length(l->'run_dates') and r.kind='reschedule' then raise exception 'Non-Specials reschedule the whole product term';end if;
 if l->>'product_code'<>'P13' and jsonb_array_length(replacement->'run_dates')<>jsonb_array_length(l->'run_dates') then raise exception 'Preserve the purchased product term';end if;
 end if;
 -- An amendment changes delivery dates, never the accepted price or commission.
 replacement=l||jsonb_build_object('start_date',replacement->'start_date','end_date',replacement->'end_date','valid_from_at',replacement->'valid_from_at','valid_until_at',replacement->'valid_until_at','run_dates',replacement->'run_dates','deadlines',replacement->'deadlines','resource_key',replacement->'resource_key','capacity',replacement->'capacity','operation_materials',(select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'asset_id',b.asset_id,'version',b.asset_version,'slot',b.slot,'run_on',b.run_on) order by b.id),'[]'::jsonb) from public.sales_creative_bindings b where b.agreement_id=r.agreement_id and b.line_id=r.line_id));
 update public.sales_operation_requests set state='awaiting_customer',after_line=replacement,replacement_dates=(select array_agg(value::date order by value::date) from jsonb_array_elements_text(replacement->'run_dates')),approved_by=auth.uid(),decision_reason=btrim(p_note),decided_at=sales_private.ops_now(),policy_exception=p_exception where id=r.id;
 insert into public.sales_operation_events(operation_id,actor_id,event,details) values(r.id,auth.uid(),'amendment_proposed',jsonb_build_object('after_line',replacement,'policy_exception',p_exception));
 perform sales_private.finance_notice(r.agreement_id,'operation-amendment:'||r.id,'A delivery-date amendment needs customer acceptance. Existing signed dates remain in force until acceptance.');return;
end if;
if r.kind not in ('cancel','refund') then raise exception 'Unsupported operation decision';end if;
if r.kind='cancel' and l->>'product_code'<>'CH1' and exists(select 1 from unnest(r.affected_dates) x where x<(sales_private.ops_now() at time zone 'America/Chicago')::date) then raise exception 'Past delivery dates require a documented make-good/refund remedy, not cancellation';end if;
foreach d in array r.affected_dates loop
 insert into public.sales_service_stops(agreement_id,line_id,run_on,operation_id) values(r.agreement_id,r.line_id,d,r.id) on conflict do nothing;
end loop;
update public.sales_inventory_units set state='released' where agreement_id=r.agreement_id and line_id=r.line_id and run_on=any(r.affected_dates) and state in ('held','booked');
if l->>'product_code'='CH1' then
 -- The annual obligation survives cancellation. A release is a separate explicit manager decision.
 chamber_refund=coalesce((r.policy->>'standard_refund_ad_cents')::bigint,0)>0;
 if p_release_chamber or chamber_refund then
 for inv in select * from public.sales_invoices where agreement_id=r.agreement_id and invoice_kind in ('chamber_month','chamber_annual') order by due_at,id for update loop
 if inv.invoice_kind='chamber_month' and inv.billing_month<date_trunc('month',sales_private.ops_now() at time zone 'America/Chicago')::date then continue;end if;
 ad=case when inv.invoice_kind='chamber_month' then (l->>'monthly_cents')::bigint else (l->>'advertising_cents')::bigint end;
 tax=case when inv.invoice_kind='chamber_month' then (l->>'monthly_tax_cents')::bigint else (l->>'tax_cents')::bigint end;
 -- Releases waive outstanding obligations; refunding money already collected needs a separate remedy.
 ratio=least(1,greatest(0,inv.total_cents-sales_private.invoice_credit_total(inv.id)-case when chamber_refund then 0 else inv.collected_cents-inv.refunded_cents end)::numeric/greatest(ad+tax,1));
 ad=floor(ad*ratio)::bigint;tax=floor(tax*ratio)::bigint;
 if ad+tax>0 then perform sales_private.credit_operation(r.id,inv.id,ad,0,tax,btrim(p_note));end if;
 end loop;end if;
else
 ad=(r.policy->>'standard_refund_ad_cents')::bigint;
 if r.cause='krtr' or p_exception then select coalesce(sum(sales_private.line_date_value(l,v)),0) into ad from unnest(r.affected_dates) v;end if;
 select * into inv from public.sales_invoices where agreement_id=r.agreement_id and invoice_kind='agreement' for update;
 select coalesce(sum(c.advertising_cents),0),coalesce(sum(c.asset_cents),0),coalesce(sum(c.tax_cents),0) into prior_ad,prior_asset,prior_tax from public.sales_invoice_credits c join public.sales_operation_requests x on x.id=c.operation_id where x.agreement_id=r.agreement_id and c.line_id=r.line_id;
 ad=greatest(0,least(ad,(l->>'advertising_cents')::bigint-prior_ad));
 if ad>0 and cardinality(r.affected_dates)=jsonb_array_length(l->'run_dates') then
 for work in select value from jsonb_array_elements(l->'assets') where coalesce((value->>'billed_here')::boolean,true) loop
 if not exists(select 1 from public.sales_asset_work w where w.asset_id=(work->>'id')::uuid and w.agreement_id=r.agreement_id and w.kind='creation' and w.state='completed' and w.authorized_by is not null) then asset=asset+coalesce((work->>'cents')::bigint,0);end if;
 end loop;end if;
 asset=greatest(0,least(asset,(l->>'asset_cents')::bigint-prior_asset));
 ratio=(case when (l->'tax'->>'advertising_taxable')::boolean then ad else 0 end+case when (l->'tax'->>'asset_work_taxable')::boolean then asset else 0 end)::numeric/nullif(case when (l->'tax'->>'advertising_taxable')::boolean then (l->>'advertising_cents')::bigint else 0 end+case when (l->'tax'->>'asset_work_taxable')::boolean then (l->>'asset_cents')::bigint else 0 end,0);
 tax=greatest(0,least(coalesce(round((l->>'tax_cents')::bigint*ratio)::bigint,0),(l->>'tax_cents')::bigint-prior_tax));
 if ad+asset+tax>0 then perform sales_private.credit_operation(r.id,inv.id,ad,asset,tax,btrim(p_note));end if;
end if;
update public.sales_operation_requests set state='applied',approved_by=auth.uid(),decision_reason=btrim(p_note),decided_at=sales_private.ops_now(),policy_exception=p_exception,policy=policy||jsonb_build_object('chamber_obligation_released',p_release_chamber) where id=r.id;
insert into public.sales_operation_events(operation_id,actor_id,event,details) values(r.id,auth.uid(),'service_stopped',jsonb_build_object('dates',r.affected_dates,'policy_exception',p_exception,'chamber_obligation_released',p_release_chamber));
perform sales_private.finance_notice(r.agreement_id,'operation-applied:'||r.id,'An approved cancellation stopped the affected service. Review the cancellation, remaining obligations and any refund due. Approval does not mean money was refunded.');
end$$;
revoke all on function public.sales_decide_operation(uuid,boolean,text,boolean,boolean) from public,anon;
grant execute on function public.sales_decide_operation(uuid,boolean,text,boolean,boolean) to authenticated;

create function public.sales_accept_operation(p_id uuid,p_name text,p_consent boolean,p_materials_accurate boolean,p_method text default 'digital',p_signed_on date default null,p_paper_reference text default null) returns void language plpgsql security definer set search_path='' as $$
declare r public.sales_operation_requests;g public.sales_agreements;l jsonb;proposed jsonb;effective jsonb;current_materials jsonb;new_dates date[];all_dates date[];remaining date[];d date;old_on date;value_map jsonb='{}';deadline_map jsonb;replacement_value bigint=0;allocated bigint;pos integer=0;n integer;
 inv public.sales_invoices;unit public.sales_inventory_units;b public.sales_creative_bindings;chosen integer;paid boolean;hold_until timestamptz;due_at timestamptz;next_deadline jsonb;actor uuid=auth.uid();
begin
perform pg_advisory_xact_lock(730031);
select * into r from public.sales_operation_requests where id=p_id for update;select * into g from public.sales_agreements where id=r.agreement_id;
if r.id is null or p_consent is distinct from true or p_materials_accurate is distinct from true or p_name is null or length(btrim(p_name)) not between 1 and 200 or p_method not in ('digital','paper') then raise exception 'Named acceptance of exact dates and material accuracy required';end if;
if (p_method='digital' and not sales_private.operations_customer(r.agreement_id)) or (p_method='paper' and not sales_private.operations_staff(r.agreement_id)) then raise exception 'Amendment acceptance denied';end if;
if p_method='paper' and (p_signed_on is null or p_signed_on>(sales_private.ops_now() at time zone 'America/Chicago')::date or p_paper_reference is null or p_paper_reference not like g.organization_id::text||'/'||actor::text||'/%.pdf' or not exists(select 1 from storage.objects where bucket_id='sales-agreements' and name=p_paper_reference)) then raise exception 'Uploaded signed amendment PDF and actual signature date required';end if;
if r.state='applied' and r.accepted_by=actor and r.accepted_name=btrim(p_name) and r.accepted_method=p_method then return;end if;
if r.state<>'awaiting_customer' or r.after_line is null then raise exception 'A reviewed amendment is required';end if;
l=sales_private.agreement_line(r.agreement_id,r.line_id);proposed=r.after_line;
if l is distinct from r.before_line then raise exception 'Delivery terms changed; request fresh review';end if;
if r.kind='reschedule' and (sales_private.ops_now() at time zone 'America/Chicago')::date >=(l->>'start_date')::date and l->>'product_code'<>'P05' then raise exception 'Campaign already launched; existing delivery cannot be silently moved';end if;
if r.kind='reschedule' and l->>'product_code'='P05' and exists(select 1 from unnest(r.affected_dates) v where sales_private.ops_now()>sales_private.approval_deadline(r.agreement_id,r.line_id,v)) and not r.policy_exception then raise exception 'Submission deadline passed before acceptance';end if;
select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'asset_id',x.asset_id,'version',x.asset_version,'slot',x.slot,'run_on',x.run_on) order by x.id),'[]'::jsonb) into current_materials from public.sales_creative_bindings x where x.agreement_id=r.agreement_id and x.line_id=r.line_id;
if current_materials is distinct from proposed->'operation_materials' then raise exception 'Assigned materials changed; review the amendment again';end if;
select array_agg(value::date order by value::date) into new_dates from jsonb_array_elements_text(proposed->'run_dates');n=cardinality(new_dates);
if n is null or n=0 or new_dates[1]<(sales_private.ops_now() at time zone 'America/Chicago')::date then raise exception 'Replacement dates are no longer future dates';end if;
select array_agg(value::date order by value::date) into remaining from jsonb_array_elements_text(l->'run_dates') where not(value::date=any(r.affected_dates));
if exists(select 1 from unnest(new_dates) v where v=any(coalesce(remaining,'{}'))) then raise exception 'Replacement overlaps an unaffected purchased date';end if;
select array_agg(v order by v) into all_dates from (select unnest(coalesce(remaining,'{}')) v union select unnest(new_dates) union select unnest(case when r.kind='make_good' then r.affected_dates else '{}'::date[] end)) dates;
perform sales_private.expire_finance_hold(u.agreement_id) from (select distinct existing_unit.agreement_id from public.sales_inventory_units existing_unit where existing_unit.resource_key=proposed->>'resource_key' and existing_unit.run_on=any(new_dates) and existing_unit.state='held' and (existing_unit.hold_until<=now() or existing_unit.payment_due_at<=now())) u;
if not (sales_private.inventory_status(jsonb_build_array(proposed),r.organization_id,r.agreement_id)->>'available')::boolean then raise exception 'Replacement inventory is unavailable; no dates were changed';end if;
select * into inv from public.sales_invoices where agreement_id=r.agreement_id and invoice_kind='agreement' for update;
if inv.id is null or inv.payment_review_required then raise exception 'Resolve payment reconciliation before changing inventory';end if;
paid=inv.collected_cents-inv.refunded_cents>=inv.total_cents-sales_private.invoice_credit_total(inv.id);
if not paid and inv.collected_cents>0 then raise exception 'Resolve partial payment before changing inventory';end if;
select min((x->>'payment_due_at')::timestamptz) into due_at from jsonb_array_elements(proposed->'deadlines') x;
hold_until=least(sales_private.central_deadline(sales_private.business_shift((sales_private.ops_now() at time zone 'America/Chicago')::date,5)),due_at);
if not paid and hold_until<=sales_private.ops_now() then raise exception 'Payment is required before accepting these replacement dates';end if;
foreach d in array r.affected_dates loop
 replacement_value=replacement_value+sales_private.line_date_value(l,d);
 if not(d=any(new_dates)) then insert into public.sales_service_stops values(r.agreement_id,r.line_id,d,r.id,sales_private.ops_now()) on conflict do nothing;update public.sales_inventory_units set state='released' where agreement_id=r.agreement_id and line_id=r.line_id and run_on=d;end if;
end loop;
foreach d in array all_dates loop
 if d=any(new_dates) then pos=pos+1;allocated=replacement_value/n+case when pos<=replacement_value%n then 1 else 0 end;
 elsif d=any(r.affected_dates) then allocated=0;else allocated=sales_private.line_date_value(l,d);end if;
 value_map=value_map||jsonb_build_object(d::text,allocated);
end loop;
deadline_map=coalesce(l->'operations_deadlines','{}');
foreach d in array new_dates loop
 select * into unit from public.sales_inventory_units where agreement_id=r.agreement_id and line_id=r.line_id and run_on=d;
 if sales_private.service_stopped(r.agreement_id,r.line_id,d) then raise exception 'A stopped date cannot be silently reactivated';end if;
 select min(choices.value) into chosen from generate_series(1,(proposed->>'capacity')::int) choices(value) where not exists(select 1 from public.sales_inventory_units u where u.resource_key=proposed->>'resource_key' and u.run_on=d and u.slot=choices.value and u.is_test=r.is_test and u.state in ('held','booked') and not(u.agreement_id=r.agreement_id and u.line_id=r.line_id));
 if chosen is null then raise exception 'Replacement slot is no longer available';end if;
 insert into public.sales_inventory_units(agreement_id,line_id,quote_id,version,organization_id,district_key,product_code,resource_key,run_on,slot,state,hold_until,payment_due_at)
 select r.agreement_id,r.line_id,e.quote_id,e.version,r.organization_id,r.district_key,l->>'product_code',proposed->>'resource_key',d,chosen,case when paid then 'booked' else 'held' end,hold_until,due_at from public.sales_inventory_agreements e where e.agreement_id=r.agreement_id
 on conflict(agreement_id,line_id,run_on) do update set slot=chosen,state=case when paid then 'booked' else 'held' end,hold_until=excluded.hold_until,payment_due_at=excluded.payment_due_at;
 select x into next_deadline from jsonb_array_elements(proposed->'deadlines') x where l->>'product_code'<>'P05' or x->>'run_on'=d::text order by x->>'run_on' limit 1;
 deadline_map=deadline_map||jsonb_build_object(d::text,next_deadline);
 old_on=case when l->>'product_code'='P05' then r.affected_dates[array_position(new_dates,d)] else r.affected_dates[1] end;
 for b in select distinct on(slot) * from public.sales_creative_bindings x where x.agreement_id=r.agreement_id and x.line_id=r.line_id and (x.run_on is null or x.run_on=old_on) order by slot,run_on nulls last loop
 insert into public.sales_creative_bindings(id,agreement_id,line_id,slot,run_on,asset_id,asset_version,actor_id) values(gen_random_uuid(),r.agreement_id,r.line_id,b.slot,d,b.asset_id,b.asset_version,actor) on conflict do nothing;
 end loop;
end loop;
effective=l||jsonb_build_object('run_dates',to_jsonb(all_dates),'start_date',all_dates[1],'end_date',all_dates[cardinality(all_dates)],'valid_from_at',all_dates[1]::timestamp at time zone 'America/Chicago','valid_until_at',(all_dates[cardinality(all_dates)]+1)::timestamp at time zone 'America/Chicago','operations_date_values',value_map,'operations_deadlines',deadline_map);
update public.sales_operation_requests set state='applied',after_line=effective,accepted_by=actor,accepted_name=btrim(p_name),accepted_at=sales_private.ops_now(),accepted_method=p_method,signed_on=case when p_method='paper' then p_signed_on else (sales_private.ops_now() at time zone 'America/Chicago')::date end,paper_reference=p_paper_reference where id=r.id;
if not paid then update public.sales_invoices set due_at=(select min(payment_due_at) from public.sales_inventory_units u where u.agreement_id=r.agreement_id and u.state='held' and not sales_private.service_stopped(u.agreement_id,u.line_id,u.run_on)),inventory_status='held' where id=inv.id;end if;
insert into public.sales_operation_events(operation_id,actor_id,event,details) values(r.id,actor,'customer_accepted',jsonb_build_object('new_dates',new_dates,'method',p_method,'signed_on',p_signed_on,'materials_confirmed_accurate',true));
perform sales_private.finance_notice(r.agreement_id,'operation-accepted:'||r.id,'Customer accepted the exact replacement dates and retained material accuracy. Signed financial attribution is unchanged; current payment and approval requirements still apply.');
end$$;
revoke all on function public.sales_accept_operation(uuid,text,boolean,boolean,text,date,text) from public,anon;
grant execute on function public.sales_accept_operation(uuid,text,boolean,boolean,text,date,text) to authenticated;
commit;
