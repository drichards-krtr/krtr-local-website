import { NextResponse } from 'next/server';
import { authorizeNrcsService } from '@/lib/nrcsPublication';
import { createServiceClient } from '@/lib/supabase/admin';
import { eventInventoryCutoff } from '@/lib/contentTaxonomy';

export async function POST(request:Request) {
  if(!authorizeNrcsService(request))return NextResponse.json({error:'Unauthorized'},{status:401});
  try {
    const raw=await request.text();if(Buffer.byteLength(raw)>2_000_000)throw Error('Registry exceeds 2 MB.');
    const registry=JSON.parse(raw);
    for(const key of ['dimensions','terms','groups','edges','aliases','memberships','availability','organization_types'])if(!Array.isArray(registry[key]))throw Error('Incomplete public registry snapshot.');
    if(!Number.isSafeInteger(registry.revision)||registry.revision<1)throw Error('Registry revision required.');
    if(Object.keys(registry).some(k=>!['revision','dimensions','terms','groups','edges','aliases','memberships','availability','organization_types'].includes(k)))throw Error('Private entity metadata is not accepted.');
    const {error}=await createServiceClient().rpc('taxonomy_receive_registry',{p:registry});if(error)throw Error(error.message);
    return NextResponse.json({ok:true},{headers:{'Cache-Control':'no-store'}});
  }catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Registry synchronization failed'},{status:422});}
}

/** Private reporting endpoint. Includes non-public status only for authenticated NRCS editorial review. */
export async function GET(request:Request) {
  if(!authorizeNrcsService(request))return NextResponse.json({error:'Unauthorized'},{status:401});
  const district=new URL(request.url).searchParams.get('district');
  if(!district||!/^[a-z0-9][a-z0-9-]*$/.test(district))return NextResponse.json({error:'District required'},{status:400});
  const db=createServiceClient();
  async function read(table:'stories'|'events') {
    const all:Record<string,unknown>[]=[];
    const today=eventInventoryCutoff();
    for(let from=0;;from+=500) {
      let query=db.from(table).select(table==='stories'?'id,title,status,slug,nrcs_story_id,nrcs_output_id,nrcs_revision,content_taxonomy,tags,nrcs_category':'id,title,status,start_at,end_at,nrcs_source_id,content_taxonomy,real_world_status').eq('district_key',district).order('id').range(from,from+499);
      if(table==='events')query=query.or(`start_at.gte.${today},end_at.gte.${today}`);
      const {data,error}=await query;
      if(error)throw Error(error.message);
      all.push(...((data||[]) as unknown as Record<string,unknown>[]));
      if((data?.length||0)<500)break;
    }
    return all;
  }
  try {return NextResponse.json({stories:await read('stories'),events:await read('events')},{headers:{'Cache-Control':'no-store'}});}
  catch {return NextResponse.json({error:'CMS metadata inventory unavailable'},{status:503});}
}
