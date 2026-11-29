"use server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {loadChambers} from "./chambers";
import {chamberSave,chamberRequest} from "./chamber-contract.mjs";
import {createSalesAdminClient} from "./admin";
import {requireSalesIdentity} from "./auth";
export async function saveChamber(_previous:{error:string},form:FormData):Promise<{error:string}>{
 let id:string;
 try{
   const {catalog,scope,view}=await loadChambers();
   id=String(form.get('id')||'');
   const existing=view.accounts.find(a=>a.id===id);
   const keys=form.getAll('district_key').map(String);
   const coverage:Record<string,boolean>={};
   for(const key of keys){
     if(key in coverage)throw new Error('Duplicate district choice. Reload the form.');
     const active=form.get('coverage:'+key);
     if(active!=='true'&&active!=='false')throw new Error('Choose a status for each district.');
     coverage[key]=active==='true';
   }
   const editable=!existing||existing.canEditDetails;
   const status=form.get('active');
   if(editable&&status!=='true'&&status!=='false')throw new Error('Choose an account status.');
   if(!editable&&['name','city','active','contact_name','contact_email','contact_phone','notes'].some(k=>form.has(k)))throw new Error('Shared account details are outside your authority.');
   const details=editable?{name:form.get('name'),city:form.get('city'),active:status==='true',contact_name:form.get('contact_name'),contact_email:form.get('contact_email'),contact_phone:form.get('contact_phone'),notes:form.get('notes')}:null;
   const rawExpected=String(form.get('revision')||'');
   const body=chamberSave(catalog,scope,{id,requestId:form.get('request_id'),expected:rawExpected?Number(rawExpected):null,details,coverage});
   await chamberRequest('',{body});
 }catch(error){return {error:error instanceof Error?error.message:'Chamber save could not be confirmed.'};}
 revalidatePath('/chambers');revalidatePath('/chambers/'+id);
 redirect('/chambers/'+id+'?notice=saved');
}
export async function linkChamberCustomer(form:FormData){
 const {supabase,user}=await requireSalesIdentity();
 const {catalog,scope}=await loadChambers();const id=String(form.get('chamber_id')||'');const org=String(form.get('organization_id')||'');
 if(!catalog.accounts.some(a=>a.id===id))throw new Error('Chamber unavailable.');
 const districts=catalog.coverage.filter(c=>c.chamber_id===id).map(c=>c.district_key);
 if(!districts.length&&!scope.owner)throw new Error('Owner must link an unassigned Chamber.');
 const {data:allowed,error}=await supabase.rpc('sales_authorize_chamber_link',{p_org:org,p_districts:districts.length?districts:scope.districts});
 if(error||!allowed)throw new Error('Manager authority over this customer and every Chamber district is required.');
 const {error:saveError}=await createSalesAdminClient().from('sales_chamber_links').insert({chamber_id:id,organization_id:org,linked_by:user.id});
 if(saveError)throw new Error('Chamber link could not be created. It may already belong to a customer; reload before retrying.');
 await (await import('./chamber-commerce')).syncChamberCoverage();
 revalidatePath('/chambers/'+id);redirect('/chambers/'+id+'?notice=linked');
}

export async function createTestChamber(form:FormData){
 const {supabase}=await requireSalesIdentity();const org=String(form.get('organization_id')||'');
 const {error}=await supabase.rpc('sales_create_test_chamber',{p_org:org,p_id:String(form.get('chamber_id')||''),p_label:String(form.get('label')||'TEST Chamber')});
 if(error)throw new Error(error.message);redirect('/quotes/new?organization='+org);
}
