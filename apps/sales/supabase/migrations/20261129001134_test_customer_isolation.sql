-- Explicit immutable test customers. Only the dedicated Sales database.
begin;
alter table public.sales_organizations add column is_test boolean not null default false;
create function sales_private.organization_is_test(org uuid) returns boolean language sql stable security definer set search_path='' as $$select coalesce((select is_test from public.sales_organizations where id=org),false)$$;
create function sales_private.test_customer_immutable() returns trigger language plpgsql set search_path='' as $$begin if new.is_test is distinct from old.is_test then raise exception 'Customer test status is permanent. Create a separate customer instead.';end if;return new;end$$;
create trigger sales_test_status_immutable before update on public.sales_organizations for each row execute function sales_private.test_customer_immutable();
create function sales_private.inherit_test_status() returns trigger language plpgsql security definer set search_path='' as $$
declare inherited boolean;begin
execute format('select is_test from public.%I where id=$1',tg_argv[1]) into inherited using (to_jsonb(new)->>tg_argv[0])::uuid;
inherited=coalesce(inherited,false);
if tg_op='UPDATE' and (new.is_test is distinct from old.is_test or inherited is distinct from old.is_test) then raise exception 'Inherited test status cannot be changed';end if;
new.is_test=inherited;
if tg_table_name='sales_quote_versions' then new.content=new.content||jsonb_build_object('is_test',inherited);end if;
if tg_table_name='sales_agreements' then new.snapshot=new.snapshot||jsonb_build_object('is_test',inherited);end if;
if tg_table_name='sales_notifications' and tg_op='INSERT' and inherited then new.message='[TEST] '||new.message;end if;
return new;end$$;
alter table public.sales_opportunities add column is_test boolean not null default false;
create trigger a_inherit_test_status before insert or update on public.sales_opportunities for each row execute function sales_private.inherit_test_status('organization_id','sales_organizations');
alter table public.sales_quotes add column is_test boolean not null default false;
create trigger a_inherit_test_status before insert or update on public.sales_quotes for each row execute function sales_private.inherit_test_status('organization_id','sales_organizations');
alter table public.sales_quote_versions add column is_test boolean not null default false;
create trigger a_inherit_test_status before insert or update on public.sales_quote_versions for each row execute function sales_private.inherit_test_status('quote_id','sales_quotes');
alter table public.sales_quote_overrides add column is_test boolean not null default false;
create trigger a_inherit_test_status before insert or update on public.sales_quote_overrides for each row execute function sales_private.inherit_test_status('quote_id','sales_quotes');
alter table public.sales_inventory_agreements add column is_test boolean not null default false;
create trigger a_inherit_test_status before insert or update on public.sales_inventory_agreements for each row execute function sales_private.inherit_test_status('quote_id','sales_quotes');
alter table public.sales_agreements add column is_test boolean not null default false;
create trigger a_inherit_test_status before insert or update on public.sales_agreements for each row execute function sales_private.inherit_test_status('organization_id','sales_organizations');
alter table public.sales_inventory_units add column is_test boolean not null default false;
create trigger a_inherit_test_status before insert or update on public.sales_inventory_units for each row execute function sales_private.inherit_test_status('organization_id','sales_organizations');
alter table public.sales_industry_contracts add column is_test boolean not null default false;
create trigger a_inherit_test_status before insert or update on public.sales_industry_contracts for each row execute function sales_private.inherit_test_status('organization_id','sales_organizations');
alter table public.sales_invoices add column is_test boolean not null default false;
create trigger a_inherit_test_status before insert or update on public.sales_invoices for each row execute function sales_private.inherit_test_status('agreement_id','sales_agreements');
alter table public.sales_payment_events add column is_test boolean not null default false;
create trigger a_inherit_test_status before insert or update on public.sales_payment_events for each row execute function sales_private.inherit_test_status('invoice_id','sales_invoices');
alter table public.sales_receipts add column is_test boolean not null default false;
create trigger a_inherit_test_status before insert or update on public.sales_receipts for each row execute function sales_private.inherit_test_status('invoice_id','sales_invoices');
alter table public.sales_checks add column is_test boolean not null default false;
create trigger a_inherit_test_status before insert or update on public.sales_checks for each row execute function sales_private.inherit_test_status('invoice_id','sales_invoices');
alter table public.sales_assets add column is_test boolean not null default false;
create trigger a_inherit_test_status before insert or update on public.sales_assets for each row execute function sales_private.inherit_test_status('organization_id','sales_organizations');
alter table public.sales_asset_work add column is_test boolean not null default false;
create trigger a_inherit_test_status before insert or update on public.sales_asset_work for each row execute function sales_private.inherit_test_status('agreement_id','sales_agreements');
alter table public.sales_notifications add column is_test boolean not null default false;
create trigger a_inherit_test_status before insert or update on public.sales_notifications for each row execute function sales_private.inherit_test_status('organization_id','sales_organizations');
drop index public.sales_inventory_slot_unique;
create unique index sales_inventory_slot_unique on public.sales_inventory_units(is_test,resource_key,run_on,slot) where state in ('held','booked');
-- One advertiser cannot own the same resource/date twice in either environment.
create function sales_private.no_test_commission() returns trigger language plpgsql security definer set search_path='' as $$begin
if exists(select 1 from public.sales_agreements where id=new.agreement_id and is_test) then
 if tg_op='INSERT' then return null;end if;raise exception 'Test campaigns cannot create payable allocations';end if;return new;end$$;
