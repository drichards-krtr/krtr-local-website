-- Owner-approved, module-specific presentation only. Sales calendar P06 stays intact.
create table public.homepage_module_sponsors (
  district_key text not null references public.districts(district_key),
  module text not null check (module = 'morning-kickstart'),
  sponsor_name text not null check (length(trim(sponsor_name)) between 1 and 200),
  logo_url text check (logo_url is null or logo_url ~ '^https://[^[:space:]]+$'),
  destination_url text check (destination_url is null or destination_url ~ '^https://[^[:space:]]+$'),
  active boolean not null default false,
  primary key (district_key, module)
);
alter table public.homepage_module_sponsors enable row level security;
create policy "Active module sponsors are public" on public.homepage_module_sponsors
  for select to anon, authenticated using (active);
grant select on public.homepage_module_sponsors to anon, authenticated;
grant all on public.homepage_module_sponsors to service_role;
