begin;
set local lock_timeout='5s';
alter table public.chamber_accounts add column revision bigint not null default 1;

create function public.chamber_bump_revision() returns trigger language plpgsql set search_path='' as $$
begin new.revision=old.revision+1;return new;end$$;
revoke all on function public.chamber_bump_revision() from public,anon,authenticated;
create trigger chamber_account_revision before update on public.chamber_accounts
for each row execute function public.chamber_bump_revision();

create function public.chamber_coverage_revision() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 update public.chamber_accounts set revision=revision where id=coalesce(new.chamber_id,old.chamber_id);
 return coalesce(new,old);
end$$;
revoke all on function public.chamber_coverage_revision() from public,anon,authenticated;
create trigger chamber_coverage_revision after insert or update or delete on public.chamber_district_coverage
for each row execute function public.chamber_coverage_revision();

-- All admin writers, including legacy NRCS, take the same per-account lock.
create or replace function public.save_chamber_account(p_account jsonb,p_coverage jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare account_id uuid=(p_account->>'id')::uuid;affected jsonb;
begin
 perform pg_advisory_xact_lock(hashtextextended('chamber:'||account_id::text,0));
 insert into public.chamber_accounts(id,name,city,contact_name,contact_email,contact_phone,notes,active)
 values(account_id,p_account->>'name',p_account->>'city',p_account->>'contact_name',p_account->>'contact_email',p_account->>'contact_phone',p_account->>'notes',(p_account->>'active')::boolean)
 on conflict(id) do update set name=excluded.name,city=excluded.city,contact_name=excluded.contact_name,
 contact_email=excluded.contact_email,contact_phone=excluded.contact_phone,notes=excluded.notes,active=excluded.active;
 update public.chamber_district_coverage set active=false where chamber_id=account_id and not(p_coverage?district_key);
 insert into public.chamber_district_coverage(chamber_id,district_key,active)
 select account_id,key,value::boolean from jsonb_each_text(p_coverage)
 on conflict(chamber_id,district_key) do update set active=excluded.active;
 select coalesce(jsonb_agg(district_key order by district_key),'[]'::jsonb) into affected
 from public.chamber_district_coverage where chamber_id=account_id;
 return jsonb_build_object('id',account_id,'affected_districts',affected);
end$$;

-- One SQL snapshot prevents mixed account revisions and district coverage reads.
create function public.chamber_admin_catalog() returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
 'accounts',coalesce((select jsonb_agg(a order by a.name,a.id) from public.chamber_accounts a),'[]'::jsonb),
 'coverage',coalesce((select jsonb_agg(c order by c.chamber_id,c.district_key) from public.chamber_district_coverage c),'[]'::jsonb),
 'districts',coalesce((select jsonb_agg(d order by d.display_name,d.district_key) from
 (select district_key,display_name from public.districts) d),'[]'::jsonb))
$$;
revoke all on function public.chamber_admin_catalog() from public,anon,authenticated;
grant execute on function public.chamber_admin_catalog() to service_role;

create table public.chamber_admin_mutations(
 request_id uuid primary key,account_id uuid not null references public.chamber_accounts(id),
 payload jsonb not null,receipt jsonb not null,created_at timestamptz not null default now());
alter table public.chamber_admin_mutations enable row level security;
revoke all on public.chamber_admin_mutations from public,anon,authenticated;
grant select,insert on public.chamber_admin_mutations to service_role;

create function public.save_chamber_account_checked(p_account jsonb,p_coverage jsonb,p_expected bigint,p_request uuid,p_allowed text[])
returns jsonb language plpgsql security invoker set search_path='' as $$
declare target uuid=(p_account->>'id')::uuid;existing public.chamber_accounts;prior public.chamber_admin_mutations;
 desired jsonb=jsonb_build_object('account',p_account,'coverage',p_coverage,'expected',p_expected);receipt jsonb;
begin
 if p_request is null or jsonb_typeof(p_coverage)<>'object' then raise exception 'Invalid Chamber save';end if;
 perform pg_advisory_xact_lock(hashtextextended('chamber-request:'||p_request::text,0));
 perform pg_advisory_xact_lock(hashtextextended('chamber:'||target::text,0));
 select * into existing from public.chamber_accounts where id=target for update;
 -- NULL scope is the trusted Sales owner's authority. Empty scope grants nothing.
 if p_allowed is not null then
   if cardinality(p_allowed)=0 then raise exception using errcode='42501',message='Chamber scope denied';end if;
   if exists(select 1 from jsonb_each(p_coverage) x where not(x.key=any(p_allowed)) and
      not exists(select 1 from public.chamber_district_coverage c where c.chamber_id=target and c.district_key=x.key and to_jsonb(c.active)=x.value))
   or exists(select 1 from public.chamber_district_coverage c where c.chamber_id=target and not(c.district_key=any(p_allowed)) and (p_coverage->c.district_key is distinct from to_jsonb(c.active)))
   then raise exception using errcode='42501',message='Out-of-scope coverage must be preserved';end if;
   if existing.id is null then
     if not exists(select 1 from jsonb_each(p_coverage) x where x.key=any(p_allowed) and x.value='true'::jsonb) then raise exception using errcode='42501',message='An authorized active district is required';end if;
   elsif (select to_jsonb(existing)-'revision') is distinct from p_account and
     (not exists(select 1 from public.chamber_district_coverage c where c.chamber_id=target) or
      exists(select 1 from public.chamber_district_coverage c where c.chamber_id=target and not(c.district_key=any(p_allowed))))
   then raise exception using errcode='42501',message='Shared account details require authority over every associated district';end if;
 end if;
 select * into prior from public.chamber_admin_mutations where request_id=p_request;
 if found then
   if prior.payload<>desired then raise exception using errcode='40001',message='Save identity was already used for different changes';end if;
   return prior.receipt;
 end if;
 if existing.revision is distinct from p_expected then raise exception using errcode='40001',message='This Chamber changed. Reload it before saving again.';end if;
 receipt=public.save_chamber_account(p_account,p_coverage);
 receipt=receipt||jsonb_build_object('revision',(select revision from public.chamber_accounts where id=target));
 insert into public.chamber_admin_mutations(request_id,account_id,payload,receipt) values(p_request,target,desired,receipt);
 return receipt;
end$$;
revoke all on function public.save_chamber_account_checked(jsonb,jsonb,bigint,uuid,text[]) from public,anon,authenticated;
grant execute on function public.save_chamber_account_checked(jsonb,jsonb,bigint,uuid,text[]) to service_role;
notify pgrst,'reload schema';
commit;
