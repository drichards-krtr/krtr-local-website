-- Bound digest creation and final submission independently of member grants.
-- Account/authentication mail does not use these digest functions.
do $$
declare definition text;guard text;
begin
 definition:=pg_get_functiondef('public.mykrtr_enqueue()'::regprocedure);
 if strpos(definition,'where extract(hour from local_now)>=5')=0 then
  raise exception 'Unexpected digest enqueue definition';
 end if;
 execute replace(definition,'where extract(hour from local_now)>=5',
  'where now()>=''2027-01-01 00:00:00 America/Chicago''::timestamptz and now()<''2027-02-01 00:00:00 America/Chicago''::timestamptz and extract(hour from local_now)>=5');

 definition:=pg_get_functiondef('public.mykrtr_prepare(uuid,uuid,jsonb,jsonb,text,bigint)'::regprocedure);
 guard:=$guard$
 if exists(select 1 from public.mykrtr_jobs where id=p_id and kind='digest')
 and (now()<'2027-01-01 00:00:00 America/Chicago'::timestamptz
 or now()>='2027-02-01 00:00:00 America/Chicago'::timestamptz) then
  update public.mykrtr_jobs set state=case when payload is null then 'cancelled' else 'review' end,
   last_error='Outside authorized January 2027 pilot digest window'
   where id=p_id and claim_token=p_token and state='claimed';
  return null;
 end if;
 $guard$;
 if definition !~* '\mbegin\M' then raise exception 'Unexpected digest prepare definition';end if;
 execute regexp_replace(definition,'\mbegin\M','begin '||guard,'i');
end $$;
