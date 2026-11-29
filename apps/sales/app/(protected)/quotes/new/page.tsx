import {randomUUID} from "node:crypto";
import {createTestChamber} from "@/lib/chamber-actions";
import Link from "next/link";
import {redirect} from "next/navigation";
import {requireSalesIdentity} from "@/lib/auth";
import {allRows} from "@/lib/collections";
import {quoteEditorData} from "@/lib/quote-data";
import QuoteEditor from "@/components/QuoteEditor";
export default async function NewQuote({searchParams}:{searchParams:Promise<{organization?:string;opportunity?:string}>}){
 const identity=await requireSalesIdentity();if(!identity.isSalesStaff)redirect("/quotes");
 const p=await searchParams;
 if(!p.organization){const orgs=await allRows((a,b)=>identity.supabase.from("sales_organizations").select("id,company_name").order("company_name").order("id").range(a,b));return <><h1>New quote</h1><p>Choose an organization with district access.</p>{orgs.map(o=><p key={o.id}><Link href={`/quotes/new?organization=${o.id}`}>{o.company_name}</Link></p>)}</>;}
 const data=await quoteEditorData(p.organization);
 return <>{data.organization.is_test&&<p className="notice">TEST CUSTOMER · This quote cannot create live charges or advertising.</p>}<h1>Quote for {data.organization.company_name}</h1>{data.organization.is_test&&data.chambers.length===0&&<form className="card" action={createTestChamber}><p>For Chamber quote testing, create an isolated reference. This creates no CMS account or public highlight.</p><input type="hidden" name="organization_id" value={p.organization}/><input type="hidden" name="chamber_id" value={randomUUID()}/><label>Test Chamber name<input name="label" required defaultValue={data.organization.company_name+' TEST Chamber'} maxLength={200}/></label><button>Create test Chamber reference</button></form>}<QuoteEditor organizationId={p.organization} products={data.products} districts={data.districts} shows={data.shows} studios={data.studios} chambers={data.chambers} opportunities={data.opportunities} opportunityId={p.opportunity}/></>;
}
