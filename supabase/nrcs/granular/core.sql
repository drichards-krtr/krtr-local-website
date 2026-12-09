begin;
set local lock_timeout='5s';
set local statement_timeout='90s';
create schema nrcs_permissions_private;
revoke all on schema nrcs_permissions_private from public,anon,authenticated,service_role;
create table nrcs_permissions_private.admin_guard(singleton boolean primary key check(singleton),version bigint not null default 0);
insert into nrcs_permissions_private.admin_guard values(true,0);
create table public.nrcs_permission_catalog(key text primary key,label text not null,group_name text not null,own_scope boolean not null,admin_only boolean not null,defaults jsonb not null);
alter table public.nrcs_permission_catalog enable row level security;
revoke all on public.nrcs_permission_catalog from public,anon,authenticated,service_role;
grant select on public.nrcs_permission_catalog to authenticated,service_role;
create policy permission_catalog_read on public.nrcs_permission_catalog for select to authenticated using(public.nrcs_current_role() is not null);
-- GENERATED_CATALOG
create table public.nrcs_permission_profiles(user_id uuid primary key references auth.users(id),overrides jsonb not null default '{}',revision bigint not null default 1,updated_at timestamptz not null default now(),changed_by uuid references auth.users(id),check(jsonb_typeof(overrides)='object'));
alter table public.nrcs_permission_profiles enable row level security;
revoke all on public.nrcs_permission_profiles from public,anon,authenticated,service_role;
grant select on public.nrcs_permission_profiles to authenticated,service_role;
create table public.nrcs_permission_changes(id bigint generated always as identity primary key,target_id uuid not null,actor_id uuid not null,before_state jsonb,after_state jsonb not null,created_at timestamptz not null default now());
alter table public.nrcs_permission_changes enable row level security;
revoke all on public.nrcs_permission_changes from public,anon,authenticated,service_role;
grant select on public.nrcs_permission_changes to authenticated,service_role;
insert into public.nrcs_permission_profiles(user_id,overrides,changed_by)
select p.id,coalesce((select jsonb_object_agg('alerts.'||g,2) from unnest(i.grants)g where g in('publish_krtr','review') and not(g='review' and p.role::text='admin')),'{}'),i.changed_by
from public.nrcs_staff_profiles p left join public.nrcs_actor_identities i on i.user_id=p.id;

create function nrcs_permissions_private.scope(who uuid,k text,custom jsonb default null) returns integer language plpgsql stable security definer set search_path='' as $$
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
 return greatest(0,least(2,n));end $$;
create function nrcs_permissions_private.explicit(who uuid,k text) returns boolean language sql stable security definer set search_path='' as $$select coalesce((select overrides ? k from public.nrcs_permission_profiles where user_id=who),false)$$;
create function public.nrcs_permission_scope(p_key text) returns integer language sql stable security definer set search_path='' as $$select case when public.nrcs_current_role() is null then 0 else nrcs_permissions_private.scope(auth.uid(),p_key) end$$;
create function public.nrcs_has_permission(p_key text,p_owner uuid default null,p_district text default null) returns boolean language sql stable security definer set search_path='' as $$
 select public.nrcs_current_role() is not null and (p_district is null or public.nrcs_can_access_district(p_district)) and (public.nrcs_permission_scope(p_key)=2 or public.nrcs_permission_scope(p_key)=1 and p_owner=auth.uid())$$;
create function public.nrcs_permission_context() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('overrides',coalesce((select overrides from public.nrcs_permission_profiles where user_id=auth.uid()),'{}'),'revision',coalesce((select revision from public.nrcs_permission_profiles where user_id=auth.uid()),0),'permissions',coalesce((select jsonb_object_agg(key,public.nrcs_permission_scope(key)) from public.nrcs_permission_catalog),'{}'))$$;
create function nrcs_permissions_private.administrator() returns boolean language sql stable security definer set search_path='' as $$
 select public.nrcs_current_role()='admin' and exists(select 1 from public.nrcs_actor_identities where user_id=auth.uid() and kind='human' and enabled) and official_alerts_private.human() and public.nrcs_permission_scope('users.manage')=2 and public.nrcs_permission_scope('users.read')>0$$;
