import {authorizeNrcsService} from '@/lib/nrcsPublication';
import {createServiceClient} from '@/lib/supabase/admin';
export const runtime='nodejs';
export async function GET(request:Request){
 if(!authorizeNrcsService(request))return Response.json({error:'Unauthorized'},{status:401});
 const id=new URL(request.url).searchParams.get('edition_id');if(!id||!/^[a-f0-9-]{36}$/i.test(id))return Response.json({error:'Invalid edition'},{status:400});
 const {data,error}=await createServiceClient().from('dailys').select('nrcs_edition_id,nrcs_source_id,nrcs_revision,status,published_at,mux_playback_id,mux_status').eq('nrcs_edition_id',id).eq('status','published').lte('published_at',new Date().toISOString()).eq('mux_status','ready').not('mux_playback_id','is',null).maybeSingle();
 if(error)return Response.json({error:'Episode confirmation unavailable'},{status:503});
 return Response.json({published:!!data,edition_id:id,source_id:data?.nrcs_source_id??null,revision:data?.nrcs_revision??null,published_at:data?.published_at??null,episode_url:data?`https://www.krtrlocal.tv/episodes/${id}`:null},{headers:{'Cache-Control':'no-store'}});
}
