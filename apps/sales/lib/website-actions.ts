"use server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {requireSalesIdentity} from "./auth";
export async function withdrawWebsiteLine(form:FormData){
 const {supabase}=await requireSalesIdentity();const agreement=String(form.get('agreement_id')||'');
 const {error}=await supabase.rpc('sales_withdraw_web_line',{p_agreement:agreement,p_line:String(form.get('line_id')||''),p_reason:String(form.get('reason')||''),p_confirm:form.get('confirm')==='on'});
 revalidatePath('/website');redirect('/website?agreement='+encodeURIComponent(agreement)+(error?'&error='+encodeURIComponent(error.message):'&notice=saved'));
}
