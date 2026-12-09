-- Daily and Friday digests become due at 5 a.m. America/Chicago.
-- Preserve all eligibility, start/end, suppression and idempotency guards.
do $$
declare definition text;
begin
 definition:=pg_get_functiondef('public.mykrtr_enqueue()'::regprocedure);
 if strpos(definition,'extract(hour from local_now)>=7')=0 then
  raise exception 'Unexpected enqueue schedule; review before changing';
 end if;
 execute replace(definition,'extract(hour from local_now)>=7','extract(hour from local_now)>=5');
end $$;
