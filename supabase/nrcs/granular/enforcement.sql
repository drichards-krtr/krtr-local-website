create function public.nrcs_permission_gate(p_key text,p_legacy boolean) returns boolean language sql stable security definer set search_path='' as $$
 select case when nrcs_permissions_private.explicit(auth.uid(),p_key) then public.nrcs_permission_scope(p_key)>0 else coalesce(p_legacy,false) end$$;
revoke all on function public.nrcs_permission_gate(text,boolean) from public,anon;
grant execute on function public.nrcs_permission_gate(text,boolean) to authenticated;
create table nrcs_permissions_private.table_resources(table_name text primary key,resource text not null,write_allowed boolean not null default true);
-- GENERATED_TABLE_RESOURCES
create function nrcs_permissions_private.row_context(t text,r jsonb,depth integer default 0) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare owner_id uuid;district text;parent jsonb;ref text;parent_table text;begin
 if depth>6 or r is null then return '{"valid":false}';end if;
 owner_id:=coalesce(nullif(r->>'created_by','')::uuid,nullif(r->>'user_id','')::uuid,nullif(r->>'owner_id','')::uuid);
 district:=r->>'district_key';
 if t in('nrcs_stories','nrcs_events','nrcs_editions','nrcs_assets','nrcs_follow_ups','nrcs_assignments','nrcs_radar') then return jsonb_build_object('owner',owner_id,'district',district,'valid',true);end if;
 foreach ref in array array['story_id','event_id','edition_id','copy_stream_id','copy_version_id','asset_id','program_id','template_id','assignment_id','follow_up_id','source_document_id'] loop
  if nullif(r->>ref,'') is null then continue;end if;
  parent_table:=case ref when 'story_id' then 'nrcs_stories' when 'event_id' then 'nrcs_events' when 'edition_id' then 'nrcs_editions' when 'copy_stream_id' then 'nrcs_copy_streams' when 'copy_version_id' then 'nrcs_copy_versions' when 'asset_id' then 'nrcs_assets' when 'program_id' then 'nrcs_programs' when 'template_id' then 'nrcs_program_templates' when 'assignment_id' then 'nrcs_assignments' when 'follow_up_id' then 'nrcs_follow_ups' else 'nrcs_source_documents' end;
  execute format('select to_jsonb(p) from public.%I p where id=$1',parent_table) into parent using (r->>ref)::uuid;
  if parent is null then return '{"valid":false}';end if;
  parent:=nrcs_permissions_private.row_context(parent_table,parent,depth+1);
  if coalesce((parent->>'valid')::boolean,false)=false then return parent;end if;
  owner_id:=coalesce(owner_id,(parent->>'owner')::uuid);district:=coalesce(district,parent->>'district');
  if district is not null and parent->>'district' is not null and district<>parent->>'district' then return '{"valid":false}';end if;
 end loop;
 if r->>'context_type' in('story','event') and nullif(r->>'context_id','') is not null then
  parent_table:=case r->>'context_type' when 'story' then 'nrcs_stories' else 'nrcs_events' end;
  execute format('select to_jsonb(p) from public.%I p where id=$1',parent_table) into parent using (r->>'context_id')::uuid;
  parent:=nrcs_permissions_private.row_context(parent_table,parent,depth+1);
  if coalesce((parent->>'valid')::boolean,false)=false then return parent;end if;
  owner_id:=coalesce(owner_id,(parent->>'owner')::uuid);district:=coalesce(district,parent->>'district');
 end if;
 return jsonb_build_object('owner',owner_id,'district',district,'valid',true);
end $$;
create function public.nrcs_permission_row(p_table text,p_action text,p_row jsonb,p_grant boolean default false) returns boolean language plpgsql stable security definer set search_path='' as $$
declare mapping nrcs_permissions_private.table_resources;k text;context jsonb;begin
 select * into mapping from nrcs_permissions_private.table_resources where table_name=p_table;
 if mapping.table_name is null then return not p_grant;end if;
 k:=mapping.resource||'.'||p_action;
 if not nrcs_permissions_private.explicit(auth.uid(),k) then return not p_grant;end if;
 if p_grant and p_action<>'read' and not mapping.write_allowed then return false;end if;
 context:=nrcs_permissions_private.row_context(p_table,p_row);
 return coalesce((context->>'valid')::boolean,false) and public.nrcs_has_permission(k,(context->>'owner')::uuid,context->>'district');
