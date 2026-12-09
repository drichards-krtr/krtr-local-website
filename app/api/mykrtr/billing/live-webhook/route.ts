import {liveBillingConfigured,liveBillingRuntime} from '@/lib/mykrtr/billingRuntime';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(request:Request){
 if(!liveBillingConfigured())return Response.json({error:'Disabled'},{status:503});
 const secret=process.env.MYKRTR_STRIPE_LIVE_WEBHOOK_SECRET,signature=request.headers.get('stripe-signature');
 if(!secret||!signature)return Response.json({error:'Invalid signature'},{status:400});
 let event;let gateway;
 try{
  if(Number(request.headers.get('content-length')||0)>1000000)return new Response(null,{status:413});
  const raw=await request.text();if(raw.length>1000000)return new Response(null,{status:413});
  const service=await liveBillingRuntime();gateway=service.gateway;event=service.stripe.webhooks.constructEvent(raw,signature,secret,300);
  if(event.livemode!==true||event.account)return Response.json({error:'Unexpected event environment'},{status:400});
 }catch{return Response.json({error:'Invalid event signature'},{status:400});}
 try{await gateway.ingest(event);return Response.json({received:true});}
 catch{return Response.json({error:'Event storage unavailable; retry required'},{status:503});}
}
