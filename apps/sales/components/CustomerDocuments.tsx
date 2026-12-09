import Link from 'next/link';import {quoteSummaries} from '@/lib/quote-list';import {allRows} from '@/lib/collections';import {money,centralTime} from '@/lib/quote-format.mjs';import QuoteCards from './QuoteCards';
export default async function CustomerDocuments({supabase,organization,staff}:{supabase:any;organization:string;staff:boolean}){
 const [quotes,agreements]=await Promise.all([
  quoteSummaries(supabase,{organization}),
  allRows<any>((f,t)=>supabase.from('sales_agreements').select('id,snapshot,signature_on,created_at,is_test').eq('organization_id',organization).order('created_at',{ascending:false}).order('id').range(f,t)),
 ]);
 const statuses=['draft','sent','accepted','withdrawn'];const labels:Record<string,string>={draft:'Draft',sent:'Sent',accepted:'Accepted / signed',withdrawn:'Withdrawn'};
 return <section aria-label="Customer quotes and agreements"><h2>Quotes &amp; agreements</h2>
  <div className="card"><p><strong>{quotes.length} {quotes.length===1?'quote':'quotes'} · {agreements.length} signed {agreements.length===1?'agreement':'agreements'}</strong></p>
   <div className="row">{statuses.map(status=>{const count=quotes.filter(q=>q.status===status).length;return count>0?<span className={'badge quote-status status-'+status} key={status}>{labels[status]}: {count}</span>:null;})}{staff&&quotes.some(q=>q.archived_at)&&<span className="badge">Archived: {quotes.filter(q=>q.archived_at).length}</span>}</div>
   <p><a href="#customer-quotes">Quotes</a> · <a href="#customer-agreements">Agreements</a></p>
  </div>
  <h3 id="customer-quotes">Quotes — all statuses{staff?' (including archived)':''}</h3>
  <QuoteCards quotes={quotes} staff={staff}/>{!quotes.length&&<p>No quotes available for this customer.</p>}
  <h3 id="customer-agreements">Signed agreements</h3>
  <div className="grid">{agreements.map(a=><article className="card" key={a.id}><h4><Link href={'/agreements/'+a.id}>{a.snapshot.title||'Agreement '+a.id.slice(0,8)}</Link></h4><p><span className="badge status-accepted">Signed</span>{a.is_test&&' · TEST'} · {a.signature_on}</p><p>{money(a.snapshot.total_cents)} · quote version {a.snapshot.version}</p><p className="muted">Recorded {centralTime(a.created_at)}</p><p><Link href={'/agreements/'+a.id}>View signed agreement</Link> · <Link href={'/billing?agreement='+a.id}>Invoices, payments &amp; receipts</Link></p></article>)}</div>
  {!agreements.length&&<p>No signed agreements for this customer.</p>}
 </section>;
}
