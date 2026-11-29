begin;
create table public.sales_nrcs_programs (
 show_id uuid primary key references public.sales_shows(id),program_id uuid not null unique,
 updated_by uuid references public.sales_profiles(id),updated_at timestamptz not null default now()
);
create table public.sales_broadcast_placements (
 id uuid primary key default gen_random_uuid(),agreement_id uuid not null references public.sales_agreements(id),
 line_id uuid not null,show_id uuid not null references public.sales_shows(id),program_id uuid not null,
 organization_id uuid not null references public.sales_organizations(id),district_key text not null,run_on date not null,
 product_code text not null,payload jsonb not null,revision integer not null default 1,
 status text not null default 'pending' check(status in ('pending','retained','missing','withdrawn')),
 acknowledgement jsonb,last_checked_at timestamptz,updated_at timestamptz not null default now(),
 unique(agreement_id,line_id,show_id,run_on)
);
create index sales_broadcast_episode on public.sales_broadcast_placements(program_id,run_on);
create index sales_broadcast_campaign on public.sales_broadcast_placements(agreement_id);
create table sales_private.broadcast_versions (
 placement_id uuid not null references public.sales_broadcast_placements(id),revision integer not null,payload jsonb not null,
 created_at timestamptz not null default now(),primary key(placement_id,revision)
);
alter table sales_private.broadcast_versions enable row level security;
create function sales_private.retain_broadcast_version() returns trigger language plpgsql security definer set search_path='' as $$begin insert into sales_private.broadcast_versions(placement_id,revision,payload) values(new.id,new.revision,new.payload) on conflict do nothing;return null;end$$;
revoke all on function sales_private.retain_broadcast_version() from public,anon,authenticated;
create trigger sales_retain_broadcast_version after insert or update on public.sales_broadcast_placements for each row execute function sales_private.retain_broadcast_version();
create table public.sales_broadcast_deliveries (
 placement_id uuid primary key references public.sales_broadcast_placements(id),event_id uuid not null,
 episode_id uuid not null,episode_url text not null,status text not null check(status in ('delivered','exception')),
 evidence jsonb not null,recorded_at timestamptz not null default now()
);
create table sales_private.special_rotation (
 show_id uuid not null references public.sales_shows(id),organization_id uuid not null references public.sales_organizations(id),
 saved_order bigint generated always as identity,last_first_at timestamptz,primary key(show_id,organization_id)
);
create table sales_private.special_episode_order (
 show_id uuid not null,run_on date not null,organization_id uuid not null,position integer not null,
 primary key(show_id,run_on,organization_id),unique(show_id,run_on,position)
);
alter table public.sales_nrcs_programs enable row level security;
alter table public.sales_broadcast_placements enable row level security;
alter table public.sales_broadcast_deliveries enable row level security;
alter table sales_private.special_rotation enable row level security;
alter table sales_private.special_episode_order enable row level security;
revoke all on public.sales_nrcs_programs,public.sales_broadcast_placements,public.sales_broadcast_deliveries from public,anon,authenticated;
grant select on public.sales_nrcs_programs,public.sales_broadcast_placements,public.sales_broadcast_deliveries to authenticated;
grant all on public.sales_nrcs_programs,public.sales_broadcast_placements,public.sales_broadcast_deliveries,sales_private.special_rotation,sales_private.special_episode_order to service_role;
create policy sales_nrcs_programs_read on public.sales_nrcs_programs for select to authenticated using(exists(select 1 from public.sales_shows s where s.id=show_id and sales_private.can_manage_district(s.district_key)));
create policy sales_broadcast_staff_read on public.sales_broadcast_placements for select to authenticated using(sales_private.can_edit_customer(organization_id) or sales_private.can_manage_district(district_key));
create policy sales_broadcast_delivery_read on public.sales_broadcast_deliveries for select to authenticated using(exists(select 1 from public.sales_broadcast_placements p where p.id=placement_id));

create function public.sales_link_nrcs_program(p_show uuid,p_program uuid) returns void language plpgsql security definer set search_path='' as $$
begin
if not exists(select 1 from public.sales_shows s where s.id=p_show and s.active and sales_private.can_manage_district(s.district_key)) then raise exception 'Scoped manager required';end if;
if exists(select 1 from public.sales_broadcast_placements where show_id=p_show) then raise exception 'Program mapping is in use; reconcile existing placements before changing it';end if;
insert into public.sales_nrcs_programs(show_id,program_id,updated_by) values(p_show,p_program,auth.uid()) on conflict(show_id) do update set program_id=excluded.program_id,updated_by=auth.uid(),updated_at=now();
end$$;
revoke all on function public.sales_link_nrcs_program(uuid,uuid) from public,anon;
grant execute on function public.sales_link_nrcs_program(uuid,uuid) to authenticated;

