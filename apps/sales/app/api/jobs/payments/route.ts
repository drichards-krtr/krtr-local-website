import {timingSafeEqual} from 'node:crypto';
import {runStripeReconciliation} from '@/lib/payments/stripe-server';
import {syncChamberCoverage} from '@/lib/chamber-commerce';
import {deliverAssetNotices} from '@/lib/asset-notices';
export const runtime='nodejs';export const maxDuration=300;
export async function GET(request:Request){const key=process.env.CRON_SECRET||process.env.SALES_CRON_SECRET,actual=request.headers.get('authorization')||'',expected='Bearer '+key;
 if(!key||key.length<32||Buffer.byteLength(actual)!==Buffer.byteLength(expected)||!timingSafeEqual(Buffer.from(actual),Buffer.from(expected)))return Response.json({error:'Unauthorized'},{status:401});
 try{const result=await runStripeReconciliation();await syncChamberCoverage();await deliverAssetNotices();return Response.json(result,{status:result.failed?503:200,headers:{'Cache-Control':'no-store'}});}catch{return Response.json({error:'Payment reconciliation requires retry.'},{status:503});}
}
