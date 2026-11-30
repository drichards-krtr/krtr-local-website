import {assertStripeMode,assertPaymentIdentity,checkoutParameters,captureFact,refundFact,metadata} from './stripe-core.mjs';
const objectId=value=>typeof value==='string'?value:value?.id;
export class StripeFlowError extends Error {}
export function createStripeAdapter(stripe,context,store){
 const mode=context.mode,accountId=context.accountId;
 const checkEvent=event=>{assertStripeMode(event,mode);if(event.account&&event.account!==accountId||event.context?.startsWith('acct_')&&event.context!==accountId)throw new StripeFlowError('Stripe event belongs to another account.');};
 async function findSession(attempt){
  if(attempt.session_id)return stripe.checkout.sessions.retrieve(attempt.session_id);
  let after;for(let page=0;page<3;page++){
   const list=await stripe.checkout.sessions.list({created:{gte:Math.floor(Date.parse(attempt.created_at)/1000)-60,lte:Math.floor(Date.parse(attempt.session_expires_at)/1000)+60},limit:100,...(after?{starting_after:after}:{})});
   const found=list.data.find(s=>s.metadata?.sales_attempt_id===attempt.id);if(found)return found;
   if(!list.has_more)return null;after=list.data.at(-1)?.id;
  }throw new StripeFlowError('Checkout recovery needs staff review; no additional payment page was created.');
 }
 function checkSession(session,attempt){
  assertStripeMode(session,mode);const m=metadata(attempt);
  if(session.metadata?.sales_app!==m.sales_app||session.metadata?.sales_attempt_id!==attempt.id||session.metadata?.sales_invoice_id!==attempt.invoice_id||session.metadata?.sales_mode!==mode||session.client_reference_id!==attempt.invoice_id||session.currency!=='usd'||session.amount_total!==attempt.amount_cents)throw new StripeFlowError('Checkout does not match the signed Sales payment request.');
 }
 async function observeSession(session,attempt){
  checkSession(session,attempt);
  const state=session.status==='expired'?'expired':session.status==='complete'?'processing':'open';
  await store.registerSession(attempt,session,state);
 }
 async function snapshot(attempt,occurredAt,eventId='reconcile',refundTiming=null){
  if(attempt.account_id!==accountId||attempt.is_test!==(mode==='test'))throw new StripeFlowError('Payment account does not match the Sales workspace.');
  const session=await findSession(attempt);if(!session)return [];
  await observeSession(session,attempt);const piId=objectId(session.payment_intent)||attempt.payment_intent_id;if(!piId)return [];
  const payment=await stripe.paymentIntents.retrieve(piId,{expand:['latest_charge']});assertPaymentIdentity(payment,attempt);
  const fact=captureFact(payment,attempt,occurredAt),events=[];
  if(!fact){if(session.status==='complete'&&['canceled','requires_payment_method'].includes(payment.status))await store.markAttempt(attempt,'failed','Stripe did not clear this payment.');return events;}
  events.push({...fact,attemptId:attempt.id,providerEvent:eventId});
  let retryRequired=false,transaction=payment.latest_charge.balance_transaction;
  if(typeof transaction==='string')try{transaction=await stripe.balanceTransactions.retrieve(transaction);}catch{transaction=null;retryRequired=true;}
  if(transaction&&typeof transaction!=='string'){
   if(transaction.currency!=='usd'||!Number.isSafeInteger(transaction.fee)||transaction.fee<0)throw new StripeFlowError('Stripe fee currency or amount needs review.');
   events[0].balanceTransactionId=transaction.id;events[0].feeAmount=transaction.fee;
   if(transaction.fee>0)events.push({...fact,eventId:'fee:'+transaction.id,transactionId:transaction.id,kind:'processor_fee',amountCents:transaction.fee,attemptId:attempt.id,providerEvent:eventId,balanceTransactionId:transaction.id});
  }
  let after;for(let page=0;page<5;page++){
   let refunds;try{refunds=await stripe.refunds.list({payment_intent:payment.id,limit:100,...(after?{starting_after:after}:{})});}catch{retryRequired=true;break;}
   for(const refund of refunds.data){
    const refundAt=refundTiming?.id===refund.id?refundTiming.when:new Date().toISOString();
    const part=await store.findRefundPart(refund,attempt);const result=refundFact(refund,{...attempt,payment_intent_id:payment.id},refundAt);
    if(result)events.push({...result,method:fact.method,attemptId:attempt.id,providerEvent:eventId,...(part?{refundPartId:part.id}:{})});
    else if(part)await store.observePendingRefund(part,refund,eventId,refundAt);
   }
   if(!refunds.has_more)break;if(page===4){retryRequired=true;break;}after=refunds.data.at(-1)?.id;
  }
  if(retryRequired)Object.defineProperty(events,'retryRequired',{value:true});
  return events;
 }
 async function eventFacts(event){
  checkEvent(event);await context.verifyAccount();const object=event.data.object;
  if(event.type.startsWith('payout.')){await store.observePayout(object,event);return [];}
  if(event.type==='balance.available')return [];
  const attempt=await store.findAttempt(object);
  if(!attempt){if(object.metadata?.sales_app==='krtr_sales')throw new StripeFlowError('Sales payment evidence is awaiting its checkout record.');return [];}
  if(event.type.startsWith('charge.dispute.')){await store.observeDispute(object,attempt,event);return [];}
  const knownCapture=event.type==='payment_intent.succeeded'||['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)&&object.payment_status==='paid';
  const observedAt=knownCapture?new Date(event.created*1000).toISOString():new Date().toISOString();
  const refundTiming=event.type.startsWith('refund.')&&object.status==='succeeded'?{id:object.id,when:new Date(event.created*1000).toISOString()}:null;
  return snapshot(attempt,observedAt,event.id,refundTiming);
 }
 return {
  id:'stripe',mode,parseEvent(rawBody,headers){const event=stripe.webhooks.constructEvent(rawBody,headers['stripe-signature'],context.webhookSecret,300);checkEvent(event);return event;},eventFacts,snapshot,
  async createHostedCheckout(input){
   await context.verifyAccount();
   for(let pass=0;pass<2;pass++){
    const attempt=await store.beginCheckout(input.invoiceId);
    if(attempt.account_id!==accountId||attempt.is_test!==(mode==='test'))throw new StripeFlowError('Invoice balance changed; refresh before paying.');
    let session=await findSession(attempt);
    if(session){
     await observeSession(session,attempt);
     if(attempt.stale&&session.status==='open'){await stripe.checkout.sessions.expire(session.id);await store.markAttempt(attempt,'expired',null);continue;}
     if(session.status==='expired'){await store.markAttempt(attempt,'expired',null);continue;}
     if(session.status==='complete')throw new StripeFlowError('A payment is already submitted. Check its confirmation before trying again.');
     if(!session.url)throw new StripeFlowError('The payment page is not available yet. It is safe to retry.');
     return {url:session.url,sessionId:session.id};
    }
    if(attempt.amount_cents!==input.amountCents&&!attempt.stale)throw new StripeFlowError('Invoice balance changed; refresh before paying.');
    if(attempt.stale)throw new StripeFlowError('The previous payment request needs reconciliation before a changed balance can be paid.');
    if(Date.parse(attempt.session_expires_at)<=Date.now()){
     await store.markAttempt(attempt,'failed','No matching Checkout session was found after its expiry.');continue;
    }
    session=await stripe.checkout.sessions.create(checkoutParameters(attempt,context.origin),{idempotencyKey:'sales-checkout:'+attempt.id});
    await observeSession(session,attempt);
    if(!session.url)throw new StripeFlowError('The payment page could not be confirmed. It is safe to retry.');
    return {url:session.url,sessionId:session.id};
   }throw new StripeFlowError('The previous payment page has expired. Refresh the invoice to create a new request.');
  },
  async verifyNotification(rawBody,headers){return eventFacts(this.parseEvent(rawBody,headers));},
  async lookupPayment(invoiceId){await context.verifyAccount();const attempts=await store.invoiceAttempts(invoiceId);const results=[];let incomplete=false;for(const attempt of attempts){const events=await snapshot(attempt,new Date().toISOString());results.push(...events);if(Reflect.get(events,'retryRequired'))incomplete=true;}if(incomplete)Object.defineProperty(results,'retryRequired',{value:true});return results;},
  async refund(input){
   await context.verifyAccount();const authorization=input.authorization;
   if(!authorization||authorization.invoice_id!==input.invoiceId||authorization.amount_cents!==input.amountCents)throw new StripeFlowError('A matching approved Sales refund remedy is required.');
   if(authorization.state==='issued')return [];
   if(!Array.isArray(authorization.parts)||authorization.parts.length===0)throw new StripeFlowError('Refund authorization has no pending payment parts.');
   const events=[];
   let incomplete=false;for(const part of authorization.parts){
    if(part.account_id!==accountId||part.is_test!==(mode==='test')||part.invoice_id!==input.invoiceId)throw new StripeFlowError('Refund account does not match the Sales workspace.');
    let refund;try{refund=part.stripe_refund_id?await stripe.refunds.retrieve(part.stripe_refund_id):await stripe.refunds.create({payment_intent:part.payment_intent_id,amount:part.amount_cents,metadata:{sales_app:'krtr_sales',sales_attempt_id:part.attempt_id,sales_invoice_id:part.invoice_id,sales_refund_part:part.id,sales_remedy_id:part.remedy_id,sales_mode:mode}},{idempotencyKey:'sales-refund:'+part.id});}catch{incomplete=true;break;}
    if(refund.amount!==part.amount_cents)throw new StripeFlowError('Stripe refund amount changed.');
    const observedAt=new Date().toISOString(),fact=refundFact(refund,{...part,payment_intent_id:part.payment_intent_id},observedAt);
    if(fact)events.push({...fact,attemptId:part.attempt_id,refundPartId:part.id,method:part.method||'card',providerEvent:'refund-request:'+part.id});
    else await store.observePendingRefund(part,refund,'refund-request:'+part.id,observedAt);
   }if(incomplete)Object.defineProperty(events,'retryRequired',{value:true});return events;
  }
 };
}
