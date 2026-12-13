-- Installed into the CMS migration by scripts/official-alerts-seed.cjs.
-- Batches retain exact membership/payload across retries; no regrouping after an
-- uncertain provider outcome. Current consent is checked again before each send.
create table public.official_alert_email_batches(
 id uuid primary key default gen_random_uuid(),job_ids uuid[] not null,payload jsonb not null,
 state text not null default 'queued' check(state in ('queued','claimed','accepted','failed','review')),
 lease_token uuid,lease_until timestamptz,attempts integer not null default 0,due_at timestamptz not null default now(),
 first_submission_at timestamptz,last_error text,priority integer not null default 2
);
alter table public.official_alert_email_batches enable row level security;
revoke all on public.official_alert_email_batches from anon,authenticated;
grant all on public.official_alert_email_batches to service_role;
create index official_batches_due on public.official_alert_email_batches(state,priority,due_at);
create index official_batches_lease on public.official_alert_email_batches(lease_until) where state='claimed';
create function public.official_alert_email_claim_inputs() returns setof jsonb language sql security invoker set search_path=public as $$
 with claimed as(select * from official_alert_email_claim())
 select to_jsonb(c)||jsonb_build_object('email',lower(u.email),'snapshot',coalesce(current.snapshot,h.snapshot),'current_version',coalesce(s.preference_version,0))
 from claimed c join auth.users u on u.id=c.user_id join official_alert_public_history h on h.alert_id=c.alert_id and h.revision=c.revision
 left join official_alert_public current on current.id=c.alert_id
 left join official_alert_subscriptions s on s.user_id=c.user_id
$$;
create function public.official_alert_email_create_batch(p jsonb) returns uuid language plpgsql security invoker set search_path=public as $$
declare item jsonb;j official_alert_email_jobs;prepared jsonb;payload jsonb:='[]';ids uuid[]:='{}';bid uuid;begin
 if jsonb_typeof(p)<>'array' or jsonb_array_length(p)>100 then raise exception 'Batch size must be at most 100';end if;
 if not(select delivery_enabled from official_alert_email_settings where singleton) then return null;end if;
 for item in select * from jsonb_array_elements(p) loop
  select * into j from official_alert_email_jobs where id=(item->>'id')::uuid and lease_token=(item->>'token')::uuid and state='claimed' and lease_until>now() for update;
  if not found then continue;end if;
  prepared:=official_alert_email_prepare(j.id,j.lease_token,item->'payload',(item->>'version')::bigint);
  if prepared is not null then payload:=payload||jsonb_build_array(prepared);ids:=array_append(ids,j.id);end if;
 end loop;
 if cardinality(ids)=0 then return null;end if;
 insert into official_alert_email_batches(job_ids,payload,priority) values(ids,payload,(select min(case h.snapshot->>'priority' when 'critical' then 0 when 'urgent' then 1 else 2 end) from official_alert_email_jobs queued join official_alert_public_history h on h.alert_id=queued.alert_id and h.revision=queued.revision where queued.id=any(ids))) returning id into bid;
 update official_alert_email_jobs set state='batched' where id=any(ids);
 return bid;
end $$;
create function public.official_alert_email_batch_claim() returns setof public.official_alert_email_batches language plpgsql security invoker set search_path=public as $$begin
 if not(select delivery_enabled from official_alert_email_settings where singleton) then return;end if;
 update official_alert_email_batches set state='review',last_error='Provider idempotency window expired; reconcile before retry' where state in ('queued','claimed') and first_submission_at<now()-interval '23 hours';
 return query with due as(select id from official_alert_email_batches where state='queued' and due_at<=now() or state='claimed' and lease_until<now() order by priority,due_at for update skip locked limit 1)
 update official_alert_email_batches b set state='claimed',lease_token=gen_random_uuid(),lease_until=now()+interval '2 minutes',attempts=attempts+1 from due where b.id=due.id returning b.*;
