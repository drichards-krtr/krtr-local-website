begin;
create table public.sales_operation_settings(singleton boolean primary key default true check(singleton),short_renewal_days integer not null default 7 check(short_renewal_days between 1 and 90),long_renewal_days integer not null default 30 check(long_renewal_days between 1 and 365),reminder_time time not null default '09:00',summary_times time[] not null default array['14:00'::time],updated_by uuid references public.sales_profiles(id),updated_at timestamptz not null default now(),check(cardinality(summary_times) between 1 and 6));
insert into public.sales_operation_settings(singleton) values(true);
alter table public.sales_operation_settings enable row level security;
revoke all on public.sales_operation_settings from public,anon,authenticated;
grant select on public.sales_operation_settings to authenticated;
grant all on public.sales_operation_settings to service_role;
create policy settings_owner_read on public.sales_operation_settings for select to authenticated using(sales_private.is_owner());
create trigger operation_settings_audit after update on public.sales_operation_settings for each row execute function sales_private.capture_audit();
create function public.sales_configure_operations(p_short integer,p_long integer,p_reminder time,p_summaries time[]) returns void language plpgsql security definer set search_path='' as $$begin
if not sales_private.is_owner() or array_position(p_summaries,null) is not null then raise exception 'Owner and valid reporting times required';end if;
update public.sales_operation_settings set short_renewal_days=p_short,long_renewal_days=p_long,reminder_time=p_reminder,summary_times=p_summaries,updated_by=auth.uid(),updated_at=now();end$$;
revoke all on function public.sales_configure_operations(integer,integer,time,time[]) from public,anon;
grant execute on function public.sales_configure_operations(integer,integer,time,time[]) to authenticated;

create function sales_private.operations_tasks() returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb='[]';g public.sales_agreements;i public.sales_invoices;r public.sales_operation_requests;renew public.sales_renewal_requests;l jsonb;d date;due date;ready jsonb;fingerprint text;today date=(sales_private.ops_now() at time zone 'America/Chicago')::date;begin
for g in select * from public.sales_agreements where not is_test loop
for i in select * from public.sales_invoices where agreement_id=g.id and (sales_private.invoice_due(id)>0 or payment_review_required or inventory_status='payment_conflict') loop
result=result||jsonb_build_array(jsonb_build_object('key','invoice:'||i.id,'kind',case when i.payment_review_required or i.inventory_status='payment_conflict' then 'payment_review' else 'payment' end,'agreement_id',g.id,'organization_id',g.organization_id,'district',g.district_keys[1],'message',case when i.payment_review_required then 'Payment requires manager reconciliation.' when i.inventory_status='payment_conflict' then 'Cleared payment has an inventory conflict. Agree valid new dates or a remedy.' else 'Invoice payment has not cleared in full. Chamber cancellation does not release outstanding signed obligations.' end,'due_on',(i.due_at at time zone 'America/Chicago')::date,'fingerprint',md5(i.id||':'||sales_private.invoice_due(i.id)||':'||i.payment_review_required||':'||i.inventory_status),'path','/agreements/'||g.id));end loop;
for l in select sales_private.agreement_line(g.id,(x->>'line_id')::uuid) from jsonb_array_elements(g.snapshot->'lines') x loop
if l->>'product_code'='CH1' then continue;end if;
select min(value::date) into d from jsonb_array_elements_text(l->'run_dates') where value::date>=today and value::date<=today+30 and not sales_private.service_stopped(g.id,(l->>'line_id')::uuid,value::date);
if d is null then continue;end if;ready=sales_private.creative_readiness(g.id,(l->>'line_id')::uuid,d);
if exists(select 1 from jsonb_array_elements(ready->'blocks') b where b->>'code' not in ('payment','inventory','cancelled','test_customer')) then
due=(sales_private.approval_deadline(g.id,(l->>'line_id')::uuid,d) at time zone 'America/Chicago')::date;
if exists(select 1 from jsonb_array_elements(ready->'blocks') b where b->>'code'='inputs') then due=least(due,coalesce((select (x->>'production_inputs_due_on')::date from jsonb_array_elements(l->'deadlines') x where (x->>'run_on')::date=d limit 1),(l->'deadlines'->0->>'production_inputs_due_on')::date));end if;
select md5(ready::text||coalesce(string_agg(a.id||':'||a.current_version||':'||a.intake_version,',' order by a.id),'')) into fingerprint from public.sales_assets a where a.organization_id=g.organization_id;
result=result||jsonb_build_array(jsonb_build_object('key','readiness:'||g.id||':'||(l->>'line_id')||':'||d,'kind','readiness','agreement_id',g.id,'organization_id',g.organization_id,'district',l->>'district_key','message','Advertising inputs, exact-version approval or production handoff needs action. Review the current campaign requirements.','due_on',due,'fingerprint',fingerprint,'path','/campaigns/'||g.id));end if;end loop;
for r in select * from public.sales_operation_requests where agreement_id=g.id and state in ('requested','awaiting_customer') loop result=result||jsonb_build_array(jsonb_build_object('key','operation:'||r.id,'kind','operation','agreement_id',g.id,'organization_id',g.organization_id,'district',r.district_key,'message',case when r.state='requested' then 'A campaign change needs a scoped manager decision.' else 'A proposed date amendment needs the customer signature.' end,'due_on',today,'fingerprint',md5(r.id||':'||r.state),'path','/operations?agreement='||g.id));end loop;
for renew in select * from public.sales_renewal_requests where agreement_id=g.id and state='requested' loop l=sales_private.agreement_line(g.id,renew.line_id);result=result||jsonb_build_array(jsonb_build_object('key','renewal:'||renew.id,'kind','renewal_request','agreement_id',g.id,'organization_id',g.organization_id,'district',l->>'district_key','message','Prepare the requested renewal proposal at current prices.','due_on',today,'fingerprint',renew.id,'path','/operations?agreement='||g.id));end loop;
end loop;
return result;end$$;
revoke all on function sales_private.operations_tasks() from public,anon,authenticated;

