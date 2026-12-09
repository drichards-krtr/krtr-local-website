import { createNrcsServerClient } from './server';
import { getNrcsCmsApiEnv } from './env';
export { taxonomyFromForm, metadataQuality, publicTaxonomy } from '../../../lib/contentTaxonomy';
export type { ContentTaxonomy } from '../../../lib/contentTaxonomy';
export async function loadTaxonomyRegistry(district: string) {
  const db = await createNrcsServerClient();
  const [dimensions,terms,availability,edges,entities] = await Promise.all([
    db.from('taxonomy_dimensions').select('*').order('name'),
    db.from('taxonomy_terms').select('*').order('id').range(0,999),
    db.from('taxonomy_availability').select('*').eq('district_key',district),
    db.from('taxonomy_edges').select('*'),
    db.from('taxonomy_entities').select('term_id,defaults'),
  ]);
  for (const r of [dimensions,terms,availability,edges,entities]) if (r.error) throw Error('Classification registry unavailable: '+r.error.message);
  const all = [...(terms.data || [])];
  // PostgREST normally caps pages at 1,000. Do not silently truncate the approved registry.
  for(let from=1000;(terms.data?.length===1000) && all.length===from;from+=1000) {
    const page = await db.from('taxonomy_terms').select('*').order('id').range(from,from+999);
    if(page.error) throw Error(page.error.message);
    all.push(...page.data || []);
    if((page.data?.length || 0)<1000) break;
  }
  const disabled = new Set((availability.data || []).filter(a=>!a.available).map(a=>a.term_id));
  return {dimensions:dimensions.data || [],terms:all.map(t=>({...t,available:t.active&&!disabled.has(t.id)})),edges:edges.data || [],entities:entities.data || []};
}
export type TaxonomyRegistry = Awaited<ReturnType<typeof loadTaxonomyRegistry>>;

export async function synchronizeTaxonomyRegistry() {
  const db=await createNrcsServerClient(),env=getNrcsCmsApiEnv();
  if(!env)throw Error('CMS registry synchronization is not configured.');
  const {data:snapshot,error}=await db.rpc('taxonomy_registry_snapshot');
  if(error||!snapshot)throw Error('Public registry snapshot unavailable.');
  const response=await fetch(`${env.baseUrl}/api/nrcs/taxonomy`,{method:'POST',headers:{Authorization:`Bearer ${env.secret}`,'Content-Type':'application/json'},body:JSON.stringify(snapshot),redirect:'error',signal:AbortSignal.timeout(20000),cache:'no-store'});
  if(!response.ok) {
    const failure=await response.json().catch(()=>null);
    const detail=typeof failure?.error==='string'?failure.error.slice(0,500):'No error detail returned.';
    throw Error('Saved in NRCS; CMS registry synchronization failed ('+response.status+'): '+detail+' Use Retry synchronization.');
  }
}
