import Link from "next/link";
import {requireSalesIdentity} from "@/lib/auth";
import {quoteSummaries} from "@/lib/quote-list";
import QuoteCards from "@/components/QuoteCards";
import Notice from "@/components/Notice";
export default async function Quotes({searchParams}:{searchParams:Promise<{notice?:string;error?:string;status?:string;archive?:string;workspace?:string;q?:string}>}){
 const {supabase,isSalesStaff,isProductionAgent}=await requireSalesIdentity();
 const p=await searchParams;const workspace=isSalesStaff||isProductionAgent?(p.workspace==='test'?'test':p.workspace==='all'?'all':'live'):'all';
 const rows=await quoteSummaries(supabase,{workspace});const archive=isSalesStaff?(p.archive||'current'):'all';
 const filtered=rows.filter(q=>(!p.status||q.status===p.status)&&(archive==='all'||(archive==='archived'?!!q.archived_at:!q.archived_at))&&(!p.q||(q.company_name+' '+(q.content.title||'')+' '+q.id).toLowerCase().includes(p.q.toLowerCase())));
 return <><h1>Quotes</h1><Notice {...p}/>{isSalesStaff&&<><Link href="/quotes/new">Create catalogue quote</Link> · <Link href="/custom-work">Create custom-work proposal</Link></>}<p>Quotes do not reserve space. Availability is checked again when an agreement is signed.</p>
  <form className="card"><div className="grid"><label>Find customer or quote<input name="q" defaultValue={p.q}/></label><label>Status<select name="status" defaultValue={p.status||''}><option value="">All statuses</option><option value="draft">Draft</option><option value="sent">Sent</option><option value="accepted">Accepted / signed</option><option value="withdrawn">Withdrawn</option></select></label>{isSalesStaff&&<label>Archive<select name="archive" defaultValue={archive}><option value="current">Not archived</option><option value="archived">Archived</option><option value="all">All quotes</option></select></label>}{(isSalesStaff||isProductionAgent)&&<label>Workspace<select name="workspace" defaultValue={workspace}><option value="live">Live</option><option value="test">Test</option><option value="all">Live and test</option></select></label>}</div><button>Filter quotes</button></form>
  {isSalesStaff&&<p className="muted">Archiving only organizes this list. Withdraw a sent quote if you need to stop customer acceptance. Archived quotes remain on the customer record and can be restored.</p>}
  <p>{filtered.length} {filtered.length===1?'quote':'quotes'} shown.</p><QuoteCards quotes={filtered} staff={isSalesStaff}/>{!filtered.length&&<p>No quotes match these filters.</p>}
 </>;
}
