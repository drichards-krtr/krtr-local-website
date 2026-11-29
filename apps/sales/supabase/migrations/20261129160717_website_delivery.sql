-- Sales owns website eligibility; the CMS receives no Sales database credential.
begin;
create function sales_private.web_now() returns timestamptz language sql volatile set search_path='' as $$select clock_timestamp()$$;
revoke all on function sales_private.web_now() from public,anon,authenticated;
create table public.sales_web_withdrawals (
 agreement_id uuid not null references public.sales_agreements(id),line_id uuid not null,
 reason text not null check(char_length(btrim(reason)) between 1 and 2000),
 actor_id uuid not null references public.sales_profiles(id),created_at timestamptz not null default sales_private.web_now(),primary key(agreement_id,line_id)
);
create table sales_private.web_rotation (
 district_key text not null,product_code text not null,last_line uuid,primary key(district_key,product_code)
);
create table public.sales_web_deliveries (
 id uuid primary key default gen_random_uuid(),request_id uuid not null unique,district_key text not null,
 product_code text not null check(product_code in ('P01','P02','P03','P06','P07','P08','P09','P10','P11')),source text not null check(source in ('root','district')),
 agreement_id uuid references public.sales_agreements(id),line_id uuid,story_id uuid,run_on date not null,media_id uuid references public.sales_asset_media(id),payload jsonb,
 selected_at timestamptz not null default sales_private.web_now(),expires_at timestamptz not null default sales_private.web_now()+interval '24 hours',
 impression_at timestamptz,click_at timestamptz
);
create index sales_web_deliveries_report on public.sales_web_deliveries(agreement_id,run_on);
create table sales_private.web_refresh_queue(transaction_id bigint not null,organization_id uuid not null,primary key(transaction_id,organization_id));
create table sales_private.web_coverage_history (
 sequence bigint generated always as identity primary key,agreement_id uuid not null references public.sales_agreements(id),
 line_id uuid not null,district_key text not null,product_code text not null,run_on date not null,
 eligible_at timestamptz not null default sales_private.web_now(),payload jsonb
);
create index sales_web_coverage_history_lookup on sales_private.web_coverage_history(district_key,product_code,run_on,eligible_at desc,sequence desc);
create table public.sales_web_article_credits (
 story_id uuid primary key,district_key text not null,product_code text,published_at timestamptz not null,
 agreement_id uuid references public.sales_agreements(id),line_id uuid,media_id uuid references public.sales_asset_media(id),payload jsonb,
 recorded_at timestamptz not null default sales_private.web_now()
);
create table sales_private.web_tracking_baseline(singleton boolean primary key default true check(singleton),started_at timestamptz not null default sales_private.web_now());
insert into sales_private.web_tracking_baseline default values;

