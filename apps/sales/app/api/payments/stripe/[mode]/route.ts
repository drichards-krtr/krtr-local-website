import {receiveStripeWebhook} from '@/lib/payments/stripe-server';
import {StripeFlowError} from '@/lib/payments/stripe-adapter.mjs';
import {deliverAssetNotices} from '@/lib/asset-notices';
import {syncChamberCoverage} from '@/lib/chamber-commerce';
export const runtime='nodejs';export const maxDuration=300;
export async function POST(request:Request,{params}:{params:Promise<{mode:string}>}){
 const {mode}=await params;if(mode!=='test'&&mode!=='live')return Response.json({error:'Unknown endpoint'},{status:404});
 if(Number(request.headers.get('content-length')||0)>1000000)return Response.json({error:'Event too large'},{status:413});
 const body=await request.text();if(Buffer.byteLength(body)>1000000)return Response.json({error:'Event too large'},{status:413});
 try{const result=await receiveStripeWebhook(mode,body,request.headers.get('stripe-signature')||'');try{await syncChamberCoverage();await deliverAssetNotices();}catch{/* Financial receipt is retained; scheduled fulfillment/notices retry independently. */}return Response.json(result,{headers:{'Cache-Control':'no-store'}});}
 catch(error){const badSignature=error instanceof StripeFlowError&&error.message==='Invalid Stripe signature or payment environment.';return Response.json({error:badSignature?'Invalid Stripe event signature.':'Stripe event is not yet confirmed. Retry required.'},{status:badSignature?400:503,headers:{'Cache-Control':'no-store'}});}
}
