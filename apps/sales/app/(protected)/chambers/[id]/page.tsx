import {requireSalesIdentity} from "@/lib/auth";
import {allRows} from "@/lib/collections";
import {linkChamberCustomer} from "@/lib/chamber-actions";
import {centralTime} from "@/lib/quote-format.mjs";
import {randomUUID} from "node:crypto";
import Link from "next/link";
import {notFound} from "next/navigation";
import {loadChambers} from "@/lib/chambers";
import ChamberForm from "@/components/ChamberForm";
export default async function Chamber({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{notice?:string}>}){
 const {id}=await params;
 let loaded;try{loaded=await loadChambers();}catch(error){return <><h1>Chamber Event Highlights</h1><p className="error">{error instanceof Error?error.message:'Unable to load Chamber.'}</p></>;}
 const account=loaded.view.accounts.find(a=>a.id===id);if(!account)notFound();
 const {supabase}=await requireSalesIdentity();
 const {data:link}=await supabase.from('sales_chamber_links').select('organization_id').eq('chamber_id',id).maybeSingle();
 const goodwill=await allRows((a,b)=>supabase.from('sales_chamber_goodwill').select('*').eq('chamber_id',id).order('starts_on').order('id').range(a,b));
 const customers=account.canEditDetails&&!link?await allRows((a,b)=>supabase.from('sales_organizations').select('id,company_name,is_test').eq('is_test',false).order('company_name').order('id').range(a,b)):[];
 return <><p><Link href="/chambers">Chamber accounts</Link></p><h1>{account.name}</h1>{(await searchParams).notice==='saved'&&<p className="notice" role="status">Chamber saved. Public calendar caches were refreshed.</p>}<section className="card"><h2>Sales pipeline &amp; billing</h2>{link?<p><Link href={'/customers/'+link.organization_id}>Linked customer and opportunities</Link> · <Link href={'/quotes/new?organization='+link.organization_id}>Create annual Chamber quote</Link> · <Link href="/chamber-sales">Monthly collection and renewal status</Link></p>:<><p>Link this Chamber to its Sales customer before quoting. Create the customer in Customers first if needed.</p>{account.canEditDetails&&<form action={linkChamberCustomer}><input name="chamber_id" type="hidden" value={id}/><label>Sales customer<select name="organization_id" required><option value="">Select customer</option>{customers.map(c=><option key={c.id} value={c.id}>{c.company_name}</option>)}</select></label><button>Link customer</button></form>}</>}{goodwill.map(g=><div key={g.id} className="notice"><p>Owner goodwill · {g.district_key} · starts {g.starts_on} · expires {centralTime(g.expires_at)}</p><p>{g.reason}</p><p>This does not record signature, payment or earned commission.</p></div>)}</section><ChamberForm account={account} districts={loaded.view.districts} coverage={loaded.view.coverage} requestId={randomUUID()}/></>;
}
