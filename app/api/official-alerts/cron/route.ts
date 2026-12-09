import {timingSafeEqual} from 'node:crypto';
import {processOfficialAlertEmail} from '@/lib/official-alerts/emailServer';
export const dynamic='force-dynamic';export const maxDuration=60;
export async function GET(request:Request){
 if(process.env.OFFICIAL_ALERTS_EMAIL_ENABLED!=='true')return new Response(null,{status:404});
 const secret=process.env.CRON_SECRET,expected=Buffer.from('Bearer '+secret),actual=Buffer.from(request.headers.get('authorization')||'');
 if(!secret||expected.length!==actual.length||!timingSafeEqual(expected,actual))return new Response(null,{status:401});
 try{return Response.json(await processOfficialAlertEmail(),{headers:{'Cache-Control':'no-store'}});}catch{return Response.json({error:'Official Alerts delivery needs attention.'},{status:503});}
}
