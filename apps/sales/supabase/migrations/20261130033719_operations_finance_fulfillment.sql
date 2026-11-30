-- Credit-aware finance and dated operational fulfillment; signed baselines stay immutable.
begin;

alter table public.sales_receipts drop constraint sales_receipts_method_check;
alter table public.sales_receipts add constraint sales_receipts_method_check check(method in ('card','check','bank_transfer'));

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
 if inv.invoice_kind='asset_work' then
 if p_kind in ('captured','check_cleared') then
 update public.sales_invoices set collected_cents=collected_cents+p_cents,payment_review_required=(inv.collected_cents<>0 or p_cents<>(inv.total_cents-sales_private.invoice_credit_total(inv.id))),inventory_status=case when inv.collected_cents=0 and p_cents=(inv.total_cents-sales_private.invoice_credit_total(inv.id)) then 'booked' else 'payment_conflict' end where id=inv.id;
 insert into public.sales_receipts(invoice_id,payment_event_id,kind,amount_cents,method,occurred_at) values(inv.id,event_id,'payment',p_cents,case when p_kind='check_cleared' then 'check' else 'card' end,p_occurred);
 elsif p_kind='refunded' then
 update public.sales_invoices set refunded_cents=refunded_cents+p_cents where id=inv.id;
 insert into public.sales_receipts(invoice_id,payment_event_id,kind,amount_cents,method,occurred_at) values(inv.id,event_id,'refund',p_cents,case when p_provider='manual_refund_check' then 'check' when p_provider='manual_refund_transfer' then 'bank_transfer' else coalesce((select method from public.sales_receipts where invoice_id=inv.id and kind='payment' limit 1),'card') end,p_occurred);
 end if;
 perform sales_private.finance_notice(inv.agreement_id,'asset-payment:'||event_id,'Asset-work payment facts were updated. Advertising terms, inventory and original commission were not changed.');return event_id;end if;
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

create or replace function sales_private.expire_finance_hold(target uuid) returns boolean language plpgsql security definer set search_path='' as $$
 declare invoice public.sales_invoices;
 begin
 perform pg_advisory_xact_lock(730031);
 select * into invoice from public.sales_invoices where agreement_id=target and invoice_kind='agreement' for update;
 if not found or invoice.inventory_status<>'held' then return false;end if;
 if exists(select 1 from public.sales_inventory_units where agreement_id=target and not sales_private.service_stopped(agreement_id,line_id,run_on) and (state='released' or (state='held' and (hold_until<=now() or payment_due_at<=now())))) then
 update public.sales_inventory_units set state='released' where agreement_id=target and state='held';
 update public.sales_invoices set inventory_status='released' where id=invoice.id;
 perform sales_private.finance_notice(target,'expired:'||target,'Unpaid hold expired. Inventory released; contact your salesperson for available new dates.');return true;end if;
 return false;end;
$$;

