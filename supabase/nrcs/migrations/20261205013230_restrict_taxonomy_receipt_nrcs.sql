begin;
-- Hosted default privileges grant authenticated EXECUTE explicitly. Only the
-- server-side verifier may record a CMS receipt, including for administrators.
revoke all on function public.taxonomy_review_receipt(uuid,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.taxonomy_review_receipt(uuid,text,jsonb,text) to service_role;
notify pgrst,'reload schema';
commit;
