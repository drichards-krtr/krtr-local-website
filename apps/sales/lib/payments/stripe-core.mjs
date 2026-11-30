import {createHash} from 'node:crypto';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const id=value=>typeof value==='string'?value:value?.id;
export const stripeApiVersion='2026-11-18.endive';
export const stripeEvents=Object.freeze(['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.async_payment_failed','checkout.session.expired','payment_intent.succeeded','payment_intent.payment_failed','payment_intent.processing','refund.created','refund.updated','refund.failed','charge.refunded','charge.dispute.created','charge.dispute.updated','charge.dispute.closed','payout.paid','payout.failed','payout.canceled','balance.available']);
export function assertStripeMode(object,mode){if(!object||typeof object.livemode!=='boolean'||object.livemode!==(mode==='live'))throw new Error('Stripe payment environment does not match Sales.');return object;}
export function metadata(attempt){return {sales_app:'krtr_sales',sales_attempt_id:attempt.id,sales_invoice_id:attempt.invoice_id,sales_mode:attempt.is_test?'test':'live'};}
export function assertPaymentIdentity(payment,attempt){
 assertStripeMode(payment,attempt.is_test?'test':'live');const m=payment.metadata;
 if(!uuid.test(attempt.id)||!uuid.test(attempt.invoice_id)||m?.sales_app!=='krtr_sales'||m.sales_attempt_id!==attempt.id||m.sales_invoice_id!==attempt.invoice_id||m.sales_mode!==(attempt.is_test?'test':'live')||payment.currency!=='usd'||!Number.isSafeInteger(payment.amount)||payment.amount<=0)throw new Error('Stripe payment identity does not match the Sales attempt.');
 if(attempt.payment_intent_id&&id(payment)!==attempt.payment_intent_id)throw new Error('Stripe payment reference changed.');
 return payment;
}
/** @returns {import('stripe').Stripe.Checkout.SessionCreateParams} */
export function checkoutParameters(attempt,origin){
 const url=new URL(origin);if(url.username||url.password||!(url.protocol==='https:'||url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname)))throw new Error('Invalid Sales return address.');
 if(!uuid.test(attempt.id)||!uuid.test(attempt.invoice_id)||!uuid.test(attempt.agreement_id)||!Number.isSafeInteger(attempt.amount_cents)||attempt.amount_cents<50||attempt.currency!=='USD')throw new Error('Invalid Sales checkout amount or identity.');
 const root=url.origin,meta=metadata(attempt),suffix=createHash('sha256').update(attempt.id).digest('hex').slice(0,8).replace(/[0-9]/g,n=>String.fromCharCode(97+Number(n)));
 return {mode:'payment',ui_mode:'hosted_page',client_reference_id:attempt.invoice_id,metadata:meta,payment_intent_data:{metadata:meta},line_items:[{quantity:1,price_data:{currency:'usd',unit_amount:attempt.amount_cents,product_data:{name:`KRTR Sales invoice ${attempt.invoice_number}`,description:attempt.is_test?'TEST payment — no real money':'Signed advertising or separately approved asset work; includes configured tax and approved credits.'}}}],success_url:root+`/payments/return?attempt=${attempt.id}&session_id={CHECKOUT_SESSION_ID}`,cancel_url:root+`/agreements/${attempt.agreement_id}?notice=payment-cancelled`,expires_at:Math.floor(new Date(attempt.session_expires_at).getTime()/1000),adaptive_pricing:{enabled:false},automatic_tax:{enabled:false},invoice_creation:{enabled:false},integration_identifier:'krtr_sales_'+suffix,custom_text:{submit:{message:'Payment confirmation does not extend your signed deadlines or reserve expired inventory.'}}};
}
export function captureFact(payment,attempt,observedAt){
 assertPaymentIdentity(payment,attempt);if(payment.status!=='succeeded'||payment.amount_received<=0)return null;
 if(!Number.isSafeInteger(payment.amount_received)||payment.amount_received>payment.amount)throw new Error('Invalid confirmed Stripe amount.');
 const charge=payment.latest_charge;if(!charge||typeof charge==='string'||charge.paid!==true||charge.status!=='succeeded'||id(charge.payment_intent)!==payment.id||charge.currency!=='usd'||charge.amount_captured!==payment.amount_received)throw new Error('Confirmed Stripe charge evidence is incomplete.');
 assertStripeMode(charge,attempt.is_test?'test':'live');
 const type=charge.payment_method_details?.type;
 const method=['card','link'].includes(type)?'card':['us_bank_account','ach_debit','customer_balance','sepa_debit','bacs_debit','au_becs_debit','acss_debit'].includes(type)?'bank_transfer':'digital_payment';
 return {invoiceId:attempt.invoice_id,eventId:'capture:'+payment.id,transactionId:payment.id,kind:/** @type {'captured'} */('captured'),amountCents:payment.amount_received,currency:/** @type {'USD'} */('USD'),occurredAt:observedAt,isTest:attempt.is_test,method,chargeId:charge.id,paymentMethod:type||'unknown'};
}
export function refundFact(refund,attempt,observedAt){
 if(id(refund.payment_intent)!==attempt.payment_intent_id||refund.currency!=='usd'||!Number.isSafeInteger(refund.amount)||refund.amount<=0)throw new Error('Refund does not match the verified payment.');
 if(refund.status!=='succeeded')return null;
 return {invoiceId:attempt.invoice_id,eventId:'refund:'+refund.id,transactionId:refund.id,kind:/** @type {'refunded'} */('refunded'),amountCents:refund.amount,currency:/** @type {'USD'} */('USD'),occurredAt:observedAt,isTest:attempt.is_test};
}

