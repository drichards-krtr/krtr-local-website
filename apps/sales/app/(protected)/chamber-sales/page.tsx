import Link from "next/link";
import {requireSalesIdentity} from "@/lib/auth";
import {allRows} from "@/lib/collections";
import {money} from "@/lib/quote-format.mjs";
import {centralToday} from "@/lib/workflow.mjs";
export default async function ChamberSales(){
 const {supabase,isSalesStaff}=await requireSalesIdentity();
 const [contracts,agreements,invoices]=await Promise.all([
 allRows((a,b)=>supabase.from('sales_chamber_contracts').select('*').order('start_on').order('agreement_id').range(a,b)),
 allRows((a,b)=>supabase.from('sales_agreements').select('id,snapshot,organization_id').order('id').range(a,b)),
 allRows((a,b)=>supabase.from('sales_invoices').select('*').in('invoice_kind',['chamber_month','chamber_annual']).order('billing_month').order('id').range(a,b))]);
 const today=centralToday(),month=today.slice(0,7)+'-01';
 return <><h1>Chamber sales &amp; billing status</h1><p>$50 per month per district. Each agreement commits to twelve full calendar months; the proposal selects monthly or annual invoicing, and cleared collection earns commission. Goodwill is displayed in Chamber administration and does not make an unsigned prospect Won.</p>{isSalesStaff&&<p><Link href="/pipeline">Sales pipeline</Link> · <Link href="/quotes/new">Create Chamber quote</Link> · <Link href="/customers">Customer accounts</Link></p>}
 {contracts.map(c=>{const a=agreements.find(x=>x.id===c.agreement_id);const annual=a?.snapshot.billing_mode==='chamber_annual';const current=invoices.find(i=>i.agreement_id===c.agreement_id&&(annual?i.invoice_kind==='chamber_annual':i.billing_month===month));const initial=invoices.find(i=>i.agreement_id===c.agreement_id&&i.billing_month===c.start_on);const paid=(i:any)=>i&&i.collected_cents===i.total_cents&&i.refunded_cents===0&&!i.payment_review_required;const status=today<c.start_on?'Upcoming':today>c.end_on?'Term ended':paid(current)&&paid(initial)?(annual?'Annual invoice cleared':'Current month cleared'):'Payment required; any owner goodwill is shown in Chamber administration';return <section className="card" key={c.agreement_id}><h2><Link href={'/agreements/'+c.agreement_id}>{a?.snapshot.organization_name||'Chamber agreement'}</Link></h2>{c.is_test&&<p className="notice">TEST · Never activates production coverage.</p>}<p>{c.start_on} through {c.end_on} · {status}</p><p>Districts: {a?.snapshot.lines.map((l:any)=>l.district_key).join(', ')} · {annual?'Annual invoice':'Monthly invoice'} {money(annual?a?.snapshot.total_cents:a?.snapshot.monthly_total_cents)}</p><p>Renewal review before {c.end_on}. Renewal needs a new signed term.</p>{isSalesStaff&&<Link href={'/customers/'+a?.organization_id}>Customer and opportunities</Link>}</section>;})}{!contracts.length&&<p>No signed Chamber agreements in your scope. Start with a customer opportunity and a CH1 quote.</p>}</>;
}
