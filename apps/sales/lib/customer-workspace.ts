import 'server-only';
import {cache} from 'react';
import {requireSalesIdentity} from './auth';
import {allRows} from './collections';
import {customerNavigation} from './customer-navigation.mjs';
export const customerWorkspace=cache(async()=>{
 const {supabase}=await requireSalesIdentity();
 const [agreements,quotes,invoices]=await Promise.all([
  allRows((f,t)=>supabase.from('sales_agreements').select('id,snapshot,is_test,created_at').order('created_at',{ascending:false}).order('id').range(f,t)),
  allRows((f,t)=>supabase.from('sales_quotes').select('id,status,is_test').eq('status','sent').order('id').range(f,t)),
  allRows((f,t)=>supabase.from('sales_invoices').select('*').order('due_at').order('id').range(f,t)),
 ]);
 const today=new Date().toLocaleDateString('en-CA',{timeZone:'America/Chicago'});
 return {agreements,quotes,invoices,...customerNavigation(agreements,today,{hasQuotes:quotes.length>0})};
});
