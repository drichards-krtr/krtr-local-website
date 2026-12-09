import Stripe from 'stripe';
import {createHash,randomUUID} from 'node:crypto';
import {BILLING_TERMS_VERSION,creationPlan,normalizeInvoice,normalizeSubscription,objectId,projectBilling,type InvoiceFact} from './billingState';
import type {BillingAccount,BillingRepository,BillingEvent} from './billingRepository';
import {stripeLink,type BillingQuote,type BillingView} from './billingPresentation';
import {invoiceAuthentication} from './billingAuthentication';
export class BillingActionError extends Error{}
export type BillingConfig={account:string;price:string;origin:string;enabled:boolean;portal?:string;mode?:'sandbox'|'live';taxCode?:string};
export class BillingGateway{
 private verified:Promise<void>|undefined;
 private get live(){return this.conf.mode==='live';}
 private get mode(){return this.conf.mode||'sandbox';}
 constructor(private stripe:Stripe,private repo:BillingRepository,private conf:BillingConfig,private clock=()=>Math.floor(Date.now()/1000)){}
 private async verify(){
  if(!this.verified)this.verified=(async()=>{
   const account=await this.stripe.accounts.retrieve(this.conf.account);
   if(account.id!==this.conf.account)throw Error('Unexpected billing account');
   const p=await this.stripe.prices.retrieve(this.conf.price,{expand:['product']});
   if(p.livemode!==this.live||p.currency!=='usd'||p.unit_amount!==500||p.recurring?.interval!=='month'||p.recurring.interval_count!==1)throw Error('Unexpected billing price');
   if(this.live){
    if(p.tax_behavior!=='exclusive'||typeof p.product!=='object'||!('tax_code' in p.product)||!this.conf.taxCode||objectId(p.product.tax_code)!==this.conf.taxCode)throw Error('Tax-exclusive price and approved product tax code required');
   }
  })().catch(e=>{this.verified=undefined;throw e;});
  return this.verified;
 }
 private async verifyTax(){if(!this.live)return;const settings=await this.stripe.tax.settings.retrieve();const registrations=await this.stripe.tax.registrations.list({status:'active',limit:100});if(settings.status!=='active'||!registrations.data.some(r=>r.country==='US'&&r.country_options?.us?.state==='IA'))throw Error('Active Iowa tax collection setup required');}
 private locationFingerprint(c:Stripe.Customer){return createHash('sha256').update(JSON.stringify([c.address,c.tax_exempt])).digest('hex');}
 private async preview(customer:string,first:number,anchor:number){return this.stripe.invoices.createPreview({customer,...(this.live?{automatic_tax:{enabled:true}}:{}),subscription_details:{items:[{price:this.conf.price}],start_date:first,billing_mode:{type:'flexible'},...(anchor>first?{billing_cycle_anchor:{type:'timestamp',timestamp:anchor}}:{})}});}
 private async locked<T>(member:string,run:(a:BillingAccount)=>Promise<T>){
  await this.verify();const a=await this.repo.lock(member);
  try{if(a.mode!==this.mode)throw Error('Billing ledger environment mismatch');return await run(a);}catch(e){
   await this.repo.commit(a,{last_error:'Billing operation needs retry or reconciliation',...((e as Error).message==='Billing request requires reconciliation'?{phase:'review'}:{})}).catch(()=>{});
   throw e;
  }finally{await this.repo.release(a);}
 }
 private idempotency(a:BillingAccount,step:string){
  // Stripe retains idempotency for 24h. Uncertain older writes require reconciliation.
  if(this.clock()-Date.parse(a.attempt_started_at)/1000>23*3600)throw Error('Billing request requires reconciliation');
  return {idempotencyKey:'mykrtr/'+this.mode+'/' +a.member_id+'/'+a.attempt_id+'/'+step};
 }
 private async customer(a:BillingAccount,verifiedEmail?:string){
  if(a.customer_id)return a;
  const c=await this.stripe.customers.create({description:'My KRTR Local '+this.mode+' member '+a.member_id,...(verifiedEmail?{email:verifiedEmail}:{})},this.idempotency(a,'customer'));
  if(c.livemode!==this.live)throw Error('Unexpected customer environment');
  return this.repo.commit(a,{customer_id:c.id});
 }
 async start(member:string,terms:string,verifiedEmail?:string){
  if(!this.conf.enabled)throw Error('Checkout is disabled');await this.verifyTax();
  if(terms!==BILLING_TERMS_VERSION)throw Error('Current recurring-payment agreement required');
  return this.locked(member,async a=>{
   a=await this.customer(a,verifiedEmail);
   if(a.subscription_id){
    const s=await this.stripe.subscriptions.retrieve(a.subscription_id);
    if(!['canceled','incomplete_expired'].includes(s.status)||s.status==='canceled'&&s.items.data.some(i=>i.current_period_end>this.clock()))throw Error('Manage the existing subscription instead');
    a=await this.repo.commit(a,{subscription_id:null,session_id:null,phase:'new',creation:null,quote:null,confirmed_at:null,confirmed_quote_id:null,attempt_id:randomUUID(),attempt_started_at:new Date(this.clock()*1000).toISOString()});
   }
   if(a.phase==='review'||a.phase==='creating')throw Error('Existing billing operation requires reconciliation');
   if(a.session_id){
    const s=await this.stripe.checkout.sessions.retrieve(a.session_id);
    if(s.status==='open'&&s.expires_at>this.clock())return {url:s.url,session:s.id};
    if(s.status==='complete'){await this.completeLocked(a,s.id);return {url:null,session:s.id};}
    a=await this.repo.commit(a,{session_id:null,phase:'new',creation:null,quote:null,confirmed_at:null,confirmed_quote_id:null,attempt_id:randomUUID(),attempt_started_at:new Date(this.clock()*1000).toISOString()});
   }
   a=await this.repo.commit(a,{terms_version:terms,agreed_at:new Date(this.clock()*1000).toISOString(),phase:'setup'});
   const s=await this.stripe.checkout.sessions.create({mode:'setup',currency:'usd',customer:a.customer_id!,
    ...(this.live?{billing_address_collection:'required' as const,customer_update:{address:'auto' as const}}:{}),
    integration_identifier:'hosted_web_mykrtrop',success_url:this.conf.origin+'/my-krtr/billing?setup=complete',cancel_url:this.conf.origin+'/my-krtr/billing?setup=cancelled',
    custom_text:{submit:{message:'Save a payment method, then return to review the exact offer. Saving here does not start a subscription.'}},
    expires_at:this.clock()+1800},this.idempotency(a,'setup'));
   if(s.livemode!==this.live)throw Error('Unexpected checkout environment');
   await this.repo.commit(a,{session_id:s.id});return {url:s.url,session:s.id};
  });
 }
 private async completeLocked(a:BillingAccount,sessionId:string){
  if(a.session_id!==sessionId||a.terms_version!==BILLING_TERMS_VERSION)throw Error('Setup ownership/agreement mismatch');
  if(a.subscription_id)return this.syncLocked(a);
  const s=await this.stripe.checkout.sessions.retrieve(sessionId,{expand:['setup_intent']});
  const si=s.setup_intent as Stripe.SetupIntent|null;
  if(s.livemode!==this.live||s.mode!=='setup'||s.status!=='complete'||objectId(s.customer)!==a.customer_id||!si||si.status!=='succeeded'||objectId(si.customer)!==a.customer_id||si.livemode!==this.live)throw Error('Verified payment setup required');
  if(!objectId(si.payment_method))throw Error('Payment method required');
  // Setup and webhook replay must never subscribe a customer before final review.
  if(a.phase!=='creating')await this.repo.commit(a,{phase:'ready'});
  if(a.phase==='creating'&&a.confirmed_quote_id)return this.subscribeLocked(a);
  return null;
 }
 private async subscribeLocked(a:BillingAccount){
  if(!this.conf.enabled)throw new BillingActionError('Confirmation is held while checkout is paused. Contact support for reconciliation.');
  if(!a.confirmed_at||!a.confirmed_quote_id||!a.creation)throw Error('Explicit offer confirmation required');
  const sub=await this.stripe.subscriptions.create(a.creation as Stripe.SubscriptionCreateParams,this.idempotency(a,'subscription/'+a.confirmed_quote_id));
  if(sub.livemode!==this.live||objectId(sub.customer)!==a.customer_id)throw Error('Invalid subscription response');
  a=await this.repo.commit(a,{subscription_id:sub.id,phase:'subscribed'});
  return this.syncLocked(a);
 }
 async quote(member:string){await this.verifyTax();return this.locked(member,async a=>{
  if(a.subscription_id||!a.session_id)throw new BillingActionError('Save a payment method before reviewing your offer.');
  await this.completeLocked(a,a.session_id);a=(await this.repo.account(member))!;
  if(a.phase!=='ready')throw new BillingActionError('Subscription confirmation is processing. Refresh your status.');
  const session=await this.stripe.checkout.sessions.retrieve(a.session_id!,{expand:['setup_intent']});
  const si=session.setup_intent as Stripe.SetupIntent;
  const m=await this.repo.member(member),start=this.clock(),plan=creationPlan(start,!!m.trial_registered_at,!!a.trial_used_at),first=plan.trial_end||start;
  const customer=await this.stripe.customers.retrieve(a.customer_id!);if(customer.deleted||customer.livemode!==this.live)throw Error('Invalid customer');
  if(plan.trial_end&&customer.balance>0)throw new BillingActionError('Resolve the outstanding billing balance before starting a new complimentary period.');
  const preview=await this.preview(a.customer_id!,first,plan.billing_cycle_anchor);
  if(this.live&&preview.automatic_tax.status!=='complete')throw new BillingActionError('A valid billing address is required to calculate sales tax. Update your billing details and refresh the offer.');
  const due=Math.max(0,preview.amount_due),renewal=plan.billing_cycle_anchor>first?plan.billing_cycle_anchor:Date.UTC(new Date(first*1000).getUTCFullYear(),new Date(first*1000).getUTCMonth()+1,1,6)/1000;
  const q:BillingQuote={id:randomUUID(),created:start,expires:start+300,starts:start,trialEnds:plan.trial_end,firstPaymentAt:first,firstPeriodEnds:plan.billing_cycle_anchor>first?plan.billing_cycle_anchor:renewal,
   subtotal:preview.subtotal,tax:(preview.total_taxes||[]).reduce((sum,t)=>sum+t.amount,0),automaticTax:this.live,invoiceTotal:preview.total,amountDue:due,amountToCollect:due>=50?due:0,carryForward:due>0&&due<50?due:0,previousBalance:customer.balance,renewalAt:renewal,currency:'usd',monthlyAmount:500};
  const parameters:Stripe.SubscriptionCreateParams={customer:a.customer_id!,default_payment_method:objectId(si.payment_method)!,items:[{price:this.conf.price}],billing_mode:{type:'flexible'},
   proration_behavior:'create_prorations',payment_behavior:'default_incomplete',backdate_start_date:start,...(this.live?{automatic_tax:{enabled:true}}:{}),
   ...(plan.billing_cycle_anchor>start?{billing_cycle_anchor:plan.billing_cycle_anchor}:{}),...(plan.trial_end?{trial_end:plan.trial_end}:{})};
  await this.repo.commit(a,{quote:{...q,parameters,locationFingerprint:this.live?this.locationFingerprint(customer):null}});return q;
 });}
 private publicQuote(q:any):BillingQuote{const {parameters,locationFingerprint,...safe}=q;return safe;}
 async confirm(member:string,quoteId:string,terms:string){
  if(!this.conf.enabled)throw Error('Checkout is disabled');await this.verifyTax();
  if(terms!==BILLING_TERMS_VERSION)throw new BillingActionError('Please accept the current subscription terms.');
  return this.locked(member,async a=>{
   if(a.subscription_id){if(a.confirmed_quote_id!==quoteId)throw new BillingActionError('A subscription already exists. Refresh your status.');return this.syncLocked(a);}
   if(a.phase==='creating'&&a.confirmed_quote_id===quoteId)return this.subscribeLocked(a);
   if(a.phase!=='ready'||a.quote?.id!==quoteId||a.quote.expires<=this.clock())throw new BillingActionError('This offer expired. Refresh the offer and review it again.');
   const c=await this.stripe.customers.retrieve(a.customer_id!);if(c.deleted||c.livemode!==this.live||c.balance!==a.quote.previousBalance)throw new BillingActionError('Your balance changed. Refresh the offer before confirming.');
   if(this.live){
    if(c.livemode!==true||this.locationFingerprint(c)!==a.quote.locationFingerprint)throw new BillingActionError('Billing address changed. Refresh the offer before confirming.');
    const preview=await this.preview(a.customer_id!,a.quote.firstPaymentAt,a.quote.renewalAt);if(preview.automatic_tax.status!=='complete'||preview.total!==a.quote.invoiceTotal||preview.amount_due!==a.quote.amountDue)throw new BillingActionError('Tax or invoice total changed. Refresh the offer before confirming.');
   }
   a=await this.repo.commit(a,{phase:'creating',creation:a.quote.parameters,confirmed_at:new Date(this.clock()*1000).toISOString(),confirmed_quote_id:quoteId,
    trial_used_at:a.quote.trialEnds?new Date(this.clock()*1000).toISOString():null});
   return this.subscribeLocked(a);
  });
 }
 async details(member:string):Promise<BillingView>{
  await this.verify();const a=await this.repo.account(member),invoices=[];
  if(a?.customer_id&&a.subscription_id){
   const list=await this.stripe.invoices.list({customer:a.customer_id,limit:10});
   for(const i of list.data){if(i.livemode!==this.live||objectId(i.customer)!==a.customer_id)throw Error('Invoice ownership/environment mismatch');invoices.push({id:i.id,status:i.status||'draft',total:i.total,paid:i.amount_paid,currency:i.currency,created:i.created,url:stripeLink(i.hosted_invoice_url)});}
  }
  return {mode:this.mode,phase:a?.phase||'new',state:a?.state||null,lastSyncedAt:a?.last_synced_at||null,hasCustomer:!!a?.customer_id,checkoutEnabled:this.conf.enabled,
   quote:a?.phase==='ready'&&a.quote?.expires>this.clock()?this.publicQuote(a.quote):null,invoices};
 }
 async reconcile(member:string,event?:BillingEvent){
  return this.locked(member,async a=>{
   if(!a.customer_id)return null;
   if(a.session_id&&!a.subscription_id){
    const s=await this.stripe.checkout.sessions.retrieve(a.session_id);
    if(s.status==='complete')return this.completeLocked(a,s.id);
   }
   return a.subscription_id?this.syncLocked(a,event):null;
  });
 }
 private async syncLocked(a:BillingAccount,event?:BillingEvent){
  const raw=await this.stripe.subscriptions.retrieve(a.subscription_id!);
  const sub=normalizeSubscription(raw,this.live);if(sub.id!==a.subscription_id||sub.customer!==a.customer_id)throw Error('Subscription ownership mismatch');
  if(raw.items.data.length!==1||raw.items.data[0].price.id!==this.conf.price||raw.items.data[0].quantity!==1)throw Error('Unexpected subscription plan; operator review required');
  const failures=await this.repo.failures(a.member_id),facts:InvoiceFact[]=[];
  // Exhaust pagination. Never silently truncate history and revoke valid paid coverage.
  for await(const i of this.stripe.invoices.list({subscription:sub.id,limit:100})){
   if(i.lines.has_more)throw Error('Expanded invoice lines require operator review');
   if(i.livemode!==this.live)throw Error('Invoice environment mismatch');
   const f=normalizeInvoice(i,sub.id,failures.get(i.id)||null,event&&event.object_id===i.id&&['invoice.payment_failed','invoice.payment_action_required'].includes(event.type)?event.event_created:null,sub.trialEnd,this.live);
   if(f){
    f.authentication=await invoiceAuthentication(this.stripe,i,a.customer_id!,this.live);
    if(f.authentication&&f.failedAt===null)f.failedAt=i.status_transitions.finalized_at||i.created;
    facts.push(f);
   }if(facts.length>5000)throw Error('Invoice history requires operator review');
  }
  const state=projectBilling(sub,facts,this.clock());
  await this.repo.commit(a,{state,last_synced_at:new Date(this.clock()*1000).toISOString(),last_error:null},facts);
  return state;
 }
 async portal(member:string){return this.locked(member,async a=>{
  if(!a.customer_id)throw Error('No billing account');
  if(!this.conf.portal)throw Error('Approved portal configuration required');
  const c=await this.stripe.billingPortal.configurations.retrieve(this.conf.portal);
  if(c.livemode!==this.live||!c.features.subscription_cancel.enabled||c.features.subscription_cancel.mode!=='at_period_end'||c.features.subscription_update.enabled||!c.features.payment_method_update.enabled||!c.features.invoice_history.enabled)throw Error('Portal policy mismatch');
  const s=await this.stripe.billingPortal.sessions.create({customer:a.customer_id,configuration:c.id,return_url:this.conf.origin+'/my-krtr'});return {url:s.url};
 });}
 async cancel(member:string){return this.locked(member,async a=>{
  if(!a.subscription_id)throw Error('No subscription');
  const s=await this.stripe.subscriptions.retrieve(a.subscription_id);
  if(objectId(s.customer)!==a.customer_id||s.livemode!==this.live)throw Error('Subscription ownership mismatch');
  if(s.status!=='canceled')await this.stripe.subscriptions.update(s.id,{cancel_at_period_end:true},{idempotencyKey:'mykrtr/'+this.mode+'/cancel/'+s.id+'/'+s.items.data[0]?.current_period_end});
  return this.syncLocked(a);
 });}
 async ingest(event:Stripe.Event){
  if(event.livemode!==this.live||event.account)throw Error('Unexpected event environment');
  const supported=['checkout.session.completed','checkout.session.async_payment_succeeded','customer.subscription.created','customer.subscription.updated','customer.subscription.deleted','invoice.paid','invoice.payment_failed','invoice.payment_action_required','invoice.finalized','invoice.voided','invoice.marked_uncollectible'];
  if(!supported.includes(event.type))return;
  const o=event.data.object as {id:string};await this.repo.enqueue({id:event.id,type:event.type,object:o.id,created:event.created});
 }
 async work(maxMs=40000){
  const deadline=Date.now()+maxMs;await this.verify();let processed=0,errors=0;
  for(const e of await this.repo.claim()){
   if(Date.now()>deadline)break;
   try{
    let customer:string|null=null;
    if(e.type.startsWith('checkout.'))customer=objectId((await this.stripe.checkout.sessions.retrieve(e.object_id)).customer);
    else if(e.type.startsWith('invoice.'))customer=objectId((await this.stripe.invoices.retrieve(e.object_id)).customer);
    else customer=objectId((await this.stripe.subscriptions.retrieve(e.object_id)).customer);
    const a=customer?await this.repo.byCustomer(customer):null;
    // Unmapped sandbox fixtures cannot activate any application account.
    if(a)await this.reconcile(a.member_id,e);
    await this.repo.finish(e);processed++;
   }catch{await this.repo.finish(e,true);errors++;}
  }
  for(const member of await this.repo.due()){
   if(Date.now()>deadline)break;
   try{await this.reconcile(member);}catch{errors++;}
  }
  return {processed,errors};
 }
}
