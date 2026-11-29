import Link from "next/link";
import {loadChambers} from "@/lib/chambers";
export default async function Chambers(){
 let loaded;try{loaded=await loadChambers();}catch(error){return <><h1>Chamber Event Highlights</h1><p className="error">{error instanceof Error?error.message:'Unable to load Chambers.'}</p></>;}
 const {view}=loaded;
 return <><h1>Chamber Event Highlights</h1><p>Manage Chamber accounts and independent district coverage. NRCS continues assigning and publishing event highlights. These records are separate from Calendar banner purchases.</p><p><Link href="/chambers/new">Create Chamber account</Link></p>
 {!view.accounts.length&&<p>No Chamber accounts in your management scope.</p>}
 {view.accounts.map(a=><section className="card" key={a.id}><h2><Link href={'/chambers/'+a.id}>{a.name}</Link></h2><p>{a.city} · {a.active?'Active account':'Inactive account'}{a.shared?' · Shared account':''}</p><p>Active coverage in your view: {view.coverage.filter(c=>c.chamber_id===a.id&&c.active).map(c=>view.districts.find(d=>d.district_key===c.district_key)?.display_name||c.district_key).join(', ')||'None'}</p></section>)}</>;
}
