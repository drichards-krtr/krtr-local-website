begin;
set local lock_timeout = '5s';
-- Retain the invitation-backed trigger; remove only direct RPC execution.
revoke all on function public.nrcs_handle_new_user() from public, anon, authenticated;
-- Pure normalization functions use built-ins and schema-qualified dependencies.
alter function public.nrcs_normalize_location_part(text) set search_path = '';
alter function public.nrcs_location_identity(text,text,text,text,text) set search_path = '';
commit;
