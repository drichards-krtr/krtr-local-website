import Link from 'next/link';import {notFound,redirect} from 'next/navigation';
import {requireSalesIdentity} from '@/lib/auth';import {configuredPaymentProvider} from '@/lib/payments/provider';import {paymentService} from '@/lib/payments/server';import {createSalesAdminClient} from '@/lib/admin';import {syncChamberCoverage} from '@/lib/chamber-commerce';
export default async function StripeReturn({searchParams}:{searchParams:Promise<{attempt?:string;session_id?:string}>}){
 const params=await searchParams;const {supabase}=await requireSalesIdentity();if(!/^[a-f0-9-]{36}$/i.test(params.attempt||''))notFound();const {data:attempt}=await supabase.from('sales_stripe_attempts').select('id,invoice_id,is_test,session_id').eq('id',params.attempt!).single();if(!attempt)notFound();
 const {data:invoice}=await supabase.from('sales_invoices').select('id,agreement_id,collected_cents,payment_review_required,inventory_status').eq('id',attempt.invoice_id).single();if(!invoice)notFound();let confirmed=false,problem=false;
 try{
  if(attempt.session_id&&attempt.session_id!==params.session_id)throw new Error();const provider=await configuredPaymentProvider(attempt.is_test?'test':'live',supabase);await paymentService(provider,supabase).reconcile(invoice.id);
  const {data:latest}=await supabase.from('sales_stripe_attempts').select('session_id,state').eq('id',attempt.id).single();if(!latest||latest.session_id!==params.session_id)throw new Error();const {error}=await createSalesAdminClient().from('sales_stripe_attempts').update({return_verified_at:new Date().toISOString()}).eq('id',attempt.id);if(error)throw error;confirmed=latest.state==='paid';await syncChamberCoverage();
 }catch{problem=true;}
 // Only an owned, verified payment fact can open a receipt. Query parameters
 // alone never prove payment, and delayed methods retain the pending screen.
 const {data:paid}=await supabase.from('sales_stripe_attempts').select('state,session_id,payment_intent_id').eq('id',attempt.id).single();
 if(paid?.state==='paid'&&paid.session_id===params.session_id&&paid.payment_intent_id){
  // Customers can read their receipts, but internal provider events stay private.
  // Resolve only the event belonging to the already-owned invoice and attempt.
  const {data:event}=await createSalesAdminClient().from('sales_payment_events').select('id').eq('invoice_id',invoice.id).eq('transaction_ref',paid.payment_intent_id).eq('kind','captured').in('provider',['stripe','test_stripe']).maybeSingle();
  const {data:receipt}=event?await supabase.from('sales_receipts').select('id').eq('invoice_id',invoice.id).eq('payment_event_id',event.id).maybeSingle():{data:null};
  if(receipt)redirect('/billing/receipts/'+receipt.id);
 }
 const {data:current}=await supabase.from('sales_invoices').select('payment_review_required,inventory_status').eq('id',invoice.id).single();
 return <><h1>{attempt.is_test?'TEST · ':''}Payment status</h1>{confirmed?<p>Stripe confirms the payment. The invoice and receipt records have been updated.</p>:<p>{problem?'Stripe confirmation could not be completed yet. Use Check payment status from your invoice; the scheduled verification worker will also retry.':'Payment has been submitted but cleared funds are not yet confirmed. Please check the invoice before making another payment.'}</p>}{(current?.payment_review_required||current?.inventory_status==='payment_conflict')&&<p className="notice">Payment was recorded, but the booking needs manager review. Inventory was not automatically restored; contact your salesperson about valid dates or a remedy.</p>}<p>Production and artwork requirements still apply. This return page never extends the signed term or the payment deadline.</p><div className="row"><Link href={'/billing/invoices/'+invoice.id}>Open invoice &amp; receipts</Link><Link href={'/payments/return?attempt='+encodeURIComponent(attempt.id)+'&session_id='+encodeURIComponent(params.session_id||'')}>Check again</Link></div></>;
}
