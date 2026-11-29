-- A retained acknowledgement lasts until instructions or actual NRCS content change.
-- Publication still requires a fresh authenticated reconciliation.
begin;
create or replace function sales_private.creative_readiness(p_agreement uuid,p_line uuid,p_on date) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r jsonb;begin
r=sales_private.creative_readiness_pre_broadcast(p_agreement,p_line,p_on);
if not (r->>'is_test')::boolean and exists(select 1 from public.sales_broadcast_placements p where p.agreement_id=p_agreement and p.line_id=p_line and p.run_on=p_on) and not exists(select 1 from public.sales_broadcast_placements p where p.agreement_id=p_agreement and p.line_id=p_line and p.run_on=p_on and (p.status<>'retained' or p.payload->>'eligible'<>'true' or p.payload->'materials' is distinct from (select coalesce(jsonb_agg(m||(select jsonb_build_object('sha256',am.sha256,'public_id',am.public_id,'format',am.format,'width',am.width,'height',am.height) from public.sales_asset_media am where am.id=(m->>'media_id')::uuid)),'[]'::jsonb) from jsonb_array_elements(r->'materials') m where m->>'slot' not in ('social_image','web_banner')))) then
r=jsonb_set(r,'{blocks}',coalesce((select jsonb_agg(b) from jsonb_array_elements(r->'blocks') b where b->>'code'<>'nrcs_handoff'),'[]'::jsonb));
end if;
r=r||jsonb_build_object('ready',not exists(select 1 from jsonb_array_elements(r->'blocks') b where b->'exception_id'='null'::jsonb));return r||jsonb_build_object('fulfillment_allowed',not (r->>'is_test')::boolean and (r->>'ready')::boolean);end$$;

commit;
