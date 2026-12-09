import {verifyWebhook} from '@/lib/mykrtr/security';
import {createServiceClient} from '@/lib/supabase/admin';
export const runtime='nodejs';
export async function POST(request:Request){try{const raw=await request.text();if(raw.length>100000)throw Error();const secret=process.env.MYKRTR_RESEND_WEBHOOK_SECRET;if(!secret)return Response.json({error:'Webhook not configured'},{status:503});const {id,event}=verifyWebhook(raw,request.headers,secret);
 if(!['email.sent','email.delivered','email.delivery_delayed','email.bounced','email.complained','email.failed','email.suppressed'].includes(event.type))return Response.json({ok:true});
 if(typeof event.data?.email_id!=='string'||!Number.isFinite(Date.parse(event.created_at)))throw Error();const db=createServiceClient();const {error}=await db.rpc('mykrtr_delivery_event',{p_id:id,p_provider:event.data.email_id,p_type:event.type,p_time:event.created_at});if(error)return Response.json({error:'Event persistence failed; retry required'},{status:503});
 const notices=await db.rpc('mykrtr_apply_billing_notice_events');if(notices.error)return Response.json({error:'Billing notice event persistence failed; retry required'},{status:503});
 if(process.env.OFFICIAL_ALERTS_EMAIL_ENABLED==='true'){const official=await db.rpc('official_alert_email_event',{p_id:id,p_provider:event.data.email_id,p_type:event.type,p_time:event.created_at});if(official.error)return Response.json({error:'Alert event persistence failed; retry required'},{status:503});}
 return Response.json({ok:true});
 }catch{return Response.json({error:'Invalid webhook'},{status:400});}}
