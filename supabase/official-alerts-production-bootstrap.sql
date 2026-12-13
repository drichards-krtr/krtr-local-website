-- Append within the authority migration's existing transaction, before COMMIT.
-- Exact UUIDs are verified existing Auth identities, not newly generated IDs.
do $$
declare owner_id uuid:='7336b2f6-bbfc-49a7-9f46-d5f23441a15e'; ai_id uuid:='5e544285-7025-4ca5-977a-2d8fc3cefb91'; term uuid; issuer uuid;
begin
 perform 1 from public.nrcs_staff_profiles where id in(owner_id,ai_id) for update;
 if (select count(*) from public.nrcs_staff_profiles where active)<>2
 or not exists(select 1 from public.nrcs_staff_profiles p join auth.users u on u.id=p.id where p.id=owner_id and p.active and p.role::text='admin' and p.email='drichards@krtrlocal.tv' and u.email=p.email)
 or not exists(select 1 from public.nrcs_staff_profiles p join auth.users u on u.id=p.id where p.id=ai_id and p.active and p.role::text='producer' and p.email='ai-agents@krtrlocal.tv' and u.email=p.email)
 or not exists(select 1 from auth.mfa_factors where user_id=owner_id and status='verified') then raise exception 'Approved production identity baseline or owner MFA changed';end if;
 if exists(select 1 from public.nrcs_actor_identities where user_id in(owner_id,ai_id)) then raise exception 'Bootstrap expected unclassified accounts';end if;
 insert into public.nrcs_actor_identities(user_id,kind,enabled,grants,changed_by) values(owner_id,'human',true,array['publish_krtr'],owner_id),(ai_id,'ai',true,'{}',owner_id);
 insert into public.official_alert_audit(actor_id,action,detail)
 select owner_id,'production_identity_bootstrap',jsonb_build_object('targetUserId',i.user_id,'before',null,'after',to_jsonb(i),'storedRoleUnchanged',true,'approval','Publisher explicitly approved staff classifications, publishing grant and integrated production release in this chat on 2026-12-05','deploymentActor','Codex acting on publisher release authorization') from public.nrcs_actor_identities i where user_id in(owner_id,ai_id);
 -- Establish only KRTR's own issuer. External organization approval is separate.
 insert into public.taxonomy_terms(dimension,slug,name) values('organization','krtr-local','KRTR Local') on conflict(dimension,slug) do update set name=excluded.name returning id into term;
 if not exists(select 1 from public.nrcs_districts where district_key='dlpc' and enabled) then raise exception 'Expected active DLPC district missing';end if;
 insert into public.official_alert_organizations(term_id,district_key,status,allowed_types,critical_enabled,is_krtr) select term,'dlpc','active',array_agg(id order by id),true,true from public.official_alert_types where active returning id into issuer;
 insert into public.official_alert_audit(actor_id,action,organization_id,detail) values(owner_id,'production_krtr_issuer_bootstrap',issuer,jsonb_build_object('termId',term,'district','dlpc','externalOrganizationsActivated',false,'reason','Enable approved KRTR-originated publishing grant; website-only release'));
 if (select enabled from public.official_alert_settings where singleton) then raise exception 'Website activation must follow the application release';end if;
end $$;
