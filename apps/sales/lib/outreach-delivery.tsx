import 'server-only';
import {render} from 'react-email';
import OutreachEmail from '@/components/emails/OutreachEmail';
import {createSalesAdminClient} from './admin';
import {getSalesSiteUrl} from './env';
import {mailbox} from './client-email-core.mjs';
import {deliverOutreachBatch} from './outreach-core.mjs';
export async function deliverOutreachEmails(id:string|null=null){
 const key=process.env.RESEND_API_KEY;if(!key)return {sent:0,failed:0,state:'unconfigured'};
 const admin=createSalesAdminClient();
 return deliverOutreachBatch({key,id,store:{
  async claim(value:string|null){const {data,error}=await admin.rpc('sales_claim_outreach',{p_id:value});if(error)throw Error('Outreach queue unavailable.');return data||[];},
  async payload(m:any,proposed:any){const {data,error}=await admin.rpc('sales_outreach_payload',{p_id:m.id,p_token:m.claim_token,p_payload:proposed});if(error)throw Error('Outreach claim changed.');return data;},
  async finish(m:any,provider:string|null,state:string){const {error}=await admin.rpc('sales_finish_outreach',{p_id:m.id,p_token:m.claim_token,p_provider:provider,p_state:state});if(error)throw Error('Outreach confirmation needs retry.');await new Promise(resolve=>setTimeout(resolve,550));},
 },renderPayload:async(m:any)=>{
  const unsubscribe=new URL('/outreach/unsubscribe/'+m.unsubscribe_token,getSalesSiteUrl()).href;
  const oneClick=new URL('/api/outreach/unsubscribe/'+m.unsubscribe_token,getSalesSiteUrl()).href;
  return {from:mailbox(m.sender_name,m.sender_email),to:[m.recipient_email],reply_to:m.sender_email,subject:m.subject,
   text:m.body+'\n\nKRTR Local, LLC\n'+m.postal_address+'\n\nStop receiving outreach emails: '+unsubscribe,
   html:await render(<OutreachEmail body={m.body} address={m.postal_address} unsubscribe={unsubscribe}/>),
   headers:{'List-Unsubscribe':'<'+oneClick+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'},tags:[{name:'outreach',value:m.id}]};
 }});
}
