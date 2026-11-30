import Link from 'next/link';
import {customerWorkspace} from '@/lib/customer-workspace';
export default async function CustomerDashboard(){
 const {active,quotes,invoices,links}=await customerWorkspace();
 return <><h1>Your advertising</h1><p>Manage your campaigns, review quotes, and find your payment documents.</p><div className="grid">
 <section className="card"><h2>Invoices &amp; receipts</h2><p>View amounts due, pay an invoice, or print a receipt.</p><Link className="button-link" href="/billing">Open billing</Link></section>
 {quotes.length>0&&<section className="card"><h2>Quotes to review</h2><p>{quotes.length} shared {quotes.length===1?'quote':'quotes'} ready to review.</p><Link href="/quotes">Review quotes</Link></section>}
 {links.filter(l=>!['/dashboard','/billing','/quotes','/customers','/campaigns'].includes(l.href)).map(l=><section className="card" key={l.href}><h2><Link href={l.href}>{l.label}</Link></h2><p>View your current and upcoming advertising.</p></section>)}</div>
 <h2>Current &amp; upcoming campaigns</h2>{active.length?active.map((a:any)=><section className="card" key={a.id}><h3>{a.snapshot.organization_name}{a.is_test?' · TEST':''}</h3><p>{a.snapshot.lines.map((l:any)=>`${l.start_date} through ${l.end_date}`).filter((v:string,i:number,all:string[])=>all.indexOf(v)===i).join(' · ')}</p><div className="row"><Link href={'/campaigns/'+a.id}>View campaign</Link><Link href={'/agreements/'+a.id}>Signed agreement</Link><Link href={'/billing?agreement='+a.id}>Invoices &amp; receipts</Link></div></section>):<p>No current campaigns. Your past invoices, receipts and agreements remain in <Link href="/billing">Billing</Link>.</p>}
 {invoices.length===0&&<p>No invoices have been issued yet.</p>}</>;
}
