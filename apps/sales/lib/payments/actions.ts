'use server';
import {redirect} from 'next/navigation';import {revalidatePath} from 'next/cache';
import {requireSalesIdentity,requireSalesOwner} from '@/lib/auth';
import {createSalesAdminClient} from '@/lib/admin';import {getSalesSiteUrl} from '@/lib/env';
import {configuredPaymentProvider} from './provider';import {paymentService} from './server';
import {StripeFlowError} from './stripe-adapter.mjs';import {verifyStripeConnection,runStripeReconciliation} from './stripe-server';
import {syncChamberCoverage} from '@/lib/chamber-commerce';import {deliverAssetNotices} from '@/lib/asset-notices';
const value=(f:FormData,k:string)=>String(f.get(k)||'').trim();
function message(error:unknown){if(error instanceof StripeFlowError)return error.message;const detail=error as {type?:string;code?:string;param?:string;requestId?:string;statusCode?:number};if(detail?.type?.startsWith('Stripe'))console.error('Stripe request failed',{type:detail.type,code:detail.code,param:detail.param,requestId:detail.requestId,statusCode:detail.statusCode});if(detail?.statusCode===403||detail?.code==='permission_denied')return 'The saved Stripe key is missing a required permission. Your Sales administrator needs to update its permissions before checkout can open.';const text=error instanceof Error?error.message:'';return /^(Matching approved|Approved refund|The approved amount|Resolve the disputed|Stripe connection is not enabled|Refund exceeds)/.test(text)?text:'Stripe has not confirmed the request. Check the payment status before retrying.';}
function finish(path:string,error?:unknown):never{for(const p of [path,'/finance','/ledger','/dashboard','/operations'])revalidatePath(p);redirect(path+(path.includes('?')?'&':'?')+(error?'error='+encodeURIComponent(message(error)):'notice=saved'));}
export async function startStripeCheckout(form:FormData){const {supabase}=await requireSalesIdentity();const {data:invoice}=await supabase.from('sales_invoices').select('id,agreement_id,is_test').eq('id',value(form,'invoice_id')).single();if(!invoice)finish('/agreements',new StripeFlowError('Invoice unavailable.'));let url:string;
 try{const provider=await configuredPaymentProvider(invoice!.is_test?'test':'live',supabase);const session=await paymentService(provider,supabase).checkout(invoice!.id,getSalesSiteUrl());url=session.url;}catch(error){finish('/agreements/'+invoice!.agreement_id,error);}redirect(url!);
}
export async function reconcileStripePayment(form:FormData){const {supabase}=await requireSalesIdentity();const {data:invoice}=await supabase.from('sales_invoices').select('id,agreement_id,is_test').eq('id',value(form,'invoice_id')).single();if(!invoice)finish('/agreements',new StripeFlowError('Invoice unavailable.'));
 try{const provider=await configuredPaymentProvider(invoice!.is_test?'test':'live',supabase);await paymentService(provider,supabase).reconcile(invoice!.id);await syncChamberCoverage();await deliverAssetNotices();}catch(error){finish('/agreements/'+invoice!.agreement_id,error);}finish('/agreements/'+invoice!.agreement_id);
}
export async function issueStripeRefund(form:FormData){const {supabase}=await requireSalesIdentity();const {data:remedy}=await supabase.from('sales_refund_remedies').select('id,invoice_id,amount_cents').eq('id',value(form,'remedy_id')).single();if(!remedy)finish('/operations',new StripeFlowError('Refund remedy unavailable.'));const {data:invoice}=await supabase.from('sales_invoices').select('id,agreement_id,is_test,invoice_kind').eq('id',remedy!.invoice_id).single();if(!invoice)finish('/operations',new StripeFlowError('Invoice unavailable.'));const path=invoice!.invoice_kind==='custom_work'?'/agreements/'+invoice!.agreement_id:'/operations?agreement='+invoice!.agreement_id;
 if(form.get('confirm')!=='on')finish(path,new StripeFlowError('Confirm execution of this approved Stripe refund.'));
 try{const provider=await configuredPaymentProvider(invoice!.is_test?'test':'live',supabase);await paymentService(provider,supabase).refund(invoice!.id,Number(remedy!.amount_cents),remedy!.id);await syncChamberCoverage();await deliverAssetNotices();}catch(error){finish(path,error);}finish(path);
}
export async function configureStripe(form:FormData){const {supabase}=await requireSalesOwner();const mode=value(form,'mode');if(mode!=='test'&&mode!=='live')finish('/settings/payments',new StripeFlowError('Choose a configured payment environment.'));const intent=value(form,'intent');
 if(intent==='disable'){const {error}=await createSalesAdminClient().from('sales_stripe_accounts').update({enabled:false,updated_at:new Date().toISOString()}).eq('mode',mode);finish('/settings/payments',error);}
 try{
  const connection=await verifyStripeConnection(mode);
  if(intent==='enable'){
   if(!connection.webhookReady)throw new StripeFlowError('The Stripe webhook signing secret must be configured before checkout is enabled.');
   if(mode==='live'){if(form.get('confirm_live')!=='on')throw new StripeFlowError('Confirm that live customer payments will use real money.');const {data,error}=await supabase.rpc('sales_stripe_live_gate');if(error||!data)throw new StripeFlowError('Complete a sandbox Checkout payment, verified webhook and return-page verification before enabling live payments.');}
   const {error}=await createSalesAdminClient().from('sales_stripe_accounts').update({enabled:true,updated_at:new Date().toISOString()}).eq('mode',mode);if(error)throw error;
  }
 }catch(error){finish('/settings/payments',error);}finish('/settings/payments');
}
export async function retryStripeWork(){const {supabase}=await requireSalesOwner();try{const {error}=await supabase.rpc('sales_retry_stripe_events');if(error)throw error;await runStripeReconciliation();}catch(error){finish('/settings/payments',error);}finish('/settings/payments');}
