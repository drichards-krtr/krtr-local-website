begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
create or replace function public.taxonomy_receive_registry(p jsonb) returns void language plpgsql security invoker set search_path=public as $$
begin
 perform pg_advisory_xact_lock(hashtextextended('krtr-taxonomy-registry',0));
 if (p->>'revision')::bigint is null then raise exception 'Registry revision required'; end if;
 if (p->>'revision')::bigint<=(select received_revision from taxonomy_registry_clock where singleton) then return; end if;
 insert into taxonomy_dimensions select * from jsonb_populate_recordset(null::taxonomy_dimensions,p->'dimensions') on conflict(key) do update set name=excluded.name,applies_to=excluded.applies_to,single=excluded.single;
 insert into taxonomy_terms select * from jsonb_populate_recordset(null::taxonomy_terms,p->'terms') on conflict(id) do update set name=excluded.name,active=excluded.active where taxonomy_terms.dimension=excluded.dimension and taxonomy_terms.slug=excluded.slug;
 insert into taxonomy_groups select * from jsonb_populate_recordset(null::taxonomy_groups,p->'groups') on conflict(id) do update set name=excluded.name;
 delete from taxonomy_edges where true;delete from taxonomy_aliases where true;delete from taxonomy_group_terms where true;delete from taxonomy_availability where true;delete from taxonomy_organization_types where true;
 insert into taxonomy_edges select * from jsonb_populate_recordset(null::taxonomy_edges,p->'edges');
 insert into taxonomy_aliases select * from jsonb_populate_recordset(null::taxonomy_aliases,p->'aliases');
 insert into taxonomy_group_terms select * from jsonb_populate_recordset(null::taxonomy_group_terms,p->'memberships');
 insert into taxonomy_availability select * from jsonb_populate_recordset(null::taxonomy_availability,p->'availability');
 insert into taxonomy_organization_types select * from jsonb_populate_recordset(null::taxonomy_organization_types,p->'organization_types');
 update taxonomy_registry_clock set received_revision=(p->>'revision')::bigint where singleton;
end $$;
revoke all on function public.taxonomy_receive_registry(jsonb) from public,anon,authenticated;
grant execute on function public.taxonomy_receive_registry(jsonb) to service_role;

notify pgrst,'reload schema';
commit;
