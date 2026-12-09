import { createNrcsServerClient } from './server';
import { getNrcsCmsApiEnv } from './env';
import { loadTaxonomyRegistry } from './contentTaxonomy';
import { metadataQuality, publicTaxonomy, eventInventoryCutoff, type ContentTaxonomy } from '../../../lib/contentTaxonomy';
export async function metadataInventory(district:string) {
  const db=await createNrcsServerClient();
  const today=eventInventoryCutoff();
  async function read(table:string,event=false) {
    const all:any[]=[];
    for(let from=0;;from+=500) {
      let query=db.from(table).select(event?'id,title,district_key,status,start_at,end_at,content_taxonomy,classification_term_id,cms_event_id':'id,title,district_key,lifecycle_state,content_taxonomy,category_id,nrcs_web_outputs(id,status,revision,cms_story_id)').eq('district_key',district).order('id').range(from,from+499);
      if(event)query=query.or(`start_at.gte.${today},end_at.gte.${today}`);
      const {data,error}=await query;if(error)throw Error(error.message);all.push(...(data||[]));if((data?.length||0)<500)break;
    }
    return all;
  }
  const [stories,events]=await Promise.all([read('nrcs_stories'),read('nrcs_events',true)]);
  const registry=await loadTaxonomyRegistry(district);
  const names=new Map<string,string[]>();
  for(const t of registry.terms){const key=t.dimension+':'+t.name.trim().toLowerCase();names.set(key,[...(names.get(key)||[]),t.id]);}
  const classificationConflicts=Array.from(names).filter(([,ids])=>ids.length>1).map(([name,ids])=>({name,ids,issue:'Duplicate display labels in one dimension; review before merging.'}));
  const {data:failedDeliveries,error:deliveryError}=await db.from('nrcs_publication_deliveries').select('kind,source_id,revision,status,last_error').eq('district_key',district).eq('status','failed').order('updated_at',{ascending:false}).limit(500);
  let cms:{stories:any[];events:any[]}|null=null,cmsError:string|null=null;
  try {
    const env=getNrcsCmsApiEnv();if(!env)throw Error('CMS API configuration missing.');
    const response=await fetch(`${env.baseUrl}/api/nrcs/taxonomy?district=${encodeURIComponent(district)}`,{headers:{Authorization:`Bearer ${env.secret}`},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
    if(!response.ok)throw Error('CMS inventory returned '+response.status);
    cms=await response.json();
  } catch(e) {cmsError=e instanceof Error?e.message:'CMS inventory unavailable';}
  const records = [
    ...stories.map(s=>({...s,kind:'story' as const,status:s.lifecycle_state,href:`/stories/${s.id}?district=${district}`})),
    ...events.map(e=>({...e,kind:'event' as const,href:`/events/${e.id}?district=${district}`})),
  ].map(r=>{
    const publicRows=cms?.[r.kind==='story'?'stories':'events'];
    const projections=publicRows?.filter(p=>r.kind==='story'?p.nrcs_story_id===r.id:p.nrcs_source_id===r.id);
    const canonical=(v:unknown):string=>JSON.stringify(v,(_key,value)=>value&&typeof value==='object'&&!Array.isArray(value)?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b))):value);
    const mismatch=projections?.some(p=>canonical(p.content_taxonomy)!==canonical(publicTaxonomy(r.content_taxonomy||null)));
    const quality=metadataQuality(r.kind,r.content_taxonomy as ContentTaxonomy|null);
    const expected=r.kind==='event'?r.status==='published':(r.nrcs_web_outputs||[]).some((o:{status:string})=>['published','scheduled'].includes(o.status));
    const revisionMismatch=r.kind==='story'&&projections?.some(p=>(r.nrcs_web_outputs||[]).some((o:{id:string;revision:number})=>o.id===p.nrcs_output_id&&o.revision!==p.nrcs_revision));
    return {...r,...quality,projectionCount:projections?.length??null,syncIssue:cmsError?'Not verified':mismatch?'Metadata differs from CMS':revisionMismatch?'Publication revision differs':expected&&!projections?.length?'Published projection missing':null};
  });
  const legacy=[...(cms?.stories||[]).filter(p=>!p.nrcs_story_id).map(p=>({...p,kind:'story'})),...(cms?.events||[]).filter(p=>!p.nrcs_source_id).map(p=>({...p,kind:'event'}))].map(p=>({...p,source:'CMS only',...metadataQuality(p.kind as 'story'|'event',p.content_taxonomy)}));
  return {generatedAt:new Date().toISOString(),district,eventCutoffCentral:today,scope:'All stories; events starting at the report cutoff or later, plus ongoing events; all editorial statuses',records,legacy,cmsError,classificationConflicts,failedDeliveries:failedDeliveries||[],deliveryCheckError:deliveryError?.message||null};
}
