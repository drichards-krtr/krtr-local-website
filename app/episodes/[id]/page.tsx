import {notFound} from 'next/navigation';
import {createServiceClient} from '@/lib/supabase/admin';
import MuxPlayer from '@/components/public/MuxPlayer';
export const dynamic='force-dynamic';
export default async function Episode({params}:{params:Promise<{id:string}>}){
 const {id}=await params;if(!/^[a-f0-9-]{36}$/i.test(id))notFound();
 const {data,error}=await createServiceClient().from('dailys').select('title,published_at,mux_playback_id,district_key,video_orientation').eq('nrcs_edition_id',id).eq('status','published').lte('published_at',new Date().toISOString()).eq('mux_status','ready').not('mux_playback_id','is',null).maybeSingle();
 if(error)throw new Error('Episode is temporarily unavailable');if(!data)notFound();
 return <main className="mx-auto max-w-5xl px-4 py-8"><h1 className="mb-4 text-3xl font-bold">{data.title}</h1><MuxPlayer playbackId={data.mux_playback_id} orientation={data.video_orientation==="horizontal"?"horizontal":"vertical"}/></main>;
}
