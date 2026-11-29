begin;
create or replace function public.sales_authorize_chamber_link(p_org uuid,p_districts text[]) returns boolean
language sql stable security definer set search_path='' as $$
 select sales_private.can_read_staff_customer(p_org) and not sales_private.organization_is_test(p_org)
 and sales_private.can_manage_scope(p_districts) and cardinality(p_districts)>0
$$;
commit;
