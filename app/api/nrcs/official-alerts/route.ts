import {timingSafeEqual} from 'node:crypto';
import {createServiceClient} from '@/lib/supabase/admin';
import {validateAlertSnapshot} from '@/lib/official-alerts/model';
import {ALERT_CHANGES} from '@/lib/official-alerts/model';
import {isSiteScopeKey} from '@/lib/districts';
import {invalidatePublicScope} from '@/lib/publicCache';
export const runtime='nodejs';
function authorized(request:Request){const secret=process.env.OFFICIAL_ALERTS_BRIDGE_SECRET;const actual=Buffer.from(request.headers.get('authorization')||''),expected=Buffer.from('Bearer '+secret);return !!secret&&actual.length===expected.length&&timingSafeEqual(actual,expected);}
export async function GET(request:Request){
 if(process.env.OFFICIAL_ALERTS_ENABLED!=='true')return new Response(null,{status:404});
 if(!authorized(request))return new Response(null,{status:401});
 const params=new URL(request.url).searchParams,district=params.get('district'),search=params.get('search')||'';
 const metricsFor=params.get('metricsFor');if(metricsFor){
  if(!/^[a-f0-9-]{36}$/i.test(metricsFor))return new Response(null,{status:400});
  if(process.env.OFFICIAL_ALERTS_EMAIL_ENABLED!=='true')return Response.json({state:'disabled'},{headers:{'Cache-Control':'no-store'}});
  const {data,error}=await createServiceClient().rpc('official_alert_delivery_metrics',{p_alert:metricsFor});return Response.json(data||{error:'Delivery metrics unavailable.'},{status:error?503:200,headers:{'Cache-Control':'private, no-store'}});
 }
 if(!district||!isSiteScopeKey(district)||search.length<3||search.length>240)return new Response(null,{status:400});
 const db=createServiceClient();const {data:events,error}=await db.from('events').select('id,nrcs_source_id,title,real_world_status,start_at').eq('district_key',district).eq('status','published').ilike('title','%'+search.replace(/[%_]/g,'')+'%').order('start_at',{ascending:false}).limit(25);
 if(error)return Response.json({error:'Event matching unavailable.'},{status:503});
 const ids=(events||[]).map(e=>e.id);const {data:changes,error:changeError}=ids.length?await db.from('mykrtr_event_changes').select('id,event_id,source_id,occurred_at,after_data').in('event_id',ids).order('occurred_at',{ascending:false}).limit(100):{data:[],error:null};
 if(changeError)return Response.json({error:'Event change history unavailable.'},{status:503});
 const changeIds=(changes||[]).map(c=>c.id);const {data:jobs,error:jobsError}=changeIds.length?await db.rpc('official_alert_event_notification_counts',{p_ids:changeIds}):{data:[],error:null};
 if(jobsError)return Response.json({error:'Event notification status unavailable.'},{status:503});
 return Response.json({events,changes:(changes||[]).map(c=>({...c,notificationCounts:(jobs||[]).filter((j:{change_id:string})=>j.change_id===c.id).reduce((counts:Record<string,number>,j:{state:string;count:number})=>({...counts,[j.state]:Number(j.count)}),{})}))},{headers:{'Cache-Control':'private, no-store'}});
}
export async function POST(request:Request) {
  if(process.env.OFFICIAL_ALERTS_ENABLED!=='true') return new Response(null,{status:404});
  const secret=process.env.OFFICIAL_ALERTS_BRIDGE_SECRET;
  const actual=Buffer.from(request.headers.get('authorization')||''),expected=Buffer.from('Bearer '+secret);
  if(!secret||actual.length!==expected.length||!timingSafeEqual(actual,expected)) return new Response(null,{status:401});
  try {
    const raw=await request.text();if(Buffer.byteLength(raw)>40000) return new Response(null,{status:413});
    const p=JSON.parse(raw);
    if(p.kind==='directory'){
      if(!Array.isArray(p.organizations)||p.organizations.length>1000)return new Response(null,{status:400});
      const {error}=await createServiceClient().rpc('official_alert_directory_replace',{p:p.organizations});
      return Response.json({ok:!error},{status:error?400:200});
    }
    validateAlertSnapshot(p.snapshot);
    if(!isSiteScopeKey(p.districtKey)||!ALERT_CHANGES.includes(p.changeKind)||!/^[a-f0-9-]{36}$/i.test(p.changeId)) throw new Error();
    const {data,error}=await createServiceClient().rpc('official_alert_receive',{p_snapshot:p.snapshot,p_district:p.districtKey,p_change:p.changeKind,p_change_id:p.changeId,p_email_enabled:process.env.OFFICIAL_ALERTS_EMAIL_ENABLED==='true'});
    if(error) return Response.json({error:'Publication conflict or invalid revision.'},{status:409});
    invalidatePublicScope(p.districtKey);
    return Response.json({id:p.snapshot.id,revision:data.revision,status:data.status},{headers:{'Cache-Control':'no-store'}});
  } catch {return Response.json({error:'Invalid official alert publication.'},{status:400});}
}
