begin;
set local lock_timeout='5s';
create schema if not exists official_alerts_private;
revoke all on schema official_alerts_private from public,anon,authenticated;

-- No automatic human classification. Bootstrap the publisher through an audited
-- deployment operation with a verified auth UUID; never infer identity from email.
create table public.nrcs_actor_identities (
 user_id uuid primary key references auth.users(id), kind text not null check(kind in ('human','ai')),
 enabled boolean not null default true, revoked_before timestamptz not null default '-infinity',
 grants text[] not null default '{}', changed_at timestamptz not null default now(), changed_by uuid references auth.users(id)
);
create table public.official_alert_settings (
 singleton boolean primary key default true check(singleton), enabled boolean not null default false,
 agreement_version integer not null default 1, agreement text not null,
 manager_responsibility text not null default 'Invite only appropriately authorized representatives and promptly disable access when authorization ends.'
);
insert into public.official_alert_settings(singleton,agreement) values(true,
 'By accepting responsibility for managing your organization''s KRTR Local Official Alerts access, you acknowledge that KRTR Local may review published alerts for accuracy and appropriateness, but your organization remains responsible for ensuring that its alerts are accurate, timely, and properly authorized. Abuse, excessive or inappropriate use, or publication of misleading information may result in the suspension or deactivation of individual users or your organization''s access to the Official Alerts platform.');
create table public.official_alert_types (
 id text primary key,category_id text not null,category_name text not null,name text not null,
 active boolean not null default true,requires_review boolean not null default false
);
create table public.official_alert_organizations (
 id uuid primary key default gen_random_uuid(), term_id uuid not null unique references public.taxonomy_terms(id),
 district_key text not null references public.nrcs_districts(district_key),
 status text not null default 'inactive' check(status in ('inactive','active','suspended','deactivated')),
 allowed_types text[] not null default '{}', critical_enabled boolean not null default false,
 is_krtr boolean not null default false, suspension_reason text, updated_at timestamptz not null default now()
);
create unique index official_alert_one_krtr on public.official_alert_organizations(is_krtr) where is_krtr;
create table public.official_alert_memberships (
 organization_id uuid not null references public.official_alert_organizations(id), user_id uuid not null references auth.users(id),
 role text not null check(role in ('manager','authorized_representative')),
 status text not null default 'active' check(status in ('active','organization_disabled','krtr_suspended')),
 allowed_types text[] not null default '{}', critical_enabled boolean not null default false,
 revoked_before timestamptz not null default '-infinity', primary key(organization_id,user_id)
);
create table public.official_alert_agreement_acceptances (
 user_id uuid not null references auth.users(id),organization_id uuid not null references public.official_alert_organizations(id),
 version integer not null,accepted_at timestamptz not null default now(),primary key(user_id,organization_id,version)
);
create table public.official_alert_invitations (
 id uuid primary key default gen_random_uuid(),organization_id uuid not null references public.official_alert_organizations(id),
 email text not null,token_hash text not null unique,role text not null check(role in ('manager','authorized_representative')),
 allowed_types text[] not null,critical_enabled boolean not null default false,created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),expires_at timestamptz not null default now()+interval '48 hours',accepted_at timestamptz
);
alter table public.official_alert_invitations enable row level security;
revoke all on public.official_alert_invitations from anon,authenticated;
grant all on public.official_alert_invitations to service_role;
create table public.official_alert_records (
 id uuid primary key default gen_random_uuid(),organization_id uuid not null references public.official_alert_organizations(id),
 revision integer not null default 0,public_revision integer,
 status text not null default 'draft' check(status in ('draft','pending_review','scheduled','active','resolved','expired','retracted','archived')),
 proposed jsonb,created_by uuid not null references auth.users(id),scheduled_by uuid references auth.users(id),
 scheduled_at timestamptz,scheduled_session uuid,approved_by uuid references auth.users(id),updated_at timestamptz not null default now()
);
create table public.official_alert_revisions (
 alert_id uuid not null references public.official_alert_records(id),revision integer not null,
 snapshot jsonb not null,change_kind text not null,reason text not null,actor_id uuid references auth.users(id),
 created_at timestamptz not null default now(),primary key(alert_id,revision)
);
create table public.official_alert_audit (
 id bigint generated always as identity primary key,actor_id uuid references auth.users(id),action text not null,
 organization_id uuid references public.official_alert_organizations(id),alert_id uuid references public.official_alert_records(id),
 detail jsonb not null default '{}',created_at timestamptz not null default now()
);
create table public.official_alert_outbox (
 id uuid primary key default gen_random_uuid(),alert_id uuid not null,revision integer not null,
 snapshot jsonb not null,change_kind text not null,underlying_change_id uuid not null default gen_random_uuid(),
 state text not null default 'pending' check(state in ('pending','sending','received','failed')),
 attempts integer not null default 0,due_at timestamptz not null default now(),lease_token uuid,lease_until timestamptz,last_error text,
 foreign key(alert_id,revision) references public.official_alert_revisions(alert_id,revision),unique(alert_id,revision)
);
create index official_membership_user on public.official_alert_memberships(user_id,status);
create index official_records_organization on public.official_alert_records(organization_id,updated_at desc,id);
create index official_records_scheduled on public.official_alert_records(scheduled_at) where status='scheduled';
create index official_audit_actor_time on public.official_alert_audit(actor_id,created_at desc);
create index official_outbox_due on public.official_alert_outbox(state,due_at);
create index official_outbox_lease on public.official_alert_outbox(lease_until) where state='sending';

-- Private authorization helpers read trusted tables; no user-editable metadata.
create function official_alerts_private.actor() returns uuid language sql stable security definer set search_path='' as $$
 select i.user_id from public.nrcs_actor_identities i join auth.sessions s on s.user_id=i.user_id
 where i.user_id=auth.uid() and i.enabled and s.id=nullif(auth.jwt()->>'session_id','')::uuid
 and s.created_at>i.revoked_before and (s.not_after is null or s.not_after>now()) limit 1
$$;
create function official_alerts_private.human() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.nrcs_actor_identities i where i.user_id=official_alerts_private.actor() and i.kind='human')
 and coalesce(auth.jwt()->>'aal','')='aal2'
 and exists(select 1 from auth.sessions where id=nullif(auth.jwt()->>'session_id','')::uuid and user_id=auth.uid() and aal::text='aal2')
$$;
create function official_alerts_private.staff_role() returns text language sql stable security definer set search_path='' as $$
 select p.role::text from public.nrcs_staff_profiles p where p.id=official_alerts_private.actor() and p.active
$$;
create function official_alerts_private.staff_permission(p text) returns boolean language plpgsql stable security definer set search_path='' as $$
declare r text:=official_alerts_private.staff_role();begin
 if not official_alerts_private.human() or r is null then return false;end if;
 if p='draft' then return true;end if;
 if p='administer' then return r='admin';end if;
 if p='publish_krtr' then return r in ('admin','editor') and exists(select 1 from public.nrcs_actor_identities where user_id=auth.uid() and 'publish_krtr'=any(grants));end if;
 if p='review' then return r='admin' or r='editor' and exists(select 1 from public.nrcs_actor_identities where user_id=auth.uid() and 'review'=any(grants));end if;
 if p='diagnostics' then return r in ('admin','editor','producer');end if;
 return r in ('admin','editor');
