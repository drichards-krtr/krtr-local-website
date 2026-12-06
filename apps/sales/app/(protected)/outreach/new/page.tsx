import Link from 'next/link';import {redirect} from 'next/navigation';
import {outreachWorkspace} from '@/lib/outreach-server';import {allRows} from '@/lib/collections';
import OutreachTemplateForm from '@/components/OutreachTemplateForm';import Notice from '@/components/Notice';
export default async function NewOutreach({searchParams}:{searchParams:Promise<{copy?:string;error?:string}>}){const p=await searchParams;const {supabase,context}=await outreachWorkspace();if(!context.districts.length)redirect('/outreach');const categories=await allRows((f,t)=>supabase.from('sales_outreach_categories').select('*').order('name').order('id').range(f,t));let template;
 if(p.copy){const {data}=await supabase.from('sales_outreach_templates').select('*').eq('id',p.copy).maybeSingle();if(data)template={name:data.name+' (copy)',subject:data.subject,body:data.body,category_id:data.category_id};}
 return <><Link href="/outreach">Outreach Templates</Link><h1>Create outreach template</h1><Notice error={p.error}/><section className="card"><OutreachTemplateForm template={template} categories={categories} districts={context.districts}/></section></>;}
