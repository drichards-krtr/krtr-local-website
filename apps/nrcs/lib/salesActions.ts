'use server';
import {redirect} from 'next/navigation';import {revalidatePath} from 'next/cache';
import {requireNrcsStaff} from './auth';import {createNrcsServerClient} from './server';
import {syncSalesEdition,restoreSalesPlacement} from './salesFulfillment';
export async function salesEditionAction(form:FormData){
 const {profile}=await requireNrcsStaff('producer', 'sales.edit');const id=String(form.get('edition_id')||'');const db=await createNrcsServerClient();const {data:e}=await db.from('nrcs_editions').select('id').eq('id',id).single();if(!e)throw new Error('Edition access denied');
 let error='';try{if(form.get('intent')==='restore')await restoreSalesPlacement(id,String(form.get('placement_id')||''),profile.id);else await syncSalesEdition(id);}catch(failure){error=failure instanceof Error?failure.message:'Sales synchronization failed';}
 revalidatePath(`/editions/${id}`);redirect(`/editions/${id}?${error?'error='+encodeURIComponent(error):'success=sales'}`);
}
