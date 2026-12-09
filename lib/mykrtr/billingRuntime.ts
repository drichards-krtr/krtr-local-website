import 'server-only';
import Stripe from 'stripe';
import {createServiceClient} from '../supabase/admin';
import {BillingGateway} from './billingGateway';
import {SupabaseBillingRepository} from './billingRepository';
import {memberOrigin} from './origin';
export function billingConfigured(){return process.env.MYKRTR_BILLING_SANDBOX_ENABLED==='true';}
export function billingRuntime(){
 if(!billingConfigured())throw Error('Sandbox billing is disabled');
 const key=process.env.MYKRTR_STRIPE_SANDBOX_KEY||'',account=process.env.MYKRTR_STRIPE_SANDBOX_ACCOUNT||'',price=process.env.MYKRTR_STRIPE_SANDBOX_PRICE||'';
 if(!/^[sr]k_test_/.test(key)||!account.startsWith('acct_')||!price.startsWith('price_'))throw Error('Sandbox billing configuration required');
 const stripe=new Stripe(key,{apiVersion:'2026-11-18.endive',maxNetworkRetries:1,timeout:6000});
 const repo=new SupabaseBillingRepository(createServiceClient());
 const gateway=new BillingGateway(stripe,repo,{account,price,origin:memberOrigin(),enabled:process.env.MYKRTR_BILLING_SANDBOX_CHECKOUT_ENABLED==='true',portal:process.env.MYKRTR_STRIPE_SANDBOX_PORTAL});
 return {stripe,repo,gateway};
}
export function sandboxUserAllowed(user:string){return (process.env.MYKRTR_BILLING_SANDBOX_USERS||'').split(',').map(x=>x.trim()).filter(Boolean).includes(user);}
export function liveBillingConfigured(){return process.env.MYKRTR_LIVE_BILLING_ENABLED==='true';}
export async function publicCheckoutOpen(){
 if(!liveBillingConfigured()||process.env.MYKRTR_LIVE_CHECKOUT_ENABLED!=='true')return false;
 const {data,error}=await createServiceClient().rpc('mykrtr_checkout_open');return !error&&data===true;
}
export async function liveBillingRuntime(){
 if(!liveBillingConfigured())throw Error('Live billing is disabled');
 const key=process.env.MYKRTR_STRIPE_LIVE_KEY||'',account=process.env.MYKRTR_STRIPE_LIVE_ACCOUNT||'',price=process.env.MYKRTR_STRIPE_LIVE_PRICE||'';
 if(!/^rk_live_/.test(key)||!account.startsWith('acct_')||!price.startsWith('price_'))throw Error('Restricted live billing configuration required');
 const db=createServiceClient(),stripe=new Stripe(key,{apiVersion:'2026-11-18.endive',maxNetworkRetries:1,timeout:6000}),repo=new SupabaseBillingRepository(db,'live');
 const gateway=new BillingGateway(stripe,repo,{mode:'live',account,price,taxCode:'txcd_10701411',origin:memberOrigin(),enabled:await publicCheckoutOpen(),portal:process.env.MYKRTR_STRIPE_LIVE_PORTAL});
 return {stripe,repo,gateway};
}
export async function billingServiceFor(user:string,member:string){
 if(liveBillingConfigured()){
  const repo=new SupabaseBillingRepository(createServiceClient(),'live');
  // Existing subscribers retain billing/cancellation controls during a checkout hold.
  if(await publicCheckoutOpen()||await repo.account(member))return {mode:'live' as const,...await liveBillingRuntime()};
 }
 return billingConfigured()&&sandboxUserAllowed(user)?{mode:'sandbox' as const,...billingRuntime()}:null;
}
