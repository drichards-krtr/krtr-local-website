-- Custom services use existing signing/finance evidence but never ad inventory.
begin;
set local lock_timeout='5s';
create table public.sales_custom_tax_versions(id uuid primary key default gen_random_uuid(),district_key text not null references public.sales_districts(district_key),is_test boolean not null,version integer not null,label text not null check(length(btrim(label)) between 1 and 100),rate_bps integer not null check(rate_bps between 0 and 10000),taxable boolean not null,created_by uuid not null references public.sales_profiles(id),created_at timestamptz not null default now(),unique(district_key,is_test,version));
alter table public.sales_custom_tax_versions enable row level security;
revoke all on public.sales_custom_tax_versions from public,anon,authenticated;
grant select on public.sales_custom_tax_versions to authenticated;
grant all on public.sales_custom_tax_versions to service_role;
create policy custom_tax_read on public.sales_custom_tax_versions for select to authenticated using(sales_private.is_sales_staff());
create trigger custom_tax_immutable before update or delete on public.sales_custom_tax_versions for each row execute function sales_private.immutable_record();
create trigger custom_tax_audit after insert on public.sales_custom_tax_versions for each row execute function sales_private.capture_audit();
create function public.sales_configure_custom_tax(p_district text,p_test boolean,p_label text,p_bps integer,p_taxable boolean) returns void language plpgsql security definer set search_path='' as $$begin
perform pg_advisory_xact_lock(730031);
if not sales_private.can_manage_scope(array[p_district]) or p_test is null or p_taxable is null then raise exception 'Scoped manager tax configuration required';end if;
insert into public.sales_custom_tax_versions(district_key,is_test,version,label,rate_bps,taxable,created_by) select p_district,p_test,coalesce(max(version),0)+1,btrim(p_label),p_bps,p_taxable,auth.uid() from public.sales_custom_tax_versions where district_key=p_district and is_test=p_test;
end$$;
revoke all on function public.sales_configure_custom_tax(text,boolean,text,integer,boolean) from public,anon;
grant execute on function public.sales_configure_custom_tax(text,boolean,text,integer,boolean) to authenticated;
create function public.sales_save_custom_quote(p_org uuid,p_district text,p_title text,p_items jsonb,p_due date,p_terms text default '',p_quote uuid default null,p_expected integer default null) returns uuid language plpgsql security definer set search_path='' as $$
declare q public.sales_quotes;org public.sales_organizations;t public.sales_custom_tax_versions;policy public.sales_policy_versions;item jsonb;items jsonb='[]';line jsonb;lines jsonb='[]';qty numeric;rate bigint;amount bigint;subtotal bigint=0;tax bigint;content jsonb;previous text;begin
perform pg_advisory_xact_lock(730031);
select * into org from public.sales_organizations where id=p_org;
if org.id is null or not sales_private.is_sales_staff() or not(sales_private.can_edit_customer(p_org) or sales_private.can_manage_scope(array[p_district])) or not exists(select 1 from public.sales_organization_districts where organization_id=p_org and district_key=p_district) then raise exception 'Custom-work customer and district scope denied';end if;
if char_length(btrim(coalesce(p_title,''))) not between 1 and 200 or p_due is null or sales_private.central_deadline(p_due)<=now() or char_length(coalesce(p_terms,''))>10000 then raise exception 'Title, future payment deadline and valid Additional Terms required';end if;
if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 50 then raise exception 'Enter between one and fifty items';end if;
select * into t from public.sales_custom_tax_versions where district_key=p_district and is_test=org.is_test order by version desc limit 1;
if not found then raise exception 'A manager must configure custom-work tax treatment for this district and workspace first';end if;
for item in select value from jsonb_array_elements(p_items) loop
if length(btrim(coalesce(item->>'description',''))) not between 1 and 2000 or coalesce(item->>'quantity','') !~ '^[0-9]{1,7}(\.[0-9]{1,3})?$' or coalesce(item->>'rate_cents','') !~ '^[0-9]{1,9}$' then raise exception 'Each item requires a description, positive quantity (up to three decimals) and a nonnegative cents rate';end if;
qty=(item->>'quantity')::numeric;rate=(item->>'rate_cents')::bigint;if qty<=0 then raise exception 'Quantity must be positive';end if;
amount=round(qty*rate);subtotal=subtotal+amount;if subtotal>99999999 then raise exception 'Custom proposal total exceeds supported payment range';end if;
line=jsonb_build_object('line_id',gen_random_uuid(),'product_code','CUSTOM','product_name',btrim(p_title),'district_key',p_district,'description',btrim(item->>'description'),'quantity',qty,'rate_cents',rate,'advertising_cents',amount,'asset_cents',0,'start_date',(now() at time zone 'America/Chicago')::date,'end_date',p_due,'run_dates','[]'::jsonb,'assets','[]'::jsonb,'deadlines','[]'::jsonb,'deliverables',jsonb_build_object('service',btrim(item->>'description')));
lines=lines||jsonb_build_array(line);end loop;
if subtotal<=0 then raise exception 'A positive proposal total is required';end if;
tax=case when t.taxable then round(subtotal::numeric*t.rate_bps/10000) else 0 end;if subtotal+tax>99999999 then raise exception 'Custom proposal total exceeds supported payment range';end if;
if p_quote is null then insert into public.sales_quotes(organization_id,created_by) values(p_org,auth.uid()) returning * into q;
else select * into q from public.sales_quotes where id=p_quote for update;
if q.id is null or q.organization_id<>p_org or not sales_private.can_work_quote(q.id) or q.status='accepted' or q.current_version is distinct from p_expected or not exists(select 1 from public.sales_quote_versions v where v.quote_id=q.id and v.version=q.current_version and v.content->>'custom_work'='true') then raise exception 'Custom proposal unavailable, accepted or changed; reload before saving';end if;end if;
select * into policy from public.sales_policy_versions order by version desc limit 1;
content=jsonb_build_object('custom_work',true,'title',btrim(p_title),'is_test',org.is_test,'lines',lines,'input_lines',p_items,'advertising_cents',subtotal,'asset_cents',0,'tax_cents',tax,'total_cents',subtotal+tax,'payment_due_at',sales_private.central_deadline(p_due),'custom_tax',to_jsonb(t)-'created_by','policy_terms',jsonb_build_object('scope','Custom client services only; no KRTR advertising inventory or social publication.','payment','One invoice on acceptance; payment due by the stated deadline. No automatic recurring charges.','changes','Changes require a newly accepted proposal. Tax, receipts and commission follow the recorded terms.'),'warnings','[]'::jsonb,'overrides','[]'::jsonb);
previous=current_setting('krtr.quote_additional_terms',true);perform set_config('krtr.quote_additional_terms',jsonb_build_object('text',coalesce(p_terms,''))::text,true);
insert into public.sales_quote_versions(quote_id,version,policy_id,content,created_by) values(q.id,q.current_version+1,policy.id,content,auth.uid());perform set_config('krtr.quote_additional_terms',coalesce(previous,''),true);
update public.sales_quotes set current_version=q.current_version+1,status='draft',updated_at=now() where id=q.id;return q.id;
end$$;
revoke all on function public.sales_save_custom_quote(uuid,text,text,jsonb,date,text,uuid,integer) from public,anon;
grant execute on function public.sales_save_custom_quote(uuid,text,text,jsonb,date,text,uuid,integer) to authenticated;
alter table public.sales_invoices drop constraint sales_invoice_kind_check;
alter table public.sales_invoices drop constraint sales_work_invoice_kind;
alter table public.sales_invoices add constraint sales_invoice_kind_check check(invoice_kind in ('agreement','asset_work','chamber_month','chamber_annual','custom_work'));
alter table public.sales_invoices add constraint sales_work_invoice_kind check((invoice_kind in ('agreement','custom_work') and asset_work_id is null and billing_month is null) or (invoice_kind='asset_work' and asset_work_id is not null and advertising_cents=0 and billing_month is null) or (invoice_kind in ('chamber_month','chamber_annual') and asset_work_id is null and billing_month is not null and extract(day from billing_month)=1 and asset_cents=0));
create unique index sales_custom_invoice_once on public.sales_invoices(agreement_id) where invoice_kind='custom_work';
create function sales_private.start_custom_work(p_agreement uuid) returns void language plpgsql security definer set search_path='' as $$declare g public.sales_agreements;inv uuid;begin
select * into g from public.sales_agreements where id=p_agreement;
if g.snapshot->>'custom_work' is distinct from 'true' or (g.snapshot->>'payment_due_at')::timestamptz<=now() then raise exception 'Custom-work payment deadline elapsed; revise proposal';end if;
insert into public.sales_invoices(agreement_id,invoice_kind,advertising_cents,asset_cents,tax_cents,total_cents,due_at,inventory_status) values(g.id,'custom_work',(g.snapshot->>'advertising_cents')::bigint,0,(g.snapshot->>'tax_cents')::bigint,(g.snapshot->>'total_cents')::bigint,(g.snapshot->>'payment_due_at')::timestamptz,'held') returning id into inv;
insert into public.sales_allocations(agreement_id,invoice_id,beneficiary_id,beneficiary_kind,kind,basis_cents,rate_bps,amount_cents) values(g.id,inv,g.seller_id,g.seller_kind,'sale',(g.snapshot->>'advertising_cents')::bigint,3000,round((g.snapshot->>'advertising_cents')::numeric*.30));
update public.sales_quotes set status='accepted',updated_at=now() where id=(g.snapshot->>'quote_id')::uuid;
perform sales_private.finance_notice(g.id,'custom-signed:'||g.id,'Custom services accepted. Invoice available; no KRTR advertising inventory reserved.');end$$;
revoke all on function sales_private.start_custom_work(uuid) from public,anon,authenticated;
create or replace function public.sales_sign_quote(p_quote uuid,p_version integer,p_key uuid,p_name text,p_consent boolean,p_method text default 'digital',p_signed_on date default null,p_paper_ref text default null) returns uuid language plpgsql security definer set search_path='' as $$
 declare q public.sales_quotes; content jsonb; org public.sales_organizations; existing uuid; deadline timestamptz; signer_email text; policy uuid;
 begin
 perform pg_advisory_xact_lock(730031);
 select * into q from public.sales_quotes where id=p_quote for update;
 if not found or not sales_private.active_user() then raise exception 'Signing unavailable';end if;
 if p_method='digital' then
 if p_signed_on is not null or p_paper_ref is not null then raise exception 'Digital signature uses the verified current timestamp';end if;
 if p_consent is distinct from true or not exists(select 1 from public.sales_organization_members m where m.organization_id=q.organization_id and m.user_id=auth.uid() and m.can_view and m.can_sign_agreements) then raise exception 'Customer signing permission and explicit acceptance required';end if;
 elsif p_method='paper' then
 if not sales_private.can_work_quote(p_quote) or p_consent is distinct from true then raise exception 'Authorized staff must attest to the uploaded signature';end if;
 if p_signed_on is null or p_signed_on>(now() at time zone 'America/Chicago')::date or p_signed_on<(q.created_at at time zone 'America/Chicago')::date then raise exception 'Actual signature date required';end if;
 if p_paper_ref is null or p_paper_ref not like q.organization_id::text||'/'||auth.uid()::text||'/%.pdf' then raise exception 'Private uploaded paper signature required';end if;
 if to_regclass('storage.objects') is null then raise exception 'Private agreement storage not configured';end if;
 if not exists(select 1 from storage.objects where bucket_id='sales-agreements' and name=p_paper_ref) then raise exception 'Upload the signed PDF first';end if;
 else raise exception 'Unknown signing method';end if;
 if p_name is null or char_length(btrim(p_name)) not between 1 and 200 or p_key is null then raise exception 'Signer name and request identity required';end if;
 select agreement_id into existing from public.sales_inventory_agreements where quote_id=p_quote and version=p_version;
 if existing is not null then
 if not exists(select 1 from public.sales_agreements where id=existing) then raise exception 'Legacy evidence needs owner reconciliation';end if;
 return existing;end if;
 if exists(select 1 from public.sales_inventory_agreements where agreement_id=p_key) then raise exception 'Request identity belongs to another agreement';end if;
 if q.current_version<>p_version or q.status<>'sent' then raise exception 'Quote changed or withdrawn; review the current shared version';end if;
 select v.content,v.policy_id into content,policy from public.sales_quote_versions v where v.quote_id=p_quote and v.version=p_version;
 perform sales_private.require_additional_terms_approval(q.id,p_version);
 if (content->>'total_cents')::bigint<=0 then raise exception 'A positive invoice total is required';end if;
 if exists(select 1 from jsonb_array_elements(content->'lines') l cross join lateral jsonb_array_elements(l->'deadlines') d where (d->>'approval_due_at')::timestamptz<=now() or (d->>'payment_due_at')::timestamptz<=now() or (d->>'production_inputs_due_on')::date<(now() at time zone 'America/Chicago')::date)
 then raise exception 'A requirement deadline has passed; obtain new approved terms';end if;
 -- Last-minute bookings remain blocked until Chunk 5 can verify actual approved materials/capacity.
 if exists(select 1 from jsonb_array_elements(content->'overrides') o where coalesce((o->'terms'->>'allow_short_lead')::boolean,false)) then raise exception 'Last-minute signing requires verified asset and production readiness (Chunk 5)';end if;
 select * into org from public.sales_organizations where id=q.organization_id for update;
 if not sales_private.eligible_seller(org.salesperson_id) then raise exception 'Assign an active selling staff member first';end if;
 select coalesce(email,'') into signer_email from auth.users where id=auth.uid();
 insert into public.sales_inventory_agreements(agreement_id,quote_id,version,signed_by,signed_at,signing_method,paper_signer_name,paper_signature_ref,signature_precision)
 values(p_key,p_quote,p_version,auth.uid(),case when p_method='paper' then p_signed_on::timestamp at time zone 'America/Chicago' else now() end,p_method,case when p_method='paper' then btrim(p_name) end,p_paper_ref,case when p_method='paper' then 'date' else 'timestamp' end);
 insert into public.sales_agreements(id,organization_id,seller_id,seller_kind,district_keys,signed_name,signed_email,signature_on,consent_text,snapshot)
 values(p_key,q.organization_id,org.salesperson_id,case when exists(select 1 from public.sales_owner where user_id=org.salesperson_id) then 'owner' else 'employee' end,
 array(select distinct l->>'district_key' from jsonb_array_elements(content->'lines') l),btrim(p_name),case when p_method='digital' then signer_email else '' end,coalesce(p_signed_on,(now() at time zone 'America/Chicago')::date),
 'I am authorized to accept this exact agreement version, its placements, dates, prices, deadlines and policies on behalf of this organization.',content||jsonb_build_object('organization_name',org.company_name,'quote_id',q.id,'version',p_version,'policy_id',policy,'paper_signature_ref',p_paper_ref));
 if content->>'custom_work'='true' then perform sales_private.start_custom_work(p_key);return p_key;end if;
 if content->'lines'->0->>'product_code'='CH1' then
 perform sales_private.chamber_start_contract(p_key);return p_key;end if;
 perform sales_private.reserve_signed_quote(p_key);
 select min((d->>'payment_due_at')::timestamptz) into deadline from jsonb_array_elements(content->'lines') l cross join lateral jsonb_array_elements(l->'deadlines') d;
 insert into public.sales_invoices(agreement_id,advertising_cents,asset_cents,tax_cents,total_cents,due_at) values(p_key,(content->>'advertising_cents')::bigint,(content->>'asset_cents')::bigint,(content->>'tax_cents')::bigint,(content->>'total_cents')::bigint,deadline);
 insert into public.sales_allocations(agreement_id,beneficiary_id,beneficiary_kind,kind,basis_cents,rate_bps,amount_cents)
 select p_key,a.seller_id,a.seller_kind,'sale',(content->>'advertising_cents')::bigint,3000,round((content->>'advertising_cents')::numeric*0.30)::bigint from public.sales_agreements a where a.id=p_key;
 update public.sales_opportunities set stage='signed_awaiting_payment',version=version+1,updated_at=now(),next_action='Collect full upfront payment',next_action_on=(deadline at time zone 'America/Chicago')::date where id=q.opportunity_id;
 perform sales_private.finance_notice(p_key,'signed:'||p_key,'Agreement signed. Invoice issued; full upfront payment is required before its deadline.');
 return p_key;
 end;
