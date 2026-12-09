import 'server-only';
import {createHmac,timingSafeEqual} from 'node:crypto';
import {createServiceClient} from '../supabase/admin';
import {memberOrigin} from '../mykrtr/server';
import {officialAlertEmailAccess,requireOfficialAlertEmailAccess} from './emailAccess';
import {renderAlertEmail} from './email';
import type {AlertSnapshot,AlertChange} from './model';
type EmailInput={id:string;user_id:string;lease_token:string;current_version:number;email:string;change_kind:AlertChange;snapshot:AlertSnapshot&{changeSummary?:string}};

export function officialAlertUnsubscribeToken(userId:string) {
 const secret=process.env.MYKRTR_LINK_SECRET;if(!secret||secret.length<32)throw new Error('Service links are not configured.');
 return userId+'.'+createHmac('sha256',secret).update('official-alerts/unsubscribe/v1/'+userId).digest('base64url');
}
export function officialAlertUnsubscribeUser(token:string) {
 const [userId]=token.split('.');if(!/^[0-9a-f-]{36}$/i.test(userId))return null;
 const expected=Buffer.from(officialAlertUnsubscribeToken(userId)),actual=Buffer.from(token);
 return actual.length===expected.length&&timingSafeEqual(actual,expected)?userId:null;
}
export async function officialAlertEmailSettings() {
 const db=createServiceClient();const {data,error}=await db.from('official_alert_email_settings').select('*').eq('singleton',true).single();
 if(error||!data)throw new Error('Official Alerts email settings unavailable.');
 return {...data,enrollmentEnabled:data.enrollment_enabled===true,deliveryEnabled:data.delivery_enabled===true};
}
export async function processOfficialAlertEmail() {
 // Cheap gate first: no database, authentication, queue claims or provider calls.
 if(process.env.OFFICIAL_ALERTS_EMAIL_ENABLED!=='true')return {state:'disabled',accepted:0};
 const settings=await officialAlertEmailSettings();
 if(!officialAlertEmailAccess(settings).delivery)return {state:'disabled',accepted:0};
 if(!process.env.RESEND_API_KEY||!settings.postal_address)throw new Error('Official Alerts sender configuration is incomplete.');
 const db=createServiceClient(),started=Date.now();let accepted=0,errors=0;
 for(let cycle=0;cycle<50&&Date.now()-started<35000;cycle++) {
  requireOfficialAlertEmailAccess('delivery',await officialAlertEmailSettings());
  let claim=await db.rpc('official_alert_email_batch_claim');if(claim.error)throw new Error('Email batch queue unavailable.');
  if(!claim.data?.length){
   const input=await db.rpc('official_alert_email_claim_inputs');if(input.error)throw new Error('Email queue unavailable.');
   if(!input.data?.length)break;
   const messages=input.data.map((job:EmailInput)=>{
    const unsubscribe='/api/official-alerts/unsubscribe?token='+encodeURIComponent(officialAlertUnsubscribeToken(job.user_id));
    const rendered=renderAlertEmail({alert:job.snapshot as AlertSnapshot,change:job.change_kind as AlertChange,changeSummary:job.snapshot.changeSummary||'See the updated official notice.',origin:memberOrigin(),preferencesPath:'/my-krtr/alerts',unsubscribePath:unsubscribe,postalAddress:settings.postal_address});
    return {id:job.id,token:job.lease_token,version:job.current_version,payload:{from:'KRTR Local Alerts <'+settings.from_email+'>',to:[job.email],...(settings.reply_to?{reply_to:settings.reply_to}:{}),...rendered,tags:[{name:'official_alert_job',value:job.id}]}};
   });
   const created=await db.rpc('official_alert_email_create_batch',{p:messages});if(created.error)throw new Error('Could not prepare immutable delivery batch.');
   if(!created.data)continue;
   claim=await db.rpc('official_alert_email_batch_claim');if(claim.error)throw new Error('Batch claim failed.');
  }
  const batch=claim.data?.[0];if(!batch)continue;
  const prepared=await db.rpc('official_alert_email_batch_verify',{p_id:batch.id,p_token:batch.lease_token});
  if(prepared.error)throw new Error('Delivery batch needs reconciliation.');if(!prepared.data){errors++;continue;}
  let ids:string[]|null=null,failure:string|null=null,retry=false,throttled=false,retryAfter=0;
  try{
   requireOfficialAlertEmailAccess('delivery',await officialAlertEmailSettings());
   const response=await fetch('https://api.resend.com/emails/batch',{method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'official-alerts/batch/'+batch.id},body:JSON.stringify(prepared.data),signal:AbortSignal.timeout(10000)});
   const result=await response.json().catch(()=>null);
   if(response.ok&&Array.isArray(result?.data)&&result.data.length===prepared.data.length&&result.data.every((item:{id?:unknown})=>typeof item.id==='string'&&item.id.length>0))ids=result.data.map((item:{id:string})=>item.id);
   else{failure='Provider batch response '+response.status;retry=response.status===429||response.status>=500;throttled=response.status===429;const header=response.headers.get('retry-after');retryAfter=Math.min(3600,Math.max(0,Number(header)||((Date.parse(header||'')-Date.now())/1000)||0));}
  }catch(error){failure=error instanceof Error?error.message:'Batch submission outcome unknown.';retry=true;}
  const finish=await db.rpc('official_alert_email_batch_finish',{p_id:batch.id,p_token:batch.lease_token,p_ids:ids,p_error:failure,p_retry:retry});
  if(retryAfter>0&&!finish.error)await db.from('official_alert_email_batches').update({due_at:new Date(Date.now()+Math.max(30,retryAfter)*1000).toISOString()}).eq('id',batch.id).eq('state','queued');
  if(ids&&!finish.error)accepted+=ids.length;else errors++;
  if(throttled)break;
  // One request carries at most 100 isolated recipients; no shared To/CC lists.
  await new Promise(resolve=>setTimeout(resolve,250));
 }
 return {state:errors?'attention':'processed',accepted,errors};
}
