import Link from 'next/link';
import {randomUUID} from 'node:crypto';
import {outreachWorkspace} from '@/lib/outreach-server';
import {allRows} from '@/lib/collections';
import OutreachComposer from '@/components/OutreachComposer';
import OutreachRecipientPicker from '@/components/OutreachRecipientPicker';
import Notice from '@/components/Notice';

export default async function ComposeOutreach({searchParams}:{searchParams:Promise<{template?:string;customer?:string;opportunity?:string;error?:string}>}){
 const p=await searchParams;const {supabase}=await outreachWorkspace();
 const [templates,categories,opportunities,orgs,details]=await Promise.all([
  allRows((f,t)=>supabase.from('sales_outreach_templates').select('*').eq('archived',false).order('name').order('id').range(f,t)),
  allRows((f,t)=>supabase.from('sales_outreach_categories').select('id').eq('archived',false).order('id').range(f,t)),
  allRows((f,t)=>supabase.from('sales_opportunities').select('id,organization_id,district_key,stage,proposed_product,business_goal').order('created_at',{ascending:false}).order('id').range(f,t)),
  allRows((f,t)=>supabase.from('sales_organizations').select('id,company_name').order('id').range(f,t)),
  allRows((f,t)=>supabase.from('sales_customer_details').select('organization_id,contact_name,business_location').order('organization_id').range(f,t)),
 ]);
 // Contact details have stricter staff RLS than general organization membership.
 const customers=orgs.flatMap(o=>{const d=details.find(d=>d.organization_id===o.id);return d?[{id:o.id,name:o.company_name,contactName:d.contact_name,address:d.business_location}]:[];});
 const available=templates.filter(t=>categories.some(c=>c.id===t.category_id));
 const template=available.find(t=>t.id===p.template);
 const opportunity=opportunities.find(o=>o.id===p.opportunity&&customers.some(c=>c.id===o.organization_id)&&(!p.customer||o.organization_id===p.customer));
 const customer=customers.find(c=>c.id===(p.customer||opportunity?.organization_id));
 let recipient,error;if(opportunity){const result=await supabase.rpc('sales_outreach_recipient',{p_opportunity:opportunity.id});recipient=result.data;error=result.error;}
 return <><Link href="/outreach">Outreach Templates</Link><h1>Prepare individual outreach</h1><Notice error={p.error||error?.message}/>
  <OutreachRecipientPicker key={[template?.id,customer?.id,opportunity?.id].join(':')} customers={customers} opportunities={opportunities.filter(o=>customers.some(c=>c.id===o.organization_id)).map(o=>({id:o.id,customerId:o.organization_id,district:o.district_key,label:o.proposed_product||o.stage,goal:o.business_goal}))} templates={available.map(t=>({id:t.id,name:t.name}))} initialCustomer={customer?.id} initialOpportunity={opportunity?.id} initialTemplate={template?.id}>
   {template&&opportunity&&recipient&&<>{recipient.is_test&&<p className="notice">TEST customer — no external email or production contact entry will be created.</p>}<OutreachComposer key={template.id+':'+template.version+':'+opportunity.id} template={template} recipient={recipient} requestId={randomUUID()} opportunityId={opportunity.id}/></>}
  </OutreachRecipientPicker>
 </>;
}
