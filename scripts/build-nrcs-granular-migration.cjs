const fs=require('node:fs');
const catalog=JSON.parse(fs.readFileSync('lib/nrcs-permissions/catalog.json'));
const baseline=JSON.parse(fs.readFileSync('.vercel/nrcs-granular-baseline.json'));
const literal=s=>"'"+s.replaceAll("'","''")+"'";
function resource(t){
 if(/^taxonomy_|^nrcs_(categories|tags|tag_aliases|event_classification_terms)$/.test(t))return 'taxonomy';
 if(/^nrcs_(staff|permission_audit)/.test(t))return 'users';
 if(t==='nrcs_districts')return 'districts';
 if(/^nrcs_(school|district_school)/.test(t))return 'schools';
 if(/^nrcs_(stories|story_|copy_|review_flags|related_stories|recent_items)/.test(t))return 'stories';
 if(/^nrcs_(events|event_change|locations)/.test(t))return 'events';
 if(/^nrcs_(source|sources)/.test(t))return 'sources';
 if(/^nrcs_assign/.test(t))return 'assignments';
 if(/^nrcs_assets|^nrcs_asset_/.test(t))return 'assets';
 if(/^nrcs_program_template/.test(t))return 'templates';
 if(/^nrcs_program/.test(t))return 'programs';
 if(/^nrcs_(edition|rundown)/.test(t))return 'editions';
 if(/^nrcs_sales/.test(t))return 'sales';
 if(/^nrcs_(web_|social_)/.test(t))return 'outputs';
 if(/^nrcs_homepage/.test(t))return 'homepage';
 if(/^nrcs_priority_alert/.test(t))return 'legacy_alerts';
 if(/^nrcs_calendar/.test(t))return 'calendar';
 if(/^nrcs_intake/.test(t))return 'intake';
 if(/^nrcs_follow/.test(t))return 'followups';
 if(/^nrcs_radar/.test(t))return 'radar';
 if(/^nrcs_dail/.test(t))return 'dailies';
 if(/^nrcs_publication/.test(t))return 'publication';
 if(/^nrcs_migration/.test(t))return 'migrations';
 return null;
}
const mapped=baseline.tables.filter(t=>t.rls&&resource(t.name)&&!['nrcs_staff_profiles','nrcs_staff_districts'].includes(t.name));
const readonly=/(_history|_audit|_audit_events|_logs|_versions|_publications|_deliveries|_outbox|_runs|registry_clock|record_versions)$/;
const resourcesSQL=mapped.map(t=>`insert into nrcs_permissions_private.table_resources values(${literal(t.name)},${literal(resource(t.name))},${!readonly.test(t.name)});`).join('\n');
const catalogSQL=catalog.entries.map(c=>`insert into public.nrcs_permission_catalog values(${literal(c.key)},${literal(c.label)},${literal(c.group)},${c.own},${c.adminOnly},${literal(JSON.stringify(c.defaults))}::jsonb);`).join('\n');
let enforcement=fs.readFileSync('supabase/nrcs/granular/enforcement.sql','utf8').replace('-- GENERATED_TABLE_RESOURCES',()=>resourcesSQL);
const manual=new Set(['nrcs_current_role','nrcs_has_role','nrcs_is_admin','nrcs_can_access_district','nrcs_current_district_keys','nrcs_can_read_story','nrcs_can_write_story','nrcs_can_read_context','nrcs_can_write_context','official_alert_admin','official_alert_action','official_alert_context','official_alert_tick']);
const changes=[];
for(const f of baseline.functions){
 if(f.schema!=='public'||manual.has(f.name)||!/(nrcs_has_role|nrcs_is_admin)/.test(f.definition)&&!/^taxonomy_review_(save|mark)$/.test(f.name))continue;
 let group=/migration/.test(f.name)?'migrations':/taxonomy/.test(f.name)?'taxonomy':/calendar/.test(f.name)?'calendar':/assignment|radar/.test(f.name)?'assignments':/graphic/.test(f.name)?'graphics':/output|attach_output/.test(f.name)?'outputs':/daily/.test(f.name)?'dailies':/alert/.test(f.name)?'legacy_alerts':/school/.test(f.name)?'schools':'stories';
 if(/radar_action/.test(f.name))group='radar';
 const action=group==='migrations'?'manage':/update_story_assignment|decide_assignment|assignment_owners/.test(f.name)?'assign':/register_generated_graphic/.test(f.name)?'create':/read|snapshot|document|owners|report|assess|state/.test(f.name)?'read':/delete/.test(f.name)?'delete':'edit';const key=group+'.'+action;
 let source=f.definition.replace(/(?:public\.)?nrcs_has_role\(('(?:contributor|producer|editor|admin)')(?:\s*::\s*(?:public\.)?nrcs_staff_role)?\)/g,old=>`public.nrcs_permission_gate(${literal(key)},${old})`).replace(/(?:public\.)?nrcs_is_admin\(\)/g,old=>`public.nrcs_permission_gate(${literal(key)},${old})`);
 if(group==='outputs')source=source.replace(/(?:public\.)?nrcs_can_write_story\(/g,'nrcs_permissions_private.output_story_write(');
 if(/^taxonomy_review_(save|mark|receipt)$/.test(f.name))source=source.replace(/\bbegin\b/i,()=>"begin\n if auth.uid() is not null and public.nrcs_permission_scope('taxonomy.edit')=0 then raise exception 'Taxonomy editing permission required';end if;");
 if(f.name==='taxonomy_review_snapshot')source=source.replace(/\bbegin\b/i,()=>"begin\n if auth.uid() is not null and (p_kind='story' and not public.nrcs_can_read_story(p_id) or p_kind='event' and not exists(select 1 from public.nrcs_events e where e.id=p_id and public.nrcs_can_read_context('event',e.id,e.district_key))) then raise exception 'Parent record read permission required';end if;");
 if(source!==f.definition){enforcement+='\n'+source+';\n';changes.push({function:f.name,key});}
}
for(const [name,group,action]of [['nrcs_can_read_story','stories','read'],['nrcs_can_write_story','stories','edit']]){
 const old=baseline.functions.find(f=>f.name===name).definition;
 const delimiter=old.match(/AS (\$[^$]*\$)/)[1],body=old.split(delimiter)[1].trim().replace(/;\s*$/,'');
 enforcement+=`\ncreate or replace function public.${name}(requested_story_id uuid) returns boolean language sql stable security definer set search_path='' as $wrap$\n select case when nrcs_permissions_private.explicit(auth.uid(),'${group}.${action}') then exists(select 1 from public.nrcs_stories s where s.id=requested_story_id and public.nrcs_has_permission('${group}.${action}',s.created_by,s.district_key)) else (${body}) end\n$wrap$;\n`;
}
for(const name of ['nrcs_can_read_context','nrcs_can_write_context']){
 const old=baseline.functions.find(f=>f.name===name).definition;const action=name.includes('write')?'edit':'read';
 const delimiter=old.match(/AS (\$[^$]*\$)/)[1],body=old.split(delimiter)[1].trim().replace(/;\s*$/,'');
 enforcement+=`\ncreate or replace function public.${name}(requested_context_type text,requested_context_id uuid,requested_district_key text) returns boolean language sql stable security definer set search_path='' as $wrap$\nselect case when requested_context_type='event' and nrcs_permissions_private.explicit(auth.uid(),'events.${action}') then exists(select 1 from public.nrcs_events e where id=requested_context_id and public.nrcs_has_permission('events.${action}',e.created_by,e.district_key)) else (${body}) end\n$wrap$;\n`;
}
let alerts=fs.readFileSync('supabase/nrcs/granular/alerts.sql','utf8');
for(const name of ['official_alert_admin','official_alert_action','official_alert_context','official_alert_tick']){
 let source=baseline.functions.find(f=>f.name===name).definition;
 if(name==='official_alert_admin'){
  const start=source.indexOf("if p_action='identity' then"),end=source.indexOf("elsif p_action='organization' then",start);
  if(start<0||end<0)throw Error('Identity administration anchor missing');
  source=source.slice(0,start)+"if p_action='identity' then raise exception 'Manage staff classification and grants through NRCS Users';\n  "+source.slice(end);
 }
 if(name==='official_alert_action'){
  source=source.replace("perform pg_advisory_xact_lock(hashtextextended('official-alert-authority',0));",`perform pg_advisory_xact_lock(hashtextextended('official-alert-authority',0));\n if exists(select 1 from public.nrcs_staff_profiles where id=actor) and (public.nrcs_permission_scope('alerts.read')=0 or nrcs_permissions_private.explicit(actor,'alerts.'||case p_action when 'save' then 'draft' when 'approve' then 'review' else p_action end) and public.nrcs_permission_scope('alerts.'||case p_action when 'save' then 'draft' when 'approve' then 'review' else p_action end)=0) then raise exception 'Granular alert permission denied';end if;`);
  source=source.replace("staff_permission('edit_external') and public.nrcs_can_access_district", "staff_permission(case p_action when 'resolve' then 'resolve' when 'retract' then 'retract' when 'archive' then 'archive' when 'schedule' then 'schedule' when 'approve' then 'review' else 'edit_external' end) and public.nrcs_can_access_district");
  source=source.replace("if a.status='archived' then", "if g.is_krtr and p_action in('schedule','resolve','retract','archive','approve') and not official_alerts_private.staff_permission(case p_action when 'approve' then 'review' else p_action end) then raise exception 'Granular alert action permission required';end if;\n if a.status='archived' then");
  source=source.replaceAll("official_alerts_private.staff_role() in ('admin','editor','producer')","(official_alerts_private.staff_role() in ('admin','editor','producer') or nrcs_permissions_private.explicit(auth.uid(),'alerts.draft') and public.nrcs_permission_scope('alerts.draft')>0)");
  source=source.replaceAll("official_alerts_private.staff_role()='producer'","(official_alerts_private.staff_role()='producer' or nrcs_permissions_private.explicit(auth.uid(),'alerts.draft') and public.nrcs_permission_scope('alerts.draft')>0)");
 }
 if(name==='official_alert_context'){
  source=source.replace("if actor is null then", "if exists(select 1 from public.nrcs_staff_profiles where id=actor) and public.nrcs_permission_scope('alerts.read')=0 then raise exception 'Alert read permission denied';end if;\n if actor is null then");
  source=source.replace("jsonb_build_object('userId',actor,","jsonb_build_object('permissions',public.nrcs_permission_context()->'permissions','userId',actor,");
  source=source.replace(/'identities',case when[\s\S]*?else '\[\]'::jsonb end,/,()=>"'identities','[]'::jsonb,");
 }
 if(name==='official_alert_tick'){
  source=source.replaceAll("r in ('admin','editor') and 'publish_krtr'=any(i.grants)","nrcs_permissions_private.scope(i.user_id,'alerts.publish_krtr')>0");
  source=source.replace("(staff.role::text='admin' or staff.role::text='editor' and 'review'=any(reviewer.grants) and exists(select 1 from public.nrcs_staff_districts where staff_id=reviewer.user_id and district_key=g.district_key))","nrcs_permissions_private.scope(reviewer.user_id,'alerts.review')>0 and (staff.role::text='admin' or exists(select 1 from public.nrcs_staff_districts where staff_id=reviewer.user_id and district_key=g.district_key))");
  source=source.replace("if not valid then", "if exists(select 1 from auth.users where id=a.scheduled_by and (deleted_at is not null or banned_until>now())) or nrcs_permissions_private.explicit(a.scheduled_by,'alerts.schedule') and nrcs_permissions_private.scope(a.scheduled_by,'alerts.schedule')=0 or exists(select 1 from public.nrcs_staff_profiles where id=a.scheduled_by) and nrcs_permissions_private.scope(a.scheduled_by,'alerts.read')=0 then valid:=false;end if;\n  if not valid then");
 }
 alerts+='\n'+source+';\n';
}
enforcement+='\n'+alerts;
let sql=fs.readFileSync('supabase/nrcs/granular/core.sql','utf8').replace('-- GENERATED_CATALOG',()=>catalogSQL).replace('-- GENERATED_ENFORCEMENT',()=>enforcement);
const hardenedNames=[...new Set([...sql.matchAll(/create(?: or replace)? function public\.([\w]+)/gi)].map(m=>m[1]))];
const acl=`alter table nrcs_permissions_private.admin_guard enable row level security;alter table nrcs_permissions_private.table_resources enable row level security;\ndo $acl$declare f record;begin for f in select p.oid::regprocedure signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in(${hardenedNames.map(literal).join(',')}) loop execute format('revoke execute on function %s from public,anon',f.signature);execute format('grant execute on function %s to authenticated,service_role',f.signature);end loop;end $acl$;\n`;
sql=sql.replace('revoke all on all functions in schema nrcs_permissions_private',()=>acl+'revoke all on all functions in schema nrcs_permissions_private');
fs.writeFileSync('supabase/nrcs/migrations/20261206125545_granular_user_permissions.sql',sql);
fs.writeFileSync('.vercel/nrcs-granular-enforcement-map.json',JSON.stringify({tables:mapped.map(t=>({table:t.name,resource:resource(t.name),writeAllowed:!readonly.test(t.name)})),functions:changes},null,2));
console.log(JSON.stringify({permissions:catalog.entries.length,tables:mapped.length,functions:changes.length,bytes:sql.length}));
