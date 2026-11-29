-- Billing frequency is chosen in the proposal and frozen on signature.
begin;
set local lock_timeout='5s';
insert into public.sales_product_versions(product_code,version,base_cents,additional_day_cents,deliverables)
select p.code,p.current_version+1,v.base_cents,v.additional_day_cents,v.deliverables||jsonb_build_object('billing','Proposal selects twelve monthly invoices or one annual invoice; full calendar-year commitment in either case')
from public.sales_products p join public.sales_product_versions v on v.product_code=p.code and v.version=p.current_version where p.code='CH1';
update public.sales_products set current_version=current_version+1 where code='CH1';
alter table public.sales_invoices drop constraint sales_invoice_kind_check;
alter table public.sales_invoices drop constraint sales_work_invoice_kind;
alter table public.sales_invoices add constraint sales_invoice_kind_check check(invoice_kind in ('agreement','asset_work','chamber_month','chamber_annual'));
alter table public.sales_invoices add constraint sales_work_invoice_kind check(
 (invoice_kind='agreement' and asset_work_id is null and billing_month is null) or
 (invoice_kind='asset_work' and asset_work_id is not null and advertising_cents=0 and billing_month is null) or
 (invoice_kind in ('chamber_month','chamber_annual') and asset_work_id is null and billing_month is not null and extract(day from billing_month)=1 and asset_cents=0));
