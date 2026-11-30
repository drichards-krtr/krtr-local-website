begin;
create table public.sales_reporting_settings (
 singleton boolean primary key default true check(singleton),automatic_social boolean not null default true,
 social_sync_time time not null default '06:00',lookback_days integer not null default 90 check(lookback_days between 7 and 365),
 workspace_name text not null default 'KRTR Local' check(length(btrim(workspace_name)) between 1 and 200),workspace_id text,
 updated_by uuid references public.sales_profiles(id),updated_at timestamptz not null default now(),check(workspace_id is null or workspace_id ~ '^[a-f0-9]{24}$')
);
insert into public.sales_reporting_settings(singleton) values(true);
create table public.sales_social_accounts (
 id text primary key check(id ~ '^[a-f0-9]{24}$'),workspace_id text not null,channel text not null,
 name text not null,enabled boolean not null default true,last_checked_at timestamptz not null default now()
);
create table public.sales_social_posts (
 id uuid primary key default gen_random_uuid(),account_id text not null references public.sales_social_accounts(id),
 provider_post_id text not null check(length(provider_post_id) between 1 and 100),caption text not null,
 published_at timestamptz not null,published_url text,post_type text not null default '',
 last_checked_at timestamptz not null,unique(account_id,provider_post_id)
);
create index sales_social_posts_publication on public.sales_social_posts(published_at desc,id);
create table public.sales_social_links (
 id uuid primary key,post_id uuid not null references public.sales_social_posts(id),
 agreement_id uuid not null references public.sales_agreements(id),line_id uuid not null,
 organization_id uuid not null references public.sales_organizations(id),district_key text not null,
 episode_id uuid,reason text not null check(length(btrim(reason)) between 1 and 2000),
 linked_by uuid not null references public.sales_profiles(id),linked_at timestamptz not null default now(),
 active boolean not null default true,is_test boolean not null default false,unique(post_id,agreement_id,line_id)
);
create trigger a_inherit_test_status before insert or update on public.sales_social_links for each row execute function sales_private.inherit_test_status('organization_id','sales_organizations');
create index sales_social_links_campaign on public.sales_social_links(agreement_id,line_id);
create table public.sales_metric_observations (
 id uuid primary key default gen_random_uuid(),post_id uuid not null references public.sales_social_posts(id),
 link_id uuid references public.sales_social_links(id),source text not null check(source in ('publer','manual')),
 metric text not null check(metric in ('video_views','reach','engagement','likes','comments','shares','saves','link_clicks','post_clicks')),
 available boolean not null,value bigint check(value between 0 and 9007199254740991),
 basis text not null check(basis in ('post_total','period_total')),period_start date,period_end date,
 as_of timestamptz not null,retrieved_at timestamptz not null default now(),source_ref text not null,
 note text not null default '',supersedes uuid references public.sales_metric_observations(id),
 actor_id uuid references public.sales_profiles(id),event_key text not null,is_test boolean not null default false,
 check((available and value is not null) or (not available and value is null)),
 check((basis='post_total' and period_start is null and period_end is null) or (basis='period_total' and period_start is not null and period_end>=period_start)),
 check((source='publer' and link_id is null and not is_test) or (source='manual' and link_id is not null and actor_id is not null)),
 unique nulls not distinct(post_id,link_id,source,metric,event_key)
);
create index sales_metrics_latest on public.sales_metric_observations(post_id,source,metric,as_of desc,retrieved_at desc);
create index sales_metrics_manual_latest on public.sales_metric_observations(link_id,metric,as_of desc,retrieved_at desc) where source='manual';
create table public.sales_metric_preferences (
 link_id uuid not null references public.sales_social_links(id),metric text not null,
 source text not null check(source in ('auto','manual')),reason text not null,
 actor_id uuid not null references public.sales_profiles(id),updated_at timestamptz not null default now(),primary key(link_id,metric)
);
create table public.sales_social_sync_runs (
 id uuid primary key default gen_random_uuid(),event_key text not null unique,
 state text not null default 'pending' check(state in ('pending','running','complete','failed')),
 from_on date not null,to_on date not null,cursor jsonb not null default '{}',
 attempts integer not null default 0,available_at timestamptz not null default now(),lease_until timestamptz,claim_token uuid,
 started_at timestamptz,finished_at timestamptz,last_error text,posts_checked integer not null default 0,created_at timestamptz not null default now()
);
create index sales_social_sync_pending on public.sales_social_sync_runs(available_at) where state<>'complete';

