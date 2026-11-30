begin;
create or replace function sales_private.broadcast_action_email() returns trigger language plpgsql security definer set search_path='' as $$
declare placement public.sales_broadcast_placements;due timestamptz;send_at timestamptz=now();line jsonb;
begin
if new.event_key like 'broadcast-missing:%' or new.event_key like 'broadcast-exception:%' then
 if new.event_key like 'broadcast-missing:%' then
 select * into placement from public.sales_broadcast_placements where id=split_part(new.event_key,':',2)::uuid;
 if placement.id is not null and not exists(select 1 from public.sales_agreements a where a.id=placement.agreement_id and a.seller_id=new.recipient_id) then
 line=sales_private.agreement_line(placement.agreement_id,placement.line_id);
 due=sales_private.approval_deadline(placement.agreement_id,placement.line_id,case when placement.product_code='P05' then placement.run_on else (line->>'start_date')::date end);
 send_at=greatest(now(),coalesce(due,now()));
 end if;
 end if;
 insert into sales_private.asset_notice_outbox(event_key,recipient_id,subject,message,action_path,available_at) values(new.event_key,new.recipient_id,case when new.event_key like 'broadcast-exception:%' then 'Published placement needs a remedy' else 'NRCS placement needs attention' end,new.message,new.action_path,send_at) on conflict do nothing;
end if;return null;end$$;
commit;
