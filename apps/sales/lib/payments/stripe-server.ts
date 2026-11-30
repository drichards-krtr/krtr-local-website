import 'server-only';
import Stripe from 'stripe';
import {createHash,randomUUID} from 'node:crypto';
import {createSalesAdminClient} from '@/lib/admin';
import {getSalesSiteUrl} from '@/lib/env';
import {createStripeAdapter,StripeFlowError} from './stripe-adapter.mjs';
import {stripeApiVersion,assertStripeMode,assertPaymentIdentity} from './stripe-core.mjs';
type Client=ReturnType<typeof createSalesAdminClient>;
type Mode='test'|'live';
const sourceId=(value:unknown)=>typeof value==='string'?value:(value as {id?:string})?.id;
const safeId=(value:unknown)=>typeof value==='string'&&/^[a-f0-9-]{36}$/i.test(value)?value:null;
export async function stripeContext(mode:Mode,scoped?:Client,allowDisabled=false){
 const admin=createSalesAdminClient();const prefix=mode==='test'?'SALES_STRIPE_TEST_':'SALES_STRIPE_LIVE_';const key=process.env[prefix+'API_KEY'],webhookSecret=process.env[prefix+'WEBHOOK_SECRET'];
 if(!key||!new RegExp('^(rk|sk)_'+mode+'_').test(key))throw new StripeFlowError('Stripe is not configured for this workspace.');
 const {data:setting,error}=await admin.from('sales_stripe_accounts').select('*').eq('mode',mode).single();if(error||!setting||!allowDisabled&&!setting.enabled)throw new StripeFlowError('Stripe payments are not enabled for this workspace.');
 const stripe=new Stripe(key,{apiVersion:stripeApiVersion,maxNetworkRetries:2,timeout:20000});let verified=false;
 async function verifyAccount(){if(verified)return;const [account,balance]=await Promise.all([stripe.accounts.retrieveCurrent(),stripe.balance.retrieve()]);if(account.id!==setting.account_id)throw new StripeFlowError('The saved Stripe key belongs to a different account.');assertStripeMode(balance,mode);verified=true;}
 const invoke=async(name:string,args:Record<string,unknown>)=>{const {data,error}=await admin.rpc(name,args);if(error)throw new StripeFlowError('Sales could not confirm the payment record. It is safe to retry.');return data;};
 async function findAttempt(object:Record<string,any>){
  const attemptId=safeId(object.metadata?.sales_attempt_id);let query=admin.from('sales_stripe_attempts').select('*').eq('account_id',setting.account_id).eq('is_test',mode==='test');
  if(attemptId)query=query.eq('id',attemptId);
  else if(object.object==='checkout.session')query=query.eq('session_id',object.id);
  else if(object.object==='payment_intent')query=query.eq('payment_intent_id',object.id);
  else if(sourceId(object.payment_intent))query=query.eq('payment_intent_id',sourceId(object.payment_intent));
  else return null;
  const {data,error}=await query.maybeSingle();if(error)throw new Error('Stripe attempt lookup failed.');
  if(!data&&sourceId(object.payment_intent)){const payment=await stripe.paymentIntents.retrieve(sourceId(object.payment_intent)!);if(payment.metadata.sales_app==='krtr_sales'&&safeId(payment.metadata.sales_attempt_id))return findAttempt(payment);}
  return data;
 }
 const adapter=createStripeAdapter(stripe,{mode,accountId:setting.account_id,origin:getSalesSiteUrl(),webhookSecret,verifyAccount},{
  async beginCheckout(invoiceId:string){if(!scoped)throw new StripeFlowError('An authenticated payment request is required.');const {data,error}=await scoped.rpc('sales_begin_stripe_checkout',{p_invoice:invoiceId,p_id:randomUUID()});if(error)throw new StripeFlowError(error.message);return data;},
  async registerSession(attempt:any,session:any,state:string){await invoke('sales_register_stripe_session',{p_attempt:attempt.id,p_account:setting.account_id,p_session:session.id,p_url:session.url||null,p_pi:sourceId(session.payment_intent)||null,p_state:state});},
  async markAttempt(attempt:any,state:string,message:string|null){const {error}=await admin.from('sales_stripe_attempts').update({state,last_error:message,updated_at:new Date().toISOString()}).eq('id',attempt.id).eq('account_id',setting.account_id).neq('state','paid');if(error)throw error;},
  async invoiceAttempts(invoiceId:string){if(!scoped)throw new StripeFlowError('Authenticated reconciliation is required.');const {data,error}=await scoped.from('sales_stripe_attempts').select('*').eq('invoice_id',invoiceId).eq('account_id',setting.account_id).order('created_at').limit(50);if(error)throw error;return data||[];},
  findAttempt,
  async findRefundPart(refund:any,attempt:any){const partId=safeId(refund.metadata?.sales_refund_part);let query=admin.from('sales_stripe_refund_parts').select('*').eq('attempt_id',attempt.id);query=partId?query.eq('id',partId):query.eq('stripe_refund_id',refund.id);const {data,error}=await query.maybeSingle();if(error)throw error;return data;},
  async observePendingRefund(part:any,refund:any,event:string,when:string){if(refund.amount!==Number(part.amount_cents))throw new StripeFlowError('Stripe refund amount changed.');await invoke('sales_update_stripe_refund',{p_part:part.id,p_account:setting.account_id,p_refund:refund.id,p_state:['failed','canceled'].includes(refund.status)?refund.status:'pending',p_cents:refund.amount,p_event:event,p_occurred:when});},
  async observePayout(object:any,event:any){const payout=await stripe.payouts.retrieve(object.id);assertStripeMode(payout,mode);const {error}=await admin.from('sales_stripe_payouts').upsert({account_id:setting.account_id,payout_id:payout.id,is_test:mode==='test',amount_cents:payout.amount,currency:payout.currency.toUpperCase(),status:payout.status,arrival_on:new Date(payout.arrival_date*1000).toISOString().slice(0,10),provider_created:new Date(payout.created*1000).toISOString(),checked_at:new Date().toISOString()});if(error)throw error;},
  async observeDispute(object:any,attempt:any,event:any){const dispute=await stripe.disputes.retrieve(object.id);if(dispute.currency!=='usd'||!sourceId(dispute.payment_intent))throw new StripeFlowError('Stripe dispute identity or currency needs review.');const payment=await stripe.paymentIntents.retrieve(sourceId(dispute.payment_intent)!);assertPaymentIdentity(payment,attempt);await invoke('sales_record_stripe_dispute',{p_attempt:attempt.id,p_account:setting.account_id,p_dispute:dispute.id,p_amount:dispute.amount,p_status:dispute.status,p_reason:dispute.reason});},
 });
 return {adapter,stripe,admin,setting,verifyAccount,invoke,keyFingerprint:createHash('sha256').update(key).digest('hex'),webhookReady:!!webhookSecret};
}

