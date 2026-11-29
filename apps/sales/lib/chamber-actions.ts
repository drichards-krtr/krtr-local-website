"use server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {loadChambers} from "./chambers";
import {chamberSave,chamberRequest} from "./chamber-contract.mjs";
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
