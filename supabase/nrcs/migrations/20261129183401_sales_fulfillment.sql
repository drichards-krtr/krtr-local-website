begin;
create table public.nrcs_sales_placements (
 id uuid primary key,program_id uuid not null references public.nrcs_programs(id),district_key text not null,
 run_on date not null,revision integer not null,payload jsonb not null,position integer,
 withdrawn boolean not null default false,received_at timestamptz not null default now()
);
create index nrcs_sales_episode on public.nrcs_sales_placements(program_id,run_on);
create table public.nrcs_sales_bindings (
 placement_id uuid not null references public.nrcs_sales_placements(id),edition_id uuid not null references public.nrcs_editions(id) on delete cascade,
 item_id uuid references public.nrcs_rundown_items(id) on delete set null,revision integer not null,
 expected_body text not null,material_ids uuid[] not null,created_at timestamptz not null default now(),
 primary key(placement_id,edition_id)
);
create index nrcs_sales_binding_item on public.nrcs_sales_bindings(item_id);
create table public.nrcs_sales_story_graphics (
 placement_id uuid not null references public.nrcs_sales_placements(id),edition_id uuid not null references public.nrcs_editions(id) on delete cascade,
 item_id uuid not null references public.nrcs_rundown_items(id) on delete cascade,revision integer not null,
 primary key(placement_id,edition_id,item_id)
);
alter table public.nrcs_sales_story_graphics enable row level security;
revoke all on public.nrcs_sales_story_graphics from public,anon,authenticated;
grant all on public.nrcs_sales_story_graphics to service_role;

create function public.nrcs_sales_category(p_slug text) returns text language sql immutable set search_path='' as $$
select case when p_slug='elections' then 'P07' when p_slug in ('sports','school-sports','sports-leagues') then 'P08' when p_slug in ('local-government','government','lpc-government','dysart-government','vinton-government','shellsburg-government') then 'P09' when p_slug in ('schools','school-activities','ucsd','vscsd','bcsd') then 'P10' when p_slug in ('events','community-events') then 'P11' else null end$$;
revoke all on function public.nrcs_sales_category(text) from public,anon,authenticated;
create table public.nrcs_sales_recovery_history (
 id uuid primary key default gen_random_uuid(),placement_id uuid not null references public.nrcs_sales_placements(id),
 edition_id uuid not null references public.nrcs_editions(id),actor_id uuid references public.nrcs_staff_profiles(id),
 revision integer not null,created_at timestamptz not null default now()
);
create table public.nrcs_sales_publications (
 edition_id uuid not null references public.nrcs_editions(id),event_id uuid primary key,
 evidence jsonb not null,episode_url text,reported_at timestamptz,last_error text,created_at timestamptz not null default now()
);
alter table public.nrcs_sales_placements enable row level security;
alter table public.nrcs_sales_bindings enable row level security;
alter table public.nrcs_sales_recovery_history enable row level security;
alter table public.nrcs_sales_publications enable row level security;
revoke all on public.nrcs_sales_placements,public.nrcs_sales_bindings,public.nrcs_sales_recovery_history,public.nrcs_sales_publications from public,anon,authenticated;
grant select on public.nrcs_sales_placements,public.nrcs_sales_bindings,public.nrcs_sales_recovery_history,public.nrcs_sales_publications to authenticated;
grant all on public.nrcs_sales_placements,public.nrcs_sales_bindings,public.nrcs_sales_recovery_history,public.nrcs_sales_publications to service_role;
create function public.nrcs_sales_receive(p_program uuid,p_district text,p_on date,p_placement jsonb) returns void language plpgsql security definer set search_path='' as $$begin
perform pg_advisory_xact_lock(hashtextextended('sales-placement:'||(p_placement->>'id'),0));
if not exists(select 1 from public.nrcs_programs where id=p_program and district_key=p_district) then raise exception 'Program district mismatch';end if;
if exists(select 1 from public.nrcs_sales_placements where id=(p_placement->>'id')::uuid and (program_id<>p_program or district_key<>p_district or run_on<>p_on)) then raise exception 'Placement identity changed';end if;
insert into public.nrcs_sales_placements(id,program_id,district_key,run_on,revision,payload,position,withdrawn) values((p_placement->>'id')::uuid,p_program,p_district,p_on,(p_placement->>'revision')::integer,p_placement->'payload',nullif(p_placement->>'position','')::integer,p_placement->>'status'='withdrawn') on conflict(id) do update set revision=excluded.revision,payload=excluded.payload,position=excluded.position,withdrawn=excluded.withdrawn,received_at=now() where nrcs_sales_placements.revision<=excluded.revision;
end$$;
revoke all on function public.nrcs_sales_receive(uuid,text,date,jsonb) from public,anon,authenticated;
grant execute on function public.nrcs_sales_receive(uuid,text,date,jsonb) to service_role;
create policy sales_placement_read on public.nrcs_sales_placements for select to authenticated using(public.nrcs_has_role('producer') and public.nrcs_can_access_district(district_key));
create policy sales_binding_read on public.nrcs_sales_bindings for select to authenticated using(exists(select 1 from public.nrcs_editions e where e.id=edition_id and public.nrcs_has_role('producer') and public.nrcs_can_access_district(e.district_key)));
create policy sales_recovery_read on public.nrcs_sales_recovery_history for select to authenticated using(exists(select 1 from public.nrcs_editions e where e.id=edition_id and public.nrcs_has_role('producer') and public.nrcs_can_access_district(e.district_key)));
create policy sales_publication_read on public.nrcs_sales_publications for select to authenticated using(exists(select 1 from public.nrcs_editions e where e.id=edition_id and public.nrcs_has_role('producer') and public.nrcs_can_access_district(e.district_key)));

