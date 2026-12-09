import { requireNrcsStaff } from '@/lib/auth';
import { getNrcsDistrictContext } from '@/lib/districts';
import { createNrcsServerClient } from '@/lib/server';
import { loadTaxonomyRegistry } from '@/lib/contentTaxonomy';
import TaxonomyReview from '@/components/TaxonomyReview';

export default async function TaxonomyReviewPage({searchParams}:{searchParams:Promise<Record<string,string>>}) {
  const staff=await requireNrcsStaff('admin', 'taxonomy.read'),params=await searchParams;
  const {activeDistrict,allowedDistricts}=await getNrcsDistrictContext();
  const district=allowedDistricts.find(d=>d.district_key===params.district)?.district_key||activeDistrict?.district_key;
  if(!district)return <p>No accessible district.</p>;
  const db=await createNrcsServerClient();
  async function read(table:string,select:string) {
    const rows:any[]=[];for(let from=0;;from+=500){const {data,error}=await db.from(table).select(select).eq('district_key',district).order('id').range(from,from+499);if(error)throw Error(error.message);rows.push(...data||[]);if((data?.length||0)<500)break;}return rows;
  }
  async function progress(table:string,select:string,scoped=true) {
    const rows:any[]=[];for(let from=0;;from+=500){let q=db.from(table).select(select);if(scoped)q=q.eq('district_key',district);q=table==='taxonomy_metadata_outbox'?q.order('revision',{ascending:false}).order('request_id'):q.order('kind').order('record_id');const {data,error}=await q.range(from,from+499);if(error)throw Error(error.message);rows.push(...data||[]);if((data?.length||0)<500)break;}return {data:rows,error:null};
  }
  const [stories,events,registry,state,tasks,versions,cursor]=await Promise.all([
    read('nrcs_stories','id,title,district_key,lifecycle_state,content_taxonomy,updated_at,nrcs_web_outputs(id,published_at,status)'),
    read('nrcs_events','id,title,district_key,status,start_at,end_at,content_taxonomy,updated_at'),
    loadTaxonomyRegistry(district),
    progress('taxonomy_review_state','*'),
    progress('taxonomy_metadata_outbox','request_id,kind,record_id,revision,status,last_error,updated_at'),
    progress('taxonomy_record_versions','*',false),
    db.from('taxonomy_review_cursors').select('preferences').eq('user_id',staff.user.id).maybeSingle(),
  ]);
  for(const r of [state,tasks,versions,cursor])if(r.error)throw Error('Review progress unavailable: '+r.error.message);
  const records=[...stories.map(r=>({...r,kind:'story',status:r.lifecycle_state,publishedAt:(r.nrcs_web_outputs||[]).map((o:any)=>o.published_at).filter(Boolean).sort().at(-1)||null})),...events.map(r=>({...r,kind:'event'}))].map(r=>{
    const review=(state.data||[]).find(s=>s.kind===r.kind&&s.record_id===r.id);
    const revision=(versions.data||[]).find(v=>v.kind===r.kind&&v.record_id===r.id)?.revision||0;
    return {...r,review:review?.state||'unreviewed',changedSinceReview:review?.state==='reviewed'&&review.reviewed_revision!==revision,sync:(tasks.data||[]).find(t=>t.kind===r.kind&&t.record_id===r.id)||null};
  });
  return <TaxonomyReview records={records} registry={registry} district={district} districts={allowedDistricts.map(d=>({key:d.district_key,name:d.display_name}))} preferences={cursor.data?.preferences||{}} />;
}