create function sales_private.web_material(p_agreement uuid,p_line uuid,p_on date,p_slot text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare g public.sales_agreements;result jsonb; material jsonb;media public.sales_asset_media;begin
select * into g from public.sales_agreements where id=p_agreement;
if not found or g.is_test or not exists(select 1 from public.sales_inventory_units where agreement_id=p_agreement and line_id=p_line and run_on=p_on) or exists(select 1 from public.sales_web_withdrawals where agreement_id=p_agreement and line_id=p_line) then return null;end if;
result=sales_private.creative_readiness(p_agreement,p_line,p_on);
-- NRCS acknowledgement applies to broadcast delivery, not independent article credit.
if exists(select 1 from jsonb_array_elements(result->'blocks') b where b->>'code'<>'nrcs_handoff' and b->'exception_id'='null'::jsonb) then return null;end if;
select value into material from jsonb_array_elements(result->'materials') where value->>'slot'=p_slot;
if material is null then return null;end if;
select * into media from public.sales_asset_media where id=(material->>'media_id')::uuid;
if not found then return null;end if;
return jsonb_build_object('media_id',media.id,'asset_id',material->'asset_id','asset_version',material->'version',
 'advertiser',g.snapshot->>'organization_name','destination_url',material->'content'->>'destination_url',
 'recognition',material->'content'->>'recognition','width',media.width,'height',media.height);
end$$;

create function public.sales_serve_web_ad(p_district text,p_product text,p_request uuid,p_source text) returns jsonb language plpgsql security definer set search_path='' as $$
declare day date=(sales_private.web_now() at time zone 'America/Chicago')::date;existing public.sales_web_deliveries;
 chosen record;cursor_line uuid;result public.sales_web_deliveries;begin
if p_district not in ('dlpc','vs','bc') or p_product not in ('P01','P02','P03','P06') or p_source not in ('root','district') or p_request is null then raise exception 'Invalid website placement';end if;
perform pg_advisory_xact_lock(hashtextextended('web-request:'||p_request::text,0));
select * into existing from public.sales_web_deliveries where request_id=p_request;
if found then
 if existing.district_key<>p_district or existing.product_code<>p_product or existing.source<>p_source then raise exception 'Website request identity changed';end if;
 if existing.run_on<>day or existing.expires_at<=sales_private.web_now() or existing.payload is null or sales_private.web_material(existing.agreement_id,existing.line_id,day,'web_banner') is distinct from existing.payload then return null;end if;
 return jsonb_build_object('delivery_id',existing.id,'expires_at',existing.expires_at,'material',existing.payload);end if;
perform pg_advisory_xact_lock(hashtextextended('web-rotation:'||p_district||':'||p_product,0));
insert into sales_private.web_rotation(district_key,product_code) values(p_district,p_product) on conflict do nothing;
select last_line into cursor_line from sales_private.web_rotation where district_key=p_district and product_code=p_product for update;
-- Cyclic order among currently eligible bookings. Lifetime metrics never schedule ads.
select u.agreement_id,u.line_id,m.payload into chosen from public.sales_inventory_units u
cross join lateral (select sales_private.web_material(u.agreement_id,u.line_id,day,'web_banner') payload) m
where u.district_key=p_district and u.product_code=p_product and u.run_on=day and u.state='booked' and not u.is_test and m.payload is not null
order by case when cursor_line is null or u.line_id>cursor_line then 0 else 1 end,u.line_id limit 1;
insert into public.sales_web_deliveries(request_id,district_key,product_code,source,agreement_id,line_id,run_on,media_id,payload)
values(p_request,p_district,p_product,p_source,chosen.agreement_id,chosen.line_id,day,(chosen.payload->>'media_id')::uuid,chosen.payload) returning * into result;
if result.payload is null then return null;end if;
update sales_private.web_rotation set last_line=result.line_id where district_key=p_district and product_code=p_product;
return jsonb_build_object('delivery_id',result.id,'expires_at',result.expires_at,'material',result.payload);
end$$;

create function public.sales_web_delivery(p_delivery uuid,p_event text default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare d public.sales_web_deliveries;day date=(sales_private.web_now() at time zone 'America/Chicago')::date;begin
if p_event is not null and p_event not in ('impression','click') then raise exception 'Unknown website event';end if;
select * into d from public.sales_web_deliveries where id=p_delivery for update;
if not found or d.expires_at<=sales_private.web_now() or d.run_on<>day or d.payload is null then return null;end if;
if d.story_id is not null then
 if not exists(select 1 from public.sales_web_article_credits c where c.story_id=d.story_id and c.payload=d.payload) then return null;end if;
elsif sales_private.web_material(d.agreement_id,d.line_id,day,'web_banner') is distinct from d.payload then return null;end if;
if p_event='impression' then update public.sales_web_deliveries set impression_at=coalesce(impression_at,sales_private.web_now()) where id=d.id;
elsif p_event='click' then update public.sales_web_deliveries set click_at=coalesce(click_at,sales_private.web_now()) where id=d.id;end if;
return jsonb_build_object('delivery_id',d.id,'story_id',d.story_id,'material',d.payload);end$$;

-- Deferred, transaction-deduplicated eligibility history preserves the exact state
-- at publication even if a durable CMS publication event is delivered later.
create function sales_private.refresh_web_coverage() returns trigger language plpgsql security definer set search_path='' as $$
begin
insert into sales_private.web_coverage_history(agreement_id,line_id,district_key,product_code,run_on,payload)
select u.agreement_id,u.line_id,u.district_key,u.product_code,u.run_on,sales_private.web_material(u.agreement_id,u.line_id,u.run_on,'coverage_logo')
from public.sales_inventory_units u where u.organization_id=new.organization_id and not u.is_test and u.product_code in ('P07','P08','P09','P10','P11');
delete from sales_private.web_refresh_queue where transaction_id=new.transaction_id and organization_id=new.organization_id;return null;end$$;
create constraint trigger sales_refresh_web_coverage after insert on sales_private.web_refresh_queue deferrable initially deferred for each row execute function sales_private.refresh_web_coverage();
create function sales_private.queue_web_refresh() returns trigger language plpgsql security definer set search_path='' as $$
declare rowdata jsonb=case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;org uuid;begin
if rowdata ? 'organization_id' then org=(rowdata->>'organization_id')::uuid;
elsif rowdata ? 'agreement_id' then select organization_id into org from public.sales_agreements where id=(rowdata->>'agreement_id')::uuid;
elsif rowdata ? 'asset_id' then select organization_id into org from public.sales_assets where id=(rowdata->>'asset_id')::uuid;end if;
if org is not null and not sales_private.organization_is_test(org) then insert into sales_private.web_refresh_queue values(txid_current(),org) on conflict do nothing;end if;return null;end$$;
do $$declare t text;begin foreach t in array array['sales_inventory_units','sales_invoices','sales_assets','sales_asset_intakes','sales_asset_versions','sales_asset_reviews','sales_creative_bindings','sales_web_withdrawals'] loop
execute format('create trigger sales_queue_web_refresh after insert or update or delete on public.%I for each row execute function sales_private.queue_web_refresh()',t);end loop;end$$;
insert into sales_private.web_refresh_queue select distinct txid_current(),organization_id from public.sales_inventory_units where not is_test on conflict do nothing;

create function public.sales_capture_article_credit(p_story uuid,p_district text,p_product text,p_published timestamptz) returns jsonb language plpgsql security definer set search_path='' as $$
declare old public.sales_web_article_credits;chosen record;begin
if p_story is null or p_district not in ('dlpc','vs','bc') or (p_product is not null and p_product not in ('P07','P08','P09','P10','P11')) or p_published is null or p_published>sales_private.web_now() then raise exception 'Invalid published article identity';end if;
perform pg_advisory_xact_lock(hashtextextended('web-credit:'||p_story::text,0));
select * into old from public.sales_web_article_credits where story_id=p_story;
if found then
 if old.district_key<>p_district or old.published_at<>p_published then raise exception 'Original article publication identity changed';end if;
 return case when old.payload is null then null else jsonb_build_object('story_id',old.story_id,'material',old.payload) end;end if;
select h.agreement_id,h.line_id,h.payload into chosen from (
 select distinct on (agreement_id,line_id) * from sales_private.web_coverage_history
 where district_key=p_district and product_code=p_product and run_on=(p_published at time zone 'America/Chicago')::date and eligible_at<=p_published
 order by agreement_id,line_id,eligible_at desc,sequence desc) h where h.payload is not null order by h.line_id limit 1;
insert into public.sales_web_article_credits(story_id,district_key,product_code,published_at,agreement_id,line_id,media_id,payload)
values(p_story,p_district,p_product,p_published,chosen.agreement_id,chosen.line_id,(chosen.payload->>'media_id')::uuid,chosen.payload);
return case when chosen.payload is null then null else jsonb_build_object('story_id',p_story,'material',chosen.payload) end;end$$;
create function public.sales_article_credit(p_story uuid) returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('story_id',story_id,'material',payload) from public.sales_web_article_credits where story_id=p_story and payload is not null$$;

create function public.sales_select_article_credit(p_story uuid,p_request uuid,p_source text) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.sales_web_article_credits;d public.sales_web_deliveries;begin
if p_request is null or p_source not in ('root','district') then raise exception 'Invalid article display request';end if;
perform pg_advisory_xact_lock(hashtextextended('web-request:'||p_request::text,0));
select * into c from public.sales_web_article_credits where story_id=p_story and payload is not null;if not found then return null;end if;
select * into d from public.sales_web_deliveries where request_id=p_request;
if found then
 if d.story_id is distinct from p_story or d.source<>p_source then raise exception 'Article display request identity changed';end if;
 if d.expires_at<=sales_private.web_now() then return null;end if;
else
 insert into public.sales_web_deliveries(request_id,district_key,product_code,source,agreement_id,line_id,story_id,run_on,media_id,payload)
 values(p_request,c.district_key,c.product_code,p_source,c.agreement_id,c.line_id,c.story_id,(sales_private.web_now() at time zone 'America/Chicago')::date,c.media_id,c.payload) returning * into d;end if;
return jsonb_build_object('delivery_id',d.id,'story_id',c.story_id,'expires_at',d.expires_at,'material',d.payload);end$$;
create function public.sales_withdraw_web_line(p_agreement uuid,p_line uuid,p_reason text,p_confirm boolean) returns void language plpgsql security definer set search_path='' as $$begin
if not sales_private.can_manage_agreement(p_agreement) or p_confirm is distinct from true then raise exception 'Scoped manager confirmation required';end if;
if sales_private.agreement_line(p_agreement,p_line) is null then raise exception 'Unknown purchased line';end if;
insert into public.sales_web_withdrawals values(p_agreement,p_line,btrim(p_reason),auth.uid(),sales_private.web_now()) on conflict do nothing;end$$;
create function public.sales_web_report(p_agreement uuid,p_from date,p_until date) returns jsonb language plpgsql stable security definer set search_path='' as $$declare started timestamptz;begin
if not sales_private.can_read_agreement(p_agreement) or p_from is null or p_until is null or p_until<p_from then raise exception 'Authorized agreement and valid report period required';end if;
select started_at into started from sales_private.web_tracking_baseline;
return (select jsonb_build_object('source','KRTR website','as_of',sales_private.web_now(),'from',p_from,'until',p_until,'can_withdraw',sales_private.can_manage_agreement(p_agreement),'tracking_started_at',started,
 'coverage',case when p_until<(started at time zone 'America/Chicago')::date then 'unavailable' when p_from<(started at time zone 'America/Chicago')::date then 'partial' else 'measured' end,
 'by_asset',(select coalesce(jsonb_agg(x),'[]') from (select product_code,source,payload->>'asset_id' as asset_id,count(*) as selections,count(impression_at) as impressions,count(click_at) as clicks from public.sales_web_deliveries where agreement_id=p_agreement and run_on between p_from and p_until group by product_code,source,payload->>'asset_id') x),'selections',count(*),'impressions',count(impression_at),'clicks',count(click_at),
 'definition','Selections are server choices. Impressions require image load and at least 50% visibility for one second in a foreground tab. Clicks are deduplicated validated redirects per selection; none are unique reach.')
from public.sales_web_deliveries where agreement_id=p_agreement and run_on between p_from and p_until);end$$;

do $$declare t text;begin foreach t in array array['sales_web_withdrawals','sales_web_deliveries','sales_web_article_credits'] loop
execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from public,anon,authenticated',t);execute format('grant select on public.%I to authenticated',t);end loop;
foreach t in array array['web_rotation','web_refresh_queue','web_coverage_history','web_tracking_baseline'] loop execute format('alter table sales_private.%I enable row level security',t);end loop;end$$;
create policy sales_web_withdrawals_read on public.sales_web_withdrawals for select to authenticated using(sales_private.can_read_agreement(agreement_id));
create policy sales_web_deliveries_read on public.sales_web_deliveries for select to authenticated using(sales_private.can_read_agreement(agreement_id));
create policy sales_web_credits_read on public.sales_web_article_credits for select to authenticated using(sales_private.can_read_agreement(agreement_id));
create trigger sales_web_withdrawals_audit after insert on public.sales_web_withdrawals for each row execute function sales_private.capture_audit();
do $$declare f record;begin
for f in select p.oid::regprocedure sig,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('sales_serve_web_ad','sales_web_delivery','sales_capture_article_credit','sales_article_credit','sales_select_article_credit','sales_withdraw_web_line','sales_web_report') loop
execute format('revoke all on function %s from public,anon,authenticated',f.sig);
execute format('grant execute on function %s to %I',f.sig,case when f.proname in ('sales_withdraw_web_line','sales_web_report') then 'authenticated' else 'service_role' end);end loop;
for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='sales_private' and p.proname in ('web_material','refresh_web_coverage','queue_web_refresh') loop execute format('revoke all on function %s from public,anon,authenticated',f.sig);end loop;end$$;
commit;
