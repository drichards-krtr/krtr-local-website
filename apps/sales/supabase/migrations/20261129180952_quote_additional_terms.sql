-- Narrative negotiated terms; no parsing into prices, receipts or fulfillment.
begin;
set local lock_timeout='5s';
create table public.sales_additional_terms_reviews(
 quote_id uuid not null,version integer not null,terms_text text not null check(char_length(terms_text) between 1 and 10000),
 scope_districts text[] not null check(cardinality(scope_districts)>0),requested_by uuid not null references public.sales_profiles(id),
 decision text not null default 'pending' check(decision in ('pending','approved','denied','superseded')),
 decided_by uuid references public.sales_profiles(id),decision_reason text,decided_at timestamptz,
 is_test boolean not null default false,created_at timestamptz not null default now(),
 primary key(quote_id,version),foreign key(quote_id,version) references public.sales_quote_versions(quote_id,version),
 check(decision not in ('approved','denied') or (decided_by is not null and decided_at is not null and char_length(btrim(decision_reason)) between 1 and 2000)));
create index sales_additional_terms_pending on public.sales_additional_terms_reviews(created_at,quote_id) where decision='pending';
create index sales_additional_terms_requester on public.sales_additional_terms_reviews(requested_by);
create index sales_additional_terms_decider on public.sales_additional_terms_reviews(decided_by);
alter table public.sales_additional_terms_reviews enable row level security;
revoke all on public.sales_additional_terms_reviews from public,anon,authenticated;
grant select on public.sales_additional_terms_reviews to authenticated,service_role;
create policy additional_terms_staff_read on public.sales_additional_terms_reviews for select to authenticated
using(sales_private.is_sales_staff() and (sales_private.can_work_quote(quote_id) or sales_private.can_manage_scope(scope_districts)));
create trigger a_inherit_test_status before insert or update on public.sales_additional_terms_reviews for each row execute function sales_private.inherit_test_status('quote_id','sales_quotes');

create function sales_private.attach_additional_terms() returns trigger language plpgsql set search_path='' as $$
declare setting text=current_setting('krtr.quote_additional_terms',true);words text;begin
 if coalesce(setting,'')<>'' then words=(setting::jsonb)->>'text';
 else select content->>'additional_terms' into words from public.sales_quote_versions where quote_id=new.quote_id and version=new.version-1;end if;
 words=btrim(coalesce(words,''),E' \n\r\t');
 if char_length(words)>10000 then raise exception 'Additional Terms must be at most 10000 characters';end if;
 new.content=new.content||jsonb_build_object('additional_terms',words);return new;
end$$;
revoke all on function sales_private.attach_additional_terms() from public,anon,authenticated;
create trigger c_attach_additional_terms before insert on public.sales_quote_versions for each row execute function sales_private.attach_additional_terms();

create function sales_private.request_additional_terms_review() returns trigger language plpgsql security definer set search_path='' as $$
declare words text=new.content->>'additional_terms';begin
 update public.sales_additional_terms_reviews set decision='superseded' where quote_id=new.quote_id and version<new.version and decision='pending';
 if coalesce(words,'')<>'' then
 insert into public.sales_additional_terms_reviews(quote_id,version,terms_text,scope_districts,requested_by)
 values(new.quote_id,new.version,words,array(select distinct l->>'district_key' from jsonb_array_elements(new.content->'lines') l order by 1),new.created_by);
 end if;return new;
end$$;
revoke all on function sales_private.request_additional_terms_review() from public,anon,authenticated;
create trigger request_additional_terms_review after insert on public.sales_quote_versions for each row execute function sales_private.request_additional_terms_review();

