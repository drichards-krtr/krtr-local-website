-- Historical table absent from repository migrations, recovered from the
-- production catalog on December 5, 2026. Schema only; no analytics copied.
create table public.analytics_sessions (
 session_id text primary key,
 device_id text not null,
 stream_id text,
 started_at timestamptz not null,
 ended_at timestamptz,
 duration_seconds integer,
 created_at timestamptz not null default now()
);
create index idx_analytics_device on public.analytics_sessions(device_id);
create index idx_analytics_stream on public.analytics_sessions(stream_id);
alter table public.analytics_sessions enable row level security;
create policy "Analytics sessions admin full" on public.analytics_sessions
 for all using(public.is_admin()) with check(public.is_admin());
grant all on public.analytics_sessions to service_role;
grant select,insert,update,delete on public.analytics_sessions to authenticated;
