begin;
create or replace function public.chamber_public_catalog() returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('accounts',coalesce((select jsonb_agg(a order by a.name,a.id) from (select id,name,city,active from public.chamber_accounts) a),'[]'::jsonb),
 'coverage',coalesce((select jsonb_agg(c) from (select chamber_id,district_key,coalesce(active and (not sales_managed or ((service_from::timestamp at time zone 'America/Chicago')<=now() and service_until>now())),false) as active from public.chamber_district_coverage) c),'[]'::jsonb))
$$;
commit;
