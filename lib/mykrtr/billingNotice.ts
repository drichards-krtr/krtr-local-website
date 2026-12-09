import type {BillingState} from './billingState';
import {billingDate,money} from './billingPresentation';
import {authenticationInvoiceURL,type PaymentAuthentication} from './billingAuthentication';
import {emailFrame} from './emailLayout';
export function renderCancellationNotice(state:BillingState,config:{origin:string;postal:string;sandbox:boolean},now=new Date()){
 const origin=new URL(config.origin).origin,url=new URL('/my-krtr/billing',origin).href;
 const retained=state.accessUntil&&state.accessUntil>now.getTime()/1000?`Your current access remains available until ${billingDate(state.accessUntil)} (end time exclusive).`:'No current delivery access is recorded. Review your billing page for payment and access details.';
 const subject=(config.sandbox?'[Sandbox] ':'')+'Your My KRTR Local cancellation is scheduled';
 const lines=[...(config.sandbox?['Sandbox test only — no real payment or pilot access change.']:[]),'Your subscription renewal has been cancelled.',retained,'No refund or partial-month refund is issued. Any outstanding balance remains payable.','Your account, interests, and email preferences remain saved. This cancellation does not change your email preferences or erase your account.',`Review your billing status: ${url}`,'Questions? Reply to this email or contact hello@krtrlocal.tv.'];
 const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
 return {subject,text:lines.join('\n\n')+'\n\n'+config.postal,html:emailFrame({title:'Cancellation scheduled',date:now.toISOString().slice(0,10),origin,postal:config.postal,unsubscribe:'',transactional:true,transactionalLabel:'Subscription and billing',preheader:retained,body:lines.map(s=>`<p>${esc(s)}</p>`).join('')+`<p><a href="${esc(url)}">Review subscription and billing</a></p>`})};
}
export function renderAuthenticationNotice(snapshot:{authentication:PaymentAuthentication;accessUntil?:number|null;accessKind?:string},config:{origin:string;postal:string;sandbox:boolean},now=new Date()){
 const auth=snapshot.authentication,url=authenticationInvoiceURL(auth?.url);
 if(!url||auth.currency!=='usd'||!Number.isInteger(auth.amount)||auth.amount<=0)throw Error('Invalid payment authentication notice');
 const subject=(config.sandbox?'[Sandbox] ':'')+'Action needed: confirm your My KRTR Local payment';
 const access=snapshot.accessUntil&&snapshot.accessUntil>now.getTime()/1000?`Your currently recorded ${snapshot.accessKind==='payment_grace'?'payment grace period':'access'} ends ${billingDate(snapshot.accessUntil)} (end time exclusive).`:'Delivery access is paused until an eligible payment is confirmed.';
 const lines=[...(config.sandbox?['Sandbox test only — no real payment or pilot access change.']:[]),`Your bank requires an additional confirmation for your ${money(auth.amount)} My KRTR Local payment. The payment has not been completed.`,`Open the secure Stripe invoice below and follow the confirmation steps. We will never ask you to email your card details or bank verification code.`,access,'Confirming successfully lets us reconcile your payment and update eligible delivery access. Repeated attempts do not extend the seven-day payment grace period.'];
 const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
 const body=lines.map(s=>`<p>${esc(s)}</p>`).join('')+`<p style="margin:28px 0"><a href="${esc(url)}" style="display:inline-block;background:#24263d;color:#fff;padding:14px 22px;font-weight:bold;text-decoration:none">Confirm payment securely with Stripe</a></p><p>Questions? Reply to this email or contact <a href="mailto:hello@krtrlocal.tv">hello@krtrlocal.tv</a>.</p>`;
 return {subject,text:lines.join('\n\n')+'\n\nConfirm payment securely with Stripe: '+url+'\n\nQuestions? hello@krtrlocal.tv\n'+config.postal,html:emailFrame({title:'Confirm your payment',date:now.toISOString().slice(0,10),origin:config.origin,postal:config.postal,unsubscribe:'',transactional:true,transactionalLabel:'Subscription and billing',preheader:'Your bank requires confirmation to complete your membership payment.',body})};
}
export async function processBillingNotices(db:any,settings:any,key:string,origin:string,send:typeof fetch=fetch){
 const claim=await db.rpc('mykrtr_claim_billing_notices');if(claim.error)throw Error('Billing notice queue unavailable');let accepted=0,errors=0;
 for(const job of claim.data||[]){
  let state='pending',provider:string|null=null,error:string|null=null;
  try{
   const {data:member,error:memberError}=await db.from('mykrtr_members').select('user_id').eq('id',job.member_id).single();if(memberError||!member)throw Error('Member unavailable');
   const {data:{user},error:userError}=await db.auth.admin.getUserById(member.user_id);if(userError||!user?.email||!user.email_confirmed_at)throw Error('Verified recipient unavailable');
   // A sandbox record can never send a notice to a real participant.
   if(job.mode==='sandbox'&&!(process.env.MYKRTR_BILLING_SANDBOX_USERS||'').split(',').map(x=>x.trim()).includes(user.id))throw Error('Sandbox recipient is not authorized');
   const suppression=await db.from('mykrtr_suppressions').select('email').eq('email',user.email.toLowerCase()).maybeSingle();if(suppression.error)throw Error('Suppression lookup unavailable');
   if(suppression.data){await db.from('mykrtr_billing_notices').update({state:'suppressed',lease_until:null,last_error:'Recipient is suppressed'}).eq('id',job.id).eq('lease_token',job.lease_token).eq('state','processing');continue;}
   const config={origin,postal:settings.postal_address,sandbox:job.mode==='sandbox'};
   const rendered=job.kind==='authentication'?renderAuthenticationNotice(job.snapshot,config):renderCancellationNotice(job.snapshot,config);
   const payload={from:'My KRTR Local <'+settings.from_email+'>',to:[user.email],reply_to:settings.reply_to,...rendered,tags:[{name:'mykrtr_billing_notice',value:job.id}]};
   const prepared=await db.rpc('mykrtr_prepare_billing_notice',{p_id:job.id,p_token:job.lease_token,p_payload:payload});if(prepared.error)throw Error('Notice preparation failed');if(!prepared.data)continue;
   const r=await send('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'mykrtr/billing-notice/'+job.id},body:JSON.stringify(prepared.data),signal:AbortSignal.timeout(10000)});
   const result=await r.json().catch(()=>null);provider=r.ok&&typeof result?.id==='string'?result.id:null;state=provider?'accepted':r.status===429||r.status>=500?'pending':'failed';error=provider?null:'Email provider response '+r.status;
  }catch{error='Billing acknowledgment needs retry or reconciliation';}
  if(state==='pending'&&job.attempts>=10)state='review';
  const finish=await db.from('mykrtr_billing_notices').update({state,provider_id:provider,last_error:error,lease_until:null,due_at:new Date(Date.now()+Math.min(3600000,30000*2**Math.min(job.attempts,7))).toISOString()}).eq('id',job.id).eq('lease_token',job.lease_token).eq('state','processing');
  if(provider&&!finish.error)accepted++;else errors++;
  await new Promise(resolve=>setTimeout(resolve,600));
 }
 const events=await db.rpc('mykrtr_apply_billing_notice_events');if(events.error)errors++;
 return {accepted,errors};
}
