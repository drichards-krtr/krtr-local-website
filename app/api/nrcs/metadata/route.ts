import { NextResponse } from 'next/server';
import { authorizeNrcsService } from '@/lib/nrcsPublication';
import { createServiceClient } from '@/lib/supabase/admin';
import { parseTaxonomy, publicTaxonomy } from '@/lib/contentTaxonomy';
import { invalidatePublicScope } from '@/lib/publicCache';
import { invalidateArticleDistrict } from '@/lib/articleCache';
import { isSiteScopeKey, parseDistrictKey } from '@/lib/districts';

export const runtime='nodejs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function identity(kind:unknown,source:unknown,district:unknown) {
  if(!['story','event'].includes(String(kind))||!uuid.test(String(source))||!isSiteScopeKey(String(district)))throw Error('Invalid metadata identity.');
}
export async function GET(request:Request) {
  if(!authorizeNrcsService(request))return NextResponse.json({error:'Unauthorized'},{status:401});
  try {
    const q=new URL(request.url).searchParams;identity(q.get('kind'),q.get('source'),q.get('district'));
    const {data,error}=await createServiceClient().rpc('taxonomy_projection_snapshot',{p_kind:q.get('kind'),p_source:q.get('source'),p_district:q.get('district')});
    if(error)throw Error(error.message);
    return NextResponse.json({projections:data},{headers:{'Cache-Control':'no-store'}});
  }catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Metadata snapshot unavailable'},{status:409});}
}
export async function POST(request:Request) {
  if(!authorizeNrcsService(request))return NextResponse.json({error:'Unauthorized'},{status:401});
  try {
    const raw=await request.text();if(Buffer.byteLength(raw)>1_000_000)throw Error('Metadata request too large');
    const p=JSON.parse(raw);identity(p.kind,p.source,p.district);
    if(!uuid.test(p.request)||!Number.isSafeInteger(p.revision)||p.revision<0||!Array.isArray(p.expected)||Object.keys(p).some(k=>!['request','kind','source','district','revision','metadata','expected'].includes(k)))throw Error('Invalid metadata operation');
    const metadata=publicTaxonomy(parseTaxonomy(p.metadata));
    const {data,error}=await createServiceClient().rpc('taxonomy_apply_metadata',{p_request:p.request,p_kind:p.kind,p_source:p.source,p_district:p.district,p_revision:p.revision,p_metadata:metadata,p_expected:p.expected});
    if(error)throw Error(error.message);
    if(isSiteScopeKey(p.district))invalidatePublicScope(p.district);
    const district=parseDistrictKey(p.district);if(district)invalidateArticleDistrict(district);
    return NextResponse.json(data,{headers:{'Cache-Control':'no-store'}});
  }catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Metadata synchronization failed'},{status:409});}
}
