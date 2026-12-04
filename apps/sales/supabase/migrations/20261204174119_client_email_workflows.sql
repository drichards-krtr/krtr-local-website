-- Document mail and authenticated contact requests; no financial effects.
begin;
set local lock_timeout='5s';
create table public.sales_email_settings(singleton boolean primary key default true check(singleton),enabled boolean not null default false,domain text not null default 'krtrlocal.tv' check(domain ~ '^[a-z0-9.-]+$'),domain_verified_at timestamptz,updated_at timestamptz not null default now());
insert into public.sales_email_settings(singleton) values(true);
create table public.sales_email_senders(user_id uuid primary key references public.sales_profiles(id),email text not null,display_name text not null,state text not null check(state in ('ready','blocked')),reason text,updated_at timestamptz not null default now());
create table public.sales_email_preferences(organization_id uuid not null references public.sales_organizations(id),user_id uuid not null references public.sales_profiles(id),quote_emails boolean not null default true,agreement_emails boolean not null default true,invoice_emails boolean not null default true,receipt_emails boolean not null default true,updated_at timestamptz not null default now(),primary key(organization_id,user_id));
create index email_preferences_user on public.sales_email_preferences(user_id);
do $$declare t text;begin foreach t in array array['sales_email_settings','sales_email_senders','sales_email_preferences'] loop
execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from public,anon,authenticated',t);execute format('grant select on public.%I to authenticated',t);execute format('grant all on public.%I to service_role',t);execute format('create trigger email_config_audit after insert or update or delete on public.%I for each row execute function sales_private.capture_audit()',t);end loop;end$$;
create policy email_settings_owner on public.sales_email_settings for select to authenticated using(sales_private.is_owner());
create policy email_senders_owner_self on public.sales_email_senders for select to authenticated using(sales_private.is_owner() or (user_id=auth.uid() and sales_private.active_user()));
create policy email_preferences_self on public.sales_email_preferences for select to authenticated using(user_id=auth.uid() and exists(select 1 from public.sales_organization_members m where m.organization_id=sales_email_preferences.organization_id and m.user_id=auth.uid() and m.can_view) and sales_private.active_user());
create table sales_private.client_email_outbox(id uuid primary key default gen_random_uuid(),event_key text not null unique,organization_id uuid not null references public.sales_organizations(id),recipient_id uuid not null references public.sales_profiles(id),requestor_id uuid references public.sales_profiles(id),kind text not null check(kind in ('quote','agreement','invoice','receipt','contact')),document_id uuid,quote_version integer,subject text not null,body text not null,action_path text not null,is_test boolean not null,state text not null default 'queued' check(state in ('queued','processing','sent','delivered','failed','bounced','complained','suppressed','review','test')),created_at timestamptz not null default now(),available_at timestamptz not null default now(),attempts integer not null default 0,first_attempt_at timestamptz,locked_until timestamptz,claim_token uuid,provider_id text unique,recipient_email text,sender_id uuid references public.sales_profiles(id),sender_email text,sender_name text,reply_email text,last_error text,sent_at timestamptz);
alter table sales_private.client_email_outbox add column payload jsonb;
create index client_email_created on sales_private.client_email_outbox(created_at);
create index client_email_pending on sales_private.client_email_outbox(available_at,created_at) where state in ('queued','processing');
create index client_email_org on sales_private.client_email_outbox(organization_id,created_at desc);
create index client_email_requestor on sales_private.client_email_outbox(requestor_id,created_at desc);
create table sales_private.email_suppressions(email_hash text primary key,reason text not null,created_at timestamptz not null default now());
create table sales_private.email_webhook_events(id text primary key,provider_id text not null,event_type text not null,occurred_at timestamptz not null,received_at timestamptz not null default now());
create index email_webhook_provider on sales_private.email_webhook_events(provider_id,occurred_at);
do $$declare t text;begin foreach t in array array['client_email_outbox','email_suppressions','email_webhook_events'] loop execute format('alter table sales_private.%I enable row level security',t);execute format('revoke all on sales_private.%I from public,anon,authenticated',t);execute format('grant all on sales_private.%I to service_role',t);end loop;end$$;
create function sales_private.sync_email_sender(target uuid) returns void language plpgsql security definer set search_path='' as $$declare address text;name text;setting public.sales_email_settings;ready boolean;begin
if not exists(select 1 from public.sales_owner where user_id=target) and not exists(select 1 from public.sales_staff_scopes where user_id=target and role in ('salesperson','district_manager','regional_manager')) and not exists(select 1 from public.sales_email_senders where user_id=target) then return;end if;
select lower(u.email),left(replace(replace(coalesce(nullif(p.display_name,''),'KRTR Local'),chr(10),' '),chr(13),' '),200) into address,name from auth.users u join public.sales_profiles p on p.id=u.id where u.id=target;
if address is null then return;end if;select * into setting from public.sales_email_settings where singleton;
ready=sales_private.eligible_seller(target) and setting.domain_verified_at is not null and split_part(address,'@',2)=setting.domain and address ~ '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+@[a-z0-9.-]+$' and exists(select 1 from auth.users where id=target and email_confirmed_at is not null);
insert into public.sales_email_senders(user_id,email,display_name,state,reason) values(target,address,name,case when ready then 'ready' else 'blocked' end,case when ready then null else 'Requires active selling access, verified staff email and a verified company sender domain.' end) on conflict(user_id) do update set email=excluded.email,display_name=excluded.display_name,state=excluded.state,reason=excluded.reason,updated_at=now() where (sales_email_senders.email,sales_email_senders.display_name,sales_email_senders.state,sales_email_senders.reason) is distinct from (excluded.email,excluded.display_name,excluded.state,excluded.reason);
end$$;
create function sales_private.email_staff_changed() returns trigger language plpgsql security definer set search_path='' as $$begin
if tg_table_name in ('sales_owner','sales_staff_scopes') then perform sales_private.sync_email_sender(case when tg_op='DELETE' then old.user_id else new.user_id end);else perform sales_private.sync_email_sender(new.id);end if;return null;end$$;
create trigger email_scope_changed after insert or update or delete on public.sales_staff_scopes for each row execute function sales_private.email_staff_changed();
create trigger email_owner_changed after insert or update or delete on public.sales_owner for each row execute function sales_private.email_staff_changed();
create trigger email_profile_changed after update on public.sales_profiles for each row execute function sales_private.email_staff_changed();
create trigger email_auth_changed after update of email,email_confirmed_at on auth.users for each row execute function sales_private.email_staff_changed();
create function public.sales_sync_email_senders() returns void language plpgsql security definer set search_path='' as $$declare u record;begin for u in select id from public.sales_profiles loop perform sales_private.sync_email_sender(u.id);end loop;end$$;
revoke all on function sales_private.sync_email_sender(uuid),sales_private.email_staff_changed(),public.sales_sync_email_senders() from public,anon,authenticated;
grant execute on function public.sales_sync_email_senders() to service_role;
create function public.sales_set_email_preferences(p_org uuid,p_quote boolean,p_agreement boolean,p_invoice boolean,p_receipt boolean) returns void language plpgsql security definer set search_path='' as $$begin
if not sales_private.active_user() or not exists(select 1 from public.sales_organization_members where organization_id=p_org and user_id=auth.uid() and can_view) then raise exception 'Organization email preference access denied';end if;
insert into public.sales_email_preferences(organization_id,user_id,quote_emails,agreement_emails,invoice_emails,receipt_emails) values(p_org,auth.uid(),p_quote,p_agreement,p_invoice,p_receipt) on conflict(organization_id,user_id) do update set quote_emails=excluded.quote_emails,agreement_emails=excluded.agreement_emails,invoice_emails=excluded.invoice_emails,receipt_emails=excluded.receipt_emails,updated_at=now();end$$;
revoke all on function public.sales_set_email_preferences(uuid,boolean,boolean,boolean,boolean) from public,anon;
grant execute on function public.sales_set_email_preferences(uuid,boolean,boolean,boolean,boolean) to authenticated;
create function sales_private.queue_document_email() returns trigger language plpgsql security definer set search_path='' as $$declare org uuid;kind text;doc uuid;version integer;subject text;path text;test boolean;begin
if tg_table_name='sales_quote_publications' then if new.event<>'sent' then return null;end if;select organization_id,is_test into org,test from public.sales_quotes where id=new.quote_id;kind='quote';doc=new.quote_id;version=new.version;subject='Your quote is ready to review';path='/quotes/'||doc||'?version='||version;
elsif tg_table_name='sales_agreements' then org=new.organization_id;test=new.is_test;kind='agreement';doc=new.id;subject='Your signed agreement';path='/agreements/'||doc;
elsif tg_table_name='sales_invoices' then select organization_id into org from public.sales_agreements where id=new.agreement_id;test=new.is_test;kind='invoice';doc=new.id;subject='Your new invoice';path='/billing/invoices/'||doc;
else select a.organization_id into org from public.sales_invoices i join public.sales_agreements a on a.id=i.agreement_id where i.id=new.invoice_id;test=new.is_test;kind='receipt';doc=new.id;subject=case when new.kind='refund' then 'Your refund receipt' else 'Your payment receipt' end;path='/billing/receipts/'||doc;end if;
insert into sales_private.client_email_outbox(event_key,organization_id,recipient_id,kind,document_id,quote_version,subject,body,action_path,is_test,state)
select kind||':'||doc||':'||coalesce(version::text,'1')||':'||m.user_id,org,m.user_id,kind,doc,version,subject,subject||' is available in your Sales Portal.',path,test,case when test then 'test' else 'queued' end from public.sales_organization_members m join public.sales_profiles p on p.id=m.user_id where m.organization_id=org and m.can_view and p.active on conflict(event_key) do nothing;return null;end$$;
create trigger document_quote_email after insert on public.sales_quote_publications for each row execute function sales_private.queue_document_email();
create trigger document_agreement_email after insert on public.sales_agreements for each row execute function sales_private.queue_document_email();
create trigger document_invoice_email after insert on public.sales_invoices for each row execute function sales_private.queue_document_email();
create trigger document_receipt_email after insert on public.sales_receipts for each row execute function sales_private.queue_document_email();
revoke all on function sales_private.queue_document_email() from public,anon,authenticated;
create function public.sales_contact_salesperson(p_org uuid,p_id uuid,p_subject text,p_body text) returns uuid language plpgsql security definer set search_path='' as $$declare org public.sales_organizations;r sales_private.client_email_outbox;address text;begin
perform pg_advisory_xact_lock(hashtextextended('sales-contact:'||auth.uid()::text,0));
select * into org from public.sales_organizations where id=p_org;
if org.id is null or not sales_private.active_user() or not exists(select 1 from public.sales_organization_members where organization_id=p_org and user_id=auth.uid() and can_view) or not sales_private.eligible_seller(org.salesperson_id) then raise exception 'Authorized client and assigned active salesperson required';end if;
if p_id is null or char_length(btrim(coalesce(p_subject,''))) not between 1 and 200 or p_subject ~ E'[\n\r]' or char_length(btrim(coalesce(p_body,''))) not between 1 and 10000 then raise exception 'A subject and message are required';end if;
select email into address from auth.users where id=auth.uid() and email_confirmed_at is not null;if address is null then raise exception 'A verified account email is required';end if;
select * into r from sales_private.client_email_outbox where id=p_id;
if found then if r.organization_id=p_org and r.requestor_id=auth.uid() and r.subject=btrim(p_subject) and r.body=btrim(p_body) then return r.id;end if;raise exception 'Message request identity changed';end if;
if (select count(*) from sales_private.client_email_outbox where requestor_id=auth.uid() and created_at>now()-interval '1 hour')>=10 then raise exception 'Please wait before sending more messages';end if;
insert into sales_private.client_email_outbox(id,event_key,organization_id,recipient_id,requestor_id,kind,subject,body,action_path,is_test,state) values(p_id,'contact:'||p_id,p_org,org.salesperson_id,auth.uid(),'contact',btrim(p_subject),btrim(p_body),'/customers/'||p_org,org.is_test,case when org.is_test then 'test' else 'queued' end);return p_id;end$$;
revoke all on function public.sales_contact_salesperson(uuid,uuid,text,text) from public,anon;
grant execute on function public.sales_contact_salesperson(uuid,uuid,text,text) to authenticated;
create function sales_private.client_email_relevant(o sales_private.client_email_outbox) returns boolean language plpgsql stable security definer set search_path='' as $$declare prefs public.sales_email_preferences;begin
if o.is_test or not exists(select 1 from public.sales_profiles p join auth.users u on u.id=p.id where p.id=o.recipient_id and p.active and u.email_confirmed_at is not null) then return false;end if;
if o.kind='contact' then return exists(select 1 from public.sales_organizations org join public.sales_organization_members m on m.organization_id=org.id join auth.users u on u.id=m.user_id join public.sales_profiles requester on requester.id=m.user_id and requester.active where org.id=o.organization_id and org.salesperson_id=o.recipient_id and m.user_id=o.requestor_id and m.can_view and u.email_confirmed_at is not null and sales_private.eligible_seller(org.salesperson_id));end if;
if not exists(select 1 from public.sales_organization_members where organization_id=o.organization_id and user_id=o.recipient_id and can_view) then return false;end if;
if o.kind='quote' and not exists(select 1 from public.sales_quotes where id=o.document_id and current_version=o.quote_version and status='sent') then return false;end if;
select * into prefs from public.sales_email_preferences where organization_id=o.organization_id and user_id=o.recipient_id;
return case o.kind when 'quote' then coalesce(prefs.quote_emails,true) when 'agreement' then coalesce(prefs.agreement_emails,true) when 'invoice' then coalesce(prefs.invoice_emails,true) when 'receipt' then coalesce(prefs.receipt_emails,true) else false end;
end$$;
revoke all on function sales_private.client_email_relevant(sales_private.client_email_outbox) from public,anon,authenticated;
create function public.sales_claim_client_emails() returns jsonb language plpgsql security definer set search_path='' as $$declare o sales_private.client_email_outbox;s public.sales_email_senders;recipient text;reply text;result jsonb='[]';begin
if not exists(select 1 from public.sales_email_settings where singleton and enabled and domain_verified_at is not null) then return result;end if;
perform public.sales_sync_email_senders();
for o in select * from sales_private.client_email_outbox where state in ('queued','processing') and available_at<=now() and (locked_until is null or locked_until<now()) order by created_at,id for update skip locked limit 5 loop
if not sales_private.client_email_relevant(o) then update sales_private.client_email_outbox set state='suppressed',last_error='Preference, membership, account or document state no longer permits delivery.' where id=o.id;continue;end if;
if o.first_attempt_at<now()-interval '23 hours' or o.attempts>=8 then update sales_private.client_email_outbox set state='review',last_error='Delivery requires owner review; automatic retry stopped to avoid duplicate mail.' where id=o.id;continue;end if;
select lower(email) into recipient from auth.users where id=o.recipient_id;
if exists(select 1 from sales_private.email_suppressions where email_hash=encode(sha256(convert_to(recipient,'UTF8')),'hex')) then update sales_private.client_email_outbox set state='suppressed',last_error='Recipient is suppressed after a delivery event.' where id=o.id;continue;end if;
select es.* into s from public.sales_email_senders es join public.sales_organizations org on org.salesperson_id=es.user_id where org.id=o.organization_id and es.state='ready';
if not found then update sales_private.client_email_outbox set last_error='Assigned salesperson sender setup needs attention.',available_at=now()+interval '15 minutes' where id=o.id;continue;end if;
reply=case when o.kind='contact' then (select lower(email) from auth.users where id=o.requestor_id) else s.email end;
if o.first_attempt_at is not null and (o.recipient_email is distinct from recipient or o.sender_id is distinct from s.user_id or o.sender_email is distinct from s.email or o.reply_email is distinct from reply) then update sales_private.client_email_outbox set state='review',last_error='Email identity changed after an attempt; owner review required.' where id=o.id;continue;end if;
update sales_private.client_email_outbox set state='processing',claim_token=gen_random_uuid(),locked_until=now()+interval '2 minutes',attempts=attempts+1,first_attempt_at=coalesce(first_attempt_at,now()),recipient_email=recipient,sender_id=s.user_id,sender_email=s.email,sender_name=coalesce(sender_name,s.display_name),reply_email=reply where id=o.id returning * into o;
result=result||jsonb_build_array(to_jsonb(o)-array['recipient_id','requestor_id']);end loop;return result;end$$;
revoke all on function public.sales_claim_client_emails() from public,anon,authenticated;
grant execute on function public.sales_claim_client_emails() to service_role;
create function public.sales_finish_client_email(p_id uuid,p_token uuid,p_provider text,p_state text,p_error text default null) returns void language plpgsql security definer set search_path='' as $$declare o sales_private.client_email_outbox;e record;begin
select * into o from sales_private.client_email_outbox where id=p_id for update;if o.id is null or o.claim_token is distinct from p_token then raise exception 'Email claim changed';end if;
if p_state not in ('sent','queued','failed','review') then raise exception 'Invalid email delivery state';end if;
if p_state='sent' and (p_provider is null or length(p_provider)>200) then raise exception 'Confirmed provider identity required';end if;
update sales_private.client_email_outbox set state=case when state in ('delivered','bounced','complained','suppressed') then state else p_state end,provider_id=coalesce(provider_id,p_provider),sent_at=case when p_state='sent' then coalesce(sent_at,now()) else sent_at end,last_error=left(p_error,500),locked_until=null,available_at=now()+make_interval(secs=>least(3600,60*power(2,least(attempts,6))::integer)) where id=o.id;
if p_provider is not null then for e in select * from sales_private.email_webhook_events where provider_id=p_provider order by occurred_at loop perform public.sales_client_email_event(e.id,e.provider_id,e.event_type,e.occurred_at);end loop;end if;
end$$;
revoke all on function public.sales_finish_client_email(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.sales_finish_client_email(uuid,uuid,text,text,text) to service_role;
create function public.sales_client_email_event(p_id text,p_provider text,p_type text,p_occurred timestamptz) returns void language plpgsql security definer set search_path='' as $$declare o sales_private.client_email_outbox;new_state text;begin
if length(p_id) not between 1 and 200 or length(p_provider) not between 1 and 200 or p_type not in ('email.sent','email.delivered','email.delivery_delayed','email.bounced','email.complained','email.failed','email.suppressed') or p_occurred is null or p_occurred>now()+interval '5 minutes' then raise exception 'Invalid email event metadata';end if;
insert into sales_private.email_webhook_events(id,provider_id,event_type,occurred_at) values(p_id,p_provider,p_type,p_occurred) on conflict do nothing;
if exists(select 1 from sales_private.email_webhook_events where id=p_id and (provider_id<>p_provider or event_type<>p_type or occurred_at<>p_occurred)) then raise exception 'Webhook identity changed';end if;
select * into o from sales_private.client_email_outbox where provider_id=p_provider for update;if o.id is null then return;end if;
new_state=case p_type when 'email.delivered' then 'delivered' when 'email.bounced' then 'bounced' when 'email.complained' then 'complained' when 'email.failed' then 'failed' when 'email.suppressed' then 'suppressed' else null end;
if new_state is null or (o.state='delivered' and new_state='failed') then return;end if;
if new_state in ('bounced','complained','suppressed') then insert into sales_private.email_suppressions(email_hash,reason) values(encode(sha256(convert_to(o.recipient_email,'UTF8')),'hex'),new_state) on conflict do nothing;end if;
update sales_private.client_email_outbox set state=case when state='complained' then state when state='bounced' and new_state<>'complained' then state when state='suppressed' and new_state in ('sent','delivered','failed') then state else new_state end,last_error=case when new_state in ('bounced','complained','suppressed','failed') then 'Provider reports '||new_state else last_error end where id=o.id;
end$$;
revoke all on function public.sales_client_email_event(text,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.sales_client_email_event(text,text,text,timestamptz) to service_role;
create function public.sales_email_delivery_status(p_org uuid default null) returns jsonb language plpgsql stable security definer set search_path='' as $$begin
if p_org is null and not sales_private.is_owner() or p_org is not null and not sales_private.can_edit_customer(p_org) then raise exception 'Email delivery status access denied';end if;
return coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'organization_id',o.organization_id,'kind',o.kind,'subject',o.subject,'state',o.state,'created_at',o.created_at,'last_error',o.last_error,'is_test',o.is_test) order by o.created_at desc) from (select * from sales_private.client_email_outbox where p_org is null or organization_id=p_org order by created_at desc limit 100) o),'[]'::jsonb);end$$;
revoke all on function public.sales_email_delivery_status(uuid) from public,anon;
grant execute on function public.sales_email_delivery_status(uuid) to authenticated;
create function public.sales_retry_client_email(p_id uuid) returns void language plpgsql security definer set search_path='' as $$begin
if not sales_private.is_owner() then raise exception 'Owner only';end if;
update sales_private.client_email_outbox set state='queued',last_error=null,available_at=now() where id=p_id and state='failed' and (first_attempt_at is null or first_attempt_at>now()-interval '23 hours');if not found then raise exception 'Message is not safe for automatic retry; inspect provider delivery before taking action';end if;end$$;
revoke all on function public.sales_retry_client_email(uuid) from public,anon;
grant execute on function public.sales_retry_client_email(uuid) to authenticated;

