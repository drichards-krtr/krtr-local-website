begin;
set local lock_timeout = '5s';

-- Hiding public links is insufficient: authenticated clients can call RPCs
-- directly. Preserve the existing preference validator, consent handling and
-- audit behavior, adding only an enrollment eligibility check.
do $$
declare definition text;
  anchor text := 'if u is null then raise exception ''Sign in required'';end if;';
begin
  definition := pg_get_functiondef('public.mykrtr_save_preferences(jsonb,boolean)'::regprocedure);
  if strpos(definition, anchor) = 0 then
    raise exception 'Preference function changed; review private enrollment guard';
  end if;
  execute replace(definition, anchor, anchor || '
    if not exists(select 1 from public.mykrtr_members where user_id=u)
       and not exists(select 1 from auth.users where id=u and raw_app_meta_data->>''mykrtr_invited''=''true'')
    then raise exception ''Access is limited to invited participants'';end if;');
end $$;

-- Historical trial functionality and records remain available to the service
-- role; public clients cannot enroll through the old RPC.
revoke execute on function public.mykrtr_enroll_trial(jsonb,boolean) from public, anon, authenticated;
grant execute on function public.mykrtr_enroll_trial(jsonb,boolean) to service_role;
notify pgrst, 'reload schema';
commit;
