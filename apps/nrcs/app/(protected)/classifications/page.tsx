import Link from 'next/link';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireNrcsStaff } from '@/lib/auth';
import { createNrcsServerClient } from '@/lib/server';
import { loadTaxonomyRegistry, synchronizeTaxonomyRegistry } from '@/lib/contentTaxonomy';
import { parseTaxonomy } from '../../../../../lib/contentTaxonomy';

async function maintain(data:FormData) {
  'use server';
  await requireNrcsStaff('admin', 'taxonomy.edit');
  const db=await createNrcsServerClient();
  const op=String(data.get('operation')||''),id=String(data.get('id')||''),dimension=String(data.get('dimension')||'');
  const text=(key:string)=>String(data.get(key)||'').trim();
  let error;
  if(op==='sync') { /* Retry the complete public registry snapshot below. */ }
  else if(op==='create') ({error}=await db.from('taxonomy_terms').insert({dimension,slug:text('slug'),name:text('name')}));
  else if(op==='update') ({error}=await db.from('taxonomy_terms').update({name:text('name'),active:data.has('active')}).eq('id',id));
  else if(op==='alias') ({error}=await db.from('taxonomy_aliases').upsert({term_id:id,alias:text('alias')}));
  else if(op==='remove_alias') ({error}=await db.from('taxonomy_aliases').delete().eq('term_id',id).eq('alias',text('alias')));
  else if(op==='edge') ({error}=await db.from('taxonomy_edges').upsert({parent_id:text('parent_id').split(' | ')[0],child_id:id}));
  else if(op==='remove_edge') ({error}=await db.from('taxonomy_edges').delete().eq('parent_id',text('parent_id')).eq('child_id',id));
  else if(op==='group') ({error}=await db.from('taxonomy_group_terms').upsert({term_id:id,group_id:text('group_id')}));
  else if(op==='remove_group') ({error}=await db.from('taxonomy_group_terms').delete().eq('term_id',id).eq('group_id',text('group_id')));
  else if(op==='create_group') ({error}=await db.from('taxonomy_groups').insert({dimension,name:text('name'),slug:text('slug')}));
  else if(op==='availability') ({error}=await db.from('taxonomy_availability').upsert({term_id:id,district_key:text('district_key'),available:text('available')==='true'}));
  else if(op==='entity') {
    try {
      const defaults=parseTaxonomy(JSON.parse(text('defaults')||'null'));
      ({error}=await db.rpc('taxonomy_save_entity',{p_id:id,p_source_system:text('source_system')||null,p_source_id:text('source_id')||null,p_defaults:defaults,p_notes:text('notes')||null,p_types:data.getAll('organization_types').map(String)}));
    } catch(e) {error={message:e instanceof Error?e.message:'Invalid defaults'};}
  } else throw Error('Unsupported maintenance action.');
  if(error)redirect(`/classifications?dimension=${encodeURIComponent(dimension)}&term=${id}&error=${encodeURIComponent(error.message)}`);
  try {await synchronizeTaxonomyRegistry();} catch(e) {redirect(`/classifications?dimension=${dimension}&term=${id}&error=${encodeURIComponent(e instanceof Error?e.message:'CMS registry sync failed')}`);}
  revalidatePath('/classifications');
  redirect(`/classifications?dimension=${encodeURIComponent(dimension)}&term=${id}&saved=1`);
}

