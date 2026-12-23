import {invitedEmail,emailHasPrivateAccess} from '@/lib/mykrtr/privateAccess';
import {emailFrame} from '@/lib/mykrtr/emailLayout';
import {memberOrigin} from '@/lib/mykrtr/server';
import {createHash} from 'node:crypto';
import {NextResponse} from 'next/server';
import {createServiceClient} from '@/lib/supabase/admin';
import {memberClient,sameOrigin} from '@/lib/mykrtr/server';
export const runtime='nodejs';
export async function POST(request:Request){try{
 sameOrigin(request);const raw=await request.text();if(raw.length>1500)throw Error();const p=JSON.parse(raw),email=String(p.email||'').trim().toLowerCase();
 const db=await memberClient(request);if(p.action==='logout'){await db.auth.signOut();return NextResponse.json({ok:true},{headers:{'Cache-Control':'no-store'}});}
 if(!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)||email.length>254||!['code','verify'].includes(p.action))throw Error();
 const admin=createServiceClient();const key=createHash('sha256').update('mykrtr/'+p.action+'/'+email).digest('hex');const limit=await admin.rpc('mykrtr_rate_limit',{p_key:key,p_max:p.action==='code'?3:12});if(limit.error||!limit.data)return NextResponse.json({error:'Please wait before trying again.'},{status:429});
 if(!await emailHasPrivateAccess(email))return NextResponse.json({error:'Access is limited to invited participants.'},{status:403,headers:{'Cache-Control':'no-store'}});
 if(p.action==='verify'){
 if(!/^\d{6,10}$/.test(String(p.code||'')))throw Error();const {error}=await db.auth.verifyOtp({email,token:String(p.code),type:'email'});if(error)return NextResponse.json({error:'That code is invalid or expired. Request a new code.'},{status:400});return NextResponse.json({ok:true},{headers:{'Cache-Control':'no-store'}});}
 const globalLimit=await admin.rpc('mykrtr_rate_limit',{p_key:'auth-global',p_max:30});if(globalLimit.error||!globalLimit.data)return NextResponse.json({error:'Sign-in email is temporarily busy. Please try later.'},{status:429});
 const {data:settings}=await admin.from('mykrtr_settings').select('from_email,reply_to,postal_address').eq('singleton',true).single();if(!process.env.RESEND_API_KEY||!settings?.from_email)throw Error();
 const {data,error}=await admin.auth.admin.generateLink({type:'magiclink',email});if(error||!data.properties?.email_otp)throw Error();
 if(invitedEmail(email)&&data.user){const invited=await admin.auth.admin.updateUserById(data.user.id,{app_metadata:{...data.user.app_metadata,mykrtr_invited:true}});if(invited.error)throw Error();}
 const code=data.properties.email_otp;const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({from:'My KRTR Local <'+settings.from_email+'>',to:[email],reply_to:settings.reply_to,subject:'Your My KRTR Local sign-in code',text:'Your sign-in code is '+code+'. Enter it on the My KRTR Local sign-in screen. If you did not request this, ignore this message.',html:emailFrame({title:'Sign in to My KRTR Local',date:new Date().toISOString().slice(0,10),origin:memberOrigin(),unsubscribe:'',postal:settings.postal_address||'',preheader:'Your requested one-time sign-in code.',transactional:true,body:'<p>Enter this code on the My KRTR Local sign-in screen:</p><p style="font-size:32px;font-weight:bold;letter-spacing:3px;padding:20px;background:#f0f2f6">'+code+'</p><p>If you did not request this code, ignore this message. Signing in does not subscribe you to email editions.</p>'})}),signal:AbortSignal.timeout(10000)});if(!response.ok)throw Error();
 return NextResponse.json({ok:true},{headers:{'Cache-Control':'no-store'}});
 }catch{return NextResponse.json({error:'Sign-in is temporarily unavailable. Please try again later.'},{status:503});}}