end $$;
create function official_alerts_private.can_read(o uuid,published boolean default false) returns boolean language sql stable security definer set search_path='' as $$
 select official_alerts_private.actor() is not null and (
 exists(select 1 from public.official_alert_organizations g where g.id=o and public.nrcs_can_access_district(g.district_key)
  and (official_alerts_private.staff_role() in ('admin','editor','producer') or published and official_alerts_private.staff_role()='contributor'))
 or exists(select 1 from public.official_alert_memberships m join public.official_alert_organizations g on g.id=m.organization_id
  join auth.sessions s on s.id=nullif(auth.jwt()->>'session_id','')::uuid and s.created_at>m.revoked_before
  where m.organization_id=o and m.user_id=auth.uid() and m.status='active' and g.status='active'))
$$;
create function official_alerts_private.can_publish(o uuid,t text,p text) returns boolean language sql stable security definer set search_path='' as $$
 select official_alerts_private.human() and exists(
 select 1 from public.official_alert_organizations g join public.official_alert_types typ on typ.id=t
 where g.id=o and g.status='active' and typ.active and t=any(g.allowed_types) and (
  g.is_krtr and official_alerts_private.staff_permission('publish_krtr') and public.nrcs_can_access_district(g.district_key)
  or not g.is_krtr and exists(select 1 from public.official_alert_memberships m join auth.sessions s on s.id=nullif(auth.jwt()->>'session_id','')::uuid
   where m.organization_id=o and m.user_id=auth.uid() and m.status='active' and s.created_at>m.revoked_before and t=any(m.allowed_types)
   and (p<>'critical' or g.critical_enabled and m.critical_enabled)))
 )
$$;