create function sales_private.operation_recipient(p_user uuid,p_task jsonb,p_customers boolean default false) returns boolean language sql stable security definer set search_path='' as $$
select exists(select 1 from public.sales_profiles profile where profile.id=p_user and profile.active and (
 exists(select 1 from public.sales_owner where user_id=p_user)
 or exists(select 1 from public.sales_organizations org join public.sales_staff_scopes s on s.user_id=p_user where org.id=(p_task->>'organization_id')::uuid and org.salesperson_id=p_user and s.role='salesperson' and s.district_key=p_task->>'district')
 or exists(select 1 from public.sales_staff_scopes s join public.sales_districts d on d.district_key=p_task->>'district' where s.user_id=p_user and ((s.role='district_manager' and s.district_key=d.district_key) or (s.role='regional_manager' and s.region_id=d.region_id)))
 or (p_customers and exists(select 1 from public.sales_organization_members m where m.organization_id=(p_task->>'organization_id')::uuid and m.user_id=p_user and m.can_view))));$$;
revoke all on function sales_private.operation_recipient(uuid,jsonb,boolean) from public,anon,authenticated;
create function public.sales_operations_work() returns jsonb language plpgsql security definer set search_path='' as $$begin
if not sales_private.active_user() then raise exception 'Active account required';end if;
return coalesce((select jsonb_agg(task) from jsonb_array_elements(sales_private.operations_tasks()) task where sales_private.can_read_agreement((task->>'agreement_id')::uuid) and sales_private.operation_recipient(auth.uid(),task,true)),'[]'::jsonb);end$$;
revoke all on function public.sales_operations_work() from public,anon;
grant execute on function public.sales_operations_work() to authenticated;