$$;
create or replace function public.sales_publish_quote(p_quote uuid,p_version integer) returns void language plpgsql security definer set search_path='' as $$
 declare q public.sales_quotes; content jsonb; check_line jsonb; deadline jsonb;
 begin
 select * into q from public.sales_quotes where id=p_quote for update;
 if not found or not sales_private.can_work_quote(q.id) then raise exception 'Quote publication denied';end if;
 if q.current_version<>p_version or q.status='accepted' then raise exception 'Quote changed or already accepted';end if;
 select v.content into content from public.sales_quote_versions v where v.quote_id=q.id and v.version=p_version;
 perform sales_private.require_additional_terms_approval(q.id,p_version);
 if content->>'custom_work'='true' and (content->>'payment_due_at')::timestamptz<=now() then raise exception 'Payment deadline elapsed; revise custom proposal';end if;
 if jsonb_array_length(content->'warnings')>0 or content->'total_cents'='null'::jsonb then raise exception 'Resolve quote warnings before sharing final terms';end if;
 for check_line in select value from jsonb_array_elements(content->'lines') loop
 if check_line->>'product_code' not in ('CH1','CUSTOM') and (check_line->>'start_date')::date<(now() at time zone 'America/Chicago')::date then raise exception 'Launch date elapsed; revise quote';end if;
 for deadline in select value from jsonb_array_elements(check_line->'deadlines') loop
 if (deadline->>'payment_due_at')::timestamptz<=now() or (deadline->>'approval_due_at')::timestamptz<=now() then raise exception 'Quote deadlines elapsed; obtain approved new terms before sharing';end if;
 if (deadline->>'production_inputs_due_on')::date<(now() at time zone 'America/Chicago')::date and not exists(select 1 from public.sales_quote_overrides r where r.id::text in(select jsonb_array_elements_text(content->'override_ids')) and r.decision='approved' and coalesce((r.terms->>'allow_short_lead')::boolean,false) and (r.line_id is null or r.line_id::text=check_line->>'line_id')) then raise exception 'Production input deadline elapsed; scoped exception required';end if;
 end loop;end loop;
 if exists(select 1 from public.sales_quote_overrides where quote_id=q.id and version=p_version and decision='pending') then raise exception 'Pending overrides cannot become committed terms';end if;
 if not (sales_private.quote_availability(q.id,p_version)->>'available')::boolean then raise exception 'Inventory or industry clearance is unavailable; choose dates or seek review';end if;
 if q.status='sent' then return;end if;
 insert into public.sales_quote_publications(quote_id,version,event,actor_id) values(q.id,p_version,'sent',auth.uid());
 update public.sales_quotes set status='sent',updated_at=now() where id=q.id;
 insert into public.sales_notifications(recipient_id,event_key,organization_id,message,action_path)
 select m.user_id,'quote:'||q.id::text||':'||p_version,q.organization_id,'A proposal is ready to review. Unsigned proposals do not reserve inventory.','/quotes/'||q.id::text from public.sales_organization_members m where m.organization_id=q.organization_id and m.can_view on conflict do nothing;
 end;
