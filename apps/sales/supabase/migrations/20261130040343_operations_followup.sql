begin;
create or replace function sales_private.can_read_agreement_file(object_name text) returns boolean language sql stable security definer set search_path='' as $$
select sales_private.active_user() and (
exists(select 1 from public.sales_inventory_agreements e where e.paper_signature_ref=object_name and sales_private.can_read_agreement(e.agreement_id))
or exists(select 1 from public.sales_operation_requests r where r.paper_reference=object_name and r.state='applied' and sales_private.can_read_agreement(r.agreement_id))
or (split_part(object_name,'/',2)=auth.uid()::text and exists(select 1 from public.sales_organizations o where o.id::text=split_part(object_name,'/',1) and sales_private.can_read_staff_customer(o.id))));$$;
create function public.sales_request_renewal(p_id uuid,p_agreement uuid,p_line uuid,p_note text default '') returns uuid language plpgsql security definer set search_path='' as $$
declare g public.sales_agreements;l jsonb;previous public.sales_renewal_requests;begin
select * into g from public.sales_agreements where id=p_agreement;l=sales_private.agreement_line(p_agreement,p_line);
if g.id is null or l is null or not(sales_private.operations_staff(g.id) or sales_private.operations_customer(g.id)) then raise exception 'Renewal request denied';end if;
if length(coalesce(p_note,''))>3000 then raise exception 'Renewal note is too long';end if;
select * into previous from public.sales_renewal_requests where id=p_id or (agreement_id=g.id and line_id=p_line);
if found then if previous.agreement_id<>g.id or previous.line_id<>p_line then raise exception 'Renewal identity changed';end if;return previous.id;end if;
insert into public.sales_renewal_requests(id,agreement_id,line_id,requested_by,note) values(p_id,g.id,p_line,auth.uid(),coalesce(p_note,''));
perform sales_private.notify_managers(l->>'district_key','renewal-request:'||p_id,g.organization_id,'A customer requested a renewal. Prepare a new proposal using current rates and the current salesperson.','/operations?agreement='||g.id);return p_id;end$$;
create function public.sales_set_renewal_proposal(p_id uuid,p_quote uuid,p_decline boolean default false) returns void language plpgsql security definer set search_path='' as $$
declare r public.sales_renewal_requests;g public.sales_agreements;q public.sales_quotes;begin
select * into r from public.sales_renewal_requests where id=p_id for update;select * into g from public.sales_agreements where id=r.agreement_id;
if r.id is null or not sales_private.operations_staff(g.id) then raise exception 'Renewal proposal access denied';end if;
if r.state<>'requested' then if r.quote_id is not distinct from p_quote and r.state=(case when p_decline then 'declined' else 'proposal_created' end) then return;end if;raise exception 'Renewal already resolved';end if;
if not p_decline then
select * into q from public.sales_quotes where id=p_quote;
if q.id is null or q.organization_id<>g.organization_id or q.is_test<>g.is_test or q.id=g.quote_id or q.created_at<r.requested_at then raise exception 'Choose a new proposal for this customer, created after the renewal request';end if;
end if;
update public.sales_renewal_requests set state=case when p_decline then 'declined' else 'proposal_created' end,quote_id=case when p_decline then null else p_quote end where id=r.id;
end$$;
revoke all on function public.sales_request_renewal(uuid,uuid,uuid,text),public.sales_set_renewal_proposal(uuid,uuid,boolean) from public,anon;
grant execute on function public.sales_request_renewal(uuid,uuid,uuid,text),public.sales_set_renewal_proposal(uuid,uuid,boolean) to authenticated;