create function public.sales_broadcast_work() returns jsonb language sql stable security definer set search_path='' as $$
select coalesce(jsonb_agg(work),'[]'::jsonb) from (select x.* from (
 select distinct m.program_id,u.run_on from public.sales_inventory_units u join public.sales_shows sh on sh.district_key=u.district_key join public.sales_nrcs_programs m on m.show_id=sh.id where not u.is_test and u.product_code in ('P04','P05','P07','P08','P09','P10','P11','P13') and u.run_on between (now() at time zone 'America/Chicago')::date-30 and (now() at time zone 'America/Chicago')::date+60
 union select p.program_id,p.run_on from public.sales_broadcast_placements p where p.run_on>=(now() at time zone 'America/Chicago')::date-30
)x order by (select max(p.updated_at) from public.sales_broadcast_placements p where p.program_id=x.program_id and p.run_on=x.run_on) nulls first,x.run_on limit 12)work$$;
revoke all on function public.sales_broadcast_work() from public,anon,authenticated;
grant execute on function public.sales_broadcast_work() to service_role;
create function public.sales_broadcast_media(p_id uuid,p_revision integer,p_media uuid) returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('public_id',m.public_id,'format',m.format,'sha256',m.sha256) from public.sales_asset_media m where m.id=p_media and exists(select 1 from sales_private.broadcast_versions v cross join lateral jsonb_array_elements(v.payload->'materials') material where v.placement_id=p_id and v.revision=p_revision and material->>'media_id'=p_media::text)
$$;
revoke all on function public.sales_broadcast_media(uuid,integer,uuid) from public,anon,authenticated;
grant execute on function public.sales_broadcast_media(uuid,integer,uuid) to service_role;

