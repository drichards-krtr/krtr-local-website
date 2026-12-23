import {NextResponse} from 'next/server';
import {currentMember,memberRegistry,memberEdition,sameOrigin} from '@/lib/mykrtr/server';
import {hasMembershipAccess} from '@/lib/mykrtr/trial';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store'};
export async function GET(request:Request){try{const {user,member}=await currentMember(request);if(!user)return NextResponse.json({error:'Sign in required'},{status:401,headers});
 const registry=await memberRegistry();const params=new URL(request.url).searchParams,want=params.get('edition')==='1',channel=params.get('channel')==='feed'?'feed':'email';
 if(want&&!hasMembershipAccess(member))return NextResponse.json({error:'Active membership required. Trial editions begin January 1, 2027.'},{status:403,headers});
 return NextResponse.json({version:1,email:user.email,member,registry,...(want?{channel,edition:await memberEdition(member.id,channel)}:{})},{headers});
 }catch{return NextResponse.json({error:'Membership is temporarily unavailable'},{status:503,headers});}}
export async function POST(request:Request){try{sameOrigin(request);const {db,user}=await currentMember(request);if(!user)return NextResponse.json({error:'Sign in required'},{status:401,headers});
 const raw=await request.text();if(raw.length>25000)throw Error('Preferences are too large');const p=JSON.parse(raw);if(p.trial_enrollment)return NextResponse.json({error:'Public trial enrollment is closed. Invited participants use assisted onboarding.'},{status:403,headers});if(Object.keys(p).some(k=>!['preferences','consent','trial_enrollment'].includes(k))||typeof p.consent!=='boolean'||p.trial_enrollment!==undefined&&typeof p.trial_enrollment!=='boolean')throw Error('Invalid preference request');
 const {data,error}=await db.rpc(p.trial_enrollment?'mykrtr_enroll_trial':'mykrtr_save_preferences',{p:p.preferences,p_consent:p.consent});if(error)throw Error(error.message);
 return NextResponse.json({version:1,member:data},{headers});}catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Could not save preferences'},{status:400,headers});}}
