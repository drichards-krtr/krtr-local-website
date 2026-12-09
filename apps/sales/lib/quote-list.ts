import 'server-only';
import {allRows} from './collections';

// Read each quote once and select its latest authorized version. Customer RLS
// deliberately hides unpublished revisions; never assume current_version is visible.
export async function quoteSummaries(supabase:any,{organization,workspace}:{organization?:string;workspace?:'live'|'test'|'all'}={}){
 const headers=await allRows<any>((f,t)=>{let query=supabase.from('sales_quotes').select('id,organization_id,current_version,status,archived_at,is_test,updated_at').order('updated_at',{ascending:false}).order('id');if(organization)query=query.eq('organization_id',organization);if(workspace&&workspace!=='all')query=query.eq('is_test',workspace==='test');return query.range(f,t);});
 if(!headers.length)return [];
 const latest=new Map<string,any>();const companies=new Map<string,string>();
 // Bound IN filters rather than growing requests beyond URL limits.
 for(let start=0;start<headers.length;start+=100){const batch=headers.slice(start,start+100);const [versions,orgs]=await Promise.all([
  allRows<any>((f,t)=>supabase.from('sales_quote_versions').select('quote_id,version,content,created_at').in('quote_id',batch.map(q=>q.id)).order('quote_id').order('version',{ascending:false}).range(f,t)),
  allRows<any>((f,t)=>supabase.from('sales_organizations').select('id,company_name').in('id',[...new Set(batch.map(q=>q.organization_id))]).order('id').range(f,t)),
 ]);for(const v of versions)if(!latest.has(v.quote_id))latest.set(v.quote_id,v);for(const o of orgs)companies.set(o.id,o.company_name);}
 return headers.flatMap(q=>{const v=latest.get(q.id);if(!v)return [];return [{...q,version:v.version,content:v.content,version_created_at:v.created_at,company_name:companies.get(q.organization_id)||v.content.organization_name||'Customer',status_label:q.status==='accepted'?'Accepted / signed':q.status==='withdrawn'?'Withdrawn':v.version<q.current_version?'Previously sent':q.status==='sent'?'Sent':'Draft'}];});
}
