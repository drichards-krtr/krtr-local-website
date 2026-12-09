-- Promote pre-publication stories after confirmed CMS web publication.
create or replace function public.nrcs_confirm_web_lifecycle() returns trigger
language plpgsql security invoker set search_path=public as $$
declare receipt jsonb; output public.nrcs_web_outputs;
begin
  if new.kind<>'web' or new.status<>'received' then return new; end if;
  receipt:=case when new.confirmation is not null then
    case when (new.confirmation->>'current')::boolean then new.confirmation->'receipt' else null end
    else new.receipt end;
  if receipt->>'state' is distinct from 'published' then return new; end if;
  if receipt->>'request_id' is distinct from new.request_id::text
    or receipt->>'source_id' is distinct from new.source_id
    or receipt->>'district_key' is distinct from new.district_key
    or receipt->>'content_hash' is distinct from new.content_hash
    or (receipt->>'revision')::integer is distinct from new.revision
    or (receipt->>'current_projection_revision')::integer is distinct from new.revision
    or nullif(receipt->>'cms_article_id','') is null
    or nullif(receipt->>'published_at','') is null then raise exception 'Invalid publication confirmation'; end if;
  select * into output from public.nrcs_web_outputs where id=new.source_id::uuid for update;
  if output.id is null or output.district_key<>new.district_key or output.revision<>new.revision
    or output.story_id is distinct from (new.package->'payload'->>'story_id')::uuid
    or output.copy_version_id is distinct from (new.package->'payload'->>'copy_version_id')::uuid then return new; end if;
  -- Confirmation is operational metadata: do not mutate output instructions or increment their revision.
  update public.nrcs_stories set lifecycle_state='active'
    where id=output.story_id and district_key=output.district_key and lifecycle_state in ('idea', 'reporting', 'ready');
  return new;
end;
$$;
