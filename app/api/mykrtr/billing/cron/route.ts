import {timingSafeEqual} from 'node:crypto';
import {billingConfigured,billingRuntime,liveBillingConfigured,liveBillingRuntime} from '@/lib/mykrtr/billingRuntime';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=60;
export async function GET(request:Request){
 const key=process.env.MYKRTR_BILLING_CRON_SECRET,supplied=request.headers.get('authorization')||'',expected='Bearer '+key;
 if(!key||supplied.length!==expected.length||!timingSafeEqual(Buffer.from(supplied),Buffer.from(expected)))return Response.json({error:'Unauthorized'},{status:401});
 if(!billingConfigured()&&!liveBillingConfigured())return Response.json({state:'disabled'});
 try{return Response.json(liveBillingConfigured()?await (await liveBillingRuntime()).gateway.work():await billingRuntime().gateway.work(),{headers:{'Cache-Control':'no-store'}});}catch{return Response.json({error:'Billing reconciliation requires attention'},{status:503});}
}