do $$declare t text;begin foreach t in array array['nrcs_actor_identities','official_alert_settings','official_alert_types','official_alert_organizations','official_alert_memberships','official_alert_agreement_acceptances','official_alert_records','official_alert_revisions','official_alert_audit','official_alert_outbox'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon,authenticated',t);
 execute format('grant all on public.%I to service_role',t);
end loop;end $$;
grant select on public.nrcs_actor_identities,public.official_alert_settings,public.official_alert_types,public.official_alert_organizations,public.official_alert_memberships,public.official_alert_agreement_acceptances,public.official_alert_records,public.official_alert_revisions,public.official_alert_audit to authenticated;
grant all on all tables in schema official_alerts_private to service_role;
grant usage on schema official_alerts_private to authenticated,service_role;
revoke all on all functions in schema official_alerts_private from public,anon,authenticated;
grant execute on function official_alerts_private.actor(),official_alerts_private.human(),official_alerts_private.staff_role(),official_alerts_private.staff_permission(text),official_alerts_private.can_read(uuid,boolean),official_alerts_private.can_publish(uuid,text,text) to authenticated;
create policy actor_read on public.nrcs_actor_identities for select to authenticated using(user_id=auth.uid() or official_alerts_private.staff_permission('administer'));
create policy settings_read on public.official_alert_settings for select to authenticated using(official_alerts_private.actor() is not null);
create policy types_read on public.official_alert_types for select to authenticated using(official_alerts_private.actor() is not null);
create policy organizations_read on public.official_alert_organizations for select to authenticated using(official_alerts_private.can_read(id,true) or official_alerts_private.staff_permission('administer'));
create policy membership_read on public.official_alert_memberships for select to authenticated using(user_id=auth.uid() or official_alerts_private.staff_permission('administer') or exists(select 1 from public.official_alert_memberships mine where false));
-- Manager membership listing is through the narrowly scoped context RPC below;
-- avoid self-referential RLS policies.
drop policy membership_read on public.official_alert_memberships;
create policy membership_read on public.official_alert_memberships for select to authenticated using(user_id=auth.uid() or official_alerts_private.staff_permission('administer'));
create policy acceptance_read on public.official_alert_agreement_acceptances for select to authenticated using(user_id=auth.uid() or official_alerts_private.staff_permission('administer'));
create policy records_read on public.official_alert_records for select to authenticated using(official_alerts_private.can_read(organization_id,public_revision is not null) and official_alerts_private.staff_role() is distinct from 'contributor' or created_by=official_alerts_private.actor());
create policy revisions_read on public.official_alert_revisions for select to authenticated using(exists(select 1 from public.official_alert_records a where a.id=alert_id and (official_alerts_private.can_read(a.organization_id,a.public_revision is not null) or a.created_by=official_alerts_private.actor())));
create policy audit_read on public.official_alert_audit for select to authenticated using(official_alerts_private.staff_permission('administer'));

create function official_alerts_private.manager(o uuid) returns boolean language sql stable security definer set search_path='' as $$
 select official_alerts_private.human() and exists(select 1 from public.official_alert_memberships m
 join public.official_alert_organizations g on g.id=m.organization_id join auth.sessions s on s.id=nullif(auth.jwt()->>'session_id','')::uuid
 where m.organization_id=o and m.user_id=auth.uid() and m.role='manager' and m.status='active' and g.status='active' and s.created_at>m.revoked_before
 and exists(select 1 from public.official_alert_agreement_acceptances a join public.official_alert_settings cfg on cfg.singleton and cfg.agreement_version=a.version where a.organization_id=o and a.user_id=auth.uid()))
$$;
revoke all on function official_alerts_private.manager(uuid) from public,anon,authenticated;

-- This RPC is the sole mutation entry point. No authenticated table writes.
create function public.official_alert_admin(p_action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare o uuid;target uuid;category_key text;g public.official_alert_organizations;m public.official_alert_memberships;actor uuid:=official_alerts_private.actor();admin boolean:=official_alerts_private.staff_permission('administer');begin
 if not official_alerts_private.human() then raise exception 'A classified human account and MFA are required';end if;
 perform pg_advisory_xact_lock(hashtextextended('official-alert-authority',0));
 o:=nullif(p->>'organizationId','')::uuid;target:=nullif(p->>'userId','')::uuid;
 if target is null and nullif(trim(p->>'userEmail'),'') is not null then select id into target from auth.users where lower(email)=lower(trim(p->>'userEmail'));if target is null then raise exception 'Authorized account not found';end if;end if;
 if p_action='accept_agreement' then
  if p->>'accepted' is distinct from 'true' or p->>'managerResponsibilityAccepted' is distinct from 'true' then raise exception 'Both acknowledgments are required';end if;
  select * into m from public.official_alert_memberships where organization_id=o and user_id=actor and role='manager' and status='active';
  if not found or not exists(select 1 from public.official_alert_organizations where id=o and status='active') then raise exception 'Active manager membership required';end if;
  insert into public.official_alert_agreement_acceptances(user_id,organization_id,version) select actor,o,agreement_version from public.official_alert_settings where singleton and agreement_version=(p->>'version')::integer on conflict do nothing;
  if not found then raise exception 'Agreement changed or already accepted; refresh';end if;
 elsif p_action='invite' then
  select * into g from public.official_alert_organizations where id=o and status='active' for update;if not found then raise exception 'Active organization required';end if;
  if not admin and not official_alerts_private.manager(o) then raise exception 'Active manager and agreement required';end if;
  if exists(select 1 from auth.users u join public.nrcs_actor_identities i on i.user_id=u.id where lower(u.email)=lower(trim(p->>'email')) and (i.kind='ai' or not i.enabled)) then raise exception 'This account cannot receive organization credentials';end if;
  if not admin and (p->>'role'<>'authorized_representative' or coalesce((p->>'critical')::boolean,false) or not array(select jsonb_array_elements_text(p->'allowedTypes'))<@(select allowed_types from public.official_alert_memberships where organization_id=o and user_id=actor)) then raise exception 'Cannot escalate invitation authority';end if;
  if not array(select jsonb_array_elements_text(p->'allowedTypes'))<@g.allowed_types or (p->>'tokenHash') !~ '^[a-f0-9]{64}$' or (p->>'email') !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'Invalid invitation';end if;
  if (select count(*) from public.official_alert_invitations where created_by=actor and created_at>now()-interval '1 day')>=25 then raise exception 'Invitation limit reached';end if;
  insert into public.official_alert_invitations(organization_id,email,token_hash,role,allowed_types,critical_enabled,created_by) values(o,lower(trim(p->>'email')),p->>'tokenHash',p->>'role',array(select jsonb_array_elements_text(p->'allowedTypes')),admin and coalesce((p->>'critical')::boolean,false),actor);
 elsif p_action='member' then
  select * into g from public.official_alert_organizations where id=o for update;if not found then raise exception 'Organization not found';end if;
  if not exists(select 1 from public.nrcs_actor_identities where user_id=target and kind='human' and enabled) then raise exception 'Target must be a KRTR-authorized human identity';end if;
  if not admin then
   if not official_alerts_private.manager(o) then raise exception 'Active manager and current agreement required';end if;
   select * into m from public.official_alert_memberships where organization_id=o and user_id=actor;
   if p->>'role'<>'authorized_representative' or target=actor or exists(select 1 from public.official_alert_memberships where organization_id=o and user_id=target and (role='manager' or status='krtr_suspended')) then raise exception 'Manager cannot change managers or KRTR suspensions';end if;
   if coalesce((p->>'critical')::boolean,false) or not array(select jsonb_array_elements_text(p->'allowedTypes'))<@m.allowed_types then raise exception 'Cannot escalate authority';end if;
   if p->>'status' not in ('active','organization_disabled') then raise exception 'Invalid organization member status';end if;
  end if;
  if not array(select jsonb_array_elements_text(p->'allowedTypes'))<@g.allowed_types then raise exception 'Types exceed organization authority';end if;
  insert into public.official_alert_memberships(organization_id,user_id,role,status,allowed_types,critical_enabled) values(o,target,p->>'role',p->>'status',array(select jsonb_array_elements_text(p->'allowedTypes')),admin and coalesce((p->>'critical')::boolean,false))
  on conflict(organization_id,user_id) do update set role=excluded.role,status=excluded.status,allowed_types=excluded.allowed_types,critical_enabled=case when admin then excluded.critical_enabled else official_alert_memberships.critical_enabled end,revoked_before=now();
 elsif p_action='suspend' then
  if not official_alerts_private.staff_permission('suspend') or not public.nrcs_can_access_district((select district_key from public.official_alert_organizations where id=o)) or length(trim(coalesce(p->>'reason','')))=0 then raise exception 'Editorial authority and reason required';end if;
  if target is null then update public.official_alert_organizations set status='suspended',suspension_reason=p->>'reason',updated_at=now() where id=o;
   update public.official_alert_memberships set revoked_before=now() where organization_id=o;
  else update public.official_alert_memberships set status='krtr_suspended',revoked_before=now() where organization_id=o and user_id=target;if not found then raise exception 'Organization membership not found';end if;end if;
  update public.official_alert_records set scheduled_at=null,status=case when public_revision is null then 'draft' else 'active' end where organization_id=o and status='scheduled' and (target is null or scheduled_by=target);
 else
  if not admin then raise exception 'Human administrator required';end if;
  if p_action='identity' then
   if target=actor then raise exception 'Use another administrator to change your identity authority';end if;
   if not array(select jsonb_array_elements_text(coalesce(p->'grants','[]')))<@array['review','publish_krtr'] then raise exception 'Unknown alert grant';end if;
   insert into public.nrcs_actor_identities(user_id,kind,enabled,grants,changed_by) values(target,p->>'kind',coalesce((p->>'enabled')::boolean,true),array(select jsonb_array_elements_text(coalesce(p->'grants','[]'))),actor)
   on conflict(user_id) do update set kind=excluded.kind,enabled=excluded.enabled,grants=excluded.grants,revoked_before=now(),changed_at=now(),changed_by=actor;
  elsif p_action='organization' then
   if not exists(select 1 from public.taxonomy_terms where id=(p->>'termId')::uuid and dimension in ('organization','school')) then raise exception 'Canonical organization or school identity required';end if;
   if exists(select 1 from jsonb_array_elements_text(p->'allowedTypes') t where not exists(select 1 from public.official_alert_types where id=t)) then raise exception 'Unknown alert type';end if;
   insert into public.official_alert_organizations(id,term_id,district_key,status,allowed_types,critical_enabled,is_krtr) values(coalesce(o,gen_random_uuid()),(p->>'termId')::uuid,p->>'districtKey',p->>'status',array(select jsonb_array_elements_text(p->'allowedTypes')),coalesce((p->>'critical')::boolean,false),coalesce((p->>'isKrtr')::boolean,false))
   on conflict(id) do update set status=excluded.status,allowed_types=excluded.allowed_types,critical_enabled=excluded.critical_enabled,updated_at=now() returning id into o;
   if p->>'status'<>'active' then update public.official_alert_memberships set revoked_before=now() where organization_id=o;end if;
  elsif p_action='settings' then
   if length(trim(p->>'agreement'))<50 then raise exception 'Agreement text required';end if;
   update public.official_alert_settings set enabled=coalesce((p->>'enabled')::boolean,false),agreement_version=agreement_version+case when agreement is distinct from p->>'agreement' then 1 else 0 end,agreement=p->>'agreement' where singleton;
  elsif p_action='type' then
   if nullif(p->>'typeId','') is not null then
    update public.official_alert_types set active=(p->>'active')::boolean,requires_review=case when category_id='school-activities' then true else coalesce((p->>'requiresReview')::boolean,false) end where id=p->>'typeId';
   else
    if length(trim(coalesce(p->>'name','')))=0 or length(p->>'name')>120 or length(trim(coalesce(p->>'categoryName','')))=0 or length(p->>'categoryName')>80 then raise exception 'Category and type names required (80/120 characters maximum)';end if;
    select category_id into category_key from public.official_alert_types where category_name=trim(p->>'categoryName') limit 1;
    category_key:=coalesce(category_key,regexp_replace(lower(trim(p->>'categoryName')),'[^a-z0-9]+','-','g'));
    insert into public.official_alert_types(id,category_id,category_name,name,requires_review)
    values(category_key||'-'||regexp_replace(lower(trim(p->>'name')),'[^a-z0-9]+','-','g'),category_key,trim(p->>'categoryName'),trim(p->>'name'),category_key='school-activities' or coalesce((p->>'requiresReview')::boolean,false));
   end if;
  else raise exception 'Unknown administrative action';end if;
 end if;
 insert into public.official_alert_audit(actor_id,action,organization_id,detail) values(actor,p_action,o,p);
 return jsonb_build_object('ok',true,'organizationId',o);
end $$;
revoke all on function public.official_alert_admin(text,jsonb) from public,anon;
grant execute on function public.official_alert_admin(text,jsonb) to authenticated;
create function public.official_alert_accept_invitation(p_hash text) returns void language plpgsql security definer set search_path='' as $$
declare invite public.official_alert_invitations;u uuid:=auth.uid();begin
 perform pg_advisory_xact_lock(hashtextextended('official-alert-authority',0));
 if u is null or not exists(select 1 from auth.users where id=u and email_confirmed_at is not null) then raise exception 'Verified sign-in required';end if;
 select * into invite from public.official_alert_invitations where token_hash=p_hash and accepted_at is null and expires_at>now() for update;
 if not found or not exists(select 1 from auth.users where id=u and lower(email)=invite.email) or not exists(select 1 from public.official_alert_organizations where id=invite.organization_id and status='active') then raise exception 'Invitation unavailable';end if;
 if not exists(select 1 from public.nrcs_actor_identities i where i.user_id=invite.created_by and i.kind='human' and i.enabled and (
  exists(select 1 from public.nrcs_staff_profiles where id=i.user_id and active and role::text='admin')
  or exists(select 1 from public.official_alert_memberships m join public.official_alert_agreement_acceptances a on a.user_id=m.user_id and a.organization_id=m.organization_id join public.official_alert_settings cfg on cfg.singleton and cfg.agreement_version=a.version
   where m.user_id=i.user_id and m.organization_id=invite.organization_id and m.role='manager' and m.status='active' and invite.role='authorized_representative' and not invite.critical_enabled and invite.allowed_types<@m.allowed_types)))
 or not invite.allowed_types<@(select allowed_types from public.official_alert_organizations where id=invite.organization_id) then raise exception 'Inviter authority changed; obtain a new invitation';end if;
 if exists(select 1 from public.nrcs_actor_identities where user_id=u and (kind='ai' or not enabled))
 or exists(select 1 from public.nrcs_staff_profiles where id=u) and not exists(select 1 from public.nrcs_actor_identities where user_id=u and kind='human' and enabled)
 or exists(select 1 from public.official_alert_memberships where organization_id=invite.organization_id and user_id=u and (role='manager' or status='krtr_suspended')) then raise exception 'KRTR authorization required';end if;
 insert into public.nrcs_actor_identities(user_id,kind,changed_by) values(u,'human',invite.created_by) on conflict do nothing;
 insert into public.official_alert_memberships(organization_id,user_id,role,allowed_types,critical_enabled) values(invite.organization_id,u,invite.role,invite.allowed_types,invite.critical_enabled)
 on conflict(organization_id,user_id) do update set role=excluded.role,allowed_types=excluded.allowed_types,critical_enabled=excluded.critical_enabled,status='active',revoked_before=(select created_at-interval '1 microsecond' from auth.sessions where id=nullif(auth.jwt()->>'session_id','')::uuid and user_id=u);
 update public.official_alert_invitations set accepted_at=now() where id=invite.id;
 insert into public.official_alert_audit(actor_id,action,organization_id,detail) values(u,'invitation_accepted',invite.organization_id,jsonb_build_object('invitationId',invite.id));
end $$;
revoke all on function public.official_alert_accept_invitation(text) from public,anon;
grant execute on function public.official_alert_accept_invitation(text) to authenticated;

-- Classification also limits legacy AI role checks. Unclassified accounts may
-- perform Contributor work until classified; they never inherit publishing grants.
create or replace function public.nrcs_has_role(required_role public.nrcs_staff_role) returns boolean language sql stable security definer set search_path='' as $$
 select case when exists(select 1 from public.nrcs_actor_identities where user_id=auth.uid() and not enabled) then false
 when exists(select 1 from public.nrcs_actor_identities where user_id=auth.uid() and kind='ai')
 then required_role='contributor' and public.nrcs_current_role() is not null
 else case when public.nrcs_current_role()='admin' then true
 when required_role='contributor' then public.nrcs_current_role() in ('editor','producer','contributor')
 when required_role='producer' then public.nrcs_current_role() in ('editor','producer')
 when required_role='editor' then public.nrcs_current_role()='editor' else false end end
$$;
create function public.official_alert_action(p_action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_variable
declare a public.official_alert_records;g public.official_alert_organizations;t public.official_alert_types;
 actor uuid:=official_alerts_private.actor();body jsonb;public_body jsonb;snap jsonb;next_status text;kind text;is_editor boolean;
 id uuid:=coalesce(nullif(p->>'id','')::uuid,gen_random_uuid());expected integer:=coalesce((p->>'revision')::integer,0);
 type_id text;priority text;requires_review boolean;resource jsonb;resources jsonb;reason text:=trim(coalesce(p->>'reason',''));begin
 if not official_alerts_private.human() then raise exception 'Classified human identity, active session and MFA required';end if;
 perform pg_advisory_xact_lock(hashtextextended('official-alert-authority',0));
 if not (select enabled from public.official_alert_settings where singleton) then raise exception 'Official Alerts is not activated';end if;
 if (select count(*) from public.official_alert_audit where actor_id=actor and created_at>now()-interval '1 minute' and action in ('save','publish','schedule','approve'))>=30 then raise exception 'Too many alert operations; wait one minute before retrying';end if;
 select * into a from public.official_alert_records where official_alert_records.id=id for update;
 if a.id is null then
  if p_action<>'save' or expected<>0 then raise exception 'Alert not found';end if;
  select * into g from public.official_alert_organizations where official_alert_organizations.id=(p->>'organizationId')::uuid;
  if g.id is null or g.status<>'active' then raise exception 'Organization unavailable';end if;
  if not (official_alerts_private.can_read(g.id,true) and official_alerts_private.staff_permission('draft') and (g.is_krtr or official_alerts_private.staff_role() in ('admin','editor','producer'))
   or exists(select 1 from public.official_alert_memberships m join auth.sessions s on s.id=nullif(auth.jwt()->>'session_id','')::uuid where m.organization_id=g.id and m.user_id=actor and m.status='active' and s.created_at>m.revoked_before)) then raise exception 'Draft authority required';end if;
  insert into public.official_alert_records(id,organization_id,created_by) values(id,g.id,actor) returning * into a;
 else
  select * into g from public.official_alert_organizations where official_alert_organizations.id=a.organization_id;
  if a.revision<>expected then raise exception 'Alert changed; reload before saving';end if;
  if not official_alerts_private.can_read(g.id,a.public_revision is not null) and a.created_by<>actor then raise exception 'Alert access denied';end if;
 end if;
 is_editor:=official_alerts_private.staff_permission('edit_external') and public.nrcs_can_access_district(g.district_key);
 if a.public_revision is not null then select snapshot into public_body from public.official_alert_revisions where alert_id=id and revision=a.public_revision;end if;
 if p_action<>'save' and public_body->>'priority'='critical' and not is_editor and not official_alerts_private.can_publish(g.id,public_body->>'typeId','critical') then raise exception 'Critical authority required to change a published Critical alert';end if;
 if p_action<>'save' and public_body is not null and not is_editor and not official_alerts_private.can_publish(g.id,public_body->>'typeId',public_body->>'priority') then raise exception 'Authority over the published alert type and priority is required';end if;
 if g.is_krtr and p_action in ('resolve','retract') and not official_alerts_private.staff_permission('publish_krtr') then raise exception 'Explicit KRTR-originated publishing authority required';end if;
 if a.status='archived' then raise exception 'Archived alerts are immutable';end if;
 if p_action='save' then
  if g.status<>'active' and not is_editor then raise exception 'Organization suspended';end if;
  if not (is_editor or official_alerts_private.can_publish(g.id,p->'body'->>'typeId',p->'body'->>'priority') or official_alerts_private.staff_permission('draft') and (g.is_krtr or official_alerts_private.staff_role()='producer')) then raise exception 'Draft authority denied';end if;
  body:=p->'body';type_id:=body->>'typeId';priority:=body->>'priority';
  select * into t from public.official_alert_types where official_alert_types.id=type_id and active;
  if not found or coalesce(priority,'') not in ('advisory','urgent','critical') or jsonb_typeof(body)<>'object' then raise exception 'Valid alert type and priority required';end if;
  if length(trim(coalesce(body->>'headline','')))=0 or length(body->>'headline')>240 or length(trim(coalesce(body->>'message','')))=0 or length(body->>'message')>20000 or length(trim(coalesce(body->>'affectedArea','')))=0 or length(body->>'affectedArea')>2000 then raise exception 'Headline, message and affected area are required';end if;
  if coalesce(body->>'effectiveAt','') !~ '^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:\d\d)$' then raise exception 'Explicit time zone required';end if;
  perform (body->>'effectiveAt')::timestamptz;
  if nullif(body->>'expiresAt','') is not null and ((body->>'expiresAt') !~ '(Z|[+-]\d\d:\d\d)$' or (body->>'expiresAt')::timestamptz<=(body->>'effectiveAt')::timestamptz) then raise exception 'Expiration must follow effective time';end if;
  resources:=coalesce(body->'resources','[]'::jsonb);
  if jsonb_typeof(resources)<>'array' or jsonb_array_length(resources)>10 then raise exception 'At most ten supporting resources allowed';end if;
  for resource in select * from jsonb_array_elements(resources) loop
   if coalesce(resource->>'kind','') not in ('image','map','document','link') or length(trim(coalesce(resource->>'label','')))=0 or length(resource->>'label')>160 or length(resource->>'url')>2000 or coalesce(resource->>'url','') !~ '^https://[a-zA-Z0-9.-]+(:[0-9]{1,5})?([/?#][^[:space:]<>]*)?$' then raise exception 'Supporting resources require labeled secure public URLs';end if;
  end loop;
  -- Pick allowed fields; never accept issuer/status/actor/category from browser.
  body:=jsonb_build_object('headline',trim(body->>'headline'),'message',body->>'message','affectedArea',trim(body->>'affectedArea'),'typeId',type_id,'priority',priority,'effectiveAt',(body->>'effectiveAt')::timestamptz,'expiresAt',nullif(body->>'expiresAt','')::timestamptz,'resources',resources);
  update public.official_alert_records set proposed=body,revision=revision+1,updated_at=now() where official_alert_records.id=id returning * into a;
  insert into public.official_alert_revisions values(id,a.revision,body,'draft',reason,actor,now());
 else
  if reason='' or length(reason)>2000 then raise exception 'A reason or change summary is required';end if;
  body:=a.proposed;
  if body is null and a.public_revision is not null then select snapshot into body from public.official_alert_revisions where alert_id=id and revision=a.public_revision;end if;
  if p_action in ('resolve','retract','archive') then body:=public_body;end if;
  if body is null then raise exception 'Save the alert before taking this action';end if;
  type_id:=body->>'typeId';priority:=body->>'priority';
  if (priority='critical' or public_body->>'priority'='critical') and p_action in ('publish','schedule','approve','resolve','retract') and p->>'criticalConfirmed' is distinct from 'true' then raise exception 'Additional Critical confirmation required';end if;
  select * into t from public.official_alert_types where official_alert_types.id=type_id;
  requires_review:=coalesce(t.requires_review,true) or exists(select 1 from public.official_alert_types old_type where old_type.id=public_body->>'typeId' and old_type.requires_review);
  if p_action in ('publish','schedule','approve') then
   if not (official_alerts_private.can_publish(g.id,type_id,priority) or is_editor and not g.is_krtr and (a.public_revision is not null or p_action='approve' and a.status='pending_review')) then raise exception 'Publication authority denied';end if;
   if g.status<>'active' or not t.active or not t.id=any(g.allowed_types) then raise exception 'Organization or alert type is not active or authorized';end if;
   if priority='critical' and p->>'criticalConfirmed' is distinct from 'true' then raise exception 'Additional Critical confirmation required';end if;
   if p_action='approve' and (not official_alerts_private.staff_permission('review') or not public.nrcs_can_access_district(g.district_key) or a.status<>'pending_review') then raise exception 'Explicit human review authority required';end if;
   if p_action='approve' then
    if coalesce(p->'eventReview'->>'decision','') not in ('no_reliable_match','same_change','new_instructions') or length(trim(coalesce(p->'eventReview'->>'note','')))=0 then raise exception 'Explicit event coordination decision required';end if;
    if p->'eventReview'->>'decision'='same_change' and (jsonb_typeof(p->'eventReview'->'changes') is distinct from 'array' or jsonb_array_length(p->'eventReview'->'changes')=0) then raise exception 'Choose confirmed event changes';end if;
    body:=body||jsonb_build_object('eventReview',p->'eventReview');
   end if;
   if p_action='schedule' and (nullif(p->>'scheduledAt','') is null or (p->>'scheduledAt')::timestamptz<=now()) then raise exception 'Future publication time required';end if;
   if requires_review and p_action<>'approve' then next_status:='pending_review';
   elsif p_action='approve' and a.scheduled_at>now() then next_status:='scheduled';
   elsif p_action='schedule' then
    if (p->>'scheduledAt')::timestamptz<=now() then raise exception 'Future publication time required';end if;
    next_status:='scheduled';
   else next_status:='active';end if;
   kind:=case when a.public_revision is null then 'initial' when p->>'changeKind'='minor_correction' then 'minor_correction' when p->>'changeKind'='material_correction' then 'material_correction' else 'material_update' end;
  elsif p_action in ('resolve','retract','archive') then
   if a.public_revision is null then raise exception 'Only published alerts support this action';end if;
   if not is_editor and (p_action='archive' or not official_alerts_private.can_publish(g.id,type_id,priority)) then raise exception 'Lifecycle authority denied';end if;
   next_status:=case p_action when 'resolve' then 'resolved' when 'retract' then 'retracted' else 'archived' end;
   kind:=case p_action when 'resolve' then 'resolution' when 'retract' then 'retraction' else 'archival' end;
   -- Resolve/retract the public version, never accidentally publish a pending edit.
   select snapshot into body from public.official_alert_revisions where alert_id=id and revision=a.public_revision;
  else raise exception 'Unknown alert action';end if;
  update public.official_alert_records set revision=revision+1,status=next_status,
   scheduled_at=case when p_action='schedule' then (p->>'scheduledAt')::timestamptz when p_action='approve' and next_status='scheduled' then a.scheduled_at else null end,
   scheduled_by=case when p_action='schedule' then actor when p_action='approve' and next_status='scheduled' then a.scheduled_by else null end,
   scheduled_session=case when p_action='schedule' then (auth.jwt()->>'session_id')::uuid when p_action='approve' and next_status='scheduled' then a.scheduled_session else null end,
   approved_by=case when p_action='approve' then actor else null end,updated_at=now()
   where official_alert_records.id=id returning * into a;
  snap:=body||jsonb_build_object('id',id,'revision',a.revision,'organizationId',g.id,'organizationName',(select name from public.taxonomy_terms where taxonomy_terms.id=g.term_id),
   'source',case when g.is_krtr then 'krtr' else 'external_organization' end,'categoryId',t.category_id,'status',next_status,'updatedAt',now(),'changeSummary',reason,'krtrIntervention',is_editor and not g.is_krtr and a.public_revision is not null,
   'publishedAt',case when next_status in ('active','resolved','retracted','archived') then coalesce((body->>'publishedAt')::timestamptz,now()) else null end);
  insert into public.official_alert_revisions values(id,a.revision,snap,kind,reason,actor,now());
  if next_status in ('active','resolved','retracted','archived') then
   update public.official_alert_records set public_revision=a.revision,proposed=null where official_alert_records.id=id;
   insert into public.official_alert_outbox(alert_id,revision,snapshot,change_kind) values(id,a.revision,snap,kind);
  end if;
 end if;
 insert into public.official_alert_audit(actor_id,action,organization_id,alert_id,detail) values(actor,p_action,g.id,id,jsonb_build_object('revision',a.revision,'reason',reason));
 return jsonb_build_object('ok',true,'id',id,'revision',a.revision,'status',a.status);
end $$;
revoke all on function public.official_alert_action(text,jsonb) from public,anon;
grant execute on function public.official_alert_action(text,jsonb) to authenticated;

create function public.official_alert_context(p_offset integer default 0) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=official_alerts_private.actor();begin
 if actor is null then raise exception 'Classified active identity required';end if;
 return jsonb_build_object('userId',actor,'actorKind',(select kind from public.nrcs_actor_identities where user_id=actor),'role',official_alerts_private.staff_role(),
 'grants',(select grants from public.nrcs_actor_identities where user_id=actor),'mfa',official_alerts_private.human(),
 'settings',(select to_jsonb(s) from public.official_alert_settings s where singleton),
 'identities',case when official_alerts_private.staff_permission('administer') then (select coalesce(jsonb_agg(jsonb_build_object('id',u.id,'email',u.email,'kind',i.kind)),'[]') from auth.users u left join public.nrcs_actor_identities i on i.user_id=u.id) else '[]'::jsonb end,
 'terms',case when official_alerts_private.staff_permission('administer') then (select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name)),'[]') from public.taxonomy_terms where dimension in ('organization','school')) else '[]'::jsonb end,
 'notifications',case when official_alerts_private.staff_permission('administer') then (select coalesce(jsonb_agg(to_jsonb(n)),'[]') from (select id,action,alert_id,created_at from public.official_alert_audit where alert_id is not null and action<>'save' order by id desc limit 50)n) else '[]'::jsonb end,
 'deliveryStats',case when official_alerts_private.staff_permission('diagnostics') then (select coalesce(jsonb_agg(to_jsonb(d)),'[]') from (select o.state,count(*) as count from public.official_alert_outbox o join public.official_alert_records a on a.id=o.alert_id join public.official_alert_organizations g on g.id=a.organization_id where public.nrcs_can_access_district(g.district_key) group by o.state)d) else '[]'::jsonb end,
 'types',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.official_alert_types t),
 'organizations',(select coalesce(jsonb_agg(to_jsonb(g)||jsonb_build_object('name',t.name)),'[]') from public.official_alert_organizations g join public.taxonomy_terms t on t.id=g.term_id where official_alerts_private.can_read(g.id,true) or official_alerts_private.staff_permission('administer')),
 'memberships',(select coalesce(jsonb_agg(to_jsonb(m)||jsonb_build_object('email',u.email)),'[]') from public.official_alert_memberships m join auth.users u on u.id=m.user_id where m.user_id=actor or official_alerts_private.manager(m.organization_id) or official_alerts_private.staff_permission('administer')),
 'records',(select coalesce(jsonb_agg(case when official_alerts_private.staff_role()='contributor' and r.created_by<>actor then jsonb_build_object('id',r.id,'organization_id',r.organization_id,'revision',r.public_revision,'status',r.public_snapshot->>'status','proposed',null,'public_snapshot',r.public_snapshot-'eventReview') else to_jsonb(r)-'scheduled_session' end),'[]') from (select a.*,v.snapshot as public_snapshot,(select state from public.official_alert_outbox where alert_id=a.id order by revision desc limit 1) as website_delivery from public.official_alert_records a left join public.official_alert_revisions v on v.alert_id=a.id and v.revision=a.public_revision where official_alerts_private.can_read(a.organization_id,a.public_revision is not null) or a.created_by=actor order by a.updated_at desc,a.id limit 200 offset greatest(0,least(p_offset,1000000))) r));