create or replace function public.sales_payment_eligibility_base(p_invoice uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
 declare inv public.sales_invoices;
 begin select * into inv from public.sales_invoices where id=p_invoice;
 if not found or not sales_private.can_read_agreement(inv.agreement_id) then raise exception 'Invoice unavailable';end if;
 if inv.invoice_kind in ('chamber_month','chamber_annual') then return jsonb_build_object('invoice_id',inv.id,'currency',inv.currency,'amount_cents',greatest(0,inv.total_cents-sales_private.invoice_credit_total(inv.id)),'eligible',sales_private.invoice_due(inv.id)>0 and inv.collected_cents=0 and inv.refunded_cents=0 and not inv.payment_review_required and (select end_on from public.sales_chamber_contracts where agreement_id=inv.agreement_id)>=(sales_private.web_now() at time zone 'America/Chicago')::date and not exists(select 1 from public.sales_checks where invoice_id=inv.id and state in ('received','deposited')));end if;
 if inv.invoice_kind='asset_work' then return jsonb_build_object('invoice_id',inv.id,'currency',inv.currency,'amount_cents',greatest(0,inv.total_cents-sales_private.invoice_credit_total(inv.id)),'eligible',sales_private.invoice_due(inv.id)>0 and inv.collected_cents=0 and inv.due_at>now() and not exists(select 1 from public.sales_checks where invoice_id=inv.id and state in ('received','deposited')));end if;
 return jsonb_build_object('invoice_id',inv.id,'currency',inv.currency,'amount_cents',greatest(0,inv.total_cents-sales_private.invoice_credit_total(inv.id)),'eligible',sales_private.invoice_due(inv.id)>0 and inv.collected_cents=0 and inv.inventory_status='held' and inv.due_at>now() and exists(select 1 from public.sales_inventory_units where agreement_id=inv.agreement_id and not sales_private.service_stopped(agreement_id,line_id,run_on)) and not exists(select 1 from public.sales_inventory_units where agreement_id=inv.agreement_id and not sales_private.service_stopped(agreement_id,line_id,run_on) and (state<>'held' or hold_until<=now() or payment_due_at<=now())) and not exists(select 1 from public.sales_checks where invoice_id=inv.id and state in ('received','deposited')));
 end;
$$;

create or replace function public.sales_receive_check(p_invoice uuid,p_key uuid,p_reference text,p_on date) returns uuid language plpgsql security definer set search_path='' as $$
 declare inv public.sales_invoices; existing public.sales_checks;
 begin
 perform pg_advisory_xact_lock(730031);select * into inv from public.sales_invoices where id=p_invoice for update;
 if not found or not sales_private.can_work_agreement(inv.agreement_id) then raise exception 'Check receipt denied';end if;
 select * into existing from public.sales_checks where id=p_key;
 if found then if existing.invoice_id<>p_invoice or existing.reference<>btrim(p_reference) or existing.received_on<>p_on then raise exception 'Check request changed';end if;return existing.id;end if;
 if inv.collected_cents>0 or p_on is null or p_on>(now() at time zone 'America/Chicago')::date or p_on<(inv.created_at at time zone 'America/Chicago')::date then raise exception 'Valid receipt date on an unpaid invoice required';end if;
 perform sales_private.expire_finance_hold(inv.agreement_id);
 insert into public.sales_checks(id,invoice_id,amount_cents,reference,state,received_on,received_by) values(p_key,p_invoice,(inv.total_cents-sales_private.invoice_credit_total(inv.id)),btrim(p_reference),'received',p_on,auth.uid());
 -- Receipt must be recorded while the hold is actually live. Backdating does not restore it.
 update public.sales_inventory_units set hold_until=least(inv.due_at,payment_due_at) where inv.invoice_kind='agreement' and agreement_id=inv.agreement_id and state='held' and hold_until>now() and inv.due_at>now();
 perform sales_private.finance_notice(inv.agreement_id,'check-received:'||p_key,'Check received, not cleared. Deposit and verification are still required.');return p_key;end;
$$;

create or replace function public.sales_record_owner_movement(p_allocation uuid,p_key uuid,p_kind text,p_cents bigint,p_on date,p_reference text) returns uuid language plpgsql security definer set search_path='' as $$
 declare a public.sales_allocations; used bigint; existing public.sales_owner_movements;
 begin
 if not sales_private.is_owner() then raise exception 'Owner draw is owner only';end if;
 perform pg_advisory_xact_lock(730032);select * into a from public.sales_allocations where id=p_allocation for update;
 if not found or a.beneficiary_kind<>'owner' or a.beneficiary_id<>auth.uid() or a.earned_at is null then raise exception 'Collected owner allocation required';end if;
 select * into existing from public.sales_owner_movements where id=p_key;
 if found then if existing.allocation_id<>p_allocation or existing.kind<>p_kind or existing.amount_cents<>p_cents or existing.on_date<>p_on or existing.reference<>btrim(p_reference) then raise exception 'Owner movement request changed';end if;return existing.id;end if;
 if p_kind is null or p_kind not in ('withdrawn','reinvested') or p_cents is null or p_cents<=0 or p_on is null or p_on<(a.earned_at at time zone 'America/Chicago')::date or p_on>(now() at time zone 'America/Chicago')::date then raise exception 'Valid owner movement kind, amount and date required';end if;
 select coalesce(sum(amount_cents),0) into used from public.sales_owner_movements where allocation_id=a.id;
 if p_cents>sales_private.allocation_effective_amount(a.id)-used then raise exception 'Owner allocation already used or amount exceeds available balance';end if;
 insert into public.sales_owner_movements(id,allocation_id,kind,amount_cents,on_date,reference,actor_id) values(p_key,a.id,p_kind,p_cents,p_on,btrim(p_reference),auth.uid());return p_key;end;
$$;

alter function sales_private.creative_readiness_base(uuid,uuid,date) rename to creative_readiness_before_ops;

create or replace function sales_private.creative_readiness_before_ops(p_agreement uuid,p_line uuid,p_on date) returns jsonb language plpgsql stable security definer set search_path='' as $$
 declare g public.sales_agreements; line jsonb; inv public.sales_invoices; slot_key text; b public.sales_creative_bindings; a public.sales_assets; v public.sales_asset_versions; intake jsonb; last_review public.sales_asset_reviews; blocks jsonb='[]'; materials jsonb='[]'; effective_blocks jsonb='[]'; code text; override_id uuid; due timestamptz; approved_at timestamptz;
 begin select * into g from public.sales_agreements where id=p_agreement;line=sales_private.agreement_line(p_agreement,p_line);if line->'operations_deadlines' ? p_on::text then line=line||jsonb_build_object('deadlines',jsonb_build_array(line->'operations_deadlines'->p_on::text));end if;
 if line is null or not exists(select 1 from jsonb_array_elements_text(line->'run_dates') d where d.value=p_on::text) then raise exception 'Unknown purchased placement';end if;
 select * into inv from public.sales_invoices where agreement_id=p_agreement and invoice_kind='agreement';
 if inv.collected_cents<>inv.total_cents or inv.refunded_cents>0 or inv.payment_review_required then blocks=blocks||'"payment"'::jsonb;end if;
 if not exists(select 1 from public.sales_inventory_units where agreement_id=p_agreement and line_id=p_line and run_on=p_on and state='booked') then blocks=blocks||'"inventory"'::jsonb;end if;
 if exists(select 1 from public.sales_invoices where agreement_id=p_agreement and invoice_kind='asset_work' and (collected_cents<>total_cents or refunded_cents>0 or payment_review_required)) then blocks=blocks||'"payment"'::jsonb;end if;
 due=sales_private.approval_deadline(p_agreement,p_line,p_on);
 foreach slot_key in array sales_private.creative_slots(line->>'product_code') loop
 b=null;a=null;v=null;intake=null;last_review=null;approved_at=null;
 select * into b from public.sales_creative_bindings where agreement_id=p_agreement and line_id=p_line and sales_creative_bindings.slot=slot_key and (run_on is null or run_on=p_on) order by run_on nulls last limit 1;
 if not found then blocks=blocks||'"asset_missing"'::jsonb;continue;end if;
 select * into a from public.sales_assets where id=b.asset_id;select * into v from public.sales_asset_versions where asset_id=b.asset_id and version=b.asset_version;
 select content into intake from public.sales_asset_intakes where asset_id=a.id and version=a.intake_version;
 if a.current_version<>b.asset_version or a.intake_version<>v.intake_version then blocks=blocks||'"asset_current"'::jsonb;end if;
 if coalesce(intake->>'logo_media_id','')='' or coalesce(btrim(intake->>'goal'),'')='' or coalesce(btrim(intake->>'approver'),'')='' or (line->>'product_code'='P05' and coalesce(btrim(intake->>'offer'),'')='') then blocks=blocks||'"inputs"'::jsonb;end if;
 -- The signed date is a date, not an invented hour. Later revisions retain
 -- the first complete submission's timeliness, but current fields must remain complete.
 if not exists(select 1 from public.sales_asset_intakes i where i.asset_id=a.id
 and coalesce(i.content->>'logo_media_id','')<>'' and coalesce(btrim(i.content->>'goal'),'')<>'' and coalesce(btrim(i.content->>'approver'),'')<>''
 and (line->>'product_code'<>'P05' or coalesce(btrim(i.content->>'offer'),'')<>'')
 and (i.created_at at time zone 'America/Chicago')::date <= (line->'deadlines'->0->>'production_inputs_due_on')::date) then blocks=blocks||'"inputs"'::jsonb;end if;
 select * into last_review from public.sales_asset_reviews where asset_id=a.id and version=a.current_version order by review_order desc limit 1;
 if last_review.decision is distinct from 'approved' then blocks=blocks||'"asset_approval"'::jsonb;
 else
 select max(created_at) into approved_at from public.sales_asset_reviews r where r.asset_id=a.id and r.version=a.current_version and r.decision='approved' and (r.agreement_id=p_agreement or (r.standing and p_on between r.valid_from and r.valid_until))
 and not exists(select 1 from public.sales_asset_reviews rev where rev.asset_id=r.asset_id and rev.version=r.version and rev.decision='revoked' and rev.review_order>=r.review_order);
 if approved_at is null then blocks=blocks||'"asset_approval"'::jsonb;end if;end if;
 if approved_at is not null and approved_at>due then blocks=blocks||'"approval_deadline"'::jsonb;end if;
 if (slot_key in ('web_banner','coverage_logo') and coalesce(btrim(v.content->>'destination_url'),'')='') or
 (slot_key in ('special_display','show_display','studio_display') and (coalesce(btrim(v.content->>'spoken_copy'),'')='' or (slot_key<>'special_display' and coalesce(btrim(v.content->>'post_copy'),'')=''))) or
 (slot_key='social_image' and coalesce(btrim(v.content->>'post_copy'),'')='') or (slot_key='coverage_logo' and coalesce(btrim(v.content->>'recognition'),'')='') then blocks=blocks||'"copy_missing"'::jsonb;end if;
 materials=materials||jsonb_build_array(jsonb_build_object('binding_id',b.id,'slot',slot_key,'asset_id',a.id,'version',b.asset_version,'media_id',v.media_id,'content',v.content));
 end loop;
 if line->>'product_code' in ('P04','P05','P07','P08','P09','P10','P11','P13') then blocks=blocks||'"nrcs_handoff"'::jsonb;end if;
 for code in select distinct value from jsonb_array_elements_text(blocks) loop
 select r.id into override_id from public.sales_readiness_exceptions r where r.agreement_id=p_agreement and r.line_id=p_line and (r.run_on is null or r.run_on=p_on) and r.block_code=code and r.expires_at>now() and not exists(select 1 from public.sales_exception_revocations x where x.exception_id=r.id) order by r.created_at desc limit 1;
 effective_blocks=effective_blocks||jsonb_build_array(jsonb_build_object('code',code,'exception_id',override_id,'fix',case when code='payment' then '/agreements/'||p_agreement when code='inventory' then '/inventory' else '/campaigns/'||p_agreement end));end loop;
 return jsonb_build_object('agreement_id',p_agreement,'line_id',p_line,'run_on',p_on,'approval_due_at',due,'blocks',effective_blocks,'materials',materials,'ready',not exists(select 1 from jsonb_array_elements(effective_blocks) x where x->'exception_id'='null'::jsonb),'has_exception',exists(select 1 from jsonb_array_elements(effective_blocks) x where x->'exception_id'<>'null'::jsonb));end;
$$;

alter function sales_private.approval_deadline(uuid,uuid,date) rename to approval_deadline_before_ops;

create or replace function sales_private.approval_deadline_before_ops(agreement uuid,line_id uuid,on_date date) returns timestamptz language plpgsql stable security definer set search_path='' as $$
 declare line jsonb; result timestamptz;
 begin line=sales_private.agreement_line(agreement,line_id);
 select (d->>'approval_due_at')::timestamptz into result from jsonb_array_elements(line->'deadlines') d where line->>'product_code'<>'P05' or d->>'run_on'=on_date::text order by (d->>'approval_due_at')::timestamptz limit 1;
 select coalesce(min(proposed_due_at),result) into result from public.sales_deadline_amendments where agreement_id=agreement and sales_deadline_amendments.line_id=approval_deadline_before_ops.line_id and run_on=on_date and state='accepted';return result;end;
$$;

alter function sales_private.web_material(uuid,uuid,date,text) rename to web_material_before_ops;

create or replace function public.sales_prepare_broadcast(p_program uuid,p_on date) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.sales_shows;g public.sales_agreements;l jsonb;r jsonb;m jsonb;payload jsonb;materials jsonb;eligible boolean;seen uuid[]='{}';pid uuid;org uuid;pos integer;
begin
perform pg_advisory_xact_lock(hashtextextended('broadcast:'||p_program||':'||p_on,0));
select sh.* into s from public.sales_shows sh join public.sales_nrcs_programs m on m.show_id=sh.id where m.program_id=p_program and sh.active;
if not found then return jsonb_build_object('schema_version',1,'program_id',p_program,'run_on',p_on,'mapped',false,'placements','[]'::jsonb);end if;
for g in select a.* from public.sales_agreements a where not a.is_test and exists(select 1 from public.sales_inventory_units u where u.agreement_id=a.id and u.run_on=p_on and u.product_code in ('P04','P05','P07','P08','P09','P10','P11','P13')) loop
for l in select value from (select sales_private.agreement_line(g.id,(raw->>'line_id')::uuid) as value from jsonb_array_elements(g.snapshot->'lines') raw) effective where value->>'district_key'=s.district_key and value->>'product_code' in ('P04','P05','P07','P08','P09','P10','P11','P13') and (value->'run_dates') ? p_on::text loop
if sales_private.service_stopped(g.id,(l->>'line_id')::uuid,p_on) then continue;end if;
if l->>'product_code' in ('P04','P05') and (l->>'show_id')::uuid is distinct from s.id then continue;end if;
if l->>'product_code'='P13' and ((l->>'studio_id')::uuid is distinct from s.studio_id or s.studio_id is null) then continue;end if;
if l->>'product_code' in ('P07','P08','P09','P10','P11') and s.show_key<>'morning-kickstart' then continue;end if;
r=sales_private.creative_readiness_base(g.id,(l->>'line_id')::uuid,p_on);
eligible=not exists(select 1 from jsonb_array_elements(r->'blocks') b where b->>'code'<>'nrcs_handoff' and b->'exception_id'='null'::jsonb);
materials='[]';
for m in select value from jsonb_array_elements(r->'materials') where value->>'slot' not in ('social_image','web_banner') loop
materials=materials||jsonb_build_array(m||(select jsonb_build_object('sha256',am.sha256,'public_id',am.public_id,'format',am.format,'width',am.width,'height',am.height) from public.sales_asset_media am where am.id=(m->>'media_id')::uuid));end loop;
-- An exception cannot manufacture absent materials or copy.
eligible=eligible and jsonb_array_length(materials)>0 and not exists(select 1 from jsonb_array_elements(materials) mat where mat->>'media_id' is null);
payload=jsonb_build_object('advertiser',(select company_name from public.sales_organizations where id=g.organization_id),'product_code',l->>'product_code','materials',materials,'eligible',eligible,'blocks',r->'blocks','has_exception',r->'has_exception');
insert into public.sales_broadcast_placements(agreement_id,line_id,show_id,program_id,organization_id,district_key,run_on,product_code,payload)
values(g.id,(l->>'line_id')::uuid,s.id,p_program,g.organization_id,s.district_key,p_on,l->>'product_code',payload)
on conflict(agreement_id,line_id,show_id,run_on) do update set payload=excluded.payload,revision=sales_broadcast_placements.revision+case when sales_broadcast_placements.payload is distinct from excluded.payload then 1 else 0 end,status=case when sales_broadcast_placements.payload is distinct from excluded.payload then 'pending' else sales_broadcast_placements.status end,updated_at=now()
returning id into pid;seen=array_append(seen,pid);
end loop;end loop;
update public.sales_broadcast_placements set status='withdrawn',revision=revision+1,payload=jsonb_set(sales_broadcast_placements.payload,'{eligible}','false'),updated_at=now() where program_id=p_program and run_on=p_on and not(id=any(seen)) and status<>'withdrawn';
insert into sales_private.special_rotation(show_id,organization_id) select distinct show_id,organization_id from public.sales_broadcast_placements where program_id=p_program and run_on=p_on and product_code='P05' and sales_broadcast_placements.payload->>'eligible'='true' order by organization_id on conflict do nothing;
select coalesce(max(position),0) into pos from sales_private.special_episode_order where show_id=s.id and run_on=p_on;
for org in select distinct_placements.organization_id from (select distinct p.organization_id from public.sales_broadcast_placements p where p.program_id=p_program and p.run_on=p_on and p.product_code='P05' and p.payload->>'eligible'='true') distinct_placements join sales_private.special_rotation r on r.show_id=s.id and r.organization_id=distinct_placements.organization_id where not exists(select 1 from sales_private.special_episode_order e where e.show_id=s.id and e.run_on=p_on and e.organization_id=r.organization_id) order by r.last_first_at nulls first,r.saved_order loop
pos=pos+1;insert into sales_private.special_episode_order values(s.id,p_on,org,pos);end loop;
return jsonb_build_object('schema_version',1,'mapped',true,'program_id',p_program,'district_key',s.district_key,'run_on',p_on,'placements',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'agreement_id',p.agreement_id,'line_id',p.line_id,'revision',p.revision,'status',p.status,'position',e.position,'payload',p.payload) order by e.position nulls last,p.id) from public.sales_broadcast_placements p left join sales_private.special_episode_order e on e.show_id=p.show_id and e.run_on=p.run_on and e.organization_id=p.organization_id where p.program_id=p_program and p.run_on=p_on),'[]'::jsonb));
end$$;

