create function public.nrcs_update_story_assignment(p_district text, p_story uuid, p_owner uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.nrcs_has_role('producer') or not public.nrcs_can_access_district(p_district) then
    raise exception 'Producer access to this district is required';
  end if;
  if not exists (select 1 from public.nrcs_assignment_owners(p_district) where id = p_owner) then
    raise exception 'Choose an active owner with access to this district';
  end if;

  update public.nrcs_stories
    set created_by = p_owner, updated_by = auth.uid()
    where id = p_story and district_key = p_district;
  if not found then raise exception 'Story is unavailable in this district'; end if;

  update public.nrcs_assignments
    set owner_id = p_owner
    where story_id = p_story and district_key = p_district;
end;
$$;

revoke all on function public.nrcs_update_story_assignment(text, uuid, uuid) from public, anon;
grant execute on function public.nrcs_update_story_assignment(text, uuid, uuid) to authenticated;
