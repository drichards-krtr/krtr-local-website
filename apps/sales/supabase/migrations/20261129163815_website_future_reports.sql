-- Report future dates as unmeasured, even when no selections exist.
begin;
create or replace function public.sales_web_report(p_agreement uuid,p_from date,p_until date) returns jsonb language plpgsql stable security definer set search_path='' as $$declare started timestamptz;begin
if not sales_private.can_read_agreement(p_agreement) or p_from is null or p_until is null or p_until<p_from then raise exception 'Authorized agreement and valid report period required';end if;
select started_at into started from sales_private.web_tracking_baseline;
return (select jsonb_build_object('source','KRTR website','as_of',sales_private.web_now(),'from',p_from,'until',p_until,'can_withdraw',sales_private.can_manage_agreement(p_agreement),'tracking_started_at',started,
 'coverage',case when p_from>(sales_private.web_now() at time zone 'America/Chicago')::date then 'unavailable' when ((p_until+1)::timestamp at time zone 'America/Chicago')<=started then 'unavailable' when (p_from::timestamp at time zone 'America/Chicago')<started or p_until>(sales_private.web_now() at time zone 'America/Chicago')::date then 'partial' else 'measured' end,
 'by_asset',(select coalesce(jsonb_agg(x),'[]') from (select product_code,source,payload->>'asset_id' as asset_id,count(*) as selections,count(impression_at) as impressions,count(click_at) as clicks from public.sales_web_deliveries where agreement_id=p_agreement and run_on between p_from and p_until group by product_code,source,payload->>'asset_id') x),'selections',count(*),'impressions',count(impression_at),'clicks',count(click_at),
 'definition','Selections are server choices. Impressions require image load and at least 50% visibility for one second in a foreground tab. Clicks are deduplicated validated redirects per selection; none are unique reach.')
from public.sales_web_deliveries where agreement_id=p_agreement and run_on between p_from and p_until);end$$;
commit;
