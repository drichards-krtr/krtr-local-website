begin;
set local lock_timeout='5s';
create table public.mykrtr_settings(singleton boolean primary key default true check(singleton),sending_enabled boolean not null default false,from_email text,reply_to text,postal_address text,updated_at timestamptz not null default now());
insert into public.mykrtr_settings(singleton) values(true);
create table public.mykrtr_members(
 id uuid primary key default gen_random_uuid(),user_id uuid not null unique references auth.users on delete cascade,
 display_name text not null default '' check(length(display_name)<=120),cadence text not null default 'daily' check(cadence in ('daily','weekly')),
 preferences jsonb not null default '{"all":true,"events":{},"stories":{}}',include_news boolean not null default true,
 change_emails boolean not null default false,paused boolean not null default false,unsubscribed boolean not null default false,
 consent_version text not null default '2026-12-05',consented_at timestamptz not null default now(),
 entitlement text not null default 'pending' check(entitlement in ('pending','pilot','complimentary','paid','ended')),
 entitled_until timestamptz,preference_version bigint not null default 1,created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create table public.mykrtr_jobs(
 id uuid primary key default gen_random_uuid(),member_id uuid not null references public.mykrtr_members on delete cascade,
 kind text not null check(kind in ('digest','change')),service_date date not null,change_id uuid,
 job_key text not null unique,state text not null default 'queued' check(state in ('queued','claimed','accepted','delivered','failed','review','cancelled','bounced','complained')),
 due_at timestamptz not null default now(),claim_token uuid,lease_until timestamptz,attempts int not null default 0,
 first_submission_at timestamptz,payload jsonb,edition jsonb,recipient text,provider_id text unique,last_error text,
 preference_version bigint not null,created_at timestamptz not null default now(),accepted_at timestamptz,updated_at timestamptz not null default now());
create index mykrtr_jobs_due on public.mykrtr_jobs(state,due_at);
create index mykrtr_jobs_member on public.mykrtr_jobs(member_id,created_at desc);
create table public.mykrtr_seen(member_id uuid not null references public.mykrtr_members on delete cascade,kind text not null,source_id text not null,snapshot jsonb not null,job_id uuid not null references public.mykrtr_jobs on delete cascade,sent_at timestamptz not null default now(),primary key(member_id,kind,source_id));
create table public.mykrtr_event_changes(id uuid primary key default gen_random_uuid(),sequence bigint generated always as identity unique,event_id uuid not null references public.events on delete cascade,source_id text not null,before_data jsonb not null,after_data jsonb not null,occurred_at timestamptz not null default now());
create index mykrtr_changes_event on public.mykrtr_event_changes(event_id,occurred_at desc);
alter table public.mykrtr_jobs add foreign key(change_id) references public.mykrtr_event_changes on delete cascade;
create table public.mykrtr_suppressions(email text primary key,reason text not null,created_at timestamptz not null default now());
create table public.mykrtr_webhook_events(id text primary key,provider_id text not null,event_type text not null,occurred_at timestamptz not null,processed boolean not null default false,created_at timestamptz not null default now());
create table public.mykrtr_audit(id bigint generated always as identity primary key,actor uuid,member_id uuid,action text not null,detail jsonb not null default '{}',created_at timestamptz not null default now());
create table public.mykrtr_rate_limits(key text primary key,bucket bigint not null,hits int not null);
do $$declare t text;begin foreach t in array array['mykrtr_settings','mykrtr_members','mykrtr_jobs','mykrtr_seen','mykrtr_event_changes','mykrtr_suppressions','mykrtr_webhook_events','mykrtr_audit','mykrtr_rate_limits'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon,authenticated',t);
 execute format('grant all on public.%I to service_role',t);
end loop;end $$;
grant usage,select on sequence public.mykrtr_audit_id_seq,public.mykrtr_event_changes_sequence_seq to service_role;
grant select on public.mykrtr_members to authenticated;
create policy member_read_own on public.mykrtr_members for select to authenticated using(user_id=(select auth.uid()));

create function public.mykrtr_save_preferences(p jsonb,p_consent boolean default false) returns public.mykrtr_members language plpgsql security definer set search_path='' as $$
declare m public.mykrtr_members;u uuid:=auth.uid();verified_email text;section text;dimension_key text;ids jsonb;term_id text;preferences jsonb:=p->'preferences';begin
 if u is null then raise exception 'Sign in required';end if;
 select lower(users.email) into verified_email from auth.users where id=u and email_confirmed_at is not null;
 if verified_email is null then raise exception 'Confirm your email first';end if;
 if jsonb_typeof(p) is distinct from 'object' or exists(select 1 from jsonb_object_keys(p) k where k not in ('display_name','cadence','preferences','include_news','change_emails','paused','unsubscribed')) then raise exception 'Invalid preferences';end if;
 if length(coalesce(p->>'display_name',''))>120 or p->>'cadence' not in ('daily','weekly') then raise exception 'Invalid name or cadence';end if;
 if jsonb_typeof(preferences) is distinct from 'object' or jsonb_typeof(preferences->'all') is distinct from 'boolean' or jsonb_typeof(preferences->'events') is distinct from 'object' or jsonb_typeof(preferences->'stories') is distinct from 'object' or length(preferences::text)>20000 then raise exception 'Invalid interests';end if;
 if exists(select 1 from jsonb_object_keys(preferences) k where k not in ('all','events','stories')) then raise exception 'Invalid interests';end if;
 foreach section in array array['events','stories'] loop
 for dimension_key,ids in select key,value from jsonb_each(preferences->section) loop
 if dimension_key not in ('geography','event_category','event_activity','audience','admission','news_category','news_topic','school','building','sport','competition_level','organization') or jsonb_typeof(ids)<>'array' or jsonb_array_length(ids)>100 then raise exception 'Invalid interest field';end if;
 for term_id in select jsonb_array_elements_text(ids) loop
 if not exists(select 1 from public.taxonomy_terms t join public.taxonomy_dimensions d on d.key=t.dimension where t.id::text=term_id and t.dimension=dimension_key and t.active and (case when section='events' then 'event' else 'story' end)=any(d.applies_to) and t.slug not in ('unknown','not-applicable')) then raise exception 'Invalid interest value';end if;
 end loop;end loop;end loop;
 if exists(select 1 from jsonb_each(p) where key in ('include_news','change_emails','paused','unsubscribed') and jsonb_typeof(value)<>'boolean') then raise exception 'Invalid preference state';end if;
 select * into m from public.mykrtr_members where user_id=u for update;
 if not found and not p_consent then raise exception 'Consent is required';end if;
 if found and m.unsubscribed and not coalesce((p->>'unsubscribed')::boolean,false) and not p_consent then raise exception 'Confirm renewed email consent';end if;
 insert into public.mykrtr_members(user_id,display_name,cadence,preferences,include_news,change_emails,paused,unsubscribed)
 values(u,coalesce(p->>'display_name',''),p->>'cadence',preferences,coalesce((p->>'include_news')::boolean,true),coalesce((p->>'change_emails')::boolean,false),coalesce((p->>'paused')::boolean,false),coalesce((p->>'unsubscribed')::boolean,false))
 on conflict(user_id) do update set display_name=excluded.display_name,cadence=excluded.cadence,preferences=excluded.preferences,include_news=excluded.include_news,change_emails=excluded.change_emails,paused=excluded.paused,unsubscribed=excluded.unsubscribed,consented_at=case when p_consent then now() else mykrtr_members.consented_at end,preference_version=mykrtr_members.preference_version+1,updated_at=now() returning * into m;
 -- Only a confirmed, explicit re-subscription may clear an unsubscribe; bounces/complaints require administrator review.
 if p_consent and not m.unsubscribed then delete from public.mykrtr_suppressions where mykrtr_suppressions.email=verified_email and reason='unsubscribed';end if;
 insert into public.mykrtr_audit(actor,member_id,action,detail) values(u,m.id,case when p_consent then 'confirmed_consent' else 'preferences' end,jsonb_build_object('version',m.preference_version));
 return m;end $$;
revoke all on function public.mykrtr_save_preferences(jsonb,boolean) from public,anon;
grant execute on function public.mykrtr_save_preferences(jsonb,boolean) to authenticated;
create function public.mykrtr_rate_limit(p_key text,p_max int) returns boolean language plpgsql security invoker set search_path=public as $$declare n int;b bigint:=floor(extract(epoch from now())/3600);begin
 insert into mykrtr_rate_limits(key,bucket,hits) values(p_key,b,1) on conflict(key) do update set bucket=b,hits=case when mykrtr_rate_limits.bucket=b then mykrtr_rate_limits.hits+1 else 1 end returning hits into n;
 delete from mykrtr_rate_limits where bucket<b-24;
 return n<=p_max;end $$;

-- Only approved, published CMS changes create alerts. Archives/deletions never imply cancellation.
create function public.mykrtr_capture_event_change() returns trigger language plpgsql security definer set search_path='' as $$
declare before_j jsonb;after_j jsonb;begin
 if old.status<>'published' or new.status<>'published' then return new;end if;
 if coalesce(old.real_world_status,'scheduled') in ('canceled','postponed') and coalesce(new.real_world_status,'scheduled') in ('scheduled','rescheduled')
 and not coalesce(new.content_taxonomy->'dimensions'->'event_status'->>'state'='known' and new.content_taxonomy->'dimensions'->'event_status'->'terms'->0->>'slug' in ('scheduled','rescheduled'),false)
 then raise exception 'Restoration requires an explicit verified Scheduled or Rescheduled event status';end if;
 before_j:=jsonb_build_object('id',old.id,'source',coalesce(old.nrcs_source_id,old.id)::text,'title',old.title,'start_at',old.start_at,'end_at',old.end_at,'status',coalesce(old.real_world_status,'scheduled'),'location',concat_ws(', ',old.location_name,old.address,old.city,old.state,old.zip));
 after_j:=jsonb_build_object('id',new.id,'source',coalesce(new.nrcs_source_id,new.id)::text,'title',new.title,'start_at',new.start_at,'end_at',new.end_at,'status',coalesce(new.real_world_status,'scheduled'),'location',concat_ws(', ',new.location_name,new.address,new.city,new.state,new.zip));
 if (before_j-'title') is distinct from (after_j-'title') then insert into public.mykrtr_event_changes(event_id,source_id,before_data,after_data) values(new.id,coalesce(new.nrcs_source_id,new.id)::text,before_j,after_j);end if;
 return new;end $$;
revoke all on function public.mykrtr_capture_event_change() from public,anon,authenticated;
create trigger mykrtr_capture_event_change after update on public.events for each row execute function public.mykrtr_capture_event_change();

create function public.mykrtr_enqueue() returns int language plpgsql security definer set search_path=public as $$
declare today date:=(now() at time zone 'America/Chicago')::date;local_now timestamp:=now() at time zone 'America/Chicago';n int;begin
 if not (select sending_enabled from mykrtr_settings where singleton) then return 0;end if;
 insert into mykrtr_jobs(member_id,kind,service_date,job_key,preference_version)
 select m.id,'digest',today,'digest/'||m.id||'/'||today,m.preference_version from mykrtr_members m join auth.users u on u.id=m.user_id
 where extract(hour from local_now)>=7 and (m.cadence='daily' or extract(isodow from today)=5) and not m.paused and not m.unsubscribed and m.entitlement in ('pilot','complimentary','paid') and m.entitled_until>now() and u.email_confirmed_at is not null and not exists(select 1 from mykrtr_suppressions s where s.email=lower(u.email)) on conflict(job_key) do nothing;
 get diagnostics n=row_count;
 insert into mykrtr_jobs(member_id,kind,service_date,change_id,job_key,preference_version)
 select m.id,'change',today,c.id,'change/'||m.id||'/'||c.id,m.preference_version
 from mykrtr_members m join auth.users u on u.id=m.user_id join mykrtr_seen seen on seen.member_id=m.id and seen.kind='event'
 join lateral(select * from mykrtr_event_changes where source_id=seen.source_id and occurred_at>seen.sent_at order by sequence desc limit 1) c on true
 join events e on e.id=c.event_id and e.status='published'
 where m.change_emails and not m.paused and not m.unsubscribed and m.entitlement in ('pilot','complimentary','paid') and m.entitled_until>now() and u.email_confirmed_at is not null
 and c.occurred_at<now()-interval '10 minutes' and c.occurred_at>now()-interval '7 days'
 and ((c.after_data->>'start_at')::timestamp::date between today and today+6 or (seen.snapshot->>'start_at')::timestamp::date between today and today+6)
 and not exists(select 1 from mykrtr_suppressions s where s.email=lower(u.email))
 on conflict(job_key) do nothing;
 return n;end $$;

create function public.mykrtr_claim() returns setof public.mykrtr_jobs language plpgsql security invoker set search_path=public as $$begin
 if not (select sending_enabled from mykrtr_settings where singleton) then return;end if;
 update mykrtr_jobs set state='review',last_error='Submission may have succeeded; provider idempotency window expired. Reconcile before resending.' where state in ('queued','claimed') and first_submission_at<now()-interval '23 hours';
 return query with due as(select j.id from mykrtr_jobs j where (j.state='queued' and j.due_at<=now() or j.state='claimed' and j.lease_until<now()) and (j.first_submission_at is null or j.first_submission_at>=now()-interval '23 hours') order by j.due_at,j.created_at for update skip locked limit 15)
 update mykrtr_jobs j set state='claimed',claim_token=gen_random_uuid(),lease_until=now()+interval '3 minutes',attempts=j.attempts+1,updated_at=now() from due where j.id=due.id returning j.*;end $$;

create function public.mykrtr_prepare(p_id uuid,p_token uuid,p_payload jsonb,p_edition jsonb,p_email text,p_version bigint) returns jsonb language plpgsql security definer set search_path=public as $$
declare j mykrtr_jobs;m mykrtr_members;address text;begin
 select * into j from mykrtr_jobs where id=p_id and claim_token=p_token and state='claimed' and lease_until>now() for update;if not found then raise exception 'Job lease expired';end if;
 select * into m from mykrtr_members where id=j.member_id for update;
 select lower(email) into address from auth.users where id=m.user_id and email_confirmed_at is not null;
 if not (select sending_enabled from mykrtr_settings where singleton) or m.paused or m.unsubscribed or m.entitlement not in ('pilot','complimentary','paid') or m.entitled_until is null or m.entitled_until<=now() or address is null or address<>lower(p_email) or exists(select 1 from mykrtr_suppressions where email=address) then
 update mykrtr_jobs set state='cancelled',last_error='Delivery no longer eligible' where id=j.id;return null;end if;
 if m.preference_version<>p_version then raise exception 'Preferences changed; reload before submission';end if;
 if j.payload is not null and j.preference_version<>m.preference_version then update mykrtr_jobs set state='review',last_error='Preferences changed after first submission; reconcile delivery' where id=j.id;return null;end if;
 if j.payload is null then
 if m.preference_version<>j.preference_version then update mykrtr_jobs set preference_version=m.preference_version where id=j.id;end if;
 update mykrtr_jobs set payload=p_payload,edition=p_edition,recipient=address,first_submission_at=now() where id=j.id returning * into j;
 elsif j.recipient<>address then update mykrtr_jobs set state='review',last_error='Recipient changed after first submission' where id=j.id;return null;end if;
 return j.payload;end $$;

create function public.mykrtr_finish(p_id uuid,p_token uuid,p_state text,p_provider text,p_error text) returns void language plpgsql security invoker set search_path=public as $$
declare j mykrtr_jobs;item jsonb;event record;begin
 if p_state not in ('accepted','queued','failed','review','cancelled') then raise exception 'Invalid delivery outcome';end if;
 select * into j from mykrtr_jobs where id=p_id and claim_token=p_token and state='claimed' for update;if not found then raise exception 'Stale delivery claim';end if;
 if p_state='accepted' and (p_provider is null or j.payload is null) then raise exception 'Provider confirmation required';end if;
 update mykrtr_jobs set state=p_state,provider_id=p_provider,last_error=left(p_error,500),due_at=now()+make_interval(secs=>least(3600,30*power(2,least(attempts,7))::int)),accepted_at=case when p_state='accepted' then now() end,updated_at=now() where id=j.id;
 if p_state='accepted' then
 for item in select value from jsonb_array_elements(coalesce(j.edition->'ledger','[]')) loop
 insert into mykrtr_seen(member_id,kind,source_id,snapshot,job_id) values(j.member_id,item->>'kind',item->>'source',item->'snapshot',j.id)
 on conflict(member_id,kind,source_id) do update set snapshot=excluded.snapshot,job_id=excluded.job_id,sent_at=now();end loop;
 for event in select * from mykrtr_webhook_events where provider_id=p_provider and not processed loop perform mykrtr_delivery_event(event.id,event.provider_id,event.event_type,event.occurred_at);end loop;
 end if;end $$;

create function public.mykrtr_unsubscribe(p_member uuid) returns void language plpgsql security definer set search_path=public as $$declare address text;begin
 select lower(u.email) into address from mykrtr_members m join auth.users u on u.id=m.user_id where m.id=p_member for update of m;
 if address is null then return;end if;
 update mykrtr_members set unsubscribed=true,preference_version=preference_version+1,updated_at=now() where id=p_member;
 insert into mykrtr_suppressions(email,reason) values(address,'unsubscribed') on conflict(email) do nothing;
 update mykrtr_jobs set state='cancelled',last_error='Unsubscribed' where member_id=p_member and state='queued';
 insert into mykrtr_audit(member_id,action) values(p_member,'unsubscribed');end $$;

create function public.mykrtr_delivery_event(p_id text,p_provider text,p_type text,p_time timestamptz) returns void language plpgsql security invoker set search_path=public as $$declare j mykrtr_jobs;begin
 insert into mykrtr_webhook_events(id,provider_id,event_type,occurred_at) values(p_id,p_provider,p_type,p_time) on conflict do nothing;
 if exists(select 1 from mykrtr_webhook_events where id=p_id and processed) then return;end if;
 select * into j from mykrtr_jobs where provider_id=p_provider for update;if not found then return;end if;
 if p_type in ('email.bounced','email.complained','email.suppressed') then
 insert into mykrtr_suppressions(email,reason) values(j.recipient,p_type) on conflict(email) do update set reason=excluded.reason;
 update mykrtr_jobs set state=case when p_type='email.complained' then 'complained' else 'bounced' end,updated_at=now() where id=j.id;
 elsif p_type='email.delivered' and j.state not in ('bounced','complained') then update mykrtr_jobs set state='delivered',updated_at=now() where id=j.id;
 elsif p_type='email.failed' and j.state='accepted' then update mykrtr_jobs set state='failed',last_error='Provider reported delivery failure',updated_at=now() where id=j.id;end if;
 update mykrtr_webhook_events set processed=true where id=p_id;
end $$;
create function public.mykrtr_admin(p_actor uuid,p_action text,p_member uuid,p_data jsonb) returns void language plpgsql security invoker set search_path=public as $$
declare until_time timestamptz;n int;begin
 if not exists(select 1 from profiles where id=p_actor and is_admin) then raise exception 'Administrator required';end if;
 if p_action='settings' then
 if coalesce(p_data->>'from_email','') !~ '^[a-zA-Z0-9.!#$%&''*+/=?^_`{|}~-]+@krtrlocal\.tv$' or coalesce(p_data->>'reply_to','') !~ '^[^[:space:]@<>]+@[^[:space:]@<>]+\.[^[:space:]@<>]+$' or length(coalesce(p_data->>'postal_address','')) not between 10 and 500 then raise exception 'Valid sender and footer required';end if;
 update mykrtr_settings set from_email=p_data->>'from_email',reply_to=p_data->>'reply_to',postal_address=p_data->>'postal_address',sending_enabled=(p_data->>'sending_enabled')::boolean,updated_at=now() where singleton;
 elsif p_action='grant' then
 if p_data->>'entitlement' not in ('pilot','complimentary','ended') then raise exception 'Invalid entitlement';end if;
 until_time:=case when p_data->>'entitlement'='ended' then null else ((p_data->>'until')::date+1)::timestamp at time zone 'America/Chicago' end;
 if p_data->>'entitlement'<>'ended' and (until_time is null or until_time<=now()) then raise exception 'Future end date required';end if;
 update mykrtr_members set entitlement=p_data->>'entitlement',entitled_until=until_time,updated_at=now() where id=p_member;
 if not found then raise exception 'Member not found';end if;
 elsif p_action='assistance' then
 if length(coalesce(p_data->>'note','')) not between 1 and 2000 then raise exception 'Assistance and consent note required';end if;
 elsif p_action='retry' then
 update mykrtr_jobs set state='queued',due_at=now(),last_error=null where id=(p_data->>'job')::uuid and state in ('failed','queued') and provider_id is null and (first_submission_at is null or first_submission_at>now()-interval '23 hours');
 get diagnostics n=row_count;if n<>1 then raise exception 'Reconcile this delivery before any resend';end if;
 else raise exception 'Unsupported administrative action';end if;
 insert into mykrtr_audit(actor,member_id,action,detail) values(p_actor,p_member,'admin_'||p_action,p_data);
end $$;
revoke all on function public.mykrtr_admin(uuid,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.mykrtr_admin(uuid,text,uuid,jsonb) to service_role;
do $$declare f record;begin for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('mykrtr_enqueue','mykrtr_claim','mykrtr_prepare','mykrtr_finish','mykrtr_unsubscribe','mykrtr_delivery_event','mykrtr_rate_limit') loop execute format('revoke all on function %s from public,anon,authenticated',f.signature);execute format('grant execute on function %s to service_role',f.signature);end loop;end $$;
notify pgrst,'reload schema';
commit;