create function public.nrcs_permission_admin_check() returns boolean language sql stable security definer set search_path='' as $$select nrcs_permissions_private.administrator()$$;
create policy permission_profiles_read on public.nrcs_permission_profiles for select to authenticated using(user_id=auth.uid() or public.nrcs_permission_scope('users.read')=2);
create policy permission_changes_read on public.nrcs_permission_changes for select to authenticated using(nrcs_permissions_private.administrator());
-- Policy helper wrappers execute as definer; private schema is never exposed.
grant usage on schema nrcs_permissions_private to authenticated;
grant execute on function nrcs_permissions_private.administrator() to authenticated;

create function nrcs_permissions_private.full_admin_count(excluded uuid default null) returns integer language sql stable security definer set search_path='' as $$
 select count(*)::integer from public.nrcs_staff_profiles p join public.nrcs_actor_identities i on i.user_id=p.id join auth.users u on u.id=p.id
 where p.id is distinct from excluded and p.active and p.role::text='admin' and i.kind='human' and i.enabled and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
 and nrcs_permissions_private.scope(p.id,'alerts.publish_krtr')=2
 and not exists(select 1 from public.nrcs_permission_catalog c where (c.defaults->>'admin')::integer>0 and nrcs_permissions_private.scope(p.id,c.key)<(c.defaults->>'admin')::integer)$$;
create function nrcs_permissions_private.lock_accounts() returns trigger language plpgsql security definer set search_path='' as $$
declare target uuid;before_row jsonb;after_row jsonb;begin
 perform pg_advisory_xact_lock(hashtextextended('nrcs-permission-administration',0));
 update nrcs_permissions_private.admin_guard set version=version+1 where singleton;
 if TG_OP<>'INSERT' then before_row:=to_jsonb(old);end if;if TG_OP<>'DELETE' then after_row:=to_jsonb(new);end if;
 target:=coalesce((after_row->>'user_id')::uuid,(after_row->>'staff_id')::uuid,(after_row->>'id')::uuid,(before_row->>'user_id')::uuid,(before_row->>'staff_id')::uuid,(before_row->>'id')::uuid);
 if target='7336b2f6-bbfc-49a7-9f46-d5f23441a15e'::uuid and auth.uid()=target then
  if TG_OP='DELETE' then raise exception 'Protected owner cannot self-deactivate or remove access';end if;
  if TG_TABLE_NAME='nrcs_staff_profiles' and (not (after_row->>'active')::boolean or after_row->>'role'<>'admin') then raise exception 'Protected owner cannot self-downgrade or self-deactivate';end if;
  if TG_TABLE_NAME='nrcs_actor_identities' and (after_row->>'kind'<>'human' or not (after_row->>'enabled')::boolean or not coalesce(before_row->'grants','[]')<@coalesce(after_row->'grants','[]')) then raise exception 'Protected owner cannot reduce identity authority';end if;
  if TG_TABLE_NAME='nrcs_permission_profiles' and exists(select 1 from public.nrcs_permission_catalog c where nrcs_permissions_private.scope(target,c.key,after_row->'overrides')<nrcs_permissions_private.scope(target,c.key,before_row->'overrides')) then raise exception 'Protected owner cannot reduce permissions or reset away a grant';end if;
 end if;
 if TG_OP='DELETE' then return old;else return new;end if;
end $$;
create function nrcs_permissions_private.require_full_admin() returns trigger language plpgsql security definer set search_path='' as $$begin
 if nrcs_permissions_private.full_admin_count()<1 then raise exception 'At least one active Human Admin with full access and KRTR publishing must remain';end if;return null;end $$;