create unique index sales_chamber_annual_invoice_once on public.sales_invoices(agreement_id) where invoice_kind='chamber_annual';
create or replace function sales_private.quote_line(org uuid,input jsonb,all_inputs jsonb,policy jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
 declare product public.sales_products; rate public.sales_product_versions; tax public.sales_tax_versions; show public.sales_shows;
 code_key text=input->>'product_code'; district text=input->>'district_key'; first_day date; last_day date; days integer; run_dates date[];
 selected date[]; day date; resource text; line_id uuid=coalesce((input->>'line_id')::uuid,gen_random_uuid()); ad bigint=0; assets bigint=0;
 pct integer; five boolean=false; sponsor boolean; due date; deadlines jsonb='[]'; breakdown jsonb='[]'; asset jsonb; asset_id uuid; asset_list jsonb='[]'; warning jsonb='[]'; tax_amount bigint;
 begin
 select * into product from public.sales_products p where p.code=code_key and active;if not found then raise exception 'Product unavailable';end if;
 select * into rate from public.sales_product_versions where product_code=code_key and version=product.current_version;
 if not exists(select 1 from public.sales_organization_districts where organization_id=org and district_key=district) then raise exception 'Add this customer district before quoting';end if;
 if not exists(select 1 from public.sales_districts where district_key=district and active) then raise exception 'District unavailable';end if;
 if code_key='CH1' then
 if coalesce(input->>'billing_frequency','monthly') not in ('monthly','annual') then raise exception 'Choose monthly or annual Chamber billing';end if;
 first_day=(input->>'start_date')::date;last_day=(input->>'end_date')::date;
 if first_day is null or extract(day from first_day)<>1 or last_day is distinct from (first_day+interval '12 months')::date-1 then raise exception 'Chamber terms require twelve full calendar months starting on the first';end if;
 if not exists(select 1 from public.sales_chamber_links where chamber_id=(input->>'chamber_id')::uuid and organization_id=org) then raise exception 'A manager must link the CMS Chamber to this customer before quoting';end if;
 if exists(select 1 from jsonb_array_elements(all_inputs) x where x->>'product_code'<>'CH1' or x->>'chamber_id' is distinct from input->>'chamber_id' or x->>'start_date' is distinct from input->>'start_date' or x->>'end_date' is distinct from input->>'end_date' or coalesce(x->>'billing_frequency','monthly')<>coalesce(input->>'billing_frequency','monthly'))
 or (select count(distinct x->>'district_key') from jsonb_array_elements(all_inputs) x)<>jsonb_array_length(all_inputs) then raise exception 'Use a separate Chamber quote with one line per distinct district and the same Chamber and term';end if;
 if first_day<date_trunc('month',sales_private.web_now() at time zone 'America/Chicago')::date and not exists(select 1 from public.sales_chamber_goodwill w where w.chamber_id=(input->>'chamber_id')::uuid and w.district_key=district and w.starts_on=first_day) then raise exception 'Past Chamber start month requires recorded owner goodwill';end if;
 if last_day<(sales_private.web_now() at time zone 'America/Chicago')::date then raise exception 'Chamber term already ended';end if;
 if jsonb_array_length(coalesce(input->'assets','[]'))>0 then raise exception 'Chamber highlights do not require banner/graphic assets';end if;
 if sales_private.organization_is_test(org) then select * into tax from sales_private.test_tax_versions where district_key=district order by version desc limit 1;else select * into tax from public.sales_tax_versions where district_key=district order by version desc limit 1;end if;
 if not found then warning='["tax_not_configured"]';tax_amount=null;else tax_amount=round(case when tax.advertising_taxable then rate.base_cents*tax.rate_bps/10000.0 else 0 end)::bigint;end if;
 return jsonb_build_object('line_id',line_id,'product_code',code_key,'product_name',product.name,'product_version',product.current_version,'deliverables',rate.deliverables||jsonb_build_object('billing',case when coalesce(input->>'billing_frequency','monthly')='annual' then 'One annual invoice; full cleared annual payment required for the term' else 'Twelve monthly invoices; initial and current month must clear' end),'district_key',district,'chamber_id',input->>'chamber_id','billing_frequency',coalesce(input->>'billing_frequency','monthly'),'start_date',first_day,'end_date',last_day,'valid_from_at',first_day::timestamp at time zone 'America/Chicago','valid_until_at',(last_day+1)::timestamp at time zone 'America/Chicago','run_dates','[]'::jsonb,'resource_key','chamber:'||(input->>'chamber_id')||':'||district,'capacity',1,'monthly_cents',rate.base_cents,'monthly_tax_cents',tax_amount,'advertising_cents',rate.base_cents*12,'standard_advertising_cents',rate.base_cents*12,'asset_cents',0,'assets','[]'::jsonb,'tax_cents',case when coalesce(input->>'billing_frequency','monthly')='annual' then case when tax.id is null then null else round(case when tax.advertising_taxable then rate.base_cents*12*tax.rate_bps/10000.0 else 0 end)::bigint end else tax_amount*12 end,'tax',case when tax.id is null then null else to_jsonb(tax)-'configured_by' end,'deadlines','[]'::jsonb,'warnings',warning,'specials_prices','[]'::jsonb);
 end if;
 if code_key in ('P04','P05') then
 select * into show from public.sales_shows where district_key=district and show_key='morning-kickstart' and active and ((input->>'show_id') is null or id=(input->>'show_id')::uuid) order by id limit 1;
 if not found then raise exception 'Select the district Morning Kickstart show';end if;
 end if;
 if code_key='P05' then
 if jsonb_typeof(input->'special_dates')<>'array' or jsonb_array_length(input->'special_dates')=0 then raise exception 'Select exact Specials dates';end if;
 select array_agg(d order by d) into selected from(select distinct value::date d from jsonb_array_elements_text(input->'special_dates')) s;
 if cardinality(selected)<>jsonb_array_length(input->'special_dates') then raise exception 'Duplicate Specials dates';end if;
 foreach day in array selected loop if not extract(dow from day)::int=any(show.publication_weekdays) then raise exception 'Specials must use show publication days';end if;end loop;
 first_day=selected[1];last_day=selected[cardinality(selected)];run_dates=selected;
 five=cardinality(selected)=5 and (select count(*) from generate_series(first_day::timestamp,last_day::timestamp,interval '1 day') d where extract(dow from d)::int=any(show.publication_weekdays))=5;
 resource=district||':specials:'||show.id::text;
 foreach day in array selected loop
 sponsor=exists(select 1 from public.sales_inventory_units u where u.organization_id=org and u.product_code='P04' and u.resource_key=district||':show:'||show.id::text and u.run_on=day and u.state='booked')
 or exists(select 1 from jsonb_array_elements(all_inputs) s where s->>'product_code'='P04' and s->>'district_key'=district and coalesce(s->>'show_id',show.id::text)=show.id::text and day between (s->>'start_date')::date and (s->>'end_date')::date);
 pct=greatest(case when five then (policy->>'consecutive_specials_discount_pct')::int else 0 end,case when sponsor then (policy->>'show_sponsor_specials_discount_pct')::int else 0 end);
 ad=ad+round(rate.base_cents*(100-pct)/100.0)::bigint;
 breakdown=breakdown||jsonb_build_array(jsonb_build_object('date',day,'discount_pct',pct,'sponsor_required',sponsor,'cents',round(rate.base_cents*(100-pct)/100.0)::bigint));
 due=case when extract(dow from day)=1 then day-3 else day-1 end;
 if not sales_private.is_business_day(due) then warning=warning||jsonb_build_array('specials_holiday_deadline_review');end if;
 deadlines=deadlines||jsonb_build_array(jsonb_build_object('run_on',day,'approval_due_at',sales_private.central_deadline(due),'payment_due_at',sales_private.central_deadline(due),'production_inputs_due_on',sales_private.business_shift(first_day,-5)));
 end loop;
 else
 first_day=(input->>'start_date')::date;last_day=(input->>'end_date')::date;
 if first_day is null or last_day is null or last_day<first_day then raise exception 'Valid start/end dates required';end if;days=last_day-first_day+1;
 if code_key='P01' then if days<7 then raise exception 'Homepage banner requires seven calendar days minimum';end if;ad=rate.base_cents+(days-7)*rate.additional_day_cents;resource=district||':homepage-exclusive';
 elsif code_key in ('P02','P03','P06','P07','P08','P09','P10','P11') then
 if days<14 or days%14<>0 then raise exception 'This product requires whole two-week blocks';end if;
 if code_key='P06' and extract(dow from first_day)<>0 then raise exception 'Calendar blocks begin Sunday and end the second Saturday';end if;
 ad=rate.base_cents*(days/14);resource=district||':'||code_key;
 elsif code_key='P04' then
 if days not in (14,28) or extract(dow from first_day)<>1 then raise exception 'Kickstart sponsorship is two/four weeks beginning Monday';end if;
 ad=rate.base_cents*(days/14);resource=district||':show:'||show.id::text;
 elsif code_key='P13' then
 if extract(day from first_day)<>1 or last_day<>((first_day+interval '3 months')::date-1) then raise exception 'Studio term must cover three whole consecutive calendar months';end if;
 if not exists(select 1 from public.sales_studios s where s.id=(input->>'studio_id')::uuid and s.district_key=district) then raise exception 'Configure and select the actual studio first';end if;
 ad=rate.base_cents;resource='studio:'||(input->>'studio_id');
 if not exists(select 1 from public.sales_shows where studio_id=(input->>'studio_id')::uuid and active) then warning=warning||jsonb_build_array('studio_shows_not_linked');end if;
 else raise exception 'Unsupported product';end if;
 select array_agg(d::date order by d) into run_dates from generate_series(first_day::timestamp,last_day::timestamp,interval '1 day') d;
 due=sales_private.business_shift(first_day,-2);
 deadlines=jsonb_build_array(jsonb_build_object('run_on',first_day,'approval_due_at',sales_private.central_deadline(due),'payment_due_at',sales_private.central_deadline(due),'production_inputs_due_on',sales_private.business_shift(first_day,-5)));
 end if;
 if first_day<(now() at time zone 'America/Chicago')::date then warning=warning||jsonb_build_array('past_launch_date');end if;
 if (deadlines->0->>'production_inputs_due_on')::date<(now() at time zone 'America/Chicago')::date then warning=warning||jsonb_build_array('short_production_lead_time');end if;
 for asset in select value from jsonb_array_elements(coalesce(input->'assets','[]')) loop
 asset_id=coalesce((asset->>'id')::uuid,gen_random_uuid());
 if exists(select 1 from public.sales_quote_asset_intents where id=asset_id and organization_id<>org) then raise exception 'Asset belongs to another customer';end if;
 insert into public.sales_quote_asset_intents(id,organization_id,label,created_by) values(asset_id,org,btrim(asset->>'label'),auth.uid()) on conflict(id) do nothing;
 asset_list=asset_list||jsonb_build_array(jsonb_build_object('id',asset_id,'label',(select label from public.sales_quote_asset_intents where id=asset_id),'cents',(policy->>'asset_cents')::bigint));
 end loop;
 if (select count(distinct a->>'id') from jsonb_array_elements(asset_list) a)<>jsonb_array_length(asset_list) then raise exception 'Duplicate asset identity on one line';end if;
 assets=jsonb_array_length(asset_list)*(policy->>'asset_cents')::bigint;
 if sales_private.organization_is_test(org) then select * into tax from sales_private.test_tax_versions where district_key=district order by version desc limit 1; else select * into tax from public.sales_tax_versions where district_key=district order by version desc limit 1; end if;
 if not found then warning=warning||jsonb_build_array('tax_not_configured');tax_amount=null;
 else tax_amount=round(((case when tax.advertising_taxable then ad else 0 end)+(case when tax.asset_work_taxable then assets else 0 end))*tax.rate_bps/10000.0)::bigint;end if;
 return jsonb_build_object('line_id',line_id,'product_code',code_key,'product_name',product.name,'product_version',product.current_version,'deliverables',rate.deliverables,'district_key',district,
 'show_id',case when code_key in ('P04','P05') then show.id else null end,'studio_id',input->>'studio_id','start_date',first_day,'end_date',last_day,'valid_from_at',first_day::timestamp at time zone 'America/Chicago','valid_until_at',(last_day+1)::timestamp at time zone 'America/Chicago','run_dates',to_jsonb(run_dates),'resource_key',resource,'capacity',product.capacity,
 'advertising_cents',ad,'standard_advertising_cents',ad,'asset_cents',assets,'assets',asset_list,'tax_cents',tax_amount,'tax',case when tax.id is null then null else to_jsonb(tax)-'configured_by' end,'deadlines',deadlines,'specials_prices',breakdown,'warnings',warning);
 end;
$$;
create or replace function sales_private.apply_quote_overrides(lines jsonb,ids uuid[]) returns jsonb language plpgsql security definer set search_path='' as $$
 declare req public.sales_quote_overrides; result jsonb='[]'; line jsonb; terms jsonb; ad bigint; asset_total bigint; tax_amount bigint; deadline jsonb; due_list jsonb; rid uuid; warnings jsonb; factor integer; price_seen boolean; asset_seen text[]='{}'; asset jsonb; assets jsonb;
 begin
 for line in select value from jsonb_array_elements(lines) loop
 ad=(line->>'advertising_cents')::bigint;asset_total=0;assets='[]';price_seen=false;warnings=line->'warnings';
 for asset in select value from jsonb_array_elements(line->'assets') loop
 if not (asset->>'id')=any(asset_seen) then asset_total=asset_total+(asset->>'cents')::bigint;asset_seen=array_append(asset_seen,asset->>'id');assets=assets||jsonb_build_array(asset||jsonb_build_object('billed_here',true));
 else assets=assets||jsonb_build_array(asset||jsonb_build_object('billed_here',false));end if;
 end loop;
 due_list=line->'deadlines';
 foreach rid in array ids loop
 select * into req from public.sales_quote_overrides where id=rid;
 if req.line_id is not null and req.line_id::text<>line->>'line_id' then continue;end if;terms=req.terms;
 factor=case when terms ? 'industry_exclusivity' then case when terms->'industry_exclusivity'->>'scope'='network' then 3 else 2 end else 1 end;
 if terms ? 'price_cents' or terms ? 'prices' or factor>1 then
 if price_seen then raise exception 'Overlapping price overrides require one exact approval';end if;price_seen=true;
 ad=coalesce((terms->'prices'->>(line->>'line_id'))::bigint,(terms->>'price_cents')::bigint,coalesce((line->>'standard_advertising_cents')::bigint,ad)*factor);
 if ad<0 or (factor>1 and ad<coalesce((line->>'standard_advertising_cents')::bigint,(line->>'advertising_cents')::bigint)*factor) then raise exception 'Custom exclusivity price is below its starting floor';end if;
 end if;
 if coalesce((terms->>'allow_short_lead')::boolean,false) then select coalesce(jsonb_agg(w),'[]') into warnings from jsonb_array_elements(warnings) w where w#>>'{}'<>'short_production_lead_time';end if;
 if coalesce((terms->>'allow_holiday_deadline')::boolean,false) then select coalesce(jsonb_agg(w),'[]') into warnings from jsonb_array_elements(warnings) w where w#>>'{}'<>'specials_holiday_deadline_review';end if;
 if terms ? 'approval_due_at' or terms ? 'payment_due_at' or terms ? 'production_inputs_due_on' then
 select jsonb_agg(d || case when terms ? 'approval_due_at' then jsonb_build_object('approval_due_at',(terms->>'approval_due_at')::timestamptz) else '{}' end || case when terms ? 'payment_due_at' then jsonb_build_object('payment_due_at',(terms->>'payment_due_at')::timestamptz) else '{}' end || case when terms ? 'production_inputs_due_on' then jsonb_build_object('production_inputs_due_on',(terms->>'production_inputs_due_on')::date) else '{}' end) into due_list from jsonb_array_elements(due_list) d;
 end if;
 end loop;
 for deadline in select value from jsonb_array_elements(due_list) loop
 if (exists(select 1 from public.sales_quote_overrides r where r.id=any(ids) and r.terms ? 'payment_due_at' and (r.line_id is null or r.line_id::text=line->>'line_id')) and (deadline->>'payment_due_at')::timestamptz >= ((line->>'start_date')::date+case when line->>'product_code' in ('P04','P05') then time '05:00' else time '00:00' end) at time zone 'America/Chicago')
 or (deadline->>'approval_due_at')::timestamptz >= ((deadline->>'run_on')::date+case when line->>'product_code' in ('P04','P05') then time '05:00' else time '00:00' end) at time zone 'America/Chicago' then raise exception 'Payment and approval deadlines must precede launch';end if;
 if (deadline->>'production_inputs_due_on')::date>(line->>'start_date')::date then raise exception 'Production inputs must precede the first placement';end if;
 end loop;
 if line->>'product_code'='CH1' then
 if cardinality(ids)>0 then raise exception 'Chamber monthly prices and dates cannot use unrelated placement overrides';end if;tax_amount=case when line->>'billing_frequency'='annual' then (line->>'tax_cents')::bigint else (line->>'monthly_tax_cents')::bigint*12 end;
 elsif line->'tax'='null'::jsonb then tax_amount=null;
 else tax_amount=round(((case when (line->'tax'->>'advertising_taxable')::boolean then ad else 0 end)+(case when (line->'tax'->>'asset_work_taxable')::boolean then asset_total else 0 end))*(line->'tax'->>'rate_bps')::int/10000.0)::bigint;end if;
 result=result||jsonb_build_array(line||jsonb_build_object('advertising_cents',ad,'asset_cents',asset_total,'assets',assets,'tax_cents',tax_amount,'deadlines',due_list,'warnings',warnings));
 end loop;return result;
 end;
$$;
create or replace function sales_private.chamber_start_contract(target uuid) returns void language plpgsql security definer set search_path='' as $$
declare g public.sales_agreements;line jsonb;term_start date;month date;ad bigint;tax bigint;begin
 select * into g from public.sales_agreements where id=target;
 line=g.snapshot->'lines'->0;term_start=(line->>'start_date')::date;
 perform pg_advisory_xact_lock(hashtextextended('chamber-contract:'||(line->>'chamber_id'),0));
 if exists(select 1 from public.sales_chamber_contracts c join public.sales_agreements a on a.id=c.agreement_id
 where c.chamber_id=(line->>'chamber_id')::uuid and c.is_test=g.is_test and daterange(c.start_on,c.end_on+1,'[)')&&daterange(term_start,(line->>'end_date')::date+1,'[)')
 and a.district_keys&&g.district_keys) then raise exception 'This Chamber already has an overlapping signed district term';end if;
 insert into public.sales_chamber_contracts values(target,(line->>'chamber_id')::uuid,term_start,(line->>'end_date')::date,g.is_test);
 select sum((l->>'monthly_cents')::bigint),sum((l->>'monthly_tax_cents')::bigint) into ad,tax from jsonb_array_elements(g.snapshot->'lines') l;
 if g.snapshot->>'billing_mode'='chamber_annual' then
 insert into public.sales_invoices(agreement_id,invoice_kind,billing_month,advertising_cents,asset_cents,tax_cents,total_cents,due_at,inventory_status)
 values(target,'chamber_annual',term_start,(g.snapshot->>'advertising_cents')::bigint,0,(g.snapshot->>'tax_cents')::bigint,(g.snapshot->>'total_cents')::bigint,term_start::timestamp at time zone 'America/Chicago','released');
 else
 for month in select d::date from generate_series(term_start::timestamp,term_start+interval '11 months',interval '1 month') d loop
 insert into public.sales_invoices(agreement_id,invoice_kind,billing_month,advertising_cents,asset_cents,tax_cents,total_cents,due_at,inventory_status)
 values(target,'chamber_month',month,ad,0,tax,ad+tax,month::timestamp at time zone 'America/Chicago','released');
 end loop;end if;
 update public.sales_quotes set status='accepted',updated_at=now() where id=(g.snapshot->>'quote_id')::uuid;
 update public.sales_opportunities set stage='signed_awaiting_payment',next_action=case when g.snapshot->>'billing_mode'='chamber_annual' then 'Collect annual Chamber invoice' else 'Collect initial Chamber monthly payment' end,next_action_on=term_start,version=version+1,updated_at=now()
 where id=(select opportunity_id from public.sales_quotes where id=(g.snapshot->>'quote_id')::uuid);
end$$;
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
 if p_kind='check_cleared' and (inv.collected_cents<>0 or p_cents<>inv.total_cents) then raise exception 'Check clearance requires reconciliation of existing collections';end if;
 if p_kind='refunded' then
 if p_cents>inv.collected_cents-inv.refunded_cents then raise exception 'Refund exceeds actual collected balance';end if;
 elsif p_kind not in ('processor_fee','bank_payout','captured','check_cleared') then raise exception 'Unsupported normalized financial event';end if;
 insert into public.sales_payment_events(invoice_id,provider,event_key,transaction_ref,kind,amount_cents,currency,occurred_at) values(p_invoice,p_provider,p_key,p_transaction,p_kind,p_cents,p_currency,p_occurred) returning id into event_id;
 if inv.invoice_kind in ('chamber_month','chamber_annual') then
 if p_kind in ('captured','check_cleared') then
 update public.sales_invoices set collected_cents=collected_cents+p_cents,payment_review_required=(inv.collected_cents<>0 or p_cents<>inv.total_cents),inventory_status=case when inv.collected_cents=0 and p_cents=inv.total_cents then 'booked' else 'payment_conflict' end where id=inv.id;
 insert into public.sales_receipts(invoice_id,payment_event_id,kind,amount_cents,method,occurred_at) values(inv.id,event_id,'payment',p_cents,case when p_kind='check_cleared' then 'check' else 'card' end,p_occurred);
 if inv.collected_cents=0 and p_cents=inv.total_cents then
 insert into public.sales_allocations(agreement_id,beneficiary_id,beneficiary_kind,kind,basis_cents,rate_bps,amount_cents,earned_at,invoice_id)
 select a.id,a.seller_id,a.seller_kind,'sale',inv.advertising_cents,3000,round(inv.advertising_cents*0.30)::bigint,now(),inv.id from public.sales_agreements a where a.id=inv.agreement_id;
 select quote_id into qid from public.sales_inventory_agreements where agreement_id=inv.agreement_id;
 if inv.billing_month=(select start_on from public.sales_chamber_contracts where agreement_id=inv.agreement_id) then
 update public.sales_opportunities set stage='won',version=version+1,updated_at=now(),next_action=case when inv.invoice_kind='chamber_annual' then 'Review Chamber renewal before term end' else 'Review next Chamber monthly payment' end,next_action_on=case when inv.invoice_kind='chamber_annual' then (select end_on from public.sales_chamber_contracts where agreement_id=inv.agreement_id) else (inv.billing_month+interval '1 month')::date end where id=(select opportunity_id from public.sales_quotes where id=qid);end if;
 end if;
 elsif p_kind='refunded' then
 update public.sales_invoices set refunded_cents=refunded_cents+p_cents where id=inv.id;
 insert into public.sales_receipts(invoice_id,payment_event_id,kind,amount_cents,method,occurred_at) values(inv.id,event_id,'refund',p_cents,coalesce((select method from public.sales_receipts where invoice_id=inv.id and kind='payment' limit 1),'card'),p_occurred);
 end if;
 perform sales_private.finance_notice(inv.agreement_id,'chamber-payment:'||event_id,'Chamber payment facts updated. Coverage follows the signed billing frequency and cleared invoice requirements; goodwill is separate.');return event_id;
 end if;
 if inv.invoice_kind='asset_work' then
 if p_kind in ('captured','check_cleared') then
 update public.sales_invoices set collected_cents=collected_cents+p_cents,payment_review_required=(inv.collected_cents<>0 or p_cents<>inv.total_cents),inventory_status=case when inv.collected_cents=0 and p_cents=inv.total_cents then 'booked' else 'payment_conflict' end where id=inv.id;
 insert into public.sales_receipts(invoice_id,payment_event_id,kind,amount_cents,method,occurred_at) values(inv.id,event_id,'payment',p_cents,case when p_kind='check_cleared' then 'check' else 'card' end,p_occurred);
 elsif p_kind='refunded' then
 update public.sales_invoices set refunded_cents=refunded_cents+p_cents where id=inv.id;
 insert into public.sales_receipts(invoice_id,payment_event_id,kind,amount_cents,method,occurred_at) values(inv.id,event_id,'refund',p_cents,coalesce((select method from public.sales_receipts where invoice_id=inv.id and kind='payment' limit 1),'card'),p_occurred);
 end if;
 perform sales_private.finance_notice(inv.agreement_id,'asset-payment:'||event_id,'Asset-work payment facts were updated. Advertising terms, inventory and original commission were not changed.');return event_id;end if;
 if p_kind='captured' and (inv.collected_cents<>0 or p_cents<>inv.total_cents) then
 -- Unexpected real money is still a fact, but cannot activate inventory or
 -- create another allocation. Preserve it for explicit manager reconciliation.
 perform sales_private.expire_finance_hold(inv.agreement_id);
 update public.sales_invoices set collected_cents=collected_cents+p_cents,payment_review_required=true where id=inv.id;
 insert into public.sales_receipts(invoice_id,payment_event_id,kind,amount_cents,method,occurred_at) values(inv.id,event_id,'payment',p_cents,'card',p_occurred);
 perform sales_private.finance_notice(inv.agreement_id,'payment-review:'||event_id,'Unexpected or additional payment recorded. Manager reconciliation required; no additional allocation or inventory activation occurred.');return event_id;end if;
 if p_kind in ('captured','check_cleared') then
 perform sales_private.expire_finance_hold(inv.agreement_id);
 can_book=exists(select 1 from public.sales_inventory_units where agreement_id=inv.agreement_id) and not exists(select 1 from public.sales_inventory_units where agreement_id=inv.agreement_id and (state<>'held' or hold_until<=now() or payment_due_at<=now())) and p_occurred<=inv.due_at;
 update public.sales_inventory_units set state='booked' where agreement_id=inv.agreement_id and can_book and state='held';
 update public.sales_invoices set collected_cents=p_cents,inventory_status=case when can_book then 'booked' else 'payment_conflict' end where id=inv.id;
 insert into public.sales_receipts(invoice_id,payment_event_id,kind,amount_cents,method,occurred_at) values(inv.id,event_id,'payment',p_cents,case when p_kind='check_cleared' then 'check' else 'card' end,p_occurred);
 update public.sales_allocations set earned_at=now() where agreement_id=inv.agreement_id and kind='sale' and earned_at is null;
 select quote_id into qid from public.sales_inventory_agreements where agreement_id=inv.agreement_id;
 update public.sales_opportunities set stage='won',version=version+1,updated_at=now(),next_action=case when can_book then 'Complete production requirements' else 'Resolve paid booking conflict' end where id=(select opportunity_id from public.sales_quotes where id=qid);
 perform sales_private.finance_notice(inv.agreement_id,'paid:'||inv.agreement_id,case when can_book then 'Payment confirmed. Receipt available; production requirements still apply.' else 'Payment received after inventory eligibility changed. Booking conflict requires resolution; dates were not reactivated.' end);
 elsif p_kind='refunded' then
 update public.sales_invoices set refunded_cents=refunded_cents+p_cents where id=inv.id;
 insert into public.sales_receipts(invoice_id,payment_event_id,kind,amount_cents,method,occurred_at) values(inv.id,event_id,'refund',p_cents,coalesce((select method from public.sales_receipts where invoice_id=inv.id and kind='payment' limit 1),'card'),p_occurred);
 -- Refund facts do not authorize inventory changes or automatic commission clawbacks.
 perform sales_private.finance_notice(inv.agreement_id,'refund:'||event_id,'Refund recorded. Receipt history updated.');
 end if;return event_id;end;
$$;
create or replace function public.sales_payment_eligibility_base(p_invoice uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
 declare inv public.sales_invoices;
 begin select * into inv from public.sales_invoices where id=p_invoice;
 if not found or not sales_private.can_read_agreement(inv.agreement_id) then raise exception 'Invoice unavailable';end if;
 if inv.invoice_kind in ('chamber_month','chamber_annual') then return jsonb_build_object('invoice_id',inv.id,'currency',inv.currency,'amount_cents',inv.total_cents,'eligible',inv.collected_cents=0 and inv.refunded_cents=0 and not inv.payment_review_required and (select end_on from public.sales_chamber_contracts where agreement_id=inv.agreement_id)>=(sales_private.web_now() at time zone 'America/Chicago')::date and not exists(select 1 from public.sales_checks where invoice_id=inv.id and state in ('received','deposited')));end if;
 if inv.invoice_kind='asset_work' then return jsonb_build_object('invoice_id',inv.id,'currency',inv.currency,'amount_cents',inv.total_cents,'eligible',inv.collected_cents=0 and inv.due_at>now() and not exists(select 1 from public.sales_checks where invoice_id=inv.id and state in ('received','deposited')));end if;
 return jsonb_build_object('invoice_id',inv.id,'currency',inv.currency,'amount_cents',inv.total_cents,'eligible',inv.collected_cents=0 and inv.inventory_status='held' and inv.due_at>now() and exists(select 1 from public.sales_inventory_units where agreement_id=inv.agreement_id) and not exists(select 1 from public.sales_inventory_units where agreement_id=inv.agreement_id and (state<>'held' or hold_until<=now() or payment_due_at<=now())) and not exists(select 1 from public.sales_checks where invoice_id=inv.id and state in ('received','deposited')));
 end;
$$;
create or replace function public.sales_chamber_sync_snapshot() returns jsonb language plpgsql security definer set search_path='' as $$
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
 and i.collected_cents=i.total_cents and i.refunded_cents=0 and not i.payment_review_required),
 (select max((i.billing_month+interval '1 month') at time zone 'America/Chicago') from public.sales_chamber_contracts c join public.sales_agreements a on a.id=c.agreement_id
 join public.sales_invoices i on i.agreement_id=c.agreement_id and i.invoice_kind='chamber_month' and i.billing_month=month
 where c.chamber_id=t.chamber_id and t.district=any(a.district_keys) and not c.is_test and today between c.start_on and c.end_on
 and i.collected_cents=i.total_cents and i.refunded_cents=0 and not i.payment_review_required
 and exists(select 1 from public.sales_invoices initial where initial.agreement_id=c.agreement_id and initial.billing_month=c.start_on and initial.collected_cents=initial.total_cents and initial.refunded_cents=0 and not initial.payment_review_required)),
 (select max(expires_at) from public.sales_chamber_goodwill w where w.chamber_id=t.chamber_id and w.district_key=t.district and w.starts_on<=today and w.expires_at>sales_private.web_now())
 ) until_at from targets t)
 select coalesce(jsonb_agg(jsonb_build_object('chamber_id',e.chamber_id,'district_key',e.district,'enabled',coalesce(coalesce(e.until_at,w.expires_at)>sales_private.web_now(),false),'valid_from',case when e.until_at is null and w.starts_on is not null then w.starts_on else today end,'valid_until',coalesce(e.until_at,w.expires_at),'version',version)),'[]') into result
 from eligible e left join lateral(select starts_on,expires_at from public.sales_chamber_goodwill w where w.chamber_id=e.chamber_id and w.district_key=e.district and w.starts_on>today and w.expires_at>sales_private.web_now() order by starts_on,expires_at limit 1) w on e.until_at is null;
 return result;