-- Return only production instructions. No customer contacts or financial details.
create function public.sales_prepare_broadcast(p_program uuid,p_on date) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.sales_shows;g public.sales_agreements;l jsonb;r jsonb;m jsonb;payload jsonb;materials jsonb;eligible boolean;seen uuid[]='{}';pid uuid;org uuid;pos integer;
begin
perform pg_advisory_xact_lock(hashtextextended('broadcast:'||p_program||':'||p_on,0));
select sh.* into s from public.sales_shows sh join public.sales_nrcs_programs m on m.show_id=sh.id where m.program_id=p_program and sh.active;
if not found then return jsonb_build_object('schema_version',1,'program_id',p_program,'run_on',p_on,'mapped',false,'placements','[]'::jsonb);end if;
for g in select a.* from public.sales_agreements a where not a.is_test and exists(select 1 from public.sales_inventory_units u where u.agreement_id=a.id and u.run_on=p_on and u.product_code in ('P04','P05','P07','P08','P09','P10','P11','P13')) loop
for l in select value from jsonb_array_elements(g.snapshot->'lines') where value->>'district_key'=s.district_key and value->>'product_code' in ('P04','P05','P07','P08','P09','P10','P11','P13') and (value->'run_dates') ? p_on::text loop
if l->>'product_code' in ('P04','P05') and (l->>'show_id')::uuid is distinct from s.id then continue;end if;
if l->>'product_code'='P13' and ((l->>'studio_id')::uuid is distinct from s.studio_id or s.studio_id is null) then continue;end if;
if l->>'product_code' in ('P07','P08','P09','P10','P11') and s.show_key<>'morning-kickstart' then continue;end if;
r=sales_private.creative_readiness_base(g.id,(l->>'line_id')::uuid,p_on);
eligible=not exists(select 1 from jsonb_array_elements(r->'blocks') b where b->>'code'<>'nrcs_handoff' and b->'exception_id'='null'::jsonb);
materials='[]';
for m in select value from jsonb_array_elements(r->'materials') where value->>'slot' not in ('social_image','web_banner') loop
materials=materials||jsonb_build_array(m||(select jsonb_build_object('sha256',am.sha256,'public_id',am.public_id,'format',am.format,'width',am.width,'height',am.height) from public.sales_asset_media am where am.id=(m->>'media_id')::uuid));end loop;
-- An exception cannot manufacture absent materials or copy.
eligible=eligible and jsonb_array_length(materials)>0 and not exists(select 1 from jsonb_array_elements(materials) mat where mat->>'media_id' is null);
payload=jsonb_build_object('advertiser',(select company_name from public.sales_organizations where id=g.organization_id),'product_code',l->>'product_code','materials',materials,'eligible',eligible,'blocks',r->'blocks','has_exception',r->'has_exception');
insert into public.sales_broadcast_placements(agreement_id,line_id,show_id,program_id,organization_id,district_key,run_on,product_code,payload)
values(g.id,(l->>'line_id')::uuid,s.id,p_program,g.organization_id,s.district_key,p_on,l->>'product_code',payload)
on conflict(agreement_id,line_id,show_id,run_on) do update set payload=excluded.payload,revision=sales_broadcast_placements.revision+case when sales_broadcast_placements.payload is distinct from excluded.payload then 1 else 0 end,status=case when sales_broadcast_placements.payload is distinct from excluded.payload then 'pending' else sales_broadcast_placements.status end,updated_at=now()
returning id into pid;seen=array_append(seen,pid);
end loop;end loop;
update public.sales_broadcast_placements set status='withdrawn',revision=revision+1,payload=jsonb_set(sales_broadcast_placements.payload,'{eligible}','false'),updated_at=now() where program_id=p_program and run_on=p_on and not(id=any(seen)) and status<>'withdrawn';
insert into sales_private.special_rotation(show_id,organization_id) select distinct show_id,organization_id from public.sales_broadcast_placements where program_id=p_program and run_on=p_on and product_code='P05' and sales_broadcast_placements.payload->>'eligible'='true' order by organization_id on conflict do nothing;
select coalesce(max(position),0) into pos from sales_private.special_episode_order where show_id=s.id and run_on=p_on;
for org in select distinct_placements.organization_id from (select distinct p.organization_id from public.sales_broadcast_placements p where p.program_id=p_program and p.run_on=p_on and p.product_code='P05' and p.payload->>'eligible'='true') distinct_placements join sales_private.special_rotation r on r.show_id=s.id and r.organization_id=distinct_placements.organization_id where not exists(select 1 from sales_private.special_episode_order e where e.show_id=s.id and e.run_on=p_on and e.organization_id=r.organization_id) order by r.last_first_at nulls first,r.saved_order loop
pos=pos+1;insert into sales_private.special_episode_order values(s.id,p_on,org,pos);end loop;
return jsonb_build_object('schema_version',1,'mapped',true,'program_id',p_program,'district_key',s.district_key,'run_on',p_on,'placements',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'agreement_id',p.agreement_id,'line_id',p.line_id,'revision',p.revision,'status',p.status,'position',e.position,'payload',p.payload) order by e.position nulls last,p.id) from public.sales_broadcast_placements p left join sales_private.special_episode_order e on e.show_id=p.show_id and e.run_on=p.run_on and e.organization_id=p.organization_id where p.program_id=p_program and p.run_on=p_on),'[]'::jsonb));
end$$;
revoke all on function public.sales_prepare_broadcast(uuid,date) from public,anon,authenticated;
grant execute on function public.sales_prepare_broadcast(uuid,date) to service_role;

create function public.sales_ack_broadcast(p_id uuid,p_revision integer,p_status text,p_evidence jsonb) returns void language plpgsql security definer set search_path='' as $$
declare p public.sales_broadcast_placements;begin
select * into p from public.sales_broadcast_placements where id=p_id for update;
if not found or p.revision<>p_revision or p_status not in ('retained','missing') or p.status='withdrawn' then raise exception 'Stale or invalid acknowledgement';end if;
update public.sales_broadcast_placements set status=p_status,acknowledgement=p_evidence,last_checked_at=now() where id=p.id;
if p_status='missing' and (p.status<>'missing' or p.acknowledgement is distinct from p_evidence) then
insert into public.sales_notifications(recipient_id,event_key,organization_id,message,action_path) select pr.id,'broadcast-missing:'||p.id||':'||p_revision,p.organization_id,'NRCS production material is missing or incomplete. Review the campaign.','/campaigns/'||p.agreement_id from public.sales_profiles pr where pr.active and (pr.id=(select seller_id from public.sales_agreements where id=p.agreement_id) or exists(select 1 from public.sales_owner where user_id=pr.id) or exists(select 1 from public.sales_staff_scopes sc where sc.user_id=pr.id and sc.role in ('district_manager','regional_manager') and (sc.district_key=p.district_key or sc.region_id=(select region_id from public.sales_districts where district_key=p.district_key)))) on conflict do nothing;
end if;
if p_status='retained' then update public.sales_notifications set read_at=coalesce(read_at,now()) where event_key like 'broadcast-missing:'||p.id||':%';delete from sales_private.asset_notice_outbox where event_key like 'broadcast-missing:'||p.id||':%' and sent_at is null;end if;
end$$;
revoke all on function public.sales_ack_broadcast(uuid,integer,text,jsonb) from public,anon,authenticated;
grant execute on function public.sales_ack_broadcast(uuid,integer,text,jsonb) to service_role;

