import 'server-only';
import {timingSafeEqual} from 'node:crypto';
import {createNrcsServiceClient} from './server';
import {getNrcsCmsApiEnv} from './env';
import {getVercelOidcToken} from '@vercel/oidc';

export async function officialAlertBridgeHeaders(secret:string):Promise<Record<string,string>> {
  const headers:Record<string,string>={Authorization:'Bearer '+secret,'Content-Type':'application/json'};
  if(process.env.OFFICIAL_ALERTS_TRUSTED_SOURCE_ENABLED==='true'){
    const token=await getVercelOidcToken();
    if(!token)throw new Error('Protected Official Alerts website identity is unavailable.');
    headers['x-vercel-trusted-oidc-idp-token']=token;
  }
  return headers;
}

export function officialAlertsEnabled() {return process.env.OFFICIAL_ALERTS_ENABLED === 'true';}
export function officialAlertsCronAuthorized(request: Request) {
  const secret=process.env.CRON_SECRET;
  const supplied=Buffer.from(request.headers.get('authorization')||'');
  const expected=Buffer.from('Bearer '+secret);
  return !!secret && supplied.length===expected.length && timingSafeEqual(supplied,expected);
}

export async function processOfficialAlertOutbox() {
  if (!officialAlertsEnabled()) return {state:'disabled',received:0};
  const bridge=process.env.OFFICIAL_ALERTS_BRIDGE_SECRET;
  const config=getNrcsCmsApiEnv();
  if (!bridge||!config) throw new Error('Official Alerts website delivery is not configured.');
  const destination=new URL(config.baseUrl);
  if(destination.protocol!=='https:'&&!(process.env.NODE_ENV!=='production'&&['localhost','127.0.0.1'].includes(destination.hostname)))throw new Error('Official Alerts website bridge requires HTTPS.');
  const db=createNrcsServiceClient();
  const tick=await db.rpc('official_alert_tick');
  if(tick.error) throw new Error('Scheduled publication needs attention.');
  const {data:jobs,error}=await db.rpc('official_alert_claim');
  if(error) throw new Error('Could not claim website deliveries.');
  let received=0,failed=0;const started=Date.now();
  for(const job of jobs||[]) {
    if(Date.now()-started>35000)break;
    let failure:string|null=null;
    try {
      const {data:organization,error:orgError}=await db.from('official_alert_organizations').select('district_key').eq('id',job.snapshot.organizationId).single();
      if(orgError||!organization) throw new Error('Issuing organization is unavailable.');
      const response=await fetch(config.baseUrl+'/api/nrcs/official-alerts',{
        method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000),
        headers:await officialAlertBridgeHeaders(bridge),
        body:JSON.stringify({snapshot:job.snapshot,districtKey:organization.district_key,changeKind:job.change_kind,changeId:job.underlying_change_id}),
      });
      const receipt=await response.json().catch(()=>null);
      if(!response.ok||receipt?.id!==job.alert_id||receipt?.revision<job.revision) throw new Error('Website publication was not confirmed.');
    } catch(error) {failure=error instanceof Error?error.message:'Website delivery failed.';}
    const finish=await db.rpc('official_alert_finish',{p_id:job.id,p_token:job.lease_token,p_error:failure});
    if(failure||finish.error) failed++;else received++;
  }
  // Directory synchronization cannot delay an otherwise valid emergency notice.
  try {
    const [{data:organizations,error:orgError},{data:types,error:typeError}]=await Promise.all([
      db.from('official_alert_organizations').select('id,term_id,district_key,status,allowed_types'),db.from('official_alert_types').select('id,category_id,category_name').eq('active',true),
    ]);
    if(orgError||typeError)throw new Error();
    const termIds=(organizations||[]).map(o=>o.term_id);
    const {data:terms,error:termError}=termIds.length?await db.from('taxonomy_terms').select('id,name').in('id',termIds):{data:[],error:null};
    if(termError)throw new Error();
    const directory=(organizations||[]).map(o=>({id:o.id,name:terms?.find(t=>t.id===o.term_id)?.name||'Official organization',district_key:o.district_key,active:o.status==='active',categories:[...new Map((types||[]).filter(t=>o.allowed_types.includes(t.id)).map(t=>[t.category_id,{id:t.category_id,name:t.category_name}])).values()]}));
    const response=await fetch(config.baseUrl+'/api/nrcs/official-alerts',{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000),headers:await officialAlertBridgeHeaders(bridge),body:JSON.stringify({kind:'directory',organizations:directory})});
    if(!response.ok)failed++;
  }catch{failed++;}
  return {state:failed?'attention':'processed',received,failed};
}
