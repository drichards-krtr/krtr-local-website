import { getCurrentNrcsStaff } from '@/lib/auth';
import { reviewSnapshot, saveReviewBatch, synchronizeMetadata } from '@/lib/taxonomyReview';
import { createNrcsServerClient } from '@/lib/server';
import {hasNrcsPermission} from '@/lib/permissions';
export async function GET(request:Request) {
  const staff=await getCurrentNrcsStaff();if(!staff||!hasNrcsPermission(staff.profile,'taxonomy.read',staff.profile.role==='admin'))return Response.json({error:'Review permission required'},{status:403});
  try{const q=new URL(request.url).searchParams;const kind=q.get('kind');if(kind!=='event'&&kind!=='story')throw Error('Invalid record kind');return Response.json(await reviewSnapshot(kind,q.get('id')||''),{headers:{'Cache-Control':'no-store'}});}
  catch(e){return Response.json({error:e instanceof Error?e.message:'Review unavailable'},{status:409});}
}
export async function POST(request:Request) {
  const staff=await getCurrentNrcsStaff();if(!staff||!hasNrcsPermission(staff.profile,'taxonomy.edit',staff.profile.role==='admin'))return Response.json({error:'Taxonomy editing permission required'},{status:403});
  try {
    const text=await request.text();if(Buffer.byteLength(text)>2_000_000)throw Error('Review batch too large');const p=JSON.parse(text);
    if(p.action==='mark') {
      const db=await createNrcsServerClient();const {error}=await db.rpc('taxonomy_review_mark',{p_kind:p.kind,p_id:p.id,p_expected:p.expected,p_state:p.state});if(error)throw Error(error.message);return Response.json({ok:true});
    }
    if(p.action==='cursor') {
      const db=await createNrcsServerClient();if(JSON.stringify(p.preferences).length>16000)throw Error('Invalid review preferences');
      const {error}=await db.from('taxonomy_review_cursors').upsert({user_id:staff.user.id,preferences:p.preferences,updated_at:new Date().toISOString()});if(error)throw Error(error.message);return Response.json({ok:true});
    }
    if(p.action==='retry') {
      const db=await createNrcsServerClient();const {data,error}=await db.from('taxonomy_metadata_outbox').select('request_id,district_key').eq('request_id',p.request).single();
      if(error||!data)throw Error('Delivery is not accessible');
      // Snapshot performs the same district authorization before service-side retry.
      const {data:task}=await db.from('taxonomy_metadata_outbox').select('kind,record_id').eq('request_id',p.request).single();
      if(!task)throw Error('Delivery unavailable');await reviewSnapshot(task.kind,task.record_id);
      return Response.json(await synchronizeMetadata(p.request));
    }
    if(!Array.isArray(p.items)||p.items.length<1||p.items.length>100)throw Error('Select 1–100 records');
    return Response.json(await saveReviewBatch(p.items));
  }catch(e){return Response.json({error:e instanceof Error?e.message:'Taxonomy save failed'},{status:409});}
}