alter function sales_private.creative_readiness(uuid,uuid,date) rename to creative_readiness_pre_broadcast;
create function sales_private.creative_readiness(p_agreement uuid,p_line uuid,p_on date) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r jsonb;begin
r=sales_private.creative_readiness_pre_broadcast(p_agreement,p_line,p_on);
if not (r->>'is_test')::boolean and exists(select 1 from public.sales_broadcast_placements p where p.agreement_id=p_agreement and p.line_id=p_line and p.run_on=p_on) and not exists(select 1 from public.sales_broadcast_placements p where p.agreement_id=p_agreement and p.line_id=p_line and p.run_on=p_on and (p.status<>'retained' or p.last_checked_at<now()-interval '10 minutes' or p.payload->>'eligible'<>'true' or p.payload->'materials' is distinct from (select coalesce(jsonb_agg(m||(select jsonb_build_object('sha256',am.sha256,'public_id',am.public_id,'format',am.format,'width',am.width,'height',am.height) from public.sales_asset_media am where am.id=(m->>'media_id')::uuid)),'[]'::jsonb) from jsonb_array_elements(r->'materials') m where m->>'slot' not in ('social_image','web_banner')))) then
r=jsonb_set(r,'{blocks}',coalesce((select jsonb_agg(b) from jsonb_array_elements(r->'blocks') b where b->>'code'<>'nrcs_handoff'),'[]'::jsonb));
end if;
r=r||jsonb_build_object('ready',not exists(select 1 from jsonb_array_elements(r->'blocks') b where b->'exception_id'='null'::jsonb));return r||jsonb_build_object('fulfillment_allowed',not (r->>'is_test')::boolean and (r->>'ready')::boolean);end$$;
revoke all on function sales_private.creative_readiness(uuid,uuid,date),sales_private.creative_readiness_pre_broadcast(uuid,uuid,date) from public,anon,authenticated;

