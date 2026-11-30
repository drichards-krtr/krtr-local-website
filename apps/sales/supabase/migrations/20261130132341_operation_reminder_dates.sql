-- Use accepted input deadlines for replacement dates.
begin;
create or replace function sales_private.operations_tasks() returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb='[]';g public.sales_agreements;i public.sales_invoices;r public.sales_operation_requests;renew public.sales_renewal_requests;l jsonb;d date;due date;ready jsonb;fingerprint text;today date=(sales_private.ops_now() at time zone 'America/Chicago')::date;begin
for g in select * from public.sales_agreements where not is_test loop
for i in select * from public.sales_invoices where agreement_id=g.id and (sales_private.invoice_due(id)>0 or payment_review_required or inventory_status='payment_conflict') loop
result=result||jsonb_build_array(jsonb_build_object('key','invoice:'||i.id,'kind',case when i.payment_review_required or i.inventory_status='payment_conflict' then 'payment_review' else 'payment' end,'agreement_id',g.id,'organization_id',g.organization_id,'district',g.district_keys[1],'message',case when i.payment_review_required then 'Payment requires manager reconciliation.' when i.inventory_status='payment_conflict' then 'Cleared payment has an inventory conflict. Agree valid new dates or a remedy.' else 'Invoice payment has not cleared in full. Chamber cancellation does not release outstanding signed obligations.' end,'due_on',(i.due_at at time zone 'America/Chicago')::date,'fingerprint',md5(i.id||':'||sales_private.invoice_due(i.id)||':'||i.payment_review_required||':'||i.inventory_status),'path','/agreements/'||g.id));end loop;
for l in select sales_private.agreement_line(g.id,(x->>'line_id')::uuid) from jsonb_array_elements(g.snapshot->'lines') x loop
if l->>'product_code'='CH1' then continue;end if;
select min(value::date) into d from jsonb_array_elements_text(l->'run_dates') where value::date>=today and value::date<=today+30 and not sales_private.service_stopped(g.id,(l->>'line_id')::uuid,value::date);
if d is null then continue;end if;ready=sales_private.creative_readiness(g.id,(l->>'line_id')::uuid,d);
if exists(select 1 from jsonb_array_elements(ready->'blocks') b where b->>'code' not in ('payment','inventory','cancelled','test_customer')) then
due=(sales_private.approval_deadline(g.id,(l->>'line_id')::uuid,d) at time zone 'America/Chicago')::date;
if exists(select 1 from jsonb_array_elements(ready->'blocks') b where b->>'code' in ('inputs','asset_missing')) then due=least(due,coalesce((l->'operations_deadlines'->d::text->>'production_inputs_due_on')::date,(select (x->>'production_inputs_due_on')::date from jsonb_array_elements(l->'deadlines') x where (x->>'run_on')::date=d limit 1),(l->'deadlines'->0->>'production_inputs_due_on')::date));end if;
select md5(ready::text||coalesce(string_agg(a.id||':'||a.current_version||':'||a.intake_version,',' order by a.id),'')) into fingerprint from public.sales_assets a where a.organization_id=g.organization_id;
result=result||jsonb_build_array(jsonb_build_object('key','readiness:'||g.id||':'||(l->>'line_id')||':'||d,'kind','readiness','agreement_id',g.id,'organization_id',g.organization_id,'district',l->>'district_key','message','Advertising inputs, exact-version approval or production handoff needs action. Review the current campaign requirements.','due_on',due,'fingerprint',fingerprint,'path','/campaigns/'||g.id));end if;end loop;
for r in select * from public.sales_operation_requests where agreement_id=g.id and state in ('requested','awaiting_customer') loop result=result||jsonb_build_array(jsonb_build_object('key','operation:'||r.id,'kind','operation','agreement_id',g.id,'organization_id',g.organization_id,'district',r.district_key,'message',case when r.state='requested' then 'A campaign change needs a scoped manager decision.' else 'A proposed date amendment needs the customer signature.' end,'due_on',today,'fingerprint',md5(r.id||':'||r.state),'path','/operations?agreement='||g.id));end loop;
for renew in select * from public.sales_renewal_requests where agreement_id=g.id and state='requested' loop l=sales_private.agreement_line(g.id,renew.line_id);result=result||jsonb_build_array(jsonb_build_object('key','renewal:'||renew.id,'kind','renewal_request','agreement_id',g.id,'organization_id',g.organization_id,'district',l->>'district_key','message','Prepare the requested renewal proposal at current prices.','due_on',today,'fingerprint',renew.id,'path','/operations?agreement='||g.id));end loop;
end loop;
return result;end$$;
revoke all on function sales_private.operations_tasks() from public,anon,authenticated;

commit;
