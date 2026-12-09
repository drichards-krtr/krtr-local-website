import type {BillingState} from './billingState';
export type BillingQuote={id:string;created:number;expires:number;starts:number;trialEnds:number|null;firstPaymentAt:number;firstPeriodEnds:number;subtotal?:number;tax?:number;automaticTax?:boolean;invoiceTotal:number;amountDue:number;amountToCollect:number;carryForward:number;previousBalance:number;renewalAt:number;currency:'usd';monthlyAmount:500};
export type BillingInvoice={id:string;status:string;total:number;paid:number;currency:string;created:number;url:string|null};
export type BillingView={mode:'sandbox'|'live';phase:string;state:BillingState|null;lastSyncedAt:string|null;hasCustomer:boolean;checkoutEnabled:boolean;quote:BillingQuote|null;invoices:BillingInvoice[]};
export function money(cents:number){return new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);}
export function billingDate(seconds:number|null){return seconds?new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',month:'long',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(new Date(seconds*1000)):'Not available';}
export function stripeLink(raw:string|null|undefined){if(!raw)return null;try{const u=new URL(raw);return u.protocol==='https:'&&['checkout.stripe.com','billing.stripe.com','invoice.stripe.com','pay.stripe.com'].includes(u.hostname)&&!u.username&&!u.password?u.href:null;}catch{return null;}}
export function cancellationScheduled(s:BillingState|null,now=Math.floor(Date.now()/1000)){
 return !!s&&!['canceled','incomplete_expired'].includes(s.status)&&(s.cancelAtPeriodEnd===true||typeof s.cancelAt==='number'&&s.cancelAt>now);
}
export function billingHeadline(s:BillingState|null,phase:string,now=Math.floor(Date.now()/1000)){
 if(phase==='review')return 'Billing needs assistance';
 if(phase==='creating')return 'Subscription confirmation is processing';
 if(phase==='ready')return 'Payment method saved — review before subscribing';
 if(!s)return 'No subscription started';
 if(s.status==='incomplete'||s.status==='incomplete_expired')return 'Payment needs attention';
 if(cancellationScheduled(s,now))return 'Cancellation scheduled';
 if(s.status==='canceled'&&s.accessUntil&&s.accessUntil>now)return 'Subscription cancelled — retained access';
 if(s.accessUntil&&s.accessUntil>now)return s.accessKind==='trial'?'Free trial active':s.accessKind==='payment_grace'?'Payment overdue — grace period active':'Subscription active';
 return s.status==='canceled'?'Subscription ended':'Subscription delivery access is paused';
}
