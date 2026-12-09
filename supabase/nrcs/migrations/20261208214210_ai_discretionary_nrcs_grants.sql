begin;
set local lock_timeout='5s';
CREATE OR REPLACE FUNCTION public.nrcs_manage_user(p_target uuid, p_expected bigint, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid();prior jsonb;after_state jsonb;profile public.nrcs_staff_profiles;identity public.nrcs_actor_identities;config public.nrcs_permission_profiles;new_role public.nrcs_staff_role;new_kind text;new_active boolean;new_enabled boolean;custom jsonb;entry record;grants text[];keys text[];begin
 perform pg_advisory_xact_lock(hashtextextended('nrcs-permission-administration',0));
 update nrcs_permissions_private.admin_guard set version=version+1 where singleton;
 if not nrcs_permissions_private.administrator() then raise exception 'Human Admin, current MFA and account-management permission required';end if;
 if public.nrcs_permission_scope('users.edit')=0 then raise exception 'User editing permission required';end if;
 select * into profile from public.nrcs_staff_profiles where id=p_target for update;if not found then raise exception 'Staff account not found';end if;
 select * into identity from public.nrcs_actor_identities where user_id=p_target;
 insert into public.nrcs_permission_profiles(user_id,revision) values(p_target,0) on conflict do nothing;
 select * into config from public.nrcs_permission_profiles where user_id=p_target for update;
 if config.revision<>p_expected then raise exception 'Permissions changed; reload before saving';end if;
 new_role:=(p->>'role')::public.nrcs_staff_role;new_kind:=p->>'kind';new_active:=(p->>'active')::boolean;new_enabled:=(p->>'enabled')::boolean;custom:=p->'overrides';
 if new_role is null or new_kind is null or new_kind not in('human','ai') or new_active is null or new_enabled is null or jsonb_typeof(custom) is distinct from 'object' or length(coalesce(p->>'reason','')) not between 3 and 2000 or length(coalesce(p->>'displayName',''))>120 then raise exception 'Complete account state and a change reason are required';end if;
 for entry in select key,value from jsonb_each(custom) loop
  if entry.value::text not in('0','1','2') or not exists(select 1 from public.nrcs_permission_catalog c where c.key=entry.key and (entry.value::text<>'1' or c.own_scope)) then raise exception 'Unknown permission or invalid scope';end if;
  if exists(select 1 from public.nrcs_permission_catalog c where c.key=entry.key and c.admin_only) and (new_kind<>'human' or new_role::text<>'admin') and entry.value::text<>'0' then raise exception 'Account/security administration is reserved for Human Admins';end if;
  if new_kind='ai' and entry.key like 'alerts.%' and entry.key<>'alerts.read' and entry.value::text<>'0' then raise exception 'Official Alerts is always read-only for AI accounts';end if;
 end loop;
 select array_agg(value) into keys from jsonb_array_elements_text(p->'districtKeys');
 if jsonb_typeof(p->'districtKeys') is distinct from 'array' or exists(select 1 from unnest(keys)k where not exists(select 1 from public.nrcs_districts where district_key=k)) then raise exception 'Invalid district assignment';end if;
 if profile.active and not new_active and public.nrcs_permission_scope('users.archive')=0 then raise exception 'Account deactivation permission required';end if;
 if exists(select 1 from public.nrcs_staff_districts where staff_id=p_target and not district_key=any(coalesce(keys,'{}'))) or exists(select 1 from unnest(keys)k where not exists(select 1 from public.nrcs_staff_districts where staff_id=p_target and district_key=k)) then
  if public.nrcs_permission_scope('districts.manage')=0 then raise exception 'District assignment permission required';end if;
 end if;
 if actor=p_target and actor='7336b2f6-bbfc-49a7-9f46-d5f23441a15e'::uuid and exists(select 1 from public.nrcs_staff_districts where staff_id=actor and not district_key=any(coalesce(keys,'{}'))) then raise exception 'Protected owner cannot remove own district access';end if;
 prior:=jsonb_build_object('profile',to_jsonb(profile),'identity',to_jsonb(identity),'permissions',to_jsonb(config),'districts',(select coalesce(jsonb_agg(district_key),'[]') from public.nrcs_staff_districts where staff_id=p_target));
 update public.nrcs_staff_profiles set role=new_role,active=new_active,display_name=nullif(trim(p->>'displayName'),'') where id=p_target;
 update public.nrcs_permission_profiles set overrides=custom,revision=revision+1,changed_by=actor,updated_at=now() where user_id=p_target;
 grants:=array(select case key when 'alerts.publish_krtr' then 'publish_krtr' when 'alerts.review' then 'review' end from jsonb_each(custom) where key in('alerts.publish_krtr','alerts.review') and value::text='2');
 insert into public.nrcs_actor_identities(user_id,kind,enabled,grants,changed_by) values(p_target,new_kind,new_enabled,grants,actor)
 on conflict(user_id) do update set kind=excluded.kind,enabled=excluded.enabled,grants=excluded.grants,changed_by=actor,changed_at=now();
 delete from public.nrcs_staff_districts where staff_id=p_target and not district_key=any(coalesce(keys,'{}'));
 insert into public.nrcs_staff_districts(staff_id,district_key) select p_target,k from unnest(keys)k on conflict do nothing;
 after_state:=jsonb_build_object('role',new_role,'kind',new_kind,'active',new_active,'enabled',new_enabled,'overrides',custom,'districts',to_jsonb(keys),'reason',p->>'reason','revision',config.revision+1);
 insert into public.nrcs_permission_changes(target_id,actor_id,before_state,after_state) values(p_target,actor,prior,after_state);
 if nrcs_permissions_private.full_admin_count()<1 then raise exception 'At least one full-access Human Admin must remain';end if;
 return after_state;
end $function$
;
CREATE OR REPLACE FUNCTION nrcs_permissions_private.scope(who uuid, k text, custom jsonb DEFAULT NULL::jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p public.nrcs_staff_profiles;i public.nrcs_actor_identities;c public.nrcs_permission_catalog;o jsonb;r text;n integer;d integer;begin
 select * into p from public.nrcs_staff_profiles where id=who;select * into i from public.nrcs_actor_identities where user_id=who;
 select * into c from public.nrcs_permission_catalog where key=k;
 if p.id is null or not p.active or coalesce(i.enabled,true)=false or c.key is null then return 0;end if;
 if exists(select 1 from auth.users where id=who and (deleted_at is not null or banned_until>now())) then return 0;end if;
 if c.admin_only and (i.kind is distinct from 'human' or p.role::text<>'admin') then return 0;end if;
 if k like 'alerts.%' and i.kind is distinct from 'human' and not(coalesce(i.kind='ai' and k='alerts.read',false)) then return 0;end if;
 r:=case when i.kind='human' then p.role::text else 'contributor' end;d:=coalesce((c.defaults->>r)::integer,0);
 if custom is null then select overrides into o from public.nrcs_permission_profiles where user_id=who;else o:=custom;end if;
 n:=coalesce((o->>k)::integer,d);if i.kind is distinct from 'human' and i.kind is distinct from 'ai' then n:=least(n,d);end if;
 return greatest(0,least(2,n));end $function$
;
commit;
