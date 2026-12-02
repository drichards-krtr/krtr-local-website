alter policy "Events public read upcoming" on public.events
using (
  status = 'published'
  and (
    start_at >= now() - interval '1 day'
    or (
      end_at::date > start_at::date
      and end_at >= date_trunc('day', now() at time zone 'America/Chicago')
    )
  )
);
