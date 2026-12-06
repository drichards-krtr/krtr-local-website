import Link from 'next/link';
import {outreachWorkspace} from '@/lib/outreach-server';
import {allRows} from '@/lib/collections';
import {outreachStates} from '@/lib/outreach-core.mjs';
import {centralTime} from '@/lib/quote-format.mjs';
export default async function Outreach({searchParams}:{searchParams:Promise<{category?:string;archived?:string;q?:string;opportunity?:string}>}){
 const p=await searchParams;const {supabase,context}=await outreachWorkspace();
 const [categories,templates,districts,history]=await Promise.all([
  allRows((f,t)=>supabase.from('sales_outreach_categories').select('*').order('name').order('id').range(f,t)),
  allRows((f,t)=>supabase.from('sales_outreach_templates').select('*').order('name').order('id').range(f,t)),
  allRows((f,t)=>supabase.from('sales_districts').select('district_key,name').order('district_key').range(f,t)),
  supabase.from('sales_outreach_messages').select('id,subject,company_name,mode,state,created_at').order('created_at',{ascending:false}).limit(30),
 ]);if(history.error)throw Error('Outreach history unavailable.');
 const filtered=templates.filter(t=>(p.archived==='all'||(!t.archived&&!categories.find(c=>c.id===t.category_id)?.archived))&&(!p.category||t.category_id===p.category)&&(!p.q||(t.name+' '+t.subject+' '+t.body).toLowerCase().includes(p.q.toLowerCase())));
 return <><h1>Outreach Templates</h1><p>Choose a shared starting point, personalize it for an existing prospect or customer, then send one email or print a letter.</p>
  <nav>{context.districts.length>0&&<Link href="/outreach/new">Create template</Link>}{context.can_manage_categories&&<Link href="/outreach/admin">Template Admin</Link>}</nav>
  <form className="card"><input type="hidden" name="opportunity" value={p.opportunity||''}/><div className="grid"><label>Search<input name="q" defaultValue={p.q}/></label><label>Category<select name="category" defaultValue={p.category||''}><option value="">All categories</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}{c.archived?' (archived)':''}</option>)}</select></label><label>Show<select name="archived" defaultValue={p.archived||'active'}><option value="active">Available templates</option><option value="all">Include archived</option></select></label></div><button>Filter templates</button></form>
  <div className="grid">{filtered.map(t=>{const category=categories.find(c=>c.id===t.category_id),available=!t.archived&&!category?.archived,canEdit=context.districts.some((d:any)=>d.key===t.district_key);return <section className="card" key={t.id}><h2>{t.name}</h2><p>{category?.name} · {districts.find(d=>d.district_key===t.district_key)?.name||t.district_key}</p><p>{t.subject}</p><p className="muted">{t.body.slice(0,180)}{t.body.length>180?'…':''}</p>{!available&&<p className="notice">Archived — unavailable for new messages</p>}<nav>{available&&<Link href={'/outreach/compose?'+new URLSearchParams({template:t.id,...(p.opportunity?{opportunity:p.opportunity}:{})})}>Use template</Link>}{canEdit&&<Link href={'/outreach/'+t.id+'/edit'}>Edit / archive</Link>}{context.districts.length>0&&<Link href={'/outreach/new?copy='+t.id}>Create district copy</Link>}</nav></section>;})}</div>
  {!filtered.length&&<p>No templates match. Managers can create templates in the portal.</p>}
  <section className="card"><h2>Recent prepared messages</h2><p>The latest 30 messages within your current customer permissions. Preparing or printing a letter does not record contact.</p>{history.data?.map(m=><p key={m.id}><Link href={'/outreach/messages/'+m.id}>{m.company_name} · {m.subject}</Link> · {m.mode==='print'?'Letter prepared':outreachStates[m.state as keyof typeof outreachStates]} · {centralTime(m.created_at)}</p>)}</section>
 </>;
}
