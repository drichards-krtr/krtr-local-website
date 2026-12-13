-- Staging reconstruction of a historical, unrecorded CMS table.
-- Source: read-only production catalog inspection, December 5, 2026.
-- Run after init.sql and before 20260219000700_stream_schedule.sql.
-- Later migrations supply mode, timezone and district_key. No rows are copied.
-- Not a production migration; an existing production table is never modified.
create table if not exists public.stream_config (
 id uuid primary key default gen_random_uuid(),
 is_live boolean not null default false,
 stream_id text,
 hls_url text,
 updated_at timestamptz not null default now()
);
alter table public.stream_config enable row level security;
create policy "Stream config admin full" on public.stream_config
 for all using (public.is_admin()) with check (public.is_admin());
grant select,insert,update,delete on public.stream_config to authenticated;
grant all on public.stream_config to service_role;
