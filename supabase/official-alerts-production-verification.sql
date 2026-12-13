-- Rollback-only permission/publication checks using existing Auth session metadata.
-- No Auth session is created or modified; no test notice can commit or reach HTTP delivery.
begin;
select set_config('request.jwt.claims',(select jsonb_build_object('sub',user_id,'session_id',id,'role','authenticated','aal',aal)::text from auth.sessions where user_id='7336b2f6-bbfc-49a7-9f46-d5f23441a15e' and aal::text='aal2' and (not_after is null or not_after>now()) order by created_at desc limit 1),true);
set local role authenticated;
do $$declare ctx jsonb;draft jsonb;published jsonb;issuer uuid;typ text;begin
 if public.nrcs_current_role()::text<>'admin' then raise exception 'Owner effective role mismatch';end if;
 ctx:=public.official_alert_context();
 if ctx->>'actorKind'<>'human' or (ctx->>'mfa')::boolean is not true or not(ctx->'grants' ? 'publish_krtr') then raise exception 'Owner alert authority mismatch';end if;
 select id into issuer from public.official_alert_organizations where is_krtr;
 select id into typ from public.official_alert_types where active and not requires_review order by id limit 1;
 draft:=public.official_alert_action('save',jsonb_build_object('organizationId',issuer,'body',jsonb_build_object('typeId',typ,'priority','advisory','headline','ROLLBACK ONLY — production permission verification','message','Transactional release check. Never committed or delivered to the website.','affectedArea','None','effectiveAt',now(),'expiresAt',null)));
 published:=public.official_alert_action('publish',jsonb_build_object('id',draft->>'id','revision',draft->'revision','reason','Rollback-only production authorization verification'));
 if published->>'status'<>'active' then raise exception 'Owner publication did not reach active';end if;
end $$;
reset role;
select set_config('request.jwt.claims',(select jsonb_build_object('sub',user_id,'session_id',id,'role','authenticated','aal',aal)::text from auth.sessions where user_id='5e544285-7025-4ca5-977a-2d8fc3cefb91' and (not_after is null or not_after>now()) order by created_at desc limit 1),true);
set local role authenticated;
do $$declare ctx jsonb;denied boolean:=false;begin
 if public.nrcs_current_role()::text<>'contributor' then raise exception 'AI effective role mismatch';end if;
 ctx:=public.official_alert_context();if ctx->>'actorKind'<>'ai' then raise exception 'AI alert context mismatch';end if;
 begin perform public.official_alert_action('save','{}');exception when others then
  if sqlerrm not ilike '%human%' then raise;end if;denied:=true;
 end;
 if not denied then raise exception 'AI mutation was not denied';end if;
end $$;
reset role;
rollback;
select 'PASS: owner MFA/Admin/publishing, rollback-only draft/publication, AI Contributor/read-only and denied mutation; no test alert committed' as verification;
