-- Run once in the Sales database after destination verification.
-- Idempotent: reruns never overwrite subsequent administrator edits.
begin;
insert into public.sales_tracking_campaigns
 (name,slug,description,campaign_type,ownership,status,created_by)
select 'KRTR Local Community Flyers','flyer',
 'Printed promotional flyers distributed throughout La Porte City, Dysart and the surrounding Union Community School District area to increase awareness of KRTR Local and grow its digital audience.',
 'community_flyers','internal','active',user_id
from public.sales_owner order by user_id limit 1
on conflict(slug) do nothing;
insert into public.sales_tracking_links
 (campaign_id,name,slug,destination_url,destination_type,utm,active,activated_at,created_by)
select c.id,v.name,v.slug,v.url,v.kind,v.utm::jsonb,true,now(),c.created_by
from public.sales_tracking_campaigns c cross join (values
 ('Website','web','https://krtrlocal.tv/','website','{"utm_source":"community_flyer","utm_medium":"qr","utm_campaign":"audience_growth","utm_content":"website"}'),
 ('Facebook','fb','https://www.facebook.com/KRTRLocal','facebook','{}'),
 ('Instagram','ig','https://www.instagram.com/krtr_local/','instagram','{}'),
 ('TikTok','tt','https://www.tiktok.com/@krtr.local','tiktok','{}')
) v(name,slug,url,kind,utm)
where c.slug='flyer' and c.ownership='internal'
on conflict(campaign_id,slug) do nothing;
commit;