create function public.sales_record_resale_recovery(p_id uuid,p_cancel uuid,p_replacement uuid,p_line uuid,p_on date,p_cents bigint,p_reason text) returns uuid language plpgsql security definer set search_path='' as $$
declare original public.sales_operation_requests;replacement public.sales_agreements;old_unit public.sales_inventory_units;new_unit public.sales_inventory_units;stop public.sales_service_stops;inv public.sales_invoices;new_inv public.sales_invoices;l jsonb;new_line jsonb;original_cap bigint;replacement_cap bigint;prior bigint;ad bigint;tax bigint;old_credit bigint;result uuid;existing public.sales_operation_requests;begin
perform pg_advisory_xact_lock(730031);
select * into original from public.sales_operation_requests where id=p_cancel;
if original.id is null or original.kind<>'cancel' or original.state<>'applied' or not sales_private.can_manage_district(original.district_key) or p_cents is null or p_cents<=0 or p_reason is null or length(btrim(p_reason)) not between 1 and 3000 then raise exception 'Approved cancellation, scoped manager and documented recovery required';end if;
select * into existing from public.sales_operation_requests where id=p_id;
if found then if existing.kind<>'resale_refund' or existing.replacement_input is distinct from jsonb_build_object('cancellation',p_cancel,'replacement_agreement',p_replacement,'replacement_line',p_line,'run_on',p_on,'cents',p_cents) or existing.reason<>btrim(p_reason) then raise exception 'Recovery identity changed';end if;return p_id;end if;
l=original.before_line;new_line=sales_private.agreement_line(p_replacement,p_line);
select * into replacement from public.sales_agreements where id=p_replacement;
select * into stop from public.sales_service_stops where agreement_id=original.agreement_id and line_id=original.line_id and run_on=p_on and operation_id=original.id;
select * into old_unit from public.sales_inventory_units where agreement_id=original.agreement_id and line_id=original.line_id and run_on=p_on and state='released';
select * into new_unit from public.sales_inventory_units where agreement_id=p_replacement and line_id=p_line and run_on=p_on and state='booked';
if stop.operation_id is null or old_unit.id is null or new_unit.id is null or replacement.is_test<>original.is_test or old_unit.resource_key<>new_unit.resource_key or old_unit.slot<>new_unit.slot or old_unit.district_key<>new_unit.district_key or new_unit.created_at<=stop.created_at or replacement.id=original.agreement_id or sales_private.service_stopped(p_replacement,p_line,p_on) then raise exception 'Recovery requires later resale of the same released inventory date and slot in the same workspace';end if;
select * into inv from public.sales_invoices where agreement_id=original.agreement_id and invoice_kind='agreement' for update;
select * into new_inv from public.sales_invoices where agreement_id=p_replacement and invoice_kind='agreement' for update;
if inv.collected_cents<=0 or inv.payment_review_required or new_inv.id is null or new_inv.payment_review_required or new_inv.collected_cents-new_inv.refunded_cents<new_inv.total_cents-sales_private.invoice_credit_total(new_inv.id) then raise exception 'Verified original payment and cleared replacement payment required';end if;
select coalesce(sum(amount_cents),0) into prior from public.sales_resale_recoveries where original_agreement=original.agreement_id and original_line=original.line_id and run_on=p_on;
original_cap=greatest(0,sales_private.line_date_value(l,p_on)-prior-case when original.cause='krtr' or original.policy_exception then sales_private.line_date_value(l,p_on) else least(coalesce((sales_private.operation_policy(original.agreement_id,original.line_id,array[p_on],original.requested_at)->>'standard_refund_ad_cents')::bigint,0),coalesce((select sum(c.advertising_cents) from public.sales_invoice_credits c where c.operation_id=original.id and c.line_id=original.line_id),0)) end);
select coalesce(sum(amount_cents),0) into prior from public.sales_resale_recoveries where replacement_agreement=p_replacement and replacement_line=p_line and run_on=p_on;
replacement_cap=greatest(0,sales_private.line_date_value(new_line,p_on)-prior);
if p_cents>least(original_cap,replacement_cap,inv.collected_cents-inv.refunded_cents) then raise exception 'Recovery exceeds remaining paid inventory value';end if;
insert into public.sales_operation_requests(id,agreement_id,line_id,organization_id,district_key,kind,cause,affected_dates,replacement_input,reason,requested_by,policy,state,approved_by,decision_reason,decided_at,before_line)
values(p_id,original.agreement_id,original.line_id,original.organization_id,original.district_key,'resale_refund','advertiser',array[p_on],jsonb_build_object('cancellation',p_cancel,'replacement_agreement',p_replacement,'replacement_line',p_line,'run_on',p_on,'cents',p_cents),btrim(p_reason),auth.uid(),jsonb_build_object('original_cancellation',p_cancel,'verified_resale',true),'applied',auth.uid(),btrim(p_reason),sales_private.ops_now(),l);
select coalesce(sum(c.advertising_cents),0) into old_credit from public.sales_invoice_credits c where c.invoice_id=inv.id;
ad=least(p_cents,inv.advertising_cents-old_credit);
tax=case when (l->'tax'->>'advertising_taxable')::boolean then round(ad::numeric*coalesce((l->'tax'->>'rate_bps')::integer,0)/10000)::bigint else 0 end;
tax=least(tax,inv.tax_cents-coalesce((select sum(c.tax_cents) from public.sales_invoice_credits c where c.invoice_id=inv.id),0));
perform sales_private.credit_operation(p_id,inv.id,ad,0,tax,btrim(p_reason));
insert into public.sales_resale_recoveries(operation_id,original_agreement,replacement_agreement,original_line,replacement_line,run_on,amount_cents) values(p_id,original.agreement_id,p_replacement,original.line_id,p_line,p_on,ad);
insert into public.sales_operation_events(operation_id,actor_id,event,details) values(p_id,auth.uid(),'resale_recovery',jsonb_build_object('cancellation',p_cancel,'replacement_agreement',p_replacement,'run_on',p_on,'advertising_cents',ad,'tax_cents',tax));return p_id;
end$$;
revoke all on function public.sales_record_resale_recovery(uuid,uuid,uuid,uuid,date,bigint,text) from public,anon;
grant execute on function public.sales_record_resale_recovery(uuid,uuid,uuid,uuid,date,bigint,text) to authenticated;
alter table public.sales_broadcast_deliveries drop constraint sales_broadcast_deliveries_status_check;
alter table public.sales_broadcast_deliveries add constraint sales_broadcast_deliveries_status_check check(status in ('delivered','exception','withdrawn'));
create or replace function public.sales_record_broadcast_publication(p_event uuid,p_episode uuid,p_url text,p_placements jsonb) returns void language plpgsql security definer set search_path='' as $$
declare e jsonb;p public.sales_broadcast_placements;prior public.sales_broadcast_deliveries;state text;begin
perform pg_advisory_xact_lock(hashtextextended('broadcast-publication:'||p_episode,0));
if p_url !~ '^https://(www\.)?krtrlocal\.tv/' or jsonb_typeof(p_placements)<>'array' then raise exception 'Published KRTR episode evidence required';end if;
for e in select value from jsonb_array_elements(p_placements) loop
select * into p from public.sales_broadcast_placements where id=(e->>'id')::uuid;
if not found then raise exception 'Unknown placement';end if;
select * into prior from public.sales_broadcast_deliveries where placement_id=p.id;
if found then if prior.event_id<>p_event or prior.episode_id<>p_episode or (prior.evidence is distinct from e and not (not (prior.evidence?'published_at') and prior.evidence=e-'published_at')) then raise exception 'Publication evidence is immutable';end if;continue;end if;
state=case when exists(select 1 from public.sales_service_stops st where st.agreement_id=p.agreement_id and st.line_id=p.line_id and st.run_on=p.run_on and st.created_at<=nullif(e->>'published_at','')::timestamptz) then 'withdrawn' when not (e?'published_at') and sales_private.service_stopped(p.agreement_id,p.line_id,p.run_on) then 'exception' when e->>'complete'='true' and exists(select 1 from sales_private.broadcast_versions v where v.placement_id=p.id and v.revision=(e->>'revision')::integer and v.payload->>'eligible'='true') then 'delivered' else 'exception' end;
insert into public.sales_broadcast_deliveries values(p.id,p_event,p_episode,p_url,state,e,now());
if state='exception' then
insert into public.sales_notifications(recipient_id,event_key,organization_id,district_key,message,action_path) select a.seller_id,'broadcast-exception:'||p.id,p.organization_id,p.district_key,'Published episode has an undelivered paid placement. Review delivery evidence and remedy.','/campaigns/'||p.agreement_id from public.sales_agreements a where a.id=p.agreement_id on conflict do nothing;
perform sales_private.notify_managers(p.district_key,'broadcast-exception:'||p.id,p.organization_id,'Published episode has an undelivered paid placement. Review delivery evidence and remedy.','/campaigns/'||p.agreement_id);
end if;
end loop;
-- Only the actual first delivered Special advances rotation; no status/edit retry can advance it twice.
update sales_private.special_rotation r set last_first_at=now() where (r.show_id,r.organization_id) in (
select bp.show_id,bp.organization_id from public.sales_broadcast_placements bp join public.sales_broadcast_deliveries d on d.placement_id=bp.id join sales_private.special_episode_order o on o.show_id=bp.show_id and o.run_on=bp.run_on and o.organization_id=bp.organization_id
where d.event_id=p_event and d.status='delivered' and bp.product_code='P05' and o.position=(select min(o2.position) from sales_private.special_episode_order o2 join public.sales_broadcast_placements p2 on p2.show_id=o2.show_id and p2.run_on=o2.run_on and p2.organization_id=o2.organization_id join public.sales_broadcast_deliveries d2 on d2.placement_id=p2.id and d2.status='delivered' and d2.event_id=p_event where o2.show_id=o.show_id and o2.run_on=o.run_on)
) and not exists(select 1 from sales_private.broadcast_rotation_events x where x.event_id=p_event);
insert into sales_private.broadcast_rotation_events values(p_event) on conflict do nothing;
end$$;