export async function recordStripeFact(event:any){
 const admin=createSalesAdminClient();const {data:attempt,error}=await admin.from('sales_stripe_attempts').select('id,account_id,is_test').eq('id',event.attemptId).single();if(error||!attempt||attempt.is_test!==event.isTest)throw new Error('Stripe evidence mode mismatch.');
 let result;
 if(event.refundPartId){const {error}=await admin.rpc('sales_update_stripe_refund',{p_part:event.refundPartId,p_account:attempt.account_id,p_refund:event.transactionId,p_state:'succeeded',p_cents:event.amountCents,p_event:event.providerEvent||event.eventId,p_occurred:event.occurredAt});if(error)throw error;result=event.transactionId;}
 else{const {data,error}=await admin.rpc('sales_record_stripe_money',{p_attempt:attempt.id,p_account:attempt.account_id,p_source:event.transactionId,p_kind:event.kind,p_cents:event.amountCents,p_currency:event.currency,p_method:event.method||'card',p_event:event.providerEvent||event.eventId,p_occurred:event.occurredAt});if(error)throw error;result=data;}
 if(event.kind==='processor_fee'||event.kind==='captured'&&event.feeAmount===0){const {error}=await admin.from('sales_stripe_attempts').update({fee_checked_at:new Date().toISOString(),balance_transaction_id:event.balanceTransactionId||event.transactionId}).eq('id',attempt.id);if(error)throw error;}
 return result;
}

export async function verifyStripeConnection(mode:Mode){
 const context=await stripeContext(mode,undefined,true);await context.verifyAccount();
 // Recovery must be able to list sessions before creating or resuming checkout.
 await context.stripe.checkout.sessions.list({limit:1});
 const {error}=await context.admin.from('sales_stripe_accounts').update({verified_at:new Date().toISOString(),key_fingerprint:context.keyFingerprint,updated_at:new Date().toISOString()}).eq('mode',mode);if(error)throw error;
 return {mode,accountId:context.setting.account_id,verified:true,webhookReady:context.webhookReady,enabled:context.setting.enabled};
}

export async function processStripeEvent(account:string,id:string,known?:Stripe.Event,preclaimed?:any){
 const admin=createSalesAdminClient();let claim=preclaimed;if(!claim){const {data,error}=await admin.rpc('sales_stripe_claim_event',{p_account:account,p_id:id});if(error)throw error;claim=data;}if(!claim)return {state:'already_processing'};
 let ok=false;try{
  const context=await stripeContext(claim.is_test?'test':'live',undefined,true);const event=known||await context.stripe.events.retrieve(claim.event_id);if(event.id!==claim.event_id||event.type!==claim.event_type||event.created*1000!==Date.parse(claim.provider_created))throw new Error('Stripe event identity changed.');
  const facts=await context.adapter.eventFacts(event);for(const fact of facts)await recordStripeFact(fact);if(Reflect.get(facts,'retryRequired'))throw new Error('Partial Stripe verification requires retry.');ok=true;
 }finally{
  const {error}=await admin.rpc('sales_stripe_finish_event',{p_account:account,p_id:id,p_token:claim.claim_token,p_state:ok?'processed':'failed',p_error:ok?null:'Stripe verification or Sales recording did not confirm. Scheduled retry required.'});if(error)throw error;
 }
 return {state:'processed'};
}

