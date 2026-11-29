import {getCurrentNrcsStaff} from '@/lib/auth';
import {createNrcsServerClient} from '@/lib/server';
import {salesArtwork} from '@/lib/salesFulfillment';
import {uuid} from '@/lib/broadcast-contract.mjs';
export const runtime='nodejs';
export async function GET(_request:Request,{params}:{params:Promise<{id:string;revision:string;media:string}>}){
 if(!await getCurrentNrcsStaff())return new Response(null,{status:401});const {id,revision,media}=await params;if(!uuid(id)||!uuid(media)||!/^\d{1,9}$/.test(revision))return new Response(null,{status:404});
 const db=await createNrcsServerClient();const {data:p,error}=await db.from('nrcs_sales_placements').select('id').eq('id',id).single();if(error||!p)return new Response(null,{status:404});
 const {data:asset,error:ae}=await db.from('nrcs_assets').select('id').contains('metadata',{sales_placement_id:id,sales_revision:Number(revision),sales_media_id:media}).limit(1).maybeSingle();if(ae||!asset)return new Response(null,{status:404});
 try{const response=await salesArtwork(id,Number(revision),media);return new Response(response.body,{headers:{'Content-Type':response.headers.get('content-type')||'application/octet-stream','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});}catch{return new Response('Approved artwork unavailable; retry or restore from Sales.',{status:503});}
}