end $$;
revoke all on function public.official_alert_context(integer) from public,anon;
grant execute on function public.official_alert_context(integer) to authenticated;
create function public.official_alert_history(p_id uuid,p_offset integer default 0) returns setof public.official_alert_revisions language plpgsql security definer set search_path='' as $$
declare a public.official_alert_records;begin
 select * into a from public.official_alert_records where id=p_id;
 if official_alerts_private.actor() is null or a.id is null or not(official_alerts_private.can_read(a.organization_id,a.public_revision is not null) or a.created_by=official_alerts_private.actor()) then raise exception 'Alert history unavailable';end if;
 return query select v.alert_id,v.revision,case when official_alerts_private.staff_role()='contributor' and a.created_by<>auth.uid() then v.snapshot-'eventReview' else v.snapshot end,v.change_kind,v.reason,case when official_alerts_private.staff_role()='contributor' and a.created_by<>auth.uid() then null::uuid else v.actor_id end,v.created_at from public.official_alert_revisions v where v.alert_id=p_id
 and (official_alerts_private.staff_role() is distinct from 'contributor' or a.created_by=auth.uid() or v.snapshot->>'status' in ('active','resolved','expired','retracted','archived'))
 order by v.revision desc limit 100 offset greatest(0,least(p_offset,1000000));