-- Add assigned client sender context to the existing approval/reminder channel.
alter function public.sales_claim_asset_notices() rename to sales_claim_asset_notices_before_client_sender;
revoke all on function public.sales_claim_asset_notices_before_client_sender() from public,anon,authenticated;
create function public.sales_claim_asset_notices() returns jsonb language plpgsql security definer set search_path='' as $$declare batch jsonb;n jsonb;org uuid;sender public.sales_email_senders;required boolean;result jsonb='[]';begin
perform public.sales_sync_email_senders();batch=public.sales_claim_asset_notices_before_client_sender();
for n in select value from jsonb_array_elements(batch) loop
select notice.organization_id into org from sales_private.asset_notice_outbox o join public.sales_notifications notice on notice.event_key=o.event_key and notice.recipient_id=o.recipient_id where o.id=(n->>'id')::uuid order by notice.created_at limit 1;
required=org is not null and exists(select 1 from sales_private.asset_notice_outbox o join public.sales_organization_members m on m.user_id=o.recipient_id and m.organization_id=org and m.can_view where o.id=(n->>'id')::uuid);
select s.* into sender from public.sales_email_senders s join public.sales_organizations company on company.salesperson_id=s.user_id where company.id=org and s.state='ready';
result=result||jsonb_build_array(n||jsonb_build_object('client_sender_required',required,'client_sender_email',sender.email,'client_sender_name',sender.display_name));end loop;return result;end$$;
revoke all on function public.sales_claim_asset_notices() from public,anon,authenticated;
grant execute on function public.sales_claim_asset_notices() to service_role;

