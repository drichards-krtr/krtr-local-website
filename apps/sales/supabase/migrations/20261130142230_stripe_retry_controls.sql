begin;
create function public.sales_retry_stripe_events() returns integer language plpgsql security definer set search_path='' as $$declare total integer;begin
if not sales_private.is_owner() then raise exception 'Owner only';end if;
update sales_private.stripe_webhook_inbox set attempts=0,available_at=now(),locked_until=null,claim_token=null,state='failed' where state not in ('processed','ignored') and attempts>=16 and (locked_until is null or locked_until<now());get diagnostics total=row_count;return total;end$$;
revoke all on function public.sales_retry_stripe_events() from public,anon;
grant execute on function public.sales_retry_stripe_events() to authenticated;
create function public.sales_stripe_work_status() returns jsonb language plpgsql stable security definer set search_path='' as $$begin
if not sales_private.is_owner() then raise exception 'Owner only';end if;
return jsonb_build_object('pending_events',(select count(*) from sales_private.stripe_webhook_inbox where state not in ('processed','ignored')),'exhausted_events',(select count(*) from sales_private.stripe_webhook_inbox where state not in ('processed','ignored') and attempts>=16),'pending_refunds',(select count(*) from public.sales_stripe_refund_parts where state in ('reserved','pending')),'failed_refunds',(select count(*) from public.sales_stripe_refund_parts where state in ('failed','canceled')),'attempts_with_errors',(select count(*) from public.sales_stripe_attempts where last_error is not null));end$$;
revoke all on function public.sales_stripe_work_status() from public,anon;
grant execute on function public.sales_stripe_work_status() to authenticated;
commit;
