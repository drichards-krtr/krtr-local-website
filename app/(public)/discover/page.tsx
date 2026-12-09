import {eventDisplayTitle} from '@/lib/eventPresentation';
import Link from 'next/link';
import { createPublicClient } from '@/lib/supabase/public';
import { getCurrentDistrictKey } from '@/lib/districtServer';
import { matchesTaxonomy, type ContentTaxonomy } from '@/lib/contentTaxonomy';
import { getDateTextInTimeZone, formatNaiveDateTime } from '@/lib/dates';

export const dynamic='force-dynamic';
export default async function Discover({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const p=await searchParams,kind=p.kind==='story'?'story':'event',district=await getCurrentDistrictKey(),db=createPublicClient();
  const [{data:dimensions,error:dimensionError},{data:edges,error:edgeError}]=await Promise.all([
    db.from('taxonomy_dimensions').select('*').contains('applies_to',[kind]).order('name'),db.from('taxonomy_edges').select('*'),
  ]);
  if(dimensionError||edgeError)throw Error('Content classifications are unavailable.');
  const filters:Record<string,string[]>={};
  for(const d of dimensions||[]) {const v=p['tax_'+d.key];if(v)filters[d.key]=Array.isArray(v)?v:[v];}
  const allTerms:any[]=[];
  for(let from=0;;from+=1000) {const {data,error}=await db.from('taxonomy_terms').select('id,dimension,name,slug').eq('active',true).order('id').range(from,from+999);if(error)throw Error(error.message);allTerms.push(...(data||[]));if((data?.length||0)<1000)break;}
  const records:any[]=[];
  for(let from=0;;from+=500) {
    let q=db.from(kind==='event'?'events':'stories').select(kind==='event'?'id,title,start_at,end_at,location_name,city,real_world_status,cancellation_visible_until,content_taxonomy,nrcs_source_id':'id,title,slug,published_at,tease,content_taxonomy,nrcs_story_id').eq('district_key',district).eq('status','published');
    if(kind==='event')q=q.or(`start_at.gte.${getDateTextInTimeZone()},end_at.gte.${getDateTextInTimeZone()},cancellation_visible_until.gte.${getDateTextInTimeZone()}`);
    else q=q.or(`published_at.is.null,published_at.lte.${new Date().toISOString()}`);
    const {data,error}=await q.order(kind==='event'?'start_at':'published_at',{ascending:kind==='event'}).order('id').range(from,from+499);
    if(error)throw Error(error.message);records.push(...(data||[]));if((data?.length||0)<500)break;
  }
  const seen=new Set<string>();
  const matches=records.filter(r=>{const id=r.nrcs_source_id||r.nrcs_story_id||r.id;if(seen.has(id)||!matchesTaxonomy(r.content_taxonomy as ContentTaxonomy|null,filters,edges||[],allTerms))return false;seen.add(id);return true;});
  return <main className="mx-auto max-w-site px-4 py-6"><h1 className="text-3xl font-semibold">Explore local {kind==='event'?'events':'news'}</h1><p className="my-3">Choose any matching interests within a field. Choices in separate fields narrow your results. Community relevance is separate from the physical venue. Age-based searches include events marked All ages. Other audience groups describe specifically targeted audiences.</p>
    <form className="grid gap-4 rounded border bg-white p-4"><label>Content<select name="kind" defaultValue={kind} className="ml-2 rounded border p-2"><option value="event">Events</option><option value="story">News</option></select></label>
    <details><summary className="cursor-pointer font-semibold">Choose classifications</summary><div className="grid gap-4 py-3 md:grid-cols-2">{(dimensions||[]).filter(d=>!['accessibility','event_status','product','urgency'].includes(d.key)).map(d=><label key={d.key} className="grid gap-1">{d.name}<select name={'tax_'+d.key} multiple defaultValue={filters[d.key]||[]} size={4} className="rounded border p-2">{allTerms.filter(t=>t.dimension===d.key).sort((a,b)=>a.name.localeCompare(b.name)).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>)}</div></details>
    <button className="w-fit rounded bg-krtrRed px-4 py-2 font-semibold text-white">Find matching content</button><Link href={`/discover?kind=${kind}`} className="underline">Clear filters</Link></form>
    <p className="my-4">{matches.length} matching {kind==='event'?'events':'articles'}. Older records may have incomplete classifications.</p>
    <div className="grid gap-4">{matches.map(r=><article key={r.id} className="rounded border bg-white p-4">{kind==='event'?<><h2 className={`text-xl font-semibold ${r.real_world_status==='canceled'?'text-red-800':''}`}>{eventDisplayTitle(r)}</h2>{r.real_world_status&&!['scheduled','canceled','postponed','rescheduled'].includes(r.real_world_status)&&<p className="font-bold uppercase">{r.real_world_status}</p>}<p>{formatNaiveDateTime(r.start_at)}{r.end_at?' – '+formatNaiveDateTime(r.end_at):''}</p><p>{r.location_name} · {r.city}</p><Link className="underline" href="/calendar">View community calendar</Link></>:<><h2 className="text-xl font-semibold"><Link className="underline" href={`/stories/${r.slug||r.id}`}>{r.title}</Link></h2><p>{r.tease}</p></>}</article>)}</div>
  </main>;
}