create function public.sales_reconcile_payment(p_id uuid,p_invoice uuid,p_reason text) returns jsonb language plpgsql security definer set search_path='' as $$
declare inv public.sales_invoices;g public.sales_agreements;l jsonb;existing public.sales_operation_requests;excess bigint;reserved bigint;can_book boolean;begin
perform pg_advisory_xact_lock(730031);select * into inv from public.sales_invoices where id=p_invoice for update;select * into g from public.sales_agreements where id=inv.agreement_id;
if inv.id is null or not sales_private.can_manage_agreement(g.id) or p_reason is null or length(btrim(p_reason)) not between 1 and 3000 then raise exception 'Manager authority over the agreement and reconciliation reason required';end if;
l=g.snapshot->'lines'->0;
select * into existing from public.sales_operation_requests where id=p_id;
if found and (existing.kind<>'reconciliation' or existing.agreement_id<>g.id or existing.replacement_input->>'invoice_id'<>inv.id::text or existing.reason<>btrim(p_reason)) then raise exception 'Reconciliation identity changed';end if;
if inv.collected_cents-inv.refunded_cents<inv.total_cents-sales_private.invoice_credit_total(inv.id) then raise exception 'Verified funds do not yet cover the adjusted invoice. Payment review remains open';end if;
if not found then insert into public.sales_operation_requests(id,agreement_id,line_id,organization_id,district_key,kind,cause,replacement_input,reason,requested_by,policy,state,approved_by,decision_reason,decided_at,before_line) values(p_id,g.id,(l->>'line_id')::uuid,g.organization_id,l->>'district_key','reconciliation','advertiser',jsonb_build_object('invoice_id',inv.id),btrim(p_reason),auth.uid(),'{}','applied',auth.uid(),btrim(p_reason),sales_private.ops_now(),l);end if;
excess=inv.collected_cents-inv.refunded_cents-(inv.total_cents-sales_private.invoice_credit_total(inv.id));
select coalesce(sum(amount_cents),0) into reserved from public.sales_refund_remedies where invoice_id=inv.id and state='approved';
if excess>0 then
if excess>reserved then insert into public.sales_refund_remedies(operation_id,invoice_id,amount_cents) values(p_id,inv.id,excess-reserved);end if;
return jsonb_build_object('state','refund_required','refund_due_cents',excess);
end if;
if inv.invoice_kind='agreement' then
perform sales_private.expire_finance_hold(g.id);
can_book=exists(select 1 from public.sales_inventory_units u where u.agreement_id=g.id and not sales_private.service_stopped(g.id,u.line_id,u.run_on)) and not exists(select 1 from public.sales_inventory_units u where u.agreement_id=g.id and not sales_private.service_stopped(g.id,u.line_id,u.run_on) and not(u.state='booked' or (u.state='held' and u.hold_until>now() and u.payment_due_at>now())));
update public.sales_inventory_units u set state='booked' where u.agreement_id=g.id and can_book and u.state='held' and not sales_private.service_stopped(g.id,u.line_id,u.run_on);
update public.sales_allocations set earned_at=now() where agreement_id=g.id and kind='sale' and earned_at is null;
else
can_book=true;
if inv.invoice_kind in ('chamber_month','chamber_annual') then insert into public.sales_allocations(agreement_id,beneficiary_id,beneficiary_kind,kind,basis_cents,rate_bps,amount_cents,earned_at,invoice_id) select g.id,g.seller_id,g.seller_kind,'sale',greatest(0,inv.advertising_cents-sales_private.invoice_ad_credit(inv.id)),3000,round(greatest(0,inv.advertising_cents-sales_private.invoice_ad_credit(inv.id))*0.30)::bigint,now(),inv.id where not g.is_test and not exists(select 1 from public.sales_allocations where invoice_id=inv.id and kind='sale');end if;
end if;
update public.sales_invoices set payment_review_required=false,inventory_status=case when can_book then 'booked' when not exists(select 1 from public.sales_inventory_units u where u.agreement_id=g.id and not sales_private.service_stopped(g.id,u.line_id,u.run_on)) then 'released' else 'payment_conflict' end where id=inv.id;
insert into public.sales_operation_events(operation_id,actor_id,event,details) values(p_id,auth.uid(),'payment_reconciled',jsonb_build_object('invoice_id',inv.id,'inventory_available',can_book));
return jsonb_build_object('state','reconciled','inventory_available',can_book);end$$;
revoke all on function public.sales_reconcile_payment(uuid,uuid,text) from public,anon;
grant execute on function public.sales_reconcile_payment(uuid,uuid,text) to authenticated;