end $$;
revoke all on function public.official_alert_history(uuid,integer) from public,anon;
grant execute on function public.official_alert_history(uuid,integer) to authenticated;

-- Service-only delivery leases. No source mutation or approval authority here.
create function public.official_alert_claim() returns setof public.official_alert_outbox language sql security definer set search_path='' as $$
 with due as(select id from public.official_alert_outbox where (state in ('pending','failed') and due_at<=now()) or state='sending' and lease_until<now() order by case snapshot->>'priority' when 'critical' then 0 when 'urgent' then 1 else 2 end,due_at for update skip locked limit 20),
 claimed as(update public.official_alert_outbox o set state='sending',lease_token=gen_random_uuid(),lease_until=now()+interval '2 minutes',attempts=attempts+1 from due where o.id=due.id returning o.*)
 select * from claimed order by case snapshot->>'priority' when 'critical' then 0 when 'urgent' then 1 else 2 end,due_at
$$;
create function public.official_alert_finish(p_id uuid,p_token uuid,p_error text default null) returns void language plpgsql security definer set search_path='' as $$
begin update public.official_alert_outbox set state=case when p_error is null then 'received' else 'failed' end,last_error=left(p_error,1000),due_at=now()+interval '1 minute'*least(attempts,60),lease_until=null where id=p_id and lease_token=p_token and state='sending';if not found then raise exception 'Stale lease';end if;end $$;
revoke all on function public.official_alert_claim(),public.official_alert_finish(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.official_alert_claim(),public.official_alert_finish(uuid,uuid,text) to service_role;

create or replace function public.nrcs_is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select public.nrcs_current_role()='admin' and not exists(select 1 from public.nrcs_actor_identities where user_id=auth.uid() and (kind='ai' or not enabled))
$$;
create or replace function public.nrcs_current_role() returns public.nrcs_staff_role language sql stable security definer set search_path='' as $$
 select case when i.kind is distinct from 'human' then 'contributor'::public.nrcs_staff_role else p.role end
 from public.nrcs_staff_profiles p left join public.nrcs_actor_identities i on i.user_id=p.id
 join auth.sessions s on s.user_id=p.id and s.id=nullif(auth.jwt()->>'session_id','')::uuid
 where p.id=auth.uid() and p.active and coalesce(i.enabled,true) and s.created_at>coalesce(i.revoked_before,'-infinity'::timestamptz) and (s.not_after is null or s.not_after>now()) limit 1
$$;
-- Legacy owner predicates must not let an old token bypass deactivation. This
-- restrictive policy composes with, rather than replaces, each existing scope rule.
do $$declare t record;begin
 for t in select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relrowsecurity and c.relname like 'nrcs\_%' escape '\' and c.relname<>'nrcs_actor_identities' loop
  execute format('create policy nrcs_live_session_required on public.%I as restrictive for all to authenticated using ((select public.nrcs_current_role()) is not null) with check ((select public.nrcs_current_role()) is not null)',t.relname);
 end loop;
end $$;
create or replace function public.nrcs_can_access_district(requested_district_key text) returns boolean language sql stable security definer set search_path='' as $$
 select public.nrcs_current_role()='admin' or exists(
 select 1 from public.nrcs_staff_profiles p join public.nrcs_staff_districts sd on sd.staff_id=p.id
 join public.nrcs_districts d on d.district_key=sd.district_key
 where p.id=auth.uid() and p.active and public.nrcs_current_role() is not null and d.enabled
 and sd.district_key=lower(trim(requested_district_key)))
$$;
create function official_alerts_private.guard_ai_live_mutation() returns trigger language plpgsql security definer set search_path='' as $$
declare before_row jsonb;after_row jsonb;begin
 if exists(select 1 from public.nrcs_actor_identities where user_id=auth.uid() and kind='ai') then
  if TG_OP='DELETE' then raise exception 'AI cannot independently delete newsroom records';end if;
  after_row:=to_jsonb(new);if TG_OP='UPDATE' then before_row:=to_jsonb(old);end if;
  if before_row->>'status' in ('published','scheduled','archived') or before_row->>'lifecycle_state' in ('active','archived') or before_row->>'active'='true'
   or after_row->>'status' in ('published','scheduled','archived') or after_row->>'lifecycle_state' in ('active','archived') or after_row->>'active'='true' then raise exception 'AI must propose a draft; live publication and archival require human authority';end if;
 end if;
 if TG_OP='DELETE' then return old;else return new;end if;
end $$;
do $$declare t text;begin foreach t in array array['nrcs_stories','nrcs_events','nrcs_web_outputs','nrcs_social_outputs','nrcs_dailies','nrcs_priority_alerts'] loop
 if to_regclass('public.'||t) is not null then execute format('create trigger nrcs_ai_live_guard before insert or update or delete on public.%I for each row execute function official_alerts_private.guard_ai_live_mutation()',t);end if;
end loop;end $$;
-- Read-only official history, including against accidental service/API DELETE.
create function official_alerts_private.immutable_history() returns trigger language plpgsql set search_path='' as $$begin raise exception 'Official alert history is immutable';end $$;
create trigger official_revision_immutable before update or delete on public.official_alert_revisions for each row execute function official_alerts_private.immutable_history();
create trigger official_audit_immutable before update or delete on public.official_alert_audit for each row execute function official_alerts_private.immutable_history();
create trigger official_revision_no_truncate before truncate on public.official_alert_revisions for each statement execute function official_alerts_private.immutable_history();
create trigger official_audit_no_truncate before truncate on public.official_alert_audit for each statement execute function official_alerts_private.immutable_history();
create function public.official_alert_tick() returns integer language plpgsql security definer set search_path='' as $$
declare a public.official_alert_records;g public.official_alert_organizations;m public.official_alert_memberships;i public.nrcs_actor_identities;
 snap jsonb;t public.official_alert_types;r text;valid boolean;review_needed boolean;n integer:=0;next_revision integer;begin
 perform pg_advisory_xact_lock(hashtextextended('official-alert-authority',0));
 if not(select enabled from public.official_alert_settings where singleton) then return 0;end if;
 for a in select * from public.official_alert_records where status='scheduled' and scheduled_at<=now() order by scheduled_at for update skip locked limit 100 loop
  select * into g from public.official_alert_organizations where id=a.organization_id;
  select * into i from public.nrcs_actor_identities where user_id=a.scheduled_by;
  select role::text into r from public.nrcs_staff_profiles where id=a.scheduled_by and active;
  select snapshot into snap from public.official_alert_revisions where alert_id=a.id and revision=a.revision;
  select * into t from public.official_alert_types where id=snap->>'typeId';
  select * into m from public.official_alert_memberships where organization_id=g.id and user_id=a.scheduled_by and status='active';
  valid:=coalesce(g.status='active' and t.active and i.enabled and i.kind='human' and t.id=any(g.allowed_types)
   and exists(select 1 from auth.sessions where id=a.scheduled_session and user_id=a.scheduled_by and created_at>i.revoked_before and aal::text='aal2' and (not_after is null or not_after>now()))
   and (g.is_krtr and r in ('admin','editor') and 'publish_krtr'=any(i.grants) and (r='admin' or exists(select 1 from public.nrcs_staff_districts where staff_id=a.scheduled_by and district_key=g.district_key))
    or not g.is_krtr and m.user_id is not null and t.id=any(m.allowed_types) and exists(select 1 from auth.sessions where id=a.scheduled_session and created_at>m.revoked_before) and (snap->>'priority'<>'critical' or g.critical_enabled and m.critical_enabled)
     and (a.public_revision is null or exists(select 1 from public.official_alert_revisions old_public where old_public.alert_id=a.id and old_public.revision=a.public_revision and old_public.snapshot->>'typeId'=any(m.allowed_types) and old_public.snapshot->>'typeId'=any(g.allowed_types)))
    or not g.is_krtr and a.public_revision is not null and r in ('admin','editor') and (r='admin' or exists(select 1 from public.nrcs_staff_districts where staff_id=a.scheduled_by and district_key=g.district_key))),false);
  review_needed:=t.requires_review or exists(select 1 from public.official_alert_revisions old_public join public.official_alert_types old_type on old_type.id=old_public.snapshot->>'typeId' where old_public.alert_id=a.id and old_public.revision=a.public_revision and old_type.requires_review);
  if review_needed and not exists(select 1 from public.nrcs_actor_identities reviewer join public.nrcs_staff_profiles staff on staff.id=reviewer.user_id where reviewer.user_id=a.approved_by and reviewer.kind='human' and reviewer.enabled and staff.active and (staff.role::text='admin' or staff.role::text='editor' and 'review'=any(reviewer.grants) and exists(select 1 from public.nrcs_staff_districts where staff_id=reviewer.user_id and district_key=g.district_key))) then valid:=false;end if;
  if not g.is_krtr and coalesce(r,'') not in ('admin','editor') and exists(select 1 from public.official_alert_revisions old_public where old_public.alert_id=a.id and old_public.revision=a.public_revision and old_public.snapshot->>'priority'='critical') and not coalesce(g.critical_enabled and m.critical_enabled,false) then valid:=false;end if;
  if not valid then
   update public.official_alert_records set status=case when public_revision is null then 'draft' else 'active' end,scheduled_at=null where id=a.id;
   insert into public.official_alert_audit(actor_id,action,organization_id,alert_id,detail) values(a.scheduled_by,'schedule_held',g.id,a.id,jsonb_build_object('reason','Publishing authority changed'));
   continue;
  end if;
  next_revision:=a.revision+1;snap:=snap||jsonb_build_object('status','active','revision',next_revision,'publishedAt',now(),'updatedAt',now());
  insert into public.official_alert_revisions values(a.id,next_revision,snap,case when a.public_revision is null then 'initial' else 'material_update' end,'Scheduled publication',a.scheduled_by,now());
  insert into public.official_alert_outbox(alert_id,revision,snapshot,change_kind) values(a.id,next_revision,snap,case when a.public_revision is null then 'initial' else 'material_update' end);
  update public.official_alert_records set revision=next_revision,public_revision=next_revision,status='active',scheduled_at=null,proposed=null,updated_at=now() where id=a.id;
  n:=n+1;
 end loop;
 for a in select rec.* from public.official_alert_records rec join public.official_alert_revisions v on v.alert_id=rec.id and v.revision=rec.public_revision
 where rec.status='active' and v.snapshot->>'expiresAt' is not null and (v.snapshot->>'expiresAt')::timestamptz<=now() for update of rec skip locked limit 100 loop
  select snapshot into snap from public.official_alert_revisions where alert_id=a.id and revision=a.public_revision;
  next_revision:=a.revision+1;snap:=snap||jsonb_build_object('status','expired','revision',next_revision,'updatedAt',now());
  insert into public.official_alert_revisions values(a.id,next_revision,snap,'expiration','Automatic expiration; condition not confirmed resolved',null,now());
  insert into public.official_alert_outbox(alert_id,revision,snapshot,change_kind) values(a.id,next_revision,snap,'expiration');
  insert into public.official_alert_audit(actor_id,action,organization_id,alert_id,detail) values(null,'expiration',a.organization_id,a.id,jsonb_build_object('reason','Automatic expiration; not a resolution'));
  update public.official_alert_records set revision=next_revision,public_revision=next_revision,status='expired',updated_at=now() where id=a.id;
 end loop;
 return n;
end $$;
revoke all on function public.official_alert_tick() from public,anon,authenticated;
grant execute on function public.official_alert_tick() to service_role;
revoke all on all functions in schema official_alerts_private from public,anon;
-- BEGIN GENERATED ALERT TYPE SEED
insert into public.official_alert_types(id,category_id,category_name,name,requires_review)
select id,category_id,category_name,name,requires_review from jsonb_to_recordset($catalog$[{"id":"school-closing","category_id":"school-operations","category_name":"School Operations","name":"School closing","requires_review":false},{"id":"school-delay","category_id":"school-operations","category_name":"School Operations","name":"School delay","requires_review":false},{"id":"early-dismissal","category_id":"school-operations","category_name":"School Operations","name":"Early dismissal","requires_review":false},{"id":"school-schedule-change","category_id":"school-operations","category_name":"School Operations","name":"Schedule change","requires_review":false},{"id":"other-school-operation","category_id":"school-operations","category_name":"School Operations","name":"Other school operational notice","requires_review":false},{"id":"bus-delay","category_id":"school-transportation","category_name":"School Transportation","name":"Bus delay","requires_review":false},{"id":"bus-route-disruption","category_id":"school-transportation","category_name":"School Transportation","name":"Bus route disruption","requires_review":false},{"id":"transportation-cancellation","category_id":"school-transportation","category_name":"School Transportation","name":"Transportation cancellation","requires_review":false},{"id":"other-school-transportation","category_id":"school-transportation","category_name":"School Transportation","name":"Other transportation notice","requires_review":false},{"id":"activity-cancellation","category_id":"school-activities","category_name":"School Activities and Extracurriculars","name":"Activity cancellation","requires_review":true},{"id":"activity-postponement","category_id":"school-activities","category_name":"School Activities and Extracurriculars","name":"Activity postponement","requires_review":true},{"id":"activity-schedule-change","category_id":"school-activities","category_name":"School Activities and Extracurriculars","name":"Activity schedule change","requires_review":true},{"id":"athletic-cancellation","category_id":"school-activities","category_name":"School Activities and Extracurriculars","name":"Athletic cancellation","requires_review":true},{"id":"athletic-postponement","category_id":"school-activities","category_name":"School Activities and Extracurriculars","name":"Athletic postponement","requires_review":true},{"id":"athletic-schedule-change","category_id":"school-activities","category_name":"School Activities and Extracurriculars","name":"Athletic schedule change","requires_review":true},{"id":"road-closure","category_id":"transportation-roads","category_name":"Transportation and Roads","name":"Road closure","requires_review":false},{"id":"lane-closure","category_id":"transportation-roads","category_name":"Transportation and Roads","name":"Lane closure","requires_review":false},{"id":"detour","category_id":"transportation-roads","category_name":"Transportation and Roads","name":"Detour","requires_review":false},{"id":"parking-restriction","category_id":"transportation-roads","category_name":"Transportation and Roads","name":"Parking restriction","requires_review":false},{"id":"traffic-disruption","category_id":"transportation-roads","category_name":"Transportation and Roads","name":"Traffic disruption","requires_review":false},{"id":"road-reopening","category_id":"transportation-roads","category_name":"Transportation and Roads","name":"Road reopening","requires_review":false},{"id":"water-interruption","category_id":"utilities","category_name":"Utilities","name":"Water service interruption","requires_review":false},{"id":"sewer-disruption","category_id":"utilities","category_name":"Utilities","name":"Sewer service disruption","requires_review":false},{"id":"electrical-interruption","category_id":"utilities","category_name":"Utilities","name":"Electrical service interruption","requires_review":false},{"id":"other-utility-disruption","category_id":"utilities","category_name":"Utilities","name":"Other utility disruption","requires_review":false},{"id":"utility-maintenance","category_id":"utilities","category_name":"Utilities","name":"Scheduled utility maintenance","requires_review":false},{"id":"service-restoration","category_id":"utilities","category_name":"Utilities","name":"Service restoration","requires_review":false},{"id":"boil-water-advisory","category_id":"public-health","category_name":"Public Health","name":"Boil water advisory","requires_review":false},{"id":"water-quality","category_id":"public-health","category_name":"Public Health","name":"Water quality notice","requires_review":false},{"id":"public-health-advisory","category_id":"public-health","category_name":"Public Health","name":"Public health advisory","requires_review":false},{"id":"advisory-lifted","category_id":"public-health","category_name":"Public Health","name":"Advisory lifted","requires_review":false},{"id":"municipal-office-closure","category_id":"municipal-operations","category_name":"Municipal Operations","name":"Municipal office closure","requires_review":false},{"id":"garbage-collection-change","category_id":"municipal-operations","category_name":"Municipal Operations","name":"Garbage collection change","requires_review":false},{"id":"recycling-collection-change","category_id":"municipal-operations","category_name":"Municipal Operations","name":"Recycling collection change","requires_review":false},{"id":"municipal-service-interruption","category_id":"municipal-operations","category_name":"Municipal Operations","name":"Municipal service interruption","requires_review":false},{"id":"municipal-schedule-change","category_id":"municipal-operations","category_name":"Municipal Operations","name":"Municipal schedule change","requires_review":false},{"id":"snow-emergency","category_id":"weather-operations","category_name":"Weather-Related Operations","name":"Snow emergency","requires_review":false},{"id":"snow-removal-restriction","category_id":"weather-operations","category_name":"Weather-Related Operations","name":"Snow removal restriction","requires_review":false},{"id":"weather-municipal-disruption","category_id":"weather-operations","category_name":"Weather-Related Operations","name":"Weather-related municipal disruption","requires_review":false},{"id":"weather-operational-notice","category_id":"weather-operations","category_name":"Weather-Related Operations","name":"Weather-related operational notice","requires_review":false},{"id":"public-safety-advisory","category_id":"public-safety","category_name":"Public Safety","name":"Official public safety advisory","requires_review":false},{"id":"evacuation-notice","category_id":"public-safety","category_name":"Public Safety","name":"Evacuation notice","requires_review":false},{"id":"shelter-information","category_id":"public-safety","category_name":"Public Safety","name":"Shelter information","requires_review":false},{"id":"emergency-information","category_id":"public-safety","category_name":"Public Safety","name":"Official emergency information","requires_review":false},{"id":"all-clear","category_id":"public-safety","category_name":"Public Safety","name":"All-clear notice","requires_review":false},{"id":"park-closure","category_id":"public-facilities","category_name":"Public Facilities","name":"Park closure","requires_review":false},{"id":"library-closure","category_id":"public-facilities","category_name":"Public Facilities","name":"Library closure","requires_review":false},{"id":"municipal-facility-closure","category_id":"public-facilities","category_name":"Public Facilities","name":"Municipal facility closure","requires_review":false},{"id":"facility-schedule-change","category_id":"public-facilities","category_name":"Public Facilities","name":"Facility schedule change","requires_review":false},{"id":"facility-reopening","category_id":"public-facilities","category_name":"Public Facilities","name":"Facility reopening","requires_review":false},{"id":"other-official-notice","category_id":"general-notices","category_name":"General Official Notices","name":"Other time-sensitive official community information","requires_review":false}]$catalog$::jsonb) as t(id text,category_id text,category_name text,name text,requires_review boolean) on conflict(id) do nothing;
-- END GENERATED ALERT TYPE SEED
commit;
