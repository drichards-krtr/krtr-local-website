-- Sales-only outreach. Shared library; immutable district ownership and sent copies.
begin;
set local lock_timeout='5s';
create table public.sales_outreach_categories(
 id uuid primary key default gen_random_uuid(),name text not null check(length(btrim(name)) between 1 and 100),
 archived boolean not null default false,version integer not null default 1,
 created_by uuid references public.sales_profiles(id),updated_at timestamptz not null default now());
create unique index outreach_category_name on public.sales_outreach_categories(lower(btrim(name)));
insert into public.sales_outreach_categories(name) values('Prospects'),('Current Clients'),('Former Clients'),('Other');
create table public.sales_outreach_templates(
 id uuid primary key default gen_random_uuid(),category_id uuid not null references public.sales_outreach_categories(id),
 district_key text not null references public.sales_districts(district_key),name text not null check(length(btrim(name)) between 1 and 200),
 subject text not null check(length(btrim(subject)) between 1 and 200 and subject !~ E'[\\r\\n]'),
 body text not null check(length(btrim(body)) between 1 and 15000),archived boolean not null default false,
 version integer not null default 1,created_by uuid not null references public.sales_profiles(id),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create index outreach_template_category on public.sales_outreach_templates(category_id,archived);
create index outreach_template_district on public.sales_outreach_templates(district_key);
create table public.sales_outreach_settings(singleton boolean primary key default true check(singleton),
 postal_address text not null default '' check(length(postal_address)<=1000),updated_by uuid references public.sales_profiles(id),updated_at timestamptz not null default now());
insert into public.sales_outreach_settings(singleton,postal_address) values(true,'502 Main St, La Porte City, IA 50651');
create table public.sales_outreach_messages(
 id uuid primary key,template_id uuid not null references public.sales_outreach_templates(id),template_version integer not null,
 template_name text not null,opportunity_id uuid not null references public.sales_opportunities(id),
 organization_id uuid not null references public.sales_organizations(id),actor_id uuid not null references public.sales_profiles(id),
 mode text not null check(mode in ('email','print')),subject text not null check(length(btrim(subject)) between 1 and 200 and subject !~ E'[\\r\\n]'),
 body text not null check(length(btrim(body)) between 1 and 20000),recipient_name text not null,company_name text not null,
 recipient_email text not null,recipient_address text not null,sender_email text not null,sender_name text not null,
 postal_address text not null,is_test boolean not null,unchanged_confirmed boolean not null,
 state text not null default 'draft' check(state in ('draft','queued','processing','sent','delivered','failed','bounced','complained','suppressed','review','test','canceled')),
 unsubscribe_token uuid not null unique default gen_random_uuid(),provider_id text unique,
 created_at timestamptz not null default now(),queued_at timestamptz,sent_at timestamptz,last_error text);
create index outreach_message_opportunity on public.sales_outreach_messages(opportunity_id,created_at desc);
create index outreach_message_actor on public.sales_outreach_messages(actor_id,created_at desc);
alter table public.sales_contact_history add column outreach_message_id uuid unique references public.sales_outreach_messages(id);
create table sales_private.outreach_delivery(
 message_id uuid primary key references public.sales_outreach_messages(id),payload jsonb,
 available_at timestamptz not null default now(),first_attempt_at timestamptz,attempts integer not null default 0,
 locked_until timestamptz,claim_token uuid);
create index outreach_delivery_available on sales_private.outreach_delivery(available_at);
create table sales_private.outreach_unsubscribes(email_hash text primary key,created_at timestamptz not null default now());

create function sales_private.outreach_manager() returns boolean language sql stable security definer set search_path='' as $$
 select sales_private.is_owner() or (sales_private.active_user() and exists(select 1 from public.sales_staff_scopes where user_id=auth.uid() and role in ('district_manager','regional_manager')))
$$;
revoke all on function sales_private.outreach_manager() from public,anon;
grant execute on function sales_private.outreach_manager() to authenticated;
create function public.sales_outreach_context() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('can_use',sales_private.is_sales_staff(),'can_manage_categories',sales_private.outreach_manager(),'owner',sales_private.is_owner(),
 'districts',coalesce((select jsonb_agg(jsonb_build_object('key',district_key,'name',name) order by name) from public.sales_districts where active and sales_private.can_manage_district(district_key)),'[]'::jsonb))
$$;
revoke all on function public.sales_outreach_context() from public,anon;
grant execute on function public.sales_outreach_context() to authenticated;

do $$declare t text;begin
 foreach t in array array['sales_outreach_categories','sales_outreach_templates','sales_outreach_settings','sales_outreach_messages'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 execute format('grant all on public.%I to service_role',t);
 execute format('create trigger outreach_audit after insert or update on public.%I for each row execute function sales_private.capture_audit()',t);
 end loop;
 foreach t in array array['outreach_delivery','outreach_unsubscribes'] loop
 execute format('alter table sales_private.%I enable row level security',t);
 execute format('revoke all on sales_private.%I from public,anon,authenticated',t);
 execute format('grant all on sales_private.%I to service_role',t);
 end loop;end$$;
create policy outreach_categories_read on public.sales_outreach_categories for select to authenticated using(sales_private.is_sales_staff());
create policy outreach_templates_read on public.sales_outreach_templates for select to authenticated using(sales_private.is_sales_staff());
create policy outreach_settings_read on public.sales_outreach_settings for select to authenticated using(sales_private.is_sales_staff());
create policy outreach_messages_read on public.sales_outreach_messages for select to authenticated using(sales_private.is_sales_staff() and sales_private.can_work_opportunity(opportunity_id));

create function public.sales_save_outreach_category(p_id uuid,p_version integer,p_name text,p_archived boolean) returns uuid language plpgsql security definer set search_path='' as $$declare r public.sales_outreach_categories;result uuid;begin
 if not sales_private.outreach_manager() then raise exception 'District manager or higher required';end if;
 if p_name is null or length(btrim(p_name)) not between 1 and 100 or p_archived is null then raise exception 'Category name and status required';end if;
 if p_id is null then insert into public.sales_outreach_categories(name,archived,created_by) values(btrim(p_name),p_archived,auth.uid()) returning id into result;
 else select * into r from public.sales_outreach_categories where id=p_id for update;
 if r.id is null or r.version is distinct from p_version then raise exception 'Category changed; reload before saving';end if;
 update public.sales_outreach_categories set name=btrim(p_name),archived=p_archived,version=version+1,updated_at=now() where id=p_id;result=p_id;end if;return result;
end$$;
revoke all on function public.sales_save_outreach_category(uuid,integer,text,boolean) from public,anon;
grant execute on function public.sales_save_outreach_category(uuid,integer,text,boolean) to authenticated;

create function sales_private.valid_outreach_text(value text) returns boolean language sql immutable set search_path='' as $$
 select value is not null and regexp_replace(value,'\{\{(business_name|contact_name|salesperson_name|salesperson_email|district_name|date)\}\}','','g') !~ '\{\{|\}\}'
$$;
revoke all on function sales_private.valid_outreach_text(text) from public,anon,authenticated;
create function public.sales_save_outreach_template(p_id uuid,p_version integer,p_district text,p_category uuid,p_name text,p_subject text,p_body text,p_archived boolean) returns uuid language plpgsql security definer set search_path='' as $$declare r public.sales_outreach_templates;result uuid;begin
 if not sales_private.can_manage_district(p_district) then raise exception 'Manage templates only within your assigned districts';end if;
 if p_id is not null then select * into r from public.sales_outreach_templates where id=p_id for update;
 if r.id is null or not sales_private.can_manage_district(r.district_key) or r.district_key<>p_district then raise exception 'Template district ownership cannot be changed';end if;
 if r.version is distinct from p_version then raise exception 'Template changed; reload before saving';end if;end if;
 if not exists(select 1 from public.sales_districts where district_key=p_district and active) then raise exception 'Active district required';end if;
 if not exists(select 1 from public.sales_outreach_categories where id=p_category and (not archived or p_archived)) then raise exception 'Choose an active category';end if;
 if p_name is null or length(btrim(p_name)) not between 1 and 200 or p_subject is null or length(btrim(p_subject)) not between 1 and 200 or p_subject ~ E'[\\r\\n]' or p_body is null or length(btrim(p_body)) not between 1 and 15000 or p_archived is null or not sales_private.valid_outreach_text(p_subject) or not sales_private.valid_outreach_text(p_body) then raise exception 'Enter a name, single-line subject and body using supported fields';end if;
 if p_id is null then insert into public.sales_outreach_templates(category_id,district_key,name,subject,body,archived,created_by) values(p_category,p_district,btrim(p_name),btrim(p_subject),btrim(p_body),p_archived,auth.uid()) returning id into result;
 else update public.sales_outreach_templates set category_id=p_category,name=btrim(p_name),subject=btrim(p_subject),body=btrim(p_body),archived=p_archived,version=version+1,updated_at=now() where id=p_id;result=p_id;end if;return result;
end$$;
revoke all on function public.sales_save_outreach_template(uuid,integer,text,uuid,text,text,text,boolean) from public,anon;
grant execute on function public.sales_save_outreach_template(uuid,integer,text,uuid,text,text,text,boolean) to authenticated;
create function public.sales_configure_outreach(p_address text) returns void language plpgsql security definer set search_path='' as $$begin
 if not sales_private.is_owner() then raise exception 'Owner required to change the business mailing address';end if;
 if p_address is null or length(btrim(p_address)) not between 10 and 1000 or p_address ~ '@|https?://' then raise exception 'Enter the physical business mailing address';end if;
 update public.sales_outreach_settings set postal_address=btrim(p_address),updated_by=auth.uid(),updated_at=now() where singleton;
end$$;
revoke all on function public.sales_configure_outreach(text) from public,anon;
grant execute on function public.sales_configure_outreach(text) to authenticated;

create function public.sales_outreach_recipient(p_opportunity uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$declare result jsonb;begin
 if not sales_private.is_sales_staff() or not sales_private.can_work_opportunity(p_opportunity) then raise exception 'Outreach opportunity access denied';end if;
 select jsonb_build_object('organization_id',o.id,'business_name',o.company_name,'contact_name',d.contact_name,'recipient_email',d.contact_email,'recipient_address',d.business_location,'is_test',o.is_test,'salesperson_name',p.display_name,'salesperson_email',u.email,'sender_ready',coalesce(es.state='ready',false),'district_name',sd.name,'date',to_char(now() at time zone 'America/Chicago','FMMonth FMDD, YYYY'),'postal_address',s.postal_address)
 into result from public.sales_opportunities op join public.sales_organizations o on o.id=op.organization_id
 join public.sales_customer_details d on d.organization_id=o.id join public.sales_districts sd on sd.district_key=op.district_key
 join public.sales_profiles p on p.id=auth.uid() join auth.users u on u.id=p.id
 cross join public.sales_outreach_settings s left join public.sales_email_senders es on es.user_id=p.id where op.id=p_opportunity and sales_private.can_read_staff_customer(o.id);
 if result is null then raise exception 'Customer contact unavailable';end if;return result;
end$$;
revoke all on function public.sales_outreach_recipient(uuid) from public,anon;
grant execute on function public.sales_outreach_recipient(uuid) to authenticated;
create function sales_private.merge_outreach(value text,fields jsonb) returns text language sql immutable set search_path='' as $$
 select coalesce(string_agg(case when fragment[1] is not null then coalesce(fields->>substring(fragment[1] from 3 for length(fragment[1])-4),'') else coalesce(fragment[2],fragment[3]) end,'' order by ordinal),'')
 from regexp_matches(value,'(\{\{[a-z_]+\}\})|([^{}]+)|([{}])','g') with ordinality as pieces(fragment,ordinal)
$$;
revoke all on function sales_private.merge_outreach(text,jsonb) from public,anon,authenticated;

create function public.sales_prepare_outreach(p_id uuid,p_template uuid,p_version integer,p_opportunity uuid,p_mode text,p_subject text,p_body text,p_unchanged boolean) returns uuid language plpgsql security definer set search_path='' as $$declare t public.sales_outreach_templates;r public.sales_outreach_messages;fields jsonb;begin
 fields=public.sales_outreach_recipient(p_opportunity);
 select * into t from public.sales_outreach_templates where id=p_template for share;
 if t.id is null or t.archived or t.version is distinct from p_version or not exists(select 1 from public.sales_outreach_categories where id=t.category_id and not archived) then raise exception 'Template changed or was archived; reload and review';end if;
 if p_id is null or p_mode is null or p_mode not in ('email','print') or p_subject is null or length(btrim(p_subject)) not between 1 and 200 or p_subject ~ E'[\\r\\n]' or p_body is null or length(btrim(p_body)) not between 1 and 20000 or p_subject ~ '\{\{|\}\}' or p_body ~ '\{\{|\}\}' then raise exception 'Complete the subject and letter; resolve all template fields';end if;
 if btrim(p_subject)=btrim(sales_private.merge_outreach(t.subject,fields)) and btrim(p_body)=btrim(sales_private.merge_outreach(t.body,fields)) and not coalesce(p_unchanged,false) then raise exception 'Personalize this message, or explicitly confirm the rare unchanged use';end if;
 if p_mode='email' and not (fields->>'recipient_email' ~ '^[^[:space:]@,;<>]+@[^[:space:]@,;<>]+[.][^[:space:]@,;<>]+$') then raise exception 'Save a valid single contact email on the customer file first';end if;
 select * into r from public.sales_outreach_messages where id=p_id;
 if found then if r.actor_id=auth.uid() and r.template_id=p_template and r.template_version=p_version and r.opportunity_id=p_opportunity and r.mode=p_mode and r.subject=btrim(p_subject) and r.body=btrim(p_body) then return r.id;end if;raise exception 'Message request identity changed';end if;
 insert into public.sales_outreach_messages(id,template_id,template_version,template_name,opportunity_id,organization_id,actor_id,mode,subject,body,recipient_name,company_name,recipient_email,recipient_address,sender_email,sender_name,postal_address,is_test,unchanged_confirmed)
 values(p_id,t.id,t.version,t.name,p_opportunity,(fields->>'organization_id')::uuid,auth.uid(),p_mode,btrim(p_subject),btrim(p_body),fields->>'contact_name',fields->>'business_name',lower(btrim(fields->>'recipient_email')),fields->>'recipient_address',lower(fields->>'salesperson_email'),coalesce(fields->>'salesperson_name','KRTR Local'),fields->>'postal_address',(fields->>'is_test')::boolean,coalesce(p_unchanged,false));return p_id;
end$$;
revoke all on function public.sales_prepare_outreach(uuid,uuid,integer,uuid,text,text,text,boolean) from public,anon;
grant execute on function public.sales_prepare_outreach(uuid,uuid,integer,uuid,text,text,text,boolean) to authenticated;

create function public.sales_queue_outreach(p_id uuid) returns void language plpgsql security definer set search_path='' as $$declare m public.sales_outreach_messages;begin
 select * into m from public.sales_outreach_messages where id=p_id for update;
 if m.id is null or m.actor_id<>auth.uid() or not sales_private.is_sales_staff() or not sales_private.can_work_opportunity(m.opportunity_id) then raise exception 'Outreach sending access denied';end if;
 if m.mode<>'email' then raise exception 'Printed letters never send or log automatically';end if;
 if m.state<>'draft' then return;end if;
 if not exists(select 1 from public.sales_outreach_templates t join public.sales_outreach_categories c on c.id=t.category_id where t.id=m.template_id and not t.archived and not c.archived) then raise exception 'Template or category is archived';end if;
 if m.is_test then update public.sales_outreach_messages set state='test' where id=m.id;return;end if;
 if not exists(select 1 from public.sales_email_senders where user_id=auth.uid() and state='ready' and email=m.sender_email) then raise exception 'Your verified sender setup needs attention';end if;
 if length(btrim(m.postal_address))<10 then raise exception 'Configure the business mailing address in Template Admin';end if;
 if exists(select 1 from sales_private.outreach_unsubscribes where email_hash=encode(sha256(convert_to(m.recipient_email,'UTF8')),'hex')) or exists(select 1 from sales_private.email_suppressions where email_hash=encode(sha256(convert_to(m.recipient_email,'UTF8')),'hex')) then raise exception 'This contact cannot receive outreach email';end if;
 perform pg_advisory_xact_lock(hashtext('outreach:'||auth.uid()::text));
 if (select count(*) from public.sales_outreach_messages where actor_id=auth.uid() and mode='email' and state not in ('draft','canceled','test') and queued_at>now()-interval '1 hour')>=30 then raise exception 'Please wait before sending more individual outreach';end if;
 update public.sales_outreach_messages set state='queued',queued_at=now() where id=m.id;
 insert into sales_private.outreach_delivery(message_id) values(m.id) on conflict do nothing;
end$$;
revoke all on function public.sales_queue_outreach(uuid) from public,anon;
grant execute on function public.sales_queue_outreach(uuid) to authenticated;

create function sales_private.outreach_actor_allowed(actor uuid,opportunity uuid) returns boolean language sql stable security definer set search_path='' as $$
 select sales_private.eligible_seller(actor) and exists(select 1 from public.sales_opportunities op join public.sales_organizations o on o.id=op.organization_id
 where op.id=opportunity and
 (op.owner_id=actor or exists(select 1 from public.sales_owner where user_id=actor) or exists(select 1 from public.sales_staff_scopes sc join public.sales_districts sd on sd.district_key=op.district_key where sc.user_id=actor and ((sc.role='district_manager' and sc.district_key=op.district_key) or (sc.role='regional_manager' and sc.region_id=sd.region_id)))) and
 (o.salesperson_id=actor or exists(select 1 from public.sales_owner where user_id=actor) or exists(select 1 from public.sales_organization_districts od join public.sales_districts sd using(district_key) join public.sales_staff_scopes sc on sc.user_id=actor where od.organization_id=o.id and ((sc.role='district_manager' and sc.district_key=od.district_key) or (sc.role='regional_manager' and sc.region_id=sd.region_id)))))
$$;
revoke all on function sales_private.outreach_actor_allowed(uuid,uuid) from public,anon,authenticated;
create function public.sales_claim_outreach(p_id uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$declare m public.sales_outreach_messages;d sales_private.outreach_delivery;result jsonb='[]';begin
 if not exists(select 1 from public.sales_email_settings where singleton and enabled and domain_verified_at is not null) then return result;end if;
 perform public.sales_sync_email_senders();
 for d in select q.* from sales_private.outreach_delivery q join public.sales_outreach_messages x on x.id=q.message_id where x.state in ('queued','processing') and (p_id is null or q.message_id=p_id) and q.available_at<=now() and (q.locked_until is null or q.locked_until<now()) order by q.available_at,q.message_id for update of q skip locked limit 5 loop
 select * into m from public.sales_outreach_messages where id=d.message_id for update;
 if d.first_attempt_at<now()-interval '23 hours' or d.attempts>=8 then update public.sales_outreach_messages set state='review',last_error='Retry window ended; check provider acceptance before creating another message.' where id=m.id;continue;end if;
 if m.is_test or not sales_private.outreach_actor_allowed(m.actor_id,m.opportunity_id) or not exists(select 1 from public.sales_email_senders where user_id=m.actor_id and state='ready' and email=m.sender_email) or not exists(select 1 from public.sales_customer_details where organization_id=m.organization_id and lower(btrim(contact_email))=m.recipient_email) or not exists(select 1 from public.sales_outreach_templates t join public.sales_outreach_categories c on c.id=t.category_id where t.id=m.template_id and not t.archived and not c.archived) then update public.sales_outreach_messages set state=case when d.first_attempt_at is null then 'suppressed' else 'review' end,last_error='Account, contact, permissions or template changed; review required.' where id=m.id;continue;end if;
 if exists(select 1 from sales_private.outreach_unsubscribes where email_hash=encode(sha256(convert_to(m.recipient_email,'UTF8')),'hex')) or exists(select 1 from sales_private.email_suppressions where email_hash=encode(sha256(convert_to(m.recipient_email,'UTF8')),'hex')) then update public.sales_outreach_messages set state='suppressed',last_error='Contact is unsubscribed or suppressed.' where id=m.id;continue;end if;
 update sales_private.outreach_delivery set first_attempt_at=coalesce(first_attempt_at,now()),attempts=attempts+1,locked_until=now()+interval '2 minutes',claim_token=gen_random_uuid() where message_id=m.id returning * into d;
 update public.sales_outreach_messages set state='processing' where id=m.id;
 result=result||jsonb_build_array(to_jsonb(m)||jsonb_build_object('claim_token',d.claim_token,'payload',d.payload));
 end loop;return result;
end$$;
revoke all on function public.sales_claim_outreach(uuid) from public,anon,authenticated;
grant execute on function public.sales_claim_outreach(uuid) to service_role;
create function public.sales_outreach_payload(p_id uuid,p_token uuid,p_payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$declare m public.sales_outreach_messages;d sales_private.outreach_delivery;begin
 select * into d from sales_private.outreach_delivery where message_id=p_id for update;select * into m from public.sales_outreach_messages where id=p_id;
 if d.message_id is null or p_token is null or d.claim_token is distinct from p_token or d.locked_until<now() or m.state<>'processing' then raise exception 'Outreach claim changed';end if;
 if d.payload is null then
 if p_payload->'to' is distinct from jsonb_build_array(m.recipient_email) or p_payload->>'reply_to' is distinct from m.sender_email or p_payload->>'subject' is distinct from m.subject or length(p_payload::text)>150000 or p_payload is null then raise exception 'Outreach payload identity changed';end if;
 update sales_private.outreach_delivery set payload=p_payload where message_id=p_id;return p_payload;end if;return d.payload;
end$$;
revoke all on function public.sales_outreach_payload(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.sales_outreach_payload(uuid,uuid,jsonb) to service_role;
create function sales_private.log_outreach_acceptance(p_id uuid) returns void language plpgsql security definer set search_path='' as $$declare m public.sales_outreach_messages;inserted integer;begin
 select * into m from public.sales_outreach_messages where id=p_id for update;
 if m.id is null or m.is_test or m.mode<>'email' or m.provider_id is null then return;end if;
 insert into public.sales_contact_history(opportunity_id,actor_id,method,summary,contacted_at,outreach_message_id)
 values(m.opportunity_id,m.actor_id,'email',left('Outreach email accepted by provider: '||m.subject||E'\nTo: '||m.recipient_email||E'\nTemplate: '||m.template_name||E'\n\n'||m.body,5000),coalesce(m.sent_at,now()),m.id) on conflict(outreach_message_id) do nothing;
 get diagnostics inserted=row_count;
 if inserted>0 then update public.sales_opportunities set last_contact_at=greatest(last_contact_at,coalesce(m.sent_at,now())),updated_at=now(),version=version+1 where id=m.opportunity_id;end if;
end$$;
revoke all on function sales_private.log_outreach_acceptance(uuid) from public,anon,authenticated;
create function public.sales_outreach_email_event(p_provider text,p_type text) returns void language plpgsql security definer set search_path='' as $$declare m public.sales_outreach_messages;next_state text;begin
 select * into m from public.sales_outreach_messages where provider_id=p_provider for update;if m.id is null then return;end if;
 next_state=case p_type when 'email.sent' then 'sent' when 'email.delivered' then 'delivered' when 'email.bounced' then 'bounced' when 'email.complained' then 'complained' when 'email.failed' then 'failed' when 'email.suppressed' then 'suppressed' else null end;
 if next_state is null then return;end if;
 if next_state in ('bounced','complained','suppressed') then insert into sales_private.email_suppressions(email_hash,reason) values(encode(sha256(convert_to(m.recipient_email,'UTF8')),'hex'),next_state) on conflict do nothing;end if;
 update public.sales_outreach_messages set state=case when state='complained' then state when state='bounced' and next_state<>'complained' then state when state='suppressed' then state when state='delivered' and next_state in ('sent','failed') then state else next_state end,last_error=case when next_state in ('bounced','complained','suppressed','failed') then 'Provider reports '||next_state else last_error end where id=m.id;
 if next_state in ('sent','delivered','bounced','complained') then perform sales_private.log_outreach_acceptance(m.id);end if;
end$$;
revoke all on function public.sales_outreach_email_event(text,text) from public,anon,authenticated;
grant execute on function public.sales_outreach_email_event(text,text) to service_role;
create function public.sales_finish_outreach(p_id uuid,p_token uuid,p_provider text,p_state text) returns void language plpgsql security definer set search_path='' as $$declare d sales_private.outreach_delivery;m public.sales_outreach_messages;e record;begin
 select * into d from sales_private.outreach_delivery where message_id=p_id for update;select * into m from public.sales_outreach_messages where id=p_id for update;
 if d.claim_token is distinct from p_token or d.message_id is null then raise exception 'Outreach claim changed';end if;
 if p_state not in ('sent','queued','failed') or p_state='sent' and (p_provider is null or length(p_provider)>200) then raise exception 'Confirmed delivery identity required';end if;
 update public.sales_outreach_messages set state=case when state in ('delivered','bounced','complained','suppressed') then state else p_state end,provider_id=coalesce(provider_id,p_provider),sent_at=case when p_state='sent' then coalesce(sent_at,now()) else sent_at end,last_error=case p_state when 'queued' then 'Provider has not confirmed; automatic retry is pending.' when 'failed' then 'Provider rejected this message. Check sender configuration.' else null end where id=m.id;
 update sales_private.outreach_delivery set locked_until=null,available_at=now()+make_interval(secs=>least(3600,60*power(2,least(attempts,6))::integer)) where message_id=m.id;
 if p_state='sent' then perform sales_private.log_outreach_acceptance(m.id);end if;
 if p_provider is not null then for e in select * from sales_private.email_webhook_events where provider_id=p_provider order by occurred_at loop perform public.sales_outreach_email_event(e.provider_id,e.event_type);end loop;end if;
end$$;
revoke all on function public.sales_finish_outreach(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.sales_finish_outreach(uuid,uuid,text,text) to service_role;
create function public.sales_unsubscribe_outreach(p_token uuid) returns void language plpgsql security definer set search_path='' as $$declare m public.sales_outreach_messages;begin
 select * into m from public.sales_outreach_messages where unsubscribe_token=p_token and mode='email' and not is_test;
 if m.id is null then return;end if;
 insert into sales_private.outreach_unsubscribes(email_hash) values(encode(sha256(convert_to(m.recipient_email,'UTF8')),'hex')) on conflict do nothing;
end$$;
revoke all on function public.sales_unsubscribe_outreach(uuid) from public;
grant execute on function public.sales_unsubscribe_outreach(uuid) to anon,authenticated,service_role;
notify pgrst,'reload schema';
commit;
