/** Provider-independent eligibility projection. Sandbox projections never grant email access. */
export const BILLING_TERMS_VERSION='mykrtr-monthly-2026-12-06-tax';
export const PAYMENT_GRACE_SECONDS=7*86400;
export const PILOT_GRACE_END=Date.parse('2027-02-07T06:00:00Z')/1000;
export type InvoiceFact={authentication?:import('./billingAuthentication').PaymentAuthentication|null;id:string;subscription:string;status:string;remaining:number;total:number;collected:number;from:number;until:number;failedAt:number|null;deferred:boolean;trial:boolean;created:number;endingBalance:number|null};
export type SubscriptionFact={id:string;customer:string;status:string;trialStart:number|null;trialEnd:number|null;cancelAt:number|null;cancelAtPeriodEnd:boolean;endedAt:number|null};
export type BillingState={subscription:string;customer:string;status:string;trialUntil:number|null;paidUntil:number|null;graceUntil:number|null;accessUntil:number|null;accessKind:'trial'|'paid'|'payment_grace'|'expired';cancelAt:number|null;cancelAtPeriodEnd:boolean;deferredCents:number;attention:boolean};
const future=(v:number|null,now:number)=>v!==null&&Number.isFinite(v)&&v>now;
export function projectBilling(sub:SubscriptionFact,invoices:InvoiceFact[],now:number):BillingState{
 const own=invoices.filter(i=>i.subscription===sub.id);
 const paid=own.filter(i=>!i.trial&&i.status==='paid'&&i.remaining===0&&i.until>i.from&&i.from<=now);
 const paidUntil=paid.length?Math.max(...paid.map(i=>i.until)):null;
 const failed=own.filter(i=>i.status==='open'&&i.remaining>0&&i.failedAt!==null&&i.from<=now);
 const graceUntil=failed.length?Math.min(...failed.map(i=>i.failedAt!+PAYMENT_GRACE_SECONDS)):null;
 const trialUntil=sub.status==='trialing'&&sub.trialStart!==null&&sub.trialStart<=now?sub.trialEnd:null;
 // Stripe may leave status active after payment failure. Never infer payment from status.
 const candidates:Array<{until:number|null;kind:BillingState['accessKind']}>=[];
 if(!['incomplete','incomplete_expired','paused'].includes(sub.status)){
  candidates.push({until:paidUntil,kind:'paid'});
  if(sub.status!=='canceled')candidates.push({until:trialUntil,kind:'trial'},{until:graceUntil,kind:'payment_grace'});
 }
 const selected=candidates.filter(x=>future(x.until,now)).sort((a,b)=>b.until!-a.until!)[0];
 return {subscription:sub.id,customer:sub.customer,status:sub.status,trialUntil,paidUntil,graceUntil,
  accessUntil:selected?.until||null,accessKind:selected?.kind||'expired',cancelAt:sub.cancelAt,cancelAtPeriodEnd:sub.cancelAtPeriodEnd,
  deferredCents:Math.max(0,own.filter(i=>i.status==='paid'&&i.endingBalance!==null).sort((a,b)=>b.created-a.created||b.id.localeCompare(a.id))[0]?.endingBalance||0),attention:own.some(i=>['uncollectible'].includes(i.status))};
}
export function creationPlan(now:number,pilot:boolean,trialUsed:boolean){
 const end=pilot&&now<PILOT_GRACE_END?PILOT_GRACE_END:!pilot&&!trialUsed?now+7*86400:null;
 const after=new Date((end||now)*1000);
 // 06:00 UTC always remains the 1st in America/Chicago (00:00 CST / 01:00 CDT).
 let anchor=Date.UTC(after.getUTCFullYear(),after.getUTCMonth(),1,6)/1000;
 if(anchor<(end||now))anchor=Date.UTC(after.getUTCFullYear(),after.getUTCMonth()+1,1,6)/1000;
 return {trial_end:end,billing_cycle_anchor:anchor,trial_start:end?now:null};
}
export function objectId(value:unknown):string|null{return typeof value==='string'?value:value&&typeof value==='object'&&'id' in value?String(value.id):null;}
export function normalizeSubscription(s:any,live=false):SubscriptionFact{
 const customer=objectId(s.customer);if(!customer||s.livemode!==live)throw Error('Invalid subscription environment');
 return {id:s.id,customer,status:s.status,trialStart:s.trial_start||null,trialEnd:s.trial_end||null,cancelAt:s.cancel_at||null,cancelAtPeriodEnd:s.cancel_at_period_end===true,endedAt:s.ended_at||null};
}
export function normalizeInvoice(i:any,subscription:string,existingFailedAt:number|null,eventFailureAt:number|null,trialEnd:number|null=null,live=false):InvoiceFact|null{
 if(i.livemode!==live||objectId(i.parent?.subscription_details?.subscription)!==subscription)return null;
 const lines=(i.lines?.data||[]).filter((l:any)=>objectId(l.parent?.subscription_item_details?.subscription)===subscription&&l.amount>=0&&l.period?.end>l.period?.start);
 if(!lines.length)return null;
 const failed=i.status==='open'&&i.amount_remaining>0&&(i.attempt_count>0||eventFailureAt!==null);
 const times=[existingFailedAt,eventFailureAt,failed?(i.status_transitions?.finalized_at||i.created):null].filter((x):x is number=>typeof x==='number'&&Number.isFinite(x));
 return {id:i.id,subscription,status:i.status,remaining:i.amount_remaining,total:i.total,collected:i.amount_paid,
  from:Math.min(...lines.map((l:any)=>l.period.start)),until:Math.max(...lines.map((l:any)=>l.period.end)),
  failedAt:failed&&times.length?Math.min(...times):existingFailedAt,
  deferred:i.status==='paid'&&i.amount_remaining===0&&i.total>0&&i.amount_paid===0&&i.ending_balance>i.starting_balance,
  trial:i.total===0&&trialEnd!==null&&lines.every((l:any)=>l.period.end<=trialEnd),created:i.created,endingBalance:typeof i.ending_balance==='number'?i.ending_balance:null};
}
