begin;
set local lock_timeout='5s';
-- Serialize delivery per member, including concurrent cron/manual invocations.
-- Multiple event changes can then share one email without duplicate overlapping batches.
create or replace function public.mykrtr_claim() returns setof public.mykrtr_jobs language plpgsql security invoker set search_path=public as $$
declare candidate mykrtr_jobs;claimed mykrtr_jobs;n int:=0;begin
 if not (select sending_enabled from mykrtr_settings where singleton) then return;end if;
 update mykrtr_jobs set state='review',last_error='Submission may have succeeded; provider idempotency window expired. Reconcile before resending.' where state in ('queued','claimed') and first_submission_at<now()-interval '23 hours';
 for candidate in select * from mykrtr_jobs j where (j.state='queued' and j.due_at<=now() or j.state='claimed' and j.lease_until<now()) and (j.first_submission_at is null or j.first_submission_at>=now()-interval '23 hours') order by j.due_at,j.created_at,j.id for update skip locked limit 200 loop
  if not pg_try_advisory_xact_lock(hashtextextended('mykrtr-member-delivery:'||candidate.member_id::text,0)) then continue;end if;
  if exists(select 1 from mykrtr_jobs j where j.member_id=candidate.member_id and j.state='claimed' and j.lease_until>now()) then continue;end if;
  update mykrtr_jobs set state='claimed',claim_token=gen_random_uuid(),lease_until=now()+interval '3 minutes',attempts=attempts+1,updated_at=now() where id=candidate.id returning * into claimed;
  return next claimed;n:=n+1;if n>=25 then exit;end if;
 end loop;
end $$;
revoke all on function public.mykrtr_claim() from public,anon,authenticated;
grant execute on function public.mykrtr_claim() to service_role;
notify pgrst,'reload schema';
commit;