create function sales_private.social_write(p_link uuid) returns boolean language sql stable security definer set search_path='' as $$
select exists(select 1 from public.sales_social_links l where l.id=p_link and (sales_private.can_edit_customer(l.organization_id) or sales_private.can_manage_district(l.district_key)))$$;
revoke all on function sales_private.social_write(uuid) from public,anon,authenticated;
grant execute on function sales_private.social_write(uuid) to authenticated;
do $$declare tab text;begin foreach tab in array array['sales_reporting_settings','sales_social_accounts','sales_social_posts','sales_social_links','sales_metric_observations','sales_metric_preferences','sales_social_sync_runs'] loop
execute format('alter table public.%I enable row level security',tab);execute format('revoke all on public.%I from public,anon,authenticated',tab);execute format('grant select on public.%I to authenticated',tab);execute format('grant all on public.%I to service_role',tab);
if tab in ('sales_reporting_settings','sales_social_accounts','sales_social_posts','sales_social_sync_runs') then execute format('create policy reporting_staff_read on public.%I for select to authenticated using(sales_private.is_sales_staff())',tab);
elsif tab='sales_social_links' then execute format('create policy reporting_staff_read on public.%I for select to authenticated using(sales_private.social_write(id))',tab);
elsif tab='sales_metric_preferences' then execute format('create policy reporting_staff_read on public.%I for select to authenticated using(sales_private.social_write(link_id))',tab);
else execute format('create policy reporting_staff_read on public.%I for select to authenticated using(sales_private.is_sales_staff() and (source=''publer'' or sales_private.social_write(link_id)))',tab);end if;
if tab in ('sales_social_links','sales_metric_preferences','sales_reporting_settings') then execute format('create trigger %I after insert or update or delete on public.%I for each row execute function sales_private.capture_audit()',tab||'_audit',tab);end if;
end loop;end$$;
create trigger sales_metrics_immutable before update or delete on public.sales_metric_observations for each row execute function sales_private.immutable_record();
create trigger sales_manual_metric_audit after insert on public.sales_metric_observations for each row when(new.source='manual') execute function sales_private.capture_audit();

create function public.sales_configure_reporting(p_enabled boolean,p_time time,p_days integer,p_workspace_name text,p_workspace_id text default null) returns void language plpgsql security definer set search_path='' as $$begin
if not sales_private.is_owner() then raise exception 'Owner authority required for reporting configuration';end if;
update public.sales_reporting_settings set automatic_social=p_enabled,social_sync_time=p_time,lookback_days=p_days,workspace_name=btrim(p_workspace_name),workspace_id=nullif(btrim(p_workspace_id),''),updated_by=auth.uid(),updated_at=now();end$$;
revoke all on function public.sales_configure_reporting(boolean,time,integer,text,text) from public,anon;
grant execute on function public.sales_configure_reporting(boolean,time,integer,text,text) to authenticated;

