import {deliverAssetNotices} from '@/lib/asset-notices';
import {createSalesAdminClient} from '@/lib/admin';
import {timingSafeEqual} from 'node:crypto';
import {bridgeSecret,signedFetch} from '@/lib/broadcast-contract.mjs';
export const runtime='nodejs';export const maxDuration=300;
export async function GET(request:Request){
 const key=process.env.CRON_SECRET||process.env.SALES_CRON_SECRET,actual=request.headers.get('authorization')||'',expected='Bearer '+key;
 if(!key||key.length<32||Buffer.byteLength(actual)!==Buffer.byteLength(expected)||!timingSafeEqual(Buffer.from(actual),Buffer.from(expected)))return Response.json({error:'Unauthorized'},{status:401});
 const db=createSalesAdminClient();let work:{program_id:string;run_on:string}[]=[];
 try{
 const {data,error}=await db.rpc('sales_broadcast_work');if(error)throw error;work=data;
 for(const row of work){const {error:e}=await db.rpc('sales_prepare_broadcast',{p_program:row.program_id,p_on:row.run_on});if(e)throw e;}
 const response=await signedFetch('https://nrcs.krtrlocal.tv/api/sales/sync',{op:'sync',work},bridgeSecret(process.env),240000);if(!response.ok)throw new Error();
 await deliverAssetNotices();return Response.json(await response.json(),{headers:{'Cache-Control':'no-store'}});
 }catch{
 for(const row of work)await db.rpc('sales_broadcast_transfer_failed',{p_program:row.program_id,p_on:row.run_on});await deliverAssetNotices();
 return Response.json({error:'Sales/NRCS synchronization needs retry.'},{status:503});
 }
}
