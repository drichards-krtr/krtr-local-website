import {createHash} from 'node:crypto';
import {createSalesAdminClient} from '@/lib/admin';
import {privateImageBytes} from '@/lib/asset-media';
import {bridgeSecret,readSigned,uuid} from '@/lib/broadcast-contract.mjs';
import {deliverAssetNotices} from '@/lib/asset-notices';
export const runtime='nodejs';
export async function POST(request:Request){
 let input;try{input=await readSigned(request,bridgeSecret(process.env));}catch{return Response.json({error:'Unauthorized'},{status:401});}
 const db=createSalesAdminClient();const headers={'Cache-Control':'private, no-store'};
 try{
 if(input.op==='list'){
 const {data,error}=await db.rpc('sales_broadcast_work');if(error)throw error;return Response.json({work:data},{headers});
 }
 if(input.op==='prepare'&&uuid(input.program_id)&&/^\d{4}-\d{2}-\d{2}$/.test(input.run_on)){
 const {data,error}=await db.rpc('sales_prepare_broadcast',{p_program:input.program_id,p_on:input.run_on});if(error)throw error;return Response.json(data,{headers});
 }
 if(input.op==='ack'&&uuid(input.id)&&Number.isSafeInteger(input.revision)&&['retained','missing'].includes(input.status)){
 const {error}=await db.rpc('sales_ack_broadcast',{p_id:input.id,p_revision:input.revision,p_status:input.status,p_evidence:input.evidence});if(error)throw error;return Response.json({ok:true},{headers});
 }
 if(input.op==='publication'&&uuid(input.event_id)&&uuid(input.episode_id)&&Array.isArray(input.placements)){
 const {error}=await db.rpc('sales_record_broadcast_publication',{p_event:input.event_id,p_episode:input.episode_id,p_url:input.episode_url,p_placements:input.placements});if(error)throw error;await deliverAssetNotices();return Response.json({ok:true},{headers});
 }
 if(input.op==='media'&&uuid(input.id)&&uuid(input.media_id)&&Number.isSafeInteger(input.revision)){
 const {data:m,error:me}=await db.rpc('sales_broadcast_media',{p_id:input.id,p_revision:input.revision,p_media:input.media_id});if(me||!m)throw new Error('Artwork unavailable');
 const bytes=await privateImageBytes(m.public_id,m.format);if(createHash('sha256').update(bytes).digest('hex')!==m.sha256)throw new Error('Artwork identity changed');
 return new Response(new Uint8Array(bytes),{headers:{...headers,'Content-Type':m.format==='jpg'?'image/jpeg':'image/'+m.format,'X-Content-Type-Options':'nosniff'}});
 }
 return Response.json({error:'Invalid request'},{status:400,headers});
 }catch{return Response.json({error:'Fulfillment could not be confirmed. Retry is safe.'},{status:503,headers});}
}