create function public.sales_booked_advertising() returns bigint language plpgsql stable security definer set search_path='' as $$begin
if not sales_private.is_sales_staff() then raise exception 'Sales staff required';end if;
return (select coalesce(sum(sales_private.line_date_value(sales_private.agreement_line(u.agreement_id,u.line_id),u.run_on)),0)::bigint from public.sales_inventory_units u where not u.is_test and u.state='booked' and not sales_private.service_stopped(u.agreement_id,u.line_id,u.run_on) and sales_private.can_read_agreement(u.agreement_id) and sales_private.can_view_district(u.district_key));end$$;
revoke all on function public.sales_booked_advertising() from public,anon;
grant execute on function public.sales_booked_advertising() to authenticated;
create or replace function public.sales_approve_takeover(p_agreement uuid,p_seller uuid,p_basis bigint,p_reason text) returns uuid language plpgsql security definer set search_path='' as $$
declare g public.sales_agreements;inv public.sales_invoices;l jsonb;result uuid;cap bigint=0;portion bigint;today date=(sales_private.ops_now() at time zone 'America/Chicago')::date;begin
perform pg_advisory_xact_lock(730031);perform pg_advisory_xact_lock(730032);select * into g from public.sales_agreements where id=p_agreement;
if g.id is null or g.is_test or not sales_private.can_manage_agreement(g.id) then raise exception 'Takeover allocation requires a manager over the entire live agreement';end if;
if not sales_private.eligible_seller(p_seller) or p_seller=g.seller_id or not exists(select 1 from public.sales_organizations where id=g.organization_id and salesperson_id=p_seller) then raise exception 'Takeover beneficiary must be the current new seller';end if;
if g.snapshot->>'billing_mode' in ('chamber_monthly','chamber_annual') then
for inv in select * from public.sales_invoices where agreement_id=g.id and invoice_kind in ('chamber_month','chamber_annual') and not payment_review_required and collected_cents-refunded_cents>=total_cents-sales_private.invoice_credit_total(id) and advertising_cents>sales_private.invoice_ad_credit(id) loop
portion=0;
for l in select sales_private.agreement_line(g.id,(x->>'line_id')::uuid) from jsonb_array_elements(g.snapshot->'lines') x loop
select portion+floor(coalesce(sum((l->>'monthly_cents')::numeric/extract(day from (date_trunc('month',d)+interval '1 month-1 day'))),0))::bigint into portion from generate_series(greatest(today,(l->>'start_date')::date,inv.billing_month)::timestamp,least((l->>'end_date')::date,case when inv.invoice_kind='chamber_month' then (inv.billing_month+interval '1 month-1 day')::date else (l->>'end_date')::date end)::timestamp,interval '1 day') d where not sales_private.service_stopped(g.id,(l->>'line_id')::uuid,d::date);
end loop;
cap=cap+least(portion,greatest(0,inv.advertising_cents-sales_private.invoice_ad_credit(inv.id)));
end loop;
else
select * into inv from public.sales_invoices where agreement_id=g.id and invoice_kind='agreement';
if inv.payment_review_required or inv.collected_cents-inv.refunded_cents<inv.total_cents-sales_private.invoice_credit_total(inv.id) then raise exception 'Paid, reconciled campaign required';end if;
select coalesce(sum(sales_private.line_date_value(sales_private.agreement_line(g.id,u.line_id),u.run_on)),0)::bigint into cap from public.sales_inventory_units u where u.agreement_id=g.id and u.state='booked' and u.run_on>=today and not sales_private.service_stopped(g.id,u.line_id,u.run_on);
cap=least(cap,greatest(0,inv.advertising_cents-sales_private.invoice_ad_credit(inv.id)));
end if;
if p_basis is null or p_basis<=0 or p_basis>cap or p_reason is null or length(btrim(p_reason)) not between 1 and 2000 then raise exception 'Documented basis must stay within cleared, undelivered advertising value';end if;
insert into public.sales_allocations(agreement_id,beneficiary_id,beneficiary_kind,kind,basis_cents,rate_bps,amount_cents,approved_by,reason,earned_at) values(g.id,p_seller,case when exists(select 1 from public.sales_owner where user_id=p_seller) then 'owner' else 'employee' end,'takeover',p_basis,500,round(p_basis::numeric*0.05)::bigint,auth.uid(),btrim(p_reason),now()) returning id into result;return result;end$$;