create function public.sales_client_email_payload(p_id uuid,p_token uuid,p_payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$declare o sales_private.client_email_outbox;begin
select * into o from sales_private.client_email_outbox where id=p_id for update;if o.id is null or o.claim_token is distinct from p_token or o.state<>'processing' then raise exception 'Email claim changed';end if;
if o.payload is not null then return o.payload;end if;
if p_payload->>'subject' is distinct from o.subject or p_payload->'to' is distinct from jsonb_build_array(o.recipient_email) or p_payload->>'reply_to' is distinct from o.reply_email or octet_length(p_payload::text)>100000 then raise exception 'Email payload does not match its authorized envelope';end if;
update sales_private.client_email_outbox set payload=p_payload where id=o.id;return p_payload;end$$;
revoke all on function public.sales_client_email_payload(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.sales_client_email_payload(uuid,uuid,jsonb) to service_role;
create function public.sales_my_contact_messages(p_org uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$begin
if not sales_private.active_user() or not exists(select 1 from public.sales_organization_members where organization_id=p_org and user_id=auth.uid() and can_view) then raise exception 'Contact history access denied';end if;
return coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'subject',o.subject,'state',o.state,'created_at',o.created_at) order by o.created_at desc) from (select * from sales_private.client_email_outbox where organization_id=p_org and requestor_id=auth.uid() and kind='contact' order by created_at desc limit 20) o),'[]'::jsonb);end$$;
revoke all on function public.sales_my_contact_messages(uuid) from public,anon;
grant execute on function public.sales_my_contact_messages(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
