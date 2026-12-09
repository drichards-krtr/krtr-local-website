begin;
set local lock_timeout='5s';
create table public.weather_ingestion (
 source text primary key check(source='IA'), enabled boolean not null default false,
 last_attempt timestamptz,last_success timestamptz,source_as_of timestamptz,
 next_attempt timestamptz not null default now(),lease_token uuid,lease_until timestamptz,
 failures integer not null default 0,last_error text,partial boolean not null default false
);
insert into public.weather_ingestion(source) values('IA');
create table public.weather_alert_records (
 id text primary key,hash text not null,material_hash text not null,payload jsonb not null,
 districts text[] not null default '{}',refs text[] not null default '{}',
 sent timestamptz,effective timestamptz,onset timestamptz,ends timestamptz,expires timestamptz,
 lifecycle text not null check(lifecycle in('active','unconfirmed','superseded','cancelled','expired')),
 first_seen timestamptz not null default now(),last_seen timestamptz not null default now()
);
create index weather_alert_districts on public.weather_alert_records using gin(districts);
create index weather_alert_expiry on public.weather_alert_records(expires);
create table public.weather_alert_versions (
 id bigint generated always as identity primary key,alert_id text not null references public.weather_alert_records(id) on delete cascade,
 hash text not null,material_hash text not null,kind text not null,material_changed boolean not null,
 payload jsonb not null,refs text[] not null default '{}',recorded_at timestamptz not null default now(),
 unique(alert_id,hash)
);
alter table public.weather_ingestion enable row level security;
alter table public.weather_alert_records enable row level security;
alter table public.weather_alert_versions enable row level security;
revoke all on public.weather_ingestion,public.weather_alert_records,public.weather_alert_versions from public,anon,authenticated;
grant all on public.weather_ingestion,public.weather_alert_records,public.weather_alert_versions to service_role;
grant usage,select on sequence public.weather_alert_versions_id_seq to service_role;

create function public.weather_claim() returns jsonb language plpgsql security invoker set search_path='' as $$
declare s public.weather_ingestion;t uuid=gen_random_uuid();begin
 select * into s from public.weather_ingestion where source='IA' for update;
 if not s.enabled then return jsonb_build_object('state','disabled');end if;
 if s.next_attempt>now() or s.lease_until>now() then return jsonb_build_object('state','waiting');end if;
 update public.weather_ingestion set last_attempt=now(),lease_token=t,lease_until=now()+interval '2 minutes',next_attempt=now()+interval '60 seconds' where source='IA';
 return jsonb_build_object('state','claimed','token',t,'last_success',s.last_success);
end$$;