create table sales_private.operation_notice_conditions(event_key text primary key,task_key text,fingerprint text,agreement_id uuid,kind text not null,created_at timestamptz not null default now());
alter table sales_private.operation_notice_conditions enable row level security;
revoke all on sales_private.operation_notice_conditions from public,anon,authenticated;
create function sales_private.operation_notice(p_task jsonb,p_key text,p_message text,p_customers boolean) returns void language plpgsql security definer set search_path='' as $$declare recipient uuid;begin
insert into sales_private.operation_notice_conditions(event_key,task_key,fingerprint,agreement_id,kind) values(p_key,p_task->>'key',p_task->>'fingerprint',(p_task->>'agreement_id')::uuid,p_task->>'kind') on conflict do nothing;
for recipient in select id from public.sales_profiles p where sales_private.operation_recipient(p.id,p_task,p_customers) loop
insert into public.sales_notifications(recipient_id,event_key,organization_id,district_key,message,action_path) values(recipient,p_key,(p_task->>'organization_id')::uuid,p_task->>'district',p_message,p_task->>'path') on conflict do nothing;
insert into sales_private.asset_notice_outbox(event_key,recipient_id,subject,message,action_path) values(p_key,recipient,'KRTR Sales: campaign action',p_message,p_task->>'path') on conflict do nothing;
end loop;end$$;
revoke all on function sales_private.operation_notice(jsonb,text,text,boolean) from public,anon,authenticated;
create function public.sales_generate_operation_notices() returns integer language plpgsql security definer set search_path='' as $$
declare tasks jsonb;task jsonb;s public.sales_operation_settings;today date=(sales_private.ops_now() at time zone 'America/Chicago')::date;local_time time=(sales_private.ops_now() at time zone 'America/Chicago')::time;due date;phase text;key text;count integer=0;g public.sales_agreements;l jsonb;first_day date;last_day date;lead integer;slot time;owner_id uuid;n integer;begin
perform pg_advisory_xact_lock(730082);select * into s from public.sales_operation_settings;tasks=sales_private.operations_tasks();
-- Cancel queued work reminders whose source has resolved or changed before delivery.
delete from sales_private.asset_notice_outbox o using sales_private.operation_notice_conditions c where o.event_key=c.event_key and o.sent_at is null and c.task_key is not null and not exists(select 1 from jsonb_array_elements(tasks) t where t->>'key'=c.task_key and t->>'fingerprint'=c.fingerprint);
if local_time>=s.reminder_time then
for task in select value from jsonb_array_elements(tasks) loop
due=(task->>'due_on')::date;phase=case when today=due then 'deadline' when today=sales_private.business_shift(due,-2) then 'two-business-days' when task->>'kind' in ('operation','renewal_request','payment_review') then 'action' else null end;
if phase is null then continue;end if;
key='ops-task:'||(task->>'key')||':'||(task->>'fingerprint')||':'||phase;
perform sales_private.operation_notice(task,key,(task->>'message')||' Deadline: '||due||' (Central).',task->>'kind' in ('payment','readiness'));count=count+1;end loop;
for g in select * from public.sales_agreements where not is_test loop
-- Campaign milestones use one agreement-wide first/last date, not every Special.
select min(run_day),max(run_day) into first_day,last_day from (select rd.date_value::date as run_day from jsonb_array_elements(g.snapshot->'lines') x cross join lateral jsonb_array_elements_text(sales_private.agreement_line(g.id,(x->>'line_id')::uuid)->'run_dates') as rd(date_value) where not sales_private.service_stopped(g.id,(x->>'line_id')::uuid,rd.date_value::date) union all select d::date from jsonb_array_elements(g.snapshot->'lines') x cross join lateral generate_series((x->>'start_date')::timestamp,(x->>'end_date')::timestamp,interval '1 day') d where x->>'product_code'='CH1' and not sales_private.service_stopped(g.id,(x->>'line_id')::uuid,d::date)) days;
if first_day is null then continue;end if;
task=jsonb_build_object('agreement_id',g.id,'organization_id',g.organization_id,'district',g.district_keys[1],'path','/reporting/'||g.id,'kind','milestone');
if today=first_day then perform sales_private.operation_notice(task,'ops-start:'||g.id,'The scheduled campaign start date has arrived. Check current readiness and fulfillment; this notice does not confirm delivery.',true);end if;
if today=last_day+1 then perform sales_private.operation_notice(task,'ops-end:'||g.id,'The current campaign term has ended. Review delivery evidence, open remedies and the performance report.',true);end if;
lead=case when last_day-first_day+1<=28 then s.short_renewal_days else s.long_renewal_days end;
if today=last_day-lead and not exists(select 1 from public.sales_renewal_requests where agreement_id=g.id) then perform sales_private.operation_notice(task,'ops-renewal:'||g.id||':'||last_day,'The campaign term ends '||last_day||'. Request a renewal proposal if you would like another term. A new agreement and payment are required.',true);end if;
end loop;end if;
foreach slot in array s.summary_times loop if local_time<slot then continue;end if;
for owner_id in select o.user_id from public.sales_owner o join public.sales_profiles p on p.id=o.user_id and p.active loop
key='ops-summary:'||today||':'||slot;select count(*) into n from jsonb_array_elements(tasks);
insert into sales_private.asset_notice_outbox(event_key,recipient_id,subject,message,action_path) values(key,owner_id,'KRTR Sales: unresolved work summary',n||' unresolved campaign or finance actions. Open the dashboard for current status; marking a notification read does not resolve the work.','/dashboard') on conflict do nothing;
end loop;end loop;return count;end$$;
revoke all on function public.sales_generate_operation_notices() from public,anon,authenticated;
grant execute on function public.sales_generate_operation_notices() to service_role;

