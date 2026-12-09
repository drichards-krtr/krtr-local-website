import Link from 'next/link';import {money,centralTime} from '@/lib/quote-format.mjs';import QuoteArchiveControl from './QuoteArchiveControl';
export default function QuoteCards({quotes,staff=false}:{quotes:any[];staff?:boolean}){
 return <div className="grid">{quotes.map(q=><section className="card" key={q.id}>
  <h3><Link href={'/quotes/'+q.id}>{q.company_name} · {q.content.custom_work?q.content.title||'Custom-work proposal':'Quote '+q.id.slice(0,8)}</Link></h3>
  <p className="row"><span className={'badge quote-status status-'+q.status}>{q.status_label}</span>{staff&&q.archived_at&&<span className="badge">Archived</span>}{q.is_test&&<span className="badge">TEST</span>}</p>
  <p>Version {q.version} · {money(q.content.total_cents)}<br/><span className="muted">Saved {centralTime(q.version_created_at)}</span></p>
  {!q.content.custom_work&&<p>{(q.content.lines||[]).map((l:any)=>l.product_code).filter(Boolean).join(', ')}</p>}
  <p><Link href={'/customers/'+q.organization_id}>Customer record</Link> · <Link href={'/quotes/'+q.id}>View quote</Link></p>
  {staff&&<QuoteArchiveControl id={q.id} archived={!!q.archived_at}/>}
 </section>)}</div>;
}
