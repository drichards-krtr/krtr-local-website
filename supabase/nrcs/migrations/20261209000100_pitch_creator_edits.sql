create function public.nrcs_guard_pitch_edits()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if old.decision in ('assigned', 'skip') and new.decision is distinct from old.decision then
    raise exception 'Assigned and skipped pitches are locked';
  end if;
  if new.title is distinct from old.title or new.details is distinct from old.details then
    if old.created_by is null or old.created_by is distinct from auth.uid()
       or old.decision not in ('pending', 'hold', 'need_more_info')
       or new.decision is distinct from old.decision then
      raise exception 'Only the creator can edit a pending, held, or need-more-info pitch';
    end if;
  end if;
  return new;
end;
$$;

create trigger guard_pitch_edits before update on public.nrcs_assignments
for each row execute function public.nrcs_guard_pitch_edits();

create function public.nrcs_edit_pitch(p_id uuid, p_district text, p_title text, p_details text)
returns uuid language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not coalesce(public.nrcs_can_access_district(p_district), false) then
    raise exception 'Pitch is unavailable' using errcode = '42501';
  end if;
  if p_title is null or length(btrim(p_title)) not between 1 and 500
     or p_details is null or length(p_details) > 24000 then
    raise exception 'Enter a title and optional pitch details within the length limits' using errcode = '22023';
  end if;
  update public.nrcs_assignments
    set title = btrim(p_title), details = btrim(p_details)
    where id = p_id and district_key = p_district and created_by = auth.uid()
      and decision in ('pending', 'hold', 'need_more_info');
  if not found then
    raise exception 'Pitch is locked or you are not its creator' using errcode = '42501';
  end if;
  return p_id;
end;
$$;

revoke all on function public.nrcs_guard_pitch_edits() from public, anon, authenticated;
revoke all on function public.nrcs_edit_pitch(uuid, text, text, text) from public, anon;
grant execute on function public.nrcs_edit_pitch(uuid, text, text, text) to authenticated;
notify pgrst, 'reload schema';
