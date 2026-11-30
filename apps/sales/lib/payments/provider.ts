import "server-only";
export type PaymentEvent={invoiceId:string;eventId:string;transactionId:string;kind:"captured"|"refunded"|"processor_fee"|"bank_payout";amountCents:number;currency:"USD";occurredAt:string;isTest:boolean};
export interface PaymentProvider {
 id:string;
 mode:"test"|"live";
 createHostedCheckout(input:{invoiceId:string;amountCents:number;currency:string;returnUrl:string;idempotencyKey:string}):Promise<{url:string;sessionId:string}>;
 verifyNotification(rawBody:string,headers:Record<string,string>):Promise<PaymentEvent[]>;
 lookupPayment(invoiceId:string):Promise<PaymentEvent[]>;
 refund(input:{invoiceId:string;amountCents:number;idempotencyKey:string;authorization?:unknown}):Promise<PaymentEvent[]>;
}
// The invoice's permanent TEST status selects the adapter environment on the server.
export async function configuredPaymentProvider(mode:'test'|'live',client:Awaited<ReturnType<typeof import('@/lib/auth').requireSalesIdentity>>['supabase']):Promise<PaymentProvider>{return (await import('./stripe-server')).stripeContext(mode,client,true).then(context=>context.adapter);}