export async function receiveStripeWebhook(mode:Mode,body:string,signature:string){
 const context=await stripeContext(mode,undefined,true);if(!context.webhookReady)throw new StripeFlowError('Stripe webhook verification is not configured.');
 let event:Stripe.Event;try{event=context.adapter.parseEvent(body,{'stripe-signature':signature});}catch{throw new StripeFlowError('Invalid Stripe signature or payment environment.');}
 const object=event.data.object as unknown as Record<string,any>;
 const state=await context.invoke('sales_stripe_enqueue_event',{p_account:context.setting.account_id,p_id:event.id,p_type:event.type,p_test:mode==='test',p_created:new Date(event.created*1000).toISOString(),p_object:object.id||null,p_attempt:safeId(object.metadata?.sales_attempt_id)});
 if(['processed','ignored'].includes(state))return {state:'duplicate'};
 return processStripeEvent(context.setting.account_id,event.id,event);
}

export async function runStripeReconciliation(){
 const admin=createSalesAdminClient();let processed=0,failed=0;const started=Date.now();
 for(let n=0;n<8&&Date.now()-started<180000;n++){
  const {data:claim,error}=await admin.rpc('sales_stripe_claim_event');if(error)throw error;if(!claim)break;
  try{await processStripeEvent(claim.account_id,claim.event_id,undefined,claim);processed++;}catch{failed++;}
 }
 const {data:settings,error}=await admin.from('sales_stripe_accounts').select('mode,account_id').not('verified_at','is',null);if(error)throw error;
 for(const setting of settings||[]){
  if(Date.now()-started>180000)break;
  let context;try{context=await stripeContext(setting.mode,undefined,true);await context.verifyAccount();}catch{failed++;continue;}
  const {data:attempts,error}=await admin.from('sales_stripe_attempts').select('*').eq('account_id',setting.account_id).or('state.in.(creating,open,processing),and(state.eq.paid,fee_checked_at.is.null)').order('updated_at').limit(8);if(error)throw error;
  for(const attempt of attempts||[]){
   if(Date.now()-started>180000)break;
   try{
    if(attempt.session_id&&attempt.state==='open'){
     const {data:balance,error}=await admin.rpc('sales_stripe_attempt_balance',{p_attempt:attempt.id});if(error)throw error;
     if(balance.should_expire){const session=await context.stripe.checkout.sessions.retrieve(attempt.session_id);if(session.status==='open')await context.stripe.checkout.sessions.expire(session.id);}
    }
    const facts=await context.adapter.snapshot(attempt,new Date().toISOString());for(const fact of facts)await recordStripeFact(fact);if(Reflect.get(facts,'retryRequired'))throw new Error('Partial Stripe verification requires retry.');
    const {error}=await admin.from('sales_stripe_attempts').update({updated_at:new Date().toISOString(),last_error:null}).eq('id',attempt.id);if(error)throw error;processed++;
   }catch{failed++;await admin.from('sales_stripe_attempts').update({last_error:'Stripe reconciliation needs retry; payment facts have not been inferred.',updated_at:new Date().toISOString()}).eq('id',attempt.id);}
  }
  const {data:parts,error:partsError}=await admin.from('sales_stripe_refund_parts').select('*,sales_stripe_attempts!inner(account_id,is_test,invoice_id,payment_intent_id)').in('state',['reserved','pending']).eq('sales_stripe_attempts.account_id',setting.account_id).order('updated_at').limit(8);if(partsError)throw partsError;
  for(const part of parts||[]){
   if(Date.now()-started>180000)break;
   try{
    const {data:remedy,error}=await admin.from('sales_refund_remedies').select('invoice_id,amount_cents').eq('id',part.remedy_id).single();if(error)throw error;
    const {data:money,error:moneyError}=await admin.rpc('sales_stripe_money_for_invoice',{p_invoice:remedy!.invoice_id});if(moneyError)throw moneyError;
    const method=money.find((m:any)=>m.attempt_id===part.attempt_id&&m.kind==='captured')?.method;
    const bound={...part,...part.sales_stripe_attempts,method};const facts=await context.adapter.refund({invoiceId:remedy!.invoice_id,amountCents:remedy!.amount_cents,authorization:{state:'authorized',invoice_id:remedy!.invoice_id,amount_cents:remedy!.amount_cents,parts:[bound]}});for(const fact of facts)await recordStripeFact(fact);if(Reflect.get(facts,'retryRequired'))throw new Error('Partial Stripe refund confirmation requires retry.');processed++;
   }catch{failed++;await admin.from('sales_stripe_refund_parts').update({last_error:'Stripe refund confirmation needs retry; no extra refund has been assumed.',updated_at:new Date().toISOString()}).eq('id',part.id);}
  }
 }
 return {state:failed?'retry_required':'processed',processed,failed};
}
