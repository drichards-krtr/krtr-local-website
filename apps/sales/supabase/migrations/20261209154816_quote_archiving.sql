-- Organizational archiving only; never withdraw a quote or change contractual facts.
begin;
set local lock_timeout='5s';
alter table public.sales_quotes add column archived_at timestamptz,
 add column archived_by uuid references public.sales_profiles(id),
 add constraint sales_quote_archive_identity check((archived_at is null)=(archived_by is null));
create index sales_quotes_customer_updated on public.sales_quotes(organization_id,updated_at desc,id);
create function public.sales_set_quote_archived(p_quote uuid,p_archived boolean) returns void
language plpgsql security definer set search_path='' as $$declare q public.sales_quotes;begin
 select * into q from public.sales_quotes where id=p_quote for update;
 if q.id is null or not sales_private.can_work_quote(p_quote) then raise exception 'Quote archive access denied';end if;
 if p_archived is null then raise exception 'Choose archive or restore';end if;
 if p_archived=(q.archived_at is not null) then return;end if;
 update public.sales_quotes set archived_at=case when p_archived then now() else null end,
 archived_by=case when p_archived then auth.uid() else null end where id=p_quote;
end$$;
revoke all on function public.sales_set_quote_archived(uuid,boolean) from public,anon;
grant execute on function public.sales_set_quote_archived(uuid,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