create trigger a_no_test_commission before insert or update on public.sales_allocations for each row execute function sales_private.no_test_commission();
create or replace function sales_private.inventory_status(lines jsonb,org uuid,exclude_agreement uuid default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
 declare line jsonb; day date; used integer; minimum_remaining integer; conflicts jsonb='[]'; remaining integer; industry integer;
 begin
 for line in select value from jsonb_array_elements(lines) loop
 minimum_remaining=(line->>'capacity')::int;
 for day in select value::date from jsonb_array_elements_text(line->'run_dates') loop
 select count(*) into used from public.sales_inventory_units u where u.is_test=sales_private.organization_is_test(org) and u.resource_key=line->>'resource_key' and u.run_on=day and u.state in ('held','booked') and (u.state='booked' or u.hold_until>now()) and (exclude_agreement is null or u.agreement_id<>exclude_agreement);
 remaining=(line->>'capacity')::int-used;minimum_remaining=least(minimum_remaining,remaining);
 if remaining<=0 or exists(select 1 from public.sales_inventory_units u where u.is_test=sales_private.organization_is_test(org) and u.resource_key=line->>'resource_key' and u.run_on=day and u.organization_id=org and u.state in ('held','booked') and (u.state='booked' or u.hold_until>now()) and (exclude_agreement is null or u.agreement_id<>exclude_agreement)) then conflicts=conflicts||jsonb_build_array(jsonb_build_object('line_id',line->>'line_id','date',day,'reason','inventory_unavailable'));end if;
 select count(*) into industry from public.sales_industry_contracts c where c.is_test=sales_private.organization_is_test(org) and sales_private.industry_live(c.id) and c.organization_id<>org and (line->>'district_key')=any(c.district_keys) and (line->>'product_code')=any(c.product_codes) and (c.resource_keys is null or (line->>'resource_key')=any(c.resource_keys)) and day between c.start_date and c.end_date;
 if industry>0 then conflicts=conflicts||jsonb_build_array(jsonb_build_object('line_id',line->>'line_id','date',day,'reason','paid_industry_scope_requires_manager_clearance'));end if;
 end loop;
 end loop;
 return jsonb_build_object('available',jsonb_array_length(conflicts)=0,'conflicts',conflicts,'no_reservation',true);
 end;
$$;
create or replace function sales_private.quote_availability(target uuid,v integer,exclude_agreement uuid default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
 declare content jsonb; org uuid; check_result jsonb; conflicts jsonb; item jsonb; line jsonb; clear boolean; cleaned jsonb='[]';
 begin
 select ver.content,q.organization_id into content,org from public.sales_quote_versions ver join public.sales_quotes q on q.id=ver.quote_id where ver.quote_id=target and ver.version=v;
 check_result=sales_private.inventory_status(content->'lines',org,exclude_agreement);
 for item in select value from jsonb_array_elements(check_result->'conflicts') loop
 if item->>'reason'='paid_industry_scope_requires_manager_clearance' then
 select value into line from jsonb_array_elements(content->'lines') where value->>'line_id'=item->>'line_id';
 clear=not exists(select 1 from public.sales_industry_contracts c where c.is_test=sales_private.organization_is_test(org) and sales_private.industry_live(c.id) and c.organization_id<>org and (line->>'district_key')=any(c.district_keys) and (line->>'product_code')=any(c.product_codes) and (c.resource_keys is null or (line->>'resource_key')=any(c.resource_keys)) and (item->>'date')::date between c.start_date and c.end_date
 and not exists(select 1 from sales_private.override_industry_checks ic join public.sales_quote_overrides r on r.id=ic.override_id where ic.contract_id=c.id and r.decision='approved' and (r.id::text) in(select jsonb_array_elements_text(content->'override_ids')) and (r.line_id is null or r.line_id::text=line->>'line_id')));
 if clear then continue;end if;
 end if;cleaned=cleaned||jsonb_build_array(item);
 end loop;
 return jsonb_build_object('available',jsonb_array_length(cleaned)=0,'conflicts',cleaned,'no_reservation',true);
 end;
$$;
create or replace function sales_private.reserve_signed_quote(p_agreement uuid) returns jsonb language plpgsql security definer set search_path='' as $$
 declare evidence public.sales_inventory_agreements; q public.sales_quotes; content jsonb; org uuid; line jsonb; d jsonb; day date; hold_deadline timestamptz; payment_deadline timestamptz; slot_number integer; req public.sales_quote_overrides; rid uuid; proposed_industry jsonb; keys text[]; products text[];
 begin
 -- Quote commitments are rare compared with ad/page loads. One transaction-level
 -- booking mutex serializes capacity AND cross-resource industry checks. Readers
 -- never take this lock; unique partial indexes are an independent backstop.
 perform pg_advisory_xact_lock(730031);
 select * into evidence from public.sales_inventory_agreements where agreement_id=p_agreement for update;
 if not found then raise exception 'Registered signed agreement evidence required';end if;
 select * into q from public.sales_quotes where id=evidence.quote_id for update;
 if q.current_version<>evidence.version then raise exception 'Signed quote version changed';end if;
 if exists(select 1 from public.sales_inventory_units where agreement_id=p_agreement) then
 if exists(select 1 from public.sales_inventory_units where agreement_id=p_agreement and (state='released' or (state='held' and hold_until<=now()))) then raise exception 'Released inventory cannot be silently reactivated';end if;
 return jsonb_build_object('agreement_id',p_agreement,'already_reserved',true);
 end if;
 if q.status<>'sent' then raise exception 'Only a shared, unwithdrawn quote can reserve after signing';end if;
 org=q.organization_id;
 if evidence.signing_method='digital' and not exists(select 1 from public.sales_organization_members m join public.sales_profiles p on p.id=m.user_id where m.organization_id=org and m.user_id=evidence.signed_by and m.can_view and m.can_sign_agreements and p.active) then raise exception 'Authorized customer signing permission required';end if;
 select v.content into content from public.sales_quote_versions v where v.quote_id=q.id and v.version=evidence.version;
 if jsonb_array_length(content->'warnings')>0 or content->'total_cents'='null'::jsonb then raise exception 'Quote has unresolved requirements';end if;
 if exists(select 1 from public.sales_quote_overrides where quote_id=q.id and version=evidence.version and decision='pending') then raise exception 'Pending override cannot reserve';end if;
 if exists(select 1 from jsonb_array_elements(content->'overrides') o where coalesce((o->'terms'->>'allow_short_lead')::boolean,false)) and not evidence.last_minute_ready then raise exception 'Last-minute booking needs verified payment, approved materials and production capacity';end if;
 select min((deadline->>'payment_due_at')::timestamptz) into payment_deadline from jsonb_array_elements(content->'lines') l cross join lateral jsonb_array_elements(l->'deadlines') deadline;
 hold_deadline=least(sales_private.central_deadline(sales_private.business_shift((evidence.signed_at at time zone 'America/Chicago')::date,5)),payment_deadline);
 for rid in select value::uuid from jsonb_array_elements_text(content->'override_ids') loop
 select * into req from public.sales_quote_overrides where id=rid;
 if req.decision<>'approved' then raise exception 'Approved exception evidence unavailable';end if;
 if req.terms ? 'signed_hold_until' then hold_deadline=least((req.terms->>'signed_hold_until')::timestamptz,payment_deadline);end if;
 end loop;
 if hold_deadline<=now() then raise exception 'Payment/hold deadline has passed; obtain approved new terms or dates';end if;
 update public.sales_inventory_units set state='released' where is_test=sales_private.organization_is_test(org) and state='held' and hold_until<=now();
 if not (sales_private.quote_availability(q.id,evidence.version)->>'available')::boolean then raise exception 'Inventory conflict at signing; no reservation created';end if;
 -- Discount entitlement is rechecked at signing, not inferred from lifetime or
 -- from another advertiser's contract. Same-quote show sponsorship is atomic.
 for line in select value from jsonb_array_elements(content->'lines') where value->>'product_code'='P05' loop
 for d in select value from jsonb_array_elements(line->'specials_prices') where (value->>'sponsor_required')::boolean loop
 if not exists(select 1 from jsonb_array_elements(content->'lines') s where s->>'product_code'='P04' and s->>'show_id'=line->>'show_id' and (d->>'date')::date between (s->>'start_date')::date and (s->>'end_date')::date)
 and not exists(select 1 from public.sales_inventory_units u where u.is_test=sales_private.organization_is_test(org) and u.organization_id=org and u.resource_key=(line->>'district_key')||':show:'||(line->>'show_id') and u.run_on=(d->>'date')::date and u.state='booked') then raise exception 'Sponsor discount entitlement changed; revise quote before signing';end if;
 end loop;end loop;
 for rid in select value::uuid from jsonb_array_elements_text(content->'override_ids') loop
 select * into req from public.sales_quote_overrides where id=rid;proposed_industry=req.terms->'industry_exclusivity';
 if proposed_industry is not null then
 select array_agg(value) into keys from jsonb_array_elements_text(proposed_industry->'districts');select array_agg(value) into products from jsonb_array_elements_text(proposed_industry->'products');
 if exists(select 1 from public.sales_inventory_units u where u.is_test=sales_private.organization_is_test(org) and u.organization_id<>org and u.district_key=any(keys) and u.product_code=any(products) and (proposed_industry->>'scope'='network' or u.resource_key=req.line_snapshot->>'resource_key') and u.run_on between (proposed_industry->>'start_date')::date and (proposed_industry->>'end_date')::date and (u.state='booked' or (u.state='held' and u.hold_until>now())) and not exists(select 1 from sales_private.override_inventory_checks ic where ic.override_id=rid and ic.agreement_id=u.agreement_id)) then raise exception 'Paid inventory changed since industry review; obtain new approval';end if;
 if exists(select 1 from public.sales_industry_contracts c where c.is_test=sales_private.organization_is_test(org) and sales_private.industry_live(c.id) and c.organization_id<>org and lower(btrim(c.industry))=lower(btrim(proposed_industry->>'industry')) and c.district_keys && keys and c.product_codes && products and (proposed_industry->>'scope'='network' or c.resource_keys is null or (req.line_snapshot->>'resource_key')=any(c.resource_keys)) and daterange(c.start_date,c.end_date+1,'[)') && daterange((proposed_industry->>'start_date')::date,(proposed_industry->>'end_date')::date+1,'[)')) then raise exception 'Conflicting industry agreement requires amendment, not automatic override';end if;
 end if;
 end loop;
 for line in select value from jsonb_array_elements(content->'lines') loop
 for day in select value::date from jsonb_array_elements_text(line->'run_dates') loop
 select s into slot_number from generate_series(1,(line->>'capacity')::integer) s where not exists(select 1 from public.sales_inventory_units u where u.is_test=sales_private.organization_is_test(org) and u.resource_key=line->>'resource_key' and u.run_on=day and u.slot=s and u.state in ('held','booked')) order by s limit 1;
 if slot_number is null then raise exception 'Inventory conflict at signing';end if;
 select min((value->>'payment_due_at')::timestamptz) into payment_deadline from jsonb_array_elements(line->'deadlines');
 insert into public.sales_inventory_units(agreement_id,quote_id,version,line_id,organization_id,district_key,product_code,resource_key,run_on,slot,state,hold_until,payment_due_at)
 values(p_agreement,q.id,evidence.version,(line->>'line_id')::uuid,org,line->>'district_key',line->>'product_code',line->>'resource_key',day,slot_number,'held',hold_deadline,payment_deadline);
 end loop;end loop;
 for rid in select value::uuid from jsonb_array_elements_text(content->'override_ids') loop
 select * into req from public.sales_quote_overrides where id=rid;proposed_industry=req.terms->'industry_exclusivity';
 if proposed_industry is not null then
 insert into public.sales_industry_contracts(agreement_id,organization_id,industry,district_keys,product_codes,resource_keys,start_date,end_date,approval_id)
 values(p_agreement,org,btrim(proposed_industry->>'industry'),array(select jsonb_array_elements_text(proposed_industry->'districts')),array(select jsonb_array_elements_text(proposed_industry->'products')),case when proposed_industry->>'scope'='placement' then array[req.line_snapshot->>'resource_key'] else null end,(proposed_industry->>'start_date')::date,(proposed_industry->>'end_date')::date,rid);
 end if;end loop;
 update public.sales_quotes set status='accepted',updated_at=now() where id=q.id;
 return jsonb_build_object('agreement_id',p_agreement,'hold_until',hold_deadline,'reserved_units',(select count(*) from public.sales_inventory_units where agreement_id=p_agreement));
 end;
$$;
create or replace function public.sales_request_quote_override(p_quote uuid,p_version integer,p_line uuid,p_terms jsonb,p_reason text) returns uuid language plpgsql security definer set search_path='' as $$
 declare content jsonb; q public.sales_quotes; selected jsonb; keys text[]; proposed_industry jsonb; result uuid; k text; first_day date; last_day date; products text[];
 begin
 select * into q from public.sales_quotes where id=p_quote for update;
 if not found or q.current_version<>p_version or q.status='accepted' or not sales_private.can_work_quote(p_quote) then raise exception 'Quote override request denied or stale';end if;
 select v.content into content from public.sales_quote_versions v where v.quote_id=p_quote and v.version=p_version;
 if jsonb_typeof(p_terms) is distinct from 'object' or p_terms='{}'::jsonb then raise exception 'Exact proposed terms required';end if;
 for k in select jsonb_object_keys(p_terms) loop
 if k not in ('price_cents','prices','allow_short_lead','allow_holiday_deadline','approval_due_at','payment_due_at','production_inputs_due_on','signed_hold_until','industry_exclusivity','industry_clearance','existing_contract_review','lost_revenue_review') then raise exception 'Unsupported override term: %',k;end if;
 if p_terms->k='null'::jsonb then raise exception 'Override terms cannot be null';end if;
 if k in ('allow_short_lead','allow_holiday_deadline','industry_clearance') and jsonb_typeof(p_terms->k)<>'boolean' then raise exception 'Override flags must be booleans';end if;
 if k='price_cents' and (jsonb_typeof(p_terms->k)<>'number' or (p_terms->>k)!~'^[0-9]+$') then raise exception 'Price must be nonnegative integer cents';end if;
 end loop;
 if p_line is not null then
 select value into selected from jsonb_array_elements(content->'lines') where value->>'line_id'=p_line::text;
 if selected is null then raise exception 'Quote line not found';end if;keys=array[selected->>'district_key'];
 else selected=content->'lines';select array_agg(distinct value->>'district_key') into keys from jsonb_array_elements(selected);end if;
 if p_terms ? 'price_cents' and p_line is null then raise exception 'A single price override must identify its line';end if;
 if p_terms ? 'prices' then
 if jsonb_typeof(p_terms->'prices')<>'object' then raise exception 'Price map required';end if;
 for k in select jsonb_object_keys(p_terms->'prices') loop
 if not exists(select 1 from jsonb_array_elements(content->'lines') l where l->>'line_id'=k and (p_line is null or p_line::text=k)) then raise exception 'Price map contains a line outside this request';end if;
 if jsonb_typeof(p_terms->'prices'->k) is distinct from 'number' or coalesce(p_terms->'prices'->>k,'')!~'^[0-9]+$' or (p_terms->'prices'->>k)::bigint<0 then raise exception 'Price cannot be negative';end if;
 end loop;
 end if;
 if p_terms ? 'price_cents' and (p_terms->>'price_cents')::bigint<0 then raise exception 'Price cannot be negative';end if;
 proposed_industry=p_terms->'industry_exclusivity';
 if proposed_industry is not null then
 if jsonb_typeof(proposed_industry) is distinct from 'object' or not proposed_industry ?& array['scope','industry','districts','products','start_date','end_date'] or jsonb_typeof(proposed_industry->'districts') is distinct from 'array' or jsonb_typeof(proposed_industry->'products') is distinct from 'array' or coalesce(proposed_industry->>'scope','') not in ('placement','network') or char_length(btrim(coalesce(proposed_industry->>'industry',''))) not between 1 and 200 then raise exception 'Narrow industry and explicit scope required';end if;
 select array_agg(value) into keys from jsonb_array_elements_text(proposed_industry->'districts');
 select array_agg(value) into products from jsonb_array_elements_text(proposed_industry->'products');
 if cardinality(keys) is null or cardinality(keys)=0 or cardinality(products) is null or cardinality(products)=0 then raise exception 'Explicit districts and products required';end if;
 if exists(select 1 from unnest(keys) d where not exists(select 1 from public.sales_organization_districts od where od.organization_id=q.organization_id and od.district_key=d)) then raise exception 'Exclusivity district is not bound to this customer';end if;
 if exists(select 1 from unnest(products) c where not exists(select 1 from public.sales_products where code=c and active)) then raise exception 'Exclusivity includes an unavailable product';end if;
 if proposed_industry->>'scope'='placement' and (p_line is null or keys<>array[selected->>'district_key'] or products<>array[selected->>'product_code']) then raise exception 'Placement exclusivity must match its selected location/show';end if;
 if proposed_industry->>'scope'='network' and p_line is not null then raise exception 'Network scope must be approved for the whole quote';end if;
 first_day=(proposed_industry->>'start_date')::date;last_day=(proposed_industry->>'end_date')::date;
 if first_day is null or last_day is null or last_day<first_day then raise exception 'Explicit exclusivity dates required';end if;
 if exists(select 1 from jsonb_array_elements(content->'lines') l where (p_line is null or l->>'line_id'=p_line::text) and (not (l->>'district_key')=any(keys) or not (l->>'product_code')=any(products) or (l->>'start_date')::date<first_day or (l->>'end_date')::date>last_day)) then raise exception 'Exclusivity scope must include the purchased placements';end if;
 if char_length(btrim(coalesce(p_terms->>'existing_contract_review',''))) =0 or (proposed_industry->>'scope'='network' and char_length(btrim(coalesce(p_terms->>'lost_revenue_review','')))=0) then raise exception 'Existing-contract review and network displaced-revenue review required';end if;
 end if;
 if coalesce((p_terms->>'industry_clearance')::boolean,false) and btrim(coalesce(p_terms->>'existing_contract_review',''))='' then raise exception 'Industry clearance requires explicit contract review';end if;
 insert into public.sales_quote_overrides(quote_id,version,line_id,scope_districts,terms,line_snapshot,reason,requested_by)
 values(p_quote,p_version,p_line,keys,p_terms,selected,btrim(p_reason),auth.uid()) returning id into result;
 if coalesce((p_terms->>'industry_clearance')::boolean,false) then
 insert into sales_private.override_industry_checks(override_id,contract_id)
 select distinct result,c.id from public.sales_industry_contracts c cross join lateral jsonb_array_elements(content->'lines') l where c.is_test=sales_private.organization_is_test(q.organization_id) and sales_private.industry_live(c.id) and c.organization_id<>q.organization_id and (p_line is null or l->>'line_id'=p_line::text) and (l->>'district_key')=any(c.district_keys) and (l->>'product_code')=any(c.product_codes) and (c.resource_keys is null or (l->>'resource_key')=any(c.resource_keys)) and daterange((l->>'start_date')::date,(l->>'end_date')::date+1,'[)') && daterange(c.start_date,c.end_date+1,'[)') on conflict do nothing;
 end if;
 if proposed_industry is not null then
 insert into sales_private.override_inventory_checks(override_id,agreement_id)
 select distinct result,u.agreement_id from public.sales_inventory_units u where u.is_test=sales_private.organization_is_test(q.organization_id) and u.district_key=any(keys) and u.product_code=any(products) and (proposed_industry->>'scope'='network' or u.resource_key=selected->>'resource_key') and u.run_on between first_day and last_day and (u.state='booked' or (u.state='held' and u.hold_until>now())) on conflict do nothing;
 end if;
 foreach k in array keys loop perform sales_private.notify_managers(k,'quote-override:'||result::text,q.organization_id,'An exact quote override needs approval.','/quote-overrides');end loop;
 return result;
 end;
$$;
create function public.sales_create_test_customer(p_name text,p_district text,p_contact_name text default '',p_contact_email text default '',p_contact_phone text default '',p_location text default '') returns uuid language plpgsql security definer set search_path='' as $$
 declare org uuid;
 begin
 if not sales_private.is_owner() then raise exception 'Only the owner can create test customers';end if;
 if not sales_private.is_sales_staff() or not (sales_private.can_manage_district(p_district) or exists(select 1 from public.sales_staff_scopes s where s.user_id=auth.uid() and s.role='salesperson' and s.district_key=p_district)) then raise exception 'Customer creation requires an assigned sales district'; end if;
 if not exists(select 1 from public.sales_districts where district_key=p_district and active) then raise exception 'District unavailable'; end if;
 insert into public.sales_organizations(company_name,salesperson_id,is_test) values(btrim(p_name),auth.uid(),true) returning id into org;
 insert into public.sales_organization_districts(organization_id,district_key) values(org,p_district);
 insert into public.sales_customer_details values(org,btrim(p_contact_name),lower(btrim(p_contact_email)),btrim(p_contact_phone),btrim(p_location),'',now());
 insert into public.sales_customer_district_access(organization_id,district_key,user_id,granted_by) values(org,p_district,auth.uid(),auth.uid());
 insert into public.sales_ownership_history(organization_id,new_salesperson_id,actor_id,reason) values(org,auth.uid(),auth.uid(),'Initial customer ownership');
 insert into public.sales_opportunities(organization_id,district_key,owner_id,original_salesperson_id,next_action,next_action_on) values(org,p_district,auth.uid(),auth.uid(),'Contact business',(now() at time zone 'America/Chicago')::date);
 return org;
 end;
$$;
-- Existing service event route is live-only. Test facts require an explicit trusted mode.
alter function public.sales_record_provider_event(uuid,text,text,text,text,bigint,text,timestamptz) rename to sales_record_provider_event_live_base;
create function public.sales_record_provider_event(p_invoice uuid,p_provider text,p_key text,p_transaction text,p_kind text,p_cents bigint,p_currency text,p_occurred timestamptz) returns uuid language plpgsql security definer set search_path='' as $$begin
if exists(select 1 from public.sales_invoices where id=p_invoice and is_test) then raise exception 'Live provider cannot pay a test invoice';end if;
return public.sales_record_provider_event_live_base(p_invoice,p_provider,p_key,p_transaction,p_kind,p_cents,p_currency,p_occurred);end$$;
create function public.sales_record_provider_event_mode(p_invoice uuid,p_provider text,p_key text,p_transaction text,p_kind text,p_cents bigint,p_currency text,p_occurred timestamptz,p_is_test boolean) returns uuid language plpgsql security definer set search_path='' as $$declare mode boolean;begin
select is_test into mode from public.sales_invoices where id=p_invoice;
if not found or p_is_test is distinct from mode then raise exception 'Payment mode does not match invoice';end if;
if p_provider='manual_check' or p_provider like 'test_%' or char_length(p_provider)>34 then raise exception 'Provider identity reserved or too long';end if;
return public.sales_record_provider_event_live_base(p_invoice,case when mode then 'test_'||p_provider else p_provider end,p_key,p_transaction,p_kind,p_cents,p_currency,p_occurred);end$$;
-- Private base remains inaccessible through the Data API.
revoke all on function public.sales_record_provider_event_live_base(uuid,text,text,text,text,bigint,text,timestamptz) from public,anon,authenticated,service_role;
revoke all on function public.sales_record_provider_event(uuid,text,text,text,text,bigint,text,timestamptz),public.sales_record_provider_event_mode(uuid,text,text,text,text,bigint,text,timestamptz,boolean) from public,anon,authenticated;
grant execute on function public.sales_record_provider_event(uuid,text,text,text,text,bigint,text,timestamptz),public.sales_record_provider_event_mode(uuid,text,text,text,text,bigint,text,timestamptz,boolean) to service_role;
alter function public.sales_payment_eligibility(uuid) rename to sales_payment_eligibility_base;
create function public.sales_payment_eligibility(p_invoice uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$declare result jsonb;begin
result=public.sales_payment_eligibility_base(p_invoice);
return result||jsonb_build_object('payment_mode',case when (select is_test from public.sales_invoices where id=p_invoice) then 'test' else 'live' end);end$$;
revoke all on function public.sales_payment_eligibility_base(uuid),public.sales_payment_eligibility(uuid) from public,anon,authenticated;
grant execute on function public.sales_payment_eligibility(uuid) to authenticated;
alter function sales_private.creative_readiness(uuid,uuid,date) rename to creative_readiness_base;
create function sales_private.creative_readiness(p_agreement uuid,p_line uuid,p_on date) returns jsonb language plpgsql stable security definer set search_path='' as $$declare result jsonb;test boolean;begin
result=sales_private.creative_readiness_base(p_agreement,p_line,p_on);select is_test into test from public.sales_agreements where id=p_agreement;
result=result||jsonb_build_object('is_test',test,'simulation_ready',test and (result->>'ready')::boolean,'fulfillment_allowed',not test and (result->>'ready')::boolean);
if test then result=result||jsonb_build_object('ready',false,'blocks',(result->'blocks')||jsonb_build_array(jsonb_build_object('code','test_customer','exception_id',null,'fix','/sandbox')));end if;return result;end$$;
revoke all on function sales_private.creative_readiness(uuid,uuid,date),sales_private.organization_is_test(uuid),sales_private.inherit_test_status(),sales_private.test_customer_immutable(),sales_private.no_test_commission() from public,anon,authenticated;
revoke all on function public.sales_create_test_customer(text,text,text,text,text,text) from public,anon;
grant execute on function public.sales_create_test_customer(text,text,text,text,text,text) to authenticated;
-- Test tax configuration is isolated from actual district tax treatment.
create table sales_private.test_tax_versions (like public.sales_tax_versions including defaults including constraints);
alter table sales_private.test_tax_versions add primary key(id);
alter table sales_private.test_tax_versions enable row level security;
create function public.sales_configure_test_tax(p_district text,p_label text,p_bps integer,p_advertising boolean,p_assets boolean) returns uuid language plpgsql security definer set search_path='' as $$
 declare result uuid; v integer;
 begin
 if not sales_private.is_owner() then raise exception 'Owner only for test tax configuration';end if;
 if not sales_private.can_manage_district(p_district) then raise exception 'Tax settings require a scoped Sales Manager or higher';end if;
 perform 1 from public.sales_districts where district_key=p_district for update;
 select coalesce(max(version),0)+1 into v from sales_private.test_tax_versions where district_key=p_district;
 insert into sales_private.test_tax_versions(district_key,version,label,rate_bps,advertising_taxable,asset_work_taxable,configured_by) values(p_district,v,btrim(p_label),p_bps,p_advertising,p_assets,auth.uid()) returning id into result;return result;
 end;
$$;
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
create or replace function public.sales_decide_asset_work(p_work uuid,p_accept boolean,p_due timestamptz default null,p_tax_version uuid default null) returns void language plpgsql security definer set search_path='' as $$
 declare w public.sales_asset_work; a public.sales_assets; tax public.sales_tax_versions; tax_amount bigint;
 begin
 select * into w from public.sales_asset_work where id=p_work for update;select * into a from public.sales_assets where id=w.asset_id;
 if a.id is null or not sales_private.asset_customer(a.organization_id,'sign') then raise exception 'Customer agreement-signing permission required for paid work';end if;
 if w.state='authorized' and p_accept then return;end if;
 if w.state<>'proposed' then raise exception 'Work proposal is no longer pending';end if;
 if p_accept is distinct from true then update public.sales_asset_work set state='declined',authorized_by=auth.uid(),authorized_at=now() where id=w.id;return;end if;
 if p_due is null or p_due<=now() then raise exception 'Explicit future payment due time required';end if;
 if sales_private.organization_is_test(a.organization_id) then select * into tax from sales_private.test_tax_versions where district_key=a.district_key order by version desc limit 1; else select * into tax from public.sales_tax_versions where district_key=a.district_key order by version desc limit 1; end if;
 if not found then raise exception 'Manager must configure tax treatment first';end if;
 if p_tax_version is distinct from tax.id then raise exception 'Tax treatment changed; review the exact work terms again';end if;
 tax_amount=case when tax.asset_work_taxable then round(w.amount_cents*tax.rate_bps/10000.0)::bigint else 0 end;
 insert into public.sales_invoices(agreement_id,invoice_kind,asset_work_id,advertising_cents,asset_cents,tax_cents,total_cents,due_at,inventory_status,work_terms)
 values(w.agreement_id,'asset_work',w.id,0,w.amount_cents,tax_amount,w.amount_cents+tax_amount,p_due,'held',jsonb_build_object('work_id',w.id,'asset_id',a.id,'label',a.label,'kind',w.kind,'reason',w.reason,'tax',to_jsonb(tax)-'configured_by','total_cents',w.amount_cents+tax_amount));
 update public.sales_asset_work set state='authorized',authorized_by=auth.uid(),authorized_at=now() where id=w.id;
 perform sales_private.asset_notice(a.id,'work-authorized:'||w.id,'The customer authorized the exact asset work charge. Its separate invoice does not change advertising commission.','staff');end;
$$;
create or replace function public.sales_asset_work_terms(p_work uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
 declare w public.sales_asset_work; a public.sales_assets; tax public.sales_tax_versions; amount bigint;
 begin select * into w from public.sales_asset_work where id=p_work;select * into a from public.sales_assets where id=w.asset_id;
 if a.id is null or not (sales_private.asset_staff(a.id) or sales_private.asset_customer(a.organization_id)) then raise exception 'Work terms access denied';end if;
 if sales_private.organization_is_test(a.organization_id) then select * into tax from sales_private.test_tax_versions where district_key=a.district_key order by version desc limit 1; else select * into tax from public.sales_tax_versions where district_key=a.district_key order by version desc limit 1; end if;
 amount=case when tax.id is null then null when tax.asset_work_taxable then round(w.amount_cents*tax.rate_bps/10000.0)::bigint else 0 end;
 return jsonb_build_object('tax_id',tax.id,'tax_label',tax.label,'tax_cents',amount,'total_cents',w.amount_cents+amount);end;
$$;
revoke all on function public.sales_configure_test_tax(text,text,integer,boolean,boolean) from public,anon;
grant execute on function public.sales_configure_test_tax(text,text,integer,boolean,boolean) to authenticated;
create function sales_private.label_test_email() returns trigger language plpgsql security definer set search_path='' as $$declare target uuid;test boolean=false;begin
if new.action_path ~ '^/assets/[0-9a-f-]{36}$' then target=substring(new.action_path from 9)::uuid;select is_test into test from public.sales_assets where id=target;
elsif new.action_path ~ '^/campaigns/[0-9a-f-]{36}$' then target=substring(new.action_path from 12)::uuid;select is_test into test from public.sales_agreements where id=target;end if;
if test then new.subject='[TEST] '||new.subject;new.message='TEST CUSTOMER: simulation only; no real payment or advertising. '||new.message;end if;return new;end$$;
create trigger a_label_test_email before insert on sales_private.asset_notice_outbox for each row execute function sales_private.label_test_email();
revoke all on function sales_private.label_test_email() from public,anon,authenticated;
-- Test invoices do not consume the real business invoice-number sequence.
alter table public.sales_invoices alter column invoice_number drop identity;
create sequence public.sales_invoice_live_numbers;
create sequence public.sales_invoice_test_numbers increment by -1 minvalue -9223372036854775808 maxvalue -1 start -1;
select setval('public.sales_invoice_live_numbers',greatest(coalesce(max(invoice_number),0),1),coalesce(max(invoice_number),0)>0) from public.sales_invoices where not is_test;
create function sales_private.assign_invoice_number() returns trigger language plpgsql security definer set search_path='' as $$begin
if tg_op='INSERT' then new.invoice_number=nextval(case when new.is_test then 'public.sales_invoice_test_numbers' else 'public.sales_invoice_live_numbers' end::regclass);
elsif new.invoice_number is distinct from old.invoice_number then raise exception 'Invoice number is immutable';end if;return new;end$$;
create trigger b_assign_invoice_number before insert or update on public.sales_invoices for each row execute function sales_private.assign_invoice_number();
revoke all on sequence public.sales_invoice_live_numbers,public.sales_invoice_test_numbers from public,anon,authenticated;
revoke all on function sales_private.assign_invoice_number() from public,anon,authenticated;
create view public.sales_live_inventory_units with(security_invoker=true) as select * from public.sales_inventory_units where not is_test;
revoke all on public.sales_live_inventory_units from public,anon;
grant select on public.sales_live_inventory_units to authenticated;
commit;
