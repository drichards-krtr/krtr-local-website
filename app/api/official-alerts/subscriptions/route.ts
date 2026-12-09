import {currentMember,sameOrigin} from '@/lib/mykrtr/server';
import {officialAlertEmailSettings} from '@/lib/official-alerts/emailServer';
import {officialAlertEmailAccess} from '@/lib/official-alerts/emailAccess';
import {createServiceClient} from '@/lib/supabase/admin';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store'};
async function enabled(){return process.env.OFFICIAL_ALERTS_EMAIL_ENABLED==='true'&&officialAlertEmailAccess(await officialAlertEmailSettings()).enrollment;}
export async function GET(){
 if(!await enabled())return new Response(null,{status:404,headers});
 const {db,user}=await currentMember();if(!user)return new Response(null,{status:401,headers});
 const {data,error}=await db.from('official_alert_subscriptions').select('selections,unsubscribed').eq('user_id',user.id).maybeSingle();
 if(error)return Response.json({error:'Preferences unavailable.'},{status:503,headers});return Response.json(data||{selections:[],unsubscribed:true},{headers});
}
export async function POST(request:Request){
 if(!await enabled())return new Response(null,{status:404,headers});
 try{sameOrigin(request);const raw=await request.text();if(Buffer.byteLength(raw)>20000)throw new Error();const p=JSON.parse(raw);const {db,user}=await currentMember();if(!user)return new Response(null,{status:401,headers});
 const {error}=p.unsubscribe===true?await createServiceClient().rpc('official_alert_unsubscribe',{p_user:user.id}):await db.rpc('official_alert_save_subscription',{p:p.selections,p_consent:p.consent===true});if(error)return Response.json({error:error.message},{status:400,headers});return Response.json({ok:true},{headers});
 }catch{return Response.json({error:'Could not save preferences.'},{status:400,headers});}
}
