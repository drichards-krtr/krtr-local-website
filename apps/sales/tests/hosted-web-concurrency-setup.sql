-- Ephemeral private verification fixture. Never visible to the website or Data API.
-- Run cleanup after verification: DROP SCHEMA sales_web_verification_20261129 CASCADE;
create schema sales_web_verification_20261129;
revoke all on schema sales_web_verification_20261129 from public,anon,authenticated;
create table sales_web_verification_20261129.deliveries(like public.sales_web_deliveries including defaults including constraints);
alter table sales_web_verification_20261129.deliveries add primary key(id),add unique(request_id);
create table sales_web_verification_20261129.rotation(like sales_private.web_rotation including all);
create table sales_web_verification_20261129.inventory(agreement_id uuid,line_id uuid,district_key text,product_code text,run_on date,state text,is_test boolean);
insert into sales_web_verification_20261129.inventory select gen_random_uuid(),gen_random_uuid(),'dlpc','P02',(clock_timestamp() at time zone 'America/Chicago')::date,'booked',false from generate_series(1,3);
alter table sales_web_verification_20261129.inventory enable row level security;
alter table sales_web_verification_20261129.deliveries enable row level security;
alter table sales_web_verification_20261129.rotation enable row level security;
create function sales_web_verification_20261129.material(p_agreement uuid,p_line uuid,p_on date,p_slot text) returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('asset_id',line_id,'media_id',line_id,'advertiser','PRIVATE concurrency fixture','destination_url','https://example.invalid') from sales_web_verification_20261129.inventory where agreement_id=p_agreement and line_id=p_line and run_on=p_on$$;
do $$declare f text;begin
f=pg_get_functiondef('public.sales_serve_web_ad(text,text,uuid,text)'::regprocedure);
f=replace(f,'public.sales_serve_web_ad','sales_web_verification_20261129.serve');
f=replace(f,'public.sales_web_deliveries','sales_web_verification_20261129.deliveries');
f=replace(f,'public.sales_inventory_units','sales_web_verification_20261129.inventory');
f=replace(f,'sales_private.web_rotation','sales_web_verification_20261129.rotation');
f=replace(f,'sales_private.web_material','sales_web_verification_20261129.material');
f=replace(f,'web-request:','verify-web-request:');f=replace(f,'web-rotation:','verify-web-rotation:');
execute f;end$$;
revoke all on function sales_web_verification_20261129.serve(text,text,uuid,text),sales_web_verification_20261129.material(uuid,uuid,date,text) from public,anon,authenticated,service_role;
