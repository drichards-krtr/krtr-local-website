import "server-only";
import {allRows} from "./collections";
import {requireSalesIdentity} from "./auth";
import {chamberRequest} from "./chamber-contract.mjs";
export async function quoteEditorData(org:string){
 const identity=await requireSalesIdentity();const s=identity.supabase;
 const [organization,bindings,products,shows,studios]=await Promise.all([
 s.from("sales_organizations").select("id,company_name,is_test").eq("id",org).single(),
 allRows((a,b)=>s.from("sales_organization_districts").select("district_key,sales_districts(name)").eq("organization_id",org).order("district_key").range(a,b)),
 allRows((a,b)=>s.from("sales_products").select("code,name").eq("active",true).order("code").range(a,b)),
 allRows((a,b)=>s.from("sales_shows").select("id,name,district_key").order("id").range(a,b)),
 allRows((a,b)=>s.from("sales_studios").select("id,name,district_key").order("id").range(a,b))]);
 if(organization.error)throw new Error("Organization unavailable.");
 const districts=bindings.map(d=>({district_key:d.district_key,name:(d.sales_districts as unknown as {name:string})?.name||d.district_key}));
 const opportunities=await allRows((a,b)=>s.from('sales_opportunities').select('id,district_key,business_goal,stage').eq('organization_id',org).order('id').range(a,b));
 const links=await allRows((a,b)=>s.from('sales_chamber_links').select('chamber_id,display_name,is_test').eq('organization_id',org).order('chamber_id').range(a,b));
 let chambers:{id:string;name:string}[]=[];
 if(organization.data.is_test){chambers=links.map(l=>({id:l.chamber_id,name:l.display_name||'TEST Chamber'}));}
 else if(links.length){const catalog=await chamberRequest('?view=catalog');chambers=catalog.accounts.filter((c:{id:string})=>links.some(l=>l.chamber_id===c.id));}
 return {identity,organization:organization.data,products,districts,shows,studios,chambers,opportunities};
}
