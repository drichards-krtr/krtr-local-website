begin;
set local lock_timeout='5s';
alter table public.chamber_district_coverage add column sales_managed boolean not null default true;
-- Existing coverage keeps its prior state until explicitly taken over by a Sales entitlement.
update public.chamber_district_coverage set sales_managed=false;
alter table public.chamber_district_coverage add column service_from date;
alter table public.chamber_district_coverage add column service_until timestamptz;
alter table public.chamber_district_coverage add column entitlement_version bigint not null default 0;

create or replace function public.chamber_event_label(event public.events) returns text
language sql stable security definer set search_path='' as $$
 select case ($1).chamber_highlight_type when 'chamber_hosted' then 'Event Hosted by the '||a.name when 'chamber_member' then 'Member of the '||a.name end
 from public.chamber_accounts a join public.chamber_district_coverage c on c.chamber_id=a.id
 where a.id=($1).chamber_id and a.active and c.active and c.district_key=($1).district_key and ($1).status='published'
 and (not c.sales_managed or ((c.service_from::timestamp at time zone 'America/Chicago')<=now() and c.service_until>now()))
$$;

create function public.chamber_public_catalog() returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('accounts',coalesce((select jsonb_agg(a order by a.name,a.id) from (select id,name,city,active from public.chamber_accounts) a),'[]'::jsonb),
 'coverage',coalesce((select jsonb_agg(c) from (select chamber_id,district_key,active and (not sales_managed or ((service_from::timestamp at time zone 'America/Chicago')<=now() and service_until>now())) as active from public.chamber_district_coverage) c),'[]'::jsonb))
$$;
revoke all on function public.chamber_public_catalog() from public,anon,authenticated;
grant execute on function public.chamber_public_catalog() to service_role;

create function public.apply_chamber_entitlement(p_chamber uuid,p_district text,p_enabled boolean,p_from date,p_until timestamptz,p_version bigint) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare c public.chamber_district_coverage;changed boolean;begin
 if p_enabled is null or p_version is null or p_version<=0 or p_from is null or (p_enabled and (p_until is null or p_until<=(p_from::timestamp at time zone 'America/Chicago'))) then raise exception 'Invalid entitlement dates';end if;
 perform pg_advisory_xact_lock(hashtextextended('chamber:'||p_chamber::text,0));
 select * into c from public.chamber_district_coverage where chamber_id=p_chamber and district_key=p_district for update;
 if found and c.entitlement_version>=p_version then return jsonb_build_object('changed',false,'stale',true);end if;
 changed=c.chamber_id is null or not c.sales_managed or c.active is distinct from p_enabled or c.service_from is distinct from p_from or c.service_until is distinct from p_until;
 perform set_config('krtr.chamber_entitlement_sync','on',true);
 insert into public.chamber_district_coverage(chamber_id,district_key,active,sales_managed,service_from,service_until,entitlement_version)
 values(p_chamber,p_district,p_enabled,true,p_from,p_until,p_version)
 on conflict(chamber_id,district_key) do update set active=excluded.active,sales_managed=true,service_from=excluded.service_from,service_until=excluded.service_until,entitlement_version=excluded.entitlement_version;
 return jsonb_build_object('changed',changed,'affected_districts',jsonb_build_array(p_district));
end$$;
revoke all on function public.apply_chamber_entitlement(uuid,text,boolean,date,timestamptz,bigint) from public,anon,authenticated;
grant execute on function public.apply_chamber_entitlement(uuid,text,boolean,date,timestamptz,bigint) to service_role;
create function public.protect_chamber_entitlement() returns trigger language plpgsql set search_path='' as $$begin
 if old.sales_managed and (new.active is distinct from old.active or new.sales_managed is distinct from old.sales_managed or new.service_from is distinct from old.service_from or new.service_until is distinct from old.service_until) and coalesce(current_setting('krtr.chamber_entitlement_sync',true),'')<>'on' then raise exception using errcode='42501',message='Paid Chamber coverage is controlled by Sales billing and owner goodwill';end if;return new;
end$$;
revoke all on function public.protect_chamber_entitlement() from public,anon,authenticated;
create trigger chamber_entitlement_guard before update on public.chamber_district_coverage for each row execute function public.protect_chamber_entitlement();
create or replace function public.chamber_coverage_revision() returns trigger language plpgsql security invoker set search_path='' as $$begin
 if tg_op='UPDATE' and (to_jsonb(new)-'entitlement_version')=(to_jsonb(old)-'entitlement_version') then return new;end if;
 update public.chamber_accounts set revision=revision where id=coalesce(new.chamber_id,old.chamber_id);return coalesce(new,old);
end$$;
commit;
