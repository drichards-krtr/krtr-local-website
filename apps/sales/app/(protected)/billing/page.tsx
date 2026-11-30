import Link from 'next/link';
import {requireSalesIdentity} from '@/lib/auth';
import {allRows} from '@/lib/collections';
import {money,centralTime} from '@/lib/quote-format.mjs';
export default async function Billing({searchParams}:{searchParams:Promise<{agreement?:string}>}){
 const {supabase,isSalesStaff,isProductionAgent}=await requireSalesIdentity();const p=await searchParams;
 const agreements=await allRows((f,t)=>{let q=supabase.from('sales_agreements').select('id,snapshot,is_test').order('created_at',{ascending:false}).order('id');if((isSalesStaff||isProductionAgent)&&!p.agreement)q=q.eq('is_test',false);if(p.agreement)q=q.eq('id',p.agreement);return q.range(f,t);});
 const ids=agreements.map(a=>a.id);
 const invoices=ids.length?await allRows((f,t)=>supabase.from('sales_invoices').select('*').in('agreement_id',ids).order('due_at').order('id').range(f,t)):[];
 const receipts=invoices.length?await allRows((f,t)=>supabase.from('sales_receipts').select('*').in('invoice_id',invoices.map(i=>i.id)).order('occurred_at',{ascending:false}).order('id').range(f,t)):[];
 const balances=Object.fromEntries(await Promise.all(agreements.map(async a=>{const {data,error}=await supabase.rpc('sales_invoice_balances',{p_agreement:a.id});if(error)throw new Error('Invoice balances unavailable.');return [a.id,data];})));
 return <><h1>Invoices &amp; receipts</h1><p>Open a document to view it, pay an invoice, or print and save a PDF.</p>{p.agreement&&<p><Link href="/billing">All billing documents</Link></p>}{!agreements.length&&<p>No invoices or receipts are available yet.</p>}
 {agreements.map(a=><section className="card" key={a.id}><h2>{a.snapshot.organization_name}{a.is_test?' · TEST':''}</h2><p><Link href={'/agreements/'+a.id}>View signed agreement</Link></p>{invoices.filter(i=>i.agreement_id===a.id).map(i=>{const b=balances[a.id]?.find((x:any)=>x.invoice_id===i.id);return <div className="history" key={i.id}><h3><Link href={'/billing/invoices/'+i.id}>Invoice {i.is_test?'TEST':'KRTR'}-{Math.abs(Number(i.invoice_number))}</Link></h3><p>{i.billing_month?'Billing month '+i.billing_month.slice(0,7)+' · ':''}Total {money(i.total_cents)} · Amount due {money(b?.amount_due_cents)} · Due {centralTime(i.due_at)}</p>{i.payment_review_required&&<p className="notice">Payment needs review. Contact your sales representative.</p>}<p><Link href={'/billing/invoices/'+i.id}>View / pay / print invoice</Link></p>{receipts.filter(r=>r.invoice_id===i.id).map(r=><p key={r.id}><Link href={'/billing/receipts/'+r.id}>{r.kind==='refund'?'Refund receipt':'Payment receipt'} · {money(r.amount_cents)} · {centralTime(r.occurred_at)}</Link></p>)}</div>;})}</section>)}</>;
}