create function public.sales_claim_social_sync(p_force boolean default false) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.sales_reporting_settings;j public.sales_social_sync_runs;day date=(now() at time zone 'America/Chicago')::date;key text;
begin
perform pg_advisory_xact_lock(730081);select * into s from public.sales_reporting_settings;
if not s.automatic_social and not p_force then return null;end if;
select * into j from public.sales_social_sync_runs where state<>'complete' and attempts<12 and available_at<=now() and (lease_until is null or lease_until<now()) order by created_at for update skip locked limit 1;
if not found then
if not p_force and (now() at time zone 'America/Chicago')::time<s.social_sync_time then return null;end if;
key=case when p_force then 'manual:'||floor(extract(epoch from now())/900)::text else 'daily:'||day end;
insert into public.sales_social_sync_runs(event_key,from_on,to_on) values(key,day-s.lookback_days,day) on conflict do nothing;
select * into j from public.sales_social_sync_runs where event_key=key and state<>'complete' and (lease_until is null or lease_until<now()) for update;
if not found then return null;end if;end if;
update public.sales_social_sync_runs set state='running',attempts=attempts+1,claim_token=gen_random_uuid(),lease_until=now()+interval '5 minutes',started_at=coalesce(started_at,now()),last_error=null where id=j.id returning * into j;
return to_jsonb(j)||jsonb_build_object('settings',to_jsonb(s));end$$;
create function public.sales_finish_social_sync(p_id uuid,p_token uuid,p_state text,p_cursor jsonb,p_count integer,p_error text default null) returns void language plpgsql security definer set search_path='' as $$begin
if p_state not in ('pending','complete','failed') or p_count<0 or jsonb_typeof(p_cursor) is distinct from 'object' then raise exception 'Invalid reporting result';end if;
update public.sales_social_sync_runs set state=p_state,cursor=p_cursor,posts_checked=posts_checked+p_count,last_error=left(p_error,1000),lease_until=null,claim_token=null,available_at=now()+interval '5 minutes',finished_at=case when p_state='complete' then now() end where id=p_id and claim_token=p_token and state='running';
if not found then raise exception 'Reporting job lease changed';end if;end$$;
revoke all on function public.sales_claim_social_sync(boolean),public.sales_finish_social_sync(uuid,uuid,text,jsonb,integer,text) from public,anon,authenticated;
grant execute on function public.sales_claim_social_sync(boolean),public.sales_finish_social_sync(uuid,uuid,text,jsonb,integer,text) to service_role;

