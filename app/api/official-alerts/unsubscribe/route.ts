import {officialAlertUnsubscribeUser} from '@/lib/official-alerts/emailServer';
import {createServiceClient} from '@/lib/supabase/admin';
export const dynamic='force-dynamic';
export async function GET(){
 if(process.env.OFFICIAL_ALERTS_EMAIL_ENABLED!=='true')return new Response(null,{status:404});
 return new Response('<!doctype html><html lang="en"><title>Unsubscribe from School &amp; City Alerts</title><body><h1>Unsubscribe from School &amp; City Alerts</h1><form method="post"><button>Confirm unsubscribe</button></form></body></html>',{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
}
export async function POST(request:Request){
 if(process.env.OFFICIAL_ALERTS_EMAIL_ENABLED!=='true')return new Response(null,{status:404});
 try{const user=officialAlertUnsubscribeUser(new URL(request.url).searchParams.get('token')||'');if(!user)return new Response('Invalid unsubscribe link.',{status:400});
 const {error}=await createServiceClient().rpc('official_alert_unsubscribe',{p_user:user});if(error)throw error;
 return new Response('You are unsubscribed from School & City Alerts.',{headers:{'Cache-Control':'no-store'}});
 }catch{return new Response('Could not update your subscription.',{status:503});}
}