-- Bindings are not client-editable. Copying/editing a rundown item never creates
-- a new paid placement identity, and deletion retains the missing expectation.
create function public.nrcs_sales_check(p_edition uuid) returns jsonb language sql stable security definer set search_path='' as $$
select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'revision',p.revision,'advertiser',p.payload->>'advertiser','product_code',p.payload->>'product_code','eligible',p.payload->'eligible','withdrawn',p.withdrawn,'blocks',p.payload->'blocks','materials',p.payload->'materials','position',p.position,'item_id',b.item_id,'missing',
case when p.withdrawn then 'withdrawn' when p.payload->>'eligible'<>'true' then 'blocked in Sales' when b.placement_id is null then 'rundown item missing' when b.revision<>p.revision then 'approved version changed'
when p.payload->>'product_code' in ('P07','P08','P09','P10','P11') and exists(select 1 from public.nrcs_rundown_items ri join public.nrcs_stories s on s.id=ri.story_id join public.nrcs_categories c on c.id=s.category_id where ri.edition_id=p_edition and public.nrcs_sales_category(c.slug)=p.payload->>'product_code' and not exists(select 1 from public.nrcs_sales_story_graphics sg where sg.placement_id=p.id and sg.edition_id=p_edition and sg.item_id=ri.id and sg.revision=p.revision)) then 'category logo missing from qualifying story'
when p.payload->>'product_code' not in ('P07','P08','P09','P10','P11') and (b.item_id is null or i.id is null) then 'rundown item missing'
when p.payload->>'product_code' not in ('P07','P08','P09','P10','P11') and (coalesce(btrim(i.body_html),'')='' or i.body_html is distinct from b.expected_body) then 'approved copy changed or missing'
when exists(select 1 from unnest(b.material_ids) mid where not exists(select 1 from public.nrcs_edition_assets ea join public.nrcs_assets a on a.id=ea.asset_id where ea.edition_id=p_edition and (ea.rundown_item_id=b.item_id or (b.item_id is null and ea.rundown_item_id is null)) and a.id=mid and a.metadata->>'sales_revision'=p.revision::text and exists(select 1 from jsonb_array_elements(p.payload->'materials') material where material->>'media_id'=a.metadata->>'sales_media_id' and material->>'sha256' is not distinct from a.metadata->>'sha256' and material->>'public_id' is not distinct from a.cloudinary_public_id and a.cloudinary_url='/api/sales/artwork/'||p.id||'/'||p.revision||'/'||(material->>'media_id')))) then 'approved graphic missing or changed' else null end,
'story_items',coalesce((select jsonb_agg(ri.id) from public.nrcs_rundown_items ri join public.nrcs_stories s on s.id=ri.story_id join public.nrcs_categories c on c.id=s.category_id where ri.edition_id=p_edition and public.nrcs_sales_category(c.slug)=p.payload->>'product_code'),'[]'::jsonb)
) order by p.position nulls last,p.id),'[]'::jsonb)
from public.nrcs_editions e join public.nrcs_sales_placements p on p.program_id=e.program_id and p.run_on=(e.air_at at time zone 'America/Chicago')::date left join public.nrcs_sales_bindings b on b.placement_id=p.id and b.edition_id=e.id left join public.nrcs_rundown_items i on i.id=b.item_id and i.edition_id=e.id where e.id=p_edition
$$;
revoke all on function public.nrcs_sales_check(uuid) from public,anon,authenticated;
grant execute on function public.nrcs_sales_check(uuid) to service_role;

