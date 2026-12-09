import {publicOfficialAlerts} from '@/lib/official-alerts/public';
import {getFallbackDistrictKey,isSiteScopeKey} from '@/lib/districts';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 if(process.env.OFFICIAL_ALERTS_ENABLED!=='true')return new Response(null,{status:404});
 const scope=new URL(request.url).searchParams.get('scope')||'global';if(!isSiteScopeKey(scope))return new Response(null,{status:400});
 try{return Response.json(await publicOfficialAlerts(scope==='global'?undefined:getFallbackDistrictKey(scope),true),{headers:{'Cache-Control':'no-store'}});}catch{return Response.json({error:'Official Alerts are temporarily unavailable.'},{status:503});}
}