end $$;
revoke all on function public.nrcs_permission_row(text,text,jsonb,boolean) from public,anon;
grant execute on function public.nrcs_permission_row(text,text,jsonb,boolean) to authenticated;
create function public.nrcs_check_record_permission(p_key text,p_table text,p_id uuid) returns boolean language plpgsql stable security definer set search_path='' as $$
declare r jsonb;context jsonb;resource text;begin
 select m.resource into resource from nrcs_permissions_private.table_resources m where table_name=p_table;
 if resource is null or split_part(p_key,'.',1)<>resource and not(split_part(p_key,'.',1)='sales' and resource='editions' or split_part(p_key,'.',1)='graphics' and resource in('stories','editions','assets') or split_part(p_key,'.',1)='publication' and resource in('outputs','dailies','homepage','legacy_alerts')) then return false;end if;
 execute format('select to_jsonb(r) from public.%I r where id=$1',p_table) into r using p_id;
 if r is null then return false;end if;context:=nrcs_permissions_private.row_context(p_table,r);
 return coalesce((context->>'valid')::boolean,false) and public.nrcs_has_permission(p_key,(context->>'owner')::uuid,context->>'district');end $$;
revoke all on function public.nrcs_check_record_permission(text,text,uuid) from public,anon;
grant execute on function public.nrcs_check_record_permission(text,text,uuid) to authenticated;
create function public.nrcs_publication_permission(p_kind text,p_source text,p_action text) returns boolean language plpgsql stable security definer set search_path='' as $$
declare t text;r jsonb;context jsonb;begin
 if p_action not in('read','publish','schedule') then return false;end if;
 t:=case p_kind when 'web' then 'nrcs_web_outputs' when 'daily' then 'nrcs_dailies' when 'alert' then 'nrcs_priority_alerts' when 'homepage' then 'nrcs_homepage_lineups' else null end;
 if t is null then return false;end if;
 execute format('select to_jsonb(r) from public.%I r where %I::text=$1',t,case p_kind when 'homepage' then 'district_key' else 'id' end) into r using p_source;
 if r is null then return false;end if;context:=nrcs_permissions_private.row_context(t,r);
 return coalesce((context->>'valid')::boolean,false) and public.nrcs_has_permission('publication.'||p_action,(context->>'owner')::uuid,context->>'district');
end $$;
revoke all on function public.nrcs_publication_permission(text,text,text) from public,anon;
grant execute on function public.nrcs_publication_permission(text,text,text) to authenticated;
create function nrcs_permissions_private.output_story_write(story uuid) returns boolean language sql stable security definer set search_path='' as $$
 select public.nrcs_can_write_story(story) or nrcs_permissions_private.explicit(auth.uid(),'outputs.edit') and exists(select 1 from public.nrcs_stories s where s.id=story and public.nrcs_can_read_story(s.id) and public.nrcs_has_permission('outputs.edit',s.created_by,s.district_key))$$;