create function public.nrcs_sales_restore(p_placement uuid,p_edition uuid,p_actor uuid default null) returns void language plpgsql security definer set search_path='' as $$
declare p public.nrcs_sales_placements;e public.nrcs_editions;b public.nrcs_sales_bindings;m jsonb;body text='';item uuid;ids uuid[]='{}';aid uuid;anchor integer;code text;
begin
perform pg_advisory_xact_lock(hashtextextended('sales-edition:'||p_edition,0));
select * into p from public.nrcs_sales_placements where id=p_placement;
select * into e from public.nrcs_editions where id=p_edition;
if p.id is null or e.id is null or p.program_id<>e.program_id or p.district_key<>e.district_key or p.run_on<>(e.air_at at time zone 'America/Chicago')::date or p.withdrawn or p.payload->>'eligible'<>'true' then raise exception 'Placement is not eligible for this edition';end if;
if exists(select 1 from public.nrcs_sales_publications where edition_id=e.id and reported_at is not null) then raise exception 'Published evidence is frozen; recovery cannot rewrite it';end if;
select * into b from public.nrcs_sales_bindings where placement_id=p.id and edition_id=e.id;
code=p.payload->>'product_code';
for m in select value from jsonb_array_elements(p.payload->'materials') loop
if m->'content'->>'spoken_copy' is not null then body=body||case when body='' then '' else E'\n\n' end||(m->'content'->>'spoken_copy');end if;
if m->'content'->>'recognition' is not null then body=body||E'\n'||(m->'content'->>'recognition');end if;
end loop;
if btrim(body)='' then raise exception 'Approved copy is missing';end if;
body='<p>'||replace(replace(replace(replace(body,'&','&amp;'),'<','&lt;'),'>','&gt;'),E'\n','<br>')||'</p>';
item=b.item_id;
-- Paid scripts are their own items. Never overwrite an editorial story's copy.
if code in ('P07','P08','P09','P10','P11') then
item=null;
insert into public.nrcs_sales_story_graphics(placement_id,edition_id,item_id,revision) select p.id,e.id,ri.id,p.revision from public.nrcs_rundown_items ri join public.nrcs_stories s on s.id=ri.story_id join public.nrcs_categories c on c.id=s.category_id where ri.edition_id=e.id and public.nrcs_sales_category(c.slug)=code on conflict(placement_id,edition_id,item_id) do update set revision=p.revision;
elsif item is null or not exists(select 1 from public.nrcs_rundown_items where id=item and edition_id=e.id) then
select min(sort_order) into anchor from public.nrcs_rundown_items where edition_id=e.id and case when code='P13' then true when code='P04' then lower(title) ~ '(headline story|lead story|news)' else lower(title) ~ '(sports|events|weather|wx|close)' end;
anchor=coalesce(anchor,(select coalesce(max(sort_order),0)+10 from public.nrcs_rundown_items where edition_id=e.id));
update public.nrcs_rundown_items set sort_order=sort_order+10 where edition_id=e.id and sort_order>=anchor;
insert into public.nrcs_rundown_items(edition_id,item_type,sort_order,title,body_html,segment_kind) values(e.id,'script',anchor,case when code='P05' then 'Daily Special' when code='P13' then 'Studio Sponsor' when code='P04' then 'Show Sponsor — Show Open' else 'Coverage Sponsor — attach to qualifying story' end||' · '||(p.payload->>'advertiser'),body,'Sales '||code) returning id into item;
else update public.nrcs_rundown_items set body_html=body where id=item;end if;
for m in select value from jsonb_array_elements(p.payload->'materials') loop
-- An asset UUID is local to a placement + version, not reused across bookings.
aid=(substr(md5(p.id::text||':'||p.revision||':'||(m->>'slot')),1,8)||'-'||substr(md5(p.id::text||':'||p.revision||':'||(m->>'slot')),9,4)||'-4'||substr(md5(p.id::text||':'||p.revision||':'||(m->>'slot')),14,3)||'-8'||substr(md5(p.id::text||':'||p.revision||':'||(m->>'slot')),18,3)||'-'||substr(md5(p.id::text||':'||p.revision||':'||(m->>'slot')),21,12))::uuid;
ids=array_append(ids,aid);
insert into public.nrcs_assets(id,asset_type,title,district_key,cloudinary_public_id,cloudinary_url,metadata) values(aid,'graphic',(p.payload->>'advertiser')||' · '||(m->>'slot'),p.district_key,m->>'public_id','/api/sales/artwork/'||p.id||'/'||p.revision||'/'||(m->>'media_id'),jsonb_build_object('sales_placement_id',p.id,'sales_revision',p.revision,'sales_slot',m->>'slot','sales_media_id',m->>'media_id','sha256',m->>'sha256')) on conflict(id) do update set cloudinary_public_id=excluded.cloudinary_public_id,cloudinary_url=excluded.cloudinary_url,metadata=excluded.metadata;
insert into public.nrcs_edition_assets(edition_id,asset_id,rundown_item_id) values(e.id,aid,item) on conflict(edition_id,asset_id) do update set rundown_item_id=excluded.rundown_item_id;
end loop;
delete from public.nrcs_edition_assets a using public.nrcs_assets asset where a.edition_id=e.id and a.asset_id=asset.id and asset.metadata->>'sales_placement_id'=p.id::text and not(a.asset_id=any(ids));
insert into public.nrcs_sales_bindings(placement_id,edition_id,item_id,revision,expected_body,material_ids) values(p.id,e.id,item,p.revision,body,ids) on conflict(placement_id,edition_id) do update set item_id=item,revision=p.revision,expected_body=body,material_ids=ids;
insert into public.nrcs_sales_recovery_history(placement_id,edition_id,actor_id,revision) values(p.id,e.id,p_actor,p.revision);
end$$;
revoke all on function public.nrcs_sales_restore(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.nrcs_sales_restore(uuid,uuid,uuid) to service_role;
create function public.nrcs_sales_order(p_edition uuid) returns void language plpgsql security definer set search_path='' as $$begin
perform pg_advisory_xact_lock(hashtextextended('sales-edition:'||p_edition,0));
if not exists(select 1 from public.nrcs_sales_placements p join public.nrcs_editions e on e.program_id=p.program_id and p.run_on=(e.air_at at time zone 'America/Chicago')::date where e.id=p_edition and not p.withdrawn) or exists(select 1 from public.nrcs_sales_publications where edition_id=p_edition and reported_at is not null) then return;end if;
with ranked as (
 select i.id,i.sort_order,p.position,
 case when p.payload->>'product_code'='P13' then 0 when lower(i.title)~'headline tease' then 10 when p.payload->>'product_code'='P04' or lower(i.title)~'^(intro|show open)' then 20 when i.item_type='story' and i.sort_order=(select min(ri.sort_order) from public.nrcs_rundown_items ri where ri.edition_id=p_edition and ri.item_type='story') then 30 when p.payload->>'product_code'='P05' then 50 when lower(i.title||' '||coalesce(i.segment_kind,''))~'sports' then 60 when lower(i.title||' '||coalesce(i.segment_kind,''))~'events' then 70 when lower(i.title||' '||coalesce(i.segment_kind,''))~'(weather|wx)' then 80 when lower(i.title||' '||coalesce(i.segment_kind,''))~'(close|outro)' then 90 else 40 end as section
 from public.nrcs_rundown_items i left join public.nrcs_sales_bindings b on b.item_id=i.id and b.edition_id=p_edition left join public.nrcs_sales_placements p on p.id=b.placement_id where i.edition_id=p_edition
), ordered as (select id,(row_number() over(order by section,case when section=50 then position end nulls last,sort_order,id)*10)::integer as new_order from ranked)
update public.nrcs_rundown_items i set sort_order=o.new_order from ordered o where i.id=o.id and i.sort_order<>o.new_order;
end$$;
revoke all on function public.nrcs_sales_order(uuid) from public,anon,authenticated;
grant execute on function public.nrcs_sales_order(uuid) to service_role;
commit;