create function public.sales_store_social_accounts(p_workspace text,p_accounts jsonb) returns void language plpgsql security definer set search_path='' as $$
declare a jsonb;begin
if p_workspace !~ '^[a-f0-9]{24}$' or jsonb_typeof(p_accounts) is distinct from 'array' or jsonb_array_length(p_accounts)>100 then raise exception 'Invalid verified social accounts';end if;
for a in select value from jsonb_array_elements(p_accounts) loop
if a->>'provider' not in ('facebook','instagram','tiktok') or a->>'id' !~ '^[a-f0-9]{24}$' or length(a->>'name') not between 1 and 300 then raise exception 'Unsupported reporting account';end if;
insert into public.sales_social_accounts(id,workspace_id,channel,name) values(a->>'id',p_workspace,a->>'provider',a->>'name') on conflict(id) do update set workspace_id=excluded.workspace_id,channel=excluded.channel,name=excluded.name,enabled=true,last_checked_at=now();end loop;
update public.sales_social_accounts set enabled=false where workspace_id=p_workspace and not exists(select 1 from jsonb_array_elements(p_accounts) as entry(value) where entry.value->>'id'=sales_social_accounts.id);end$$;
create function public.sales_store_social_page(p_run uuid,p_token uuid,p_account text,p_seen timestamptz,p_posts jsonb) returns integer language plpgsql security definer set search_path='' as $$
declare input jsonb;p public.sales_social_posts;last public.sales_metric_observations;metric_key text;number bigint;available boolean;count integer=0;
begin
if not exists(select 1 from public.sales_social_sync_runs where id=p_run and claim_token=p_token and state='running' and lease_until>now()) then raise exception 'Reporting job lease changed';end if;
if not exists(select 1 from public.sales_social_accounts where id=p_account and enabled) or p_seen is null or p_seen>now()+interval '5 minutes' or jsonb_typeof(p_posts) is distinct from 'array' or jsonb_array_length(p_posts)>100 then raise exception 'Invalid reporting page';end if;
for input in select value from jsonb_array_elements(p_posts) loop
if coalesce(input->>'id','') !~ '^[a-zA-Z0-9_-]{1,100}$' or input->>'published_at' is null or length(coalesce(input->>'caption',''))>10000 or jsonb_typeof(input->'metrics') is distinct from 'object' then raise exception 'Invalid published post';end if;
perform pg_advisory_xact_lock(hashtextextended('social:'||p_account||':'||(input->>'id'),0));
select * into p from public.sales_social_posts where account_id=p_account and provider_post_id=input->>'id';
if found and p.last_checked_at>p_seen then continue;end if;
insert into public.sales_social_posts(account_id,provider_post_id,caption,published_at,published_url,post_type,last_checked_at) values(p_account,input->>'id',coalesce(input->>'caption',''),(input->>'published_at')::timestamptz,nullif(input->>'published_url',''),coalesce(input->>'post_type',''),p_seen)
on conflict(account_id,provider_post_id) do update set caption=excluded.caption,published_at=excluded.published_at,published_url=excluded.published_url,post_type=excluded.post_type,last_checked_at=excluded.last_checked_at returning * into p;
foreach metric_key in array array['video_views','reach','engagement','likes','comments','shares','saves','link_clicks','post_clicks'] loop
number=null;available=input->'metrics'->metric_key is not null and input->'metrics'->metric_key<>'null'::jsonb;
if available then if jsonb_typeof(input->'metrics'->metric_key)<>'number' or (input->'metrics'->>metric_key) !~ '^[0-9]+$' then raise exception 'Metrics must be nonnegative integer counts';end if;number=(input->'metrics'->>metric_key)::bigint;end if;
select * into last from public.sales_metric_observations where post_id=p.id and source='publer' and metric=metric_key order by as_of desc,retrieved_at desc,id limit 1;
if last.id is not null and last.available=available and last.value is not distinct from number then continue;end if;
insert into public.sales_metric_observations(post_id,source,metric,available,value,basis,as_of,retrieved_at,source_ref,event_key) values(p.id,'publer',metric_key,available,number,'post_total',p_seen,p_seen,'Publer account '||p_account||' post '||p.provider_post_id,p_run::text||':'||p_seen::text) on conflict do nothing;
end loop;count=count+1;end loop;return count;end$$;
revoke all on function public.sales_store_social_accounts(text,jsonb),public.sales_store_social_page(uuid,uuid,text,timestamptz,jsonb) from public,anon,authenticated;
grant execute on function public.sales_store_social_accounts(text,jsonb),public.sales_store_social_page(uuid,uuid,text,timestamptz,jsonb) to service_role;

