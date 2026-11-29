-- Run only against the dedicated Sales project. All fixtures and events roll back.
-- No real Cloudinary object, provider payment, email or customer approval is created.
begin;
do $$
declare owner_id uuid; customer_id uuid=gen_random_uuid(); outsider_id uuid=gen_random_uuid();
 org uuid; asset uuid=gen_random_uuid(); logo uuid=gen_random_uuid(); media uuid=gen_random_uuid();
 q uuid; g uuid; line uuid; inv public.sales_invoices; state jsonb; denied boolean=false;
begin
 select user_id into strict owner_id from public.sales_owner;
 insert into auth.users(id,email,email_confirmed_at) values(customer_id,customer_id||'@example.invalid',now()),(outsider_id,outsider_id||'@example.invalid',now());
 update public.sales_profiles set active=true where id in(customer_id,outsider_id);
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 perform public.sales_configure_test_tax('dlpc','ROLLBACK fixture no tax',0,false,false);
 org=public.sales_create_test_customer('ROLLBACK asset verification','dlpc');
 insert into public.sales_organization_members(organization_id,user_id,can_view,can_approve_assets,can_sign_agreements) values(org,customer_id,true,true,true);
 q=public.sales_save_quote(org,'[{"product_code":"P01","district_key":"dlpc","start_date":"2030-08-05","end_date":"2030-08-11","assets":[]}]');
 perform public.sales_publish_quote(q,1);
 perform set_config('request.jwt.claim.sub',customer_id::text,true);
 g=public.sales_sign_quote(q,1,gen_random_uuid(),'ROLLBACK fixture',true);
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 perform public.sales_create_asset(asset,org,'dlpc','ROLLBACK banner','banner','supplied');
 perform public.sales_begin_asset_upload(asset,'logo',logo);
 perform public.sales_register_asset_media(logo,owner_id,'ROLLBACK-logo','1','png',500,500,true,repeat('a',64));
 perform public.sales_begin_asset_upload(asset,'artwork',media);
 perform public.sales_register_asset_media(media,owner_id,'ROLLBACK-banner','1','png',1800,200,false,repeat('b',64));
 perform public.sales_save_asset_intake(asset,0,jsonb_build_object('goal','Fixture','approver','Fixture customer','logo_media_id',logo::text));
 perform public.sales_publish_asset_version(asset,0,media,'{"destination_url":"https://example.invalid/fixture"}','initial');
 begin
  perform public.sales_review_asset(asset,1,gen_random_uuid(),'approved','',g);
 exception when others then denied=sqlerrm like '%advertiser%';end;
 if not denied then raise exception 'Staff approval unexpectedly allowed';end if;
 perform set_config('request.jwt.claim.sub',customer_id::text,true);
 perform public.sales_review_asset(asset,1,gen_random_uuid(),'approved','',g);
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 select (snapshot->'lines'->0->>'line_id')::uuid into line from public.sales_agreements where id=g;
 perform public.sales_bind_creative(g,line,'web_banner',null,asset,1);
 select * into strict inv from public.sales_invoices where agreement_id=g and invoice_kind='agreement';
 perform public.sales_record_provider_event_mode(inv.id,'rollback_fixture','fixture-payment',inv.id::text,'captured',inv.total_cents,'USD',now(),true);
 state=public.sales_campaign_readiness(g);
 if jsonb_array_length(state)<>7 or exists(select 1 from jsonb_array_elements(state) r where not (r->>'simulation_ready')::boolean or (r->>'ready')::boolean or (r->>'fulfillment_allowed')::boolean) then raise exception 'Paid approved fixture not ready: %',state;end if;
 perform public.sales_save_asset_intake(asset,1,jsonb_build_object('goal','Changed fixture','approver','Fixture customer','logo_media_id',logo::text));
 state=public.sales_campaign_readiness(g);
 if exists(select 1 from jsonb_array_elements(state) r where (r->>'simulation_ready')::boolean) then raise exception 'Changed intake did not block';end if;
 perform set_config('sales.test.asset',asset::text,true);
 perform set_config('request.jwt.claim.sub',outsider_id::text,true);
end $$;
set local role authenticated;
do $$begin
 if exists(select 1 from public.sales_assets where id=current_setting('sales.test.asset')::uuid) then raise exception 'Unrelated user can read fixture';end if;
 if has_function_privilege('authenticated','public.sales_claim_asset_notices()','EXECUTE') then raise exception 'Notice sender exposed';end if;
 if has_function_privilege('authenticated','public.sales_register_asset_media(uuid,uuid,text,text,text,integer,integer,boolean,text)','EXECUTE') then raise exception 'Media trust boundary exposed';end if;
end $$;
reset role;
do $$begin if exists(select 1 from public.sales_allocations a join public.sales_agreements g on g.id=a.agreement_id where g.is_test) then raise exception 'Test allocation entered payable ledger';end if;end$$;
select 'PASS: hosted sandbox artwork/payment workflow; no commissions; fixtures rolled back' as verification;
rollback;