create function sales_private.operation_notice_relevant(p_event text,p_recipient uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare condition sales_private.operation_notice_conditions;task jsonb;begin
select * into condition from sales_private.operation_notice_conditions where event_key=p_event;if not found then return true;end if;
if condition.task_key is not null then
select t into task from jsonb_array_elements(sales_private.operations_tasks()) t where t->>'key'=condition.task_key and t->>'fingerprint'=condition.fingerprint;
return task is not null and sales_private.operation_recipient(p_recipient,task,true);
end if;
return exists(select 1 from public.sales_agreements g where g.id=condition.agreement_id and not g.is_test and exists(select 1 from jsonb_array_elements(g.snapshot->'lines') l cross join lateral generate_series((l->>'start_date')::timestamp,(l->>'end_date')::timestamp,interval '1 day') d where not sales_private.service_stopped(g.id,(l->>'line_id')::uuid,d::date)));
end$$;
revoke all on function sales_private.operation_notice_relevant(text,uuid) from public,anon,authenticated;
create or replace function public.sales_claim_asset_notices() returns jsonb language plpgsql security definer set search_path='' as $$
 declare result jsonb;
 begin
 with pending as (select o.id from sales_private.asset_notice_outbox o where exists(select 1 from public.sales_profiles p join auth.users u on u.id=p.id where p.id=o.recipient_id and p.active and u.email_confirmed_at is not null) and sales_private.operation_notice_relevant(o.event_key,o.recipient_id) and sent_at is null and attempts<8 and available_at<=now() and (locked_until is null or locked_until<now()) order by case when o.event_key like 'broadcast-exception:%' then 0 when o.event_key like 'broadcast-missing:%' then 1 else 2 end,o.available_at,o.id for update skip locked limit 5), claimed as (
 update sales_private.asset_notice_outbox o set claim_token=gen_random_uuid(),locked_until=now()+interval '2 minutes',attempts=attempts+1 from pending p where o.id=p.id returning o.*)
 select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'claim_token',c.claim_token,'email',u.email,'subject',c.subject,'message',c.message,'action_path',c.action_path)),'[]') into result from claimed c join auth.users u on u.id=c.recipient_id join public.sales_profiles p on p.id=u.id where p.active and u.email_confirmed_at is not null;return result;end;
$$;
commit;
