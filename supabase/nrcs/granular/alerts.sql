create or replace function official_alerts_private.staff_permission(p text) returns boolean language sql stable security definer set search_path='' as $$
 select official_alerts_private.human() and public.nrcs_permission_scope('alerts.read')>0 and public.nrcs_permission_scope('alerts.'||p)>0$$;
create or replace function public.nrcs_current_role() returns public.nrcs_staff_role language sql stable security definer set search_path='' as $$
 select case when i.kind is distinct from 'human' then 'contributor'::public.nrcs_staff_role else p.role end
 from public.nrcs_staff_profiles p left join public.nrcs_actor_identities i on i.user_id=p.id join auth.users u on u.id=p.id
 join auth.sessions s on s.user_id=p.id and s.id=nullif(auth.jwt()->>'session_id','')::uuid
 where p.id=auth.uid() and p.active and coalesce(i.enabled,true) and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and s.created_at>coalesce(i.revoked_before,'-infinity'::timestamptz) and (s.not_after is null or s.not_after>now()) limit 1$$;
create or replace function official_alerts_private.actor() returns uuid language sql stable security definer set search_path='' as $$
 select i.user_id from public.nrcs_actor_identities i join auth.users u on u.id=i.user_id join auth.sessions s on s.user_id=i.user_id
 where i.user_id=auth.uid() and i.enabled and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and s.id=nullif(auth.jwt()->>'session_id','')::uuid and s.created_at>i.revoked_before and (s.not_after is null or s.not_after>now()) limit 1$$;
create or replace function public.nrcs_can_access_district(requested_district_key text) returns boolean language sql stable security definer set search_path='' as $$
 select public.nrcs_current_role() is not null and exists(select 1 from public.nrcs_districts d where d.district_key=lower(trim(requested_district_key)) and d.enabled and (
 nrcs_permissions_private.scope(auth.uid(),'districts.all')=2 or exists(select 1 from public.nrcs_staff_districts where staff_id=auth.uid() and district_key=d.district_key)))$$;

create or replace function public.nrcs_current_district_keys() returns setof text language sql stable security definer set search_path='' as $$select d.district_key from public.nrcs_districts d where public.nrcs_can_access_district(d.district_key) order by case when d.district_key='dlpc' then 0 else 1 end,d.display_name$$;