do $$declare t text;begin
 foreach t in array array['nrcs_staff_profiles','nrcs_actor_identities','nrcs_staff_districts','nrcs_permission_profiles'] loop
 execute format('create trigger nrcs_account_safety_lock before insert or update or delete on public.%I for each row execute function nrcs_permissions_private.lock_accounts()',t);
 execute format('create constraint trigger nrcs_full_admin_invariant after insert or update or delete on public.%I deferrable initially deferred for each row execute function nrcs_permissions_private.require_full_admin()',t);
 end loop;
end $$;
create function nrcs_permissions_private.auth_safety_lock() returns trigger language plpgsql security definer set search_path='' as $$begin
 if TG_OP='DELETE' or new.deleted_at is not null or new.banned_until>now() then
  perform pg_advisory_xact_lock(hashtextextended('nrcs-permission-administration',0));
  update nrcs_permissions_private.admin_guard set version=version+1 where singleton;
  if old.id='7336b2f6-bbfc-49a7-9f46-d5f23441a15e'::uuid and auth.uid()=old.id then raise exception 'Protected owner cannot self-deactivate';end if;
  if nrcs_permissions_private.full_admin_count(old.id)<1 then raise exception 'Cannot disable/delete the last full-access Human Admin';end if;
 end if;if TG_OP='DELETE' then return old;else return new;end if;end $$;
create trigger nrcs_auth_account_safety before update of banned_until,deleted_at or delete on auth.users for each row execute function nrcs_permissions_private.auth_safety_lock();
create function nrcs_permissions_private.immutable_audit() returns trigger language plpgsql set search_path='' as $$begin raise exception 'Permission change history is immutable';end $$;
create trigger permission_changes_immutable before update or delete or truncate on public.nrcs_permission_changes for each statement execute function nrcs_permissions_private.immutable_audit();
create function nrcs_permissions_private.audit_account_change() returns trigger language plpgsql security definer set search_path='' as $$
declare b jsonb;a jsonb;target uuid;begin
 if TG_OP<>'INSERT' then b:=to_jsonb(old);end if;if TG_OP<>'DELETE' then a:=to_jsonb(new);end if;
 target:=coalesce((a->>'user_id')::uuid,(a->>'staff_id')::uuid,(a->>'id')::uuid,(b->>'user_id')::uuid,(b->>'staff_id')::uuid,(b->>'id')::uuid);
 if TG_TABLE_SCHEMA='auth' then
  b:=jsonb_build_object('banned_until',b->'banned_until','deleted_at',b->'deleted_at');a:=jsonb_build_object('banned_until',a->'banned_until','deleted_at',a->'deleted_at');
 elsif TG_TABLE_NAME='nrcs_staff_profiles' then
  b:=jsonb_build_object('role',b->'role','active',b->'active');a:=jsonb_build_object('role',a->'role','active',a->'active');
 elsif TG_TABLE_NAME='nrcs_permission_profiles' then b:=b->'overrides';a:=a->'overrides';end if;
 if a is distinct from b or TG_OP='DELETE' then
  insert into public.nrcs_permission_changes(target_id,actor_id,before_state,after_state) values(target,coalesce(auth.uid(),'00000000-0000-0000-0000-000000000000'),b,jsonb_build_object('reason','Account access updated','source',TG_TABLE_SCHEMA||'.'||TG_TABLE_NAME,'operation',TG_OP,'state',a));
 end if;if TG_OP='DELETE' then return old;else return new;end if;end $$;
do $$declare t text;begin foreach t in array array['nrcs_staff_profiles','nrcs_actor_identities','nrcs_staff_districts','nrcs_permission_profiles'] loop
 execute format('create trigger nrcs_access_change_audit after insert or update or delete on public.%I for each row execute function nrcs_permissions_private.audit_account_change()',t);end loop;end $$;