create function public.weather_finish(p_token uuid,p_entries jsonb,p_active text[],p_as_of timestamptz,p_partial boolean,p_error text default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare s public.weather_ingestion;e jsonb;p jsonb;r public.weather_alert_records;ref_ids text[];d text[];kind text;stamp timestamptz;prior_material text;accepted integer=0;begin
 select * into s from public.weather_ingestion where source='IA' for update;
 if s.lease_token is distinct from p_token or p_token is null or s.lease_until<=now() then raise exception 'Weather ingestion lease is invalid';end if;
 if not s.enabled then update public.weather_ingestion set lease_token=null,lease_until=null where source='IA';return jsonb_build_object('state','disabled');end if;
 if p_error is not null then
  update public.weather_ingestion set failures=failures+1,last_error=left(p_error,300),lease_token=null,lease_until=null,next_attempt=now()+make_interval(secs=>least(900,(60*power(2,least(failures,4)))::int)) where source='IA';
  return jsonb_build_object('state','unavailable');
 end if;
 if p_as_of is null or p_as_of>now()+interval '5 minutes' or now()-p_as_of>interval '5 minutes' or jsonb_typeof(p_entries) is distinct from 'array' or jsonb_array_length(p_entries)>2000 or p_active is null or p_partial is null then raise exception 'Incomplete or stale NWS batch';end if;
 for e in select value from jsonb_array_elements(p_entries) with ordinality order by value->'payload'->'properties'->>'sent',ordinality loop
  p=e->'payload'->'properties';stamp=(p->>'sent')::timestamptz;
  if e->>'id' is null or e->>'id' is distinct from p->>'id' or length(e->>'id')>1000 or p->>'status' is distinct from 'Actual' or p->>'scope' is distinct from 'Public' or coalesce(p->>'messageType','') not in('Alert','Update','Cancel') or stamp is null or e->>'hash' !~ '^[a-f0-9]{64}$' or e->>'materialHash' !~ '^[a-f0-9]{64}$' then raise exception 'Invalid NWS record';end if;
  ref_ids=array(select jsonb_array_elements_text(e->'refs'));d=array(select jsonb_array_elements_text(e->'districts'));
  if not d<@array['dlpc'] then raise exception 'Unapproved weather geography';end if;
  select * into r from public.weather_alert_records where id=e->>'id';
  prior_material=r.material_hash;
  if prior_material is null then select material_hash into prior_material from public.weather_alert_records where id=any(ref_ids) order by sent desc limit 1;end if;
  kind=case when p->>'messageType'='Cancel' then 'cancellation' when r.id is not null and r.hash<>e->>'hash' then 'correction' when p->>'messageType'='Update' then 'update' else 'initial' end;
  insert into public.weather_alert_records(id,hash,material_hash,payload,districts,refs,sent,effective,onset,ends,expires,lifecycle)
  values(e->>'id',e->>'hash',e->>'materialHash',e->'payload',d,ref_ids,stamp,(p->>'effective')::timestamptz,(p->>'onset')::timestamptz,(p->>'ends')::timestamptz,(p->>'expires')::timestamptz,case when p->>'messageType'='Cancel' then 'cancelled' else 'active' end)
  on conflict(id) do update set hash=excluded.hash,material_hash=excluded.material_hash,payload=excluded.payload,districts=excluded.districts,refs=excluded.refs,sent=excluded.sent,effective=excluded.effective,onset=excluded.onset,ends=excluded.ends,expires=excluded.expires,last_seen=now(),lifecycle=excluded.lifecycle
  where excluded.sent>=weather_alert_records.sent;
  insert into public.weather_alert_versions(alert_id,hash,material_hash,kind,material_changed,payload,refs) values(e->>'id',e->>'hash',e->>'materialHash',kind,prior_material is distinct from e->>'materialHash',e->'payload',ref_ids) on conflict(alert_id,hash) do nothing;
  accepted=accepted+1;
 end loop;
 -- Apply references after all records: ordering/replay cannot resurrect predecessors.
 for e in select value from jsonb_array_elements(p_entries) loop
  p=e->'payload'->'properties';
  if p->>'messageType' in('Update','Cancel') then
   update public.weather_alert_records set lifecycle=case when p->>'messageType'='Cancel' then 'cancelled' else 'superseded' end
   where id in(select jsonb_array_elements_text(e->'refs')) and id<>e->>'id' and sent<=(p->>'sent')::timestamptz;
  end if;
 end loop;
 update public.weather_alert_records set lifecycle='expired' where lifecycle in('active','unconfirmed') and least(ends,expires)<=now();
 update public.weather_alert_records set lifecycle='unconfirmed' where lifecycle='active' and not id=any(p_active);
 update public.weather_alert_records set lifecycle='active',last_seen=now() where lifecycle='unconfirmed' and id=any(p_active);
 update public.weather_ingestion set last_success=now(),source_as_of=p_as_of,failures=0,last_error=null,partial=p_partial,lease_token=null,lease_until=null where source='IA';
 delete from public.weather_alert_versions where id in(select id from public.weather_alert_versions where recorded_at<now()-interval '90 days' order by id limit 1000);
 delete from public.weather_alert_records where id in(select id from public.weather_alert_records where lifecycle not in('active','unconfirmed') and last_seen<now()-interval '90 days' order by last_seen limit 1000);
 return jsonb_build_object('state','processed','records',accepted);
end$$;

create function public.weather_public_status(p_district text) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('enabled',s.enabled and p_district='dlpc','asOf',s.source_as_of,'lastAttempt',s.last_attempt,'lastSuccess',s.last_success,'nextAttempt',s.next_attempt,'failures',s.failures,
 'partial',s.partial or exists(select 1 from public.weather_alert_records a where p_district=any(a.districts) and a.lifecycle='unconfirmed' and least(a.ends,a.expires)>now()),
 'features',case when s.enabled and p_district='dlpc' then (select coalesce(jsonb_agg(a.payload order by a.sent desc),'[]') from public.weather_alert_records a where p_district=any(a.districts) and a.lifecycle in('active','unconfirmed') and least(a.ends,a.expires)>now() and a.effective<=now()) else '[]'::jsonb end)
 from public.weather_ingestion s where s.source='IA'
$$;
revoke all on function public.weather_claim(),public.weather_finish(uuid,jsonb,text[],timestamptz,boolean,text),public.weather_public_status(text) from public,anon,authenticated;
grant execute on function public.weather_claim(),public.weather_finish(uuid,jsonb,text[],timestamptz,boolean,text) to service_role;
grant execute on function public.weather_public_status(text) to anon,authenticated,service_role;
commit;
