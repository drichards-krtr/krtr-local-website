import {redirect,notFound} from 'next/navigation';
import {requireSalesIdentity} from '@/lib/auth';
export default async function OperationLink({params}:{params:Promise<{id:string}>}){const {id}=await params;const {supabase}=await requireSalesIdentity();const {data}=await supabase.from('sales_operation_requests').select('agreement_id').eq('id',id).single();if(!data)notFound();redirect('/operations?agreement='+data.agreement_id);}
