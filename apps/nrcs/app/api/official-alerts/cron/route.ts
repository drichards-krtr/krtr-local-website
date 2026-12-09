import {officialAlertsEnabled,officialAlertsCronAuthorized,processOfficialAlertOutbox} from '@/lib/officialAlerts';
export const dynamic='force-dynamic';
export const maxDuration=60;
export async function GET(request:Request) {
  if(!officialAlertsEnabled()) return new Response(null,{status:404});
  if(!officialAlertsCronAuthorized(request)) return new Response(null,{status:401});
  try{return Response.json(await processOfficialAlertOutbox(),{headers:{'Cache-Control':'no-store'}});}
  catch{return Response.json({error:'Website publication recovery needs attention.'},{status:503});}
}