create trigger nrcs_auth_access_audit after update of banned_until,deleted_at or delete on auth.users for each row execute function nrcs_permissions_private.audit_account_change();
insert into public.nrcs_permission_changes(target_id,actor_id,after_state) select user_id,'00000000-0000-0000-0000-000000000000',jsonb_build_object('reason','Initial permission baseline; existing roles and grants preserved','overrides',overrides) from public.nrcs_permission_profiles;

create function public.nrcs_manage_user(p_target uuid,p_expected bigint,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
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
end $$;
create function public.nrcs_user_permission_state(p_target uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$begin
 if not nrcs_permissions_private.administrator() then raise exception 'Human Admin with verified MFA required';end if;
 if not exists(select 1 from public.nrcs_staff_profiles where id=p_target) then raise exception 'Staff account not found';end if;
 return jsonb_build_object('profile',(select to_jsonb(p) from public.nrcs_staff_profiles p where id=p_target),'identity',(select to_jsonb(i) from public.nrcs_actor_identities i where user_id=p_target),'config',coalesce((select to_jsonb(c) from public.nrcs_permission_profiles c where user_id=p_target),jsonb_build_object('revision',0,'overrides','{}'::jsonb)),'districts',(select coalesce(jsonb_agg(to_jsonb(d) order by district_key),'[]') from public.nrcs_districts d),'assignedDistricts',(select coalesce(jsonb_agg(district_key),'[]') from public.nrcs_staff_districts where staff_id=p_target),'permissions',(select jsonb_object_agg(key,nrcs_permissions_private.scope(p_target,key)) from public.nrcs_permission_catalog),'fullAdmins',nrcs_permissions_private.full_admin_count(),'viewerId',auth.uid(),'audit',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from(select id,actor_id,created_at,after_state from public.nrcs_permission_changes where target_id=p_target order by id desc limit 20)a));
end $$;
revoke insert,update,delete,truncate on public.nrcs_staff_profiles,public.nrcs_staff_districts,public.nrcs_actor_identities from anon,authenticated,service_role;
create policy user_directory_read_limit on public.nrcs_staff_profiles as restrictive for select to authenticated using(id=auth.uid() or public.nrcs_permission_scope('users.read')=2);
create policy user_directory_read_grant on public.nrcs_staff_profiles for select to authenticated using(public.nrcs_permission_scope('users.read')=2);
create policy user_district_directory_limit on public.nrcs_staff_districts as restrictive for select to authenticated using(staff_id=auth.uid() or public.nrcs_permission_scope('users.read')=2);
create policy user_district_directory_grant on public.nrcs_staff_districts for select to authenticated using(public.nrcs_permission_scope('users.read')=2);
drop policy actor_read on public.nrcs_actor_identities;
create policy actor_read on public.nrcs_actor_identities for select to authenticated using(user_id=auth.uid() or public.nrcs_permission_scope('users.read')=2);
revoke all on function public.nrcs_permission_scope(text),public.nrcs_has_permission(text,uuid,text),public.nrcs_permission_context(),public.nrcs_manage_user(uuid,bigint,jsonb),public.nrcs_user_permission_state(uuid),public.nrcs_permission_admin_check() from public,anon;
grant execute on function public.nrcs_permission_scope(text),public.nrcs_has_permission(text,uuid,text),public.nrcs_permission_context(),public.nrcs_manage_user(uuid,bigint,jsonb),public.nrcs_user_permission_state(uuid),public.nrcs_permission_admin_check() to authenticated;
-- GENERATED_ENFORCEMENT
revoke all on all functions in schema nrcs_permissions_private from public,anon,authenticated,service_role;
grant execute on function nrcs_permissions_private.administrator() to authenticated;
grant execute on function nrcs_permissions_private.output_story_write(uuid) to authenticated;
do $$begin if nrcs_permissions_private.full_admin_count()<1 then raise exception 'Verified full-access Human Admin baseline required before activation';end if;end $$;
commit;
