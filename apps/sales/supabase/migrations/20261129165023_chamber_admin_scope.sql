begin;
-- Uses the caller's current database permissions, never browser role claims.
create function public.sales_chamber_admin_scope() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('owner',sales_private.is_owner(),'districts',
 coalesce((select jsonb_agg(d.district_key order by d.district_key)
 from public.sales_districts d where d.active and sales_private.can_manage_district(d.district_key)),'[]'::jsonb))
$$;
revoke all on function public.sales_chamber_admin_scope() from public,anon;
grant execute on function public.sales_chamber_admin_scope() to authenticated;
commit;