export default async function Classifications({searchParams}:{searchParams:Promise<Record<string,string>>}) {
  await requireNrcsStaff('admin', 'taxonomy.edit');
  const p=await searchParams,registry=await loadTaxonomyRegistry(p.district||'dlpc'),db=await createNrcsServerClient();
  const dimension=registry.dimensions.find(d=>d.key===p.dimension)?.key||'event_category';
  const terms=registry.terms.filter(t=>t.dimension===dimension).sort((a,b)=>a.name.localeCompare(b.name));
  const selected=terms.find(t=>t.id===p.term);
  const [aliases,groups,members,parents,entity,usage,organizationTypes] = await Promise.all([
    selected?db.from('taxonomy_aliases').select('*').eq('term_id',selected.id):Promise.resolve({data:[]}),
    db.from('taxonomy_groups').select('*').eq('dimension',dimension),
    selected?db.from('taxonomy_group_terms').select('*').eq('term_id',selected.id):Promise.resolve({data:[]}),
    selected?db.from('taxonomy_edges').select('*').eq('child_id',selected.id):Promise.resolve({data:[]}),
    selected?db.from('taxonomy_entities').select('*').eq('term_id',selected.id).maybeSingle():Promise.resolve({data:null}),
    selected?db.from('taxonomy_assignments').select('*',{count:'exact',head:true}).eq('term_id',selected.id):Promise.resolve({count:0}),
    selected?db.from('taxonomy_organization_types').select('*').eq('organization_id',selected.id):Promise.resolve({data:[]}),
  ]);
  const field='rounded border p-2',button='w-fit rounded border bg-white px-3 py-2';
  const hidden=(operation:string)=><><input type="hidden" name="operation" value={operation}/><input type="hidden" name="dimension" value={dimension}/><input type="hidden" name="id" value={selected?.id||''}/></>;
  return <main className="grid gap-5"><h1 className="text-2xl font-semibold">Master content classifications</h1>
    <p>All approved classifications remain available in the master registry. Deactivate rather than delete. Names may change; stable IDs, slugs, and historical relationships remain intact.</p>
    <Link href="/metadata-quality" className="underline">Review metadata quality and synchronization</Link>
    <form action={maintain}>{hidden('sync')}<button className={button}>Retry CMS registry synchronization</button></form>
    {p.error&&<p role="alert" className="border border-red-500 p-3">{p.error}</p>}{p.saved&&<p role="status">Classification saved.</p>}
    <form className="flex flex-wrap gap-3"><label className="grid gap-1">Dimension<select name="dimension" defaultValue={dimension} className={field}>{registry.dimensions.map(d=><option key={d.key} value={d.key}>{d.name}</option>)}</select></label><label className="grid gap-1">Find a classification<input name="q" defaultValue={p.q} type="search" className={field}/></label><button className={button}>Browse</button></form>
    <section className="max-h-72 overflow-auto rounded border bg-white p-3"><ul>{terms.filter(t=>!p.q||t.name.toLowerCase().includes(p.q.toLowerCase())).map(t=><li key={t.id}><Link className="underline" href={`/classifications?dimension=${dimension}&term=${t.id}`}>{t.name}{!t.active?' (inactive)':''}</Link></li>)}</ul></section>
    <form action={maintain} className="grid gap-2 rounded border p-4">{hidden('create')}<h2 className="font-semibold">Add classification to {dimension}</h2><label>Name<input className={field} name="name" required maxLength={240}/></label><label>Stable slug<input className={field} name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*"/></label><button className={button}>Add classification</button></form>
    <form action={maintain} className="grid gap-2 rounded border p-4">{hidden('create_group')}<h2 className="font-semibold">Add grouping</h2><label>Name<input className={field} name="name" required/></label><label>Slug<input className={field} name="slug" required/></label><button className={button}>Add grouping</button></form>
    {selected&&<section className="grid gap-4 rounded border bg-white p-4"><h2 className="text-xl font-semibold">{selected.name}</h2><p>Current assignments: {usage.count||0}. Stable identity: {selected.id}. Slug: {selected.slug}.</p>
      <form action={maintain} className="grid gap-2">{hidden('update')}<label>Display name<input name="name" defaultValue={selected.name} required className={field}/></label><label><input name="active" type="checkbox" defaultChecked={selected.active}/> Active</label><button className={button}>Save name and availability</button></form>
      <form action={maintain} className="flex gap-2">{hidden('alias')}<label>Add alias<input name="alias" required className={field}/></label><button className={button}>Add alias</button></form>
      {(aliases.data||[]).map(a=><form action={maintain} key={a.alias}>{hidden('remove_alias')}<input type="hidden" name="alias" value={a.alias}/>{a.alias} <button className={button}>Remove alias</button></form>)}
      <form action={maintain} className="grid gap-2">{hidden('edge')}<label>Add broader parent<input name="parent_id" list="parent-terms" required className={field}/></label><datalist id="parent-terms">{terms.filter(t=>t.id!==selected.id).map(t=><option key={t.id} value={`${t.id} | ${t.name}`}/>)}</datalist><button className={button}>Add parent relationship</button></form>
      {(parents.data||[]).map(a=><form action={maintain} key={a.parent_id}>{hidden('remove_edge')}<input type="hidden" name="parent_id" value={a.parent_id}/>{terms.find(t=>t.id===a.parent_id)?.name}<button className={button}>Remove parent</button></form>)}
      <form action={maintain}>{hidden('group')}<label>Additional grouping<select name="group_id" required className={field}>{(groups.data||[]).map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label><button className={button}>Add to grouping</button></form>
      {(members.data||[]).map(a=><form action={maintain} key={a.group_id}>{hidden('remove_group')}<input type="hidden" name="group_id" value={a.group_id}/>{groups.data?.find(g=>g.id===a.group_id)?.name}<button className={button}>Remove grouping</button></form>)}
      <form action={maintain}>{hidden('availability')}<label>District key<input name="district_key" required className={field}/></label><label>Availability<select name="available" className={field}><option value="true">Available</option><option value="false">Unavailable for new assignments</option></select></label><button className={button}>Set district override</button></form>
      {['organization','school','building','participant'].includes(dimension)&&<form action={maintain} className="grid gap-2">{hidden('entity')}<h3 className="font-semibold">Canonical identity linkage and reviewed defaults</h3><p>Link existing school/athletic graphics identities without replacing them. Defaults are suggestions requiring editorial review, never inferred from organization type.</p>{dimension==='organization'&&<label>Organization types<select name="organization_types" multiple size={6} className={field} defaultValue={(organizationTypes.data||[]).map(t=>t.type_id)}>{registry.terms.filter(t=>t.dimension==='organization_type').map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}<label>Existing source system<input name="source_system" defaultValue={entity.data?.source_system||''} className={field}/></label><label>Existing source ID<input name="source_id" defaultValue={entity.data?.source_id||''} className={field}/></label><label>Reviewed metadata defaults (version 1 contract)<textarea name="defaults" rows={8} className={field} defaultValue={JSON.stringify(entity.data?.defaults&&Object.keys(entity.data.defaults).length?entity.data.defaults:null,null,2)}/></label><label>Editorial notes<textarea name="notes" className={field} defaultValue={entity.data?.notes||''}/></label><button className={button}>Save identity and defaults</button></form>}
    </section>}
  </main>;
}
