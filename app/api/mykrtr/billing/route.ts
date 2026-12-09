import {NextResponse} from 'next/server';
import {currentMember,sameOrigin} from '@/lib/mykrtr/server';
import {billingServiceFor} from '@/lib/mykrtr/billingRuntime';
import {BILLING_TERMS_VERSION} from '@/lib/mykrtr/billingState';
import {BillingActionError} from '@/lib/mykrtr/billingGateway';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=60;
const headers={'Cache-Control':'private, no-store'};
async function owner(request:Request){
 const {user,member}=await currentMember(request);
 if(!user?.email||!member)return null;const service=await billingServiceFor(user.id,member.id);
 return service?{...member,verifiedEmail:user.email,service}:null;
}
export async function GET(request:Request){
 try{const member=await owner(request);if(!member)return NextResponse.json({error:'Not available'},{status:404,headers});
 const view=await member.service.gateway.details(member.id);
 return NextResponse.json({...view,termsVersion:BILLING_TERMS_VERSION,livePaymentsEnabled:member.service.mode==='live'&&view.checkoutEnabled},{headers});
 }catch{return NextResponse.json({error:'Billing is temporarily unavailable'},{status:503,headers});}
}
export async function POST(request:Request){
 try{sameOrigin(request);const member=await owner(request);if(!member)return NextResponse.json({error:'Not available'},{status:404,headers});
 const text=await request.text();if(text.length>2000)throw Error();const p=JSON.parse(text);
 if(!p||Object.keys(p).some(k=>!['action','termsVersion','agree','quoteId'].includes(k)))throw Error();
 const {gateway}=member.service;let result:unknown;
 if(p.action==='start'){if(p.agree!==true||p.termsVersion!==BILLING_TERMS_VERSION)throw Error();result=await gateway.start(member.id,p.termsVersion,member.verifiedEmail);}
 else if(p.action==='quote')result=await gateway.quote(member.id);
 else if(p.action==='confirm'){if(p.agree!==true||p.termsVersion!==BILLING_TERMS_VERSION||typeof p.quoteId!=='string')throw Error();result=await gateway.confirm(member.id,p.quoteId,p.termsVersion);}
 else if(p.action==='portal')result=await gateway.portal(member.id);
 else if(p.action==='cancel')result=await gateway.cancel(member.id);
 else if(p.action==='refresh')result=await gateway.reconcile(member.id);
 else throw Error();return NextResponse.json({mode:member.service.mode,result},{headers});
 }catch(e){return NextResponse.json({error:e instanceof BillingActionError?e.message:'Billing action could not be completed. Refresh status or request assistance.'},{status:409,headers});}
}