create or replace function sales_private.chamber_snapshot_before_ops() returns jsonb language plpgsql security definer set search_path='' as $$
declare today date=(sales_private.web_now() at time zone 'America/Chicago')::date;month date=date_trunc('month',sales_private.web_now() at time zone 'America/Chicago')::date;version bigint;result jsonb;begin
 version=nextval('sales_private.chamber_sync_version');
 with targets as (
 select c.chamber_id,unnest(a.district_keys) district from public.sales_chamber_contracts c join public.sales_agreements a on a.id=c.agreement_id where not c.is_test
 union select chamber_id,district_key from public.sales_chamber_goodwill
 union select l.chamber_id,d.district_key from public.sales_chamber_links l join public.sales_organization_districts d on d.organization_id=l.organization_id where not l.is_test), eligible as (
 select t.*,greatest(
 (select max((c.end_on+1)::timestamp at time zone 'America/Chicago') from public.sales_chamber_contracts c join public.sales_agreements a on a.id=c.agreement_id
 join public.sales_invoices i on i.agreement_id=c.agreement_id and i.invoice_kind='chamber_annual'
 where c.chamber_id=t.chamber_id and t.district=any(a.district_keys) and not c.is_test and today between c.start_on and c.end_on
 and i.collected_cents-i.refunded_cents>=i.total_cents-sales_private.invoice_credit_total(i.id) and not i.payment_review_required),
 (select max((i.billing_month+interval '1 month') at time zone 'America/Chicago') from public.sales_chamber_contracts c join public.sales_agreements a on a.id=c.agreement_id
 join public.sales_invoices i on i.agreement_id=c.agreement_id and i.invoice_kind='chamber_month' and i.billing_month=month
 where c.chamber_id=t.chamber_id and t.district=any(a.district_keys) and not c.is_test and today between c.start_on and c.end_on
 and i.collected_cents-i.refunded_cents>=i.total_cents-sales_private.invoice_credit_total(i.id) and not i.payment_review_required
 and exists(select 1 from public.sales_invoices initial where initial.agreement_id=c.agreement_id and initial.billing_month=c.start_on and initial.collected_cents-initial.refunded_cents>=initial.total_cents-sales_private.invoice_credit_total(initial.id) and not initial.payment_review_required)),
 (select max(expires_at) from public.sales_chamber_goodwill w where w.chamber_id=t.chamber_id and w.district_key=t.district and w.starts_on<=today and w.expires_at>sales_private.web_now())
 ) until_at from targets t)
 select coalesce(jsonb_agg(jsonb_build_object('chamber_id',e.chamber_id,'district_key',e.district,'enabled',coalesce(coalesce(e.until_at,w.expires_at)>sales_private.web_now(),false),'valid_from',case when e.until_at is null and w.starts_on is not null then w.starts_on else today end,'valid_until',coalesce(e.until_at,w.expires_at),'version',version)),'[]') into result
 from eligible e left join lateral(select starts_on,expires_at from public.sales_chamber_goodwill w where w.chamber_id=e.chamber_id and w.district_key=e.district and w.starts_on>today and w.expires_at>sales_private.web_now() order by starts_on,expires_at limit 1) w on e.until_at is null;
 return result;
