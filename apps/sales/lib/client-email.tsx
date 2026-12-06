import 'server-only';
import {render} from 'react-email';
import ClientDocumentEmail from '@/components/emails/ClientDocumentEmail';
import {createSalesAdminClient} from './admin';import {getSalesSiteUrl} from './env';import {mailbox,mailOutcome,verifyDeliveryEvent} from './client-email-core.mjs';
export async function organizationSender(organizationId:string){const admin=createSalesAdminClient();const {data:org,error}=await admin.from('sales_organizations').select('salesperson_id').eq('id',organizationId).single();if(error)throw Error('Salesperson unavailable.');await admin.rpc('sales_sync_email_senders');const {data:s}=await admin.from('sales_email_senders').select('email,display_name,state').eq('user_id',org!.salesperson_id).single();if(s?.state!=='ready')throw Error('The assigned salesperson email setup needs attention.');return {from:mailbox(s.display_name,s.email),replyTo:s.email};}
export async function deliverClientEmails(){
 const key=process.env.RESEND_API_KEY;if(!key||!process.env.SALES_EMAIL_FROM)return {state:'unconfigured',sent:0};const admin=createSalesAdminClient();const {data,error}=await admin.rpc('sales_claim_client_emails');if(error)throw Error('Client email queue unavailable.');let sent=0,failed=0;
 for(const n of data||[]){let state='queued',provider:string|null=null;try{
  const origin=getSalesSiteUrl();const next=n.action_path;const url=new URL('/login?next='+encodeURIComponent(next),origin).href;const preferencesUrl=new URL('/email-preferences',origin).href;
  const from=n.kind==='contact'?process.env.SALES_EMAIL_FROM!:mailbox(n.sender_name,n.sender_email);
  const proposed={from,to:[n.recipient_email],reply_to:n.reply_email,subject:n.subject,text:n.body+'\n\n'+url+(n.kind==='contact'?'':'\n\nEmail preferences: '+preferencesUrl),html:await render(<ClientDocumentEmail subject={n.subject} message={n.body} url={url} preferencesUrl={preferencesUrl} contact={n.kind==='contact'}/>),tags:[{name:'sales_mail',value:n.id}]};const {data:payload,error:payloadError}=await admin.rpc('sales_client_email_payload',{p_id:n.id,p_token:n.claim_token,p_payload:proposed});if(payloadError)throw Error('Email payload unavailable.');
  const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json','Idempotency-Key':'sales-client-'+n.id},body:JSON.stringify(payload),signal:AbortSignal.timeout(10000)});
  const result=await response.json();provider=response.ok&&typeof result.id==='string'?result.id:null;state=mailOutcome(response.status,!!provider);
 }catch{/* Retry only within the provider's idempotency window. */}
 const {error:finish}=await admin.rpc('sales_finish_client_email',{p_id:n.id,p_token:n.claim_token,p_provider:provider,p_state:state,p_error:state==='sent'?null:state==='failed'?'Provider rejected this message; review sender and delivery settings.':'Delivery did not confirm; retry scheduled.'});if(state==='sent'&&!finish)sent++;else failed++;
 await new Promise(resolve=>setTimeout(resolve,550));
 }return {state:failed?'retry_required':'processed',sent,failed};
}
export async function receiveClientEmailEvent(body:string,headers:Record<string,string>){const secret=process.env.SALES_RESEND_WEBHOOK_SECRET;if(!secret)throw Error('Webhook is not configured.');const event=verifyDeliveryEvent(body,headers,secret);if(!event)return;
 if(!event.data?.email_id||!Number.isFinite(Date.parse(event.created_at)))throw Error('Invalid email event.');const admin=createSalesAdminClient();const {error}=await admin.rpc('sales_client_email_event',{p_id:headers['svix-id'],p_provider:event.data.email_id,p_type:event.type,p_occurred:event.created_at});if(error)throw Error('Email event recording failed.');
 const {error:outreachError}=await admin.rpc('sales_outreach_email_event',{p_provider:event.data.email_id,p_type:event.type});if(outreachError)throw Error('Outreach event recording failed.');
}