create function public.sales_link_social_post(p_id uuid,p_post uuid,p_agreement uuid,p_line uuid,p_reason text,p_episode uuid default null) returns uuid language plpgsql security definer set search_path='' as $$
declare g public.sales_agreements;l jsonb;existing public.sales_social_links;begin
select * into g from public.sales_agreements where id=p_agreement;l=sales_private.agreement_line(p_agreement,p_line);
if l is null or not(sales_private.can_edit_customer(g.organization_id) or sales_private.can_manage_district(l->>'district_key')) then raise exception 'Campaign reporting access denied';end if;
if not exists(select 1 from public.sales_social_posts where id=p_post) then raise exception 'Choose a synced published post';end if;
if p_episode is not null and not exists(select 1 from public.sales_broadcast_placements p join public.sales_broadcast_deliveries d on d.placement_id=p.id where p.agreement_id=g.id and p.line_id=p_line and d.episode_id=p_episode and d.status='delivered') then raise exception 'Episode must have matching delivered placement evidence';end if;
select * into existing from public.sales_social_links where id=p_id or (post_id=p_post and agreement_id=g.id and line_id=p_line) order by id limit 1;
if found then if existing.post_id<>p_post or existing.agreement_id<>g.id or existing.line_id<>p_line or existing.episode_id is distinct from p_episode then raise exception 'Post link identity changed';end if;return existing.id;end if;
insert into public.sales_social_links(id,post_id,agreement_id,line_id,organization_id,district_key,episode_id,reason,linked_by) values(p_id,p_post,g.id,p_line,g.organization_id,l->>'district_key',p_episode,btrim(p_reason),auth.uid());return p_id;end$$;
create function public.sales_set_social_link(p_link uuid,p_active boolean,p_reason text) returns void language plpgsql security definer set search_path='' as $$begin
if not sales_private.social_write(p_link) or p_reason is null or length(btrim(p_reason)) not between 1 and 2000 then raise exception 'Scoped reporting authority and reason required';end if;
update public.sales_social_links set active=p_active,reason=btrim(p_reason) where id=p_link;end$$;
create function public.sales_record_manual_metric(p_id uuid,p_link uuid,p_metric text,p_value bigint,p_available boolean,p_basis text,p_start date,p_end date,p_asof timestamptz,p_source_ref text,p_note text,p_supersedes uuid default null) returns uuid language plpgsql security definer set search_path='' as $$
declare l public.sales_social_links;existing public.sales_metric_observations;begin
select * into l from public.sales_social_links where id=p_link;
if l.id is null or not l.active or not sales_private.social_write(l.id) then raise exception 'Manual reporting access denied';end if;
if p_asof is null or p_asof>now()+interval '5 minutes' or p_source_ref is null or length(btrim(p_source_ref)) not between 1 and 1000 or p_note is null or length(btrim(p_note)) not between 1 and 3000 then raise exception 'Source, actual as-of date and entry/correction reason required';end if;
if p_basis='period_total' and (p_end is null or (p_asof at time zone 'America/Chicago')::date<p_end) then raise exception 'Period total requires a completed measurement period';end if;
if p_supersedes is not null and not exists(select 1 from public.sales_metric_observations x where x.id=p_supersedes and x.post_id=l.post_id and x.metric=p_metric and (x.source='publer' or x.link_id=l.id)) then raise exception 'Correction must reference this post and metric';end if;
select * into existing from public.sales_metric_observations where id=p_id;
if found then if existing.link_id<>l.id or existing.metric<>p_metric or existing.value is distinct from p_value or existing.available is distinct from p_available or existing.as_of<>p_asof or existing.basis<>p_basis or existing.period_start is distinct from p_start or existing.period_end is distinct from p_end or existing.source_ref<>btrim(p_source_ref) or existing.note<>btrim(p_note) or existing.supersedes is distinct from p_supersedes then raise exception 'Manual observation identity changed';end if;return p_id;end if;
insert into public.sales_metric_observations(id,post_id,link_id,source,metric,available,value,basis,period_start,period_end,as_of,source_ref,note,supersedes,actor_id,event_key,is_test) values(p_id,l.post_id,l.id,'manual',p_metric,p_available,p_value,p_basis,p_start,p_end,p_asof,btrim(p_source_ref),btrim(p_note),p_supersedes,auth.uid(),p_id::text,l.is_test);return p_id;end$$;
create function public.sales_set_metric_preference(p_link uuid,p_metric text,p_source text,p_reason text) returns void language plpgsql security definer set search_path='' as $$begin
if not sales_private.social_write(p_link) or p_metric not in ('video_views','reach','engagement','likes','comments','shares','saves','link_clicks','post_clicks') or p_reason is null or length(btrim(p_reason)) not between 1 and 2000 then raise exception 'Scoped metric authority and reason required';end if;
insert into public.sales_metric_preferences(link_id,metric,source,reason,actor_id) values(p_link,p_metric,p_source,btrim(p_reason),auth.uid()) on conflict(link_id,metric) do update set source=excluded.source,reason=excluded.reason,actor_id=excluded.actor_id,updated_at=now();end$$;
revoke all on function public.sales_link_social_post(uuid,uuid,uuid,uuid,text,uuid),public.sales_set_social_link(uuid,boolean,text),public.sales_record_manual_metric(uuid,uuid,text,bigint,boolean,text,date,date,timestamptz,text,text,uuid),public.sales_set_metric_preference(uuid,text,text,text) from public,anon;
grant execute on function public.sales_link_social_post(uuid,uuid,uuid,uuid,text,uuid),public.sales_set_social_link(uuid,boolean,text),public.sales_record_manual_metric(uuid,uuid,text,bigint,boolean,text,date,date,timestamptz,text,text,uuid),public.sales_set_metric_preference(uuid,text,text,text) to authenticated;