grant execute on function nrcs_permissions_private.output_story_write(uuid) to authenticated;
create function nrcs_permissions_private.guard_mutation() returns trigger language plpgsql security definer set search_path='' as $$
declare before_row jsonb;after_row jsonb;r jsonb;mapping nrcs_permissions_private.table_resources;action text;k text;context jsonb;status_before text;status_after text;customized boolean;begin
 if auth.uid() is null then if TG_OP='DELETE' then return old;else return new;end if;end if;
 select * into mapping from nrcs_permissions_private.table_resources where table_name=TG_TABLE_NAME;
 if TG_OP<>'INSERT' then before_row:=to_jsonb(old);end if;if TG_OP<>'DELETE' then after_row:=to_jsonb(new);end if;r:=coalesce(after_row,before_row);
 action:=case TG_OP when 'INSERT' then 'create' when 'UPDATE' then 'edit' else 'delete' end;k:=mapping.resource||'.'||action;
 if not public.nrcs_permission_row(TG_TABLE_NAME,action,r,false) or before_row is not null and not public.nrcs_permission_row(TG_TABLE_NAME,action,before_row,false) then raise exception 'Granular permission or record scope denied: %',k;end if;
 status_before:=coalesce(before_row->>'status',before_row->>'lifecycle_state');status_after:=coalesce(after_row->>'status',after_row->>'lifecycle_state');
 if mapping.resource='legacy_alerts' then status_before:=case when before_row->>'active'='true' then 'published' else 'draft' end;status_after:=case when after_row->>'active'='true' then 'published' else 'draft' end;end if;
 select exists(select 1 from public.nrcs_permission_profiles where user_id=auth.uid() and exists(select 1 from jsonb_object_keys(overrides)v where v like mapping.resource||'.%')) into customized;
 if TG_OP='DELETE' and customized then
  context:=nrcs_permissions_private.row_context(TG_TABLE_NAME,before_row);if not public.nrcs_has_permission(k,(context->>'owner')::uuid,context->>'district') then raise exception 'Delete authority required';end if;
 end if;
 if status_after is distinct from status_before or customized and status_after in('published','scheduled','active','archived') then
  k:=mapping.resource||'.'||case when status_after='archived' then 'archive' when status_after='scheduled' then 'schedule' else 'publish' end;
  if status_after in('published','scheduled','active','archived') and exists(select 1 from public.nrcs_permission_catalog where key=k) and (customized or nrcs_permissions_private.explicit(auth.uid(),k)) then
   context:=nrcs_permissions_private.row_context(TG_TABLE_NAME,r);
   if not public.nrcs_has_permission(k,(context->>'owner')::uuid,context->>'district') then raise exception 'Publication/schedule/archive authority required: %',k;end if;
  end if;
 end if;
 if TG_OP='UPDATE' and before_row->>'created_by' is distinct from after_row->>'created_by' and customized then raise exception 'Ownership cannot be reassigned through a content edit';end if;
 if TG_OP='UPDATE' and mapping.resource='assignments' and customized and (before_row->>'owner_id' is distinct from after_row->>'owner_id' or before_row->>'decision' is distinct from after_row->>'decision') then
  context:=nrcs_permissions_private.row_context(TG_TABLE_NAME,r);if not public.nrcs_has_permission('assignments.assign',(context->>'owner')::uuid,context->>'district') then raise exception 'Assignment decision/ownership permission required';end if;
 end if;
 if status_before='published' and status_after not in('published','archived') and customized and exists(select 1 from public.nrcs_permission_catalog where key=mapping.resource||'.unpublish') then
  context:=nrcs_permissions_private.row_context(TG_TABLE_NAME,before_row);if not public.nrcs_has_permission(mapping.resource||'.unpublish',(context->>'owner')::uuid,context->>'district') then raise exception 'Withdrawal authority required';end if;
 end if;
 if TG_OP='DELETE' then return old;else return new;end if;
end $$;
do $$declare m record;op text;cmd text;expr text;begin
 for m in select * from nrcs_permissions_private.table_resources loop
  foreach op in array array['read','create','edit','delete'] loop
   cmd:=case op when 'read' then 'SELECT' when 'create' then 'INSERT' when 'edit' then 'UPDATE' else 'DELETE' end;
   expr:=format('public.nrcs_permission_row(%L,%L,to_jsonb(%I),false)',m.table_name,op,m.table_name);
   execute format('create policy %I on public.%I as restrictive for %s to authenticated %s', 'granular_'||op||'_limit',m.table_name,cmd,case op when 'create' then 'with check ('||expr||')' when 'edit' then 'using ('||expr||') with check ('||expr||')' else 'using ('||expr||')' end);
   expr:=format('public.nrcs_permission_row(%L,%L,to_jsonb(%I),true)',m.table_name,op,m.table_name);
   execute format('create policy %I on public.%I for %s to authenticated %s','granular_'||op||'_grant',m.table_name,cmd,case op when 'create' then 'with check ('||expr||')' when 'edit' then 'using ('||expr||') with check ('||expr||')' else 'using ('||expr||')' end);
  end loop;
  execute format('create trigger granular_mutation_guard before insert or update or delete on public.%I for each row execute function nrcs_permissions_private.guard_mutation()',m.table_name);
  execute format('revoke truncate,trigger,references on public.%I from anon,authenticated',m.table_name);
 end loop;end $$;
