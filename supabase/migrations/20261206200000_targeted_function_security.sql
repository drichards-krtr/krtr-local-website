-- Preserve existing admin/server workflows; remove unintended client capabilities.
begin;
set local lock_timeout = '5s';

create or replace function public.purge_old_nomination_submissions()
returns integer language plpgsql security definer set search_path = '' as $$
declare deleted_count integer;
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role'
     and not coalesce(public.is_admin(), false) then
    raise exception 'Administrator or server authorization required' using errcode = '42501';
  end if;
  delete from public.nomination_submissions where submitted_at < now() - interval '365 days';
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;
revoke all on function public.purge_old_nomination_submissions() from public, anon, authenticated;
grant execute on function public.purge_old_nomination_submissions() to authenticated, service_role;

-- This legacy counter was service-only in its original migration. Current Sales
-- measurement uses a separate signed server bridge and is not changed here.
revoke all on function public.increment_ad_daily_impressions(date, uuid[]) from public, anon, authenticated;
grant execute on function public.increment_ad_daily_impressions(date, uuid[]) to service_role;

-- Trigger invocation does not need clients to have direct EXECUTE privileges.
revoke all on function public.handle_new_user(),
  public.prevent_nomination_voting_overlap(),
  public.prevent_nomination_voting_force_open_conflict(),
  public.enforce_nomination_voting_finalist_limit() from public, anon, authenticated;

-- Equivalent ownership predicate, evaluated once per statement rather than row.
alter policy alert_subscription_owner on public.official_alert_subscriptions
  using (user_id = (select auth.uid()));
commit;