create function public.sales_social_report(p_agreement uuid,p_history boolean default false) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare g public.sales_agreements;l record;metric_key text;automatic public.sales_metric_observations;manual public.sales_metric_observations;chosen public.sales_metric_observations;preference text;metrics jsonb;result jsonb='[]';history jsonb;staff boolean;
begin
select * into g from public.sales_agreements where id=p_agreement;if g.id is null or not sales_private.can_read_agreement(g.id) then raise exception 'Reporting access denied';end if;staff=sales_private.operations_staff(g.id);
for l in select link.*,post.caption,post.published_at,post.published_url,post.last_checked_at,account.channel,account.name account_name from public.sales_social_links link join public.sales_social_posts post on post.id=link.post_id join public.sales_social_accounts account on account.id=post.account_id where link.agreement_id=g.id and link.active order by post.published_at,link.id loop
metrics='[]';
foreach metric_key in array array['video_views','reach','engagement','likes','comments','shares','saves','link_clicks','post_clicks'] loop
select * into automatic from public.sales_metric_observations where post_id=l.post_id and source='publer' and metric=metric_key order by as_of desc,retrieved_at desc,id limit 1;
select * into manual from public.sales_metric_observations where link_id=l.id and source='manual' and metric=metric_key order by as_of desc,retrieved_at desc,id limit 1;
select source into preference from public.sales_metric_preferences where link_id=l.id and metric=metric_key;
if preference='manual' then chosen=manual;elsif automatic.available then chosen=automatic;elsif manual.available then chosen=manual;elsif automatic.id is not null then chosen=automatic;else chosen=manual;end if;
metrics=metrics||jsonb_build_array(jsonb_build_object('metric',metric_key,'observation_id',chosen.id,'available',coalesce(chosen.available,false),'value',chosen.value,'source',chosen.source,'basis',chosen.basis,'period_start',chosen.period_start,'period_end',chosen.period_end,'as_of',case when chosen.source='publer' then l.last_checked_at else chosen.as_of end,'value_recorded_at',chosen.retrieved_at,'preference',coalesce(preference,'auto'),'source_ref',case when staff then chosen.source_ref else null end));
end loop;
history=null;
if p_history then select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'metric',o.metric,'source',o.source,'available',o.available,'value',o.value,'basis',o.basis,'period_start',o.period_start,'period_end',o.period_end,'as_of',o.as_of,'recorded_at',o.retrieved_at,'supersedes',o.supersedes,'note',case when staff then o.note else null end) order by o.retrieved_at desc,o.id),'[]'::jsonb) into history from public.sales_metric_observations o where o.post_id=l.post_id and (o.source='publer' or o.link_id=l.id);end if;
result=result||jsonb_build_array(jsonb_build_object('link_id',l.id,'line_id',l.line_id,'post_id',l.post_id,'caption',l.caption,'channel',l.channel,'account_name',l.account_name,'published_at',l.published_at,'published_url',l.published_url,'episode_id',l.episode_id,'is_test',l.is_test,'metrics',metrics,'history',history,'measurement_notice','Whole-post totals as reported by the source. Posting-date filters are not a measurement period. Views and reach are different; these numbers do not prove an individual sponsor was watched or identify unique local people.'));
end loop;return result;end$$;
revoke all on function public.sales_social_report(uuid,boolean) from public,anon;
grant execute on function public.sales_social_report(uuid,boolean) to authenticated;
commit;
