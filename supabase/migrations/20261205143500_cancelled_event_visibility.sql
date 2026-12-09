begin;
set local lock_timeout='5s';
-- All receivers and metadata-only workflows share this expiry rule.
create function public.mykrtr_cancelled_visibility() returns trigger language plpgsql set search_path='' as $$
begin
 new.cancellation_visible_until:=case when new.real_world_status='canceled' then coalesce(new.end_at,new.start_at) else null end;
 return new;
end $$;
revoke all on function public.mykrtr_cancelled_visibility() from public,anon,authenticated;
create trigger cancelled_visibility before insert or update of real_world_status,start_at,end_at,cancellation_visible_until on public.events for each row execute function public.mykrtr_cancelled_visibility();
update public.events set cancellation_visible_until=coalesce(end_at,start_at) where real_world_status='canceled' and cancellation_visible_until is distinct from coalesce(end_at,start_at);
-- Public anonymous reads must not expose expired cancellation notices through another page.
create policy "Cancelled notices expire at scheduled end" on public.events as restrictive for select to anon using(real_world_status is distinct from 'canceled' or coalesce(end_at,start_at)>=(now() at time zone 'America/Chicago'));
notify pgrst,'reload schema';
commit;