end$$;

revoke all on function sales_private.creative_readiness_before_ops(uuid,uuid,date),sales_private.approval_deadline_before_ops(uuid,uuid,date),sales_private.web_material_before_ops(uuid,uuid,date,text),sales_private.chamber_snapshot_before_ops() from public,anon,authenticated;

create function sales_private.approval_deadline(agreement uuid,line_id uuid,on_date date) returns timestamptz language plpgsql stable security definer set search_path='' as $$
declare l jsonb=sales_private.agreement_line(agreement,line_id);d jsonb;result timestamptz;anchor date;
begin
d=l->'operations_deadlines'->on_date::text;
if d is not null then
result=(d->>'approval_due_at')::timestamptz;anchor=coalesce((d->>'run_on')::date,on_date);
select coalesce(min(proposed_due_at),result) into result from public.sales_deadline_amendments x where x.agreement_id=agreement and x.line_id=approval_deadline.line_id and x.run_on=anchor and x.state='accepted';return result;
end if;
return sales_private.approval_deadline_before_ops(agreement,line_id,case when l->>'product_code'='P05' then on_date else (l->>'start_date')::date end);
end$$;
create function sales_private.creative_readiness_base(p_agreement uuid,p_line uuid,p_on date) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r jsonb;blocks jsonb;
begin
r=sales_private.creative_readiness_before_ops(p_agreement,p_line,p_on);blocks=r->'blocks';
if not exists(select 1 from public.sales_invoices i where i.agreement_id=p_agreement and (i.payment_review_required or i.collected_cents-i.refunded_cents<i.total_cents-sales_private.invoice_credit_total(i.id))) and exists(select 1 from public.sales_invoices i where i.agreement_id=p_agreement and i.invoice_kind='agreement') then
select coalesce(jsonb_agg(b),'[]'::jsonb) into blocks from jsonb_array_elements(blocks) b where b->>'code'<>'payment';end if;
if sales_private.service_stopped(p_agreement,p_line,p_on) then blocks=blocks||jsonb_build_array(jsonb_build_object('code','cancelled','exception_id',null,'fix','/operations'));end if;
return r||jsonb_build_object('blocks',blocks,'ready',not exists(select 1 from jsonb_array_elements(blocks) b where b->'exception_id'='null'::jsonb));end$$;
create function sales_private.web_material(p_agreement uuid,p_line uuid,p_on date,p_slot text) returns jsonb language plpgsql stable security definer set search_path='' as $$begin
if sales_private.service_stopped(p_agreement,p_line,p_on) or not ((sales_private.agreement_line(p_agreement,p_line)->'run_dates')?p_on::text) then return null;end if;
return sales_private.web_material_before_ops(p_agreement,p_line,p_on,p_slot);end$$;
create or replace function public.sales_campaign_readiness(p_agreement uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare g public.sales_agreements;l jsonb;effective jsonb;d text;result jsonb='[]';begin
select * into g from public.sales_agreements where id=p_agreement;
if g.id is null or not sales_private.can_read_agreement(g.id) then raise exception 'Campaign access denied';end if;
for l in select value from jsonb_array_elements(g.snapshot->'lines') loop
effective=sales_private.agreement_line(g.id,(l->>'line_id')::uuid);
for d in select jsonb_array_elements_text(effective->'run_dates') loop result=result||jsonb_build_array(sales_private.creative_readiness(g.id,(l->>'line_id')::uuid,d::date));end loop;end loop;return result;end$$;
create function public.sales_effective_campaign(p_agreement uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare g public.sales_agreements;lines jsonb;begin
select * into g from public.sales_agreements where id=p_agreement;if g.id is null or not sales_private.can_read_agreement(g.id) then raise exception 'Campaign access denied';end if;
select jsonb_agg(sales_private.agreement_line(g.id,(l->>'line_id')::uuid)) into lines from jsonb_array_elements(g.snapshot->'lines') l;return g.snapshot||jsonb_build_object('lines',lines);end$$;
revoke all on function sales_private.approval_deadline(uuid,uuid,date),sales_private.creative_readiness_base(uuid,uuid,date),sales_private.web_material(uuid,uuid,date,text),public.sales_effective_campaign(uuid) from public,anon,authenticated;
grant execute on function public.sales_effective_campaign(uuid) to authenticated;

create or replace function public.sales_chamber_sync_snapshot() returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb='[]';item jsonb;today date=(sales_private.web_now() at time zone 'America/Chicago')::date;
begin
for item in select value from jsonb_array_elements(sales_private.chamber_snapshot_before_ops()) loop
if exists(select 1 from public.sales_service_stops s join public.sales_agreements a on a.id=s.agreement_id cross join lateral jsonb_array_elements(a.snapshot->'lines') l where not a.is_test and s.run_on=today and l->>'line_id'=s.line_id::text and l->>'product_code'='CH1' and l->>'chamber_id'=item->>'chamber_id' and l->>'district_key'=item->>'district_key') then
item=item||jsonb_build_object('enabled',false,'valid_from',today,'valid_until',sales_private.web_now());end if;
result=result||jsonb_build_array(item);end loop;return result;end$$;
create trigger sales_stops_refresh_web after insert on public.sales_service_stops for each row execute function sales_private.queue_web_refresh();
create trigger sales_credit_refresh_web after insert on public.sales_invoice_credits for each row execute function sales_private.queue_web_refresh();
create trigger sales_amendment_refresh_web after update on public.sales_operation_requests for each row when(new.state='applied') execute function sales_private.queue_web_refresh();

create function public.sales_invoice_balances(p_agreement uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$begin
if not sales_private.can_read_agreement(p_agreement) then raise exception 'Invoice access denied';end if;
return coalesce((select jsonb_agg(jsonb_build_object('invoice_id',i.id,'credit_cents',sales_private.invoice_credit_total(i.id),'amount_due_cents',sales_private.invoice_due(i.id),'refund_due_cents',coalesce((select sum(r.amount_cents) from public.sales_refund_remedies r where r.invoice_id=i.id and r.state='approved'),0)) order by i.created_at,i.id) from public.sales_invoices i where i.agreement_id=p_agreement),'[]'::jsonb);end$$;
revoke all on function public.sales_invoice_balances(uuid) from public,anon;
grant execute on function public.sales_invoice_balances(uuid) to authenticated;

create table public.sales_refund_disbursements (
 id uuid primary key,organization_id uuid not null references public.sales_organizations(id),is_test boolean not null,
 remedy_ids uuid[] not null,total_cents bigint not null check(total_cents>0),method text not null check(method in ('check','bank_transfer')),
 executed_on date not null,reference text not null check(length(btrim(reference)) between 1 and 250),
 recorded_by uuid not null references public.sales_profiles(id),recorded_at timestamptz not null default now(),unique(is_test,method,reference)
);
alter table public.sales_refund_disbursements enable row level security;
revoke all on public.sales_refund_disbursements from public,anon,authenticated;
grant select on public.sales_refund_disbursements to authenticated;
grant all on public.sales_refund_disbursements to service_role;
create policy refund_disbursement_read on public.sales_refund_disbursements for select to authenticated using(sales_private.can_edit_customer(organization_id) or exists(select 1 from public.sales_refund_remedies rr join public.sales_operation_requests o on o.id=rr.operation_id where rr.id=any(remedy_ids) and sales_private.can_manage_district(o.district_key)));
create trigger refund_disbursement_immutable before update or delete on public.sales_refund_disbursements for each row execute function sales_private.immutable_record();
create trigger refund_disbursement_audit after insert on public.sales_refund_disbursements for each row execute function sales_private.capture_audit();
create function public.sales_record_manual_refund(p_id uuid,p_remedies uuid[],p_method text,p_on date,p_reference text,p_confirm boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare r public.sales_refund_remedies;o public.sales_operation_requests;i public.sales_invoices;org uuid;mode boolean;ids uuid[];total bigint=0;inv_ids uuid[]='{}';iid uuid;amount bigint;event uuid;existing public.sales_refund_disbursements;
begin
perform pg_advisory_xact_lock(730031);
if p_confirm is distinct from true or p_method not in ('check','bank_transfer') or p_on is null or p_on>(now() at time zone 'America/Chicago')::date or p_reference is null or length(btrim(p_reference)) not between 1 and 250 then raise exception 'Actual executed refund method, date, reference and confirmation required';end if;
select array_agg(distinct v order by v) into ids from unnest(p_remedies) v;if ids is null or cardinality(ids)<>cardinality(p_remedies) then raise exception 'Select distinct approved refund remedies';end if;
for r in select * from public.sales_refund_remedies where id=any(ids) order by id for update loop
select * into o from public.sales_operation_requests where id=r.operation_id;
if not sales_private.can_manage_district(o.district_key) then raise exception 'Scoped manager refund authority required';end if;
if org is not null and (org<>o.organization_id or mode<>o.is_test) then raise exception 'Refund batch must stay within one customer and test/live mode';end if;org=o.organization_id;mode=o.is_test;
total=total+r.amount_cents;inv_ids=array_append(inv_ids,r.invoice_id);
end loop;
if (select count(*) from public.sales_refund_remedies where id=any(ids))<>cardinality(ids) then raise exception 'Unknown refund remedy';end if;
select * into existing from public.sales_refund_disbursements where id=p_id;
if found then if existing.organization_id<>org or existing.remedy_ids is distinct from ids or existing.method<>p_method or existing.executed_on<>p_on or existing.reference<>btrim(p_reference) then raise exception 'Refund recording identity changed';end if;return p_id;end if;
if exists(select 1 from public.sales_refund_remedies where id=any(ids) and state<>'approved') then raise exception 'Refund already recorded';end if;
if exists(select 1 from public.sales_invoices where id=any(inv_ids) and (created_at at time zone 'America/Chicago')::date>p_on) then raise exception 'Refund date precedes invoice creation';end if;
insert into public.sales_refund_disbursements values(p_id,org,mode,ids,total,p_method,p_on,btrim(p_reference),auth.uid(),now());
for iid in select distinct unnest(inv_ids) loop
select * into i from public.sales_invoices where id=iid for update;select sum(amount_cents) into amount from public.sales_refund_remedies where id=any(ids) and invoice_id=iid;
if amount>i.collected_cents-i.refunded_cents then raise exception 'Actual refund exceeds collected funds';end if;
event=public.sales_record_provider_event_mode(iid,case when p_method='check' then 'manual_refund_check' else 'manual_refund_transfer' end,'refund:'||p_id||':'||iid,p_id||':'||iid,'refunded',amount,i.currency,now(),mode);
update public.sales_refund_remedies set state='issued',payment_event_id=event,executed_by=auth.uid(),executed_on=p_on,execution_reference=btrim(p_reference) where id=any(ids) and invoice_id=iid;
end loop;return p_id;
end$$;
revoke all on function public.sales_record_manual_refund(uuid,uuid[],text,date,text,boolean) from public,anon;
grant execute on function public.sales_record_manual_refund(uuid,uuid[],text,date,text,boolean) to authenticated;

commit;
