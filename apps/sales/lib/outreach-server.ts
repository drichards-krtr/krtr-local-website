import 'server-only';
import {cache} from 'react';
import {redirect} from 'next/navigation';
import {requireSalesIdentity} from './auth';
export const outreachWorkspace=cache(async()=>{
 const identity=await requireSalesIdentity();const {data:context,error}=await identity.supabase.rpc('sales_outreach_context');
 if(error)throw Error('Outreach permissions unavailable.');if(!context?.can_use)redirect('/dashboard');
 return {...identity,context};
});