end$$;
create or replace function sales_private.chamber_quote_terms() returns trigger language plpgsql set search_path='' as $$
declare annual boolean;begin
 if new.content->'lines'->0->>'product_code'='CH1' then
 if not exists(select 1 from public.sales_quotes q where q.id=new.quote_id and q.opportunity_id is not null) then raise exception 'Select a customer pipeline opportunity for a Chamber quote';end if;
 annual=new.content->'lines'->0->>'billing_frequency'='annual';
 new.content=new.content||jsonb_build_object('billing_mode',case when annual then 'chamber_annual' else 'chamber_monthly' end,'billing_frequency',case when annual then 'annual' else 'monthly' end,'monthly_total_cents',case when annual then null else (new.content->>'total_cents')::bigint/12 end,'policy_terms',(new.content->'policy_terms')||jsonb_build_object('non_specials_due',case when annual then 'One annual invoice must fully clear for the twelve-month term. Late clearance resumes service within that fixed term.' else 'Each monthly invoice must clear before the first of its month. Late clearance resumes service within the fixed term.' end,'production_inputs','Chamber account and district linkage; event assignments remain in NRCS.','hold','No exclusive district inventory is reserved by Chamber highlighting.','billing',case when annual then 'One annual invoice for twelve full calendar months. Signature and full cleared annual payment required. Goodwill is a separately recorded owner exception.' else 'Twelve monthly invoices over twelve full calendar months. Signature and initial cleared payment required; current month must also be paid. Goodwill is a separately recorded owner exception.' end));
 end if;return new;end$$;
commit;
