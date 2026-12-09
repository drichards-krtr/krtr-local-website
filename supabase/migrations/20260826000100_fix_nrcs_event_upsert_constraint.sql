alter table public.events
drop constraint if exists events_nrcs_source_id_key;

-- A UNIQUE constraint owns its index. Drop the constraint first so a fresh
-- replay works whether the earlier schema used a constraint or a bare index.
drop index if exists public.events_nrcs_source_id_key;

alter table public.events
add constraint events_nrcs_source_id_key unique (nrcs_source_id);
