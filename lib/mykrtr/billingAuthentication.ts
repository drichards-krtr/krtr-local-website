import type Stripe from 'stripe';
import {objectId} from './billingState';
export type PaymentAuthentication={paymentIntent:string;url:string;amount:number;currency:string};
export function authenticationInvoiceURL(raw:string|null|undefined){
 if(!raw)return null;try{const u=new URL(raw);return u.protocol==='https:'&&u.hostname==='invoice.stripe.com'&&!u.username&&!u.password?u.href:null;}catch{return null;}
}
/** Read current provider state, rather than treating a replayed event as an unpaid balance. */
export async function invoiceAuthentication(stripe:Stripe,invoice:Stripe.Invoice,customer:string,live:boolean):Promise<PaymentAuthentication|null>{
 if(invoice.livemode!==live||objectId(invoice.customer)!==customer)throw Error('Authentication invoice ownership/environment mismatch');
 if(invoice.status!=='open'||invoice.amount_remaining<=0)return null;
 const payments=await stripe.invoicePayments.list({invoice:invoice.id,limit:100});if(payments.has_more)throw Error('Invoice payments require operator review');
 for(const payment of payments.data){
  if(objectId(payment.invoice)!==invoice.id)throw Error('Invoice payment ownership mismatch');
  const id=payment.payment.type==='payment_intent'?objectId(payment.payment.payment_intent):null;if(!id)continue;
  const pi=await stripe.paymentIntents.retrieve(id);
  if(pi.livemode!==live||objectId(pi.customer)!==customer)throw Error('Authentication payment ownership/environment mismatch');
  if(pi.status==='requires_action'){
   const url=authenticationInvoiceURL(invoice.hosted_invoice_url);if(!url)throw Error('Secure authentication invoice link unavailable');
   return {paymentIntent:pi.id,url,amount:invoice.amount_remaining,currency:invoice.currency};
  }
 }
 return null;
}
