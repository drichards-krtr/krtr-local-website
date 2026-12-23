-- Supabase default privileges may grant more than SELECT when a table is created.
-- RLS protects rows, but TRUNCATE also needs an explicit privilege revocation.
revoke all on table public.homepage_module_sponsors from anon, authenticated;
grant select on table public.homepage_module_sponsors to anon, authenticated;
