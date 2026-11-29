'use server';
import {redirect} from 'next/navigation';import {revalidatePath} from 'next/cache';
import {requireSalesIdentity} from './auth';
export async function linkBroadcastProgram(form:FormData){const {supabase}=await requireSalesIdentity();const {error}=await supabase.rpc('sales_link_nrcs_program',{p_show:String(form.get('show_id')||''),p_program:String(form.get('program_id')||'')});revalidatePath('/broadcast');redirect('/broadcast?'+(error?'error='+encodeURIComponent(error.message):'notice=Program linked'));}