-- Keep the original public RPC compatible. Every quote-version creation path,
-- including price-override application, attaches terms and requests fresh review.
create function public.sales_save_quote_with_terms(p_org uuid,p_lines jsonb,p_additional_terms text,p_quote uuid default null,p_expected_version integer default null,p_overrides uuid[] default '{}',p_opportunity uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare saved uuid;previous text=current_setting('krtr.quote_additional_terms',true);begin
 if char_length(coalesce(p_additional_terms,''))>10000 then raise exception 'Additional Terms must be at most 10000 characters';end if;
 perform set_config('krtr.quote_additional_terms',jsonb_build_object('text',coalesce(p_additional_terms,''))::text,true);
 saved=public.sales_save_quote(p_org,p_lines,p_quote,p_expected_version,p_overrides,p_opportunity);
 perform set_config('krtr.quote_additional_terms',coalesce(previous,''),true);return saved;
end$$;
revoke all on function public.sales_save_quote_with_terms(uuid,jsonb,text,uuid,integer,uuid[],uuid) from public,anon;
grant execute on function public.sales_save_quote_with_terms(uuid,jsonb,text,uuid,integer,uuid[],uuid) to authenticated;

create function public.sales_review_additional_terms(p_quote uuid,p_version integer,p_approve boolean,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
declare q public.sales_quotes;r public.sales_additional_terms_reviews;begin
 select * into q from public.sales_quotes where id=p_quote for update;
 select * into r from public.sales_additional_terms_reviews where quote_id=p_quote and version=p_version for update;
 if not found or not sales_private.can_manage_scope(r.scope_districts) or (r.requested_by=auth.uid() and not sales_private.is_owner()) then raise exception 'Scoped manager approval required; requester cannot self-approve unless owner';end if;
 if q.current_version<>p_version or q.status='accepted' then raise exception 'Quote changed; review the current version';end if;
 if p_approve is null or char_length(btrim(coalesce(p_reason,''))) not between 1 and 2000 then raise exception 'Approval decision and reason required';end if;
 if r.decision<>'pending' then
 if r.decision=(case when p_approve then 'approved' else 'denied' end) and r.decided_by=auth.uid() and r.decision_reason=btrim(p_reason) then return;end if;
 raise exception 'This decision is already recorded; revise the quote for a new review';end if;
 update public.sales_additional_terms_reviews set decision=case when p_approve then 'approved' else 'denied' end,decided_by=auth.uid(),decided_at=now(),decision_reason=btrim(p_reason)
 where quote_id=p_quote and version=p_version;
end$$;
revoke all on function public.sales_review_additional_terms(uuid,integer,boolean,text) from public,anon;
grant execute on function public.sales_review_additional_terms(uuid,integer,boolean,text) to authenticated;

create function sales_private.require_additional_terms_approval(target uuid,v integer) returns void
language plpgsql stable security definer set search_path='' as $$
declare words text;begin
 select content->>'additional_terms' into words from public.sales_quote_versions where quote_id=target and version=v;
 if coalesce(words,'')<>'' and not exists(select 1 from public.sales_additional_terms_reviews r where r.quote_id=target and r.version=v and r.terms_text=words and r.decision='approved') then raise exception 'Additional Terms require manager approval for this exact quote version before sharing or signing';end if;
end$$;
revoke all on function sales_private.require_additional_terms_approval(uuid,integer) from public,anon,authenticated;

create function sales_private.protect_additional_terms_review() returns trigger language plpgsql set search_path='' as $$begin
 if tg_op='DELETE' then raise exception 'Additional Terms review history cannot be deleted';end if;
 if (to_jsonb(new)-array['decision','decided_by','decision_reason','decided_at']) is distinct from (to_jsonb(old)-array['decision','decided_by','decision_reason','decided_at']) or old.decision<>'pending' then raise exception 'Additional Terms review facts are immutable';end if;return new;
end$$;
revoke all on function sales_private.protect_additional_terms_review() from public,anon,authenticated;
create trigger additional_terms_history_guard before update or delete on public.sales_additional_terms_reviews for each row execute function sales_private.protect_additional_terms_review();
create trigger additional_terms_audit after insert or update on public.sales_additional_terms_reviews for each row execute function sales_private.capture_audit();

create or replace function public.sales_publish_quote(p_quote uuid,p_version integer) returns void language plpgsql security definer set search_path='' as $$
 declare q public.sales_quotes; content jsonb; check_line jsonb; deadline jsonb;
 begin
 select * into q from public.sales_quotes where id=p_quote for update;
 if not found or not sales_private.can_work_quote(q.id) then raise exception 'Quote publication denied';end if;
 if q.current_version<>p_version or q.status='accepted' then raise exception 'Quote changed or already accepted';end if;
 select v.content into content from public.sales_quote_versions v where v.quote_id=q.id and v.version=p_version;
 perform sales_private.require_additional_terms_approval(q.id,p_version);
 if jsonb_array_length(content->'warnings')>0 or content->'total_cents'='null'::jsonb then raise exception 'Resolve quote warnings before sharing final terms';end if;
 for check_line in select value from jsonb_array_elements(content->'lines') loop
 if check_line->>'product_code'<>'CH1' and (check_line->>'start_date')::date<(now() at time zone 'America/Chicago')::date then raise exception 'Launch date elapsed; revise quote';end if;
 for deadline in select value from jsonb_array_elements(check_line->'deadlines') loop
 if (deadline->>'payment_due_at')::timestamptz<=now() or (deadline->>'approval_due_at')::timestamptz<=now() then raise exception 'Quote deadlines elapsed; obtain approved new terms before sharing';end if;
 if (deadline->>'production_inputs_due_on')::date<(now() at time zone 'America/Chicago')::date and not exists(select 1 from public.sales_quote_overrides r where r.id::text in(select jsonb_array_elements_text(content->'override_ids')) and r.decision='approved' and coalesce((r.terms->>'allow_short_lead')::boolean,false) and (r.line_id is null or r.line_id::text=check_line->>'line_id')) then raise exception 'Production input deadline elapsed; scoped exception required';end if;
 end loop;end loop;
 if exists(select 1 from public.sales_quote_overrides where quote_id=q.id and version=p_version and decision='pending') then raise exception 'Pending overrides cannot become committed terms';end if;
 if not (sales_private.quote_availability(q.id,p_version)->>'available')::boolean then raise exception 'Inventory or industry clearance is unavailable; choose dates or seek review';end if;
 if q.status='sent' then return;end if;
 insert into public.sales_quote_publications(quote_id,version,event,actor_id) values(q.id,p_version,'sent',auth.uid());
 update public.sales_quotes set status='sent',updated_at=now() where id=q.id;
 insert into public.sales_notifications(recipient_id,event_key,organization_id,message,action_path)
 select m.user_id,'quote:'||q.id::text||':'||p_version,q.organization_id,'A proposal is ready to review. Unsigned proposals do not reserve inventory.','/quotes/'||q.id::text from public.sales_organization_members m where m.organization_id=q.organization_id and m.can_view on conflict do nothing;
 end;
$$;

create or replace function public.sales_sign_quote(p_quote uuid,p_version integer,p_key uuid,p_name text,p_consent boolean,p_method text default 'digital',p_signed_on date default null,p_paper_ref text default null) returns uuid language plpgsql security definer set search_path='' as $$
 declare q public.sales_quotes; content jsonb; org public.sales_organizations; existing uuid; deadline timestamptz; signer_email text; policy uuid;
 begin
 perform pg_advisory_xact_lock(730031);
 select * into q from public.sales_quotes where id=p_quote for update;
 if not found or not sales_private.active_user() then raise exception 'Signing unavailable';end if;
 if p_method='digital' then
 if p_signed_on is not null or p_paper_ref is not null then raise exception 'Digital signature uses the verified current timestamp';end if;
 if p_consent is distinct from true or not exists(select 1 from public.sales_organization_members m where m.organization_id=q.organization_id and m.user_id=auth.uid() and m.can_view and m.can_sign_agreements) then raise exception 'Customer signing permission and explicit acceptance required';end if;
 elsif p_method='paper' then
 if not sales_private.can_work_quote(p_quote) or p_consent is distinct from true then raise exception 'Authorized staff must attest to the uploaded signature';end if;
 if p_signed_on is null or p_signed_on>(now() at time zone 'America/Chicago')::date or p_signed_on<(q.created_at at time zone 'America/Chicago')::date then raise exception 'Actual signature date required';end if;
 if p_paper_ref is null or p_paper_ref not like q.organization_id::text||'/'||auth.uid()::text||'/%.pdf' then raise exception 'Private uploaded paper signature required';end if;
 if to_regclass('storage.objects') is null then raise exception 'Private agreement storage not configured';end if;
 if not exists(select 1 from storage.objects where bucket_id='sales-agreements' and name=p_paper_ref) then raise exception 'Upload the signed PDF first';end if;
 else raise exception 'Unknown signing method';end if;
 if p_name is null or char_length(btrim(p_name)) not between 1 and 200 or p_key is null then raise exception 'Signer name and request identity required';end if;
 select agreement_id into existing from public.sales_inventory_agreements where quote_id=p_quote and version=p_version;
 if existing is not null then
 if not exists(select 1 from public.sales_agreements where id=existing) then raise exception 'Legacy evidence needs owner reconciliation';end if;
 return existing;end if;
 if exists(select 1 from public.sales_inventory_agreements where agreement_id=p_key) then raise exception 'Request identity belongs to another agreement';end if;
 if q.current_version<>p_version or q.status<>'sent' then raise exception 'Quote changed or withdrawn; review the current shared version';end if;
 select v.content,v.policy_id into content,policy from public.sales_quote_versions v where v.quote_id=p_quote and v.version=p_version;
 perform sales_private.require_additional_terms_approval(q.id,p_version);
 if (content->>'total_cents')::bigint<=0 then raise exception 'A positive invoice total is required';end if;
 if exists(select 1 from jsonb_array_elements(content->'lines') l cross join lateral jsonb_array_elements(l->'deadlines') d where (d->>'approval_due_at')::timestamptz<=now() or (d->>'payment_due_at')::timestamptz<=now() or (d->>'production_inputs_due_on')::date<(now() at time zone 'America/Chicago')::date)
 then raise exception 'A requirement deadline has passed; obtain new approved terms';end if;
 -- Last-minute bookings remain blocked until Chunk 5 can verify actual approved materials/capacity.
 if exists(select 1 from jsonb_array_elements(content->'overrides') o where coalesce((o->'terms'->>'allow_short_lead')::boolean,false)) then raise exception 'Last-minute signing requires verified asset and production readiness (Chunk 5)';end if;
 select * into org from public.sales_organizations where id=q.organization_id for update;
 if not sales_private.eligible_seller(org.salesperson_id) then raise exception 'Assign an active selling staff member first';end if;
 select coalesce(email,'') into signer_email from auth.users where id=auth.uid();
 insert into public.sales_inventory_agreements(agreement_id,quote_id,version,signed_by,signed_at,signing_method,paper_signer_name,paper_signature_ref,signature_precision)
 values(p_key,p_quote,p_version,auth.uid(),case when p_method='paper' then p_signed_on::timestamp at time zone 'America/Chicago' else now() end,p_method,case when p_method='paper' then btrim(p_name) end,p_paper_ref,case when p_method='paper' then 'date' else 'timestamp' end);
 insert into public.sales_agreements(id,organization_id,seller_id,seller_kind,district_keys,signed_name,signed_email,signature_on,consent_text,snapshot)
 values(p_key,q.organization_id,org.salesperson_id,case when exists(select 1 from public.sales_owner where user_id=org.salesperson_id) then 'owner' else 'employee' end,
 array(select distinct l->>'district_key' from jsonb_array_elements(content->'lines') l),btrim(p_name),case when p_method='digital' then signer_email else '' end,coalesce(p_signed_on,(now() at time zone 'America/Chicago')::date),
 'I am authorized to accept this exact agreement version, its placements, dates, prices, deadlines and policies on behalf of this organization.',content||jsonb_build_object('organization_name',org.company_name,'quote_id',q.id,'version',p_version,'policy_id',policy,'paper_signature_ref',p_paper_ref));
 if content->'lines'->0->>'product_code'='CH1' then
 perform sales_private.chamber_start_contract(p_key);return p_key;end if;
 perform sales_private.reserve_signed_quote(p_key);
 select min((d->>'payment_due_at')::timestamptz) into deadline from jsonb_array_elements(content->'lines') l cross join lateral jsonb_array_elements(l->'deadlines') d;
 insert into public.sales_invoices(agreement_id,advertising_cents,asset_cents,tax_cents,total_cents,due_at) values(p_key,(content->>'advertising_cents')::bigint,(content->>'asset_cents')::bigint,(content->>'tax_cents')::bigint,(content->>'total_cents')::bigint,deadline);
 insert into public.sales_allocations(agreement_id,beneficiary_id,beneficiary_kind,kind,basis_cents,rate_bps,amount_cents)
 select p_key,a.seller_id,a.seller_kind,'sale',(content->>'advertising_cents')::bigint,3000,round((content->>'advertising_cents')::numeric*0.30)::bigint from public.sales_agreements a where a.id=p_key;
 update public.sales_opportunities set stage='signed_awaiting_payment',version=version+1,updated_at=now(),next_action='Collect full upfront payment',next_action_on=(deadline at time zone 'America/Chicago')::date where id=q.opportunity_id;
 perform sales_private.finance_notice(p_key,'signed:'||p_key,'Agreement signed. Invoice issued; full upfront payment is required before its deadline.');
 return p_key;
 end;
$$;
notify pgrst,'reload schema';
commit;