$$;
create or replace function public.sales_payment_eligibility_base(p_invoice uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
 declare inv public.sales_invoices;
 begin select * into inv from public.sales_invoices where id=p_invoice;
 if not found or not sales_private.can_read_agreement(inv.agreement_id) then raise exception 'Invoice unavailable';end if;
 if inv.invoice_kind in ('chamber_month','chamber_annual') then return jsonb_build_object('invoice_id',inv.id,'currency',inv.currency,'amount_cents',greatest(0,inv.total_cents-sales_private.invoice_credit_total(inv.id)),'eligible',sales_private.invoice_due(inv.id)>0 and inv.collected_cents=0 and inv.refunded_cents=0 and not inv.payment_review_required and (select end_on from public.sales_chamber_contracts where agreement_id=inv.agreement_id)>=(sales_private.web_now() at time zone 'America/Chicago')::date and not exists(select 1 from public.sales_checks where invoice_id=inv.id and state in ('received','deposited')));end if;
 if inv.invoice_kind in ('asset_work','custom_work') then return jsonb_build_object('invoice_id',inv.id,'currency',inv.currency,'amount_cents',greatest(0,inv.total_cents-sales_private.invoice_credit_total(inv.id)),'eligible',sales_private.invoice_due(inv.id)>0 and inv.collected_cents=0 and not inv.payment_review_required and inv.refunded_cents=0 and inv.due_at>now() and not exists(select 1 from public.sales_checks where invoice_id=inv.id and state in ('received','deposited')));end if;
 return jsonb_build_object('invoice_id',inv.id,'currency',inv.currency,'amount_cents',greatest(0,inv.total_cents-sales_private.invoice_credit_total(inv.id)),'eligible',sales_private.invoice_due(inv.id)>0 and inv.collected_cents=0 and inv.inventory_status='held' and inv.due_at>now() and exists(select 1 from public.sales_inventory_units where agreement_id=inv.agreement_id and not sales_private.service_stopped(agreement_id,line_id,run_on)) and not exists(select 1 from public.sales_inventory_units where agreement_id=inv.agreement_id and not sales_private.service_stopped(agreement_id,line_id,run_on) and (state<>'held' or hold_until<=now() or payment_due_at<=now())) and not exists(select 1 from public.sales_checks where invoice_id=inv.id and state in ('received','deposited')));
 end;
$$;
create or replace function sales_private.post_finance_event(p_invoice uuid,p_provider text,p_key text,p_transaction text,p_kind text,p_cents bigint,p_currency text,p_occurred timestamptz) returns uuid language plpgsql security definer set search_path='' as $$
 declare inv public.sales_invoices; previous public.sales_payment_events; event_id uuid; can_book boolean; qid uuid;
 begin
 perform pg_advisory_xact_lock(730031);
 select * into previous from public.sales_payment_events where provider=p_provider and event_key=p_key;
 if found then
 if previous.invoice_id<>p_invoice or previous.kind<>p_kind or previous.amount_cents<>p_cents or previous.currency<>p_currency or previous.transaction_ref<>p_transaction or previous.occurred_at<>p_occurred then raise exception 'Conflicting duplicate financial event';end if;return previous.id;end if;
 select * into inv from public.sales_invoices where id=p_invoice for update;if not found then raise exception 'Invoice unavailable';end if;
 if p_cents is null or p_cents<=0 or p_currency is distinct from inv.currency or p_occurred is null or p_occurred>now()+interval '5 minutes' or p_occurred<inv.created_at-interval '5 minutes' then raise exception 'Invalid verified payment amount, currency or occurrence time';end if;
 select * into previous from public.sales_payment_events where provider=p_provider and transaction_ref=p_transaction and kind=p_kind and kind in ('captured','check_cleared');
 if found then
 if previous.invoice_id<>p_invoice or previous.amount_cents<>p_cents or previous.currency<>p_currency then raise exception 'Conflicting duplicate captured transaction';end if;return previous.id;end if;
 if p_kind='check_cleared' and (inv.collected_cents<>0 or p_cents not in ((inv.total_cents-sales_private.invoice_credit_total(inv.id)),inv.total_cents)) then raise exception 'Check clearance requires reconciliation of existing collections';end if;
 if p_kind='refunded' then
 if p_cents>inv.collected_cents-inv.refunded_cents then raise exception 'Refund exceeds actual collected balance';end if;
 elsif p_kind not in ('processor_fee','bank_payout','captured','check_cleared') then raise exception 'Unsupported normalized financial event';end if;
 insert into public.sales_payment_events(invoice_id,provider,event_key,transaction_ref,kind,amount_cents,currency,occurred_at) values(p_invoice,p_provider,p_key,p_transaction,p_kind,p_cents,p_currency,p_occurred) returning id into event_id;
 if inv.invoice_kind in ('chamber_month','chamber_annual') then
 if p_kind in ('captured','check_cleared') then
 update public.sales_invoices set collected_cents=collected_cents+p_cents,payment_review_required=(inv.collected_cents<>0 or p_cents<>(inv.total_cents-sales_private.invoice_credit_total(inv.id))),inventory_status=case when inv.collected_cents=0 and p_cents=(inv.total_cents-sales_private.invoice_credit_total(inv.id)) then 'booked' else 'payment_conflict' end where id=inv.id;
 insert into public.sales_receipts(invoice_id,payment_event_id,kind,amount_cents,method,occurred_at) values(inv.id,event_id,'payment',p_cents,case when p_kind='check_cleared' then 'check' else 'card' end,p_occurred);
 if inv.collected_cents=0 and p_cents=(inv.total_cents-sales_private.invoice_credit_total(inv.id)) then
 insert into public.sales_allocations(agreement_id,beneficiary_id,beneficiary_kind,kind,basis_cents,rate_bps,amount_cents,earned_at,invoice_id)
 select a.id,a.seller_id,a.seller_kind,'sale',greatest(0,inv.advertising_cents-sales_private.invoice_ad_credit(inv.id)),3000,round(greatest(0,inv.advertising_cents-sales_private.invoice_ad_credit(inv.id))*0.30)::bigint,now(),inv.id from public.sales_agreements a where a.id=inv.agreement_id;
 select quote_id into qid from public.sales_inventory_agreements where agreement_id=inv.agreement_id;
 if inv.billing_month=(select start_on from public.sales_chamber_contracts where agreement_id=inv.agreement_id) then
 update public.sales_opportunities set stage='won',version=version+1,updated_at=now(),next_action=case when inv.invoice_kind='chamber_annual' then 'Review Chamber renewal before term end' else 'Review next Chamber monthly payment' end,next_action_on=case when inv.invoice_kind='chamber_annual' then (select end_on from public.sales_chamber_contracts where agreement_id=inv.agreement_id) else (inv.billing_month+interval '1 month')::date end where id=(select opportunity_id from public.sales_quotes where id=qid);end if;
 end if;
 elsif p_kind='refunded' then
 update public.sales_invoices set refunded_cents=refunded_cents+p_cents where id=inv.id;
 insert into public.sales_receipts(invoice_id,payment_event_id,kind,amount_cents,method,occurred_at) values(inv.id,event_id,'refund',p_cents,case when p_provider='manual_refund_check' then 'check' when p_provider='manual_refund_transfer' then 'bank_transfer' else coalesce((select method from public.sales_receipts where invoice_id=inv.id and kind='payment' limit 1),'card') end,p_occurred);
 end if;
 perform sales_private.finance_notice(inv.agreement_id,'chamber-payment:'||event_id,'Chamber payment facts updated. Coverage follows the signed billing frequency and cleared invoice requirements; goodwill is separate.');return event_id;
 end if;
 if inv.invoice_kind in ('asset_work','custom_work') then
 if p_kind in ('captured','check_cleared') then
 update public.sales_invoices set collected_cents=collected_cents+p_cents,payment_review_required=(inv.collected_cents<>0 or p_cents<>(inv.total_cents-sales_private.invoice_credit_total(inv.id))),inventory_status=case when inv.collected_cents=0 and p_cents=(inv.total_cents-sales_private.invoice_credit_total(inv.id)) then 'booked' else 'payment_conflict' end where id=inv.id;
 insert into public.sales_receipts(invoice_id,payment_event_id,kind,amount_cents,method,occurred_at) values(inv.id,event_id,'payment',p_cents,case when p_kind='check_cleared' then 'check' else 'card' end,p_occurred);
 elsif p_kind='refunded' then
 update public.sales_invoices set refunded_cents=refunded_cents+p_cents where id=inv.id;
 insert into public.sales_receipts(invoice_id,payment_event_id,kind,amount_cents,method,occurred_at) values(inv.id,event_id,'refund',p_cents,case when p_provider='manual_refund_check' then 'check' when p_provider='manual_refund_transfer' then 'bank_transfer' else coalesce((select method from public.sales_receipts where invoice_id=inv.id and kind='payment' limit 1),'card') end,p_occurred);
 end if;
 if inv.invoice_kind='custom_work' and p_kind in ('captured','check_cleared') and inv.collected_cents=0 and p_cents=inv.total_cents-sales_private.invoice_credit_total(inv.id) then update public.sales_allocations set earned_at=now() where invoice_id=inv.id and kind='sale' and earned_at is null;end if;
 perform sales_private.finance_notice(inv.agreement_id,'asset-payment:'||event_id,case when inv.invoice_kind='custom_work' then 'Custom-service payment facts updated. Receipt available; no advertising inventory or publication was activated.' else 'Asset-work payment facts were updated. Advertising terms, inventory and original commission were not changed.' end);return event_id;end if;
 if p_kind in ('captured','check_cleared') and (inv.collected_cents<>0 or p_cents<>(inv.total_cents-sales_private.invoice_credit_total(inv.id))) then
 -- Unexpected real money is still a fact, but cannot activate inventory or
 -- create another allocation. Preserve it for explicit manager reconciliation.
 perform sales_private.expire_finance_hold(inv.agreement_id);
 update public.sales_invoices set collected_cents=collected_cents+p_cents,payment_review_required=true where id=inv.id;
 insert into public.sales_receipts(invoice_id,payment_event_id,kind,amount_cents,method,occurred_at) values(inv.id,event_id,'payment',p_cents,case when p_kind='check_cleared' then 'check' else 'card' end,p_occurred);
 perform sales_private.finance_notice(inv.agreement_id,'payment-review:'||event_id,'Unexpected or additional payment recorded. Manager reconciliation required; no additional allocation or inventory activation occurred.');return event_id;end if;
 if p_kind in ('captured','check_cleared') then
 perform sales_private.expire_finance_hold(inv.agreement_id);
 can_book=exists(select 1 from public.sales_inventory_units where agreement_id=inv.agreement_id and not sales_private.service_stopped(agreement_id,line_id,run_on)) and not exists(select 1 from public.sales_inventory_units where agreement_id=inv.agreement_id and not sales_private.service_stopped(agreement_id,line_id,run_on) and (state<>'held' or hold_until<=now() or payment_due_at<=now())) and p_occurred<=inv.due_at;
 update public.sales_inventory_units set state='booked' where agreement_id=inv.agreement_id and can_book and state='held' and not sales_private.service_stopped(agreement_id,line_id,run_on);
 update public.sales_invoices set collected_cents=p_cents,inventory_status=case when can_book then 'booked' else 'payment_conflict' end where id=inv.id;
 insert into public.sales_receipts(invoice_id,payment_event_id,kind,amount_cents,method,occurred_at) values(inv.id,event_id,'payment',p_cents,case when p_kind='check_cleared' then 'check' else 'card' end,p_occurred);
 update public.sales_allocations set earned_at=now() where agreement_id=inv.agreement_id and kind='sale' and earned_at is null;
 select quote_id into qid from public.sales_inventory_agreements where agreement_id=inv.agreement_id;
 update public.sales_opportunities set stage='won',version=version+1,updated_at=now(),next_action=case when can_book then 'Complete production requirements' else 'Resolve paid booking conflict' end where id=(select opportunity_id from public.sales_quotes where id=qid);
 perform sales_private.finance_notice(inv.agreement_id,'paid:'||inv.agreement_id,case when can_book then 'Payment confirmed. Receipt available; production requirements still apply.' else 'Payment received after inventory eligibility changed. Booking conflict requires resolution; dates were not reactivated.' end);
 elsif p_kind='refunded' then
 update public.sales_invoices set refunded_cents=refunded_cents+p_cents where id=inv.id;
 insert into public.sales_receipts(invoice_id,payment_event_id,kind,amount_cents,method,occurred_at) values(inv.id,event_id,'refund',p_cents,case when p_provider='manual_refund_check' then 'check' when p_provider='manual_refund_transfer' then 'bank_transfer' else coalesce((select method from public.sales_receipts where invoice_id=inv.id and kind='payment' limit 1),'card') end,p_occurred);
 -- Refund facts do not authorize inventory changes or automatic commission clawbacks.
 perform sales_private.finance_notice(inv.agreement_id,'refund:'||event_id,'Refund recorded. Receipt history updated.');
 end if;return event_id;end;
$$;

create function public.sales_credit_custom_work(p_invoice uuid,p_id uuid,p_services bigint,p_tax bigint,p_reason text) returns void language plpgsql security definer set search_path='' as $$declare i public.sales_invoices;g public.sales_agreements;l jsonb;r public.sales_operation_requests;begin
perform pg_advisory_xact_lock(730031);select * into i from public.sales_invoices where id=p_invoice for update;
if i.id is null or i.invoice_kind<>'custom_work' or not sales_private.can_manage_agreement(i.agreement_id) or length(btrim(coalesce(p_reason,''))) not between 1 and 3000 or p_services is null or p_tax is null or p_services<0 or p_tax<0 or p_services+p_tax<=0 then raise exception 'Scoped manager, valid custom invoice, credit amounts and reason required';end if;
select * into r from public.sales_operation_requests where id=p_id;
if found then if r.agreement_id=i.agreement_id and r.replacement_input=jsonb_build_object('invoice_id',i.id,'services_cents',p_services,'tax_cents',p_tax) and r.reason=btrim(p_reason) then return;end if;raise exception 'Credit request identity changed';end if;
select * into g from public.sales_agreements where id=i.agreement_id;l=g.snapshot->'lines'->0;
insert into public.sales_operation_requests(id,agreement_id,line_id,organization_id,district_key,kind,cause,reason,requested_by,policy,state,approved_by,decision_reason,decided_at,before_line,replacement_input) values(p_id,g.id,(l->>'line_id')::uuid,g.organization_id,l->>'district_key','refund','krtr',btrim(p_reason),auth.uid(),g.snapshot->'policy_terms','applied',auth.uid(),btrim(p_reason),now(),l,jsonb_build_object('invoice_id',i.id,'services_cents',p_services,'tax_cents',p_tax));
perform sales_private.credit_operation(p_id,i.id,p_services,0,p_tax,p_reason);
insert into public.sales_operation_events(operation_id,actor_id,event,details) values(p_id,auth.uid(),'custom_credit_approved',jsonb_build_object('invoice_id',i.id,'services_cents',p_services,'tax_cents',p_tax));
end$$;
revoke all on function public.sales_credit_custom_work(uuid,uuid,bigint,bigint,text) from public,anon;
grant execute on function public.sales_credit_custom_work(uuid,uuid,bigint,bigint,text) to authenticated;
alter function public.sales_reconcile_payment(uuid,uuid,text) rename to sales_reconcile_payment_before_custom;
revoke all on function public.sales_reconcile_payment_before_custom(uuid,uuid,text) from public,anon,authenticated;
create function public.sales_reconcile_payment(p_id uuid,p_invoice uuid,p_reason text) returns jsonb language plpgsql security definer set search_path='' as $$declare result jsonb;begin
result=public.sales_reconcile_payment_before_custom(p_id,p_invoice,p_reason);
if result->>'state'='reconciled' and exists(select 1 from public.sales_invoices where id=p_invoice and invoice_kind='custom_work') then update public.sales_allocations set earned_at=now() where invoice_id=p_invoice and kind='sale' and earned_at is null;end if;return result;end$$;
revoke all on function public.sales_reconcile_payment(uuid,uuid,text) from public,anon;
grant execute on function public.sales_reconcile_payment(uuid,uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