end $$;
create function public.official_alert_email_batch_verify(p_id uuid,p_token uuid) returns jsonb language plpgsql security invoker set search_path=public as $$
declare b official_alert_email_batches;j official_alert_email_jobs;prepared jsonb;begin
 select * into b from official_alert_email_batches where id=p_id and lease_token=p_token and state='claimed' and lease_until>now() for update;
 if not found then raise exception 'Stale batch lease';end if;
 if not(select delivery_enabled from official_alert_email_settings where singleton) then return null;end if;
 for j in select * from official_alert_email_jobs where id=any(b.job_ids) order by id for update loop
  -- Reuse the same atomic eligibility checks; never mutate a submitted batch.
  update official_alert_email_jobs set state='claimed',lease_until=now()+interval '2 minutes' where id=j.id;
  begin
   prepared:=official_alert_email_prepare(j.id,j.lease_token,j.payload,j.preference_version);
  exception when others then prepared:=null;end;
  update official_alert_email_jobs set state='batched' where id=j.id and state='claimed';
  if prepared is null then
   update official_alert_email_batches set state='review',last_error='Recipient eligibility changed; reconcile immutable batch before resending' where id=b.id;
   return null;
  end if;
 end loop;
 update official_alert_email_batches set first_submission_at=coalesce(first_submission_at,now()) where id=b.id;
 return b.payload;
end $$;
create function public.official_alert_email_batch_finish(p_id uuid,p_token uuid,p_ids jsonb,p_error text,p_retry boolean) returns void language plpgsql security invoker set search_path=public as $$
declare b official_alert_email_batches;j official_alert_email_jobs;idx integer:=0;begin
 select * into b from official_alert_email_batches where id=p_id and lease_token=p_token and state='claimed' for update;
 if not found then raise exception 'Stale batch lease';end if;
 if p_ids is not null then
  if jsonb_typeof(p_ids)<>'array' or jsonb_array_length(p_ids)<>cardinality(b.job_ids) then
   update official_alert_email_batches set state='review',last_error='Provider batch response incomplete; reconcile before resending' where id=b.id;return;
  end if;
  foreach p_id in array b.job_ids loop
   select * into j from official_alert_email_jobs where id=p_id;
   perform official_alert_email_finish(j.id,j.lease_token,p_ids->>idx,null,false);idx:=idx+1;
  end loop;
  update official_alert_email_batches set state='accepted',lease_until=null where id=b.id;
 else
  update official_alert_email_batches set state=case when p_retry then 'queued' else 'review' end,last_error=left(p_error,1000),lease_until=null,due_at=now()+make_interval(secs=>least(3600,30*power(2,least(attempts,7))::int)) where id=b.id;
 end if;
end $$;
revoke all on function public.official_alert_email_claim_inputs(),public.official_alert_email_create_batch(jsonb),public.official_alert_email_batch_claim(),public.official_alert_email_batch_verify(uuid,uuid),public.official_alert_email_batch_finish(uuid,uuid,jsonb,text,boolean) from public,anon,authenticated;
grant execute on function public.official_alert_email_claim_inputs(),public.official_alert_email_create_batch(jsonb),public.official_alert_email_batch_claim(),public.official_alert_email_batch_verify(uuid,uuid),public.official_alert_email_batch_finish(uuid,uuid,jsonb,text,boolean) to service_role;
create function public.official_alert_delivery_metrics(p_alert uuid) returns jsonb language sql security invoker set search_path=public as $$
 select jsonb_build_object('states',(select coalesce(jsonb_agg(to_jsonb(counts)),'[]'::jsonb) from (select state,count(*) as count from official_alert_email_jobs where alert_id=p_alert group by state)counts),
 'oldestQueuedAt',(select min(due_at) from official_alert_email_jobs where alert_id=p_alert and state='queued'),
 'batchesNeedingReview',(select count(*) from official_alert_email_batches b where b.state='review' and exists(select 1 from official_alert_email_jobs j where j.id=any(b.job_ids) and j.alert_id=p_alert)))
$$;
revoke all on function public.official_alert_delivery_metrics(uuid) from public,anon,authenticated;
grant execute on function public.official_alert_delivery_metrics(uuid) to service_role;
