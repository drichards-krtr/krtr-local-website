import Link from "next/link";
import {allRows} from "@/lib/collections";
import {money,centralTime} from "@/lib/quote-format.mjs";
import AgreementTerms from "./AgreementTerms";
import PrintButton from "./PrintButton";
export default async function ChamberAgreement({agreement:a,supabase}:{agreement:any;supabase:any}){
 const annual=a.snapshot.billing_mode==='chamber_annual';
 const invoices=await allRows<any>((f,t)=>supabase.from('sales_invoices').select('*').eq('agreement_id',a.id).in('invoice_kind',['chamber_month','chamber_annual']).order('billing_month').range(f,t));
 const receipts=invoices.length?await allRows<any>((f,t)=>supabase.from('sales_receipts').select('*').in('invoice_id',invoices.map(i=>i.id)).order('occurred_at').order('id').range(f,t)):[];
 let paperUrl:string|undefined;
 if(a.snapshot.paper_signature_ref){const {data}=await supabase.storage.from('sales-agreements').createSignedUrl(a.snapshot.paper_signature_ref,120);paperUrl=data?.signedUrl;}
 return <><h1>{a.snapshot.organization_name} · Chamber agreement</h1>{a.is_test&&<p className="notice">TEST · No production coverage, real money owed or commission payout.</p>}<PrintButton/><p>Signed by {a.signed_name} on {a.signature_on} · version {a.snapshot.version}</p><p>{a.consent_text}</p>{paperUrl&&<p><a href={paperUrl}>View private signed paper copy</a></p>}<p><Link href="/chamber-sales">Chamber sales &amp; billing status</Link> · <Link href="/finance">Check receipt and clearance</Link></p><p>{annual?'Billing: one annual invoice. Signature and full cleared annual payment enable coverage through the fixed term.':'Billing: twelve monthly invoices. Payment is due before the first of each month; the current and initial months must be cleared.'} Late clearance resumes service within the original term. Owner goodwill does not record payment.</p>
 {invoices.map(i=><section className="card" key={i.id}><h2>{i.invoice_kind==='chamber_annual'?'Annual invoice':i.billing_month?.slice(0,7)} · {i.is_test?'TEST':'KRTR'}-{Math.abs(Number(i.invoice_number))}</h2><p>Advertising {money(i.advertising_cents)} · tax {money(i.tax_cents)} · total {money(i.total_cents)}</p><p>Clearance deadline {centralTime(i.due_at)} · collected {money(i.collected_cents)} · refunded {money(i.refunded_cents)}</p><p>{i.payment_review_required?'Payment requires manager review':i.collected_cents===i.total_cents&&i.refunded_cents===0?'Cleared':'Not cleared'}</p>{receipts.filter(r=>r.invoice_id===i.id).map(r=><p key={r.id}>{r.kind}: {money(r.amount_cents)} · {r.method} · {centralTime(r.occurred_at)} · receipt {r.id}</p>)}<button disabled>Card payment · Stripe setup pending</button></section>)}
 <AgreementTerms content={a.snapshot}/></>;
}