create function public.sales_record_broadcast_publication(p_event uuid,p_episode uuid,p_url text,p_placements jsonb) returns void language plpgsql security definer set search_path='' as $$
declare e jsonb;p public.sales_broadcast_placements;prior public.sales_broadcast_deliveries;state text;begin
perform pg_advisory_xact_lock(hashtextextended('broadcast-publication:'||p_episode,0));
if p_url !~ '^https://(www\.)?krtrlocal\.tv/' or jsonb_typeof(p_placements)<>'array' then raise exception 'Published KRTR episode evidence required';end if;
for e in select value from jsonb_array_elements(p_placements) loop
select * into p from public.sales_broadcast_placements where id=(e->>'id')::uuid;
if not found then raise exception 'Unknown placement';end if;
select * into prior from public.sales_broadcast_deliveries where placement_id=p.id;
if found then if prior.event_id<>p_event or prior.episode_id<>p_episode or prior.evidence is distinct from e then raise exception 'Publication evidence is immutable';end if;continue;end if;
state=case when e->>'complete'='true' and exists(select 1 from sales_private.broadcast_versions v where v.placement_id=p.id and v.revision=(e->>'revision')::integer and v.payload->>'eligible'='true') then 'delivered' else 'exception' end;
insert into public.sales_broadcast_deliveries values(p.id,p_event,p_episode,p_url,state,e,now());
if state='exception' then
insert into public.sales_notifications(recipient_id,event_key,organization_id,district_key,message,action_path) select a.seller_id,'broadcast-exception:'||p.id,p.organization_id,p.district_key,'Published episode has an undelivered paid placement. Review delivery evidence and remedy.','/campaigns/'||p.agreement_id from public.sales_agreements a where a.id=p.agreement_id on conflict do nothing;
perform sales_private.notify_managers(p.district_key,'broadcast-exception:'||p.id,p.organization_id,'Published episode has an undelivered paid placement. Review delivery evidence and remedy.','/campaigns/'||p.agreement_id);
end if;
end loop;
-- Only the actual first delivered Special advances rotation; no status/edit retry can advance it twice.
update sales_private.special_rotation r set last_first_at=now() where (r.show_id,r.organization_id) in (
select bp.show_id,bp.organization_id from public.sales_broadcast_placements bp join public.sales_broadcast_deliveries d on d.placement_id=bp.id join sales_private.special_episode_order o on o.show_id=bp.show_id and o.run_on=bp.run_on and o.organization_id=bp.organization_id
where d.event_id=p_event and d.status='delivered' and bp.product_code='P05' and o.position=(select min(o2.position) from sales_private.special_episode_order o2 join public.sales_broadcast_placements p2 on p2.show_id=o2.show_id and p2.run_on=o2.run_on and p2.organization_id=o2.organization_id join public.sales_broadcast_deliveries d2 on d2.placement_id=p2.id and d2.status='delivered' and d2.event_id=p_event where o2.show_id=o.show_id and o2.run_on=o.run_on)
) and not exists(select 1 from sales_private.broadcast_rotation_events x where x.event_id=p_event);
insert into sales_private.broadcast_rotation_events values(p_event) on conflict do nothing;
end$$;
create table sales_private.broadcast_rotation_events(event_id uuid primary key);
alter table sales_private.broadcast_rotation_events enable row level security;
revoke all on function public.sales_record_broadcast_publication(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.sales_record_broadcast_publication(uuid,uuid,text,jsonb) to service_role;

create function public.sales_customer_episode_links(p_agreement uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
if not sales_private.can_read_agreement(p_agreement) then raise exception 'Campaign access denied';end if;
return coalesce((select jsonb_agg(jsonb_build_object('run_on',p.run_on,'product_code',p.product_code,'episode_url',d.episode_url,'status',d.status) order by p.run_on) from public.sales_broadcast_placements p join public.sales_broadcast_deliveries d on d.placement_id=p.id where p.agreement_id=p_agreement and d.status='delivered'),'[]'::jsonb);end$$;
revoke all on function public.sales_customer_episode_links(uuid) from public,anon;
grant execute on function public.sales_customer_episode_links(uuid) to authenticated;
create function sales_private.broadcast_action_email() returns trigger language plpgsql security definer set search_path='' as $$begin
if new.event_key like 'broadcast-missing:%' or new.event_key like 'broadcast-exception:%' then
insert into sales_private.asset_notice_outbox(event_key,recipient_id,subject,message,action_path) values(new.event_key,new.recipient_id,case when new.event_key like 'broadcast-exception:%' then 'Published placement needs a remedy' else 'NRCS placement needs attention' end,new.message,new.action_path) on conflict do nothing;
end if;return null;end$$;
revoke all on function sales_private.broadcast_action_email() from public,anon,authenticated;
create trigger sales_broadcast_action_email after insert on public.sales_notifications for each row execute function sales_private.broadcast_action_email();
create function public.sales_broadcast_transfer_failed(p_program uuid,p_on date) returns void language plpgsql security definer set search_path='' as $$declare p public.sales_broadcast_placements;begin
for p in select * from public.sales_broadcast_placements where program_id=p_program and run_on=p_on and status='pending' and payload->>'eligible'='true' loop perform public.sales_ack_broadcast(p.id,p.revision,'missing',jsonb_build_object('missing','NRCS transfer did not confirm; retry required'));end loop;end$$;
revoke all on function public.sales_broadcast_transfer_failed(uuid,date) from public,anon,authenticated;
grant execute on function public.sales_broadcast_transfer_failed(uuid,date) to service_role;
do $$declare tab text;begin foreach tab in array array['sales_nrcs_programs','sales_broadcast_placements','sales_broadcast_deliveries'] loop execute format('create trigger %I after insert or update or delete on public.%I for each row execute function sales_private.capture_audit()',tab||'_audit',tab);end loop;end$$;
create trigger sales_broadcast_delivery_immutable before update or delete on public.sales_broadcast_deliveries for each row execute function sales_private.immutable_record();
commit;