create function public.sales_release_chamber_obligation(p_id uuid,p_cancel uuid,p_reason text,p_confirm boolean) returns void language plpgsql security definer set search_path='' as $$
declare original public.sales_operation_requests;existing public.sales_operation_requests;inv public.sales_invoices;l jsonb;ad bigint;tax bigint;ratio numeric;waiver bigint;begin
perform pg_advisory_xact_lock(730031);select * into original from public.sales_operation_requests where id=p_cancel;l=original.before_line;
if original.id is null or original.kind<>'cancel' or original.state<>'applied' or l->>'product_code'<>'CH1' or not sales_private.can_manage_district(original.district_key) or p_confirm is distinct from true or p_reason is null or length(btrim(p_reason)) not between 1 and 3000 then raise exception 'Scoped manager, stopped Chamber service and explicit release reason required';end if;
select * into existing from public.sales_operation_requests where id=p_id;if found then if existing.kind<>'obligation_release' or existing.replacement_input->>'cancellation'<>p_cancel::text or existing.reason<>btrim(p_reason) then raise exception 'Release identity changed';end if;return;end if;
insert into public.sales_operation_requests(id,agreement_id,line_id,organization_id,district_key,kind,cause,replacement_input,reason,requested_by,policy,state,approved_by,decision_reason,decided_at,before_line) values(p_id,original.agreement_id,original.line_id,original.organization_id,original.district_key,'obligation_release','advertiser',jsonb_build_object('cancellation',p_cancel),btrim(p_reason),auth.uid(),jsonb_build_object('chamber_obligation_released',true),'applied',auth.uid(),btrim(p_reason),sales_private.ops_now(),l);
for inv in select * from public.sales_invoices where agreement_id=original.agreement_id and invoice_kind in ('chamber_month','chamber_annual') order by id for update loop
if inv.payment_review_required then raise exception 'Reconcile unexpected payment before releasing obligations';end if;
if inv.invoice_kind='chamber_month' and inv.billing_month<date_trunc('month',sales_private.ops_now() at time zone 'America/Chicago')::date then continue;end if;
ad=case when inv.invoice_kind='chamber_month' then (l->>'monthly_cents')::bigint else (l->>'advertising_cents')::bigint end;tax=case when inv.invoice_kind='chamber_month' then (l->>'monthly_tax_cents')::bigint else (l->>'tax_cents')::bigint end;
ad=greatest(0,ad-coalesce((select sum(c.advertising_cents) from public.sales_invoice_credits c where c.invoice_id=inv.id and c.line_id=original.line_id),0));tax=greatest(0,tax-coalesce((select sum(c.tax_cents) from public.sales_invoice_credits c where c.invoice_id=inv.id and c.line_id=original.line_id),0));waiver=least(sales_private.invoice_due(inv.id),ad+tax);ratio=waiver::numeric/greatest(ad+tax,1);ad=floor(ad*ratio)::bigint;tax=waiver-ad;
if ad+tax>0 then perform sales_private.credit_operation(p_id,inv.id,ad,0,tax,btrim(p_reason));end if;
end loop;
insert into public.sales_operation_events(operation_id,actor_id,event,details) values(p_id,auth.uid(),'chamber_obligation_release',jsonb_build_object('cancellation',p_cancel,'no_automatic_refund',true));
end$$;
revoke all on function public.sales_release_chamber_obligation(uuid,uuid,text,boolean) from public,anon;
grant execute on function public.sales_release_chamber_obligation(uuid,uuid,text,boolean) to authenticated;

create function public.sales_decline_operation(p_id uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare r public.sales_operation_requests;begin
perform pg_advisory_xact_lock(730031);select * into r from public.sales_operation_requests where id=p_id for update;
if r.id is null or not(sales_private.operations_customer(r.agreement_id) or sales_private.operations_staff(r.agreement_id)) or p_reason is null or length(btrim(p_reason)) not between 1 and 3000 then raise exception 'Authorized customer or staff and withdrawal reason required';end if;
if r.state='closed' then return;end if;if r.state not in ('requested','awaiting_customer') then raise exception 'Applied or denied decisions cannot be withdrawn';end if;
update public.sales_operation_requests set state='closed' where id=r.id;insert into public.sales_operation_events(operation_id,actor_id,event,details) values(r.id,auth.uid(),'proposal_withdrawn',jsonb_build_object('reason',btrim(p_reason),'signed_terms_unchanged',true));end$$;
revoke all on function public.sales_decline_operation(uuid,text) from public,anon;
grant execute on function public.sales_decline_operation(uuid,text) to authenticated;
commit;
