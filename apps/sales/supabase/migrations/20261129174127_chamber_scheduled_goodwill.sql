-- Provision future goodwill now; CMS enforces both Central start and expiry even if a scheduled refresh is delayed.
begin;
create or replace function public.sales_chamber_sync_snapshot() returns jsonb language plpgsql security definer set search_path='' as $$
declare today date=(sales_private.web_now() at time zone 'America/Chicago')::date;month date=date_trunc('month',sales_private.web_now() at time zone 'America/Chicago')::date;version bigint;result jsonb;begin
 version=nextval('sales_private.chamber_sync_version');
 with targets as (
 select c.chamber_id,unnest(a.district_keys) district from public.sales_chamber_contracts c join public.sales_agreements a on a.id=c.agreement_id where not c.is_test
 union select chamber_id,district_key from public.sales_chamber_goodwill
 union select l.chamber_id,d.district_key from public.sales_chamber_links l join public.sales_organization_districts d on d.organization_id=l.organization_id where not l.is_test), eligible as (
 select t.*,greatest(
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
commit;
